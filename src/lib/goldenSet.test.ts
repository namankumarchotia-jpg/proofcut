import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOLDEN_SET_CASES,
  buildAgreementReport,
  evaluateGoldenCase,
  runGoldenSet,
} from './goldenSet';
import { CRITIQUE_CALIBRATION_FIXTURES } from './critiqueRules';

test('golden set expands the 10 calibration fixtures to 20 labelled cases', () => {
  assert.equal(CRITIQUE_CALIBRATION_FIXTURES.length, 10);
  assert.equal(GOLDEN_SET_CASES.length, 20);
  assert.equal(new Set(GOLDEN_SET_CASES.map((c) => c.id)).size, 20, 'ids unique');
  // Packet shape: 10 generated-draft slots + 10 upload/agency slots.
  assert.equal(GOLDEN_SET_CASES.filter((c) => c.origin === 'generated-draft').length, 10);
  assert.equal(GOLDEN_SET_CASES.filter((c) => c.origin === 'upload-agency-draft').length, 10);
  // Coverage: 10 critique-boundary + 2 each of the five guard categories.
  const byCategory = new Map<string, number>();
  for (const c of GOLDEN_SET_CASES) byCategory.set(c.category, (byCategory.get(c.category) ?? 0) + 1);
  assert.deepEqual(Object.fromEntries(byCategory), {
    'critique-boundary': 10,
    'hook-repair': 2,
    'caption-voice-guard': 2,
    'pacing-mismatch': 2,
    'licence-unknown': 2,
    repetition: 2,
  });
  // Every case carries a human label + reason, and all three outcomes appear.
  for (const c of GOLDEN_SET_CASES) assert.ok(c.humanReason.length > 10, c.id);
  assert.deepEqual(
    [...new Set(GOLDEN_SET_CASES.map((c) => c.humanLabel))].sort(),
    ['blocked', 'check', 'pass']
  );
});

test('system outcome agrees with the human label on all 20 fixture cases', () => {
  const results = runGoldenSet();
  for (const r of results) {
    assert.equal(r.systemOutcome, r.case.humanLabel, `${r.case.id}: ${r.systemReasons.join(' | ')}`);
    assert.equal(r.agreed, true, r.case.id);
  }
  const report = buildAgreementReport(results);
  assert.equal(report.total, 20);
  assert.equal(report.agreed, 20);
  assert.equal(report.agreementPct, 100);
  assert.deepEqual(report.disagreements, []);
  assert.match(report.basis, /fixtures \(not real labelled reels\)/);
});

test('guard caps bite even when the critique itself passes', () => {
  const byId = new Map(runGoldenSet().map((r) => [r.case.id, r]));
  // Licence unknown and exact duplicate block a passing critique outright.
  for (const id of ['licence-unknown-blocked', 'repetition-exact-duplicate-blocked']) {
    assert.equal(byId.get(id)!.critiqueOutcome, 'pass', id);
    assert.equal(byId.get(id)!.systemOutcome, 'blocked', id);
  }
  // Pacing mismatch, caption/voice mismatch and similar repetition cap at check.
  for (const id of ['pacing-mismatch-check', 'caption-voice-mismatch-check', 'repetition-similar-check']) {
    assert.equal(byId.get(id)!.critiqueOutcome, 'pass', id);
    assert.equal(byId.get(id)!.systemOutcome, 'check', id);
  }
  // Hook repair runs the real repairHook: repaired vs fallback template.
  assert.equal(byId.get('hook-repaired-then-passes')!.hookSource, 'repaired');
  assert.equal(byId.get('hook-repaired-then-passes')!.systemOutcome, 'pass');
  assert.equal(byId.get('hook-fallback-template-check')!.hookSource, 'fallback_template');
  assert.equal(byId.get('hook-fallback-template-check')!.systemOutcome, 'check');
  // Known licence does not cap.
  assert.equal(byId.get('licence-known-cc0-pass')!.systemOutcome, 'pass');
});

test('agreement report is canonical-only: flipped/forged rows are blocked, no score invented', () => {
  const results = runGoldenSet();
  // Batch 49 flip: a flipped human label (tampered case) can no longer
  // be reported as a disagreement — it is not canonical, so it throws.
  const flipped = results.map((r) =>
    r.case.id === 'licence-unknown-blocked'
      ? { ...r, case: { ...r.case, humanLabel: 'pass' as const }, agreed: false }
      : r
  );
  assert.throws(() => buildAgreementReport(flipped), /not canonical/);
  // A forged agreed flag / outcome on canonical cases also throws.
  const forged = results.map((r, i) => (i === 0 ? { ...r, agreed: !r.agreed } : r));
  assert.throws(() => buildAgreementReport(forged), /forged agreement blocked/);
  // Counts/agreement only — no derived quality score anywhere in the report.
  const report = buildAgreementReport(results);
  assert.ok(!('score' in report));
  assert.ok(!JSON.stringify(report).includes('qualityScore'));
});

test('empty/partial agreement report is blocked; unavailable critique invents no score', () => {
  // Batch 49 flip: no percentage for an empty set is now enforced by
  // refusing partial reports outright (canonical 20 or nothing).
  assert.throws(() => buildAgreementReport([]), /full canonical/);
  assert.throws(() => buildAgreementReport(runGoldenSet().slice(0, 1)), /full canonical/);
  const unavailable = evaluateGoldenCase(
    GOLDEN_SET_CASES.find((c) => c.id === 'critique-unavailable')!
  );
  assert.equal(unavailable.overallScore, 0);
  assert.equal(unavailable.systemOutcome, 'blocked');
});
