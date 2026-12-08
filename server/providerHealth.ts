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
 * A success on the provider clears its entry; entries also expire on TTL
 * so topping up a balance or fixing a model id is picked up without a
 * server restart. No key material is ever stored — provider id + status.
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
  return DEAD_PROVIDER_TTL_MS[httpStatus] ?? null;
}

export class ProviderHealthRegistry {
  private entries = new Map<string, DeadProviderEntry>();
  private stats = new Map<string, ProviderSeatStats & { latencyTotalMs: number }>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  private seatStats(provider: string) {
    let st = this.stats.get(provider);
    if (!st) {
      st = { provider, successes: 0, failures: 0, lastSuccessAt: null, avgLatencyMs: null, latencyTotalMs: 0 };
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
    this.seatStats(provider).failures += 1;
    const key = model && (httpStatus === 429 || httpStatus === 404) ? `${provider}/${model}` : provider;
    const t = this.now();
    const entry: DeadProviderEntry = { provider: key, httpStatus, rememberedAt: t, retryAt: t + ttl };
    this.entries.set(key, entry);
    return entry;
  }

  /** The live entry if the seat is still benched; expired entries are dropped. */
  deadEntry(provider: string): DeadProviderEntry | null {
    const entry = this.entries.get(provider);
    if (!entry) return null;
    if (this.now() >= entry.retryAt) {
      this.entries.delete(provider);
      return null;
    }
    return entry;
  }

  isDead(provider: string): boolean {
    return this.deadEntry(provider) !== null;
  }

  /** A success proves the seat is alive again (balance topped up, model fixed). */
  recordSuccess(provider: string, latencyMs?: number, model?: string): void {
    this.entries.delete(provider);
    if (model) this.entries.delete(`${provider}/${model}`);
    const st = this.seatStats(provider);
    st.successes += 1;
    st.lastSuccessAt = this.now();
    if (typeof latencyMs === 'number' && latencyMs >= 0) {
      st.latencyTotalMs += latencyMs;
      st.avgLatencyMs = Math.round(st.latencyTotalMs / st.successes);
    }
  }

  /** Measured reliability (idea #21): paid seats lead only once proven funded. */
  recentlySuccessful(provider: string, withinMs: number): boolean {
    const st = this.stats.get(provider);
    return Boolean(st?.lastSuccessAt && this.now() - st.lastSuccessAt <= withinMs);
  }

  seatSnapshot(): ProviderSeatStats[] {
    return [...this.stats.values()].map(({ latencyTotalMs: _ignored, ...rest }) => rest);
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
        plainMessage: PLAIN_MESSAGES[entry.httpStatus] ?? 'Provider unavailable — skipped for now.',
        retryInSec: Math.max(0, Math.round((entry.retryAt - this.now()) / 1000)),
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
    return out;
  }

  /** Explicit reset (tests, or an operator action after fixing a seat). */
  reset(provider?: string): void {
    if (provider) {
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
      .map((p) => this.deadEntry(p))
      .filter((e): e is DeadProviderEntry => e !== null);
  }
}

/** Process-wide: shared across stages and runs for the server session. */
export const providerHealth = new ProviderHealthRegistry();

export function describeDeadSkip(entry: DeadProviderEntry): string {
  const retryInSec = Math.max(0, Math.round((entry.retryAt - Date.now()) / 1000));
  return `skipped (circuit open after HTTP ${entry.httpStatus}; retry in ~${retryInSec}s)`;
}
