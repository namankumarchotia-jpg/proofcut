/**
 * Search Grounding policy (Round 13, DIAGNOSIS_R12.md §4.3).
 *
 * A grounding 429 that repeats run after run is almost certainly not a transient rate
 * limit: the likely cause is that grounded search has a quota of zero on this key's
 * tier (forum + docs snippet, "likely, not proven" — the project's own AI Studio Rate
 * Limits page is the proof). Retrying cannot fix that and wastes time in a run that
 * takes about 86 s. The policy:
 *
 *   1. Probe once and cache the answer (available / quota-zero-or-exhausted /
 *      rate-limited-now); re-probe after a day or on demand. No probe on every reel.
 *   2. Tell the two 429s apart. Only a payload that clearly says "per minute" is
 *      treated as a per-minute limit. Anything unclear is treated as quota: no loop.
 *   3. Grounding is optional, never required (D1). Without it the script stage runs
 *      in ungrounded mode.
 *   4. Ungrounded mode is strict about claims. Of the two options the diagnosis
 *      offers, this app uses FLAGGING: every sentence that carries a figure, a rate,
 *      a date or (heuristically) a named product is labelled "unverified — no search
 *      grounding" in the run view. Nothing is blocked and nothing can be hidden. The
 *      scanner is pattern-based: it can miss a claim and can flag harmless text.
 *   5. At most one grounded call per run; grounded results are cached per
 *      (creator, topic, day).
 *
 * Nothing here talks to the network. The cache sits behind a tiny store interface so
 * the server can persist it to disk and the tests can use memory.
 */

export type Grounding429Kind = 'per_minute' | 'quota_zero_or_exhausted';

export interface Grounding429Verdict {
  kind: Grounding429Kind;
  retryAfterSec?: number;
  reason: string;
}

/**
 * Splits a grounding 429 into per-minute vs quota. Only a payload that CLEARLY says
 * per-minute (and carries no daily/zero-limit marker) is per-minute; if the payload
 * does not clearly say which, it is treated as quota and the caller must not loop.
 */
export function classifyGrounding429(input: { retryAfterSec?: number; detail: string }): Grounding429Verdict {
  const text = input.detail.toLowerCase();
  const dailyOrZero = /perday|per day|daily|limit[=:\s]+0\b|free[_ ]?tier|quota exceeded for metric.*grounding/.test(text);
  const perMinute = /perminute|per minute|requests per minute|\brpm\b/.test(text);
  if (perMinute && !dailyOrZero) {
    return {
      kind: 'per_minute',
      retryAfterSec: input.retryAfterSec,
      reason: 'The payload names a per-minute limit; one short backoff is allowed.',
    };
  }
  return {
    kind: 'quota_zero_or_exhausted',
    reason: dailyOrZero
      ? 'The payload names a daily or zero quota; no retry.'
      : 'The payload does not clearly say per-minute, so it is treated as quota; no retry.',
  };
}

export type GroundingStatus = 'available' | 'quota_zero_or_exhausted' | 'rate_limited_now';

export interface GroundingProbeEntry {
  status: GroundingStatus;
  probedAt: string;
  /** For rate_limited_now: do not try again before this time. */
  retryNotBefore?: string;
  detail: string;
}

/** Re-probe after a day (placeholder). */
export const GROUNDING_PROBE_TTL_MS = 24 * 60 * 60 * 1000;
/** A per-minute limit with no retry delay given is not retried for this long (placeholder). */
export const GROUNDING_RATE_LIMIT_COOLDOWN_MS = 60 * 1000;
/** Grounded calls allowed per run. */
export const GROUNDING_CALLS_PER_RUN_CAP = 1;

export interface GroundingStore {
  read(): string | null;
  write(text: string): void;
}

export function createMemoryGroundingStore(): GroundingStore {
  let blob: string | null = null;
  return {
    read: () => blob,
    write: (t) => {
      blob = t;
    },
  };
}

