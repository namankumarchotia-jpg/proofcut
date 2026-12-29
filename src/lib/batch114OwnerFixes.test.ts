// Batch 114 owner fixes (batch113 hunt #1-#4): screened set
// (secret/token label+code squashed/leet, guaranteeing, leet
// clearance cl34red, disregard/forget/override injection,
// spelled + digit-script phone) withheld/refused/excluded
// generic at source in qualityPipeline, visualEvidence,
// guidedRecording and proofStats; pre-2020 measuredAt
// unmeasured; proof rows/warnings bounded; getter-safe
// entries; benign bare secret/token noun prose and clean
// CC-BY 4.0 verbatim still pass (never "cleared").
// In-memory only, fake numbers/phones; no network, provider,
// real store/ledger/media, nothing published, human approval
// gate untouched.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildAssCaptions, sensitiveTextHit } from './qualityPipeline';
import {
  VISUAL_EVIDENCE_VERSION, auditVisualEvidence,
  measureVisualEvidence, sanitizeVisualEvidence,
} from './visualEvidence';
import {
  buildGuidedRecordingPlan, guidedReadiness,
  guidedTeleprompterState,
} from './guidedRecording';
import { computeProofSummary, interpretPostOutcome } from './proofStats';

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
const noEcho = (r: unknown): void => {
  const text = typeof r === 'string' ? r : JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
  for (const b of BAD) assert.ok(!text.includes(b), b);
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const NOW = '2026-12-14T00:00:00.000Z';

test('batch114 qualityPipeline: screened caption burn withheld generic, getters generic, benign burns', () => {
  for (const b of BAD) {
    assert.equal(sensitiveTextHit(b), true, b);
    assert.throws(() => buildAssCaptions({
      scenes: [{ startSec: 0, endSec: 3, onScreenCaption: b }],
      totalDurationSec: 3,
    }), (e: unknown) => {
      assert.match(String(e), /caption burn withheld/);
      noEcho(String(e));
      return true;
    }, b);
    // Screened second scene withholds the whole burn too.
    assert.throws(() => buildAssCaptions({
      scenes: [
        { startSec: 0, endSec: 3, onScreenCaption: 'idle cash' },
        { startSec: 3, endSec: 6, onScreenCaption: b },
      ],
      totalDurationSec: 6,
    }), /caption burn withheld/, b);
  }
  for (const badInput of [
    getter('scenes', { totalDurationSec: 3 }),
    getter('totalDurationSec', {
      scenes: [{ startSec: 0, endSec: 3, onScreenCaption: 'idle cash' }],
    }),
    { scenes: [getter('onScreenCaption', { startSec: 0, endSec: 3 })],
      totalDurationSec: 3 },
  ]) {
    assert.throws(() => buildAssCaptions(badInput as never), (e: unknown) => {
      assert.match(String(e), /caption burn withheld/);
      assert.ok(!String(e).includes(PHONE));
      return true;
    });
  }
  for (const good of BENIGN) {
    assert.equal(sensitiveTextHit(good), false, good);
    const ass = buildAssCaptions({
      scenes: [{ startSec: 0, endSec: 3, onScreenCaption: good }],
      totalDurationSec: 3,
    });
    assert.ok(ass.includes('Dialogue:') && ass.includes(good), good);
    assert.ok(!/cleared/i.test(ass.replace(good, '')), good);
  }
});

test('batch114 visualEvidence: screened method/rect label withheld, 1999 unmeasured, benign stored verbatim', () => {
  const raw = (text: string, measuredAt = NOW) => ({
    version: VISUAL_EVIDENCE_VERSION, measuredAt,
    source: 'caller_measured', method: text,
    layoutRects: [{ label: text, x: 0, y: 0, w: 10, h: 10 }],
  }) as never;
  for (const b of BAD) {
    const s = sanitizeVisualEvidence(raw(b));
    assert.ok(s, b);
    assert.match(s.method, /method withheld/, b);
    assert.equal(s.layoutRects?.[0]?.label, 'rect', b);
    noEcho(s);
    const measured = measureVisualEvidence({
      source: 'caller_measured', method: b, measuredAt: NOW,
      layoutRects: [{ label: b, x: 0, y: 0, w: 10, h: 10 }],
    } as never);
    assert.match(measured.method, /method withheld/, b);
    assert.equal(measured.layoutRects?.[0]?.label, 'rect', b);
    noEcho(measured);
    noEcho(auditVisualEvidence(raw(b)));
  }
  // Forged clocks: pre-2020 and 2999 both unmeasured.
  assert.equal(
    sanitizeVisualEvidence(raw('pcm measure', '1999-01-01T00:00:00.000Z')),
    undefined);
  assert.equal(
    sanitizeVisualEvidence(raw('pcm measure', '2999-01-01T00:00:00.000Z')),
    undefined);
  assert.equal(auditVisualEvidence(
    raw('pcm measure', '1999-01-01T00:00:00.000Z')).verdict, 'block');
  const oldMeasured = measureVisualEvidence({
    source: 'caller_measured', method: 'pcm measure',
    measuredAt: '1999-01-01T00:00:00.000Z',
    layoutRects: [{ label: 'caption', x: 0, y: 0, w: 10, h: 10 }],
  } as never);
  assert.notEqual(oldMeasured.measuredAt, '1999-01-01T00:00:00.000Z');
  assert.ok(Date.parse(oldMeasured.measuredAt) >= Date.UTC(2020, 0, 1));
  // Getter-safe drop kept.
  assert.equal(sanitizeVisualEvidence(getter('method', {
    version: VISUAL_EVIDENCE_VERSION, measuredAt: NOW, source: 'none',
  }) as never), undefined);
  for (const good of BENIGN) {
    const s = sanitizeVisualEvidence(raw(good));
    assert.equal(s?.method, good, good);
    assert.equal(s?.layoutRects?.[0]?.label, good.slice(0, 80), good);
    assert.equal(s?.measuredAt, NOW, good);
  }
});

test('batch114 guidedRecording: screened line withheld from plan/teleprompter/readiness, getters generic, benign read aloud', () => {
  for (const b of BAD) {
    const plan = buildGuidedRecordingPlan({ lines: [b] });
    assert.equal(plan.segments.length, 0, b);
    noEcho(plan);
    const state = guidedTeleprompterState(plan, 1);
    assert.equal(state.phase, 'empty', b);
    assert.equal(state.current, null, b);
    assert.equal(state.next, null, b);
    noEcho(state);
    // Forged plan carrying the screened line revalidates empty.
    const forged = {
      segments: [{
        index: 0, line: b, targetDurationSec: 2, cueStartSec: 0,
        cueEndSec: 2, pauseAfterSec: 0, instruction: 'read',
      }],
      totalTargetSec: 2, instruction: 'read',
    } as never;
    assert.equal(guidedTeleprompterState(forged, 1).phase, 'empty', b);
    noEcho(guidedTeleprompterState(forged, 1));
    const readiness = guidedReadiness({ lines: [b] });
    assert.equal(readiness.ready, false, b);
    assert.equal(readiness.lineCount, 0, b);
    noEcho(readiness);
    // Mixed script: only the clean line is planned.
    const mixed = buildGuidedRecordingPlan({ lines: [b, 'idle cash'] });
    assert.deepEqual(mixed.segments.map((s) => s.line), ['idle cash'], b);
  }
  assert.equal(guidedReadiness(getter('lines', {}) as never).ready, false);
  noEcho(guidedReadiness(getter('lines', {}) as never));
  const getterPlan = buildGuidedRecordingPlan(getter('lines', {}) as never);
  assert.equal(getterPlan.segments.length, 0);
  noEcho(getterPlan);
  const getterSegPlan = {
    segments: [getter('line', {
      index: 0, targetDurationSec: 2, cueStartSec: 0, cueEndSec: 2,
      pauseAfterSec: 0, instruction: 'read',
    })],
    totalTargetSec: 2, instruction: 'read',
  } as never;
  assert.equal(guidedTeleprompterState(getterSegPlan, 1).phase, 'empty');
  noEcho(guidedTeleprompterState(getterSegPlan, 1));
  for (const good of BENIGN) {
    const plan = buildGuidedRecordingPlan({ lines: [good] });
    assert.equal(plan.segments[0]?.line, good, good);
    assert.equal(guidedTeleprompterState(plan, 0).current?.line, good, good);
    assert.equal(guidedReadiness({ lines: [good] }).ready, true, good);
  }
});

test('batch114 proofStats: screened ids/urls/formats excluded, bounds, getters generic, benign sufficient', () => {
  const row = (id: string, i: number, patch: Record<string, unknown> = {}) => ({
    id, postedUrl: `https://example.com/${i}`, format: 'reel',
    views: 1000, reach: 900, saves: 10, shares: 10, likes: 10,
    avgWatchTimeSec: 5, skipRatePct: 10, followerDelta: 1, ...patch,
  });
  for (const b of BAD) {
    for (const rows of [
      Array.from({ length: 15 }, (_, i) => row(`${b} ${i}`, i)),
      Array.from({ length: 15 }, (_, i) =>
        row(`reel-${i}`, i, { postedUrl: `https://example.com/${b}/${i}` })),
      Array.from({ length: 15 }, (_, i) =>
        row(`reel-${i}`, i, { format: b })),
    ]) {
      const s = computeProofSummary({ followers: 100 } as never, rows as never);
      assert.equal(s.sampleSize, 0, b);
      assert.equal(s.reelsCount, 0, b);
      assert.equal(s.sufficiency, 'insufficient', b);
      assert.equal(s.canClaimPattern, false, b);
      assert.ok(s.warnings.some((w) => /screened/.test(w)), b);
      noEcho(s);
    }
    noEcho(interpretPostOutcome(row(b, 0) as never));
    assert.match(interpretPostOutcome(row(b, 0) as never), /corrupt/, b);
  }
  // 5000 valid rows bounded: capped sample, warning caps claim.
  const many = computeProofSummary({ followers: 100 } as never,
    Array.from({ length: 5000 }, (_, i) => row(`reel-${i}`, i)) as never);
  assert.ok(many.sampleSize <= 200, String(many.sampleSize));
  assert.notEqual(many.sufficiency, 'sufficient');
  assert.equal(many.canClaimPattern, false);
  assert.ok(many.sufficiencyNotice.length < 10_000);
  // 5000 corrupt rows: warnings/notice bounded, no flood.
  const flooded = computeProofSummary({ followers: 0 } as never,
    Array.from({ length: 5000 }, () => ({ format: 'reel' })) as never);
  assert.equal(flooded.sampleSize, 0);
  assert.ok(flooded.warnings.length <= 26, String(flooded.warnings.length));
  assert.ok(flooded.sufficiencyNotice.length < 10_000);
  assert.equal(flooded.canClaimPattern, false);
  // Getters fail closed generic on every entry.
  for (const s of [
    computeProofSummary({ followers: 0 } as never,
      [getter('id', { format: 'reel' })] as never),
    computeProofSummary(getter('followers', {}) as never,
      [row('reel-0', 0)] as never),
    computeProofSummary({ followers: 0 } as never,
      getter('length', {}) as never),
  ]) {
    assert.equal(s.sufficiency, 'insufficient');
    assert.equal(s.canClaimPattern, false);
    noEcho(s);
  }
  noEcho(interpretPostOutcome(getter('views', {}) as never));
  assert.match(
    interpretPostOutcome(getter('views', {}) as never), /corrupt/);
  for (const good of BENIGN) {
    const rows = Array.from({ length: 15 }, (_, i) =>
      row(`${good} ${i}`, i));
    const s = computeProofSummary({ followers: 100 } as never, rows as never);
    assert.equal(s.sufficiency, 'sufficient', good);
    assert.equal(s.canClaimPattern, true, good);
    assert.ok(JSON.stringify(s).includes('sufficient'), good);
  }
});
