/**
 * Held-out (leave-one-out) evaluation of pacing prediction + optimiser.
 *
 * For each of the 47 measured profiles, predict its avgShotLengthSec
 * from the other 46 only:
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
 */
import { listDistilledStyles } from './distilledStyles';
import { nicheFromProfileId } from './knowledgeBookAggregation';
import { optimiseSceneDurations } from './editGrammarOptimiser';

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export interface LooResult {
  profiles: number;
  nicheMedian: { n: number; maeSec: number; medianAbsErrorSec: number };
  globalMedian: { n: number; maeSec: number; medianAbsErrorSec: number };
  optimiserMean: { n: number; maeSec: number; medianAbsErrorSec: number; hookSatisfied: number };
}

export function leaveOneOutPacingEvaluation(): LooResult {
  const styles = listDistilledStyles();
  const nicheErrors: number[] = [];
  const globalErrors: number[] = [];
  const optimiserErrors: number[] = [];
  let hookSatisfied = 0;
  for (const held of styles) {
    const actual = held.patterns.avgShotLengthSec;
    const others = styles.filter((s) => s.id !== held.id);
    const niche = nicheFromProfileId(held.id);
    const sameNiche = others.filter((s) => nicheFromProfileId(s.id) === niche);
    const globalPred = median(others.map((s) => s.patterns.avgShotLengthSec));
    globalErrors.push(Math.abs(globalPred - actual));
    let target = globalPred;
    if (sameNiche.length > 0) {
      target = median(sameNiche.map((s) => s.patterns.avgShotLengthSec));
      nicheErrors.push(Math.abs(target - actual));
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
    if (allocation.feasible) {
      const mean =
        allocation.durationsSec.reduce((a, b) => a + b, 0) / allocation.durationsSec.length;
      optimiserErrors.push(Math.abs(mean - actual));
      if (allocation.hookSatisfied) hookSatisfied += 1;
    }
  }
  const summarise = (errors: number[]) => ({
    n: errors.length,
    maeSec: errors.reduce((a, b) => a + b, 0) / errors.length,
    medianAbsErrorSec: median(errors),
  });
  return {
    profiles: styles.length,
    nicheMedian: summarise(nicheErrors),
    globalMedian: summarise(globalErrors),
    optimiserMean: { ...summarise(optimiserErrors), hookSatisfied },
  };
}
