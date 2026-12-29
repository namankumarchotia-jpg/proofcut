import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  deriveVoiceLineDurations,
  lintBlocksApproval,
  lintRunCoherence,
  lintSceneCoherence,
  rankCandidatesByTagOverlap,
  retimeScenesToVoice,
  snapCutToBeatGap,
  type LintSceneInput,
} from './coherenceLint';
import { RECIPE_MIN_SCENE_SEC, createRecipe } from './reelRecipe';

function baseInput(overrides: Partial<LintSceneInput> = {}): LintSceneInput {
  return {
    sceneNumber: 1,
    sceneStartSec: 0,
    sceneEndSec: 2.61,
    voiceLineStartSec: 0.1,
    voiceLineEndSec: 2.4,
    voiceTimingSource: 'measured_stt',
    // Batch 17B: measured_stt passes L1 only with script-alignment evidence.
    voiceScriptMatch: 'matched',
    concreteNouns: ['phone', 'savings'],
    assetTags: ['phone', 'person', 'screen'],
    eyesDescription: 'a close-up of a phone on a desk',
    assetMoodTag: 'finance',
    captionStyle: 'split_flap',
    transitionIn: 'crossfade',
    kenBurnsPreset: 'pan_left_to_right',
    musicBpm: 92,
    assetVerified: true,
    isTextCard: false,
    transitionDurationSec: 0.2,
    nextTransitionDurationSec: 0.2,
    onScreenCaption: 'rent paid stall',
    voiceoverLine: 'I paid rent for the stall',
    recipe: createRecipe('serious_explainer', 'auto', 'test'),
    ...overrides,
  };
}

describe('Coherence lint L1–L6 (deterministic, not a score)', () => {
  it('passes all six rules when the caption, voice, picture and recipe agree', () => {
    const report = lintSceneCoherence(baseInput());
    assert.equal(report.passed, true, report.results.map((r) => `${r.rule}:${r.reason}`).join(' | '));
    assert.deepEqual(
      report.results.map((r) => r.rule),
      ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'T1', 'C1']
    );
  });

  it('L1 fails when the voice line straddles the scene cut (the Index Fund Realism bug)', () => {
    // Scene 1 caption was 15 words in a 2.61s scene while the voice said different
    // words — the line did not fit inside the scene window.
    const report = lintSceneCoherence(
      baseInput({ voiceLineStartSec: 0.1, voiceLineEndSec: 3.4, sceneEndSec: 2.61 })
    );
    const l1 = report.results.find((r) => r.rule === 'L1');
    assert.equal(l1?.passed, false);
    assert.equal(report.passed, false);
  });

  it('L2 fails when no concrete noun appears in the footage tags or Eyes description', () => {
    const report = lintSceneCoherence(
      baseInput({ concreteNouns: ['index', 'fund'], assetTags: ['rain', 'window', 'night'], eyesDescription: 'rain on a window at night' })
    );
    const l2 = report.results.find((r) => r.rule === 'L2');
    assert.equal(l2?.passed, false);
    assert.ok(l2?.reason.includes('index'));
    assert.ok(l2?.reason.includes('does not illustrate'));
  });

  it('L2 passes on a text card and L6 is skipped for it', () => {
    const report = lintSceneCoherence(baseInput({ isTextCard: true, assetVerified: false }));
    assert.equal(report.results.find((r) => r.rule === 'L2')?.passed, true);
    assert.equal(report.results.find((r) => r.rule === 'L6')?.passed, true);
  });

  it('L4 fails when the caption style or transition is outside the recipe', () => {
    const report = lintSceneCoherence(baseInput({ captionStyle: 'rgb_glitch' }));
    assert.equal(report.results.find((r) => r.rule === 'L4')?.passed, false);
    const report2 = lintSceneCoherence(baseInput({ transitionIn: 'whip_pan' }));
    assert.equal(report2.results.find((r) => r.rule === 'L4')?.passed, false);
  });

  it('L5 is unverified when no music BPM is measured and fails outside the recipe range', () => {
    const missing = lintSceneCoherence(baseInput({ musicBpm: null })).results.find((r) => r.rule === 'L5');
    assert.equal(missing?.passed, false);
    assert.equal(missing?.status, 'unverified');
    assert.equal(lintSceneCoherence(baseInput({ musicBpm: 140 })).results.find((r) => r.rule === 'L5')?.passed, false);
  });

  it('any lint failure blocks approval', () => {
    const clean = lintRunCoherence([baseInput()]);
    assert.equal(clean.allPassed, true);
    assert.equal(lintBlocksApproval(clean), false);
    const dirty = lintRunCoherence([baseInput({ assetVerified: false })]);
    assert.equal(dirty.allPassed, false);
    assert.equal(lintBlocksApproval(dirty), true);
    // Fail closed: no lint report is unchecked, not passed.
    assert.equal(lintBlocksApproval(undefined), true);
    assert.equal(lintBlocksApproval(null), true);
    assert.deepEqual(
      dirty.failedRules.map((f) => `${f.sceneNumber}:${f.rule}`),
      ['1:L6']
    );
  });
});

