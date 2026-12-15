// Batch 124 hunt (part 3) — defect evidence + strict guards
// fail-closed. In-memory only, fake numbers/phones; no
// network, provider, real store/ledger/media. FLIP (batch125
// owner fixes): defect pins now assert the fixed behaviour —
// screened text withheld generic, getters fail closed, bounds
// enforced — with the strict guards unchanged.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH124_HUNT_QUALITY_SPECS, BATCH124_OWNER_FIXES,
  strictCaptionLintPlan, strictColourCastPlan,
  strictCompositionScorePlan, strictUiV2Plan,
} from './batch124HuntOptions';
import {
  castConsistencyAudit, complementaryCorrection, estimateCast,
} from './colourCast';
import {
  approvalEffectText, checkBeforeGenerate, draftCardAction,
  isTypingTarget, shortcutAction, stateCopy,
} from './uiV2';
import { lintAndRepairCaptions, lintCaption } from './captionLint';
import {
  cropWindowForFocalPoint, frameInFrameLayout,
  isValidFocalPoint, scoreComposition, verticalCropWindow,
} from './compositionScore';

const PHONE = '9876543210';
const DIGIT_PHONE = 'call ৯৮৭৬৫৪৩২১০ drains cash';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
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
  DIGIT_PHONE,
];
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
  'CC-BY 4.0',
];

