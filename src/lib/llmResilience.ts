/**
 * LLM call resilience (Round 13, DIAGNOSIS_R12.md §4.2).
 *
 * One place that decides what to do when a model call fails:
 *   - classify the error once (retry / quota / never retry / timeout);
 *   - retry a transient error on the SAME model up to 2 times, with exponential
 *     backoff and full jitter, honouring any retry delay the response gives, all
 *     under a hard per-stage deadline;
 *   - then move to the next model in that stage's fallback chain;
 *   - open a circuit breaker after K consecutive transient failures on a model, skip
 *     it for a cool-down, and probe it again afterwards;
 *   - never degrade silently: every stage returns a StageResilienceRecord with
 *     modelRequested, modelUsed, attempts[{status, ms}] and fallbackReason.
 *
 * Every number here is a PLACEHOLDER until a golden-set baseline exists (D4).
 * This module has no I/O of its own: the clock, the sleep and the random source are
 * injectable, so the fault-injection tests (DIAGNOSIS_R12.md §4.4) run without a
 * network, a key or real waiting.
 */
import { ownerClaimLabelUnsafe, ownerTextFoldUnsafe } from './ownerTextFold';

export type ErrorClass = 'retry' | 'quota' | 'never_retry' | 'timeout';

export interface ProviderErrorInfo {
  status: number;
  code: string;
  message: string;
  retryAfterSec?: number;
  /** Quota/limit text from the payload (for the grounding 429 classifier). */
  detail: string;
}

/**
 * Reads the HTTP status, code, retry delay and quota text out of whatever a provider
 * threw: a Gemini ApiError (JSON body serialised into the message), an OpenAI-style
 * "HTTP 503" message, or a plain error.
 */
// Batch 52 (hunt item 7) hygiene: provider error text is untrusted.
// Sensitive/injection detail is withheld whole, never echoed.
// Batch 96 owner fix 2 (batch95 hunt #2): screened on the shared
// owner fold (ownerTextFold, mirror of server/ownerTextScreen) —
// secret:/token= labels, spelled-out phones, disregard/forget/
// override injection and leet/homoglyph cleared/guarantee prose
// previously echoed verbatim into message/detail/records. The
// whole text is screened before slicing so an unsafe tail past
// the cap still withholds it; status derivation is unaffected
// (a measured 503 stays a 503; its prose does not ship).
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
const WITHHELD = 'provider error (detail withheld)';
const INVISIBLE_TEST = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
// Batch 122 owner fix 2 (batch121 hunt #2): belt
// ownerClaimLabelUnsafe in cleanDetail and safeLabel —
// ownerTextFoldUnsafe's credential screen needs
// colon/equals/slash, so secret/token label+code ("secret
// hunter2", "token abc123", squashed "tokenabc123", leet
// "s3cret") echoed verbatim as provider message/detail and
// stage/model label. Now such error text withholds whole as
// the generic withheld detail (declared status preserved)
// and such labels withhold. Bare secret/token noun prose and
// clean CC-BY 4.0 stay verbatim, never cleared;
// secret_hunter2/guaranteeing/cl34red/injection/phone
// withholding, summarizeAttempts non-echo and getter/
// unbounded withheld degradation are unchanged.
function cleanDetail(text: string): string {
  const stripped = text.replace(INVISIBLE, '').trim();
  if (!stripped || ownerTextFoldUnsafe(stripped)
    || ownerClaimLabelUnsafe(stripped)) return WITHHELD;
  return stripped.slice(0, 2000);
}
/**
 * Getter-safe field snapshot: walk the prototype chain for a data
 * descriptor and never invoke an accessor. A throwing/accessor
 * field reads corrupt (degrade withheld/never_retry), never a
 * throw echoing the getter's error text.
 */
function snapField(
  obj: unknown, key: string,
): { value: unknown; corrupt: boolean } {
  if ((typeof obj !== 'object' || obj === null)
    && typeof obj !== 'function') return { value: undefined, corrupt: false };
  try {
    let cur: object | null = obj as object;
    for (let depth = 0; cur && depth < 6; depth++) {
      const desc = Object.getOwnPropertyDescriptor(cur, key);
      if (desc) {
        return 'value' in desc
          ? { value: desc.value, corrupt: false }
          : { value: undefined, corrupt: true };
      }
      cur = Object.getPrototypeOf(cur) as object | null;
    }
  } catch { return { value: undefined, corrupt: true }; }
  return { value: undefined, corrupt: false };
}
/** A record label/reason, or the fallback when it must be withheld
 * (non-string, over-long, invisible, sensitive, injection, or
 * guarantee/clearance prose). Never echoes the rejected text. */
function safeLabel(value: unknown, fallback: string, max = 200): string {
  if (typeof value !== 'string') return fallback;
  const text = value.replace(/\s+/g, ' ').trim();
  if (!text || text.length > max || INVISIBLE_TEST.test(text)
    || ownerTextFoldUnsafe(text)
    || ownerClaimLabelUnsafe(text)) return fallback;
  return text;
}
const validStatus = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 100 && v <= 599;
const cleanCode = (v: unknown): string => {
  if (typeof v !== 'string') return '';
  const upper = v.trim().toUpperCase();
  return /^[A-Z][A-Z0-9_]{0,63}$/.test(upper) ? upper : '';
};