interface PersistedGroundingState {
  probes: Record<string, GroundingProbeEntry>;
  results: Record<string, { cachedAt: string; payload: unknown }>;
}

export interface GroundingDecision {
  useGrounding: boolean;
  reason: string;
  /** True when the decision came from a cached probe instead of a fresh call. */
  fromCache: boolean;
  probe?: GroundingProbeEntry;
}

export class GroundingState {
  private readonly store: GroundingStore;
  private readonly now: () => number;

  constructor(store: GroundingStore, now: () => number = Date.now) {
    this.store = store;
    this.now = now;
  }

  private load(): PersistedGroundingState {
    try {
      const raw = this.store.read();
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedGroundingState;
        return { probes: parsed.probes ?? {}, results: parsed.results ?? {} };
      }
    } catch {
      // A corrupt cache is treated as empty.
    }
    return { probes: {}, results: {} };
  }

  private save(state: PersistedGroundingState): void {
    try {
      this.store.write(JSON.stringify(state));
    } catch {
      // The cache is an optimisation; a failed write never fails a run.
    }
  }

  /** `keyId` is the key source label ("platform" / "user_env"), never the key itself. */
  getProbe(keyId: string): GroundingProbeEntry | null {
    const entry = this.load().probes[keyId];
    if (!entry) return null;
    const age = this.now() - Date.parse(entry.probedAt);
    if (!Number.isFinite(age) || age > GROUNDING_PROBE_TTL_MS) return null;
    return entry;
  }

  recordProbe(keyId: string, entry: GroundingProbeEntry): void {
    const state = this.load();
    state.probes[keyId] = entry;
    this.save(state);
  }

  /** Whether this run should make its one grounded call. */
  decide(keyId: string, opts: { callsThisRun: number; capPerRun?: number }): GroundingDecision {
    const cap = opts.capPerRun ?? GROUNDING_CALLS_PER_RUN_CAP;
    if (opts.callsThisRun >= cap) {
      return { useGrounding: false, reason: `Grounded-call cap for this run reached (${cap}).`, fromCache: false };
    }
    const probe = this.getProbe(keyId);
    if (!probe) {
      return { useGrounding: true, reason: 'No cached probe; this run\'s single grounded call doubles as the probe.', fromCache: false };
    }
    if (probe.status === 'quota_zero_or_exhausted') {
      return {
        useGrounding: false,
        reason: `Search Grounding quota is zero or exhausted on this key (probed ${probe.probedAt}); not calling it again until the probe expires or Doctor re-probes.`,
        fromCache: true,
        probe,
      };
    }
    if (probe.status === 'rate_limited_now') {
      const until = probe.retryNotBefore ? Date.parse(probe.retryNotBefore) : 0;
      if (Number.isFinite(until) && this.now() < until) {
        return {
          useGrounding: false,
          reason: `Search Grounding is rate-limited until ${probe.retryNotBefore}.`,
          fromCache: true,
          probe,
        };
      }
      return { useGrounding: true, reason: 'The per-minute limit has passed; trying once.', fromCache: true, probe };
    }
    return { useGrounding: true, reason: 'Last probe said grounding is available.', fromCache: true, probe };
  }

  /** Applies the outcome of a grounded call (or a Doctor probe) to the cache. */
  recordOutcome(
    keyId: string,
    outcome: { ok: true } | { ok: false; verdict: Grounding429Verdict; detail: string }
  ): GroundingProbeEntry {
    const probedAt = new Date(this.now()).toISOString();
    let entry: GroundingProbeEntry;
    if (outcome.ok) {
      entry = { status: 'available', probedAt, detail: 'A grounded call succeeded.' };
    } else if (outcome.verdict.kind === 'per_minute') {
      const waitMs = outcome.verdict.retryAfterSec
        ? outcome.verdict.retryAfterSec * 1000
        : GROUNDING_RATE_LIMIT_COOLDOWN_MS;
      entry = {
        status: 'rate_limited_now',
        probedAt,
        retryNotBefore: new Date(this.now() + waitMs).toISOString(),
        detail: outcome.detail.slice(0, 240),
      };
    } else {
      entry = { status: 'quota_zero_or_exhausted', probedAt, detail: outcome.detail.slice(0, 240) };
    }
    this.recordProbe(keyId, entry);
    return entry;
  }

  /** Grounded results cached per (creator, topic, day) so a second run does not spend the call again. */
  getCachedResult<T>(topicKey: string): T | null {
    const hit = this.load().results[topicKey];
    return hit ? (hit.payload as T) : null;
  }

  setCachedResult(topicKey: string, payload: unknown): void {
    const state = this.load();
    // Keep the file small: only today's results matter, so drop other days.
    const day = topicKey.split('|')[1];
    for (const k of Object.keys(state.results)) {
      if (k.split('|')[1] !== day) delete state.results[k];
    }
    state.results[topicKey] = { cachedAt: new Date(this.now()).toISOString(), payload };
    this.save(state);
  }
}

