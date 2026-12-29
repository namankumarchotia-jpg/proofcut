/**
 * Keyless (Openverse/Wikimedia) query ladder — 21 Dec 2026 smoke fix.
 *
 * Panel sourcing smoke failed 0/0 twice while cells still sourced
 * stock 3/5: the smoke query was abstract ("savings account
 * inflation money") and the old ladder (full -> first3 -> first2 ->
 * last2) burned three rungs on AND-queries Commons cannot match,
 * never tried a single concrete noun, and fired all rungs
 * back-to-back with no spacing/retry — so one transient empty/
 * throttled window zeroed the whole ladder. Prior day the same
 * ladder returned 10; today the last rung alone returns 12. The
 * coverage was never missing; the ladder order and pacing were.
 *
 * New order, most concrete first (Commons ANDs every term, so
 * specificity is a liability, not a virtue, once the full query
 * has failed):
 *  1. top-2 concrete tokens (concept-core > related > unknown >
 *     generic/abstract), original order — "inflation money";
 *  2. full query when 3-4 tokens (specificity, if it can match);
 *  3. remaining adjacent pairs, last pair first;
 *  4. single concrete tokens, best first (last resort — a lone
 *     "money"/"dumbbell" almost always has Commons coverage;
 *     downstream relevance ranking, not the search, judges fit).
 * Capped at 8 queries, deduped, generic/abstract singles excluded.
 * Shared by the smoke/fallback wrapper and the stock pool so the
 * two ladders can never diverge again.
 */
import {
  STOCK_CONCEPTS,
  isGenericVisualTerm,
  stemToken,
} from './stockRelevance';

export const KEYLESS_LADDER_MAX_QUERIES = 8;
/** Pause between ladder rungs (rate etiquette; injectable in tests). */
export const KEYLESS_QUERY_SPACING_MS = 350;
/** Backoff before the single retry of a transiently-failed rung. */
export const KEYLESS_RETRY_BACKOFF_MS = 1_500;

/**
 * Pacing resolution (21 Dec 2026 regression fix).
 *
 * The 350ms rung spacing + 1.5s transient backoff are rate
 * etiquette toward the real Openverse/Wikimedia providers. Applied
 * unconditionally they also stalled mocked/unit paths — a scene
 * pool walking several queries x up to 7 ladder rungs slept
 * seconds against an instant mock fetch, timing out the 5s
 * batch9b/10b/12a/14e sourcing tests. There is no provider to
 * protect behind a mock, so pacing now resolves by transport:
 *
 *  1. Explicit sleepFn and/or explicit spacing/backoff values win
 *     as given (a recording sleeper in a test still observes the
 *     live 350/1500 defaults; explicit 0 means no wait).
 *  2. PROOFCUT_KEYLESS_PACING=off forces no wait;
 *     =on forces live pacing even on a mocked/test path (e.g. a
 *     live smoke run under a test harness).
 *  3. Mocked transport — injected fetchImpl / pinned resolver /
 *     pinned connector / injected ladder search fn, or a swapped
 *     globalThis.fetch (batch9b/10b mock that way) — resolves to
 *     0/0: rungs and the transient retry still run, instantly.
 *  4. Otherwise the transport is real (production pool, sourcing
 *     smoke): live 350ms spacing + 1.5s backoff, unchanged.
 *
 * Licence/disclosure untouched: callers interpolate the resolved
 * delay into their notes, so a mocked retry reads "backing off
 * 0ms", never a pacing claim that did not happen.
 */
export interface KeylessPacingOptions {
  /** Injectable sleeper; supplying one keeps the live defaults. */
  sleepFn?: (ms: number) => Promise<void>;
  querySpacingMs?: number;
  retryBackoffMs?: number;
  /** Injected transport pieces = mocked/unit path. */
  fetchImpl?: unknown;
  pinnedResolver?: unknown;
  pinnedConnector?: unknown;
  /** True when the ladder's search fn itself is injected (tests). */
  searchFnInjected?: boolean;
  /** Test seam: override the swapped-global-fetch detection. */
  fetchSwapped?: boolean;
  /** Test seam: env source for PROOFCUT_KEYLESS_PACING. */
  env?: Record<string, string | undefined>;
}

export interface ResolvedKeylessPacing {
  spacingMs: number;
  backoffMs: number;
  sleep: (ms: number) => Promise<void>;
  paced: boolean;
  reason: 'explicit' | 'env_off' | 'env_on' | 'mocked_transport' | 'live_transport';
}

// Captured at module load, before any test swaps globalThis.fetch
// in; a later difference means the transport is a mock, not the
// provider. Production/smoke never swap it.
const NATIVE_FETCH_AT_LOAD = globalThis.fetch;

const realSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const saneDelay = (v: number | undefined): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;

