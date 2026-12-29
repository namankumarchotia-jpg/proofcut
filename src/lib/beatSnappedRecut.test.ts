// Batch 33 lane D — beat-snapped re-cut planner invariants.
// Dry fixtures only; no rendering, no network, no quota.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyBeatSnappedRecut,
  beatRecutFingerprint,
  planBeatSnappedRecut,
  type RecutSceneInput,
} from './beatSnappedRecut';
import type { BeatMap } from './beatSyncCut';

const scenes = (...durations: number[]): RecutSceneInput[] =>
  durations.map((d, i) => ({ id: `scene-${i + 1}`, durationSec: d }));

const detected = (downbeatsSec: number[], beatsSec?: number[]): BeatMap => ({
  bpm: 120,
  beatsSec: beatsSec ?? downbeatsSec,
  downbeatsSec,
  source: 'detected',
});

/** The invariant bundle every applyable plan must satisfy. */
function assertInvariants(
  input: RecutSceneInput[],
  plan: ReturnType<typeof planBeatSnappedRecut>,
  opts: { windowSec: number; minSceneSec: number; maxSceneSec: number; hookHoldSec: number },
) {
  assert.equal(plan.approvalRequired, true);
  assert.equal(plan.autoApply, false);
  assert.equal(plan.scenes.length, input.length, 'scene count preserved');
  assert.deepEqual(plan.scenes.map((s) => s.id), input.map((s) => s.id), 'order/ids preserved');
  const total = input.reduce((a, s) => a + s.durationSec, 0);
  assert.ok(Math.abs(plan.totalDurationSec - total) < 1e-9, 'total preserved');
  assert.ok(
    Math.abs(plan.scenes.reduce((a, s) => a + s.proposedDurationSec, 0) - total) < 1e-9,
    'proposed durations sum to total',
  );
  for (const s of plan.scenes) {
    assert.ok(s.proposedDurationSec >= opts.minSceneSec - 1e-9, `${s.id} >= min`);
    assert.ok(s.proposedDurationSec <= opts.maxSceneSec + 1e-9, `${s.id} <= max`);
  }
  if (input.length > 1) {
    assert.ok(plan.boundaries[0].proposedSec >= opts.hookHoldSec - 1e-9, 'hook hold');
  }
  for (const b of plan.boundaries) {
    assert.ok(Math.abs(b.deltaSec) <= opts.windowSec + 1e-9, 'bounded window');
    assert.ok(b.reason.length > 0, 'every boundary disclosed with a reason');
  }
}

