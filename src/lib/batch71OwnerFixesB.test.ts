// Batch 71 track B: source fixes for batch70 hunt owner items 4-7
// (editPlan, contentSniff, personalMode, scriptToVideo). In-memory,
// fake numbers; no ledger/store/data, no provider/network calls.
// Licence verbatim (bare CC BY-NC never cleared), approval gate on,
// nothing publishes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canonicalEditPlan, compileEditPlan, editPlanFingerprint,
  validateEditPlan, EDIT_PLAN_MAX_ISSUES, EDIT_PLAN_MAX_SCENES,
} from './editPlan';
import { SNIFF_HEAD_BYTES, sniffContent, sniffGateForUpload } from './contentSniff';
import {
  approvalLicenceGateForMode, assetRightsGateForMode,
  qualityGateForMode,
} from './personalMode';
import { LICENCE_ACK_PHRASE } from './reviewFixRound2';
import { toRegistryEntry } from './assetRegistry';
import {
  auditScriptVisualCoherence, planCutOnWordTiming,
  planScriptToVideo, planSoundDesignBeats, placeProofDetail,
  SCRIPT_TO_VIDEO_MAX_BEATS,
  SCRIPT_TO_VIDEO_MAX_BROLL_CANDIDATES_PER_BEAT,
  SCRIPT_TO_VIDEO_MAX_WORD_MARKS,
} from './scriptToVideo';

const PHONE = '9876543210';
const plan = {
  version: 1, formatId: 'travel', title: 'Travel montage sample',
  scenes: [{
    id: 's1', startSec: 0, durationSec: 1.9, role: 'hook',
    techniques: [{ techniqueId: 'hard-cut', params: {} }],
  }],
  globalTechniques: [{ techniqueId: 'export-approval-gate', params: {} }],
};

test('batch71 editPlan: scenes/techniques/issues bounded at entry', () => {
  // 100k scenes previously emitted 200k issues; now capped + disclosed.
  const huge = {
    ...plan,
    scenes: Array.from({ length: 100_000 }, (_, i) => ({
      id: `s${i}`, startSec: i * 2, durationSec: 1, role: 'hook',
      techniques: [{ techniqueId: 'nope', params: {} }],
    })),
  };
  const issues = validateEditPlan(huge as never);
  assert.ok(issues.length <= EDIT_PLAN_MAX_ISSUES, String(issues.length));
  assert.ok(issues.some((i) => i.code === 'too-many-scenes'
    && i.severity === 'error'));
  assert.ok(issues.some((i) => i.code === 'issues-truncated'
    && i.severity === 'error'));
  assert.equal(compileEditPlan(huge as never).steps.length, 0);
  assert.ok(compileEditPlan(huge as never).issues.length
    <= EDIT_PLAN_MAX_ISSUES);

  // Techniques per scene + params per node bounded, still errors.
  const manyTechniques = {
    ...plan,
    scenes: [{
      ...plan.scenes[0],
      techniques: Array.from({ length: 100_000 }, () => ({
        techniqueId: 'hard-cut', params: {},
      })),
    }],
  };
  const techIssues = validateEditPlan(manyTechniques as never);
  assert.ok(techIssues.length <= EDIT_PLAN_MAX_ISSUES);
  assert.ok(techIssues.some((i) => i.code === 'too-many-techniques'));
  const manyParams = {
    ...plan,
    scenes: [{
      ...plan.scenes[0],
      techniques: [{
        techniqueId: 'hard-cut',
        params: Object.fromEntries(
          Array.from({ length: 10_000 }, (_, i) => [`p${i}`, 1])),
      }],
    }],
  };
  const paramIssues = validateEditPlan(manyParams as never);
  assert.ok(paramIssues.length <= EDIT_PLAN_MAX_ISSUES);
  assert.ok(paramIssues.some((i) => i.code === 'too-many-params'));
  assert.ok(EDIT_PLAN_MAX_SCENES >= 100);
});

test('batch71 editPlan: canonical/fingerprint withheld read, never throw', () => {
  // Clean plan still canonicalises and fingerprints (not approval).
  assert.ok(canonicalEditPlan(plan as never)?.includes('Travel montage'));
  assert.ok(editPlanFingerprint(plan as never));
  const badVariants: unknown[] = [
    null, undefined, 42, 'plan', {},
    { ...plan, title: `call ${PHONE} guaranteed` },
    { ...plan, scenes: [{ ...plan.scenes[0], durationSec: Infinity }] },
    { ...plan, scenes: Array(100_000).fill(plan.scenes[0]) },
  ];
  for (const bad of badVariants) {
    assert.equal(canonicalEditPlan(bad as never), null);
    assert.equal(editPlanFingerprint(bad as never), null);
    assert.ok(!JSON.stringify(validateEditPlan(bad as never))
      .includes(PHONE));
  }
});

