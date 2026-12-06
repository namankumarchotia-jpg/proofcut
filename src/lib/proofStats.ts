import type { CreatorBaseline, PostOutcome } from '../types/studio';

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
  currentFollowersEstimate: number;
  sendsPerReachPct: number | null;
  savesPerReachPct: number | null;
  likesPerReachPct: number | null;
  avgWatchTimeSec: number | null;
  avgSkipRatePct: number | null;
  canClaimPattern: boolean;
}

function sumNullable(values: Array<number | null | undefined>): number | null {
  const present = values.filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  if (present.length === 0) return null;
  return present.reduce((a, b) => a + b, 0);
}

function avgNullable(values: Array<number | null | undefined>): number | null {
  const present = values.filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  if (present.length === 0) return null;
  return Math.round((present.reduce((a, b) => a + b, 0) / present.length) * 10) / 10;
}

/**
 * Section 14 non-verdict interpretation: a single number is never a verdict.
 * Views without sends is completely different from modest views with strong sends.
 */
export function interpretPostOutcome(post: PostOutcome): string {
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

export function computeProofSummary(
  baseline: CreatorBaseline,
  outcomes: PostOutcome[]
): ProofSummary {
  const n = outcomes.length;
  const reelsCount = outcomes.filter((o) => o.format === 'reel').length;

  const totalViews = sumNullable(outcomes.map((o) => o.views));
  const totalReach = sumNullable(outcomes.map((o) => o.reach));
  const totalSaves = sumNullable(outcomes.map((o) => o.saves));
  const totalShares = sumNullable(outcomes.map((o) => o.shares));
  const totalLikes = sumNullable(outcomes.map((o) => o.likes));
  const netFollowerDelta = sumNullable(outcomes.map((o) => o.followerDelta));

  const sendsPerReachPct =
    totalReach && totalReach > 0 && totalShares !== null
      ? Math.round((totalShares / totalReach) * 1000) / 10
      : null;

  const savesPerReachPct =
    totalReach && totalReach > 0 && totalSaves !== null
      ? Math.round((totalSaves / totalReach) * 1000) / 10
      : null;

  const likesPerReachPct =
    totalReach && totalReach > 0 && totalLikes !== null
      ? Math.round((totalLikes / totalReach) * 1000) / 10
      : null;

  const avgWatchTimeSec = avgNullable(outcomes.map((o) => o.avgWatchTimeSec));
  const avgSkipRatePct = avgNullable(outcomes.map((o) => o.skipRatePct));

  let sufficiency: SufficiencyLevel = 'insufficient';
  let sufficiencyNotice =
    'Insufficient data (n < 5 Reels). No trend or causal conclusions are drawn — raw baseline and posts only.';

  if (reelsCount >= 15) {
    sufficiency = 'sufficient';
    sufficiencyNotice = `Measured sample (n = ${reelsCount} Reels). Results can be shown alongside exact baseline dates.`;
  } else if (reelsCount >= 5) {
    sufficiency = 'directional';
    sufficiencyNotice = `Directional only (n = ${reelsCount} Reels; wait for >= 15 before treating as repeatable proof).`;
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
    currentFollowersEstimate: baseline.followers + (netFollowerDelta ?? 0),
    sendsPerReachPct,
    savesPerReachPct,
    likesPerReachPct,
    avgWatchTimeSec,
    avgSkipRatePct,
    canClaimPattern: reelsCount >= 15,
  };
}
