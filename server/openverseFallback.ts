/**
 * Openverse-zero fallback (18 Dec 2026 panel defect, hardened
 * 21 Dec 2026 after the smoke failed 0/0 twice).
 *
 * Diagnosis (live probes, zero Gemini quota): anonymous Openverse
 * image search returns HTTP 429 "Request was throttled" on the
 * shared egress IP — expected, disclosed, not retried (the
 * anonymous window does not clear in seconds). Wikimedia Commons
 * search is AND-semantics, so the abstract smoke query "savings
 * account inflation money" ANDed to zero on the first three old
 * ladder rungs and only "inflation money" could match; fired
 * back-to-back with no spacing or retry, one transient
 * empty/throttled window zeroed all 4 rungs (20 Dec: 10 hits,
 * 21 Dec panel: 0 twice, later that morning: 12 on the last rung
 * alone) while the cells still sourced stock 3/5 via concrete
 * scene queries. The ladder now lives in keylessQueryLadder.ts:
 * concrete-noun pair first, adjacent pairs, single concrete nouns
 * last — shared with the stock pool. Rungs are spaced, and a
 * transient failure (HTTP 429/5xx, API error, thrown search) is
 * retried once after backoff instead of burning the next rung in
 * the same bad window. Every zero is disclosed with its reason:
 * throttled / http_error / search_error / screened_out / empty.
 *
 * Licence honesty unchanged: candidates pass through untouched,
 * licence verbatim or 'licence unknown', never cleared/relabelled.
 * Agency licence partition stays with the caller (stockMedia pool).
 */
import {
  searchOpenverseImages,
  searchWikimediaImages,
  type StockCandidate,
  type StockSearchOptions,
} from './stockMedia';
import {
  resolveKeylessPacing,
  wikimediaFallbackQueries,
} from './keylessQueryLadder';

export { wikimediaFallbackQueries };

export type KeylessZeroReason =
  | 'throttled_429'
  | 'http_error'
  | 'search_error'
  | 'screened_out'
  | 'skipped'
  | 'empty_results'
  | null;

/** Back-compat alias (18 Dec name). */
export type OpenverseZeroReason = KeylessZeroReason;

export interface KeylessImageFallbackResult {
  candidates: StockCandidate[];
  providerUsed: 'Openverse Image' | 'Wikimedia Image' | null;
  openverseCount: number;
  wikimediaCount: number;
  /** True when Openverse yielded 0 and Wikimedia was tried. */
  fallbackUsed: boolean;
  openverseZeroReason: KeylessZeroReason;
  /** Why Wikimedia yielded 0 (null when it returned candidates). */
  wikimediaZeroReason: KeylessZeroReason;
  /** Wikimedia queries actually tried, in order (empty if no fallback). */
  wikimediaQueriesTried: string[];
  /** Transient-failure retries actually spent (max 1 per rung). */
  retries: number;
  notes: string[];
  disclosure: string;
}

type SearchFn = (
  query: string,
  opts?: StockSearchOptions & { commercialOnly?: boolean },
) => Promise<StockCandidate[]>;