describe('Candidate ranking by tag overlap', () => {
  it('ranks the candidate whose tags match the concrete nouns first, keeping order on ties', () => {
    const ranked = rankCandidatesByTagOverlap(
      [
        { id: 'a', tags: ['rain', 'window'] },
        { id: 'b', tags: ['phone', 'savings', 'desk'] },
        { id: 'c', tags: ['phone', 'screen'] },
      ],
      ['phone', 'savings']
    );
    assert.deepEqual(ranked.map((r) => r.candidate.id), ['b', 'c', 'a']);
    assert.equal(ranked[0].overlapCount, 2);
    assert.deepEqual(ranked[0].matchedNouns, ['phone', 'savings']);
    assert.equal(ranked[2].overlapCount, 0);
  });
});

describe('Voice-line timing derivation', () => {
  it('apportions the measured total audio duration by word count and sums to the total', () => {
    const out = deriveVoiceLineDurations(
      [{ text: 'Index funds are slow.' }, { text: 'Inflation is the silent tax on your savings, every single year.' }],
      10
    );
    assert.ok(out);
    assert.equal(out.voiceTimingSource, 'estimated_from_measured_total');
    assert.equal(out.timings.length, 2);
    assert.ok(out.timings.every((t) => t.estimated));
    // Second (longer) line gets the longer window.
    assert.ok(out.timings[1].endSec - out.timings[1].startSec > out.timings[0].endSec - out.timings[0].startSec);
    // Last line ends at the measured total (within rounding).
    assert.ok(Math.abs(out.timings[1].endSec - 10) < 0.05);
  });

  it('returns null when there is no audio duration to derive from', () => {
    assert.equal(deriveVoiceLineDurations([{ text: 'Hello.' }], 0), null);
    assert.equal(deriveVoiceLineDurations([], 10), null);
  });
});

describe('Re-time scenes to voice (Round 13 gap 2-S3)', () => {
  // Reported repro: a 16s voice with 4 lines. Before the fix the scenes came
  // out [3.93, 3.93, 0.34, -3.74] — 4.46s against 16s of audio, with a
  // negative scene — because RECIPE_MAX_SCENE_SEC capped an absolute
  // timestamp and half of each 0.3s pause fell between scenes unaccounted.
  it('tiles 4 scenes across a 16s voice with no negative scene and no dropped time', () => {
    const lines = [
      'Index funds grow slowly while inflation eats your savings',
      'Compounding rewards the patient and punishes the impatient trader',
      'Start early with small amounts and let time work',
      'Your future self will thank you for starting today',
    ];
    const derived = deriveVoiceLineDurations(
      lines.map((text) => ({ text })),
      16
    );
    assert.ok(derived);
    const scenes = lines.map((voiceoverLine) => ({ durationSec: 2.61, voiceoverLine }));
    const { scenes: retimed } = retimeScenesToVoice(scenes, derived.timings, []);
    const durations = retimed.map((s) => s.durationSec);
    assert.deepEqual(durations, [4.08, 4.08, 4.08, 3.78]);
    assert.ok(durations.every((d) => d >= RECIPE_MIN_SCENE_SEC));
    const total = durations.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(total - 16) < 0.05, `scene durations sum to ${total}s, expected ~16s`);
  });

  it('never cuts speech: a single long line keeps its full window', () => {
    const derived = deriveVoiceLineDurations(
      [{ text: 'Index funds are not a get-rich-quick scheme.' }],
      16
    );
    assert.ok(derived);
    const { scenes: retimed } = retimeScenesToVoice(
      [{ durationSec: 2.61, voiceoverLine: 'Index funds are not a get-rich-quick scheme.' }],
      derived.timings,
      []
    );
    assert.ok(Math.abs(retimed[0].durationSec - 16) < 0.05);
  });

  it('keeps the full 16s when beats snap the cuts', () => {
    const lines = [
      'Index funds grow slowly while inflation eats your savings',
      'Compounding rewards the patient and punishes the impatient trader',
      'Start early with small amounts and let time work',
      'Your future self will thank you for starting today',
    ];
    const derived = deriveVoiceLineDurations(
      lines.map((text) => ({ text })),
      16
    );
    assert.ok(derived);
    const scenes = lines.map((voiceoverLine) => ({ durationSec: 2.61, voiceoverLine }));
    // Beats inside the 0.3s pauses between lines (gaps ~3.78–4.08, 7.86–8.16, 11.94–12.24).
    // The earlier local fix dropped time here: it started each scene at its line
    // start instead of the previous cut, so a snapped cut left a gap unaccounted.
    const { scenes: retimed, cutsSnapped } = retimeScenesToVoice(scenes, derived.timings, [4.0, 8.0, 12.0]);
    const durations = retimed.map((s) => s.durationSec);
    assert.ok(cutsSnapped >= 1, `expected at least one snapped cut, got ${cutsSnapped}`);
    assert.ok(durations.every((d) => d >= RECIPE_MIN_SCENE_SEC));
    const total = durations.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(total - 16) < 0.05, `scene durations sum to ${total}s, expected ~16s`);
  });
});

