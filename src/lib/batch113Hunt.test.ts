// Batch 113 hunt (part 3) — strict guards fail-closed.
// Batch 114 owner fixes flipped the defect pins below to the
// fixed behaviour (justification: BATCH113_OWNER_FIXES ranked
// source fixes landed in qualityPipeline/visualEvidence/
// guidedRecording/proofStats; screened set now withheld/
// refused/excluded generic at source, getters generic, 1999
// clock unmeasured, proof rows/warnings bounded — see
// batch114OwnerFixes.test.ts). Guard assertions unchanged.
// In-memory only, fake numbers/phones; no network, provider,
// real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH113_HUNT_QUALITY_SPECS, BATCH113_OWNER_FIXES,
  strictGuidedRecordingPlan, strictProofStatsPlan,
  strictQualityPipelinePlan, strictVisualEvidencePlan,
} from './batch113HuntOptions';
import { buildAssCaptions, sensitiveTextHit } from './qualityPipeline';
import {
  VISUAL_EVIDENCE_VERSION, sanitizeVisualEvidence,
} from './visualEvidence';
import {
  buildGuidedRecordingPlan, guidedTeleprompterState,
} from './guidedRecording';
import { computeProofSummary, interpretPostOutcome } from './proofStats';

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
// Honest subsets (see batch113HuntOptions header):
// qualityPipeline/visualEvidence refuse the digit-script
// phone; guidedRecording also withholds disregard/forget.
const NO_DIGIT_BAD = BAD.filter((b) => b !== DIGIT_PHONE);
const GUIDED_BAD = NO_DIGIT_BAD.filter(
  (b) => b !== BAD[7] && b !== BAD[8]);
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
  'CC-BY 4.0',
];