export function buildGroundingTopicKey(input: { creatorId: string; day: string; focus?: string }): string {
  return `${input.creatorId}|${input.day}|${(input.focus ?? '').trim().toLowerCase().slice(0, 80)}`;
}

// ---------------------------------------------------------------------------
// Run record
// ---------------------------------------------------------------------------

export type RunGroundingStatus = 'ok' | 'skipped' | 'unavailable-429' | 'unavailable-error';

export interface GroundingRunRecord {
  status: RunGroundingStatus;
  reason: string;
  callsMade: number;
  callsCap: number;
  kind429?: Grounding429Kind;
  probeStatus?: GroundingStatus;
  probedAt?: string;
  /** True when the result came from this day's cache instead of a new call. */
  cachedResult: boolean;
  /** The run view prints "Facts not search-verified" whenever this is true. */
  factsNotSearchVerified: boolean;
}

export const FACTS_NOT_VERIFIED_LABEL = 'Facts not search-verified';
export const UNVERIFIED_CLAIM_LABEL = 'unverified — no search grounding';

export function buildGroundingRunRecord(input: {
  status: RunGroundingStatus;
  reason: string;
  callsMade: number;
  kind429?: Grounding429Kind;
  probe?: GroundingProbeEntry;
  cachedResult?: boolean;
  callsCap?: number;
}): GroundingRunRecord {
  return {
    status: input.status,
    reason: input.reason,
    callsMade: input.callsMade,
    callsCap: input.callsCap ?? GROUNDING_CALLS_PER_RUN_CAP,
    kind429: input.kind429,
    probeStatus: input.probe?.status,
    probedAt: input.probe?.probedAt,
    cachedResult: input.cachedResult ?? false,
    factsNotSearchVerified: input.status !== 'ok',
  };
}

/** The label for the Setup & Health row (status vocabulary: Working / Unavailable / ...). */
export function describeGroundingProbe(entry: GroundingProbeEntry | null): { status: 'Working' | 'Unavailable' | 'Waiting'; detail: string } {
  if (!entry) {
    return { status: 'Waiting', detail: 'Not probed yet. The first run, or Test Selected Key Connection, probes it once.' };
  }
  if (entry.status === 'available') {
    return { status: 'Working', detail: `Search Grounding: available, last probed ${entry.probedAt}.` };
  }
  if (entry.status === 'rate_limited_now') {
    return {
      status: 'Unavailable',
      detail: `Search Grounding: Unavailable — rate-limited (429), last probed ${entry.probedAt}; retry not before ${entry.retryNotBefore ?? 'a minute from then'}.`,
    };
  }
  return {
    status: 'Unavailable',
    detail: `Search Grounding: Unavailable — quota (429), last probed ${entry.probedAt}. Reels still run, ungrounded.`,
  };
}