describe('Gap-only beat snap', () => {
  it('snaps a cut to a beat inside a gap and never moves a cut into speech', () => {
    const beats = [2.61, 5.22, 7.83];
    const speech = [
      { startSec: 0, endSec: 2.4 },
      { startSec: 2.7, endSec: 5.0 },
    ];
    // 2.61 lies in the gap between the two lines (2.4–2.7) → snap allowed.
    const ok = snapCutToBeatGap(2.55, beats, speech);
    assert.equal(ok.snapped, true);
    assert.equal(ok.snappedSec, 2.61);
    // 5.22 is inside the second line's speech window (2.7–5.0)? No — 5.22 is after 5.0,
    // but within tolerance of cut 5.1 it is in a gap too. Use a cut inside speech instead:
    const blocked = snapCutToBeatGap(5.22, beats, [{ startSec: 5.0, endSec: 7.0 }]);
    assert.equal(blocked.snapped, false);
    assert.equal(blocked.snappedSec, 5.22);
  });

  it('leaves the cut on the sentence boundary when no beat is close enough', () => {
    const res = snapCutToBeatGap(3.0, [2.61, 5.22], []);
    assert.equal(res.snapped, false);
    assert.equal(res.snappedSec, 3.0);
  });
});

describe('batch34 empty run fails closed at source', () => {
  it('lintRunCoherence([]) is unmeasured, not allPassed', () => {
    const report = lintRunCoherence([]);
    assert.equal(report.allPassed, false);
    assert.equal(report.scenes.length, 0);
    assert.match(report.runIssues?.join(' ') ?? '', /unmeasured/);
    assert.equal(lintBlocksApproval(report), true);
  });
});

describe('batch45 coherence owner fixes', () => {
  it('forged allPassed reports block approval (recomputed)', () => {
    assert.equal(lintBlocksApproval({
      allPassed: true, scenes: [],
      failedRules: [{ sceneNumber: 1, rule: 'L6', reason: 'x' }],
      checkedAt: '2026-12-14T00:00:00Z',
    } as never), true);
    assert.equal(lintBlocksApproval({ allPassed: 'yes' } as never), true);
    const clean = lintRunCoherence([baseInput()]);
    assert.equal(lintBlocksApproval({ ...clean, allPassed: false }), true);
    assert.equal(lintBlocksApproval(clean), false);
  });

  it('string booleans and missing evidence never pass', () => {
    const s = lintSceneCoherence(baseInput({
      isTextCard: 'yes', assetVerified: 'yes', hasVoiceTrack: 'yes',
      assetMoodTag: undefined, musicBpm: null,
      onScreenCaption: undefined, voiceoverLine: undefined,
      transitionDurationSec: undefined, nextTransitionDurationSec: undefined,
    } as never));
    assert.equal(s.passed, false);
    for (const rule of ['L1', 'L2', 'L3', 'L5', 'L6', 'T1', 'C1'] as const) {
      assert.equal(s.results.find((r) => r.rule === rule)?.passed, false, rule);
    }
    assert.equal(s.results.find((r) => r.rule === 'L5')?.status, 'unverified');
    assert.equal(s.results.find((r) => r.rule === 'T1')?.status, 'unverified');
    assert.equal(s.results.find((r) => r.rule === 'C1')?.status, 'unverified');
  });

  it('duplicate sceneNumbers and corrupt input degrade, never throw', () => {
    const dup = lintRunCoherence([baseInput(), baseInput()]);
    assert.equal(dup.allPassed, false);
    assert.match(dup.runIssues?.join(' ') ?? '', /Duplicate/);
    assert.equal(lintBlocksApproval(dup), true);
    assert.equal(lintSceneCoherence(null as never).passed, false);
    assert.equal(lintSceneCoherence(baseInput({ recipe: null } as never)).passed, false);
    assert.equal(deriveVoiceLineDurations([null] as never, 10), null);
    assert.equal(deriveVoiceLineDurations(null as never, 10), null);
  });

  it('snap validates cut, tolerance and windows', () => {
    assert.equal(snapCutToBeatGap(5, [95], [], Infinity).snapped, false);
    assert.equal(snapCutToBeatGap(5, [5.1], [{ startSec: NaN, endSec: NaN }]).snapped, false);
    assert.equal(snapCutToBeatGap(0.05, [-0.05], []).snapped, false);
    assert.equal(snapCutToBeatGap(NaN, [1], []).snapped, false);
  });

  it('derived timings end at the measured total, sensitive text refused', () => {
    const out = deriveVoiceLineDurations(
      Array.from({ length: 20 }, () => ({ text: 'word', pauseBeforeSec: 0, pauseAfterSec: 0 })), 1);
    assert.ok(out);
    assert.ok(Math.abs(out.timings.at(-1)!.endSec - 1) < 0.05);
    assert.equal(deriveVoiceLineDurations(
      [{ text: 'call 9876543210 now please' }], 5), null);
  });
});
