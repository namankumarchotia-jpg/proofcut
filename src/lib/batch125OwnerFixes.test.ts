// Batch 125 owner fixes (batch124 hunt #1-#4): colourCast
// screened-threshold withholding + getter-safe casts, uiV2
// negation-aware approval + blocked-overrides-approved +
// getter-safe inputs, captionLint enforced 30-scene bound +
// capped nouns/text + screened extra fields, compositionScore
// getter-safe unmeasured reads. In-memory only, fake numbers/
// phones; no network/provider/store/media, nothing published,
// approval gate untouched, licence verbatim never cleared.
// Benign bare secret/token noun prose passes verbatim.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  castConsistencyAudit, complementaryCorrection, estimateCast,
} from './colourCast';
import {
  approvalEffectText, checkBeforeGenerate, draftCardAction,
  isTypingTarget, shortcutAction,
} from './uiV2';
import {
  CAPTION_MAX_CONCRETE_NOUNS, CAPTION_MAX_SCENES,
  lintAndRepairCaptions, lintCaption,
} from './captionLint';
import {
  cropWindowForFocalPoint, focalTargetFrac, frameInFrameLayout,
  isValidFocalPoint, scoreComposition, verticalCropWindow,
} from './compositionScore';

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
const cleanScene = {
  sceneNumber: 1, onScreenCaption: 'rent ate raise',
  voiceoverLine: 'rent ate the raise today',
};

test('batch125 colourCast: screened threshold withheld 0/12, edges honest, getters unmeasured', () => {
  const pair = [{ r: 200, g: 100, b: 100 }, { r: 100, g: 100, b: 200 }];
  for (const b of BAD) {
    const r = castConsistencyAudit(pair, { divergenceThreshold: b as never });
    assert.equal(r[0].severity, 'block', b);
    assert.match(r[0].message, /value withheld/, b);
    assert.ok(!JSON.stringify(r).includes(b), b);
  }
  for (const bad of [2999, -0.1, 0.51, NaN, Infinity, '0.22', null]) {
    const r = castConsistencyAudit(pair,
      { divergenceThreshold: bad as never });
    assert.equal(r[0].severity, 'block', String(bad));
    assert.doesNotMatch(r[0].message, /2999/);
  }
  // Threshold edges 0 and 0.5 are judged, similar casts pass.
  const calm = [{ r: 120, g: 125, b: 140 }, { r: 118, g: 124, b: 142 }];
  assert.equal(castConsistencyAudit(calm,
    { divergenceThreshold: 0.5 }).length, 0);
  assert.ok(castConsistencyAudit(pair,
    { divergenceThreshold: 0 }).length >= 1);
  // Screened/throwing toString threshold never echoes or throws.
  noEcho(castConsistencyAudit(pair, {
    divergenceThreshold: { toString: () => BAD[0] } as never,
  }));
  noEcho(castConsistencyAudit(pair, {
    divergenceThreshold: {
      toString: () => { throw new Error(`boom ${PHONE}`); },
    } as never,
  }));
  // Getters fail closed on every surface.
  assert.equal(estimateCast(getter('r', { g: 100, b: 200 }) as never).measured, false);
  assert.equal(estimateCast({ r: 100, g: 100, b: 200 },
    getter('scale')).measured, false);
  assert.equal(complementaryCorrection(
    getter('direction', { measured: true }) as never).overlayColour, null);
  assert.equal(complementaryCorrection(
    estimateCast({ r: 100, g: 100, b: 220 }),
    getter('inputLabel')).overlayColour, null);
  assert.equal(complementaryCorrection(
    estimateCast({ r: 100, g: 100, b: 220 }),
    { maxOpacity: null as never }).overlayColour, null);
  const auditGetter = castConsistencyAudit(
    [getter('r', { g: 1, b: 2 }), { r: 100, g: 100, b: 200 }] as never);
  assert.equal(auditGetter[0].severity, 'block'); noEcho(auditGetter);
  noEcho(castConsistencyAudit(pair, getter('divergenceThreshold')));
  // Stateful direction getter cannot swap screened text in later.
  const cast = estimateCast({ r: 100, g: 100, b: 220 });
  let reads = 0;
  Object.defineProperty(cast, 'direction', {
    enumerable: true,
    get() { reads++; return reads === 1 ? 'too_blue' : BAD[0]; },
  });
  noEcho(complementaryCorrection(cast));
  // Honest paths unchanged: forged channel unmeasured, opposite
  // casts block, audit bounded, clean correction prescribed.
  assert.equal(estimateCast({ r: 2999, g: 0, b: 0 }).measured, false);
  assert.equal(castConsistencyAudit(
    [{ r: 220, g: 100, b: 100 }, { r: 100, g: 100, b: 220 }],
  )[0].severity, 'block');
  assert.equal(castConsistencyAudit(
    Array.from({ length: 100_000 }, () => ({ r: 100, g: 100, b: 200 })),
  ).length, 1);
  assert.ok(complementaryCorrection(
    estimateCast({ r: 100, g: 100, b: 220 })).ffmpegFilter.length > 0);
});

