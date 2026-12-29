/**
 * Edit-grammar constraint optimiser — PROTOTYPE (9 Dec 2026).
 *
 * Problem: allocate scene durations for a reel given a total duration, a
 * scene count, a learned pacing target (median shot from the Knowledge
 * Book), a hook constraint (first scene short), per-scene min/max, and
 * optional musical beat times cut points should snap to.
 *
 * Method: exact dynamic programming on a 0.1s grid minimising
 *   sum (scene - targetShot)^2  +  beatWeight * sum dist(cut, nearest beat)^2
 * subject to the constraints. Baseline for comparison: equal split
 * (what a naive generator does), which minimises pacing deviation but
 * ignores hook/beat constraints.
 *
 * Honest measurement (tests + docs/EDITING_TAXONOMY_COVERAGE.md): the
 * optimiser satisfies hook/beat constraints the baseline violates, at a
 * measurable cost in pacing deviation. It does NOT "beat" the baseline
 * on pacing deviation — equal split is optimal for that single term by
 * construction. Keep as documented prototype until generation wiring
 * proves value on real reels; no hype claim.
 */

export interface AllocationRequest {
  totalSec: number;
  sceneCount: number;
  targetShotSec: number;
  hookMaxSec?: number;
  minSceneSec?: number;
  maxSceneSec?: number;
  beatTimesSec?: number[];
  beatWeight?: number;
}

export interface AllocationResult {
  durationsSec: number[];
  feasible: boolean;
  /** Mean squared deviation from targetShotSec. */
  pacingMse: number;
  hookSatisfied: boolean;
  /** Mean distance from each internal cut to the nearest beat (null: no beats). */
  meanBeatDistanceSec: number | null;
}

const GRID = 10; // 0.1s units

// Batch 65 (batch64 hunt #5): validate at source — NaN total
// threw RangeError, 0-scene/Infinity read feasible with NaN
// pacing, and huge totals allocated an unbounded DP grid.
// Corrupt requests are infeasible with no durations claimed;
// the DP transition estimate is capped so a bounded-but-huge
// request (600s x 100 scenes x wide duration range) degrades
// to infeasible instead of allocating/looping unbounded.
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const MAX_DP_TRANSITIONS = 20_000_000;
function validRequest(req: AllocationRequest): boolean {
  if (!isRec(req) || !finiteIn(req.totalSec, 1, 600)
    || !Number.isInteger(req.sceneCount)
    || req.sceneCount < 1 || req.sceneCount > 100
    || !finiteIn(req.targetShotSec, 0.1, 60)
    || (req.hookMaxSec !== undefined && !finiteIn(req.hookMaxSec, 0.1, 600))
    || (req.minSceneSec !== undefined && !finiteIn(req.minSceneSec, 0.1, 60))
    || (req.maxSceneSec !== undefined && !finiteIn(req.maxSceneSec, 0.1, 600))
    || (req.beatWeight !== undefined && !finiteIn(req.beatWeight, 0, 100))
    || (req.beatTimesSec !== undefined && (!Array.isArray(req.beatTimesSec)
      || req.beatTimesSec.length > 500
      || req.beatTimesSec.some((b) => !finiteIn(b, 0, req.totalSec))))) {
    return false;
  }
  return (req.minSceneSec ?? 0.5) <= (req.maxSceneSec ?? req.totalSec);
}
const infeasible = (): AllocationResult => ({
  durationsSec: [], feasible: false, pacingMse: Number.POSITIVE_INFINITY,
  hookSatisfied: false, meanBeatDistanceSec: null,
});

