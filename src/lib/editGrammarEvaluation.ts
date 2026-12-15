/**
 * Held-out (leave-one-out) evaluation of pacing prediction + optimiser.
 *
 * For each of the 62 measured profiles, predict its avgShotLengthSec
 * from the other 61 only (62 measured profiles):
 *  - nicheMedian: median of the same niche's other profiles
 *    (undefined for n=1 niches — reported, not imputed);
 *  - globalMedian: median of all other profiles;
 *  - optimiserMean: mean scene duration the constraint optimiser
 *    allocates for a 30s reel using the niche/global target + hook
 *    constraint (what generation would actually emit).
 * Baselines: equal-split mean duration (= target by construction when
 * scene count is derived from it) is reported via globalMedian error.
 *
 * Honest expectation: the optimiser is a constraint allocator, not a
 * predictor; it should not beat the median baselines on pacing error,
 * and the numbers are reported either way.
 *
 * Batch50 (batch49 hunt #7 at source): headline niche/global/optimiser
 * errors cover DIFFERENT n (niche-available subset vs all profiles), so
 * headlineComparable is false; `comparable` recomputes all three on the
 * same niche-available subset. Corrupt profiles (non-finite/non-positive
 * avgShotLengthSec, missing/duplicate id) are dropped and counted in
 * droppedProfiles instead of silently shifting/NaN-ing the result.
 * Empty error sets keep maeSec/medianAbsErrorSec numeric (existing
 * callers do arithmetic) but carry finite:false — never read as 0.
 */
import { listDistilledStyles } from './distilledStyles';
import { nicheFromProfileId } from './knowledgeBookAggregation';
import { optimiseSceneDurations } from './editGrammarOptimiser';

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export interface LooCell {
  n: number; maeSec: number; medianAbsErrorSec: number;
  /** false when n=0 (mae/median are NaN, unmeasured — not zero error). */
  finite: boolean;
}
export interface LooResult {
  profiles: number;
  /** Corrupt bundled profiles dropped before evaluation. */
  droppedProfiles: number;
  /** Headline cells cover different n — never compare them directly. */
  headlineComparable: false;
  nicheMedian: LooCell;
  globalMedian: LooCell;
  optimiserMean: LooCell & { hookSatisfied: number };
  /** All three errors on the SAME niche-available subset (same n). */
  comparable: {
    n: number;
    nicheMedianMaeSec: number | null;
    globalMedianMaeSec: number | null;
    optimiserMaeSec: number | null;
    nicheMedianMedianAbsErrorSec: number | null;
    globalMedianMedianAbsErrorSec: number | null;
    optimiserMedianAbsErrorSec: number | null;
  };
}

export function leaveOneOutPacingEvaluation(): LooResult {
  const raw = listDistilledStyles();
  const seen = new Set<string>();
  const styles = raw.filter((s) => {
    const avg = s?.patterns?.avgShotLengthSec;
    if (typeof s?.id !== 'string' || !s.id || seen.has(s.id)
      || typeof avg !== 'number' || !Number.isFinite(avg) || avg <= 0) {
      return false;
    }
    seen.add(s.id);
    return true;
  });
  const nicheErrors: number[] = [];
  const globalErrors: number[] = [];
  const optimiserErrors: number[] = [];
  const rows: { niche: number | null; global: number; optimiser: number | null }[] = [];
  let hookSatisfied = 0;
  for (const held of styles) {
    const actual = held.patterns.avgShotLengthSec;
    const others = styles.filter((s) => s.id !== held.id);
    const niche = nicheFromProfileId(held.id);
    const sameNiche = others.filter((s) => nicheFromProfileId(s.id) === niche);
    if (others.length === 0) continue;
    const globalPred = median(others.map((s) => s.patterns.avgShotLengthSec));
    const globalError = Math.abs(globalPred - actual);
    globalErrors.push(globalError);
    let target = globalPred;
    let nicheError: number | null = null;
    if (niche !== null && sameNiche.length > 0) {
      target = median(sameNiche.map((s) => s.patterns.avgShotLengthSec));
      nicheError = Math.abs(target - actual);
      nicheErrors.push(nicheError);
    }
    const clampedTarget = Math.min(Math.max(target, 0.8), 8);
    const sceneCount = Math.max(3, Math.round(30 / clampedTarget));
    const allocation = optimiseSceneDurations({
      totalSec: 30,
      sceneCount,
      targetShotSec: clampedTarget,
      hookMaxSec: 2,
      minSceneSec: 0.8,
      maxSceneSec: 10,
    });
    let optimiserError: number | null = null;
    if (allocation.feasible && allocation.durationsSec.length > 0
      && allocation.durationsSec.every((d) => Number.isFinite(d))) {
      const mean =
        allocation.durationsSec.reduce((a, b) => a + b, 0) / allocation.durationsSec.length;
      if (Number.isFinite(mean)) {
        optimiserError = Math.abs(mean - actual);
        optimiserErrors.push(optimiserError);
        if (allocation.hookSatisfied) hookSatisfied += 1;
      }
    }
    rows.push({ niche: nicheError, global: globalError, optimiser: optimiserError });
  }
  const summarise = (errors: number[]): LooCell => {
    const maeSec = errors.length
      ? errors.reduce((a, b) => a + b, 0) / errors.length : NaN;
    const medianAbsErrorSec = errors.length ? median(errors) : NaN;
    return {
      n: errors.length, maeSec, medianAbsErrorSec,
      finite: Number.isFinite(maeSec) && Number.isFinite(medianAbsErrorSec),
    };
  };
  const subset = rows.filter(
    (r): r is { niche: number; global: number; optimiser: number } =>
      r.niche !== null && r.optimiser !== null);
  const maeOrNull = (errors: number[]) => (errors.length
    ? errors.reduce((a, b) => a + b, 0) / errors.length : null);
  const medianOrNull = (errors: number[]) => (errors.length ? median(errors) : null);
  return {
    profiles: styles.length,
    droppedProfiles: raw.length - styles.length,
    headlineComparable: false,
    nicheMedian: summarise(nicheErrors),
    globalMedian: summarise(globalErrors),
    optimiserMean: { ...summarise(optimiserErrors), hookSatisfied },
    comparable: {
      n: subset.length,
      nicheMedianMaeSec: maeOrNull(subset.map((r) => r.niche)),
      globalMedianMaeSec: maeOrNull(subset.map((r) => r.global)),
      optimiserMaeSec: maeOrNull(subset.map((r) => r.optimiser)),
      nicheMedianMedianAbsErrorSec: medianOrNull(subset.map((r) => r.niche)),
      globalMedianMedianAbsErrorSec: medianOrNull(subset.map((r) => r.global)),
      optimiserMedianAbsErrorSec: medianOrNull(subset.map((r) => r.optimiser)),
    },
  };
}
