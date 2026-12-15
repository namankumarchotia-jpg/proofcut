import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH67_HUNT_QUALITY_SPECS, BATCH67_OWNER_FIXES,
  strictAuthoredVsSampledReport, strictCaptionA11y,
  strictCheckBeforeGenerate, strictCompareVersions,
  strictEndingAudit, strictExportPreset, strictHookVariants,
  strictLearnedStyleBlock, strictNoveltyScore,
  strictParseInstructions, strictParseVideoAnalysis,
  strictPlatformExports, strictPowerhouseHistory, strictQueueIndex,
  strictRetentionCliffs, strictSampledPanel, strictSplitCaptionWindow,
  strictStateCopy, strictSuggestTypeScale, strictTimelineTotals,
  strictTypeScale, strictTypeScaleSize, strictVideoAnalysisPrompt,
} from './batch67HuntOptions';

const PHONE = '9876543210';
const GUARANTEE = 'guaranteed all rights cleared CC BY-NC';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/guaranteed all rights/i.test(text), text.slice(0, 300));
};

test('batch67 hunt timelineEditor: phone hook/NaN/unknown preset block, clean passes', () => {
  const bad = strictHookVariants({ hook: PHONE, title: GUARANTEE, topic: PHONE });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  const ok = strictHookVariants({ hook: 'Your ledger is lying to you' });
  assert.ok(ok.verdict !== 'block' && (ok.value?.variants.length ?? 0) >= 1);
  assert.equal(strictTimelineTotals({ scenes: [{ durationSec: NaN }] }).verdict, 'block');
  assert.equal(strictTimelineTotals({ scenes: [{ durationSec: Infinity }] }).verdict, 'block');
  const totals = strictTimelineTotals({ scenes: [{ durationSec: 3 }, { durationSec: 4 }] });
  assert.equal(totals.value?.totalSec, 7);
  assert.equal(strictSplitCaptionWindow({
    text: 'one two three four', fraction: NaN, scene: { durationSec: 4 },
  }).verdict, 'block');
  assert.equal(strictSplitCaptionWindow({
    text: PHONE, fraction: 0.5, scene: { durationSec: 4 },
  }).verdict, 'block');
  assert.ok(strictSplitCaptionWindow({
    text: 'one two three four five six', fraction: 0.5, scene: { durationSec: 4 },
  }).verdict !== 'block');
  assert.equal(strictExportPreset({ id: PHONE }).verdict, 'block');
  assert.equal(strictExportPreset({ id: 'vertical_9_16' }).value?.preset?.width, 1080);
});

const candidate = {
  niche: 'finance', topic: 'ledger basics', hook: 'Your ledger is lying',
  archetype: 'myth-bust', formatId: 'rapid-list', structure: 'hook then proof',
  pacingSecondsPerScene: 3, visualGrammar: 'desk close-ups',
  captionStyle: 'bold lower third', musicDirection: 'quiet pulse',
};

test('batch67 hunt powerhouse: phone instructions/history/forged novelty block, clean passes', () => {
  const bad = strictParseInstructions({ raw: `call ${PHONE} ${GUARANTEE}` });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.ok(strictParseInstructions({ raw: 'Use the myth-bust angle, calm pace' })
    .verdict !== 'block');
  const badHistory = strictPowerhouseHistory({ runs: [{ hook: PHONE }] });
  assert.equal(badHistory.verdict, 'block'); noEcho(badHistory);
  assert.ok(strictPowerhouseHistory({ runs: [{ hook: 'Your ledger is lying' }] })
    .verdict !== 'block');
  assert.equal(strictNoveltyScore({ candidate: { hook: PHONE }, history: [{}] }).verdict, 'block');
  const ok = strictNoveltyScore({ candidate, history: [] });
  assert.ok(ok.verdict !== 'block' && typeof ok.value?.score === 'number');
});

const patterns = {
  avgShotLengthSec: 2.5, cutsPerMinute: 18, pacing: 'fast',
  transitions: ['hard cut'], captionStyle: 'lower third',
  captionAnimation: 'word pop', effects: ['zoom'], musicSync: 'on-beat',
  colorLook: 'warm', hookStyle: 'question', structure: ['hook', 'proof'],
  strengths: ['clear'], replicate: ['pace'],
};
const style = {
  id: 'style-1', sourceLabel: 'Reference reel A',
  analyzedAt: '2026-12-14T00:00:00.000Z', model: 'vision-model', patterns,
};

test('batch67 hunt videoLearning: phone label/forged style/guarantee parse block, clean passes', () => {
  const bad = strictVideoAnalysisPrompt({ sourceLabel: PHONE });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.ok(strictVideoAnalysisPrompt({ sourceLabel: 'Reference reel A' })
    .verdict !== 'block');
  assert.equal(strictLearnedStyleBlock({ style: { patterns: {} } }).verdict, 'block');
  assert.equal(strictLearnedStyleBlock({
    style: { ...style, patterns: { ...patterns, hookStyle: GUARANTEE } },
  }).verdict, 'block');
  assert.ok(strictLearnedStyleBlock({ style }).verdict !== 'block');
  const badParse = strictParseVideoAnalysis({
    text: JSON.stringify({ ...patterns, hookStyle: `${PHONE} ${GUARANTEE}` }),
    meta: { sourceLabel: 'Reference reel A' },
  });
  assert.equal(badParse.verdict, 'block'); noEcho(badParse);
  assert.ok(strictParseVideoAnalysis({
    text: JSON.stringify(patterns), meta: { sourceLabel: 'Reference reel A' },
  }).verdict !== 'block');
});