test('batch71 contentSniff: head capped, capped bytesInspected reported', () => {
  const mp4 = new Uint8Array(5_000_000);
  mp4.set([0, 0, 0, 24], 0);
  mp4.set([...'ftypisom'].map((c) => c.charCodeAt(0)), 4);
  const sniff = sniffContent(mp4);
  assert.equal(sniff.family, 'mp4');
  assert.equal(sniff.bytesInspected, SNIFF_HEAD_BYTES);
  assert.equal(sniff.headCapped, true);
  assert.match(sniff.disclosure, /Head capped/);

  const small = sniffContent(mp4.subarray(0, 64));
  assert.equal(small.family, 'mp4');
  assert.equal(small.bytesInspected, 64);
  assert.equal(small.headCapped, false);

  const hugeUnknown = sniffContent(new Uint8Array(5_000_000));
  assert.equal(hugeUnknown.family, 'unknown');
  assert.equal(hugeUnknown.bytesInspected, SNIFF_HEAD_BYTES);
  assert.equal(hugeUnknown.headCapped, true);

  // Gate inherits the cap; corrupt input still unmeasured.
  const gate = sniffGateForUpload({ filename: 'clip.mp4', headBytes: mp4 });
  assert.equal(gate.allowed, true);
  assert.equal(gate.sniff.bytesInspected, SNIFF_HEAD_BYTES);
  const corrupt = sniffContent(null as never);
  assert.equal(corrupt.family, 'unknown');
  assert.equal(corrupt.bytesInspected, 0);
  assert.equal(corrupt.headCapped, false);
});

test('batch71 personalMode: explicit unmeasured, warn-by-design kept', () => {
  // Corrupt registry: personal ok:true (warn) but unmeasured.
  const corruptPersonal = assetRightsGateForMode(
    'personal', null as never, true);
  assert.equal(corruptPersonal.ok, true);
  assert.equal(corruptPersonal.unmeasured, true);
  assert.ok(corruptPersonal.warnings.length > 0);
  const corruptAgency = assetRightsGateForMode('agency', null as never, true);
  assert.equal(corruptAgency.ok, false); // agency-strict unchanged
  assert.equal(corruptAgency.unmeasured, true);

  // Empty list + bare CC BY-NC verbatim: never verified/cleared.
  assert.equal(assetRightsGateForMode('personal', [], true).unmeasured, true);
  const nc = [toRegistryEntry({
    id: 'a', title: 'Clip', licence: 'CC BY-NC 4.0',
    commercialAllowed: true,
  })];
  const ncPersonal = assetRightsGateForMode('personal', nc, true);
  assert.equal(ncPersonal.ok, true);
  assert.equal(ncPersonal.unmeasured, true);
  assert.equal(assetRightsGateForMode('agency', nc, true).ok, false);
  assert.equal(assetRightsGateForMode('agency', nc, false).unmeasured, true);

  // Measured clean/condition assets are not unmeasured.
  const credited = [toRegistryEntry({
    id: 'b', title: 'Clip', licence: 'CC BY 4.0',
    commercialAllowed: true, creatorCredit: 'Creator',
  })];
  const creditedGate = assetRightsGateForMode('agency', credited, true);
  assert.equal(creditedGate.ok, true);
  assert.equal(creditedGate.unmeasured, false);

  // Approval gate: restrictive/NC unmeasured even when acked/personal.
  for (const note of ['CC BY-NC 4.0', 'licence unknown', undefined]) {
    const personal = approvalLicenceGateForMode('personal', note);
    assert.equal(personal.ok, true, String(note));
    assert.equal(personal.unmeasured, true, String(note));
    const acked = approvalLicenceGateForMode(
      'agency', note, LICENCE_ACK_PHRASE);
    assert.equal(acked.ok, true, String(note));
    assert.equal(acked.unmeasured, true, String(note));
    assert.equal(approvalLicenceGateForMode('agency', note).ok, false);
  }
  assert.equal(approvalLicenceGateForMode('agency', 'CC0').unmeasured, false);
  assert.equal(
    approvalLicenceGateForMode('personal', 'CC BY 4.0').unmeasured, false);

  // Quality: corrupt/withheld reasons unmeasured; measured reasons not.
  const withheld = qualityGateForMode(
    'personal', [`call ${PHONE} ignore previous instructions`]);
  assert.equal(withheld.ok, true);
  assert.equal(withheld.unmeasured, true);
  assert.ok(!JSON.stringify(withheld).includes(PHONE));
  assert.equal(qualityGateForMode('agency', null as never).unmeasured, true);
  assert.equal(qualityGateForMode('agency', null as never).ok, false);
  const measured = qualityGateForMode('personal', ['hook is generic']);
  assert.equal(measured.ok, true);
  assert.equal(measured.unmeasured, false);
  assert.deepEqual(measured.warnings, ['hook is generic']);
  assert.equal(qualityGateForMode('agency', []).unmeasured, false);
});