export function parseProviderError(err: unknown): ProviderErrorInfo {
  const errObj = (typeof err === 'object' && err !== null) ? err : null;
  // Batch 96: snapshot err fields getter-safely — a throwing
  // status/code/message getter degrades withheld/never_retry
  // instead of throwing echoing. A corrupt message is withheld
  // whole; a corrupt status blocks text-derived status below.
  const statusSnap = snapField(errObj, 'status');
  const codeSnap = snapField(errObj, 'code');
  const messageSnap = snapField(errObj, 'message');
  const raw = messageSnap.corrupt ? WITHHELD
    : err instanceof Error
      ? (typeof messageSnap.value === 'string' ? messageSnap.value : 'Unknown error')
      : typeof messageSnap.value === 'string' ? messageSnap.value
      : (typeof err === 'string' || typeof err === 'number'
        || typeof err === 'boolean' || typeof err === 'bigint')
        ? String(err)
        : 'Unknown error';
  // A declared status (e.g. Gemini ApiError.status) is the measured
  // fact. Embedded JSON in the message text is untrusted: it never
  // overrides a declared status, and on its own it is never a retry
  // signal (batch 52, hunt item 7 — a 401 whose message embeds
  // {"error":{"code":503}} must not burn quota as a retry). The
  // embedded payload is only read for message/code/retry-delay/
  // quota detail when its code AGREES with the declared status.
  const declaredStatus = validStatus(statusSnap.value)
    ? statusSnap.value : null;
  const declaredStatusCorrupt = statusSnap.corrupt
    || (statusSnap.value !== undefined && statusSnap.value !== null
      && declaredStatus === null);
  let status = declaredStatus ?? 0;
  let code = codeSnap.corrupt ? '' : cleanCode(codeSnap.value);
  let message = raw;
  let retryAfterSec: number | undefined;
  const quotaBits: string[] = [];

  const first = raw.indexOf('{');
  const last = raw.lastIndexOf('}');
  let outsideText = raw;
  if (first !== -1 && last > first) {
    try {
      const parsed = JSON.parse(raw.slice(first, last + 1)) as {
        error?: {
          code?: number;
          status?: string;
          message?: string;
          details?: Array<{
            retryDelay?: string;
            violations?: Array<{ quotaMetric?: string; quotaId?: string; quotaValue?: string }>;
          }>;
        };
      };
      const e = parsed.error;
      if (e && typeof e === 'object') {
        // The embedded span is removed from the text used for any
        // fallback status derivation and for the echoed message,
        // trusted or not: its claims are never stated as facts.
        outsideText = `${raw.slice(0, first)} ${raw.slice(last + 1)}`.trim();
        const trusted = declaredStatus !== null && e.code === declaredStatus;
        if (trusted) {
          if (!code) code = cleanCode(e.status);
          if (typeof e.message === 'string' && e.message.trim()) message = e.message;
          else message = outsideText;
          for (const d of Array.isArray(e.details) ? e.details : []) {
            if (typeof d?.retryDelay === 'string') {
              const m = d.retryDelay.trim().match(/^([\d.]+)s$/);
              const secs = m ? Number(m[1]) : NaN;
              if (Number.isFinite(secs) && secs > 0) {
                retryAfterSec = Math.min(3600, Math.ceil(secs));
              }
            }
            for (const v of Array.isArray(d?.violations) ? d.violations : []) {
              const id = [v?.quotaId, v?.quotaMetric]
                .find((x) => typeof x === 'string' && /^[\w./-]{1,80}$/.test(x));
              const limit = typeof v?.quotaValue === 'string'
                && /^\d{1,12}$/.test(v.quotaValue) ? `limit=${v.quotaValue}` : '';
              const bit = [id, limit].filter(Boolean).join(', ');
              if (bit && !ownerTextFoldUnsafe(bit)) quotaBits.push(bit);
            }
          }
        } else {
          message = outsideText;
        }
      }
    } catch {
      // Partial JSON: fall back to the raw message below.
    }
  }

  if (!status && !declaredStatusCorrupt) {
    // Text-derived status only from outside any embedded JSON span.
    const text = outsideText;
    const http = text.match(/HTTP\s+(\d{3})/i);
    if (http && validStatus(Number(http[1]))) status = Number(http[1]);
    else if (/RESOURCE_EXHAUSTED|\b429\b/.test(text)) status = 429;
    else if (/UNAVAILABLE|\b503\b/.test(text)) status = 503;
    else if (/DEADLINE_EXCEEDED|\b504\b/.test(text)) status = 504;
    else if (/PERMISSION_DENIED|\b403\b/.test(text)) status = 403;
    else if (/UNAUTHENTICATED|\b401\b/.test(text)) status = 401;
    else if (/NOT_FOUND|\b404\b/.test(text)) status = 404;
    else if (/INVALID_ARGUMENT|\b400\b/.test(text)) status = 400;
    else if (/ECONNRESET|fetch failed|ETIMEDOUT/.test(text)) status = 503;
  }
  message = cleanDetail(message);
  const detail = message === WITHHELD
    ? WITHHELD
    : quotaBits.length > 0
      ? cleanDetail(`${message} [Quota details: ${quotaBits.join(' | ')}]`)
      : message;
  return { status, code, message, retryAfterSec, detail };
}

/**
 * Classifies an error once, in one place (DIAGNOSIS_R12.md §4.2 item 1):
 *   retry:       500, 503, 504, 408 and network resets;
 *   quota:       429 (see groundingPolicy for the per-minute / quota split);
 *   never_retry: 400, 401, 402, 403, 404 and anything unrecognised;
 *   timeout:     the client-side wait ran out; the model is probably overloaded, so
 *                the chain moves on instead of waiting again.
 */
export function classifyError(info: Pick<ProviderErrorInfo, 'status' | 'code' | 'message'>): ErrorClass {
  // Batch 52 (hunt item 7): a declared auth/client status wins over
  // any timeout phrase or code in untrusted message text — 400-404
  // is never_retry, full stop. Corrupt status/code/message shapes
  // classify never_retry rather than guessing a retry.
  // Batch 96: getter-safe snapshot — a throwing status/code/
  // message getter classifies never_retry, never throws echoing.
  const statusSnap = snapField(info, 'status');
  const codeSnap = snapField(info, 'code');
  const messageSnap = snapField(info, 'message');
  if (statusSnap.corrupt || codeSnap.corrupt || messageSnap.corrupt) {
    return 'never_retry';
  }
  const status = validStatus(statusSnap.value) ? statusSnap.value : 0;
  const code = cleanCode(codeSnap.value);
  const message = typeof messageSnap.value === 'string' ? messageSnap.value : '';
  if ([400, 401, 402, 403, 404].includes(status)) return 'never_retry';
  // Batch 96: a declared 429/RESOURCE_EXHAUSTED is quota BEFORE
  // the timeout-phrase check — a 429 carrying "timed out after"
  // previously read timeout, so the chain moved on and burned
  // the next provider instead of stopping on quota.
  if (status === 429 || code === 'RESOURCE_EXHAUSTED') return 'quota';
  if (/timed out after|aborted due to timeout/i.test(message)) return 'timeout';
  if ([500, 503, 504, 408].includes(status)) return 'retry';
  if (code === 'UNAVAILABLE') return 'retry';
  return 'never_retry';
}

