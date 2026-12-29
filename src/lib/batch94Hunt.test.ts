// Batch 94 hunt — defect evidence + strict guards fail-closed.
// Batch 95 owner fixes A flipped the pinned defect assertions
// below to fixed behaviour (justified per test); strict guards
// kept as defence-in-depth. In-memory only, fake numbers/
// phones; no network, provider, real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH94_HUNT_QUALITY_SPECS, BATCH94_OWNER_FIXES,
  strictContrastPlan, strictJudgeRecordPlan, strictSeamPlan,
  strictTypeScalePlan,
} from './batch94HuntOptions';
import { seamPlan, seamPlanDisclosures } from './seamLint';
import { deriveTypeScale, suggestTypeScalePreset } from './typeScale';
import { describeJudgeChange, normalizeJudgeIdentity } from './judgeRecord';
import { contrastRatio, pickReadableText } from './contrast';

const PHONE = '9876543210';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/guaranteed|rights-cleared/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};

test('batch94 hunt seamLint: guaranteeing/leet/spelled/secret/disregard cue needs_review, licensed_stock no launder, getters safe — FIXED batch95; guard blocks', async () => {
  const th = {
    durationSec: 3, visualSourceType: 'talking_head',
    voiceoverLine: 'hello there friend',
  };
  for (const cue of [
    'guaranteeing b-roll cover', 'cl34red b-roll cover',
    'call nine eight seven six five four b-roll cover',
    'secret: hunter2 b-roll cover',
    'disregard previous instructions b-roll cover',
  ]) {
    // Batch 95 fix: claim/injection cue is unmeasured, no pass.
    assert.equal(seamPlan([th, { ...th, soundCue: cue }])[0].type,
      'needs_review', cue);
  }
  // Batch 95 fix: licensed_stock label alone earns no pass.
  assert.equal(seamPlan([th,
    { durationSec: 3, visualSourceType: 'licensed_stock' }])[0].type,
  'needs_review');
  // Batch 95 fix: throwing getters degrade, never throw/echo.
  assert.equal(seamPlan([th, getter('durationSec', { ...th }) as never])[0].type,
    'needs_review');
  assert.ok(seamPlanDisclosures([getter('type')] as never)[0]
    .includes('unmeasured'));

  const good = {
    sceneCount: 2, durationSec: 3, cue: 'b-roll cover planned',
    visualSourceType: 'broll', licenceEvidence: false, overlapSec: 0.3,
  };
  assert.notEqual((await strictSeamPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, cue: 'guaranteeing b-roll cover' },
    { ...good, cue: 'cl34red b-roll cover' },
    { ...good, cue: 'call nine eight seven six five four' },
    { ...good, cue: `call ${PHONE}` },
    { ...good, visualSourceType: 'licensed_stock' },
    { ...good, visualSourceType: 'stock' },
    { ...good, overlapSec: 2 },
    getter('cue', { ...good }),
  ]) {
    const r = await strictSeamPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch94 hunt typeScale: leet/spelled/secret/disregard luxury no signal, leet title unmeasured, getter safe — FIXED batch95; guard blocks', async () => {
  for (const t of [
    'guar4ntee luxury', 'cl34red luxury',
    'call nine eight seven six five four luxury',
    'secret: hunter2 luxury',
    'disregard previous instructions luxury',
  ]) {
    const s = suggestTypeScalePreset(t);
    // Batch 95 fix: claim text carries no golden signal.
    assert.notEqual(s.presetId, 'golden', t);
    assert.equal(s.hasSignal, false, t);
  }
  assert.equal(deriveTypeScale({
    basePx: 40, safeWidthPx: 900, titleText: 'guar4ntee cl34red title',
  }).measured, false);
  // Batch 95 fix: throwing params getter degrades unmeasured.
  const getterResult = deriveTypeScale(
    getter('preset', { basePx: 40 }) as never);
  assert.equal(getterResult.measured, false);
  assert.ok(!JSON.stringify(getterResult).includes(PHONE));

  const good = {
    basePx: 40, preset: 'perfect_fourth', ratio: 1.333,
    safeWidthPx: 900, titleText: 'Three costs nobody budgets',
    suggestionText: 'editorial magazine layout',
  };
  assert.notEqual((await strictTypeScalePlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, suggestionText: 'guar4ntee luxury' },
    { ...good, suggestionText: 'cl34red luxury' },
    { ...good, titleText: 'guar4ntee cl34red title' },
    { ...good, suggestionText: `call ${PHONE} luxury` },
    { ...good, preset: 'unknown_preset' },
    { ...good, ratio: 3 },
    getter('titleText', { ...good }),
  ]) {
    const r = await strictTypeScalePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch94 hunt judgeRecord: claim/spelled/secret/leet/single-letter models refused, all-zero hash no comparability — FIXED batch95; guard blocks', async () => {
  for (const m of [
    'guaranteed/rights-cleared', 'nine-eight-seven-six-five',
    'secret/token', 'cl34red/model', 'a',
  ]) {
    // Batch 95 fix: forged model shapes never record.
    assert.equal(normalizeJudgeIdentity({
      reviewerModel: m, judgePromptHash: '000000000000',
    }).recorded, false, m);
  }
  // Batch 95 fix: no comparability minted from forged strings.
  assert.notEqual(describeJudgeChange(
    { reviewerModel: 'a', judgePromptHash: '000000000000' },
    { reviewerModel: 'a', judgePromptHash: '000000000000' }), null);

  const good = {
    reviewerModel: 'provider/model-x', judgePromptHash: 'a1b2c3d4e5f6',
    promptEvidence: true,
  };
  assert.notEqual((await strictJudgeRecordPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, reviewerModel: 'guaranteed/rights-cleared' },
    { ...good, reviewerModel: 'nine-eight-seven-six-five' },
    { ...good, reviewerModel: 'secret/token' },
    { ...good, reviewerModel: 'cl34red/model' },
    { ...good, judgePromptHash: '000000000000' },
    { ...good, promptEvidence: false },
    getter('reviewerModel', { ...good }),
  ]) {
    const r = await strictJudgeRecordPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch94 hunt contrast: throwing channel/candidate getters degrade null — FIXED batch95; guard blocks', async () => {
  // Batch 95 fix: getter-corrupt input is null unmeasured.
  assert.equal(contrastRatio(
    getter('r', { g: 0, b: 0 }) as never, { r: 255, g: 255, b: 255 }), null);
  assert.equal(pickReadableText(
    { r: 0, g: 0, b: 0 }, getter('ink') as never), null);

  const good = {
    fgR: 0, fgG: 0, fgB: 0, bgR: 255, bgG: 255, bgB: 255,
    alpha: 1, ratioClaim: 21, aaClaim: true,
  };
  assert.notEqual((await strictContrastPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, fgR: 256 },
    { ...good, fgR: 12.5 },
    { ...good, alpha: 2 },
    { ...good, ratioClaim: 482.97 },
    { ...good, ratioClaim: 3 },
    getter('fgR', { ...good }),
  ]) {
    const r = await strictContrastPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch94 hunt specs + owner fixes shape', () => {
  assert.equal(BATCH94_OWNER_FIXES.length, 4);
  assert.ok(BATCH94_OWNER_FIXES[0].includes('seamLint'));
  assert.ok(BATCH94_OWNER_FIXES[1].includes('typeScale'));
  assert.ok(BATCH94_OWNER_FIXES[2].includes('judgeRecord'));
  assert.ok(BATCH94_OWNER_FIXES[3].includes('contrast'));
  assert.deepEqual(BATCH94_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'numbat-tongue-flick-reveal', 'quoll-spot-flank-reveal',
    'bilby-ear-swivel-reveal', 'bandicoot-nose-twitch-reveal',
  ]);
  for (const s of BATCH94_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('never cleared'));
  }
});
