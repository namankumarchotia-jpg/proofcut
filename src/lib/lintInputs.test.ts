import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deriveVoiceLineDurations, lintSceneCoherence, matchNouns, retimeScenesToVoice } from './coherenceLint';
import { buildLintInputs } from './lintInputs';
import { createRecipe } from './reelRecipe';
import type { ReelScene } from '../types/studio';

const recipe = createRecipe('serious_explainer', 'auto', 'test');
const scene = (n: number, extra: Partial<ReelScene> = {}): ReelScene => ({
  sceneNumber: n, durationSec: 3, visualSourceType: 'text_card', visualDescription: '', onScreenCaption: 'x',
  voiceoverLine: 'x', soundCue: '', safeZoneNote: '', captionAnimation: recipe.caption.style, ...extra,
});
const build = (scenes: ReelScene[], hasVoiceTrack: boolean) =>
  buildLintInputs({ scenes, materials: [], recipe, voiceTimingSource: 'none', hasVoiceTrack, isAssetVerified: () => true });
const rule = (input: ReturnType<typeof build>[number], id: string) =>
  lintSceneCoherence(input).results.find((r) => r.rule === id);

describe('Retime keeps every second (Round 13)', () => {
  const lines = ['a b c d', 'e f g h', 'i j k l', 'm n o p'];
  const timings = deriveVoiceLineDurations(lines.map((text) => ({ text })), 16)!.timings;
  const scenes = lines.map((voiceoverLine) => ({ durationSec: 3, voiceoverLine }));
  const total = (t: typeof timings, beats: number[]) =>
    retimeScenesToVoice(scenes, t, beats).scenes.reduce((a, s) => a + s.durationSec, 0);

  it('does not drop time when cuts snap to a beat', () => {
    const beats = timings.slice(1).map((t) => t.startSec - 0.12);
    assert.equal(retimeScenesToVoice(scenes, timings, beats).cutsSnapped, 3);
    assert.ok(Math.abs(total(timings, beats) - timings[3].endSec) < 0.02);
  });

  it('does not drop a speech lead-in', () => {
    const late = timings.map((t) => ({ ...t, startSec: t.startSec + 0.6, endSec: t.endSec + 0.6 }));
    assert.ok(Math.abs(total(late, []) - late[3].endSec) < 0.02);
  });
});

describe('Whole-word noun matcher', () => {
  it('rejects substrings and accepts plurals and phrases', () => {
    assert.deepEqual(matchNouns(['fund'], ['refund policy']), []);
    assert.deepEqual(matchNouns(['fund', 'index fund'], ['index funds']), ['fund', 'index fund']);
    assert.deepEqual(matchNouns(['index fund'], ['index', 'fund']), []);
  });
});

describe('Shared lint inputs', () => {
  it('L1 does not fail a text-led reel, but does fail missing timing on a voiced one', () => {
    const footage = scene(1, { visualSourceType: 'licensed_stock' });
    assert.equal(rule(build([footage], false)[0], 'L1')?.passed, true);
    assert.equal(rule(build([footage], true)[0], 'L1')?.passed, false);
  });

  it('L1 fails a line edited after the audio was made', () => {
    const edited = scene(1, { visualSourceType: 'licensed_stock', voiceStale: true, voiceLineStartSec: 0, voiceLineEndSec: 2 });
    assert.equal(rule(build([edited], true)[0], 'L1')?.passed, false);
  });

  it('T1 fails only when transitions do not fit inside the scene', () => {
    const ok = build([scene(1), scene(2, { transitionIn: 'crossfade' })], false);
    assert.equal(rule(ok[1], 'T1')?.passed, true);
    const bad = build([scene(1), scene(2, { transitionIn: 'crossfade', durationSec: 0.2 })], false);
    assert.equal(rule(bad[1], 'T1')?.passed, false);
  });
});