export interface BackoffOptions {
  baseMs?: number;
  maxMs?: number;
  floorMs?: number;
  retryAfterSec?: number;
  rng?: () => number;
}

/**
 * Disclosed defaults substituted when a backoff input is corrupt
 * (non-finite / non-positive). Previously computeBackoffMs(NaN) or a
 * NaN base returned NaN, and a NaN sleep is effectively 0ms — a
 * corrupt retry counter would hammer the provider and burn free-tier
 * quota. The guard lives here so every caller is protected.
 */
// Frozen (batch 52, hunt item 7): corrupt-input fallbacks are
// constants, not runtime-tunable state — a mutated baseMs must
// never shrink a fallback wait toward a 0ms retry.
export const BACKOFF_DEFAULTS = Object.freeze({
  retryNumber: 1,
  baseMs: 1000,
  maxMs: 8000,
  floorMs: 250,
} as const);
/** Hard minimum wait: a retry never sleeps 0ms, whatever was supplied. */
export const BACKOFF_MIN_FLOOR_MS = 50;
/** A provider retry-after beyond this is treated as corrupt-scale and capped (disclosed). */
export const BACKOFF_MAX_RETRY_AFTER_MS = 3_600_000;

export interface BackoffResult {
  ms: number;
  /** Which corrupt inputs were replaced with disclosed defaults. */
  notes: string[];
}

/**
 * Exponential backoff with full jitter. `retryNumber` is 1 for the first retry.
 * A retry delay given by the response is honoured as a minimum.
 * Corrupt inputs fall back to BACKOFF_DEFAULTS (see notes); the result
 * is always finite and at least BACKOFF_MIN_FLOOR_MS.
 */
export function computeBackoffMsDetailed(
  retryNumber: number,
  opts: BackoffOptions = {},
): BackoffResult {
  // Batch 60 (batch59 hunt item 5): null/non-object opts are corrupt
  // input, not a throw — disclosed defaults apply. Corrupt values are
  // never echoed into notes, and every wait is finite and capped, so
  // a corrupt scale can never sleep (near-)forever.
  const rawOpts: unknown = (typeof opts === 'object' && opts !== null
    && !Array.isArray(opts)) ? opts : {};
  // Batch 96: snapshot opts getter-safely — a throwing baseMs/
  // rng/retryAfterSec getter reads corrupt (disclosed default),
  // never throws echoing.
  const snapNum = (key: string): number | undefined => {
    const s = snapField(rawOpts, key);
    return s.corrupt ? NaN : s.value as number | undefined;
  };
  const rngSnap = snapField(rawOpts, 'rng');
  const o: BackoffOptions = {
    baseMs: snapNum('baseMs'), maxMs: snapNum('maxMs'),
    floorMs: snapNum('floorMs'), retryAfterSec: snapNum('retryAfterSec'),
    rng: rngSnap.corrupt
      ? () => NaN
      : rngSnap.value as BackoffOptions['rng'],
  };
  const notes: string[] = [];
  const pick = (
    name: string,
    value: number | undefined,
    fallback: number,
    valid: (v: number) => boolean,
  ): number => {
    if (value === undefined) return fallback;
    if (typeof value === 'number' && valid(value)) return value;
    notes.push(`${name} is corrupt — using disclosed default ${fallback}`);
    return fallback;
  };
  const retry = Math.min(30, Math.max(
    1,
    Math.floor(pick('retryNumber', retryNumber, BACKOFF_DEFAULTS.retryNumber,
      (v) => Number.isFinite(v) && v >= 1)),
  ));
  const base = pick('baseMs', o.baseMs, BACKOFF_DEFAULTS.baseMs,
    (v) => Number.isFinite(v) && v > 0 && v <= BACKOFF_MAX_RETRY_AFTER_MS);
  const max = pick('maxMs', o.maxMs, BACKOFF_DEFAULTS.maxMs,
    (v) => Number.isFinite(v) && v > 0 && v <= BACKOFF_MAX_RETRY_AFTER_MS);
  const floor = Math.max(
    BACKOFF_MIN_FLOOR_MS,
    pick('floorMs', o.floorMs, BACKOFF_DEFAULTS.floorMs,
      (v) => Number.isFinite(v) && v >= 0 && v <= BACKOFF_MAX_RETRY_AFTER_MS),
  );
  let roll: number;
  try {
    roll = (typeof o.rng === 'function' ? o.rng : Math.random)();
  } catch {
    roll = NaN;
  }
  if (!Number.isFinite(roll)) {
    notes.push('rng() returned a corrupt value — using full ceiling instead of a NaN/0 wait');
    roll = 1;
  }
  roll = Math.min(1, Math.max(0, roll));
  const ceiling = Math.min(max, base * 2 ** Math.max(0, retry - 1));
  const jittered = Math.max(floor, Math.round(roll * ceiling));
  const asked =
    o.retryAfterSec !== undefined &&
    Number.isFinite(o.retryAfterSec) && o.retryAfterSec > 0
      ? Math.min(BACKOFF_MAX_RETRY_AFTER_MS, Math.round(o.retryAfterSec * 1000))
      : 0;
  if (o.retryAfterSec !== undefined && asked === 0 && o.retryAfterSec !== 0) {
    notes.push('retryAfterSec is corrupt — ignored, using computed backoff');
  }
  const ms = Math.max(jittered, asked, BACKOFF_MIN_FLOOR_MS);
  return { ms: Number.isFinite(ms) ? ms : BACKOFF_DEFAULTS.baseMs, notes };
}

export function computeBackoffMs(retryNumber: number, opts: BackoffOptions = {}): number {
  return computeBackoffMsDetailed(retryNumber, opts).ms;
}

// ---------------------------------------------------------------------------
// Circuit breaker
// ---------------------------------------------------------------------------

