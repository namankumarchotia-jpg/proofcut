// Batch 121 hunt (part 3) — defect evidence + strict
// guards fail-closed. In-memory only, fake numbers/phones;
// no network, provider, real store/ledger/media.
// Batch 122 owner fixes flipped the defect pins below to
// the fixed behaviour (justification per test): the ranked
// BATCH121_OWNER_FIXES belts now withhold the screened
// secret/token label+code text, validate chosenAt as a
// real bounded ISO date, and snapshot getters safely.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH121_HUNT_QUALITY_SPECS, BATCH121_OWNER_FIXES,
  strictLayoutSafeZonesPlan, strictLlmResiliencePlan,
  strictPersonalModePlan, strictReelRecipePlan,
} from './batch121HuntOptions';
import {
  assetRightsGateForMode, licenceNoteEcho,
  qualityGateForMode,
} from './personalMode';
import {
  describeStageRecord, parseProviderError,
  summarizeAttempts,
} from './llmResilience';
import {
  auditLayoutOverlaps, coverSafeViolations,
  planCardSceneSequencing, requireLayoutBox, safeTextBox,
} from './layoutSafeZones';
import {
  createRecipe, suggestRecipePreset, validateRecipe,
} from './reelRecipe';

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
// Honest subsets (see batch121HuntOptions header):
// personalMode, llmResilience and layoutSafeZones echoed
// 4 (s3cret/tokenabc123/secret+token label+code;
// secret_hunter2 withheld) before batch 122; reelRecipe
// echoed 0 of 12 screened but read forged chosenAt
// valid:true and throwing getters threw echoing. All
// flipped to fixed behaviour in batch 122.
const FOUR_BAD = BAD.slice(1, 5);
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
  'CC-BY 4.0',
];

