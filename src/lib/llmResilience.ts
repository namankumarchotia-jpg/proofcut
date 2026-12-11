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
export function parseProviderError(err: unknown): ProviderErrorInfo {
  const errObj = err as { status?: unknown; code?: unknown; message?: unknown } | null;
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  let status = typeof errObj?.status === 'number' ? errObj.status : 0;
  let code = typeof errObj?.code === 'string' ? errObj.code : '';
  let message = raw;
  let retryAfterSec: number | undefined;
  const quotaBits: string[] = [];

  const first = raw.indexOf('{');
  const last = raw.lastIndexOf('}');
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
      if (e) {
        if (typeof e.code === 'number') status = e.code;
        if (e.status) code = e.status;
        if (e.message) message = e.message;
        for (const d of e.details ?? []) {
          if (typeof d.retryDelay === 'string') {
            const m = d.retryDelay.match(/([\d.]+)s/);
            if (m) retryAfterSec = Math.ceil(Number(m[1]));
          }
          for (const v of d.violations ?? []) {
            const bit = [v.quotaId || v.quotaMetric, v.quotaValue !== undefined ? `limit=${v.quotaValue}` : '']
              .filter(Boolean)
              .join(', ');
            if (bit) quotaBits.push(bit);
          }
        }
      }
    } catch {
      // Partial JSON: fall back to the raw message below.
    }
  }

  if (!status) {
    const http = raw.match(/HTTP\s+(\d{3})/i);
    if (http) status = Number(http[1]);
    else if (/RESOURCE_EXHAUSTED|\b429\b/.test(raw)) status = 429;
    else if (/UNAVAILABLE|\b503\b/.test(raw)) status = 503;
    else if (/DEADLINE_EXCEEDED|\b504\b/.test(raw)) status = 504;
    else if (/PERMISSION_DENIED|\b403\b/.test(raw)) status = 403;
    else if (/UNAUTHENTICATED|\b401\b/.test(raw)) status = 401;
    else if (/NOT_FOUND|\b404\b/.test(raw)) status = 404;
    else if (/INVALID_ARGUMENT|\b400\b/.test(raw)) status = 400;
    else if (/ECONNRESET|fetch failed|ETIMEDOUT/.test(raw)) status = 503;
  }
  const detail = quotaBits.length > 0 ? `${message} [Quota details: ${quotaBits.join(' | ')}]` : message;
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
  if (/timed out after|aborted due to timeout/i.test(info.message)) return 'timeout';
  if (info.status === 429 || info.code === 'RESOURCE_EXHAUSTED') return 'quota';
  if ([500, 503, 504, 408].includes(info.status)) return 'retry';
  if (info.code === 'UNAVAILABLE') return 'retry';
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
 * Exponential backoff with full jitter. `retryNumber` is 1 for the first retry.
 * A retry delay given by the response is honoured as a minimum.
 */
export function computeBackoffMs(retryNumber: number, opts: BackoffOptions = {}): number {
  const base = opts.baseMs ?? 1000;
  const max = opts.maxMs ?? 8000;
  const floor = opts.floorMs ?? 250;
  const rng = opts.rng ?? Math.random;
  const ceiling = Math.min(max, base * 2 ** Math.max(0, retryNumber - 1));
  const jittered = Math.max(floor, Math.round(rng() * ceiling));
  const asked = opts.retryAfterSec ? Math.round(opts.retryAfterSec * 1000) : 0;
  return Math.max(jittered, asked);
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
    this.threshold = opts.failureThreshold ?? 3;
    this.windowMs = opts.windowMs ?? 120_000;
    this.cooldownMs = opts.cooldownMs ?? 60_000;
    this.now = opts.now ?? Date.now;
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
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  rng?: () => number;
  onAttempt?: (a: AttemptRecord) => void;
  /** Wording for a user-facing line when the requested model was overloaded (failure mode #26). */
  overloadMessage?: (fallbackModel: string | null) => string;
}