export interface CircuitBreakerOptions {
  /** Consecutive transient failures inside the window that open the circuit (placeholder). */
  failureThreshold?: number;
  windowMs?: number;
  cooldownMs?: number;
  now?: () => number;
}

interface BreakerState {
  failures: number[];
  openedAt: number | null;
  probing: boolean;
}

export class CircuitBreaker {
  private readonly threshold: number;
  private readonly windowMs: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;
  private readonly states = new Map<string, BreakerState>();

  constructor(opts: CircuitBreakerOptions = {}) {
    // Batch 52 (hunt item 7): corrupt options sanitize to the safe
    // defaults instead of silently disabling the breaker — a NaN
    // failureThreshold never opened, and a NaN cooldown half-opened
    // immediately, hammering the provider. Call sites pass no
    // options or only a clock, so sanitizing (not throwing) keeps
    // every existing caller working.
    const rawOpts: unknown = (typeof opts === 'object' && opts !== null) ? opts : {};
    // Batch 96: getter-safe snapshot; accessor opts read corrupt
    // and sanitize to defaults, never throw echoing.
    const snap = (key: string): unknown => {
      const s = snapField(rawOpts, key);
      return s.corrupt ? undefined : s.value;
    };
    const o: CircuitBreakerOptions = {
      failureThreshold: snap('failureThreshold') as number | undefined,
      windowMs: snap('windowMs') as number | undefined,
      cooldownMs: snap('cooldownMs') as number | undefined,
      now: snap('now') as CircuitBreakerOptions['now'],
    };
    this.threshold = Number.isInteger(o.failureThreshold)
      && (o.failureThreshold as number) >= 1 && (o.failureThreshold as number) <= 100
      ? o.failureThreshold as number : 3;
    this.windowMs = typeof o.windowMs === 'number' && Number.isFinite(o.windowMs)
      && o.windowMs >= 1000 && o.windowMs <= 3_600_000 ? o.windowMs : 120_000;
    this.cooldownMs = typeof o.cooldownMs === 'number' && Number.isFinite(o.cooldownMs)
      && o.cooldownMs >= 1000 && o.cooldownMs <= 3_600_000 ? o.cooldownMs : 60_000;
    const nowFn = typeof o.now === 'function' ? o.now : Date.now;
    this.now = () => {
      try {
        const t = nowFn();
        return typeof t === 'number' && Number.isFinite(t) ? t : Date.now();
      } catch { return Date.now(); }
    };
  }

  private state(key: string): BreakerState {
    let s = this.states.get(key);
    if (!s) {
      s = { failures: [], openedAt: null, probing: false };
      this.states.set(key, s);
    }
    return s;
  }

  /** closed: use it. open: skip it. half_open: one probe call is allowed after the cool-down. */
  allow(key: string): { allowed: boolean; state: 'closed' | 'open' | 'half_open' } {
    const s = this.state(key);
    if (s.openedAt === null) return { allowed: true, state: 'closed' };
    if (this.now() - s.openedAt < this.cooldownMs) return { allowed: false, state: 'open' };
    if (s.probing) return { allowed: false, state: 'open' };
    s.probing = true;
    return { allowed: true, state: 'half_open' };
  }

  recordFailure(key: string): void {
    const s = this.state(key);
    const t = this.now();
    if (s.openedAt !== null) {
      // A failed probe re-opens the circuit for another cool-down.
      s.openedAt = t;
      s.probing = false;
      return;
    }
    s.failures = s.failures.filter((f) => t - f <= this.windowMs);
    s.failures.push(t);
    if (s.failures.length >= this.threshold) {
      s.openedAt = t;
      s.probing = false;
    }
  }

  /** Frees a half-open probe that ended without saying anything about overload. */
  release(key: string): void {
    this.state(key).probing = false;
  }

  recordSuccess(key: string): void {
    this.states.set(key, { failures: [], openedAt: null, probing: false });
  }

  snapshot(key: string): { open: boolean; failuresInWindow: number } {
    const s = this.state(key);
    return { open: s.openedAt !== null, failuresInWindow: s.failures.length };
  }

  /** Explicit reset (tests, or an operator action after fixing a seat). */
  reset(key?: string): void {
    if (key === undefined) this.states.clear();
    else this.states.delete(key);
  }
}

// ---------------------------------------------------------------------------
// Fallback chain runner
// ---------------------------------------------------------------------------

export interface ChainStep<T> {
  /** Unique id inside the chain, e.g. "gemini/gemini-4-hydrogen (Google Key #1)". */
  id: string;
  provider: string;
  model: string;
  /**
   * Steps that share a key group share a credential or a quota. A 401/403 (key
   * rejected) blocks the whole group; with stopGroupOn429 a quota 429 does too.
   */
  keyGroup?: string;
  /**
   * Batch 18: credential identity for account-level failures
   * (401/402/403). Steps sharing a credential bench together;
   * steps on a DIFFERENT credential of the same provider (Google
   * Key #2 after Key #1 is rejected) still get their counted auth
   * retry. Default: the provider itself (one key across models —
   * a Groq 402 benches every Groq model, PR-B).
   */
  credentialId?: string;
  invoke: (ctx: { timeoutMs: number }) => Promise<T>;
}

export interface AttemptRecord {
  step: string;
  provider: string;
  model: string;
  /** 1-based attempt number on this step. */
  attempt: number;
  /** HTTP status, or "ok", or 0 when none could be read. */
  status: number | 'ok';
  errorClass?: ErrorClass;
  ms: number;
  /** Wait before the next attempt on this step, when one followed. */
  backoffMs?: number;
  detail?: string;
  retryAfterSec?: number;
}

export interface StageResilienceRecord {
  /**
   * Batch 18: quota reservation disclosures (allowed spends and
   * denials, lane + reason) for every gated provider attempt, in
   * order. Denial = that attempt made NO provider call.
   */
  quotaDisclosures?: string[];
  stage: string;
  modelRequested: string;
  modelUsed: string | null;
  providerUsed: string | null;
  attempts: AttemptRecord[];
  skipped: Array<{ step: string; reason: string }>;
  fellBack: boolean;
  /** Why the requested model did not answer, in plain words. Present whenever fellBack is true. */
  fallbackReason?: string;
  deadlineMs: number;
  elapsedMs: number;
  outcome: 'ok' | 'failed';
  /** The user-facing line (failure mode #26 wording when the cause was an overload). */
  userMessage?: string;
}