test('batch121 hunt personalMode: bad reason/title withheld 4/12 unmeasured (batch122 fix); guard blocks, benign passes', async () => {
  // Batch 122 flip: sensitiveEchoHit belted with
  // ownerClaimLabelUnsafe, so the 4 label+code forms now
  // withhold generic with unmeasured:true (never ok:true
  // unmeasured:false echo) and asset title/licence/credit
  // withhold instead of echoing verbatim.
  for (const b of FOUR_BAD) {
    const personal = qualityGateForMode('personal', [b]);
    assert.equal(personal.ok, true, b);
    assert.equal(personal.unmeasured, true, b);
    assert.ok(!JSON.stringify(personal).includes(b), b);
    const agency = qualityGateForMode('agency', [b]);
    assert.equal(agency.ok, false, b);
    assert.equal(agency.unmeasured, true, b);
    assert.ok(!JSON.stringify(agency).includes(b), b);
    const assets = assetRightsGateForMode('agency', [{
      id: 'a1', title: b, flags: [], licence: b,
      commercialAllowed: true, creditName: b,
    }] as never, true);
    assert.ok(!JSON.stringify(assets).includes(b), b);
  }
  // Honest notes: licenceNoteEcho withholds all 12,
  // secret_hunter2 and the rest withheld unmeasured,
  // unbounded reason withheld, benign/CC-BY verbatim.
  for (const b of BAD) {
    assert.ok(!licenceNoteEcho(b).includes(b), b);
  }
  for (const b of [BAD[0], ...BAD.slice(5)]) {
    const personal = qualityGateForMode('personal', [b]);
    assert.equal(personal.unmeasured, true, b);
    assert.ok(!JSON.stringify(personal).includes(b), b);
  }
  assert.equal(qualityGateForMode(
    'personal', ['x'.repeat(100_000)]).unmeasured, true);
  for (const b of BENIGN) {
    assert.deepEqual(
      qualityGateForMode('personal', [b]).warnings, [b], b);
  }

  const good = {
    reason: 'hook is weak', label: 'asset one',
    licence: 'CC-BY 4.0', reasonCount: 1,
  };
  assert.notEqual((await strictPersonalModePlan(good)).verdict, 'block');
  for (const reason of BENIGN) {
    assert.notEqual((await strictPersonalModePlan(
      { ...good, reason })).verdict, 'block', reason);
  }
  for (const bad of [
    ...BAD.map((reason) => ({ ...good, reason })),
    ...BAD.map((label) => ({ ...good, label })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, reasonCount: 2999 },
    getter('reason', { ...good }),
  ]) {
    const r = await strictPersonalModePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch121 hunt llmResilience: bad provider error withheld 4/12 message/detail/stage (batch122 fix); guard blocks, benign passes', async () => {
  // Batch 122 flip: cleanDetail/safeLabel belted with
  // ownerClaimLabelUnsafe, so the 4 label+code forms now
  // withhold whole generic (declared status preserved)
  // and stage labels withhold instead of echoing.
  for (const b of FOUR_BAD) {
    const info = parseProviderError(new Error(b));
    assert.ok(!JSON.stringify(info).includes(b), b);
    const declared = parseProviderError(
      Object.assign(new Error(b), { status: 503 }));
    assert.equal(declared.status, 503, b);
    assert.ok(!JSON.stringify(declared).includes(b), b);
    assert.ok(!describeStageRecord({
      stage: b, modelRequested: 'm', modelUsed: 'm',
      attempts: [], fallbackReason: '',
    } as never).includes(b), b);
  }
  // Honest notes: secret_hunter2 and the rest withheld
  // whole, summarizeAttempts echoes 0 of 12, getter and
  // unbounded message withheld, benign/CC-BY verbatim.
  for (const b of [BAD[0], ...BAD.slice(5)]) {
    const info = parseProviderError(new Error(b));
    assert.ok(!JSON.stringify(info).includes(b), b);
  }
  for (const b of BAD) {
    assert.ok(!JSON.stringify(summarizeAttempts({
      stage: b, modelRequested: b, modelUsed: b,
      attempts: [{ model: b, status: 503, ms: 1, message: b }],
      fallbackReason: b,
    } as never)).includes(b), b);
  }
  assert.ok(!JSON.stringify(
    parseProviderError(getter('message'))).includes(PHONE));
  assert.ok(parseProviderError(
    new Error('x'.repeat(100_000))).message.length <= 2000);
  for (const b of BENIGN) {
    assert.equal(parseProviderError(new Error(b)).message, b, b);
  }

  const good = {
    message: 'provider unavailable', stage: 'critique',
    licence: 'CC-BY 4.0', status: 503, attemptCount: 2,
  };
  assert.notEqual((await strictLlmResiliencePlan(good)).verdict, 'block');
  for (const message of BENIGN) {
    assert.notEqual((await strictLlmResiliencePlan(
      { ...good, message })).verdict, 'block', message);
  }
  for (const bad of [
    ...BAD.map((message) => ({ ...good, message })),
    ...BAD.map((stage) => ({ ...good, stage })),
    { ...good, status: 2999 },
    { ...good, attemptCount: 2999 },
    getter('message', { ...good }),
  ]) {
    const r = await strictLlmResiliencePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch121 hunt layoutSafeZones: bad context/label/id withheld 4/12 (batch122 fix); guard blocks, benign passes', async () => {
  // Batch 122 flip: cleanLabel belted with
  // ownerClaimLabelUnsafe, so the 4 label+code forms now
  // read generic layout in requireLayoutBox throws and
  // withhold as "(withheld label)"/corrupt in audit/cover/
  // sequencing, never in disclosures or suppressedIds.
  for (const b of FOUR_BAD) {
    assert.throws(
      () => requireLayoutBox(null, b),
      (e: unknown) => !String(e).includes(b)
        && String(e).includes('(layout)'), b);
    assert.ok(!JSON.stringify(auditLayoutOverlaps([
      { label: b, x: 0, y: 0, w: 100, h: 100 },
      { label: 'other', x: 50, y: 50, w: 100, h: 100 },
    ])).includes(b), b);
    assert.ok(!JSON.stringify(coverSafeViolations(
      { label: b, x: 0, y: 0, w: 100, h: 100 }, 1080, 1920,
    )).includes(b), b);
    const seq = planCardSceneSequencing({
      cardLabel: b,
      cardRect: { label: b, x: 120, y: 480, w: 200, h: 200 },
      elements: [{
        id: b, rect: { label: 'other', x: 150, y: 500, w: 100, h: 100 },
      }],
    });
    assert.ok(!seq.suppressedIds.includes(b), b);
    assert.ok(!JSON.stringify(seq).includes(b), b);
  }
  // Honest notes: secret_hunter2 and the rest withheld,
  // forged frame null, getter label corrupt withheld,
  // benign/CC-BY label verbatim in disclosures.
  for (const b of [BAD[0], ...BAD.slice(5)]) {
    assert.throws(
      () => requireLayoutBox(null, b),
      (e: unknown) => !String(e).includes(b), b);
    assert.ok(!JSON.stringify(coverSafeViolations(
      { label: b, x: 0, y: 0, w: 100, h: 100 }, 1080, 1920,
    )).includes(b), b);
  }
  assert.equal(safeTextBox(2999 * 10, 1920), null);
  assert.ok(!JSON.stringify(auditLayoutOverlaps([
    getter('label', { x: 0, y: 0, w: 10, h: 10 }),
  ] as never)).includes(PHONE));
  for (const b of BENIGN) {
    assert.ok(JSON.stringify(coverSafeViolations(
      { label: b, x: 0, y: 0, w: 100, h: 100 }, 1080, 1920,
    )).includes(b), b);
  }

  const good = {
    label: 'hook card', context: 'caption',
    licence: 'CC-BY 4.0', frameW: 1080, frameH: 1920,
    rectCount: 3,
  };
  assert.notEqual((await strictLayoutSafeZonesPlan(good)).verdict, 'block');
  for (const label of BENIGN) {
    assert.notEqual((await strictLayoutSafeZonesPlan(
      { ...good, label })).verdict, 'block', label);
  }
  for (const bad of [
    ...BAD.map((label) => ({ ...good, label })),
    ...BAD.map((context) => ({ ...good, context })),
    { ...good, frameW: 2999 * 10 },
    { ...good, rectCount: 2999 },
    getter('label', { ...good }),
  ]) {
    const r = await strictLayoutSafeZonesPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch121 hunt reelRecipe: screened 0/12, forged chosenAt invalid, getters degrade (batch122 fix); guard blocks, benign passes', async () => {
  const base = JSON.parse(JSON.stringify(
    createRecipe('calm_night', 'auto', 'clean reason')));
  assert.equal(validateRecipe(base).valid, true);
  // Screened honesty: bad reason/id/chosenAt text never
  // validates and is never echoed in issues.
  for (const b of BAD) {
    for (const r of [
      { ...base, reason: b }, { ...base, id: b },
      { ...base, chosenAt: b },
    ]) {
      const v = validateRecipe(r);
      assert.equal(v.valid, false, b);
      assert.ok(!JSON.stringify(v).includes(b), b);
    }
    assert.ok(!createRecipe('calm_night', 'auto', b)
      .reason.includes(b), b);
  }
  // Batch 122 flip: chosenAt is a real bounded ISO date
  // check, so forged dates read invalid; validateRecipe/
  // suggestRecipePreset snapshot getter-safely, so a
  // throwing getter reads invalid/no-signal, never throws
  // echoing.
  for (const chosenAt of [
    '2999-01-01T00:00:00.000Z', '2999-13-45',
    'not-a-date', '1999-01-01',
  ]) {
    const v = validateRecipe({ ...base, chosenAt });
    assert.equal(v.valid, false, chosenAt);
    assert.ok(!JSON.stringify(v).includes(chosenAt), chosenAt);
  }
  const getterVerdict = validateRecipe(
    getter('reason', { ...base }) as never);
  assert.equal(getterVerdict.valid, false);
  assert.ok(!JSON.stringify(getterVerdict).includes(PHONE));
  const suggestion = suggestRecipePreset(getter('themeId') as never);
  assert.equal(suggestion.presetId, 'calm_night');
  assert.ok(!JSON.stringify(suggestion).includes(PHONE));
  // Honest notes: unbounded reason withheld, benign
  // reason verbatim and valid, never cleared.
  assert.ok(!createRecipe('calm_night', 'auto', 'x'.repeat(100_000))
    .reason.includes('xxxx'));
  for (const b of BENIGN) {
    assert.equal(createRecipe('calm_night', 'auto', b).reason, b, b);
  }

  const good = {
    reason: 'calm night preset', licence: 'CC-BY 4.0',
    chosenAt: '2026-12-15T06:00:00.000Z', bpmMin: 60, bpmMax: 90,
  };
  assert.notEqual((await strictReelRecipePlan(good)).verdict, 'block');
  for (const reason of BENIGN) {
    assert.notEqual((await strictReelRecipePlan(
      { ...good, reason })).verdict, 'block', reason);
  }
  for (const bad of [
    ...BAD.map((reason) => ({ ...good, reason })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, chosenAt: '2999-01-01T00:00:00.000Z' },
    { ...good, chosenAt: '2999-13-45' },
    { ...good, chosenAt: 'not-a-date' },
    { ...good, bpmMax: 2999 },
    getter('reason', { ...good }),
  ]) {
    const r = await strictReelRecipePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch121 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH121_OWNER_FIXES.length, 4);
  assert.match(BATCH121_OWNER_FIXES[0], /^1\. src\/lib\/personalMode/);
  assert.match(BATCH121_OWNER_FIXES[1], /^2\. src\/lib\/llmResilience/);
  assert.match(BATCH121_OWNER_FIXES[2], /^3\. src\/lib\/layoutSafeZones/);
  assert.match(BATCH121_OWNER_FIXES[3], /^4\. src\/lib\/reelRecipe/);
  assert.deepEqual(BATCH121_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'pademelon-hop-turn-reveal',
    'cuscus-branch-grip-reveal',
    'antechinus-leaf-scurry-reveal',
    'planigale-sand-dart-reveal',
  ]);
  for (const s of BATCH121_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