export function classifyKeylessZero(notes: readonly string[]): KeylessZeroReason {
  const joined = notes.join(' ');
  // cirrussearch-too-busy-error: Commons search overload, HTTP 200
  // + API error — the exact silent zero seen live 21 Dec.
  if (/HTTP 429|maxlag|throttl|too-busy|too busy/i.test(joined)) return 'throttled_429';
  if (/HTTP \d{3}|API error/i.test(joined)) return 'http_error';
  if (/screened out/i.test(joined)) return 'screened_out';
  if (/search failed \(/.test(joined)) return 'search_error';
  if (/skipped|budget|deadline|tripped/i.test(joined)) return 'skipped';
  return 'empty_results';
}

/** Back-compat alias (18 Dec name). */
export const classifyOpenverseZero = classifyKeylessZero;

/** Transient = worth one backoff retry; empty/screened are not. */
function isTransientZero(reason: KeylessZeroReason): boolean {
  return reason === 'throttled_429' || reason === 'http_error'
    || reason === 'search_error';
}

/**
 * Keyless image search with automatic Wikimedia fallback.
 * Openverse first (429 disclosed, never retried anonymously); on 0
 * candidates Wikimedia is tried with the concrete-noun ladder,
 * spaced rungs, one backoff retry per transiently-failed rung.
 * Spacing/backoff pace only a real transport (resolveKeylessPacing):
 * an injected search fn/fetch or swapped global fetch runs the
 * same rungs/retry instantly, so unit tests never sleep; the live
 * smoke (no injectables) keeps 350ms spacing + 1.5s backoff.
 * Every zero is disclosed with its reason — never a silent pool.
 */
export async function searchKeylessImagesWithFallback(
  query: string,
  opts?: StockSearchOptions & {
    commercialOnly?: boolean;
    /** Injectable for tests; defaults are the live searches. */
    openverseFn?: SearchFn;
    wikimediaFn?: SearchFn;
    /** Injectable pacing for tests (records delays, no real wait). */
    sleepFn?: (ms: number) => Promise<void>;
    querySpacingMs?: number;
    retryBackoffMs?: number;
  },
): Promise<KeylessImageFallbackResult> {
  const notes: string[] = [];
  const onNote = (note: string) => {
    notes.push(note);
    opts?.onNote?.(note);
  };
  const searchOpts: StockSearchOptions & { commercialOnly?: boolean } = {
    sourcingBudget: opts?.sourcingBudget,
    fetchImpl: opts?.fetchImpl,
    pinnedResolver: opts?.pinnedResolver,
    pinnedConnector: opts?.pinnedConnector,
    commercialOnly: opts?.commercialOnly,
    onNote,
  };
  const openverseFn = opts?.openverseFn ?? searchOpenverseImages;
  const wikimediaFn = opts?.wikimediaFn ?? searchWikimediaImages;
  const pacing = resolveKeylessPacing({
    sleepFn: opts?.sleepFn,
    querySpacingMs: opts?.querySpacingMs,
    retryBackoffMs: opts?.retryBackoffMs,
    fetchImpl: opts?.fetchImpl,
    pinnedResolver: opts?.pinnedResolver,
    pinnedConnector: opts?.pinnedConnector,
    // The ladder paces Wikimedia calls; only its injection (or an
    // injected transport) makes this a mocked path.
    searchFnInjected: Boolean(opts?.wikimediaFn),
  });
  const sleep = pacing.sleep;
  const spacingMs = pacing.spacingMs;
  const backoffMs = pacing.backoffMs;

  let openverse: StockCandidate[] = [];
  try {
    openverse = await openverseFn(query, searchOpts);
  } catch (err) {
    onNote(
      `Openverse Image search failed (${err instanceof Error ? err.message : 'search error'}); treated as no candidates, disclosed.`,
    );
  }
  if (openverse.length > 0) {
    return {
      candidates: openverse,
      providerUsed: 'Openverse Image',
      openverseCount: openverse.length,
      wikimediaCount: 0,
      fallbackUsed: false,
      openverseZeroReason: null,
      wikimediaZeroReason: null,
      wikimediaQueriesTried: [],
      retries: 0,
      notes,
      disclosure: `Openverse Image returned ${openverse.length} candidate(s); Wikimedia fallback not needed. Licence per candidate verbatim, never cleared.`,
    };
  }

  const zeroReason = classifyKeylessZero(notes);
  const ladder = wikimediaFallbackQueries(query);
  const tried: string[] = [];
  const wikimediaNotes: string[] = [];
  let wikimedia: StockCandidate[] = [];
  let retries = 0;
  for (let rung = 0; rung < ladder.length; rung++) {
    const q = ladder[rung];
    if (rung > 0 && spacingMs > 0) await sleep(spacingMs);
    tried.push(q);
    for (let attempt = 0; attempt < 2; attempt++) {
      const notesBefore = notes.length;
      try {
        wikimedia = await wikimediaFn(q, searchOpts);
      } catch (err) {
        onNote(
          `Wikimedia Image search failed (${err instanceof Error ? err.message : 'search error'}); treated as no candidates, disclosed.`,
        );
        wikimedia = [];
      }
      const attemptNotes = notes.slice(notesBefore);
      wikimediaNotes.push(...attemptNotes);
      if (wikimedia.length > 0) break;
      const reason = classifyKeylessZero(attemptNotes);
      if (attempt === 0 && isTransientZero(reason)) {
        retries += 1;
        const delay = backoffMs * (rung + 1);
        onNote(
          `Wikimedia Image "${q}" zeroed transiently (${reason}); backing off ${delay}ms and retrying once, disclosed.`,
        );
        if (delay > 0) await sleep(delay);
        continue;
      }
      break;
    }
    if (wikimedia.length > 0) break;
    if (q !== ladder[ladder.length - 1]) {
      onNote(
        `Wikimedia Image returned 0 for "${q}" (${classifyKeylessZero(wikimediaNotes)}; Commons ANDs every term); retrying shortened concrete-noun query, disclosed.`,
      );
    }
  }
  const wikimediaZeroReason = wikimedia.length > 0
    ? null
    : classifyKeylessZero(wikimediaNotes);
  const disclosure =
    `Openverse Image returned 0 (${zeroReason === 'throttled_429'
      ? 'HTTP 429 anonymous throttling — register an Openverse API key or rely on fallback'
      : zeroReason}); Wikimedia fallback ${wikimedia.length > 0
      ? `returned ${wikimedia.length} candidate(s) via query "${tried[tried.length - 1]}"`
      : `also returned 0 (${wikimediaZeroReason}) after ${tried.length} quer${tried.length === 1 ? 'y' : 'ies'} (${tried.join(' | ')})`}` +
    `${retries > 0 ? `; ${retries} transient retr${retries === 1 ? 'y' : 'ies'} spent` : ''}. ` +
    'Licence per candidate verbatim or licence unknown, never cleared.';
  onNote(disclosure);
  return {
    candidates: wikimedia,
    providerUsed: wikimedia.length > 0 ? 'Wikimedia Image' : null,
    openverseCount: 0,
    wikimediaCount: wikimedia.length,
    fallbackUsed: true,
    openverseZeroReason: zeroReason,
    wikimediaZeroReason,
    wikimediaQueriesTried: tried,
    retries,
    notes,
    disclosure,
  };
}