test('batch125 uiV2: negated approval needs review, blocked locks export, getters fail closed', () => {
  for (const statusLabel of [
    'not approved', 'unapproved', 'disapproved', 'un-approved',
    'not yet approved', 'never approved', 'no longer approved',
    'pending creator approval', 'approval pending', 'approved: no',
    'needs approval', 'waiting for approval',
  ]) {
    assert.deepEqual(draftCardAction({ blocked: false, statusLabel }),
      { statusWord: 'Needs approval', primaryAction: 'Review' }, statusLabel);
  }
  for (const statusLabel of ['Approved', 'approved ready to post', 'client approved']) {
    assert.deepEqual(draftCardAction({ blocked: false, statusLabel }),
      { statusWord: 'Approved', primaryAction: 'Open' }, statusLabel);
  }
  assert.deepEqual(
    draftCardAction({ blocked: false, statusLabel: 'needs client approval' }),
    { statusWord: 'Needs client approval', primaryAction: 'Review' });
  assert.deepEqual(
    draftCardAction({ blocked: true, statusLabel: 'Approved' }),
    { statusWord: 'Blocked', primaryAction: 'Fix blocker' });
  // Blocked overrides approved; neither state publishes.
  assert.match(approvalEffectText({ approved: true, blocked: true }),
    /Blocked by checks.*Export stays locked/);
  assert.doesNotMatch(approvalEffectText({ approved: true, blocked: true }),
    /export is unlocked/);
  assert.match(approvalEffectText({ approved: true }), /export is unlocked/);
  assert.match(approvalEffectText({ blocked: true }), /Blocked by checks/);
  assert.match(approvalEffectText({}), /Approving unlocks export/);
  // Getters fail closed, readable fields still judged.
  assert.equal(isTypingTarget(getter('tagName')), true);
  assert.equal(shortcutAction(getter('key', { typing: false }) as never), null);
  assert.match(approvalEffectText(getter('approved')), /Blocked by checks/);
  noEcho(approvalEffectText(getter('approved')));
  assert.deepEqual(
    draftCardAction(getter('statusLabel', { blocked: false }) as never),
    { statusWord: 'Needs approval', primaryAction: 'Review' });
  assert.deepEqual(
    draftCardAction(getter('blocked', { statusLabel: 'Approved' }) as never),
    { statusWord: 'Blocked', primaryAction: 'Fix blocker' });
  const topicGetter = checkBeforeGenerate(getter('topic', {
    themeConfirmed: true, systemPaused: false, generateHint: 'go',
  }) as never);
  assert.deepEqual(topicGetter.map((r) => r.ok), [false, true, true, true]);
  noEcho(topicGetter);
  const themeGetter = checkBeforeGenerate(getter('themeConfirmed', {
    topic: 'rent', systemPaused: false, generateHint: 'go',
  }) as never);
  assert.equal(themeGetter[1].ok, false); noEcho(themeGetter);
  const hintGetter = checkBeforeGenerate(getter('generateHint', {
    topic: 'rent', themeConfirmed: true, systemPaused: false,
  }) as never);
  assert.equal(hintGetter[3].ok, false); noEcho(hintGetter);
  // Benign/CC-BY topics pass verbatim, never cleared; screened
  // topics withheld 0 of 12.
  for (const b of BENIGN) {
    const rows = checkBeforeGenerate({
      topic: b, themeConfirmed: true, systemPaused: false,
      generateHint: 'go',
    });
    assert.equal(rows[0].ok, true, b);
    assert.equal(rows[0].value, b);
  }
  for (const b of BAD) {
    const rows = checkBeforeGenerate({
      topic: b, themeConfirmed: true, systemPaused: false, generateHint: b,
    });
    assert.equal(rows[0].ok, false, b);
    assert.ok(!JSON.stringify(rows).includes(b), b);
  }
});

