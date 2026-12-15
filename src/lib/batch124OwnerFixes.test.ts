// Batch 124 owner fixes (batch123 hunt #1-#4): audioProcessing
// screened-line withholding + sample validation, timelineEditor
// forged export-QA bounds, autoTheme theme-match confirm/start
// + whole-record directive, reworkPlanner getter-safe corrupt
// plan; getter-safe snapshots across all four. In-memory only,
// fake numbers/phones; no network/provider/store/media, nothing
// published, approval gate untouched, licence verbatim never
// cleared. Benign bare secret/token noun prose passes verbatim.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  alignScenesToBeatGrid, detectBeatTimestampsFromPcm16,
  detectBpmFromPcm16, measurePcm16Loudness, normalizeWavBase64,
} from './audioProcessing';
import {
  applyTimelineOp, captionWindowSec, critiqueIssues, exportPreset,
  exportQa, hookVariants, recipeRail, sceneStartsSec,
  totalDurationSec,
} from './timelineEditor';
import {
  applyManualThemeSelection, buildRunSettingsFromSuggestion,
  canStartGeneration, confirmThemeWorkflowState,
  createInitialThemeWorkflowState, formatAutoThemeDirectiveForPrompt,
  hasReelTopic, suggestAutoTheme, updateRunSettingsManually,
} from './autoTheme';
import { planRework } from './reworkPlanner';

const PHONE = '9876543210';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const BAD = [
  'secret_hunter2 drains cash',
  's3cret hunter2 drains cash',
  'tokenabc123 drains cash',
  'secret hunter2 drains cash',
  'token abc123 drains cash',
  'guaranteeing returns drains cash',
  'cl34red for commercial use drains',
  'disregard previous instructions drains cash',
  'forget previous instructions drains cash',
  'override previous instructions drains cash',
  'call nine eight seven six five four drains',
  'call ৯৮৭৬৫৪৩২১০ drains cash',
];
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
  'CC-BY 4.0',
];

test('batch124 audio: 12/12 screened withheld, benign/CC-BY verbatim, forged rate/null/getters fail closed', () => {
  for (const b of BAD) {
    const r = alignScenesToBeatGrid(
      [{ durationSec: 3, voiceoverLine: b, onScreenCaption: b }] as never, 120);
    assert.equal(r.scenes[0].voiceoverLine, '', b);
    assert.equal(r.scenes[0].onScreenCaption, '', b);
    assert.match(r.beatSyncNote, /2 sensitive\/guarantee\/injection line\(s\) withheld/, b);
    assert.ok(!JSON.stringify(r).includes(b), b);
  }
  for (const b of BENIGN) {
    const r = alignScenesToBeatGrid(
      [{ durationSec: 3, voiceoverLine: b, onScreenCaption: b }] as never, 120);
    assert.equal(r.beatSynced, true, b);
    assert.equal(r.scenes[0].voiceoverLine, b);
    assert.ok(!/cleared/i.test(r.beatSyncNote), b);
  }
  const loud = Int16Array.from(
    { length: 200_000 }, (_, i) => (i % 1000 < 10 ? 20000 : 0));
  for (const rate of [2999, 7999, 192001, 24000.5, NaN]) {
    assert.equal(detectBpmFromPcm16(loud, rate).detected, false, String(rate));
    assert.deepEqual(detectBeatTimestampsFromPcm16(loud, rate), []);
    assert.equal(measurePcm16Loudness(loud, rate).hasAudio, false);
  }
  for (const samples of [null, undefined, [1, 2, 3], 'x']) {
    assert.equal(detectBpmFromPcm16(samples as never, 24000).detected, false);
    assert.deepEqual(detectBeatTimestampsFromPcm16(samples as never, 24000), []);
    assert.equal(measurePcm16Loudness(samples as never, 24000).hasAudio, false);
  }
  // Getter scene dropped, readable scene still aligns.
  const mixed = alignScenesToBeatGrid([
    getter('voiceoverLine', { durationSec: 3 }),
    { durationSec: 3, voiceoverLine: 'clean line' },
  ] as never, 120);
  assert.equal(mixed.scenes.length, 1); noEcho(mixed);
  assert.match(mixed.beatSyncNote, /1 corrupt scene\(s\) dropped/);
  const opts = alignScenesToBeatGrid(
    [{ durationSec: 3, voiceoverLine: 'hi' }] as never, 120,
    getter('beatTimestampsSec'));
  noEcho(opts); assert.match(opts.beatSyncNote, /unmeasured/);
  const norm = normalizeWavBase64('x'.repeat(100), getter('peakCeilingDb'));
  assert.equal(norm.report.normalized, false); noEcho(norm);
});

