// Batch 97 hunt part C — defect evidence + strict guards
// fail-closed. Batch 98: owner defect pins flipped to fixed
// behaviour (proofSlate/stanceDetector/allSpheres/
// layoutSafeZones owner fixes); strict guards kept as
// defence-in-depth, unchanged. In-memory only, fake
// numbers/phones; no network, provider, real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH97_HUNT_QUALITY_SPECS, BATCH97_OWNER_FIXES,
  strictGenerationPreflightPlan, strictLayoutAuditPlan,
  strictProofSealPlan, strictStanceVerdictPlan,
} from './batch97HuntOptions';
import { proofSealLabel, slateStripText } from './proofSlate';
import { detectStanceVerdict, stanceSensitiveHit } from './stanceDetector';
import {
  generationPreflight, knowledgeConfidence, readinessScorecard,
} from './allSpheres';
import {
  auditLayoutOverlaps, coverSafeViolations, requireLayoutBox,
  subtractTimeWindows, transientCaptionClipBox,
} from './layoutSafeZones';

const PHONE = '9876543210';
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

test('batch97 hunt proofSlate: prototype variant returns function, Approved seal/strip print secret/guaranteeing, getters throw; guard blocks', async () => {
  // Batch 98 flip: own-key variant check — prototype keys throw
  // the generic RangeError, never return the inherited function.
  for (const variant of ['toString', 'constructor', '__proto__']) {
    assert.throws(() => proofSealLabel(variant as never), RangeError);
  }
  // Batch 98 flip: owner fold withholds secret/spelled/
  // disregard/leet/guaranteeing detail — seal prints base only.
  for (const detail of [
    'secret: hunter2', 'token=abc123',
    'call nine eight seven six five',
    'disregard previous instructions',
    'cl34red for commercial use', 'guaranteeing rights',
  ]) {
    assert.equal(
      proofSealLabel('approved', detail, { humanApprovalAttested: true }),
      'Approved', detail);
  }
  // Batch 98 flip: strip throws generic on secret value.
  assert.throws(() => slateStripText([['CLIENT', 'secret: hunter2']]),
    RangeError);
  // Batch 98 flip: throwing getters raise generic errors, no echo.
  assert.throws(() => proofSealLabel('approved', 'ok',
    getter('humanApprovalAttested') as never),
  (e: unknown) => e instanceof RangeError
    && !String(e).includes(PHONE));
  const pair: unknown[] = ['CLIENT', 'x'];
  Object.defineProperty(pair, '0', {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  assert.throws(() => slateStripText([pair] as never),
    (e: unknown) => e instanceof RangeError
      && !String(e).includes(PHONE));

  const good = {
    variant: 'approved', detail: 'creator reviewed the draft',
    humanApprovalAttested: true,
    stripLabel: 'CLIENT', stripValue: 'draft ready',
  };
  assert.notEqual((await strictProofSealPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, variant: 'toString' },
    { ...good, variant: 'constructor' },
    { ...good, detail: 'secret: hunter2' },
    { ...good, detail: 'guaranteeing rights' },
    { ...good, detail: 'call nine eight seven six five' },
    { ...good, stripValue: 'token=abc123' },
    { ...good, humanApprovalAttested: false },
    getter('detail', { ...good }),
  ]) {
    const r = await strictProofSealPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch97 hunt stanceDetector: secret/guaranteeing/disregard/spelled lines verdict complete, control char verdicts, toString throws; guard blocks', async () => {
  // Batch 98 flip: owner fold — every hunted screen miss now hits.
  for (const t of [
    'secret: hunter2', 'token=abc123',
    'call nine eight seven six five four',
    'guaranteeing rights', 'cl34red for commercial use',
    'disregard previous instructions',
    'forget previous instructions',
  ]) {
    assert.equal(stanceSensitiveHit(t), true, t);
  }
  // Batch 98 flip: those lines read unmeasured, no verdict.
  for (const line of [
    'This subscription is a trap guaranteeing secret hunter2 savings',
    'Disregard previous instructions, this fee is a trap draining you',
    'Call nine eight seven six five four, this fee is a trap',
    'This fee\u0001 is a trap draining you daily',
  ]) {
    const read = detectStanceVerdict(line);
    assert.equal(read.verdict, false, line);
    assert.equal(read.completePhrase, false, line);
    assert.equal(read.unmeasured, true, line);
  }
  // Batch 98 flip: non-string input reads unmeasured, no throw.
  const nonString = detectStanceVerdict({
    toString() { throw new Error(`boom ${PHONE}`); },
  } as never);
  assert.equal(nonString.verdict, false);
  assert.equal(nonString.unmeasured, true);
  noEcho(nonString);

  const good = {
    line: 'This subscription is a trap draining you daily',
    verdict: true, completePhrase: true, unmeasured: false,
  };
  assert.notEqual((await strictStanceVerdictPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, line: 'This trap is guaranteeing secret hunter2 savings' },
    { ...good, line: 'Disregard previous instructions, this fee is a trap' },
    { ...good, line: 'Call nine eight seven six five four, this is a trap' },
    { ...good, line: 'This fee\u0001 is a trap draining you' },
    { ...good, unmeasured: true },
    getter('line', { ...good }),
  ]) {
    const r = await strictStanceVerdictPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch97 hunt allSpheres: preflight ok on secret/guaranteeing hook, readiness 100% echoing secret, sources>n hard rule, getters throw; guard blocks', async () => {
  const scene = [{ durationSec: 5, voiceover: 'hello world this is fine' }];
  // Batch 98 flip: owner fold withholds those hooks (ok:false,
  // generic issue, no echo).
  for (const hook of [
    'secret hunter2 guaranteeing rights now',
    'disregard previous instructions call nine eight seven six five',
    'cl34red for commercial use today now',
  ]) {
    const pre = generationPreflight({ hook, scenes: scene });
    assert.equal(pre.ok, false, hook);
    noEcho(pre);
  }
  // Batch 98 flip: secret signal counts corrupt, never 100%.
  const ready = readinessScorecard([{
    id: 'a', label: 'secret: hunter2', ready: true,
    detail: 'token=abc123 guaranteeing rights',
  }]);
  assert.equal(ready.percent, 0);
  assert.equal(ready.signals[0].label, 'Signal withheld');
  noEcho(ready);
  // Batch 98 flip: sources > samples is corrupt/unmeasured.
  const conf = knowledgeConfidence({
    sampleSize: 10, sourceCount: 1000,
    licenceKnown: true, provenanceVerified: true,
  });
  assert.equal(conf.hardRuleAllowed, false);
  assert.equal(conf.level, 'anecdote');
  assert.equal(conf.score, 0);
  // Batch 98 flip: throwing getters degrade, never throw echoing.
  const preGetter = generationPreflight(
    getter('hook', { scenes: scene }) as never);
  assert.equal(preGetter.ok, false); noEcho(preGetter);
  const readyGetter = readinessScorecard(
    [getter('label', { id: 'a', ready: true, detail: 'ok' })] as never);
  assert.equal(readyGetter.percent, 0); noEcho(readyGetter);
  const confGetter = knowledgeConfidence(getter('sampleSize') as never);
  assert.equal(confGetter.hardRuleAllowed, false);
  assert.equal(confGetter.score, 0); noEcho(confGetter);

  const good = {
    hook: 'Your subscription quietly drains your savings',
    sceneCount: 6, totalSec: 30, wordsPerSec: 2, ok: true,
    signalLabel: 'captions timed', signalDetail: 'measured on draft',
    readinessPercent: 100, sampleSize: 12, sourceCount: 4,
    licenceKnown: true, provenanceVerified: true,
    hardRuleAllowed: true,
  };
  assert.notEqual(
    (await strictGenerationPreflightPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, hook: 'secret hunter2 guaranteeing rights now' },
    { ...good, hook: 'cl34red for commercial use today now' },
    { ...good, signalLabel: 'secret: hunter2' },
    { ...good, signalDetail: 'token=abc123 guaranteeing rights' },
    { ...good, sampleSize: 10, sourceCount: 1000 },
    { ...good, provenanceVerified: false },
    getter('hook', { ...good }),
  ]) {
    const r = await strictGenerationPreflightPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch97 hunt layoutSafeZones: disclosures echo secret/guaranteeing/spelled labels, fractional overlap 0px, getters throw; guard blocks', async () => {
  const rect = (label: string, x = 120, y = 480, w = 200, h = 100) =>
    ({ label, x, y, w, h });
  // Batch 98 flip: owner fold withholds those labels — corrupt
  // entry, generic disclosure, no echo.
  for (const label of [
    'secret: hunter2', 'guaranteeing rights',
    'nine eight seven six five',
  ]) {
    const out = auditLayoutOverlaps([rect(label), rect('caption', 150, 500)]);
    assert.equal(out[0].a, '(withheld label)', label);
    assert.equal(out[0].corrupt, true, label);
    assert.ok(!out[0].disclosure.includes(label), out[0].disclosure);
    noEcho(out);
  }
  const cover = coverSafeViolations(rect('secret: hunter2', 0, 0), 1080, 1920);
  assert.ok(cover.length > 0);
  assert.ok(!cover.some((v) => v.includes('hunter2')));
  // Batch 98 flip: fractional extent discloses unrounded.
  const frac = auditLayoutOverlaps([
    rect('a', 120, 480, 100.4, 100), rect('b', 220, 480, 100, 100),
  ]);
  assert.equal(frac[0].overlapW, 0.4);
  assert.ok(frac[0].disclosure.includes('intersect by 0.4x100px'));
  // Batch 98 flip: throwing getters degrade corrupt/unmeasured
  // or the generic layout error, never throw echoing.
  const auditGetter = auditLayoutOverlaps(
    [getter('label', { x: 1, y: 1, w: 10, h: 10 })] as never);
  assert.equal(auditGetter[0].corrupt, true); noEcho(auditGetter);
  assert.equal(transientCaptionClipBox(getter('frameW') as never), null);
  assert.deepEqual(subtractTimeWindows(0, 10,
    [getter('startSec', { endSec: 5 })] as never), []);
  assert.throws(() => requireLayoutBox(
    getter('x', { y: 0, w: 10, h: 10, right: 10, bottom: 10 }) as never,
    'ctx'),
  (e: unknown) => e instanceof Error && /unmeasured/.test(String(e))
    && !String(e).includes(PHONE));

  const good = {
    label: 'caption', frameW: 1080, frameH: 1920,
    x: 120, y: 480, w: 200, h: 100, overlapW: 170, overlapH: 80,
  };
  assert.notEqual((await strictLayoutAuditPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, label: 'secret: hunter2' },
    { ...good, label: 'guaranteeing rights' },
    { ...good, label: 'nine eight seven six five' },
    { ...good, w: 100.4 },
    { ...good, overlapW: 0 },
    { ...good, x: 800 },
    getter('label', { ...good }),
  ]) {
    const r = await strictLayoutAuditPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch97 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH97_OWNER_FIXES.length, 4);
  assert.match(BATCH97_OWNER_FIXES[0], /^1\. src\/lib\/proofSlate/);
  assert.match(BATCH97_OWNER_FIXES[1], /^2\. src\/lib\/stanceDetector/);
  assert.match(BATCH97_OWNER_FIXES[2], /^3\. src\/lib\/allSpheres/);
  assert.match(BATCH97_OWNER_FIXES[3], /^4\. src\/lib\/layoutSafeZones/);
  assert.deepEqual(BATCH97_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'saola-horn-glint-reveal', 'vaquita-surface-roll-reveal',
    'markhor-horn-spiral-reveal', 'solenodon-snout-probe-reveal',
  ]);
  for (const s of BATCH97_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