test('batch125 captionLint: 30-scene bound enforced, nouns/text capped, extra fields screened', () => {
  assert.equal(CAPTION_MAX_SCENES, 30);
  assert.equal(CAPTION_MAX_CONCRETE_NOUNS, 50);
  const scenes = (n: number) => Array.from({ length: n }, (_, i) => ({
    sceneNumber: i + 1, onScreenCaption: 'rent ate raise',
    voiceoverLine: 'rent ate the raise today',
  }));
  assert.equal(lintAndRepairCaptions(scenes(30)).scenes.length, 30);
  const over = lintAndRepairCaptions(scenes(31));
  assert.equal(over.scenes.length, 30);
  assert.ok(over.flags.some((f) => /30-scene bound/.test(f.message)));
  assert.equal(lintAndRepairCaptions(scenes(5000)).scenes.length, 30);
  // Extra fields: screened withheld 0 of 12, benign preserved.
  for (const b of BAD) {
    const r = lintAndRepairCaptions([{ ...cleanScene, note: b } as never]);
    assert.ok(!JSON.stringify(r.scenes[0]).includes(b), b);
    assert.equal((r.scenes[0] as { note?: string }).note, '', b);
    assert.equal((r.scenes[0] as { onScreenCaption: string }).onScreenCaption, 'rent ate raise', b);
    assert.ok(r.flags.some((f) => /extra\/meta/.test(f.message)), b);
  }
  const benignExtra = lintAndRepairCaptions([{
    ...cleanScene, durationSec: 3, note: BENIGN[0],
    licence: 'CC-BY 4.0', meta: { licence: 'CC-BY 4.0', tags: ['rent'] },
  } as never]);
  const kept = benignExtra.scenes[0] as unknown as Record<string, unknown>;
  assert.equal(kept.durationSec, 3);
  assert.equal(kept.note, BENIGN[0]);
  assert.equal(kept.licence, 'CC-BY 4.0');
  assert.deepEqual(kept.meta, { licence: 'CC-BY 4.0', tags: ['rent'] });
  assert.ok(!/cleared/i.test(JSON.stringify(kept.licence)));
  // Nested/array/key screened content withheld, benign kept.
  const nested = lintAndRepairCaptions([{
    ...cleanScene,
    meta: { note: BAD[0], licence: 'CC-BY 4.0' },
    tags: ['rent', BAD[1]],
    [BAD[2]]: 'x',
  } as never]);
  assert.ok(!JSON.stringify(nested.scenes[0]).includes(BAD[0]));
  assert.ok(!JSON.stringify(nested.scenes[0]).includes(BAD[2]));
  noEcho(nested.scenes[0]);
  // Throwing extra getter dropped, clean caption retained.
  const carried = lintAndRepairCaptions(
    [getter('note', { ...cleanScene }) as never]);
  noEcho(carried.scenes[0]);
  assert.equal((carried.scenes[0] as { onScreenCaption: string }).onScreenCaption, 'rent ate raise');
  assert.ok(!('note' in carried.scenes[0]));
  // Concrete nouns capped at 50, over-cap flagged invalid.
  const nouns50 = lintAndRepairCaptions([{
    ...cleanScene,
    concreteNouns: Array.from({ length: 50 }, () => 'rent'),
  }]);
  assert.equal(nouns50.scenes[0].concreteNouns?.length, 50);
  const nouns51 = lintAndRepairCaptions([{
    ...cleanScene,
    concreteNouns: Array.from({ length: 5000 }, () => 'rent'),
  }]);
  assert.ok((nouns51.scenes[0].concreteNouns?.length ?? 0) <= 50);
  assert.ok(nouns51.flags.some((f) => f.code === 'invalid_caption_input'));
  assert.equal(lintCaption({
    ...cleanScene,
    concreteNouns: Array.from({ length: 51 }, () => 'rent'),
  })?.code, 'invalid_caption_input');
  // Per-scene text capped: overlong voice/extra withheld bounded.
  const longVoice = lintAndRepairCaptions([{
    ...cleanScene, voiceoverLine: 'rent ate the raise '.repeat(400),
  }]);
  assert.ok(longVoice.scenes[0].voiceoverLine.length <= 4000);
  assert.ok(longVoice.flags.some((f) => f.code === 'invalid_caption_input'));
  const longExtra = lintAndRepairCaptions([{
    ...cleanScene, note: 'rent '.repeat(1000),
  } as never]);
  assert.ok(((longExtra.scenes[0] as { note?: string }).note?.length ?? 0) <= 1000);
  // Benign/CC-BY captions verbatim, proper fields withheld 0/12.
  for (const b of BENIGN) {
    assert.equal(lintAndRepairCaptions([{
      sceneNumber: 1, onScreenCaption: b, voiceoverLine: `${b} today now`,
    }]).scenes[0].onScreenCaption, b);
  }
  for (const b of BAD) {
    const r = lintAndRepairCaptions([{
      sceneNumber: 1, onScreenCaption: b, voiceoverLine: b,
    }]);
    assert.ok(!JSON.stringify(r).includes(b), b);
  }
});