test('batch67 hunt uiV2: phone topic/forged kind/NaN queue block, clean passes', () => {
  const bad = strictCheckBeforeGenerate({
    topic: PHONE, themeConfirmed: true, systemPaused: false,
    generateHint: 'Costs one run',
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictCheckBeforeGenerate({
    topic: 'Ledger basics', themeConfirmed: true, systemPaused: false,
  }).verdict, 'block', 'missing hint must not render undefined');
  assert.ok(strictCheckBeforeGenerate({
    topic: 'Ledger basics', themeConfirmed: true, systemPaused: false,
    generateHint: 'Costs one run',
  }).verdict !== 'block');
  assert.equal(strictStateCopy({ kind: 'bogus', subject: PHONE }).verdict, 'block');
  assert.equal(strictStateCopy({ kind: 'empty', subject: PHONE }).verdict, 'block');
  assert.ok(strictStateCopy({ kind: 'empty' }).verdict !== 'block');
  assert.equal(strictQueueIndex({ current: NaN, key: 'j', count: Infinity }).verdict, 'block');
  assert.equal(strictQueueIndex({ current: 0, key: 'j', count: 3 }).value?.index, 1);
});

test('batch67 hunt reelFinishOptions: forged diff/exports/Infinity cues block, clean passes', () => {
  const scene = { id: 's1', spokenLine: 'Check the ledger first' };
  assert.equal(strictCompareVersions({ before: [{}], after: [{}] }).verdict, 'block');
  assert.equal(strictCompareVersions({
    before: [scene, scene], after: [scene],
  }).verdict, 'block', 'duplicate scene ids');
  assert.ok(strictCompareVersions({ before: [scene], after: [scene] })
    .verdict !== 'block');
  assert.equal(strictRetentionCliffs({
    beats: [{ id: 'b1', startSec: NaN, endSec: Infinity }],
  }).verdict, 'block');
  assert.ok(strictRetentionCliffs({
    beats: [{ id: 'b1', startSec: 0, endSec: 3, hasRetentionDevice: true }],
  }).verdict !== 'block');
  assert.equal(strictCaptionA11y({
    cues: [{ id: 'c1', startSec: NaN, endSec: Infinity, text: 'Hello there' }],
  }).verdict, 'block');
  assert.ok(strictCaptionA11y({
    cues: [{ id: 'c1', startSec: 0, endSec: 2, text: 'Hello there' }],
  }).verdict !== 'block');
  const badExports = strictPlatformExports({
    slug: PHONE, platforms: ['instagram_reels'],
    licenceLedgerComplete: true, approved: true,
  });
  assert.equal(badExports.verdict, 'block'); noEcho(badExports);
  assert.equal(strictPlatformExports({ slug: 'reel-a' }).verdict, 'block');
  assert.ok(strictPlatformExports({
    slug: 'reel-a', platforms: ['instagram_reels'],
    licenceLedgerComplete: true, approved: true,
  }).verdict !== 'block');
  assert.equal(strictEndingAudit({ endingLine: `${PHONE} ${GUARANTEE}` }).verdict, 'block');
  assert.ok(strictEndingAudit({ endingLine: 'Which ledger line surprised you?' })
    .verdict !== 'block');
});

test('batch67 hunt sampledPanelScoring: forged report/run block, empty sampled passes unblended', () => {
  assert.equal(strictAuthoredVsSampledReport({ report: null }).verdict, 'block');
  assert.equal(strictAuthoredVsSampledReport({
    report: { disclosure: GUARANTEE, authored: {}, sampled: {} },
  }).verdict, 'block');
  assert.equal(strictSampledPanel({
    runs: [{ id: PHONE }], specs: [{ cellId: 'finance-rapid-list' }],
  }).verdict, 'block');
  const ok = strictSampledPanel({
    runs: [], specs: [{ cellId: 'finance-rapid-list', niche: 'finance', format: 'rapid-list' }],
  });
  assert.ok(ok.verdict !== 'block' && ok.value?.report.isLive === false);
});

test('batch67 hunt typeScale: NaN/garbage suggestion block, measured scale passes', () => {
  assert.equal(strictTypeScale({ basePx: NaN, ratio: Infinity }).verdict, 'block');
  assert.ok(strictTypeScale({ basePx: 64, preset: 'perfect_fourth' })
    .verdict !== 'block');
  const bad = strictSuggestTypeScale({ text: `${PHONE} ${GUARANTEE}` });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictSuggestTypeScale({ text: 'something random' }).verdict, 'block');
  assert.ok(strictSuggestTypeScale({ text: 'luxury brand film hero title' })
    .verdict !== 'block');
  assert.equal(strictTypeScaleSize({ basePx: NaN, ratio: Infinity, level: 99 }).verdict, 'block');
  assert.ok((strictTypeScaleSize({ basePx: 64, ratio: 1.25, level: 2 })
    .value?.sizePx ?? 0) > 64);
});

test('batch67 hunt: ranked owner fixes + advisory quality specs', () => {
  assert.equal(BATCH67_OWNER_FIXES.length, 7);
  assert.ok(BATCH67_OWNER_FIXES[0].startsWith('1. timelineEditor'));
  assert.ok(BATCH67_OWNER_FIXES[6].startsWith('7. typeScale'));
  assert.deepEqual(BATCH67_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'carousel-horse-pole-rise-reveal', 'clock-pendulum-swing-reveal',
    'loom-shuttle-pass-reveal', 'pottery-wheel-centre-reveal',
  ]);
  for (const s of BATCH67_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