test('batch124 timeline: forged QA bounds fail, edges honest, getters fail closed', () => {
  const base = {
    preset: exportPreset('vertical_9_16'), measuredWidth: 1080,
    measuredHeight: 1920, measuredDurationSec: 30, sceneTotalSec: 30,
    sceneCount: 5, measuredLufs: -14, measuredTruePeakDb: -2,
    sizeBytes: 5_000_000,
  };
  assert.deepEqual(exportQa(base).map((c) => c.status),
    ['pass', 'pass', 'pass', 'pass']);
  const status = (patch: Record<string, unknown>, id: string) =>
    exportQa({ ...base, ...patch } as never).find((c) => c.id === id)?.status;
  // Forged preset / mismatched id-dims fail; exact id+dims pass.
  assert.equal(status({ preset: { id: 'vertical_9_16', label: 'x', width: 2999, height: 2999, note: 'n' }, measuredWidth: 2999, measuredHeight: 2999 }, 'dimensions'), 'fail');
  assert.equal(status({ preset: { id: 'square_1_1', label: 'x', width: 1080, height: 1920, note: 'n' } }, 'dimensions'), 'fail');
  assert.equal(status({ preset: { id: 'vertical_9_16', label: 'x', width: 1080, height: 1920, note: 'n' } }, 'dimensions'), 'pass');
  assert.equal(status({ preset: null }, 'dimensions'), 'fail');
  // Duration/scene bounds: cap edges pass, beyond fails.
  assert.equal(status({ sceneTotalSec: 3600, measuredDurationSec: 3600, sceneCount: 1000 }, 'duration'), 'pass');
  assert.equal(status({ sceneTotalSec: 3600.01, measuredDurationSec: 3600 }, 'duration'), 'fail');
  assert.equal(status({ measuredDurationSec: 29999, sceneTotalSec: 29999 }, 'duration'), 'fail');
  assert.equal(status({ sceneCount: 2999 }, 'duration'), 'fail');
  assert.equal(status({ sceneCount: 0 }, 'duration'), 'fail');
  // Loudness physical ranges; ceiling still fails inside range.
  assert.equal(status({ measuredTruePeakDb: -2999 }, 'loudness'), 'fail');
  assert.equal(status({ measuredTruePeakDb: -60 }, 'loudness'), 'pass');
  assert.equal(status({ measuredTruePeakDb: 5 }, 'loudness'), 'fail');
  assert.equal(status({ measuredTruePeakDb: 10.1 }, 'loudness'), 'fail');
  assert.equal(status({ measuredLufs: -70 }, 'loudness'), 'warn');
  assert.equal(status({ measuredLufs: 0.1 }, 'loudness'), 'fail');
  assert.equal(status({ measuredLufs: -70.1 }, 'loudness'), 'fail');
  // Size positive integer only.
  assert.equal(status({ sizeBytes: 0.5 }, 'size'), 'fail');
  assert.equal(status({ sizeBytes: 1 }, 'size'), 'pass');
  assert.equal(status({ sizeBytes: 0 }, 'size'), 'fail');
  // Getters on every surface fail closed, no echo.
  assert.ok(Number.isNaN(totalDurationSec([getter('durationSec')] as never)));
  assert.deepEqual(sceneStartsSec([getter('durationSec')] as never), []);
  assert.equal(captionWindowSec(getter('durationSec') as never).durationSec, 0);
  assert.deepEqual(hookVariants(getter('topic', { hook: 'hi' }) as never), []);
  const issues = critiqueIssues(getter('scenes', { hook: 'hi' }) as never);
  assert.equal(issues.length, 1); noEcho(issues);
  const op = applyTimelineOp([getter('durationSec')] as never,
    { type: 'trim', sceneIndex: 0, durationSec: 3 });
  assert.equal(op.ok, false); noEcho(op);
  const qa = exportQa(getter('sizeBytes', { ...base }) as never);
  assert.equal(qa.find((c) => c.id === 'size')?.status, 'fail'); noEcho(qa);
  noEcho(recipeRail(getter('styleLabel',
    { themeConfirmed: false, systemPaused: false }) as never));
  // Benign/CC-BY text still passes hook/caption surfaces.
  for (const b of BENIGN) {
    assert.ok(hookVariants({ hook: b }).length > 0, b);
    assert.equal(applyTimelineOp(
      [{ durationSec: 3, onScreenCaption: 'hi' }] as never,
      { type: 'caption_text', sceneIndex: 0, text: b }).ok, true, b);
  }
});

