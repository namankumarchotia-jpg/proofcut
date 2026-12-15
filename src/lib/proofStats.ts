import type { CreatorBaseline, PostOutcome } from '../types/studio';
import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';

export type SufficiencyLevel = 'insufficient' | 'directional' | 'sufficient';

export interface ProofSummary {
  sampleSize: number;
  reelsCount: number;
  sufficiency: SufficiencyLevel;
  sufficiencyNotice: string;
  /** Null whenever no row has reported the metric yet — missing NEVER becomes 0 */
  totalViews: number | null;
  totalReach: number | null;
  totalSaves: number | null;
  totalShares: number | null;
  totalLikes: number | null;
  netFollowerDelta: number | null;
  /** Null when baseline/delta is corrupt or the estimate goes negative. */
  currentFollowersEstimate: number | null;
  /**
   * Data-quality findings: corrupt/implausible hand-copied numbers.
   * Affected totals/rates/averages are withheld (null), never shown
   * as resonance or a 500% rate.
   */
  warnings: string[];
  sendsPerReachPct: number | null;
  savesPerReachPct: number | null;
  likesPerReachPct: number | null;
  avgWatchTimeSec: number | null;
  avgSkipRatePct: number | null;
  canClaimPattern: boolean;
}

type MetricCheck = (v: number) => boolean;

/**
 * Batch57 (batch56 hunt item 5): warnings/notice/interpretation
 * never echo raw outcome ids, postedUrls, formats, baseline values
 * or corrupt metric values — a phone-shaped id or baseline echoed
 * verbatim into the sufficiency notice. Field names and the
 * data-quality finding stay; the raw value is replaced by this
 * marker. Totals/rates in the summary body are unchanged (they are
 * the measured evidence, not diagnostic prose).
 */
const REDACTED = '•••';

// Batch 114 (batch113 hunt #4): text screen + bounds at source.
// Rows whose id/postedUrl/format carry secret/token label+code
// incl. squashed/leet forms (secret_hunter2, s3cret,
// tokenabc123), guaranteeing, leet clearance (cl34red),
// disregard/forget/override injection or spelled phone
// (ownerClaimLabelUnsafe), or digit-script phone in any script
// (ownerDigitPhoneHit), are excluded with a redacted warning
// and can never count as measured Reels toward 'sufficient'
// sufficiency or canClaimPattern. Bare secret/token noun prose
// ("secret ingredient", "queue token counter", "cleared the
// desk") and a clean licence label (CC-BY 4.0, verbatim, never
// "cleared") pass. Rows and warnings are bounded so 5000 rows
// cannot mint an unbounded summary and 5000 corrupt rows
// cannot flood the sufficiency notice; over-bound input is
// disclosed in a warning, which caps sufficiency below
// 'sufficient' and blocks any pattern claim.
const MAX_OUTCOME_ROWS = 200;
const MAX_WARNINGS = 25;
const screenedText = (v: unknown): boolean =>
  typeof v === 'string' && v.trim().length > 0
  && (ownerClaimLabelUnsafe(v) || ownerDigitPhoneHit(v));

/**
 * Sum a metric only when every reported value is plausible. Missing
 * (null) stays missing; a single corrupt value withholds the total
 * (null + warning) instead of silently dropping or summing it.
 */
function sumChecked(
  name: string,
  values: Array<number | null | undefined>,
  plausible: MetricCheck,
  warnings: string[],
): number | null {
  const present = values.filter((v): v is number => v !== null && v !== undefined);
  if (present.length === 0) return null;
  const bad = present.filter((v) => typeof v !== 'number' || !plausible(v));
  if (bad.length > 0) {
    warnings.push(
      `${name} has corrupt value(s) (${REDACTED}) — total withheld, verify the hand-copied numbers`,
    );
    return null;
  }
  const total = present.reduce((a, b) => a + b, 0);
  if (!Number.isFinite(total)) {
    warnings.push(`${name} total overflowed — total withheld, verify the hand-copied numbers`);
    return null;
  }
  return total;
}

