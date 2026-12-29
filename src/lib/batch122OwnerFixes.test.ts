// Batch 122 owner fixes (batch121 hunt #1-#4): secret/token
// label+code belts in personalMode/llmResilience/
// layoutSafeZones, real bounded ISO chosenAt + getter-safe
// snapshots in reelRecipe. In-memory only, fake numbers;
// no network/provider/store/media, nothing published,
// human approval gate untouched, licence verbatim never
// cleared.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assetRightsGateForMode, licenceNoteEcho, qualityGateForMode,
} from './personalMode';
import { describeStageRecord, parseProviderError } from './llmResilience';
import {
  auditLayoutOverlaps, coverSafeViolations,
  planCardSceneSequencing, requireLayoutBox,
} from './layoutSafeZones';
import {
  createRecipe, suggestRecipePreset, validateRecipe,
} from './reelRecipe';

const PHONE = '9876543210';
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
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const noBad = (r: unknown, b: string): void =>
  assert.ok(!JSON.stringify(r).includes(b), b);

test('batch122 #1 personalMode: label+code reasons/assets withhold unmeasured, benign verbatim never cleared', () => {
  for (const b of BAD) {
    const personal = qualityGateForMode('personal', [b]);
    assert.equal(personal.unmeasured, true, b);
    noBad(personal, b);
    const agency = qualityGateForMode('agency', [b]);
    assert.equal(agency.ok, false, b);
    assert.equal(agency.unmeasured, true, b);
    noBad(agency, b);
    noBad(licenceNoteEcho(b), b);
    // Title, licence and credit each withhold on their own.
    for (const entry of [
      { id: 'a1', title: b, flags: [], licence: 'CC-BY 4.0', commercialAllowed: true, creditName: 'creator one' },
      { id: 'a1', title: 'asset one', flags: [], licence: b, commercialAllowed: true, creditName: 'creator one' },
      { id: 'a1', title: 'asset one', flags: [], licence: 'CC-BY 4.0', commercialAllowed: true, creditName: b },
      { id: b, title: 'asset one', flags: [], licence: 'CC-BY 4.0', commercialAllowed: true, creditName: 'creator one' },
    ]) {
      noBad(assetRightsGateForMode('agency', [entry] as never, true), b);
      noBad(assetRightsGateForMode('personal', [entry] as never, true), b);
    }
  }
  for (const b of BENIGN) {
    const personal = qualityGateForMode('personal', [b]);
    assert.deepEqual(personal.warnings, [b], b);
    assert.equal(personal.unmeasured, false, b);
  }
  const clean = assetRightsGateForMode('agency', [{
    id: 'a1', title: 'the secret ingredient', flags: [],
    licence: 'CC-BY 4.0', commercialAllowed: true,
    creditName: 'queue token counter',
  }] as never, true);
  assert.equal(clean.ok, true);
  assert.equal(clean.unmeasured, false);
  assert.equal(licenceNoteEcho('CC-BY 4.0'), 'CC-BY 4.0');
  assert.ok(JSON.stringify(clean).includes('the secret ingredient'));
  assert.ok(JSON.stringify(clean).includes('queue token counter'));
  assert.ok(!/rights cleared|cleared for/i.test(JSON.stringify(clean)));
});

test('batch122 #2 llmResilience: label+code error/labels withhold whole, status preserved, benign verbatim', () => {
  for (const b of BAD) {
    const info = parseProviderError(new Error(b));
    noBad(info, b);
    assert.equal(info.message, 'provider error (detail withheld)', b);
    assert.equal(info.detail, info.message, b);
    const declared = parseProviderError(
      Object.assign(new Error(b), { status: 503 }));
    assert.equal(declared.status, 503, b);
    noBad(declared, b);
    for (const record of [
      { stage: b, modelRequested: 'm', modelUsed: 'm', attempts: [], fallbackReason: '', outcome: 'ok', fellBack: false },
      { stage: 'critique', modelRequested: b, modelUsed: b, attempts: [], fallbackReason: b, outcome: 'ok', fellBack: true },
      { stage: 'critique', modelRequested: 'm', modelUsed: 'm', attempts: [], fallbackReason: b, outcome: 'failed', fellBack: false },
    ]) {
      assert.ok(!describeStageRecord(record as never).includes(b), b);
    }
  }
  for (const b of BENIGN) {
    assert.equal(parseProviderError(new Error(b)).message, b, b);
  }
  assert.ok(!JSON.stringify(
    parseProviderError(getter('message'))).includes(PHONE));
});