describe('batch33 beat-snapped re-cut planner', () => {
  it('snaps boundaries to nearest downbeat inside the window, total preserved', () => {
    const input = scenes(2.8, 2.1, 2.1); // boundaries 2.8, 4.9; total 7
    const plan = planBeatSnappedRecut(input, detected([3, 5]), {
      windowSec: 0.35, minSceneSec: 0.8, maxSceneSec: 4, hookHoldSec: 2.5,
    });
    assert.equal(plan.ok, true);
    assert.equal(plan.applyable, true);
    assert.equal(plan.evidence, 'downbeat_timestamps');
    assert.deepEqual(plan.boundaries.map((b) => b.proposedSec), [3, 5]);
    assert.deepEqual(plan.boundaries.map((b) => b.status), ['snapped_downbeat', 'snapped_downbeat']);
    assert.equal(plan.snappedRatio, 1);
    assert.equal(plan.maxMovementSec, 0.2);
    assertInvariants(input, plan, { windowSec: 0.35, minSceneSec: 0.8, maxSceneSec: 4, hookHoldSec: 2.5 });
  });

  it('already-on-downbeat counts as snapped with zero movement', () => {
    const plan = planBeatSnappedRecut(scenes(3, 2, 2), detected([3, 5]));
    assert.deepEqual(plan.boundaries.map((b) => b.status), ['already_on_downbeat', 'already_on_downbeat']);
    assert.equal(plan.totalMovementSec, 0);
    assert.equal(plan.snappedRatio, 1);
  });

  it('downbeat outside the window is not chased; unsnapped disclosed', () => {
    const input = scenes(2.8, 2.2, 2); // boundaries 2.8, 5.0
    const plan = planBeatSnappedRecut(input, detected([3.4, 5]), { windowSec: 0.35 });
    assert.equal(plan.applyable, true);
    assert.equal(plan.boundaries[0].status, 'unsnapped_no_downbeat_in_window');
    assert.equal(plan.boundaries[0].proposedSec, 2.8);
    assert.equal(plan.boundaries[0].nearestDownbeatSec, 3.4);
    assert.match(plan.boundaries[0].reason, /outside the 0\.35s window/);
    assert.equal(plan.boundaries[1].status, 'already_on_downbeat');
    assert.equal(plan.snappedRatio, 0.5);
  });

  it('hook hold beats snapping: a downbeat before the hold is refused', () => {
    // Boundary at 2.6, downbeat at 2.4 inside window but before 2.5 hold.
    const input = scenes(2.6, 2.4, 2);
    const plan = planBeatSnappedRecut(input, detected([2.4, 5]), { hookHoldSec: 2.5 });
    assert.equal(plan.applyable, true);
    assert.equal(plan.boundaries[0].status, 'unsnapped_constraints');
    assert.equal(plan.boundaries[0].proposedSec, 2.6);
    assertInvariants(input, plan, { windowSec: 0.35, minSceneSec: 0.8, maxSceneSec: 4, hookHoldSec: 2.5 });
  });

  it('min/max scene duration constrain the DP, not just each boundary alone', () => {
    // Boundaries 3.0, 3.9. Snapping both to 3.3/3.6 would make scene 2
    // 0.3s (< min 0.8). DP must keep at most one snap, feasibly.
    const input = scenes(3, 0.9, 3.1);
    const plan = planBeatSnappedRecut(input, detected([3.3, 3.6]), {
      windowSec: 0.35, minSceneSec: 0.8, maxSceneSec: 4, hookHoldSec: 2.5,
    });
    assert.equal(plan.applyable, true);
    assertInvariants(input, plan, { windowSec: 0.35, minSceneSec: 0.8, maxSceneSec: 4, hookHoldSec: 2.5 });
    assert.ok(plan.snappedCount <= 1);
    const unsnapped = plan.boundaries.find((b) => b.status.startsWith('unsnapped'));
    assert.ok(unsnapped, 'the refused snap is disclosed');
    assert.equal(unsnapped!.status, 'unsnapped_constraints');
  });

  it('locked boundary never moves, even onto an in-window downbeat', () => {
    const input: RecutSceneInput[] = [
      { id: 'hook', durationSec: 2.8, lockedBoundaryAfter: true },
      { id: 'body', durationSec: 2.2 },
      { id: 'end', durationSec: 2 },
    ];
    const plan = planBeatSnappedRecut(input, detected([3, 5]));
    assert.equal(plan.boundaries[0].status, 'unsnapped_locked');
    assert.equal(plan.boundaries[0].proposedSec, 2.8);
    assert.equal(plan.boundaries[1].status, 'already_on_downbeat');
  });

  it('no downbeat evidence: unchanged, ratio null (never 0 or 1)', () => {
    const input = scenes(2.8, 2.2, 2);
    const plan = planBeatSnappedRecut(input, { bpm: null, beatsSec: [], source: 'none' });
    assert.equal(plan.ok, true);
    assert.equal(plan.evidence, 'none');
    assert.equal(plan.snappedRatio, null);
    assert.deepEqual(plan.boundaries.map((b) => b.proposedSec), [2.8, 5]);
    assert.ok(plan.boundaries.every((b) => b.status === 'unsnapped_no_evidence'));
    assert.match(plan.disclosures.join(' '), /NOT beat-snapped/);
  });

  it('beats without downbeats are not promoted (bar phase unknown)', () => {
    const plan = planBeatSnappedRecut(scenes(2.8, 2.2, 2), {
      bpm: 120, beatsSec: [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5], source: 'detected',
    });
    assert.equal(plan.evidence, 'none');
    assert.equal(plan.snappedRatio, null);
    assert.match(plan.disclosures.join(' '), /bar phase is unknown/);
    assert.deepEqual(plan.boundaries.map((b) => b.proposedSec), [2.8, 5]);
  });

  it('BPM-only grid is labelled estimated, anchored at 0s', () => {
    // 120 BPM: beat 0.5s, estimated downbeats every 2s (2, 4, 6).
    const plan = planBeatSnappedRecut(scenes(2.2, 1.9, 2.9), {
      bpm: 120, beatsSec: [], source: 'detected',
    }, { hookHoldSec: 1.5 });
    assert.equal(plan.evidence, 'bpm_grid_estimated');
    assert.deepEqual(plan.boundaries.map((b) => b.proposedSec), [2, 4]);
    assert.match(plan.disclosures.join(' '), /estimated, not measured/);
  });

  it('infeasible original (scene over max) blocks with originals proposed', () => {
    const input = scenes(3, 6, 2); // scene 2 = 6s > max 4
    const plan = planBeatSnappedRecut(input, detected([3, 9]), { maxSceneSec: 4 });
    assert.equal(plan.ok, true);
    assert.equal(plan.applyable, false);
    assert.deepEqual(plan.boundaries.map((b) => b.proposedSec), [3, 9]);
    assert.match(plan.blocks.join(' '), /over maxSceneSec/);
    assert.match(plan.disclosures.join(' '), /BLOCKED/);
  });

  it('hook scene shorter than the hold blocks when no in-window downbeat fixes it', () => {
    const input = scenes(1.5, 3, 2.5);
    const plan = planBeatSnappedRecut(input, detected([4.5]), { hookHoldSec: 2.5, windowSec: 0.35 });
    assert.equal(plan.applyable, false);
    assert.match(plan.blocks.join(' '), /hook hold/);
    assert.deepEqual(plan.boundaries.map((b) => b.proposedSec), [1.5, 4.5]);
  });

  it('corrupt input fails closed', () => {
    const good = detected([3, 5]);
    assert.equal(planBeatSnappedRecut([], good).ok, false);
    assert.equal(planBeatSnappedRecut(scenes(3, -1), good).ok, false);
    assert.equal(planBeatSnappedRecut(
      [{ id: 'a', durationSec: 3 }, { id: 'a', durationSec: 2 }], good).ok, false);
    assert.equal(planBeatSnappedRecut(scenes(3, 2), good, { windowSec: NaN }).ok, false);
    assert.equal(planBeatSnappedRecut(scenes(3, 2), good, { windowSec: 2 }).ok, false,
      'window above the 1s planning max is named, not honoured');
    assert.equal(planBeatSnappedRecut(scenes(3, 2), good, { hookHoldSec: NaN }).ok, false);
    assert.equal(planBeatSnappedRecut(scenes(3, 2), good, { minSceneSec: 5, maxSceneSec: 4 }).ok, false);
    assert.equal(planBeatSnappedRecut(scenes(3, 2), {
      bpm: null, beatsSec: [], downbeatsSec: [3], source: 'none',
    }).ok, false, 'source none + downbeats is a contradiction');
    assert.equal(planBeatSnappedRecut(scenes(3, 2, 2), {
      bpm: 120, beatsSec: [1, 2, 3, 4, 5, 6], downbeatsSec: [3.4], source: 'detected',
    }).ok, false, 'downbeat not on any beat is corrupt evidence');
    assert.equal(planBeatSnappedRecut(scenes(3, 2), {
      bpm: 1000, beatsSec: [], source: 'none',
    }).ok, false, 'corrupt BPM named');
  });

  it('single scene: no boundary, no ratio claimed', () => {
    const plan = planBeatSnappedRecut(scenes(3), detected([1, 2]));
    assert.equal(plan.ok, true);
    assert.equal(plan.boundaryCount, 0);
    assert.equal(plan.snappedRatio, null);
    assert.equal(plan.applyable, true);
  });

  it('deterministic and does not mutate its input', () => {
    const input = scenes(2.8, 2.1, 2.1);
    const snapshot = JSON.stringify(input);
    const a = planBeatSnappedRecut(input, detected([3, 5]));
    const b = planBeatSnappedRecut(input, detected([3, 5]));
    assert.deepEqual(a, b);
    assert.equal(JSON.stringify(input), snapshot);
  });
});