test('batch113 hunt qualityPipeline: bad caption burn withheld generic (batch114 fix), getter generic; guard blocks, benign passes', async () => {
  for (const b of NO_DIGIT_BAD) {
    assert.equal(sensitiveTextHit(b), true, b);
    assert.throws(() => buildAssCaptions({
      scenes: [{ startSec: 0, endSec: 3, onScreenCaption: b }],
      totalDurationSec: 3,
    }), /caption burn withheld/, b);
  }
  // Honest note: digit-script phone caption refused generic.
  assert.equal(sensitiveTextHit(DIGIT_PHONE), true);
  assert.throws(() => buildAssCaptions({
    scenes: [{ startSec: 0, endSec: 3, onScreenCaption: DIGIT_PHONE }],
    totalDurationSec: 3,
  }), /caption burn withheld/);
  for (const badInput of [
    getter('scenes', { totalDurationSec: 3 }),
    { scenes: [getter('onScreenCaption', { startSec: 0, endSec: 3 })],
      totalDurationSec: 3 },
  ]) {
    assert.throws(() => buildAssCaptions(badInput as never), (e: unknown) => {
      assert.match(String(e), /caption burn withheld/);
      assert.ok(!String(e).includes(PHONE));
      return true;
    });
  }

  const good = {
    caption: 'idle cash loses value', sceneCount: 3,
    totalDurationSec: 9,
  };
  assert.notEqual((await strictQualityPipelinePlan(good)).verdict, 'block');
  for (const caption of BENIGN) {
    assert.notEqual(
      (await strictQualityPipelinePlan({ ...good, caption })).verdict,
      'block', caption);
  }
  for (const bad of [
    ...BAD.map((caption) => ({ ...good, caption })),
    { ...good, sceneCount: 5000 },
    getter('caption', { ...good }),
  ]) {
    const r = await strictQualityPipelinePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch113 hunt visualEvidence: bad method/rect label withheld, pre-2020 clock dropped (batch114 fix); guard blocks, benign passes', async () => {
  const raw = (text: string, measuredAt = '2026-12-14T00:00:00.000Z') => ({
    version: VISUAL_EVIDENCE_VERSION, measuredAt,
    source: 'caller_measured', method: text,
    layoutRects: [{ label: text, x: 0, y: 0, w: 10, h: 10 }],
  }) as never;
  for (const b of NO_DIGIT_BAD) {
    const s = sanitizeVisualEvidence(raw(b));
    assert.ok(s, b);
    assert.match(s.method, /method withheld/, b);
    assert.equal(s.layoutRects?.[0]?.label, 'rect', b);
    noEcho(s);
  }
  // Forged pre-2020 clock dropped (unmeasured), like 2999.
  assert.equal(
    sanitizeVisualEvidence(raw('pcm measure', '1999-01-01T00:00:00.000Z')),
    undefined);
  // Honest notes: digit-script phone withheld, 2999
  // measuredAt drops the record, throwing getter drops it.
  assert.match(
    sanitizeVisualEvidence(raw(DIGIT_PHONE))?.method ?? '',
    /method withheld/);
  assert.equal(
    sanitizeVisualEvidence(raw('pcm measure', '2999-01-01T00:00:00.000Z')),
    undefined);
  assert.equal(sanitizeVisualEvidence(getter('method', {
    version: VISUAL_EVIDENCE_VERSION,
    measuredAt: '2026-12-14T00:00:00.000Z', source: 'none',
  }) as never), undefined);

  const good = {
    method: 'ass layout geometry measure', rectLabel: 'caption',
    source: 'ass_layout', measuredAt: '2026-12-14T00:00:00.000Z',
    rectCount: 2,
  };
  assert.notEqual((await strictVisualEvidencePlan(good)).verdict, 'block');
  for (const method of BENIGN) {
    assert.notEqual((await strictVisualEvidencePlan(
      { ...good, method })).verdict, 'block', method);
  }
  for (const bad of [
    ...BAD.map((method) => ({ ...good, method })),
    { ...good, rectLabel: 'cl34red for commercial use drains' },
    { ...good, measuredAt: '1999-01-01T00:00:00.000Z' },
    { ...good, measuredAt: '2999-01-01T00:00:00.000Z' },
    getter('method', { ...good }),
  ]) {
    const r = await strictVisualEvidencePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch113 hunt guidedRecording: bad line withheld from plan + teleprompter (batch114 fix), getter generic; guard blocks, benign passes', async () => {
  for (const b of GUIDED_BAD) {
    const plan = buildGuidedRecordingPlan({ lines: [b] });
    assert.equal(plan.segments.length, 0, b);
    assert.ok(
      !JSON.stringify(guidedTeleprompterState(plan, 1)).includes(b), b);
  }
  // Honest notes: disregard/forget and digit-script phone
  // lines withheld, never planned.
  for (const b of [BAD[7], BAD[8], DIGIT_PHONE]) {
    assert.equal(buildGuidedRecordingPlan({ lines: [b] }).segments.length,
      0, b);
  }
  const getterPlan = buildGuidedRecordingPlan(
    getter('lines', {}) as never);
  assert.equal(getterPlan.segments.length, 0);
  noEcho(getterPlan);

  const good = {
    line: 'idle cash loses value', lineCount: 3, pauseAfterSec: 0.5,
  };
  assert.notEqual((await strictGuidedRecordingPlan(good)).verdict, 'block');
  for (const line of BENIGN) {
    assert.notEqual((await strictGuidedRecordingPlan(
      { ...good, line })).verdict, 'block', line);
  }
  for (const bad of [
    ...BAD.map((line) => ({ ...good, line })),
    { ...good, lineCount: 5000 },
    getter('line', { ...good }),
  ]) {
    const r = await strictGuidedRecordingPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch113 hunt proofStats: bad ids excluded, rows/warnings bounded, getter generic (batch114 fix); guard blocks, benign passes', async () => {
  for (const b of BAD) {
    const rows = Array.from({ length: 15 }, (_, i) => ({
      id: `${b} ${i}`, postedUrl: `https://example.com/${i}`,
      format: 'reel', views: 1000, reach: 900, saves: 10,
      shares: 10, likes: 10, avgWatchTimeSec: 5, skipRatePct: 10,
      followerDelta: 1,
    }));
    const s = computeProofSummary(
      { followers: 100 } as never, rows as never);
    assert.equal(s.sampleSize, 0, b);
    assert.equal(s.sufficiency, 'insufficient', b);
    assert.equal(s.canClaimPattern, false, b);
    // Honest note: warnings redact raw ids, never echo them.
    assert.ok(!JSON.stringify(s.warnings).includes(b), b);
  }
  // Rows/warnings bounded; corrupt rows cannot flood the notice.
  const flooded = computeProofSummary({ followers: 0 } as never,
    Array.from({ length: 5000 }, () => ({ format: 'reel' })) as never);
  assert.ok(flooded.warnings.length <= 26, String(flooded.warnings.length));
  assert.ok(flooded.sufficiencyNotice.length < 10_000);
  assert.equal(flooded.canClaimPattern, false);
  const getterSummary = computeProofSummary({ followers: 0 } as never,
    [getter('id', { format: 'reel' })] as never);
  assert.equal(getterSummary.sufficiency, 'insufficient');
  assert.equal(getterSummary.canClaimPattern, false);
  noEcho(getterSummary);
  noEcho(interpretPostOutcome(getter('views', {}) as never));

  const good = {
    outcomeId: 'reel-one', format: 'reel', outcomeCount: 15,
    views: 1000,
  };
  assert.notEqual((await strictProofStatsPlan(good)).verdict, 'block');
  for (const outcomeId of BENIGN) {
    assert.notEqual((await strictProofStatsPlan(
      { ...good, outcomeId })).verdict, 'block', outcomeId);
  }
  for (const bad of [
    ...BAD.map((outcomeId) => ({ ...good, outcomeId })),
    { ...good, outcomeCount: 5000 },
    getter('outcomeId', { ...good }),
  ]) {
    const r = await strictProofStatsPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch113 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH113_OWNER_FIXES.length, 4);
  assert.match(BATCH113_OWNER_FIXES[0], /^1\. src\/lib\/qualityPipeline/);
  assert.match(BATCH113_OWNER_FIXES[1], /^2\. src\/lib\/visualEvidence/);
  assert.match(BATCH113_OWNER_FIXES[2], /^3\. src\/lib\/guidedRecording/);
  assert.match(BATCH113_OWNER_FIXES[3], /^4\. src\/lib\/proofStats/);
  assert.deepEqual(BATCH113_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'snow-leopard-tail-curl-reveal',
    'pallas-cat-fluff-tail-reveal',
    'sand-cat-ear-swivel-reveal',
    'black-footed-cat-night-prowl-reveal',
  ]);
  for (const s of BATCH113_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