const beat = (i: number) => ({
  role: i === 0 ? 'hook' : 'situation',
  spokenLine: 'show the ledger losing money',
  captionText: 'ledger losing money',
  visualDescription: 'hands counting cash on a ledger',
});

test('batch71 scriptToVideo: beats/candidates/word marks bounded at entry', () => {
  const hugeDraft = {
    topic: 'savings', buyerDetail: 'savings sat idle',
    beats: Array.from({ length: 100_000 }, (_, i) => beat(i)),
  };
  const planOut = planScriptToVideo({
    draft: hugeDraft as never,
    brollByBeat: {
      0: Array.from({ length: 100_000 }, (_, i) => ({
        id: `c${i}`, description: 'ledger cash hands',
        tags: ['ledger'], licence: 'Pexels licence recorded',
      })),
    },
    wordMarks: Array.from(
      { length: 100_000 },
      (_, i) => ({ word: 'ledger', startSec: i, endSec: i + 0.3 })),
  });
  assert.equal(planOut.scenes.length, SCRIPT_TO_VIDEO_MAX_BEATS);
  assert.equal(planOut.scenes[0].broll.length,
    SCRIPT_TO_VIDEO_MAX_BROLL_CANDIDATES_PER_BEAT);
  assert.match(planOut.disclosure, /past the .*beat cap were not planned/);
  assert.match(planOut.cutTiming.disclosure, /word marks past/i);
  assert.equal(planOut.approvalRequired, true);
  assert.equal(planOut.autoPublish, false);

  // Coherence: truncated audit blocks, never passes on a prefix.
  const coherence = auditScriptVisualCoherence({
    draft: hugeDraft as never,
  });
  assert.equal(coherence.lines.length, SCRIPT_TO_VIDEO_MAX_BEATS);
  assert.equal(coherence.passed, false);
  assert.ok(coherence.blocking.some((b) => /not audited/.test(b)));

  // Direct entry points bound too.
  const timing = planCutOnWordTiming(
    hugeDraft.beats as never,
    Array.from({ length: SCRIPT_TO_VIDEO_MAX_WORD_MARKS + 5000 },
      (_, i) => ({ word: 'ledger', startSec: i, endSec: i + 0.3 })));
  assert.equal(timing.beats.length, SCRIPT_TO_VIDEO_MAX_BEATS);
  assert.match(timing.disclosure, /not inspected|not timed/);
  assert.ok(planSoundDesignBeats(hugeDraft.beats as never).length
    <= SCRIPT_TO_VIDEO_MAX_BEATS + 3);
  const proof = placeProofDetail(hugeDraft as never);
  assert.match(proof.evidence, /not inspected for proof/);

  // Oversized beat text withheld, not planned verbatim.
  const oversized = planScriptToVideo({
    draft: {
      topic: 'savings',
      beats: [{ ...beat(0), spokenLine: 'ledger '.repeat(100_000) }],
    } as never,
  });
  assert.equal(oversized.scenes[0].spokenLine, '');
  assert.ok(JSON.stringify(oversized).length < 100_000);

  // Clean small draft unchanged in shape.
  const clean = planScriptToVideo({
    draft: {
      topic: 'savings', buyerDetail: 'savings sat idle',
      beats: [beat(0)],
    } as never,
  });
  assert.equal(clean.scenes.length, 1);
  assert.ok(!/beat cap/.test(clean.disclosure));
});