function evaluate(durations: number[], req: AllocationRequest): AllocationResult {
  const pacingMse =
    durations.reduce((s, d) => s + (d - req.targetShotSec) ** 2, 0) / durations.length;
  let meanBeatDistanceSec: number | null = null;
  if (req.beatTimesSec && req.beatTimesSec.length > 0 && durations.length > 1) {
    let cursor = 0;
    const distances: number[] = [];
    for (let i = 0; i < durations.length - 1; i += 1) {
      cursor += durations[i];
      distances.push(Math.min(...req.beatTimesSec.map((b) => Math.abs(b - cursor))));
    }
    meanBeatDistanceSec = distances.reduce((a, b) => a + b, 0) / distances.length;
  }
  return {
    durationsSec: durations,
    feasible: true,
    pacingMse,
    hookSatisfied: req.hookMaxSec === undefined || durations[0] <= req.hookMaxSec + 1e-9,
    meanBeatDistanceSec,
  };
}

export function equalSplitBaseline(req: AllocationRequest): AllocationResult {
  if (!validRequest(req)) return infeasible();
  const each = req.totalSec / req.sceneCount;
  return evaluate(Array.from({ length: req.sceneCount }, () => each), req);
}

export function optimiseSceneDurations(req: AllocationRequest): AllocationResult {
  if (!validRequest(req)) return infeasible();
  const totalUnits = Math.round(req.totalSec * GRID);
  const minUnits = Math.max(1, Math.round((req.minSceneSec ?? 0.5) * GRID));
  const maxUnits = Math.round((req.maxSceneSec ?? req.totalSec) * GRID);
  const hookMaxUnits =
    req.hookMaxSec === undefined ? maxUnits : Math.round(req.hookMaxSec * GRID);
  const beatWeight = req.beatWeight ?? 4;
  const beats = req.beatTimesSec ?? [];
  const transitions = req.sceneCount * (totalUnits + 1)
    * Math.max(1, Math.min(maxUnits, totalUnits) - minUnits + 1);
  if (!Number.isFinite(transitions) || transitions > MAX_DP_TRANSITIONS) {
    return infeasible();
  }
  // Nearest-beat distance per possible cut, computed once
  // (was recomputed per DP transition).
  const beatDistByUnit = beats.length > 0
    ? Array.from({ length: totalUnits + 1 }, (_, u) =>
        Math.min(...beats.map((b) => Math.abs(b - u / GRID))))
    : null;

  // dp[scene][unitsUsed] = min cost; parent pointers for reconstruction.
  const INF = Number.POSITIVE_INFINITY;
  let dp = new Array<number>(totalUnits + 1).fill(INF);
  dp[0] = 0;
  const parents: Array<Array<{ prev: number; dur: number } | null>> = [];
  for (let scene = 0; scene < req.sceneCount; scene += 1) {
    const next = new Array<number>(totalUnits + 1).fill(INF);
    const parent = new Array<{ prev: number; dur: number } | null>(totalUnits + 1).fill(null);
    const sceneMax = scene === 0 ? Math.min(maxUnits, hookMaxUnits) : maxUnits;
    for (let used = 0; used <= totalUnits; used += 1) {
      if (dp[used] === INF) continue;
      for (let dur = minUnits; dur <= sceneMax && used + dur <= totalUnits; dur += 1) {
        const remainingScenes = req.sceneCount - scene - 1;
        const remainingUnits = totalUnits - used - dur;
        if (remainingUnits < remainingScenes * minUnits) continue;
        if (remainingUnits > remainingScenes * maxUnits) continue;
        const durSec = dur / GRID;
        let cost = dp[used] + (durSec - req.targetShotSec) ** 2;
        if (beatDistByUnit && scene < req.sceneCount - 1) {
          cost += beatWeight * beatDistByUnit[used + dur] ** 2;
        }
        if (cost < next[used + dur]) {
          next[used + dur] = cost;
          parent[used + dur] = { prev: used, dur };
        }
      }
    }
    parents.push(parent);
    dp = next;
  }
  if (dp[totalUnits] === INF) return infeasible();
  const durations: number[] = [];
  let cursor = totalUnits;
  for (let scene = req.sceneCount - 1; scene >= 0; scene -= 1) {
    const step = parents[scene][cursor];
    if (!step) return infeasible();
    durations.unshift(step.dur / GRID);
    cursor = step.prev;
  }
  return evaluate(durations, req);
}