function avgChecked(
  name: string,
  values: Array<number | null | undefined>,
  plausible: MetricCheck,
  warnings: string[],
): number | null {
  const present = values.filter((v): v is number => v !== null && v !== undefined);
  if (present.length === 0) return null;
  const bad = present.filter((v) => typeof v !== 'number' || !plausible(v));
  if (bad.length > 0) {
    warnings.push(
      `${name} has corrupt value(s) (${REDACTED}) — average withheld, verify the hand-copied numbers`,
    );
    return null;
  }
  return Math.round((present.reduce((a, b) => a + b, 0) / present.length) * 10) / 10;
}

/**
 * Counts of discrete events (views, reach, saves…) are integers.
 * A fractional count (100.5 views) is a corrupt hand-copy, not a
 * measurement (batch33 source fix; batch32 pinned 15 copies of one
 * fractional row reaching sufficiency 'sufficient' + pattern).
 */
const isCount = (v: number) =>
  Number.isInteger(v) && v >= 0 && v <= Number.MAX_SAFE_INTEGER;
/** Batch41: avg watch time past an hour is implausible for a reel. */
const MAX_AVG_WATCH_SEC = 3600;
const isIntegerDelta = (v: number) => Number.isInteger(v);

/**
 * Section 14 non-verdict interpretation: a single number is never a verdict.
 * Views without sends is completely different from modest views with strong sends.
 */
function interpretPostOutcomeInner(post: PostOutcome): string {
  if (!post || typeof post !== 'object' || Array.isArray(post)) {
    return 'Numbers look corrupt (post outcome record is missing/corrupt) — verify the hand-copied Insights values before interpreting this post. No resonance or rate is claimed from them.';
  }
  // Batch 114: screened id/postedUrl/format is never interpreted
  // as resonance (and never echoed — redacted marker only).
  if (screenedText(post.id) || screenedText(post.postedUrl)
    || screenedText(post.format)) {
    return `Numbers look corrupt (outcome identity (${REDACTED}) screened) — verify the hand-copied Insights values before interpreting this post. No resonance or rate is claimed from them.`;
  }
  // Corrupt/implausible hand-copied numbers are never interpreted as
  // resonance: saves/shares above reach, a skip rate above 100%, or
  // negative counts/watch time mean verify the copy first. (Saves
  // above reach is a plausibility flag, not a platform rule.)
  const denominator =
    post.reach !== null && isCount(post.reach) && post.reach > 0 ? post.reach
    : post.views !== null && isCount(post.views) && post.views > 0 ? post.views
    : null;
  const corrupt: string[] = [];
  const counts: Array<[string, number | null]> = [
    ['views', post.views], ['reach', post.reach], ['saves', post.saves],
    ['shares', post.shares], ['likes', post.likes],
  ];
  for (const [name, v] of counts) {
    if (v !== null && v !== undefined && !isCount(v)) corrupt.push(`${name} (${REDACTED})`);
  }
  if (denominator !== null) {
    if (post.saves !== null && isCount(post.saves) && post.saves > denominator) {
      corrupt.push(`saves (${REDACTED}) above reach/views`);
    }
    if (post.shares !== null && isCount(post.shares) && post.shares > denominator) {
      corrupt.push(`shares (${REDACTED}) above reach/views`);
    }
    if (post.likes !== null && isCount(post.likes) && post.likes > denominator) {
      corrupt.push(`likes (${REDACTED}) above reach/views`);
    }
  }
  if (post.avgWatchTimeSec !== null && post.avgWatchTimeSec !== undefined &&
      !(Number.isFinite(post.avgWatchTimeSec) && post.avgWatchTimeSec >= 0
        && post.avgWatchTimeSec <= MAX_AVG_WATCH_SEC)) {
    corrupt.push(`avgWatchTimeSec (${REDACTED})`);
  }
  if (post.skipRatePct !== null && post.skipRatePct !== undefined &&
      !(Number.isFinite(post.skipRatePct) && post.skipRatePct >= 0 && post.skipRatePct <= 100)) {
    corrupt.push(`skipRatePct (${REDACTED}, outside 0-100%)`);
  }
  if (post.followerDelta !== null && post.followerDelta !== undefined &&
      !isIntegerDelta(post.followerDelta)) {
    corrupt.push(`followerDelta (${REDACTED})`);
  }
  if (corrupt.length > 0) {
    return `Numbers look corrupt (${corrupt.join('; ')}) — verify the hand-copied Insights values before interpreting this post. No resonance or rate is claimed from them.`;
  }
  if (post.views === null && post.reach === null) {
    return 'Awaiting real numbers (Instagram Insights can lag up to 48 hours). Missing values stay blank.';
  }
  const reach = post.reach ?? post.views ?? 0;
  const sendsRate = reach > 0 && post.shares !== null ? (post.shares / reach) * 100 : null;
  const savesRate = reach > 0 && post.saves !== null ? (post.saves / reach) * 100 : null;

  if ((post.views ?? 0) >= 500 && (post.shares === 0 || (sendsRate !== null && sendsRate < 0.3)) && (post.saves === 0 || (savesRate !== null && savesRate < 0.5))) {
    return 'Views arrived without saves or DM sends — hook stopped the scroll, but the ending did not earn sharing or saving.';
  }
  if ((post.views ?? 0) < 500 && ((sendsRate !== null && sendsRate >= 2) || (savesRate !== null && savesRate >= 3))) {
    return 'Small view count so far, but high sends/saves per reach — strong resonance with the small test audience.';
  }
  if (post.skipRatePct !== null && post.skipRatePct > 70) {
    return `High 3-second skip rate (${post.skipRatePct}%) — test a sharper frame-0 hook next.`;
  }
  return 'Recorded as raw evidence. Compare across at least 5–15 posts before changing strategy.';
}

