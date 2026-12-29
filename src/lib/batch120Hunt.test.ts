// Batch 120 hunt (part 3) — strict guards fail-closed.
// In-memory only, fake numbers/phones; no network,
// provider, real store/ledger/media. Batch 121 flipped
// the hunt defect pins to fixed behaviour at the owners
// (judgeRecord/allSpheres/stanceDetector/fullAuto belt
// ownerClaimLabelUnsafe) — assertions below now pin the
// withholding, guards stay defence-in-depth.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH120_HUNT_QUALITY_SPECS, BATCH120_OWNER_FIXES,
  strictAllSpheresPlan, strictFullAutoPlan,
  strictJudgeRecordPlan, strictStancePlan,
} from './batch120HuntOptions';
import {
  describeJudgeChange, normalizeJudgeIdentity,
} from './judgeRecord';
import {
  generationPreflight, readinessScorecard,
} from './allSpheres';
import {
  detectStanceVerdict, detectVerdictLine,
} from './stanceDetector';
import { chooseFullAutoConcept } from './fullAuto';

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
// Former defect subsets (see batch120HuntOptions header),
// now fixed in batch 121: judgeRecord recorded 5 id-shaped
// (s3cret/tokenabc123/disregard/forget/override);
// allSpheres, stanceDetector and fullAuto passed/echoed 4
// (s3cret/tokenabc123/secret+token label+code) — all now
// withhold generic at the owner.
const JUDGE_BAD = [BAD[1], BAD[2], BAD[7], BAD[8], BAD[9]];
const FOUR_BAD = BAD.slice(1, 5);
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
  'CC-BY 4.0',
];
const HASH = 'a1b2c3d4e5f6';

