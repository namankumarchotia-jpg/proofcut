import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ReelScene } from '../types/studio';
import {
  applyTimelineOp, captionWindowSec, critiqueIssues, exportPreset, exportQa,
  hookVariants, recipeRail, sceneStartsSec, totalDurationSec,
} from './timelineEditor';

const scene = (n: number, durationSec: number, extra: Partial<ReelScene> = {}): ReelScene => ({
  sceneNumber: n, durationSec, visualSourceType: 'text_card',
  visualDescription: 'card', onScreenCaption: `caption ${n} words here`,
  voiceoverLine: `voice line ${n} spoken aloud`, soundCue: '', safeZoneNote: '', ...extra,
});
const base = () => [scene(1, 4), scene(2, 3), scene(3, 5)];

describe('timeline ops', () => {
  test('trim within bounds, renumbers, total updates', () => {
    const r = applyTimelineOp(base(), { type: 'trim', sceneIndex: 1, durationSec: 2.5 });
    assert.equal(r.ok, true);
    assert.equal(totalDurationSec(r.scenes), 11.5);
    assert.deepEqual(r.scenes.map((s) => s.sceneNumber), [1, 2, 3]);
  });
  test('trim rejects out-of-bounds durations', () => {
    assert.equal(applyTimelineOp(base(), { type: 'trim', sceneIndex: 0, durationSec: 0.2 }).ok, false);
    assert.equal(applyTimelineOp(base(), { type: 'trim', sceneIndex: 0, durationSec: 9999 }).ok, false);
    assert.equal(applyTimelineOp(base(), { type: 'trim', sceneIndex: 9, durationSec: 3 }).ok, false);
  });
  test('trim clamps caption timing into the shorter scene', () => {
    const scenes = [scene(1, 6, { captionOffsetSec: 4, captionDurationSec: 2 })];
    const r = applyTimelineOp(scenes, { type: 'trim', sceneIndex: 0, durationSec: 3 });
    assert.equal(r.ok, true);
    const w = captionWindowSec(r.scenes[0]);
    assert.ok(w.offsetSec + w.durationSec <= 3);
  });
  test('split divides duration and text, marks voice stale', () => {
    const r = applyTimelineOp(base(), { type: 'split', sceneIndex: 0, atSec: 1.6 });
    assert.equal(r.ok, true);
    assert.equal(r.scenes.length, 4);
    assert.equal(r.scenes[0].durationSec, 1.6);
    assert.equal(r.scenes[1].durationSec, 2.4);
    assert.equal(r.scenes[1].voiceStale, true);
    assert.ok(String(`${r.scenes[0].onScreenCaption} ${r.scenes[1].onScreenCaption}`).includes('caption 1'));
  });
  test('split rejects points leaving a sliver', () => {
    assert.equal(applyTimelineOp(base(), { type: 'split', sceneIndex: 0, atSec: 0.5 }).ok, false);
    assert.equal(applyTimelineOp(base(), { type: 'split', sceneIndex: 0, atSec: 3.9 }).ok, false);
  });
  test('move reorders and clears transition on new first scene', () => {
    const scenes = [scene(1, 3), scene(2, 3, { transitionIn: 'crossfade' }), scene(3, 3)];
    const r = applyTimelineOp(scenes, { type: 'move', sceneIndex: 1, toIndex: 0 });
    assert.equal(r.ok, true);
    assert.ok(String(r.scenes[0].onScreenCaption).includes('caption 2'));
    assert.equal(r.scenes[0].transitionIn, undefined);
    assert.equal(applyTimelineOp(scenes, { type: 'move', sceneIndex: 0, toIndex: 0 }).ok, false);
  });
  test('caption timing bounds enforced', () => {
    assert.equal(applyTimelineOp(base(), { type: 'caption_timing', sceneIndex: 0, offsetSec: 1, durationSec: 2 }).ok, true);
    assert.equal(applyTimelineOp(base(), { type: 'caption_timing', sceneIndex: 0, offsetSec: 3, durationSec: 2 }).ok, false);
    assert.equal(applyTimelineOp(base(), { type: 'caption_timing', sceneIndex: 0, offsetSec: -1, durationSec: 2 }).ok, false);
    assert.equal(applyTimelineOp(base(), { type: 'caption_timing', sceneIndex: 0, offsetSec: 0, durationSec: 0.1 }).ok, false);
  });
  test('scene starts are cumulative', () => {
    assert.deepEqual(sceneStartsSec(base()), [0, 4, 7]);
  });
  test('input scenes are not mutated', () => {
    const scenes = base();
    applyTimelineOp(scenes, { type: 'trim', sceneIndex: 0, durationSec: 2 });
    assert.equal(scenes[0].durationSec, 4);
  });
});