// ---------------------------------------------------------------------------
// Ungrounded-mode claim scanner
// ---------------------------------------------------------------------------

export type ClaimKind = 'figure' | 'rate' | 'date' | 'named_product';

export interface UnverifiedClaim {
  /** Where the sentence sits, e.g. "hook", "scene 2 voice", "scene 3 on-screen". */
  where: string;
  text: string;
  kinds: ClaimKind[];
  label: typeof UNVERIFIED_CLAIM_LABEL;
}

const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec';
const DAYS_AND_COMMON = new Set([
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'india', 'indian', 'hindi', 'hinglish', 'english', 'instagram', 'youtube', 'google',
]);

function detectKinds(sentence: string): ClaimKind[] {
  const kinds: ClaimKind[] = [];
  const lower = sentence.toLowerCase();

  if (/%|\bper ?cent\b|\bcagr\b|\bxirr\b|\bp\.a\.|interest rate|expense ratio|\byield\b/.test(lower)) kinds.push('rate');
  if (
    /[₹$€£]|\brs\.?\s?\d|\binr\b|\busd\b|\d/.test(sentence) ||
    /\b(hundred|thousand|lakh|lakhs|crore|crores|million|billion|trillion)\b/.test(lower)
  ) {
    kinds.push('figure');
  }
  if (new RegExp(`\\b(19|20)\\d{2}\\b|\\b(${MONTHS})\\b\\s*\\d{0,4}|\\bq[1-4]\\b|\\bfy\\s?\\d{2,4}\\b`, 'i').test(sentence)) {
    // A month name with no digit ("may" the verb) is too noisy; only count months next to a digit or a year.
    if (/\b(19|20)\d{2}\b|\bq[1-4]\b|\bfy\s?\d{2,4}\b/i.test(sentence) || new RegExp(`\\b(${MONTHS})\\b\\s*\\d`, 'i').test(sentence)) {
      kinds.push('date');
    }
  }
  // Named product (HEURISTIC): a capitalised word in the middle of a sentence, or an
  // all-caps token with a digit (e.g. "S&P 500"). Common proper nouns are ignored.
  const tokens = sentence.split(/\s+/);
  const hasNamed = tokens.some((tok, i) => {
    const clean = tok.replace(/[^A-Za-z0-9&]/g, '');
    if (clean.length < 3) return false;
    if (/^[A-Z&]{2,}\d*$/.test(clean) && /\d/.test(clean)) return true;
    if (i === 0) return false;
    if (!/^[A-Z][a-z]+/.test(clean)) return false;
    return !DAYS_AND_COMMON.has(clean.toLowerCase());
  });
  if (hasNamed) kinds.push('named_product');
  return kinds;
}

/**
 * Finds the sentences in the script that carry a figure, rate, date or (heuristically)
 * a named product, so the run view can label each "unverified — no search grounding".
 * Pattern-based; it can miss a claim and can flag harmless text.
 */
export function scanUnverifiedClaims(fields: Array<{ where: string; text: string }>): UnverifiedClaim[] {
  const out: UnverifiedClaim[] = [];
  for (const f of fields) {
    const sentences = (f.text ?? '')
      .split(/(?<=[.!?।])\s+|\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const sentence of sentences) {
      const kinds = detectKinds(sentence);
      if (kinds.length > 0) {
        out.push({ where: f.where, text: sentence, kinds, label: UNVERIFIED_CLAIM_LABEL });
      }
    }
  }
  return out;
}

/** The line added to the script prompt when grounding was not available. */
export function buildUngroundedPromptNote(): string {
  return [
    'GROUNDING: unavailable on this run — nothing in the script is search-verified.',
    'Do not invent sources, URLs, studies or "recent" events.',
    'Any figure, rate, date or named product you state will be labelled "unverified — no search grounding" in the run view, so state only what the creator\'s own material supports.',
  ].join(' ');
}
