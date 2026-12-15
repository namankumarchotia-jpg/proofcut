// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { guardedPreRenderPlan, guardedScoreComparison, OWED_WIRING, preRenderGateForRun } from './batch31Wiring';

const clean = {
  cues: [{ startSec: 0, endSec: 2, text: 'hello there' }],
  beat: { durationSec: 10, targetShotSec: 2.5, bpm: 120 },
  lutPresetId: 'warm-creator',
  cubePath: 'looks/warm.cube',
};

describe('batch31 wiring seam (zero quota, approval gate on)', () => {
  test('clean pre-render plan is renderable', () => {
    const r = guardedPreRenderPlan(clean);
    expect(r.verdict).toBe('pass');
    expect(r.renderable?.lutFilter).toContain('lut3d');
    expect(r.renderable?.shotsSec.every((s) => Number.isFinite(s) && s > 0)).toBe(true);
  });
  test('any corrupt guard blocks and exposes no renderable plan', () => {
    for (const bad of [
      { ...clean, cues: [] },
      { ...clean, cues: [{ startSec: NaN, endSec: 2, text: 'hi' }] },
      { ...clean, beat: { durationSec: NaN, targetShotSec: 2 } },
      { ...clean, lutPresetId: 'bogus' },
      { ...clean, cubePath: "a.cube',movie=/etc/passwd[x]" },
    ]) {
      const r = guardedPreRenderPlan(bad);
      expect(r.verdict).toBe('block');
      expect(r.renderable).toBeNull();
      expect(r.blocks.length).toBeGreaterThan(0);
    }
  });
  test('score delta only under recorded identical judge', () => {
    const same = { reviewerModel: ' gemini ', judgePromptHash: ' a1b2c3d4e5f6 ' };
    expect(guardedScoreComparison({ current: same, previous: { reviewerModel: 'gemini', judgePromptHash: 'a1b2c3d4e5f6' }, currentScore: 6.2, previousScore: 5.8 }).delta).toBe(0.4);
    const blank = guardedScoreComparison({ current: { reviewerModel: ' ', judgePromptHash: ' ' }, previous: { reviewerModel: ' ', judgePromptHash: ' ' }, currentScore: 6.2, previousScore: 5.8 });
    expect(blank.comparable).toBe(false); expect(blank.delta).toBeNull(); expect(blank.verdict).toBe('unmeasured');
    const changed = guardedScoreComparison({ current: same, previous: { reviewerModel: 'gemini', judgePromptHash: 'f6e5d4c3b2a1' }, currentScore: 6.2, previousScore: 5.8 });
    expect(changed.delta).toBeNull(); expect(changed.verdict).toBe('block');
    expect(guardedScoreComparison({ current: same, previous: same, currentScore: NaN, previousScore: 5.8 }).delta).toBeNull();
  });
  test('owed wiring is documented, not silently assumed done', () => {
    expect(OWED_WIRING.join(' ')).toContain('beat-snapped re-cutting remains owed');
    expect(OWED_WIRING.join(' ')).toContain('detectVerdictLine');
  });
});

describe('batch32 pre-render gate for a run (production call-site adapter)', () => {
  const scenes = [
    { durationSec: 3, onScreenCaption: 'first caption here', voiceoverLine: 'First spoken line.' },
    { durationSec: 3, onScreenCaption: 'second caption here', voiceoverLine: 'Second spoken line.' },
  ];
  test('clean run with recorded tempo + chosen look passes and exposes LUT to splice', () => {
    const r = preRenderGateForRun({
      scenes, music: { bpm: 120 }, targetPacingSec: 3, lutPresetId: 'warm-creator', mode: 'agency',
    });
    expect(r.allowed).toBe(true);
    expect(r.verdict).toBe('pass');
    expect(r.lutFilterToApply).toContain('colorbalance');
    expect(r.unmeasured).toEqual([]);
    expect(r.autoPublish).toBe(false);
  });
  test('absent tempo/look read unmeasured by name, never pass', () => {
    const r = preRenderGateForRun({ scenes, mode: 'personal' });
    expect(r.allowed).toBe(true);
    expect(r.verdict).toBe('warn');
    expect(r.unmeasured.join(' ')).toContain('beat tempo unmeasured');
    expect(r.unmeasured.join(' ')).toContain('colour look unchosen');
    expect(r.lutFilterToApply).toBeNull();
    expect(r.disclosure).toContain('never a pass');
  });
  test('corrupt inputs block both modes (raw, not clamped)', () => {
    for (const bad of [
      { scenes: [{ durationSec: NaN, onScreenCaption: 'x' }] },
      { scenes, music: { bpm: 999 } },
      { scenes, music: { beatTimestampsSec: [2, 1] } },
      { scenes, lutPresetId: 'bogus' },
      { scenes, lutPresetId: 'warm-creator', cubePath: "a.cube',movie=/etc/passwd[x]" },
      { scenes: [{ durationSec: 3, onScreenCaption: 'x', captionOffsetSec: 2.5, captionDurationSec: 2 }] },
      { scenes: [] },
    ]) {
      for (const mode of ['personal', 'agency'] as const) {
        const r = preRenderGateForRun({ ...bad, mode });
        expect(r.allowed).toBe(false);
        expect(r.verdict).toBe('block');
        expect(r.lutFilterToApply).toBeNull();
        expect(r.blocks.length).toBeGreaterThan(0);
      }
    }
  });
  test('absent captions: agency blocks, personal warns unmeasured', () => {
    const blank = [{ durationSec: 3, onScreenCaption: '', voiceoverLine: 'spoken only' }];
    const agency = preRenderGateForRun({ scenes: blank, mode: 'agency' });
    expect(agency.allowed).toBe(false);
    expect(agency.blocks.join(' ')).toContain('unmeasured blocks');
    const personal = preRenderGateForRun({ scenes: blank, mode: 'personal' });
    expect(personal.allowed).toBe(true);
    expect(personal.verdict).toBe('warn');
    expect(personal.unmeasured.join(' ')).toContain('captions unmeasured');
    // Rapid-list burns the spoken subtitle: voiceover text is the cue.
    const rapid = preRenderGateForRun({ scenes: blank, rapidList: true, mode: 'agency' });
    expect(rapid.blocks.join(' ')).not.toContain('Caption QC');
  });
});