describe('hook variants', () => {
  test('templates only, deduped, exclude current hook', () => {
    const v = hookVariants({ hook: 'Your rent is eating your salary, quietly', topic: 'index funds' });
    assert.ok(v.length > 2);
    assert.equal(v.every((x) => x.source === 'template'), true);
    assert.equal(v.some((x) => x.text === 'Your rent is eating your salary, quietly'), false);
  });
  test('empty input yields none, not invented copy', () => {
    assert.deepEqual(hookVariants({ hook: '' }), []);
  });
});

describe('critique repair', () => {
  test('long scene and fast caption get mechanical fixes; lint failures listed without fake fix', () => {
    const issues = critiqueIssues({
      hook: 'short hook',
      scenes: [scene(1, 20), scene(2, 4, { onScreenCaption: 'one two three four five six seven eight nine ten', captionOffsetSec: 0, captionDurationSec: 1.5 })],
      coherenceLint: {
        scenes: [], allPassed: false, checkedAt: '',
        failedRules: [{ sceneNumber: 1, rule: 'L2', reason: 'visual does not show the noun' }],
      },
    });
    assert.equal(issues.some((i) => i.id.startsWith('lint-') && !i.fix), true);
    const long = issues.find((i) => i.id === 'long-scene-0');
    assert.equal(long?.fix?.op?.type, 'split');
    const fast = issues.find((i) => i.id === 'caption-fast-1');
    assert.equal(fast?.fix?.op?.type, 'caption_timing');
    // Applying the fix actually repairs the issue.
    const fixed = applyTimelineOp([scene(1, 20)], long!.fix!.op!);
    assert.equal(fixed.ok, true);
    assert.equal(fixed.scenes.every((s) => s.durationSec <= 15), true);
  });
  test('clean draft has no issues and no score is produced', () => {
    const issues = critiqueIssues({ hook: 'short hook', scenes: base() });
    assert.deepEqual(issues, []);
  });
});

describe('export presets + QA', () => {
  test('default preset is 1080x1920; unknown falls back to it', () => {
    assert.equal(exportPreset(undefined).width, 1080); assert.equal(exportPreset(undefined).height, 1920);
    assert.equal(exportPreset('nope').id, 'vertical_9_16');
    assert.equal(exportPreset('square_1_1').height, 1080);
    assert.equal(exportPreset('landscape_16_9').width, 1920);
  });
  test('unmeasured fields stay not_measured', () => {
    const qa = exportQa({ preset: exportPreset(undefined), sceneTotalSec: 12, sceneCount: 3 });
    assert.equal(qa.every((c) => c.status === 'not_measured'), true);
  });
  test('measured fields pass/fail on real values', () => {
    const qa = exportQa({
      preset: exportPreset('square_1_1'), measuredWidth: 1080, measuredHeight: 1920,
      measuredDurationSec: 12.1, sceneTotalSec: 12, sceneCount: 3,
      measuredLufs: -14.2, hasAudio: true, sizeBytes: 204800,
    });
    assert.equal(qa.find((c) => c.id === 'dimensions')?.status, 'fail');
    assert.equal(qa.find((c) => c.id === 'loudness')?.status, 'pass');
  });
});

describe('recipe rail', () => {
  test('unknowns are stated, not invented', () => {
    const rows = recipeRail({ themeConfirmed: false, systemPaused: false });
    assert.equal(rows.find((r) => r.label === 'Topic')?.ok, false);
    assert.ok(String(rows.find((r) => r.label === 'Cost')?.value).includes('after the run'));
    assert.ok(String(rows.find((r) => r.label === 'Approval')?.value).includes('auto-publish is off'));
  });
});