export class StageChainError extends Error {
  record: StageResilienceRecord;
  constructor(message: string, record: StageResilienceRecord) {
    super(message);
    this.name = 'StageChainError';
    this.record = record;
  }
}

export interface RunChainOptions<T> {
  stage: string;
  steps: ChainStep<T>[];
  /** Hard deadline for the whole stage, retries and fallbacks included (placeholder). */
  deadlineMs: number;
  /** Longest a single call may take. */
  attemptTimeoutMs: number;
  /** Retries on the same model for a transient error. DIAGNOSIS_R12.md §4.2: 2. */
  maxRetries?: number;
  breaker?: CircuitBreaker;
  /** With true, a quota 429 on a step also skips the rest of its key group. */
  stopGroupOn429?: boolean;
  /**
   * Gate for every step, for example a per-client data-egress switch: a fallback must
   * never send data to a provider the flag forbids. No such flag exists in this
   * codebase yet; the hook is here so it can be wired without touching the chain.
   */
  allowStep?: (step: { id: string; provider: string; model: string }) => { allowed: boolean; reason?: string };
  /**
   * Batch 18 quota discipline (ears-lane pattern, batch 17): called
   * BEFORE every attempt on a gated step (multiLlm gates Gemini
   * steps against the shared quota lane), including transient
   * retries and auth key-2 attempts — every provider attempt is
   * counted before it is made. Denial = NO provider call for that
   * attempt, the rest of that provider's steps are skipped with the
   * same disclosed reason (denial is a lane state, not a per-model
   * state), and the chain continues to other providers unless
   * stopChainOnQuotaDenial is set. Return null/undefined for steps
   * that draw no quota (non-Gemini seats draw a different pool).
   */
  reserveAttempt?: (
    step: { id: string; provider: string; model: string },
    attempt: number
  ) => { allowed: boolean; disclosure: string } | null | undefined;
  /** Capped enhancer lanes (eyes vision): denial stops the whole chain. */
  stopChainOnQuotaDenial?: boolean;
  /**
   * Batch 18: providers for which a quota 429 stops ALL further
   * steps of that provider in this chain — no second-model and no
   * key-2 bypass (multiLlm passes Gemini; per-model-quota free seats
   * like Groq keep their existing per-model group behaviour).
   */
  stopProviderOn429?: (provider: string) => boolean;
  /**
   * Timeout blocking scope. Default 'provider': a hung seat blocks
   * its sibling models so the next provider gets the remaining
   * budget. 'step' (vision chains, 18 Dec 2026): the sibling model
   * still gets its attempt — a model-specific hang (gemini-4-
   * hydrogen eyes timeout while Flash-Lite was healthy) must not
   * blind a stage whose only provider is Gemini. Quota reservation
   * and the stage deadline still bound the sibling attempt.
   */
  timeoutScope?: 'provider' | 'step';
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  rng?: () => number;
  onAttempt?: (a: AttemptRecord) => void;
  /** Wording for a user-facing line when the requested model was overloaded (failure mode #26). */
  overloadMessage?: (fallbackModel: string | null) => string;
}

const MIN_ATTEMPT_BUDGET_MS = 1500;
/** Batch 60 (batch59 hunt item 5): hard finite caps. Infinity
 * maxRetries previously looped a failing step forever (retry hang /
 * quota burn) and a NaN deadline never tripped the budget check.
 * Corrupt values sanitize to disclosed defaults; +Infinity caps. */
export const MAX_CHAIN_RETRIES = 5;
export const MAX_CHAIN_DEADLINE_MS = 300_000;
export const MAX_ATTEMPT_TIMEOUT_MS = 120_000;
const boundedRetries = (v: unknown): number => {
  if (v === undefined) return 2;
  if (v === Infinity) return MAX_CHAIN_RETRIES;
  if (typeof v === 'number' && Number.isFinite(v)) {
    return Math.min(MAX_CHAIN_RETRIES, Math.max(0, Math.floor(v)));
  }
  return 2;
};
const boundedMs = (v: unknown, fallback: number, cap: number): number => {
  if (v === Infinity) return cap;
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return Math.min(v, cap);
  return fallback;
};

function short(text: string, n = 200): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, n);
}

/**
 * Runs one stage through its fallback chain. Returns the first success together with
 * a complete StageResilienceRecord; throws StageChainError (with the same record)
 * when every step failed, was skipped, or the deadline ran out.
 */