describe('batch33 gated apply', () => {
  const input = scenes(2.8, 2.1, 2.1);
  const plan = planBeatSnappedRecut(input, detected([3, 5]));

  it('no approval = no change', () => {
    const r = applyBeatSnappedRecut(input, plan, {});
    assert.equal(r.applied, false);
    assert.deepEqual(r.scenes.map((s) => s.durationSec), [2.8, 2.1, 2.1]);
    assert.match(r.reason, /not approved/);
  });

  it('approval + fingerprint match applies exactly the planned durations', () => {
    const r = applyBeatSnappedRecut(input, plan, { approved: true });
    assert.equal(r.applied, true);
    assert.deepEqual(r.scenes.map((s) => s.durationSec), [3, 2, 2]);
    assert.equal(r.scenes.reduce((a, s) => a + s.durationSec, 0), 7);
    // Input untouched.
    assert.deepEqual(input.map((s) => s.durationSec), [2.8, 2.1, 2.1]);
  });

  it('stale plan (scenes changed since planning) refuses', () => {
    const changed = scenes(2.8, 2.1, 2.2);
    const r = applyBeatSnappedRecut(changed, plan, { approved: true });
    assert.equal(r.applied, false);
    assert.match(r.reason, /fingerprint/);
    assert.deepEqual(r.scenes.map((s) => s.durationSec), [2.8, 2.1, 2.2]);
  });

  it('blocked plan cannot be applied even with approval', () => {
    const blockedInput = scenes(3, 6, 2);
    const blocked = planBeatSnappedRecut(blockedInput, detected([3, 9]), { maxSceneSec: 4 });
    const r = applyBeatSnappedRecut(blockedInput, blocked, { approved: true });
    assert.equal(r.applied, false);
    assert.match(r.reason, /not applyable/);
  });
});