test('batch124 hunt colourCast: screened threshold withheld 0/12, getters fail closed; guard blocks, benign passes', async () => {
  // FLIP (batch125 #1): raw threshold no longer interpolated —
  // screened threshold withheld generic, 0 of 12 echoed.
  let echoed = 0;
  for (const b of BAD) {
    const r = castConsistencyAudit(
      [{ r: 200, g: 100, b: 100 }, { r: 100, g: 100, b: 200 }],
      { divergenceThreshold: b as never });
    if (JSON.stringify(r).includes(b)) echoed++;
    assert.equal(r[0].severity, 'block', b);
  }
  assert.equal(echoed, 0);
  assert.doesNotMatch(castConsistencyAudit(
    [{ r: 200, g: 100, b: 100 }, { r: 100, g: 100, b: 200 }],
    { divergenceThreshold: 2999 })[0].message, /2999/);
  assert.doesNotMatch(castConsistencyAudit(
    [{ r: 200, g: 100, b: 100 }, { r: 100, g: 100, b: 200 }],
    { divergenceThreshold: { toString: () => BAD[0] } as never },
  )[0].message, /hunter2/);
  for (const fn of [
    () => castConsistencyAudit(
      [{ r: 200, g: 100, b: 100 }, { r: 100, g: 100, b: 200 }],
      { divergenceThreshold: {
        toString: () => { throw new Error(`boom ${PHONE}`); },
      } as never }),
    () => estimateCast(getter('r', { g: 100, b: 200 }) as never),
    () => estimateCast({ r: 100, g: 100, b: 200 }, getter('scale')),
    () => complementaryCorrection(
      getter('direction', { measured: true }) as never),
    () => complementaryCorrection(
      estimateCast({ r: 100, g: 100, b: 220 }), getter('inputLabel')),
    () => castConsistencyAudit(
      [getter('r', { g: 1, b: 2 }), { r: 100, g: 100, b: 200 }] as never),
    () => castConsistencyAudit(
      [{ r: 200, g: 100, b: 100 }, { r: 100, g: 100, b: 200 }],
      getter('divergenceThreshold')),
  ]) {
    // FLIP (batch125 #1): getters fail closed, never throw echoing.
    noEcho(fn());
  }
  // Honest notes: forged channel unmeasured, opposite
  // casts block, audit bounded, benign label verbatim-free
  // surfaces still work.
  assert.equal(estimateCast({ r: 2999, g: 0, b: 0 }).measured, false);
  assert.equal(castConsistencyAudit(
    [{ r: 220, g: 100, b: 100 }, { r: 100, g: 100, b: 220 }],
  )[0].severity, 'block');
  assert.equal(castConsistencyAudit(
    Array.from({ length: 100_000 }, () => ({ r: 100, g: 100, b: 200 })),
  ).length, 1);
  for (const b of BAD) {
    assert.ok(!JSON.stringify(complementaryCorrection(
      estimateCast({ r: 100, g: 100, b: 220 }),
      { inputLabel: b })).includes(b), b);
  }

  const good = {
    label: 'cast audit', licence: 'CC-BY 4.0', sceneCount: 8,
    divergenceThreshold: 0.22, scale: '0-255',
  };
  const ok = await strictColourCastPlan(good);
  assert.notEqual(ok.verdict, 'block');
  assert.equal((ok.value as { licence: string }).licence, 'licence unknown');
  for (const label of BENIGN) {
    assert.notEqual((await strictColourCastPlan(
      { ...good, label })).verdict, 'block', label);
  }
  for (const bad of [
    ...BAD.map((label) => ({ ...good, label })),
    ...BAD.map((licence) => ({ ...good, licence })),
    ...BAD.map((divergenceThreshold) => ({ ...good, divergenceThreshold })),
    { ...good, divergenceThreshold: 2999 },
    { ...good, sceneCount: 2999 },
    { ...good, scale: '2999' },
    getter('label', { ...good }),
  ]) {
    const r = await strictColourCastPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch124 hunt uiV2: negated approval needs approval, approved+blocked locked, getters fail closed; guard blocks, benign passes', async () => {
  // FLIP (batch125 #2): negation-aware approval match, blocked
  // overrides approved — negated labels need approval, export
  // stays locked when blocked.
  for (const statusLabel of ['not approved', 'unapproved', 'disapproved']) {
    assert.deepEqual(
      draftCardAction({ blocked: false, statusLabel }),
      { statusWord: 'Needs approval', primaryAction: 'Review' }, statusLabel);
  }
  assert.match(approvalEffectText({ approved: true, blocked: true }),
    /Blocked by checks/);
  assert.doesNotMatch(approvalEffectText({ approved: true, blocked: true }),
    /export is unlocked/);
  for (const fn of [
    () => checkBeforeGenerate(getter('topic', {
      themeConfirmed: true, systemPaused: false, generateHint: 'go',
    }) as never),
    () => checkBeforeGenerate(getter('generateHint', {
      topic: 'rent', themeConfirmed: true, systemPaused: false,
    }) as never),
    () => approvalEffectText(getter('approved')),
    () => isTypingTarget(getter('tagName')),
    () => shortcutAction(getter('key', { typing: false }) as never),
    () => draftCardAction(getter('statusLabel', { blocked: false }) as never),
  ]) {
    // FLIP (batch125 #2): getters fail closed, never throw echoing.
    noEcho(fn());
  }
  // Honest notes: screened text withheld (0 of 12),
  // benign topic ok, forged types fail closed.
  for (const b of BAD) {
    assert.ok(!JSON.stringify(checkBeforeGenerate({
      topic: b, themeConfirmed: true, systemPaused: false,
      generateHint: b,
    })).includes(b), b);
    assert.ok(!JSON.stringify(stateCopy('empty', b)).includes(b), b);
    assert.ok(!JSON.stringify(draftCardAction(
      { blocked: false, statusLabel: b })).includes(b), b);
  }
  for (const b of BENIGN) {
    assert.equal(checkBeforeGenerate({
      topic: b, themeConfirmed: true, systemPaused: false,
      generateHint: 'go',
    })[0].ok, true, b);
  }
  assert.equal(checkBeforeGenerate({
    topic: 'rent', themeConfirmed: 'yes', systemPaused: 'no',
    generateHint: 'go',
  } as never)[1].ok, false);

  const good = {
    topic: 'rent mistakes', licence: 'CC-BY 4.0',
    statusLabel: 'Needs approval', blocked: false, approved: false,
  };
  const ok = await strictUiV2Plan(good);
  assert.notEqual(ok.verdict, 'block');
  assert.equal((ok.value as { licence: string }).licence, 'licence unknown');
  for (const topic of BENIGN) {
    assert.notEqual((await strictUiV2Plan(
      { ...good, topic })).verdict, 'block', topic);
    assert.notEqual((await strictUiV2Plan(
      { ...good, statusLabel: topic })).verdict, 'block', topic);
  }
  for (const bad of [
    ...BAD.map((topic) => ({ ...good, topic })),
    ...BAD.map((licence) => ({ ...good, licence })),
    ...BAD.map((statusLabel) => ({ ...good, statusLabel })),
    { ...good, statusLabel: 'not approved' },
    { ...good, statusLabel: 'unapproved' },
    { ...good, statusLabel: 'disapproved' },
    { ...good, blocked: true, approved: true },
    getter('topic', { ...good }),
  ]) {
    const r = await strictUiV2Plan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch124 hunt captionLint: scenes bounded at 30, extra fields screened; guard blocks, benign passes', async () => {
  // FLIP (batch125 #3): >30 flagged and only the bounded
  // prefix returned; extra fields screened before hand-back.
  const many = lintAndRepairCaptions(Array.from(
    { length: 500 }, (_, i) => ({
      sceneNumber: i + 1, onScreenCaption: 'rent ate raise',
      voiceoverLine: 'rent ate the raise today',
    })));
  assert.equal(many.scenes.length, 30);
  assert.ok(many.flags.length >= 1);
  let echoed = 0;
  for (const b of BAD) {
    const r = lintAndRepairCaptions([{
      sceneNumber: 1, onScreenCaption: 'rent ate raise',
      voiceoverLine: 'rent ate the raise today', note: b,
    } as never]);
    if (JSON.stringify(r.scenes[0]).includes(b)) echoed++;
  }
  assert.equal(echoed, 0);
  const carried = lintAndRepairCaptions([getter('note', {
    sceneNumber: 1, onScreenCaption: 'rent ate raise',
    voiceoverLine: 'rent ate the raise today',
  }) as never]);
  // Throwing extra-field getter is dropped, not carried.
  noEcho(carried.scenes[0]);
  assert.equal((carried.scenes[0] as { onScreenCaption: string }).onScreenCaption, 'rent ate raise');
  const nouns = lintAndRepairCaptions([{
    sceneNumber: 1, onScreenCaption: 'rent ate raise',
    voiceoverLine: 'rent ate the raise today',
    concreteNouns: Array.from({ length: 5_000 }, () => 'rent'),
  }]);
  assert.ok((nouns.scenes[0].concreteNouns?.length ?? 0) <= 50);
  assert.ok(JSON.stringify(nouns).length < 20_000);
  // Honest notes: proper fields withhold (0 of 12),
  // benign/CC-BY verbatim, known-field getter withheld.
  for (const b of BAD) {
    const r = lintAndRepairCaptions([{
      sceneNumber: 1, onScreenCaption: b, voiceoverLine: b,
    }]);
    assert.ok(!JSON.stringify(r).includes(b), b);
  }
  for (const b of BENIGN) {
    assert.equal(lintAndRepairCaptions([{
      sceneNumber: 1, onScreenCaption: b,
      voiceoverLine: `${b} today now`,
    }]).scenes[0].onScreenCaption, b);
  }
  assert.equal(lintCaption({
    sceneNumber: 1, onScreenCaption: BENIGN[0],
    voiceoverLine: `${BENIGN[0]} today`,
  }), null);

  const good = {
    label: 'caption pass', licence: 'CC-BY 4.0',
    sceneCount: 8, concreteNounCount: 12,
  };
  const ok = await strictCaptionLintPlan(good);
  assert.notEqual(ok.verdict, 'block');
  assert.equal((ok.value as { licence: string }).licence, 'licence unknown');
  for (const label of BENIGN) {
    assert.notEqual((await strictCaptionLintPlan(
      { ...good, label })).verdict, 'block', label);
  }
  for (const bad of [
    ...BAD.map((label) => ({ ...good, label })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, sceneCount: 2000 },
    { ...good, sceneCount: 100_000 },
    { ...good, concreteNounCount: 20_000 },
    getter('label', { ...good }),
  ]) {
    const r = await strictCaptionLintPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch124 hunt compositionScore: getters fail closed unmeasured; guard blocks, benign passes', async () => {
  // FLIP (batch125 #4): throwing getters fail closed
  // unmeasured on every surface, never throw echoing.
  for (const fn of [
    () => scoreComposition(getter('subjectBox') as never),
    () => scoreComposition({
      subjectBox: getter('x', { y: 0.2, w: 0.3, h: 0.3 }),
      canvasAspect: 0.5625,
    } as never),
    () => verticalCropWindow(getter('sourceW', {
      sourceH: 1920, subjectBox: { x: 0.2, y: 0.2, w: 0.3, h: 0.3 },
    }) as never),
    () => verticalCropWindow({
      sourceW: 1080, sourceH: 1920,
      subjectBox: getter('x', { y: 0.2, w: 0.3, h: 0.3 }),
    } as never),
    () => frameInFrameLayout(getter('canvasAspect')),
    () => frameInFrameLayout(getter('position')),
    () => cropWindowForFocalPoint({
      sourceW: 1080, sourceH: 1920,
      focal: getter('x', { y: 0.5, kind: 'thirds' }),
    } as never),
    () => isValidFocalPoint(getter('x', { y: 0.5, kind: 'thirds' })),
  ]) {
    noEcho(fn());
  }
  assert.equal(scoreComposition(getter('subjectBox') as never).measured, false);
  assert.equal(isValidFocalPoint(getter('x', { y: 0.5, kind: 'thirds' })), false);
  // Honest notes: forged box/dims unmeasured, good box
  // scores measured, no screened text surface.
  assert.equal(scoreComposition({
    subjectBox: { x: 2999, y: 2999, w: 2999, h: 2999 },
    canvasAspect: 0.5625,
  }).measured, false);
  assert.equal(verticalCropWindow({
    sourceW: 29999, sourceH: 29999,
    subjectBox: { x: 0.2, y: 0.2, w: 0.3, h: 0.3 },
  }).measured, false);
  assert.equal(scoreComposition({
    subjectBox: { x: 0.2, y: 0.2, w: 0.3, h: 0.3 },
    canvasAspect: 9 / 16,
  }).measured, true);
  assert.equal(isValidFocalPoint(
    { kind: 'thirds', x: 2999, y: 0.5 }), false);

  const good = {
    label: 'framing check', licence: 'CC-BY 4.0',
    subjectX: 0.2, subjectY: 0.2, subjectW: 0.3, subjectH: 0.3,
    canvasAspect: 0.5625,
  };
  const ok = await strictCompositionScorePlan(good);
  assert.notEqual(ok.verdict, 'block');
  assert.equal((ok.value as { licence: string }).licence, 'licence unknown');
  for (const label of BENIGN) {
    assert.notEqual((await strictCompositionScorePlan(
      { ...good, label })).verdict, 'block', label);
  }
  for (const bad of [
    ...BAD.map((label) => ({ ...good, label })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, subjectX: 2999 },
    { ...good, subjectW: 2999 },
    { ...good, subjectX: 0.9, subjectW: 0.3 },
    { ...good, canvasAspect: 2999 },
    getter('label', { ...good }),
  ]) {
    const r = await strictCompositionScorePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch124 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH124_OWNER_FIXES.length, 4);
  assert.match(BATCH124_OWNER_FIXES[0], /^1\. src\/lib\/colourCast/);
  assert.match(BATCH124_OWNER_FIXES[1], /^2\. src\/lib\/uiV2/);
  assert.match(BATCH124_OWNER_FIXES[2], /^3\. src\/lib\/captionLint/);
  assert.match(BATCH124_OWNER_FIXES[3], /^4\. src\/lib\/compositionScore/);
  assert.deepEqual(BATCH124_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'okapi-ear-turn-reveal',
    'fossa-tail-balance-reveal',
    'binturong-tail-sway-reveal',
    'galago-ear-swivel-reveal',
  ]);
  for (const s of BATCH124_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