const MIN_ATTEMPT_BUDGET_MS = 1500;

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
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const maxRetries = opts.maxRetries ?? 2;
  const startedAt = now();
  const deadlineAt = startedAt + opts.deadlineMs;
  const requested = opts.steps[0];

  const record: StageResilienceRecord = {
    stage: opts.stage,
    modelRequested: requested ? requested.model : 'none',
    modelUsed: null,
    providerUsed: null,
    attempts: [],
    skipped: [],
    fellBack: false,
    deadlineMs: opts.deadlineMs,
    elapsedMs: 0,
    outcome: 'failed',
  };

  const blockedGroups = new Map<string, string>();
  // Account-level failures (402 no balance, 401/403 key rejected) bench the
  // whole provider for this stage, even across per-model key groups — live
  // 8 Dec 2026: Meta 402 / Grok 400 were re-tried on every stage and model.
  const blockedProviders = new Map<string, string>();
  let deadlineHit = false;

  const finish = (outcome: 'ok' | 'failed', used?: ChainStep<T>): StageResilienceRecord => {
    record.elapsedMs = now() - startedAt;
    record.outcome = outcome;
    if (used) {
      record.modelUsed = used.model;
      record.providerUsed = used.provider;
      record.fellBack = requested ? used.id !== requested.id : false;
    }
    if (record.fellBack || outcome === 'failed') {
      record.fallbackReason = buildFallbackReason(record, requested);
    }
    if (record.fellBack && opts.overloadMessage && requestedWasOverloaded(record, requested)) {
      record.userMessage = opts.overloadMessage(record.modelUsed);
    }
    return record;
  };

  for (let si = 0; si < opts.steps.length; si++) {
    const step = opts.steps[si];
    const isLast = si === opts.steps.length - 1;

    if (blockedProviders.has(step.provider)) {
      record.skipped.push({ step: step.id, reason: blockedProviders.get(step.provider) as string });
      continue;
    }
    if (step.keyGroup && blockedGroups.has(step.keyGroup)) {
      record.skipped.push({ step: step.id, reason: blockedGroups.get(step.keyGroup) as string });
      continue;
    }
    const gate = opts.allowStep?.({ id: step.id, provider: step.provider, model: step.model });
    if (gate && !gate.allowed) {
      record.skipped.push({ step: step.id, reason: gate.reason ?? 'blocked by the data-egress setting' });
      continue;
    }
    if (opts.breaker) {
      const b = opts.breaker.allow(step.id);
      if (!b.allowed) {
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
        opts.breaker?.release(step.id);
        deadlineHit = true;
        break;
      }
      const t0 = now();
      const attemptNo = retry + 1;
      try {
        const result = await step.invoke({ timeoutMs: Math.max(MIN_ATTEMPT_BUDGET_MS, Math.min(opts.attemptTimeoutMs, remaining)) });
        const a: AttemptRecord = {
          step: step.id,
          provider: step.provider,
          model: step.model,
          attempt: attemptNo,
          status: 'ok',
          ms: now() - t0,
        };
        record.attempts.push(a);
        opts.onAttempt?.(a);
        opts.breaker?.recordSuccess(step.id);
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
          ms: now() - t0,
          detail: short(info.detail),
          retryAfterSec: info.retryAfterSec,
        };
        record.attempts.push(a);
        if (cls === 'retry') opts.breaker?.recordFailure(step.id);
        else opts.breaker?.release(step.id);

        if (cls === 'retry' && retry < maxRetries) {
          const wait = computeBackoffMs(retry + 1, { retryAfterSec: info.retryAfterSec, rng: opts.rng });
          if (deadlineAt - now() - wait < MIN_ATTEMPT_BUDGET_MS) {
            opts.onAttempt?.(a);
            deadlineHit = true;
            break;
          }
          a.backoffMs = wait;
          opts.onAttempt?.(a);
          await sleep(wait);
          continue;
        }
        opts.onAttempt?.(a);
        if (cls === 'timeout') {
          // A hung seat likely means the provider is stalled; trying
          // its sibling models burns the whole stage deadline and
          // starves the next provider (chaos test, review-fix round).
          blockedProviders.set(
            step.provider,
            'timed out on an earlier model of the same provider; skipped so the next provider gets the remaining budget'
          );
        }
        if ([401, 402, 403].includes(info.status)) {
          blockedProviders.set(
            step.provider,
            info.status === 402
              ? 'no balance / quota exhausted (HTTP 402) on an earlier step of the same provider'
              : `key rejected (HTTP ${info.status}) on an earlier step of the same provider`
          );
        }
        if (step.keyGroup) {
          if ([400, 401, 402, 403].includes(info.status)) {
            blockedGroups.set(step.keyGroup, `HTTP ${info.status} on an earlier step of the same key`);
          } else if (cls === 'quota' && opts.stopGroupOn429) {
            blockedGroups.set(step.keyGroup, 'quota 429 on an earlier step of the same key');
          }
        }
        break; // next step
      }
    }
    if (deadlineHit) break;
  }

  finish('failed');
  const why = deadlineHit
    ? `The ${Math.round(opts.deadlineMs / 1000)}s stage deadline was reached.`
    : 'Every model in the chain failed or was skipped.';
  throw new StageChainError(
    `${opts.stage}: ${why} ${summarizeAttempts(record).join(' -> ')}`.trim(),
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

/** One line per attempt, e.g. "gemini-4-hydrogen: 503 (retry in 812 ms)". */
export function summarizeAttempts(record: StageResilienceRecord): string[] {
  const lines: string[] = [];
  for (const a of record.attempts) {
    const status = a.status === 'ok' ? 'OK' : a.status ? `HTTP ${a.status}` : a.errorClass === 'timeout' ? 'timed out' : 'error';
    const wait = a.backoffMs ? ` (retry in ${a.backoffMs} ms)` : '';
    lines.push(`${a.step}: ${status}${wait}`);
  }
  for (const s of record.skipped) lines.push(`${s.step}: skipped (${s.reason})`);
  return lines;
}

/** The plain line the run view prints for one stage. */
export function describeStageRecord(record: StageResilienceRecord): string {
  const retries = record.attempts.filter((a) => a.status !== 'ok').length;
  if (record.outcome === 'failed') {
    return `${record.stage}: failed. ${record.fallbackReason ?? ''}`.trim();
  }
  if (record.fellBack) {
    return `${record.stage}: ${record.modelUsed} (fallback from ${record.modelRequested}: ${record.fallbackReason ?? 'unavailable'})`;
  }
  if (retries > 0) {
    return `${record.stage}: ${record.modelUsed} (answered after ${retries} failed attempt${retries === 1 ? '' : 's'}; no fallback)`;
  }
  return `${record.stage}: ${record.modelUsed}`;
}