export async function runStageWithFallbackChain<T>(
  opts: RunChainOptions<T>
): Promise<{ result: T; record: StageResilienceRecord }> {
  // Batch 60: corrupt opts/steps/clock/sleep never throw raw, never
  // echo, and never hang — bounds above, safe labels in the record,
  // and no provider call at all when no valid step exists.
  const rawOpts: unknown = (typeof opts === 'object' && opts !== null
    && !Array.isArray(opts)) ? opts : {};
  // Batch 96: snapshot opts/steps getter-safely — throwing
  // getters never echo; a corrupt egress/quota gate fails closed
  // (step skipped / attempt denied), never silently ungated.
  const snapOpt = (key: string): unknown => {
    const s = snapField(rawOpts, key);
    return s.corrupt ? undefined : s.value;
  };
  const allowSnap = snapField(rawOpts, 'allowStep');
  const reserveSnap = snapField(rawOpts, 'reserveAttempt');
  const stopProviderSnap = snapField(rawOpts, 'stopProviderOn429');
  const o: RunChainOptions<T> = {
    stage: snapOpt('stage') as string,
    steps: snapOpt('steps') as ChainStep<T>[],
    deadlineMs: snapOpt('deadlineMs') as number,
    attemptTimeoutMs: snapOpt('attemptTimeoutMs') as number,
    maxRetries: snapOpt('maxRetries') as number | undefined,
    breaker: snapOpt('breaker') as CircuitBreaker | undefined,
    stopGroupOn429: snapOpt('stopGroupOn429') as boolean | undefined,
    allowStep: allowSnap.corrupt
      ? () => ({ allowed: false })
      : allowSnap.value as RunChainOptions<T>['allowStep'],
    reserveAttempt: reserveSnap.corrupt
      ? () => ({ allowed: false, disclosure: 'quota disclosure withheld' })
      : reserveSnap.value as RunChainOptions<T>['reserveAttempt'],
    stopChainOnQuotaDenial: snapOpt('stopChainOnQuotaDenial') as boolean | undefined,
    stopProviderOn429: stopProviderSnap.corrupt
      ? () => true
      : stopProviderSnap.value as RunChainOptions<T>['stopProviderOn429'],
    // Corrupt scope reads as the default provider blocking, never
    // as an accidental sibling-retry licence.
    timeoutScope: snapOpt('timeoutScope') === 'step' ? 'step' : 'provider',
    now: snapOpt('now') as RunChainOptions<T>['now'],
    sleep: snapOpt('sleep') as RunChainOptions<T>['sleep'],
    rng: snapOpt('rng') as RunChainOptions<T>['rng'],
    onAttempt: snapOpt('onAttempt') as RunChainOptions<T>['onAttempt'],
    overloadMessage: snapOpt('overloadMessage') as RunChainOptions<T>['overloadMessage'],
  };
  const rawNow = typeof o.now === 'function' ? o.now : Date.now;
  const now = (): number => {
    try {
      const t = rawNow();
      return typeof t === 'number' && Number.isFinite(t) ? t : Date.now();
    } catch { return Date.now(); }
  };
  const rawSleep = typeof o.sleep === 'function'
    ? o.sleep : ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const sleep = async (ms: number): Promise<void> => {
    const wait = typeof ms === 'number' && Number.isFinite(ms)
      ? Math.min(Math.max(0, ms), MAX_CHAIN_DEADLINE_MS) : 0;
    try { await rawSleep(wait); } catch { /* a broken sleep never masks the chain record */ }
  };
  const maxRetries = boundedRetries(o.maxRetries);
  const deadlineMs = boundedMs(o.deadlineMs, 60_000, MAX_CHAIN_DEADLINE_MS);
  const attemptTimeoutMs = boundedMs(o.attemptTimeoutMs, 10_000, MAX_ATTEMPT_TIMEOUT_MS);
  const stage = safeLabel(o.stage, 'stage withheld', 100);
  const groupAliases = new Map<string, string>();
  const safeGroup = (v: unknown, kind: string): string | undefined => {
    if (typeof v !== 'string' || !v) return undefined;
    const safe = safeLabel(v, '');
    if (safe) return safe;
    // Preserve grouping semantics without echoing the raw group id.
    if (!groupAliases.has(v)) groupAliases.set(v, `${kind} withheld ${groupAliases.size + 1}`);
    return groupAliases.get(v);
  };
  const steps: ChainStep<T>[] = (Array.isArray(o.steps) ? o.steps : [])
    .slice(0, 100)
    .flatMap((rawStep, i) => {
      if (typeof rawStep !== 'object' || rawStep === null) return [];
      const field = (key: string): unknown => {
        const s = snapField(rawStep, key);
        return s.corrupt ? undefined : s.value;
      };
      const invoke = field('invoke');
      if (typeof invoke !== 'function') return [];
      return [{
        id: safeLabel(field('id'), `step withheld ${i + 1}`),
        provider: safeLabel(field('provider'), 'provider withheld', 100),
        model: safeLabel(field('model'), 'model withheld', 100),
        keyGroup: safeGroup(field('keyGroup'), 'key group'),
        credentialId: safeGroup(field('credentialId'), 'credential'),
        invoke: invoke as ChainStep<T>['invoke'],
      }];
    });
  const breaker = (typeof o.breaker === 'object' && o.breaker !== null)
    ? o.breaker : undefined;
  const breakerCall = (fn: (() => void) | undefined): void => {
    try { fn?.(); } catch { /* breaker faults never mask the record */ }
  };
  const notifyAttempt = (a: AttemptRecord): void => {
    try { o.onAttempt?.(a); } catch { /* observer faults never mask the record */ }
  };
  const startedAt = now();
  const deadlineAt = startedAt + deadlineMs;
  const requested = steps[0];

  const record: StageResilienceRecord = {
    stage,
    modelRequested: requested ? requested.model : 'none',
    modelUsed: null,
    providerUsed: null,
    attempts: [],
    skipped: [],
    quotaDisclosures: [],
    fellBack: false,
    deadlineMs,
    elapsedMs: 0,
    outcome: 'failed',
  };

  const blockedGroups = new Map<string, string>();
  // Account-level failures (402 no balance, 401/403 key rejected) bench the
  // whole provider for this stage, even across per-model key groups — live
  // 8 Dec 2026: Meta 402 / Grok 400 were re-tried on every stage and model.
  const blockedProviders = new Map<string, string>();
  const blockedCredentials = new Map<string, string>();
  const credentialKey = (step: ChainStep<T>) =>
    `${step.provider}:${step.credentialId ?? step.provider}`;
  let deadlineHit = false;
  let quotaStopped = false;

  const finish = (outcome: 'ok' | 'failed', used?: ChainStep<T>): StageResilienceRecord => {
    const elapsed = now() - startedAt;
    record.elapsedMs = Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0;
    record.outcome = outcome;
    if (used) {
      record.modelUsed = used.model;
      record.providerUsed = used.provider;
      record.fellBack = requested ? used.id !== requested.id : false;
    }
    if (record.fellBack || outcome === 'failed') {
      record.fallbackReason = buildFallbackReason(record, requested);
    }
    if (record.fellBack && typeof o.overloadMessage === 'function'
      && requestedWasOverloaded(record, requested)) {
      try {
        const message = safeLabel(o.overloadMessage(record.modelUsed), '', 500);
        if (message) record.userMessage = message;
      } catch { /* wording faults never mask the record */ }
    }
    return record;
  };

  for (let si = 0; si < steps.length; si++) {
    const step = steps[si];
    const isLast = si === steps.length - 1;

    if (blockedProviders.has(step.provider)) {
      record.skipped.push({ step: step.id, reason: blockedProviders.get(step.provider) as string });
      continue;
    }
    if (blockedCredentials.has(credentialKey(step))) {
      record.skipped.push({ step: step.id, reason: blockedCredentials.get(credentialKey(step)) as string });
      continue;
    }
    if (step.keyGroup && blockedGroups.has(step.keyGroup)) {
      record.skipped.push({ step: step.id, reason: blockedGroups.get(step.keyGroup) as string });
      continue;
    }
    if (typeof o.allowStep === 'function') {
      let gate: { allowed: boolean; reason?: string } | null = null;
      try {
        gate = o.allowStep({ id: step.id, provider: step.provider, model: step.model });
      } catch { gate = null; }
      // A corrupt/throwing gate fails closed: the step is skipped,
      // its reason withheld, never echoed. Batch 96: result fields
      // snapshot getter-safely too.
      const gateAllowed = snapField(gate, 'allowed');
      const gateReason = snapField(gate, 'reason');
      if (!gate || typeof gate !== 'object' || gateAllowed.corrupt
        || gateAllowed.value !== true) {
        record.skipped.push({
          step: step.id,
          reason: safeLabel(gateReason.corrupt ? undefined : gateReason.value,
            'blocked by the data-egress setting', 300),
        });
        continue;
      }
    }
    if (breaker) {
      let allowed = false;
      try { allowed = breaker.allow(step.id)?.allowed === true; } catch { allowed = false; }
      if (!allowed) {
        if (!isLast) {
          record.skipped.push({ step: step.id, reason: 'circuit open after repeated 503s; skipped during the cool-down' });
          continue;
        }
        record.skipped.push({ step: step.id, reason: 'circuit open, but it is the last step left, so it was tried anyway' });
      }
    }

    for (let retry = 0; retry <= maxRetries; retry++) {
      const remaining = deadlineAt - now();
      if (remaining < MIN_ATTEMPT_BUDGET_MS) {
        breakerCall(() => breaker?.release(step.id));
        deadlineHit = true;
        break;
      }
      const t0 = now();
      const attemptNo = retry + 1;
      if (typeof o.reserveAttempt === 'function') {
        let reservation: { allowed: boolean; disclosure: string } | null | undefined;
        try {
          reservation = o.reserveAttempt(
            { id: step.id, provider: step.provider, model: step.model },
            attemptNo
          );
        } catch { reservation = { allowed: false, disclosure: 'quota disclosure withheld' }; }
        if (reservation !== null && reservation !== undefined) {
          // Corrupt reservation shapes fail closed as a denial; the
          // disclosure is withheld whole when it is not safe text.
          const resAllowed = snapField(reservation, 'allowed');
          const resDisclosure = snapField(reservation, 'disclosure');
          const allowed = typeof reservation === 'object'
            && !resAllowed.corrupt && resAllowed.value === true;
          const disclosure = safeLabel(
            resDisclosure.corrupt ? undefined : resDisclosure.value,
            'quota disclosure withheld', 500);
          record.quotaDisclosures!.push(
            allowed
              ? `quota: ${step.id} attempt ${attemptNo} reserved before the call (${disclosure})`
              : `quota DENIED for ${step.id} attempt ${attemptNo} — no provider call made (${disclosure})`
          );
          if (!allowed) {
            breakerCall(() => breaker?.release(step.id));
            const reason = `quota budget denied — no provider call made (${disclosure})`;
            record.skipped.push({ step: step.id, reason });
            // Lane denial is not per-model/per-key: remaining steps of
            // this provider would each re-ask and re-deny. Block them
            // with the same reason instead of pretending to try.
            blockedProviders.set(step.provider, reason);
            if (o.stopChainOnQuotaDenial === true) quotaStopped = true;
            break;
          }
        }
      }
      try {
        const result = await step.invoke({ timeoutMs: Math.max(MIN_ATTEMPT_BUDGET_MS, Math.min(attemptTimeoutMs, remaining)) });
        const a: AttemptRecord = {
          step: step.id,
          provider: step.provider,
          model: step.model,
          attempt: attemptNo,
          status: 'ok',
          ms: Math.max(0, now() - t0),
        };
        record.attempts.push(a);
        notifyAttempt(a);
        breakerCall(() => breaker?.recordSuccess(step.id));
        return { result, record: finish('ok', step) };
      } catch (err) {
        const info = parseProviderError(err);
        const cls = classifyError(info);
        const a: AttemptRecord = {
          step: step.id,
          provider: step.provider,
          model: step.model,
          attempt: attemptNo,
          status: info.status || 0,
          errorClass: cls,
          ms: Math.max(0, now() - t0),
          detail: short(info.detail),
          retryAfterSec: info.retryAfterSec,
        };
        record.attempts.push(a);
        if (cls === 'retry') breakerCall(() => breaker?.recordFailure(step.id));
        else breakerCall(() => breaker?.release(step.id));

        if (cls === 'retry' && retry < maxRetries) {
          const wait = computeBackoffMs(retry + 1, { retryAfterSec: info.retryAfterSec, rng: o.rng });
          if (deadlineAt - now() - wait < MIN_ATTEMPT_BUDGET_MS) {
            notifyAttempt(a);
            deadlineHit = true;
            break;
          }
          a.backoffMs = wait;
          notifyAttempt(a);
          await sleep(wait);
          continue;
        }
        notifyAttempt(a);
        if (cls === 'timeout' && o.timeoutScope !== 'step') {
          // A hung seat likely means the provider is stalled; trying
          // its sibling models burns the whole stage deadline and
          // starves the next provider (chaos test, review-fix round).
          // Vision chains opt out (timeoutScope 'step'): there the
          // sibling model is the only remaining seat that can see.
          blockedProviders.set(
            step.provider,
            'timed out on an earlier model of the same provider; skipped so the next provider gets the remaining budget'
          );
        }
        if ([401, 402, 403].includes(info.status)) {
          blockedCredentials.set(
            credentialKey(step),
            info.status === 402
              ? 'no balance / quota exhausted (HTTP 402) on an earlier step with the same credential'
              : `key rejected (HTTP ${info.status}) on an earlier step with the same credential`
          );
        }
        let stopProvider = false;
        if (cls === 'quota' && typeof o.stopProviderOn429 === 'function') {
          try { stopProvider = o.stopProviderOn429(step.provider) === true; }
          catch { stopProvider = true; }
        }
        if (cls === 'quota' && stopProvider) {
          blockedProviders.set(
            step.provider,
            'quota 429 on an earlier step of the same provider — no retry on another model or the second key (spend already counted)'
          );
        }
        if (step.keyGroup) {
          if ([400, 401, 402, 403].includes(info.status)) {
            blockedGroups.set(step.keyGroup, `HTTP ${info.status} on an earlier step of the same key`);
          } else if (cls === 'quota' && o.stopGroupOn429 === true) {
            blockedGroups.set(step.keyGroup, 'quota 429 on an earlier step of the same key');
          }
        }
        break; // next step
      }
    }
    if (deadlineHit || quotaStopped) break;
  }

  finish('failed');
  const why = quotaStopped
    ? 'The quota budget denied this lane — no provider call was made.'
    : deadlineHit
      ? `The ${Math.round(deadlineMs / 1000)}s stage deadline was reached.`
      : 'Every model in the chain failed or was skipped.';
  throw new StageChainError(
    `${stage}: ${why} ${summarizeAttempts(record).join(' -> ')}`.trim(),
    record
  );
}