test('batch120 hunt judgeRecord: bad id-shaped model unrecorded 5/12, not comparable (batch121 fixed); guard blocks, benign passes', async () => {
  for (const b of JUDGE_BAD) {
    const model = b.replace(/ /g, '-');
    const r = normalizeJudgeIdentity({
      reviewerModel: model, judgePromptHash: HASH,
    });
    assert.equal(r.reviewerModel, '', b);
    assert.equal(r.recorded, false, b);
    assert.notEqual(describeJudgeChange(
      { reviewerModel: model, judgePromptHash: HASH },
      { reviewerModel: model, judgePromptHash: HASH },
    ), null, b);
  }
  // Honest notes: secret/token segments, guaranteeing,
  // cl34red and phones refused; getter/unbounded closed;
  // a clean model id records.
  for (const b of [BAD[0], BAD[3], BAD[4], BAD[5], BAD[6],
    BAD[10], DIGIT_PHONE]) {
    const r = normalizeJudgeIdentity({
      reviewerModel: b.replace(/ /g, '-'), judgePromptHash: HASH,
    });
    assert.equal(r.recorded, false, b);
    assert.equal(r.reviewerModel, '', b);
  }
  assert.equal(normalizeJudgeIdentity(
    getter('reviewerModel', { judgePromptHash: HASH }) as never,
  ).recorded, false);
  assert.equal(normalizeJudgeIdentity({
    reviewerModel: 'x'.repeat(100_000), judgePromptHash: HASH,
  }).recorded, false);
  assert.equal(normalizeJudgeIdentity({
    reviewerModel: 'gemini-2.5-flash', judgePromptHash: HASH,
  }).recorded, true);

  const good = {
    reviewerModel: 'gemini-2.5-flash', judgePromptHash: HASH,
    licence: 'CC-BY 4.0',
  };
  assert.notEqual((await strictJudgeRecordPlan(good)).verdict, 'block');
  for (const licence of BENIGN) {
    assert.notEqual((await strictJudgeRecordPlan(
      { ...good, licence })).verdict, 'block', licence);
  }
  for (const bad of [
    ...BAD.map((reviewerModel) => ({ ...good, reviewerModel })),
    ...JUDGE_BAD.map((b) => ({
      ...good, reviewerModel: b.replace(/ /g, '-'),
    })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, judgePromptHash: '2999' },
    getter('reviewerModel', { ...good }),
  ]) {
    const r = await strictJudgeRecordPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch120 hunt allSpheres: bad hook withheld, label corrupt 0% 4/12 (batch121 fixed); guard blocks, benign passes', async () => {
  const scenes = [{
    durationSec: 3, caption: 'idle cash',
    voiceover: 'idle cash loses value',
  }];
  for (const b of FOUR_BAD) {
    assert.equal(generationPreflight({ hook: b, scenes }).ok, false, b);
    const ready = readinessScorecard([{
      id: 'x', label: b, ready: true, detail: 'ok',
    }]);
    assert.equal(ready.percent, 0, b);
    assert.ok(!JSON.stringify(ready).includes(b), b);
  }
  // Honest notes: secret_hunter2 and the rest withheld,
  // forged duration/unbounded scenes refused, getter
  // degrades corrupt, benign/CC-BY label verbatim.
  for (const b of [BAD[0], ...BAD.slice(5)]) {
    assert.equal(generationPreflight({ hook: b, scenes }).ok, false, b);
    const ready = readinessScorecard([{
      id: 'x', label: b, ready: true, detail: 'ok',
    }]);
    assert.equal(ready.percent, 0, b);
    assert.ok(!JSON.stringify(ready).includes(b), b);
  }
  assert.equal(generationPreflight({
    hook: 'idle cash drains value',
    scenes: [{ durationSec: 2999 }],
  }).ok, false);
  assert.equal(generationPreflight({
    hook: 'idle cash drains value',
    scenes: Array(10_000).fill(scenes[0]),
  }).ok, false);
  const g = generationPreflight(
    getter('hook', { scenes }) as never);
  assert.equal(g.ok, false);
  assert.ok(!JSON.stringify(g).includes(PHONE));
  for (const b of BENIGN) {
    assert.equal(readinessScorecard([{
      id: 'x', label: b, ready: true, detail: 'ok',
    }]).signals[0].label, b, b);
  }

  const good = {
    hook: 'idle cash drains value', label: 'hook ready',
    licence: 'CC-BY 4.0', sceneCount: 7, durationSec: 3,
    sampleSize: 30,
  };
  assert.notEqual((await strictAllSpheresPlan(good)).verdict, 'block');
  for (const label of BENIGN) {
    assert.notEqual((await strictAllSpheresPlan(
      { ...good, label })).verdict, 'block', label);
  }
  for (const bad of [
    ...BAD.map((hook) => ({ ...good, hook })),
    ...BAD.map((label) => ({ ...good, label })),
    { ...good, sceneCount: 2999 },
    { ...good, durationSec: 2999 },
    { ...good, sampleSize: 2999 * 100 },
    getter('hook', { ...good }),
  ]) {
    const r = await strictAllSpheresPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch120 hunt stanceDetector: bad line earns no verdict 4/12 (batch121 fixed); guard blocks, benign passes', async () => {
  for (const b of FOUR_BAD) {
    assert.equal(detectVerdictLine(b).verdict, false, b);
    assert.equal(detectStanceVerdict(b).verdict, false, b);
    assert.equal(detectStanceVerdict(b).unmeasured, true, b);
  }
  assert.equal(detectVerdictLine(FOUR_BAD[0]).completePhrase, false);
  // Honest notes: secret_hunter2 and the rest refused,
  // unbounded line refused, benign noun prose earns its
  // verdict, CC-BY line earns none and is not echoed.
  for (const b of [BAD[0], ...BAD.slice(5)]) {
    assert.equal(detectVerdictLine(b).verdict, false, b);
    assert.equal(detectStanceVerdict(b).verdict, false, b);
  }
  assert.equal(
    detectVerdictLine('drains '.repeat(20_000)).verdict, false);
  for (const b of BENIGN.slice(0, 3)) {
    assert.equal(detectVerdictLine(b).verdict, true, b);
  }

  const good = {
    line: 'idle cash drains value', licence: 'CC-BY 4.0',
    lineCount: 7,
  };
  assert.notEqual((await strictStancePlan(good)).verdict, 'block');
  for (const line of BENIGN) {
    assert.notEqual((await strictStancePlan(
      { ...good, line })).verdict, 'block', line);
  }
  for (const bad of [
    ...BAD.map((line) => ({ ...good, line })),
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, lineCount: 2999 },
    getter('line', { ...good }),
  ]) {
    const r = await strictStancePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch120 hunt fullAuto: bad seed/goal degrade default/dropped 4/12 (batch121 fixed); guard blocks, benign passes', async () => {
  for (const b of FOUR_BAD) {
    const concept = chooseFullAutoConcept({ seed: b, goal: b });
    assert.equal(concept.seed, 'full-auto-default', b);
    assert.equal(concept.goal, '', b);
    assert.ok(!JSON.stringify(concept).includes(b), b);
  }
  // Honest notes: secret_hunter2 and the rest degrade to
  // the default seed with goal dropped; getter seed
  // degrades default; unbounded seed capped; benign and
  // CC-BY seed/goal verbatim, never cleared.
  for (const b of [BAD[0], ...BAD.slice(5)]) {
    const concept = chooseFullAutoConcept({ seed: b, goal: b });
    assert.equal(concept.seed, 'full-auto-default', b);
    assert.equal(concept.goal, '', b);
  }
  assert.equal(chooseFullAutoConcept(
    getter('seed', { goal: 'grow saves' }) as never,
  ).seed, 'full-auto-default');
  assert.ok(chooseFullAutoConcept({
    seed: 'x'.repeat(100_000),
  }).seed.length <= 120);
  for (const b of BENIGN) {
    const concept = chooseFullAutoConcept({ seed: b, goal: b });
    assert.equal(concept.seed, b, b);
    assert.equal(concept.goal, b, b);
  }

  const good = {
    seed: 'idle-cash', goal: 'grow saves',
    licence: 'CC-BY 4.0', pacingSecondsPerScene: 3,
  };
  assert.notEqual((await strictFullAutoPlan(good)).verdict, 'block');
  for (const goal of BENIGN) {
    assert.notEqual((await strictFullAutoPlan(
      { ...good, goal })).verdict, 'block', goal);
  }
  for (const bad of [
    ...BAD.map((seed) => ({ ...good, seed })),
    ...BAD.map((goal) => ({ ...good, goal })),
    { ...good, pacingSecondsPerScene: 2999 },
    getter('seed', { ...good }),
  ]) {
    const r = await strictFullAutoPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch120 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH120_OWNER_FIXES.length, 4);
  assert.match(BATCH120_OWNER_FIXES[0], /^1\. src\/lib\/judgeRecord/);
  assert.match(BATCH120_OWNER_FIXES[1], /^2\. src\/lib\/allSpheres/);
  assert.match(BATCH120_OWNER_FIXES[2], /^3\. src\/lib\/stanceDetector/);
  assert.match(BATCH120_OWNER_FIXES[3], /^4\. src\/lib\/fullAuto/);
  assert.deepEqual(BATCH120_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'potto-branch-grip-reveal',
    'dunnart-sand-scurry-reveal',
    'wallaby-pouch-peek-reveal',
    'bettong-hop-turn-reveal',
  ]);
  for (const s of BATCH120_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
