/**
 * Session-level memory of dead provider seats (PR-B, 8 Dec 2026 live evidence).
 *
 * The transient circuit breaker in src/lib/llmResilience.ts only counts
 * 500/503/504, so a paid seat returning HTTP 402 (Meta: key valid, no
 * balance) or HTTP 400 (Grok: model unusable) was re-tried first on every
 * stage of every run, taxing each generation before a free seat answered.
 * This registry remembers account/config-level failures for a TTL so later
 * stages and runs skip the dead seat immediately and free seats go first.
 *
 * 429/404 bench only the provider/model seat briefly (per-model quotas);
 * account-level failures bench the whole provider.
 * A provider-level success (no model) clears the account entry; a
 * single model-seat success clears only that seat, never an
 * account-level 402/401 bench (batch 37). Entries also expire on TTL
 * so topping up a balance or fixing a model id is picked up without a
 * server restart. No key material is ever stored — provider id + status.
 *
 * Batch 37 owner fix: empty/slash provider ids, traversal model ids,
 * corrupt clocks (bench-forever, retryInSec NaN) and Infinity latency
 * (permanently poisoned average) are rejected/ignored at source, and
 * the TTL lookup is prototype-safe ("constructor" is not a TTL).
 */

export interface DeadProviderEntry {
  provider: string;
  httpStatus: number;
  rememberedAt: number;
  retryAt: number;
}

/** TTL per status: balance (402) changes slowest; a 400 may be prompt-shaped. */
export const DEAD_PROVIDER_TTL_MS: Record<number, number> = {
  402: 30 * 60_000,
  401: 15 * 60_000,
  403: 15 * 60_000,
  400: 5 * 60_000,
  404: 5 * 60_000,
  // Per-model seat cooling (idea #20: a 429/404 seat is not retried within
  // the run). Keyed provider/model so a sibling model's quota stays usable.
  429: 60_000,
};

export interface ProviderSeatStats {
  provider: string;
  successes: number;
  failures: number;
  lastSuccessAt: number | null;
  avgLatencyMs: number | null;
}

export interface PlainProviderHealth {
  provider: string;
  state: 'benched' | 'working';
  httpStatus?: number;
  plainMessage: string;
  retryInSec?: number;
  successes: number;
  failures: number;
  avgLatencyMs: number | null;
}

const PLAIN_MESSAGES: Record<number, string> = {
  402: 'No balance on this paid provider — skipped so free providers go first. Top up the account or remove its key; it is retried automatically after the cool-down.',
  401: 'This provider rejected its key — skipped. Check the key in Secrets; free providers keep working meanwhile.',
  403: 'This provider refused access (key permissions) — skipped. Check the key in Secrets; free providers keep working meanwhile.',
  400: 'This provider rejected the request/model — skipped for now so it does not slow every stage. It is retried automatically after the cool-down.',
  404: 'This model no longer exists at the provider — skipped. It is retried automatically after the cool-down.',
  429: 'Rate-limited right now — cooling down briefly while other free providers answer.',
};

export function deadProviderTtlMs(httpStatus: number): number | null {
  if (typeof httpStatus !== 'number' || !Number.isInteger(httpStatus)) return null;
  return Object.prototype.hasOwnProperty.call(DEAD_PROVIDER_TTL_MS, httpStatus)
    ? DEAD_PROVIDER_TTL_MS[httpStatus]
    : null;
}

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u0000-\u001f\u007f]/;
/**
 * Batch 79 owner fix (batch78 hunt #2): 'guaranteed' was a valid
 * provider id (and would ship in plainSummary), a year-2999
 * injected clock benched seats until 2999, and rotating provider
 * ids grew entries/stats/plainSummary/seatSnapshot unbounded.
 * Guarantee/clearance/phone-shaped ids are now invalid, clocks
 * forged into the future are rejected (past injected test clocks
 * keep working — they only ever shorten a bench against the real
 * clock), and the registry refuses NEW seats beyond
 * MAX_PROVIDER_SEATS instead of evicting known dead seats, so a
 * rotating-id flood cannot un-bench a real dead provider. Known
 * seats keep updating at the cap; only new ids are refused.
 */