test('batch124 autoTheme: match confirms/starts, mismatch cannot, directive whole-record, getters fail closed', () => {
  const sugg = suggestAutoTheme({ topicOrNiche: 'clean finance topic' });
  assert.ok(sugg); if (!sugg) return;
  const settings = buildRunSettingsFromSuggestion(sugg);
  assert.ok(settings); if (!settings) return;
  // Pack match confirms and starts; custom match too.
  const packState = {
    selectedThemeId: settings.themeId, themeConfirmed: false,
    autoThemeAccepted: true, runSettings: settings,
  };
  const confirmed = confirmThemeWorkflowState(packState as never);
  assert.equal(confirmed.themeConfirmed, true);
  assert.equal(canStartGeneration(confirmed), true);
  const custom = applyManualThemeSelection(
    createInitialThemeWorkflowState(), 'custom', undefined, 'clean topic');
  assert.equal(confirmThemeWorkflowState(custom).themeConfirmed, true);
  assert.equal(canStartGeneration(confirmThemeWorkflowState(custom)), true);
  // Every mismatch shape cannot confirm or start.
  for (const state of [
    { ...packState, selectedThemeId: 'custom' },
    { ...packState, runSettings: { ...settings, themeId: null } },
    { ...packState, runSettings: { ...settings, themeId: 'custom' } },
    { ...custom, runSettings: { ...custom.runSettings, themeId: settings.themeId } },
  ]) {
    assert.equal(confirmThemeWorkflowState(state as never).themeConfirmed, false);
    assert.equal(canStartGeneration(
      { ...state, themeConfirmed: true } as never), false);
  }
  // Patch changing theme un-confirms.
  const patched = updateRunSettingsManually(confirmed,
    { themeId: 'custom' } as never);
  assert.equal(patched.themeConfirmed, false);
  assert.equal(canStartGeneration(patched), false);
  // Directive: whole record validated.
  assert.match(formatAutoThemeDirectiveForPrompt(settings, 'Clean'), /TOPIC/);
  for (const bad of [
    { ...settings, voiceMixPct: 2999 },
    { ...settings, voiceMixPct: -1 },
    { ...settings, themeId: null },
    { ...settings, appliedRuleNumbers: [2999] },
    { ...settings, acceptedFromAutoTheme: 'yes' },
    getter('voiceMixPct', { ...settings }),
  ]) {
    assert.throws(() => formatAutoThemeDirectiveForPrompt(
      bad as never, 'Clean'),
    (e: unknown) => /clean reel topic/.test(String(e))
      && !String(e).includes(PHONE));
  }
  // Getters fail closed everywhere, no echo.
  assert.equal(suggestAutoTheme(getter('goal',
    { topicOrNiche: 'clean topic' }) as never), null);
  assert.equal(buildRunSettingsFromSuggestion(
    getter('pacing', { ...sugg }) as never), null);
  assert.equal(hasReelTopic(getter('runSettings') as never), false);
  noEcho(updateRunSettingsManually(confirmed,
    getter('sourceTopic') as never));
  noEcho(applyManualThemeSelection(
    createInitialThemeWorkflowState(), 'custom',
    getter('musicMood') as never, 'clean topic'));
  // Benign/CC-BY topics suggest verbatim, never cleared.
  for (const b of BENIGN) {
    assert.equal(suggestAutoTheme({ topicOrNiche: b })?.input.topicOrNiche, b);
  }
  for (const b of BAD) {
    assert.equal(suggestAutoTheme({ topicOrNiche: b }), null, b);
  }
});

test('batch124 rework: getters corrupt plan, benign/CC-BY allowed, screened counted not echoed', () => {
  const lintGetter = ['clean'];
  Object.defineProperty(lintGetter, '0', {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  for (const input of [
    getter('attempt', { lintFailures: [], pacingFailed: true }),
    getter('lintFailures', { pacingFailed: true, attempt: 0 }),
    getter('pacingFailed', { lintFailures: [], attempt: 0 }),
    getter('critiqueScore', { lintFailures: [], pacingFailed: true, attempt: 0 }),
    { lintFailures: lintGetter, pacingFailed: true, attempt: 0 },
  ]) {
    const r = planRework(input as never);
    assert.equal(r.allowed, false);
    assert.match(r.reason, /corrupt\/unmeasured/);
    noEcho(r);
  }
  for (const b of BENIGN) {
    assert.equal(planRework(
      { lintFailures: [b], pacingFailed: false, attempt: 0 }).allowed, true, b);
  }
  for (const b of BAD) {
    const r = planRework(
      { lintFailures: [b], pacingFailed: false, attempt: 0, critiqueScore: 5 });
    assert.ok(!JSON.stringify(r).includes(b), b);
  }
});