export function resolveKeylessPacing(
  opts?: KeylessPacingOptions,
): ResolvedKeylessPacing {
  const sleep = opts?.sleepFn ?? realSleep;
  const explicitSpacing = saneDelay(opts?.querySpacingMs);
  const explicitBackoff = saneDelay(opts?.retryBackoffMs);
  const done = (
    spacingMs: number,
    backoffMs: number,
    reason: ResolvedKeylessPacing['reason'],
  ): ResolvedKeylessPacing => ({
    spacingMs,
    backoffMs,
    sleep,
    paced: spacingMs > 0 || backoffMs > 0,
    reason,
  });

  // 1. Explicit sleeper/values: exactly as given, defaults fill gaps.
  if (opts?.sleepFn || explicitSpacing !== undefined || explicitBackoff !== undefined) {
    return done(
      explicitSpacing ?? KEYLESS_QUERY_SPACING_MS,
      explicitBackoff ?? KEYLESS_RETRY_BACKOFF_MS,
      'explicit',
    );
  }
  // 2. Operator env override, either direction.
  const envFlag = (opts?.env ?? process.env).PROOFCUT_KEYLESS_PACING
    ?.trim().toLowerCase();
  if (envFlag === 'off' || envFlag === '0' || envFlag === 'false') {
    return done(0, 0, 'env_off');
  }
  if (envFlag === 'on' || envFlag === '1' || envFlag === 'true') {
    return done(KEYLESS_QUERY_SPACING_MS, KEYLESS_RETRY_BACKOFF_MS, 'env_on');
  }
  // 3. Mocked transport: no real provider, no wait.
  const fetchSwapped = opts?.fetchSwapped
    ?? (typeof NATIVE_FETCH_AT_LOAD === 'function'
      && globalThis.fetch !== NATIVE_FETCH_AT_LOAD);
  if (
    opts?.fetchImpl || opts?.pinnedResolver || opts?.pinnedConnector
    || opts?.searchFnInjected || fetchSwapped
  ) {
    return done(0, 0, 'mocked_transport');
  }
  // 4. Real transport: live pacing, unchanged.
  return done(KEYLESS_QUERY_SPACING_MS, KEYLESS_RETRY_BACKOFF_MS, 'live_transport');
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for',
  'with', 'by', 'from', 'is', 'are', 'was', 'were', 'this', 'that',
  'it', 'its', 'into', 'over', 'under', 'your', 'you', 'their',
]);

/** Abstract scene words: searchable in a pair, useless alone. */
const ABSTRACT_LIST = [
  'saving', 'savings', 'growth', 'success', 'failure', 'future', 'idea',
  'concept', 'strategy', 'habit', 'routine', 'journey', 'story', 'trap',
  'mistake', 'secret', 'truth', 'power', 'freedom', 'discipline',
  'motivation', 'inflation', 'interest', 'wealth', 'income', 'budget',
  'finance', 'financial', 'account', 'form', 'way', 'thing', 'stuff',
  'result',
];

// Raw + stemmed forms both: stemming is lossy (saving->save,
// banking->bank), so membership must not depend on one spelling.
const termSet = (terms: string[]): Set<string> =>
  new Set(terms.flatMap((t) => [t.toLowerCase(), stemToken(t)]));
const CORE_TERMS = termSet(STOCK_CONCEPTS.flatMap((c) => c.core));
const RELATED_TERMS = termSet(STOCK_CONCEPTS.flatMap((c) => c.related));
const ABSTRACT_TERMS = termSet(ABSTRACT_LIST);

/** 3 concept-core concrete, 2 related, 1 unknown, 0 generic/abstract. */
export function concreteTokenRank(token: string): number {
  const raw = String(token ?? '').toLowerCase();
  const stem = stemToken(raw);
  if (!stem || isGenericVisualTerm(raw)) return 0;
  const inSet = (s: Set<string>) => s.has(raw) || s.has(stem);
  if (inSet(ABSTRACT_TERMS)) return inSet(RELATED_TERMS) ? 2 : 0;
  if (inSet(CORE_TERMS)) return 3;
  if (inSet(RELATED_TERMS)) return 2;
  return 1;
}

export function keylessQueryTokens(query: string): string[] {
  return String(query ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !STOP_WORDS.has(t))
    .slice(0, 8);
}

/**
 * Wikimedia/Openverse retry ladder for one scene query.
 * Concrete-noun pair first, singles last; see module header.
 */
export function wikimediaFallbackQueries(query: string): string[] {
  const tokens = keylessQueryTokens(query);
  if (tokens.length === 0) return [];
  if (tokens.length === 1) return [tokens[0]];

  const ranked = tokens
    .map((token, index) => ({ token, index, rank: concreteTokenRank(token) }))
    .sort((a, b) => b.rank - a.rank || a.index - b.index);

  const variants: string[] = [];
  const push = (q: string) => {
    if (q && !variants.includes(q)) variants.push(q);
  };

  // 1. Top-2 concrete tokens in original order (skip if both are
  //    generic/abstract — that pair proves nothing). Rank ties go
  //    to the later token: the concrete noun usually trails
  //    ("... inflation money", not "savings ...").
  const top2 = [...ranked]
    .sort((a, b) => b.rank - a.rank || b.index - a.index)
    .slice(0, 2);
  if (top2.some((t) => t.rank >= 2)) {
    push(top2.sort((a, b) => a.index - b.index).map((t) => t.token).join(' '));
  }
  // 2. Full query when short enough to plausibly AND-match.
  if (tokens.length >= 3 && tokens.length <= 4) push(tokens.join(' '));
  if (tokens.length === 2) push(tokens.join(' '));
  // 3. Adjacent pairs, last (concrete noun often trails) first.
  for (let i = tokens.length - 2; i >= 0; i--) {
    push(`${tokens[i]} ${tokens[i + 1]}`);
  }
  // 4. Single concrete tokens, best first, max 3.
  for (const { token, rank } of ranked) {
    if (rank === 0) continue;
    push(token);
    if (variants.filter((v) => !v.includes(' ')).length >= 3) break;
  }
  return variants.slice(0, KEYLESS_LADDER_MAX_QUERIES);
}