export const MAX_PROVIDER_SEATS = 512;
const MAX_COUNTER = 1_000_000;
const CLOCK_SKEW_MS = 5 * 60_000;
const SPELLED79 = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const sensitiveId79 = (id: string): boolean =>
  /guarante|guar[a4]nte|clearance/i.test(id)
  || SPELLED79.test(id)
  // Phone-shaped digit run only: legit model ids carry many
  // digits split by letters (qwen3-235b-a22b-2507) and stay valid.
  || (id.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
/** Provider ids are plain keys (the Gemini key seat "gemini:Google
 * Key #1" is the widest real shape); a slash would corrupt the
 * provider/model seat keying, so it is rejected here. */
export function isValidProviderId(provider: unknown): provider is string {
  return (
    typeof provider === 'string' &&
    provider.length >= 1 && provider.length <= 96 &&
    !INVISIBLE.test(provider) &&
    /^[A-Za-z0-9][A-Za-z0-9 ._:#-]*$/.test(provider) &&
    provider.trim() === provider &&
    !sensitiveId79(provider)
  );
}
/** Model ids may carry slash segments (openai/gpt-oss-120b,
 * @cf/openai/gpt-oss-20b, ...:free) but never traversal/empty ones. */
export function isValidModelId(model: unknown): model is string {
  return (
    typeof model === 'string' &&
    model.length >= 1 && model.length <= 160 &&
    !INVISIBLE.test(model) &&
    !sensitiveId79(model) &&
    model.split('/').every((seg) => /^@?[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(seg))
  );
}
/** Lookup keys may be a provider id or a provider/model seat key. */
const isValidLookupKey = (key: unknown): key is string =>
  typeof key === 'string' && key.length >= 1 && key.length <= 256 &&
  !INVISIBLE.test(key) && !key.split('/').some((seg) => seg === '' || seg === '.' || seg === '..');

export class ProviderHealthRegistry {
  private entries = new Map<string, DeadProviderEntry>();
  private stats = new Map<string, ProviderSeatStats & { latencyTotalMs: number; latencySamples: number }>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = typeof now === 'function' ? now : Date.now;
  }

  /**
   * Finite clock reading, or null when the clock is corrupt or
   * forged into the future (batch 79: a 2999 clock benched seats
   * until 2999). Past readings are honoured so injected test
   * clocks keep working; against the real clock they can only
   * make a bench expire sooner, never later.
   */
  private nowMs(): number | null {
    try {
      const t = this.now();
      return typeof t === 'number' && Number.isFinite(t) && t >= 0
        && t <= Date.now() + CLOCK_SKEW_MS ? t : null;
    } catch {
      return null;
    }
  }

  /** Existing stats, a new row under the seat cap, or null at cap. */
  private seatStats(provider: string) {
    let st = this.stats.get(provider);
    if (!st) {
      if (this.stats.size >= MAX_PROVIDER_SEATS) return null;
      st = { provider, successes: 0, failures: 0, lastSuccessAt: null, avgLatencyMs: null, latencyTotalMs: 0, latencySamples: 0 };
      this.stats.set(provider, st);
    }
    return st;
  }

  /**
   * Remember a dead seat. 429/404 bench only that provider/model seat;
   * account-level failures bench the whole provider.
   */
  remember(provider: string, httpStatus: number, model?: string): DeadProviderEntry | null {
    const ttl = deadProviderTtlMs(httpStatus);
    if (ttl === null) return null;
    if (!isValidProviderId(provider)) return null;
    if (model !== undefined && !isValidModelId(model)) return null;
    const t = this.nowMs();
    if (t === null) return null; // corrupt/forged clock: no bench-forever entry
    const key = model && (httpStatus === 429 || httpStatus === 404) ? `${provider}/${model}` : provider;
    // Batch 79 bound: refuse NEW seats beyond the cap (known seats
    // re-arm freely); evicting would let rotating ids un-bench a
    // real dead provider.
    if (!this.entries.has(key) && this.entries.size >= MAX_PROVIDER_SEATS) return null;
    const st = this.seatStats(provider);
    if (st) st.failures = Math.min(MAX_COUNTER, st.failures + 1);
    const entry: DeadProviderEntry = { provider: key, httpStatus, rememberedAt: t, retryAt: t + ttl };
    this.entries.set(key, entry);
    return entry;
  }

  /** The live entry if the seat is still benched; expired entries are dropped. */
  deadEntry(provider: string): DeadProviderEntry | null {
    if (!isValidLookupKey(provider)) return null;
    const entry = this.entries.get(provider);
    if (!entry) return null;
    const t = this.nowMs();
    // Corrupt clock: bench stays (fail closed), never NaN-compared away.
    if (t !== null && t >= entry.retryAt) {
      this.entries.delete(provider);
      return null;
    }
    return entry;
  }

  isDead(provider: string): boolean {
    return this.deadEntry(provider) !== null;
  }

  /**
   * A success proves that seat is alive again. With a model it clears
   * ONLY that provider/model seat — never an account-level bench
   * (402/401): one model answering does not prove the account is
   * funded for the others, and the bench expires on TTL. Without a
   * model it is a provider-level success and clears the account entry.
   */
  recordSuccess(provider: string, latencyMs?: number, model?: string): void {
    if (!isValidProviderId(provider)) return;
    if (model === undefined) {
      this.entries.delete(provider);
    } else if (isValidModelId(model)) {
      this.entries.delete(`${provider}/${model}`);
    }
    // Corrupt model: clear nothing (never fall through to account).
    // At the seat cap a new provider's success still clears any
    // bench above; only its stats row is refused (batch 79 bound).
    const st = this.seatStats(provider);
    if (!st) return;
    st.successes = Math.min(MAX_COUNTER, st.successes + 1);
    const t = this.nowMs();
    if (t !== null) st.lastSuccessAt = t;
    if (typeof latencyMs === 'number' && Number.isFinite(latencyMs) && latencyMs >= 0 && latencyMs <= 600_000
      && st.latencySamples < MAX_COUNTER) {
      st.latencyTotalMs += latencyMs;
      st.latencySamples += 1;
      st.avgLatencyMs = Math.round(st.latencyTotalMs / st.latencySamples);
    }
  }

  /** Measured reliability (idea #21): paid seats lead only once proven funded. */
  recentlySuccessful(provider: string, withinMs: number): boolean {
    if (!isValidProviderId(provider)) return false;
    if (typeof withinMs !== 'number' || !Number.isFinite(withinMs)
      || withinMs < 0 || withinMs > 24 * 60 * 60_000) return false;
    const st = this.stats.get(provider);
    const t = this.nowMs();
    if (!st || st.lastSuccessAt === null || t === null) return false;
    const age = t - st.lastSuccessAt;
    return age >= 0 && age <= withinMs;
  }

  seatSnapshot(): ProviderSeatStats[] {
    return [...this.stats.values()]
      .slice(0, MAX_PROVIDER_SEATS)
      .map(({ latencyTotalMs: _t, latencySamples: _n, ...rest }) => rest);
  }

  /** Plain-language health for Setup & Health / job status (ideas #4, #18). */
  plainSummary(): PlainProviderHealth[] {
    const out: PlainProviderHealth[] = [];
    const seen = new Set<string>();
    for (const entry of this.snapshot()) {
      const provider = entry.provider.split('/')[0];
      seen.add(provider);
      const st = this.stats.get(provider);
      out.push({
        provider: entry.provider,
        state: 'benched',
        httpStatus: entry.httpStatus,
        plainMessage:
          (Object.prototype.hasOwnProperty.call(PLAIN_MESSAGES, entry.httpStatus)
            ? PLAIN_MESSAGES[entry.httpStatus]
            : undefined) ?? 'Provider unavailable — skipped for now.',
        retryInSec: (() => {
          const t = this.nowMs();
          const retry = t === null ? NaN : Math.round((entry.retryAt - t) / 1000);
          // Bounded by the longest bench TTL (+ skew): a backwards
          // clock must not print a retry years out.
          return Number.isFinite(retry)
            ? Math.min(3600, Math.max(0, retry)) : 0;
        })(),
        successes: st?.successes ?? 0,
        failures: st?.failures ?? 0,
        avgLatencyMs: st?.avgLatencyMs ?? null,
      });
    }
    for (const st of this.stats.values()) {
      if (seen.has(st.provider) || st.successes === 0) continue;
      out.push({
        provider: st.provider,
        state: 'working',
        plainMessage: `Working — answered ${st.successes} time(s) this session${st.avgLatencyMs !== null ? `, averaging ${st.avgLatencyMs}ms` : ''}.`,
        successes: st.successes,
        failures: st.failures,
        avgLatencyMs: st.avgLatencyMs,
      });
    }
    // Bounded output (batch 79): at most one row per benched seat
    // plus one per tracked provider, both capped registries.
    return out.slice(0, 2 * MAX_PROVIDER_SEATS);
  }

  /** Explicit reset (tests, or an operator action after fixing a seat). */
  reset(provider?: string): void {
    if (provider !== undefined) {
      if (!isValidLookupKey(provider)) return; // corrupt id clears nothing
      this.entries.delete(provider);
      for (const key of [...this.entries.keys()]) {
        if (key.startsWith(`${provider}/`)) this.entries.delete(key);
      }
      this.stats.delete(provider);
    } else {
      this.entries.clear();
      this.stats.clear();
    }
  }

  snapshot(): DeadProviderEntry[] {
    return [...this.entries.keys()]
      .slice(0, MAX_PROVIDER_SEATS)
      .map((p) => this.deadEntry(p))
      .filter((e): e is DeadProviderEntry => e !== null);
  }
}

/** Process-wide: shared across stages and runs for the server session. */
export const providerHealth = new ProviderHealthRegistry();

export function describeDeadSkip(entry: DeadProviderEntry): string {
  // Batch 79: a forged entry (2999 retryAt, getter fields) must
  // not print a retry years out or throw into the run record.
  try {
    const status = entry && Number.isInteger(entry.httpStatus)
      && entry.httpStatus >= 100 && entry.httpStatus <= 599
      ? entry.httpStatus : 'unknown';
    const retryAt = entry?.retryAt;
    const retryInSec = typeof retryAt === 'number' && Number.isFinite(retryAt)
      && retryAt <= Date.now() + 3600_000
      ? Math.max(0, Math.round((retryAt - Date.now()) / 1000))
      : NaN;
    return Number.isFinite(retryInSec)
      ? `skipped (circuit open after HTTP ${status}; retry in ~${retryInSec}s)`
      : `skipped (circuit open after HTTP ${status}; retry time unmeasured)`;
  } catch {
    return 'skipped (circuit open; retry time unmeasured)';
  }
}