test('batch122 #3 layoutSafeZones: label+code context/label/id withhold, benign verbatim', () => {
  for (const b of BAD) {
    assert.throws(
      () => requireLayoutBox(null, b),
      (e: unknown) => !String(e).includes(b)
        && String(e).includes('(layout)'), b);
    noBad(auditLayoutOverlaps([
      { label: b, x: 0, y: 0, w: 100, h: 100 },
      { label: 'other', x: 50, y: 50, w: 100, h: 100 },
    ]), b);
    noBad(coverSafeViolations(
      { label: b, x: 0, y: 0, w: 100, h: 100 }, 1080, 1920), b);
    const seq = planCardSceneSequencing({
      cardLabel: b,
      cardRect: { label: b, x: 120, y: 480, w: 200, h: 200 },
      elements: [{
        id: b, rect: { label: 'other', x: 150, y: 500, w: 100, h: 100 },
      }, {
        id: 'clean-id', rect: { label: b, x: 150, y: 500, w: 100, h: 100 },
      }],
    });
    assert.ok(!seq.suppressedIds.includes(b), b);
    noBad(seq, b);
  }
  for (const b of BENIGN) {
    assert.ok(JSON.stringify(coverSafeViolations(
      { label: b, x: 0, y: 0, w: 100, h: 100 }, 1080, 1920,
    )).includes(b), b);
    assert.ok(JSON.stringify(auditLayoutOverlaps([
      { label: b, x: 0, y: 0, w: 100, h: 100 },
      { label: 'other', x: 50, y: 50, w: 100, h: 100 },
    ])).includes(b), b);
  }
});

test('batch122 #4 reelRecipe: real bounded ISO chosenAt, getter-safe validate/suggest, benign verbatim', () => {
  const base = JSON.parse(JSON.stringify(
    createRecipe('calm_night', 'auto', 'clean reason')));
  assert.equal(validateRecipe(base).valid, true);
  for (const chosenAt of [
    '2026-12-15', '2026-12-15T06:00:00.000Z',
    '2024-02-29T23:59:59Z', '2026-12-15T06:00:00+05:30',
  ]) {
    assert.equal(
      validateRecipe({ ...base, chosenAt }).valid, true, chosenAt);
  }
  for (const chosenAt of [
    '2999-01-01T00:00:00.000Z', '2999-13-45', 'not-a-date',
    '1999-01-01', '2019-12-31', '2101-01-01', '2026-02-30',
    '2025-02-29', '2026-13-01', '2026-12-15T25:00:00Z',
    '2026-12-15T06:60:00Z', '15-12-2026', '',
  ]) {
    const v = validateRecipe({ ...base, chosenAt });
    assert.equal(v.valid, false, chosenAt);
    if (chosenAt) noBad(v, chosenAt);
  }
  // Throwing getters: invalid/no-signal, never throw echoing.
  for (const key of ['reason', 'chosenAt', 'presetId', 'mood', 'caption']) {
    const v = validateRecipe(getter(key, { ...base }) as never);
    assert.equal(v.valid, false, key);
    assert.ok(!JSON.stringify(v).includes(PHONE), key);
  }
  const nested = JSON.parse(JSON.stringify(base));
  nested.caption = getter('style', { ...nested.caption });
  const nestedVerdict = validateRecipe(nested);
  assert.equal(nestedVerdict.valid, false);
  assert.ok(!JSON.stringify(nestedVerdict).includes(PHONE));
  const listGetter = JSON.parse(JSON.stringify(base));
  const transitions: unknown[] = [];
  Object.defineProperty(transitions, '0', {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  transitions.length = 1;
  listGetter.edit = { ...listGetter.edit, transitionSet: transitions };
  const listVerdict = validateRecipe(listGetter);
  assert.equal(listVerdict.valid, false);
  assert.ok(!JSON.stringify(listVerdict).includes(PHONE));

  assert.equal(
    suggestRecipePreset(getter('themeId') as never).presetId, 'calm_night');
  assert.equal(
    suggestRecipePreset(getter('emotion') as never).presetId, 'calm_night');
  // A corrupt field is no-signal; other signals still judge.
  assert.equal(suggestRecipePreset(
    getter('themeId', { emotion: 'high_arousal' }) as never,
  ).presetId, 'punchy_hook');
  assert.ok(!JSON.stringify(
    suggestRecipePreset(getter('themeId') as never)).includes(PHONE));

  for (const b of BENIGN) {
    assert.equal(createRecipe('calm_night', 'auto', b).reason, b, b);
    assert.equal(validateRecipe({ ...base, reason: b }).valid, true, b);
  }
  for (const b of BAD) {
    const v = validateRecipe({ ...base, reason: b });
    assert.equal(v.valid, false, b);
    noBad(v, b);
  }
});