/**
 * Batch 114: snapshot post getter-safely — a throwing getter
 * fails closed generic, never echoing.
 */
export function interpretPostOutcome(post: PostOutcome): string {
  try {
    return interpretPostOutcomeInner(post);
  } catch {
    return 'Numbers look corrupt (post outcome record is missing/corrupt) — verify the hand-copied Insights values before interpreting this post. No resonance or rate is claimed from them.';
  }
}

function computeProofSummaryInner(
  baseline: CreatorBaseline,
  outcomesInput: PostOutcome[]
): ProofSummary {
  const warnings: string[] = [];
  // Dedupe before ANY counting (batch33 source fix): the same post
  // copied 15 times is n=1, not a 'sufficient' sample. First row
  // wins per id and per postedUrl; rows without a usable id cannot
  // be proven distinct and are excluded rather than counted.
  // Exclusions are disclosed as warnings, which also cap sufficiency
  // below 'sufficient' and block any pattern claim until the source
  // rows are repaired.
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  // Batch41: canonicalise postedUrl before dedupe — the same post
  // with ?utm variants, a fragment, trailing slash, or host-case
  // difference is ONE post, not n=15 proof. Path case is kept
  // (reel ids are case-sensitive).
  const canonicalUrl = (raw: string): string => {
    try {
      const url = new URL(raw);
      return `${url.protocol}//${url.hostname.toLowerCase()}${url.pathname.replace(/\/+$/, '')}`;
    } catch {
      return raw.toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '');
    }
  };
  const outcomes: PostOutcome[] = [];
  if (!Array.isArray(outcomesInput)) {
    warnings.push('outcomes is not an array — no posts counted');
  } else if (outcomesInput.length > MAX_OUTCOME_ROWS) {
    warnings.push(
      `outcomes exceed the ${MAX_OUTCOME_ROWS}-row bound — only the first ${MAX_OUTCOME_ROWS} rows are counted and sufficiency is capped below 'sufficient' until the sample is bounded`,
    );
  }
  for (const row of Array.isArray(outcomesInput)
    ? outcomesInput.slice(0, MAX_OUTCOME_ROWS) : []) {
    if (!row || typeof row !== 'object') {
      warnings.push('an outcome row is not an object — excluded from the sample');
      continue;
    }
    const id = typeof row.id === 'string' ? row.id.trim() : '';
    // Batch 114: screened identity text excludes the row whole
    // (redacted warning; raw id/url/format never echoed).
    if (screenedText(row.id) || screenedText(row.postedUrl)
      || screenedText(row.format)) {
      warnings.push(`an outcome (${REDACTED}) identity text is screened — excluded from the sample, never counted as a measured Reel`);
      continue;
    }
    if (!id) {
      warnings.push('an outcome row has no id — duplicates cannot be excluded, so it is not counted');
      continue;
    }
    const url = typeof row.postedUrl === 'string' && row.postedUrl.trim()
      ? canonicalUrl(row.postedUrl.trim())
      : '';
    if (seenIds.has(id)) {
      warnings.push(`an outcome id (${REDACTED}) is duplicated — counted once, duplicate row excluded`);
      continue;
    }
    if (url && seenUrls.has(url)) {
      warnings.push(`a postedUrl (${REDACTED}) is duplicated under a different id — counted once, duplicate row excluded`);
      continue;
    }
    seenIds.add(id);
    if (url) seenUrls.add(url);
    if (!['reel', 'carousel', 'still_post'].includes(row.format)) {
      warnings.push(`an outcome (${REDACTED}) format (${REDACTED}) is unknown — not counted as a Reel`);
    }
    outcomes.push(row);
  }
  const n = outcomes.length;
  const reelsCount = outcomes.filter((o) => o.format === 'reel').length;
  const totalViews = sumChecked('views', outcomes.map((o) => o.views), isCount, warnings);
  const totalReach = sumChecked('reach', outcomes.map((o) => o.reach), isCount, warnings);
  const totalSaves = sumChecked('saves', outcomes.map((o) => o.saves), isCount, warnings);
  const totalShares = sumChecked('shares', outcomes.map((o) => o.shares), isCount, warnings);
  const totalLikes = sumChecked('likes', outcomes.map((o) => o.likes), isCount, warnings);
  // followerDelta may legitimately be negative, but followers are
  // discrete people: a fractional delta is corrupt, not a measurement.
  const netFollowerDelta = sumChecked(
    'followerDelta', outcomes.map((o) => o.followerDelta), isIntegerDelta, warnings,
  );

  // A rate above 100% of reach is withheld as implausible (verify the
  // copy), never displayed as e.g. 500% saves-per-reach.
  const ratePerReach = (name: string, total: number | null): number | null => {
    if (!totalReach || totalReach <= 0 || total === null) return null;
    if (total > totalReach) {
      warnings.push(
        `${name} exceed total reach — rate withheld, verify the hand-copied numbers`,
      );
      return null;
    }
    return Math.round((total / totalReach) * 1000) / 10;
  };
  const sendsPerReachPct = ratePerReach('shares', totalShares);
  const savesPerReachPct = ratePerReach('saves', totalSaves);
  const likesPerReachPct = ratePerReach('likes', totalLikes);

  const avgWatchTimeSec = avgChecked(
    'avgWatchTimeSec', outcomes.map((o) => o.avgWatchTimeSec),
    (v) => Number.isFinite(v) && v >= 0 && v <= MAX_AVG_WATCH_SEC, warnings,
  );
  const avgSkipRatePct = avgChecked(
    'skipRatePct', outcomes.map((o) => o.skipRatePct),
    (v) => Number.isFinite(v) && v >= 0 && v <= 100, warnings,
  );

  let currentFollowersEstimate: number | null = null;
  if (!Number.isInteger(baseline?.followers) || (baseline?.followers as number) < 0) {
    warnings.push(
      `baseline followers (${REDACTED}) is not a non-negative integer count — follower estimate withheld`,
    );
  } else if (netFollowerDelta === null && outcomes.some((o) => o.followerDelta !== null && o.followerDelta !== undefined)) {
    warnings.push('follower estimate withheld because followerDelta is corrupt');
  } else {
    const estimate = baseline.followers + (netFollowerDelta ?? 0);
    if (estimate < 0) {
      warnings.push(
        `baseline followers plus followerDelta gives a negative follower estimate — withheld, verify the numbers`,
      );
    } else {
      currentFollowersEstimate = estimate;
    }
  }

  // Batch41: sufficiency/pattern require MEASURED metrics. 15 reels
  // with every metric null previously read 'sufficient' +
  // canClaimPattern:true — a pattern claimed from no numbers.
  const measuredReels = outcomes.filter(
    (o) => o.format === 'reel'
      && ((o.views !== null && o.views !== undefined && isCount(o.views))
        || (o.reach !== null && o.reach !== undefined && isCount(o.reach)))
  ).length;
  if (reelsCount >= 15 && measuredReels < 15) {
    warnings.push(
      `only ${measuredReels} of ${reelsCount} Reels carry measured views/reach — empty rows are not proof, sufficiency capped below 'sufficient' and no pattern claimed`
    );
  }

  let sufficiency: SufficiencyLevel = 'insufficient';
  let sufficiencyNotice =
    'Insufficient data (n < 5 Reels). No trend or causal conclusions are drawn — raw baseline and posts only.';

  if (measuredReels >= 15 && warnings.length === 0) {
    sufficiency = 'sufficient';
    sufficiencyNotice = `Measured sample (n = ${measuredReels} measured Reels). Results can be shown alongside exact baseline dates.`;
  } else if (reelsCount >= 15) {
    // Distinct-Reel count is met, but duplicate/fractional/corrupt
    // rows were found: never label that 'sufficient' (and never a
    // pattern) until the source rows are repaired.
    sufficiency = 'directional';
    sufficiencyNotice = `Directional only (n = ${reelsCount} distinct Reels, but data-quality warnings below cap sufficiency below 'sufficient' until the rows are repaired).`;
  } else if (reelsCount >= 5) {
    sufficiency = 'directional';
    sufficiencyNotice = `Directional only (n = ${reelsCount} Reels; wait for >= 15 before treating as repeatable proof).`;
  }

  // Batch 114: cap warnings/notice — corrupt-row floods are
  // summarised by count, never a ~400k-char notice.
  const cappedWarnings = warnings.length > MAX_WARNINGS
    ? [...warnings.slice(0, MAX_WARNINGS),
      `and ${warnings.length - MAX_WARNINGS} further data-quality warning(s) withheld by the warning bound`]
    : warnings;
  if (cappedWarnings.length > 0) {
    sufficiencyNotice += ` Data-quality warning: ${cappedWarnings.join('; ')}.`;
  }

  return {
    sampleSize: n,
    reelsCount,
    sufficiency,
    sufficiencyNotice,
    totalViews,
    totalReach,
    totalSaves,
    totalShares,
    totalLikes,
    netFollowerDelta,
    currentFollowersEstimate,
    warnings: cappedWarnings,
    sendsPerReachPct,
    savesPerReachPct,
    likesPerReachPct,
    avgWatchTimeSec,
    avgSkipRatePct,
    // Corrupt or unmeasured numbers cannot support a pattern claim.
    canClaimPattern: measuredReels >= 15 && warnings.length === 0,
  };
}

/**
 * Batch 114: snapshot baseline/rows getter-safely — a throwing
 * row/post/baseline getter fails closed generic (insufficient,
 * no totals, no pattern claim), never echoing.
 */
export function computeProofSummary(
  baseline: CreatorBaseline,
  outcomesInput: PostOutcome[]
): ProofSummary {
  try {
    return computeProofSummaryInner(baseline, outcomesInput);
  } catch {
    const warnings = [
      'outcome rows are unreadable (corrupt/getter input) — no posts counted, no pattern claimed',
    ];
    return {
      sampleSize: 0, reelsCount: 0, sufficiency: 'insufficient',
      sufficiencyNotice:
        `Insufficient data (n < 5 Reels). No trend or causal conclusions are drawn — raw baseline and posts only. Data-quality warning: ${warnings[0]}.`,
      totalViews: null, totalReach: null, totalSaves: null,
      totalShares: null, totalLikes: null, netFollowerDelta: null,
      currentFollowersEstimate: null, warnings,
      sendsPerReachPct: null, savesPerReachPct: null,
      likesPerReachPct: null, avgWatchTimeSec: null,
      avgSkipRatePct: null, canClaimPattern: false,
    };
  }
}