test('batch125 compositionScore: getters unmeasured everywhere, honest geometry unchanged', () => {
  const goodBox = { x: 0.2, y: 0.2, w: 0.3, h: 0.3 };
  assert.equal(scoreComposition(getter('subjectBox') as never).measured, false);
  assert.equal(scoreComposition({
    subjectBox: getter('x', { y: 0.2, w: 0.3, h: 0.3 }),
    canvasAspect: 0.5625,
  } as never).measured, false);
  assert.equal(scoreComposition(getter('canvasAspect',
    { subjectBox: goodBox }) as never).measured, false);
  const cropGetter = verticalCropWindow(getter('sourceW', {
    sourceH: 1920, subjectBox: goodBox,
  }) as never);
  assert.equal(cropGetter.measured, false);
  assert.equal(cropGetter.fits, false); noEcho(cropGetter);
  assert.equal(verticalCropWindow({
    sourceW: 1080, sourceH: 1920,
    subjectBox: getter('x', { y: 0.2, w: 0.3, h: 0.3 }),
  } as never).measured, false);
  assert.equal(frameInFrameLayout(getter('canvasAspect')).measured, false);
  assert.equal(frameInFrameLayout(getter('position')).measured, false);
  assert.equal(frameInFrameLayout(getter('innerWidthFrac')).measured, false);
  noEcho(frameInFrameLayout(getter('canvasAspect')));
  const focalCrop = cropWindowForFocalPoint({
    sourceW: 1080, sourceH: 1920,
    focal: getter('x', { y: 0.5, kind: 'thirds' }),
  } as never);
  assert.equal(focalCrop.measured, false);
  assert.equal(focalCrop.fits, false); noEcho(focalCrop);
  assert.equal(isValidFocalPoint(getter('x', { y: 0.5 })), false);
  assert.ok(Number.isNaN(focalTargetFrac(
    getter('x', { y: 0.5 }) as never).x));
  // Forged 2999 unmeasured, good geometry measured/fits.
  assert.equal(scoreComposition({
    subjectBox: { x: 2999, y: 2999, w: 2999, h: 2999 },
    canvasAspect: 0.5625,
  }).measured, false);
  assert.equal(verticalCropWindow({
    sourceW: 29999, sourceH: 29999, subjectBox: goodBox,
  }).measured, false);
  assert.equal(scoreComposition({
    subjectBox: goodBox, canvasAspect: 9 / 16,
  }).measured, true);
  assert.equal(verticalCropWindow({
    sourceW: 1080, sourceH: 1920, subjectBox: goodBox,
  }).measured, true);
  assert.equal(frameInFrameLayout({ position: 'upper' }).measured, true);
  assert.equal(cropWindowForFocalPoint({
    sourceW: 1080, sourceH: 1920, focal: { x: 0.4, y: 0.5 },
  }).measured, true);
  assert.equal(isValidFocalPoint({ x: 0.4, y: 0.5 }), true);
  assert.equal(isValidFocalPoint({ x: 2999, y: 0.5 }), false);
});