describe('batch46 owner fixes: forged plan / fingerprint / provenance', () => {
  const input = scenes(3, 3, 3);
  const beatMap = detected([3, 6]);

  it('forged plan envelope refuses at apply, originals unchanged', () => {
    const plan = planBeatSnappedRecut(input, beatMap);
    const forged = {
      ...plan,
      scenes: plan.scenes.map((sc, i) => ({
        ...sc, proposedDurationSec: [-5, 100, 0.01][i],
      })),
    };
    const r = applyBeatSnappedRecut(input, forged, { approved: true });
    assert.equal(r.applied, false);
    assert.match(r.reason, /does not re-prove/);
    assert.deepEqual(r.scenes.map((sc) => sc.durationSec), [3, 3, 3]);
    // Tampered approval flags / version / counts also refuse.
    for (const tampered of [
      { ...plan, approvalRequired: false },
      { ...plan, autoApply: true },
      { ...plan, version: 'forged' },
      { ...plan, snappedCount: 99 },
      { ...plan, totalDurationSec: 99 },
    ]) {
      assert.equal(
        applyBeatSnappedRecut(input, tampered as never, { approved: true }).applied,
        false, JSON.stringify(tampered));
    }
  });

  it('re-plan at apply: plan from other evidence refuses', () => {
    const plan = planBeatSnappedRecut(input, beatMap);
    const ok = applyBeatSnappedRecut(input, plan, { approved: true, beatMap });
    assert.equal(ok.applied, true);
    const other = applyBeatSnappedRecut(input, plan, {
      approved: true, beatMap: { bpm: null, beatsSec: [], source: 'none' },
    });
    assert.equal(other.applied, false);
    assert.match(other.reason, /fresh re-plan/);
  });

  it('fingerprint is unambiguous (delimiter ids, sub-ms durations)', () => {
    assert.notEqual(
      beatRecutFingerprint([{ id: 'a:3000|b', durationSec: 3 }]),
      beatRecutFingerprint(scenes(3, 3)),
    );
    assert.notEqual(
      beatRecutFingerprint([{ id: 'a', durationSec: 3.0001 }]),
      beatRecutFingerprint([{ id: 'a', durationSec: 3.0002 }]),
    );
  });

  it('source none with BPM/beats is a contradiction, no grid estimated', () => {
    for (const bm of [
      { bpm: 120, beatsSec: [], source: 'none' },
      { bpm: null, beatsSec: [3, 6], source: 'none' },
    ] as BeatMap[]) {
      const plan = planBeatSnappedRecut(input, bm);
      assert.equal(plan.ok, false);
      assert.equal(plan.evidence, 'none');
      assert.match(plan.errors.join(' '), /provenance contradiction/);
    }
  });

  it('lockedBoundaryAfter must be an exact boolean', () => {
    const plan = planBeatSnappedRecut(
      [{ id: 'a', durationSec: 3, lockedBoundaryAfter: 'false' },
        ...scenes(3, 3)] as never,
      beatMap,
    );
    assert.equal(plan.ok, false);
    assert.match(plan.errors.join(' '), /exact boolean/);
  });

  it('duplicate case/padding ids, bounds, out-of-timeline beats named', () => {
    assert.equal(planBeatSnappedRecut(
      [{ id: 'Scene-1', durationSec: 3 }, { id: ' scene-1 ', durationSec: 3 }],
      beatMap).ok, false);
    assert.equal(planBeatSnappedRecut(
      Array.from({ length: 31 }, (_, i) => ({ id: `s${i}`, durationSec: 3 })),
      beatMap).ok, false);
    assert.equal(planBeatSnappedRecut(input, {
      bpm: 120, beatsSec: [-1, 3, 6], downbeatsSec: [3, 6], source: 'detected',
    }).ok, false, 'negative beat named, not dropped');
    assert.equal(planBeatSnappedRecut(input, {
      bpm: 120, beatsSec: [3, 6, 99], downbeatsSec: [3, 6], source: 'detected',
    }).ok, false, 'out-of-timeline beat named, not dropped');
    assert.equal(planBeatSnappedRecut(input, {
      bpm: 120, beatsSec: [6, 3], downbeatsSec: [3, 6], source: 'detected',
    }).ok, false, 'unsorted beats untrusted');
  });
});