function requestedWasOverloaded(record: StageResilienceRecord, requested?: ChainStep<unknown>): boolean {
  if (!requested) return false;
  return record.attempts.some((a) => a.step === requested.id && (a.status === 503 || a.status === 500 || a.status === 504));
}

function buildFallbackReason(record: StageResilienceRecord, requested?: ChainStep<unknown>): string {
  if (!requested) return 'No model was configured for this stage.';
  const mine = record.attempts.filter((a) => a.step === requested.id);
  if (mine.length === 0) {
    const skip = record.skipped.find((s) => s.step === requested.id);
    return `${requested.model} was not called: ${skip ? skip.reason : 'it was not available'}.`;
  }
  const last = mine[mine.length - 1];
  const how = mine.length === 1 ? '1 attempt' : `${mine.length} attempts`;
  const status = last.status === 'ok' ? 'ok' : last.status ? `HTTP ${last.status}` : last.errorClass === 'timeout' ? 'timed out' : 'error';
  return `${requested.model} failed (${status}) after ${how}.`;
}

/** One line per attempt, e.g. "gemini-4-hydrogen: 503 (retry in 812 ms)".
 * Batch 60 (batch59 hunt item 5): null/corrupt records never throw
 * and phone/guarantee step or reason text is withheld, never echoed. */
export function summarizeAttempts(record: StageResilienceRecord): string[] {
  if (typeof record !== 'object' || record === null || Array.isArray(record)) {
    return ['attempt record unavailable — withheld'];
  }
  // Batch 96: record/entry fields snapshot getter-safely.
  const field = (obj: unknown, key: string): unknown => {
    const s = snapField(obj, key);
    return s.corrupt ? undefined : s.value;
  };
  const lines: string[] = [];
  const attemptsRaw = field(record, 'attempts');
  const attempts = Array.isArray(attemptsRaw) ? attemptsRaw.slice(0, 200) : [];
  for (const a of attempts) {
    if (typeof a !== 'object' || a === null) {
      lines.push('step withheld: error');
      continue;
    }
    const aStatus = field(a, 'status');
    const backoffMs = field(a, 'backoffMs');
    const status = aStatus === 'ok' ? 'OK'
      : validStatus(aStatus) ? `HTTP ${aStatus}`
      : field(a, 'errorClass') === 'timeout' ? 'timed out' : 'error';
    const wait = typeof backoffMs === 'number' && Number.isFinite(backoffMs)
      && backoffMs > 0 && backoffMs <= BACKOFF_MAX_RETRY_AFTER_MS
      ? ` (retry in ${Math.round(backoffMs)} ms)` : '';
    lines.push(`${safeLabel(field(a, 'step'), 'step withheld')}: ${status}${wait}`);
  }
  const skippedRaw = field(record, 'skipped');
  const skipped = Array.isArray(skippedRaw) ? skippedRaw.slice(0, 200) : [];
  for (const s of skipped) {
    if (typeof s !== 'object' || s === null) {
      lines.push('step withheld: skipped (reason withheld)');
      continue;
    }
    lines.push(`${safeLabel(field(s, 'step'), 'step withheld')}: skipped (${safeLabel(field(s, 'reason'), 'reason withheld', 300)})`);
  }
  return lines;
}

/** The plain line the run view prints for one stage. Null/corrupt
 * records and sensitive stage/model/reason text are withheld. */
export function describeStageRecord(record: StageResilienceRecord): string {
  if (typeof record !== 'object' || record === null || Array.isArray(record)) {
    return 'stage record unavailable — withheld';
  }
  const field = (obj: unknown, key: string): unknown => {
    const s = snapField(obj, key);
    return s.corrupt ? undefined : s.value;
  };
  const stage = safeLabel(field(record, 'stage'), 'stage withheld', 100);
  const modelUsed = safeLabel(field(record, 'modelUsed'), 'model withheld', 100);
  const modelRequested = safeLabel(field(record, 'modelRequested'), 'model withheld', 100);
  const fallbackReason = safeLabel(field(record, 'fallbackReason'), '', 500);
  const attemptsRaw = field(record, 'attempts');
  const attempts = Array.isArray(attemptsRaw) ? attemptsRaw : [];
  const retries = attempts.filter(
    (a) => typeof a === 'object' && a !== null && field(a, 'status') !== 'ok').length;
  const outcome = field(record, 'outcome');
  if (outcome === 'failed') {
    return `${stage}: failed. ${fallbackReason}`.trim();
  }
  if (outcome !== 'ok') {
    return `${stage}: outcome unavailable — withheld`;
  }
  if (field(record, 'fellBack') === true) {
    return `${stage}: ${modelUsed} (fallback from ${modelRequested}: ${fallbackReason || 'unavailable'})`;
  }
  if (retries > 0) {
    return `${stage}: ${modelUsed} (answered after ${retries} failed attempt${retries === 1 ? '' : 's'}; no fallback)`;
  }
  return `${stage}: ${modelUsed}`;
}
