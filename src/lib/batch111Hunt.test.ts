// Batch 111 hunt (part C) — defect evidence + strict guards
// fail-closed. Batch 112 owner fixes landed at source, so the
// defect pins below are flipped to the fixed behaviour (each
// flip justified inline); guards remain defence-in-depth.
// In-memory only, fake
// numbers/phones; no network, provider, real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH111_HUNT_QUALITY_SPECS, BATCH111_OWNER_FIXES,
  strictEditPlanPlan, strictGoldenSetPlan,
  strictRunAssetReferencesPlan, strictUploadReelPlan,
} from './batch111HuntOptions';
import {
  buildUploadHook, decideUploadReel, evaluateUploadCopy,
  recomputeUploadReelLint,
} from './uploadReel';
import {
  canonicalEditPlan, compileEditPlan, editPlanFingerprint,
  editPlanTextUnsafe, validateEditPlan,
} from './editPlan';
import {
  creatorOwnedMaterials, referencedAssetIdsForRun,
  sanitizedClaimedCreatorMaterialIds, selectUsedMaterialsForRun,
} from './runAssetReferences';
import {
  buildAgreementReport, evaluateGoldenCase, runGoldenSet,
} from './goldenSet';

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
// Honest subsets (see batch111HuntOptions header): editPlan
// blocks the digit-script phone; goldenSet refuses the
// guaranteeing basis.
const EDIT_BAD = BAD.filter((b) => b !== DIGIT_PHONE);
const GOLDEN_BAD = BAD.filter((b) => b !== BAD[5]);
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
];

test('batch111 hunt uploadReel: bad hook blocked from approval, hook/issues/status withheld, getter generic (batch112 fix); guard blocks, benign passes', async () => {
  const scene = {
    sceneNumber: 1, onScreenCaption: 'Idle cash loses value',
    voiceoverLine: 'Money sitting still shrinks quietly', durationSec: 3,
  } as never;
  const post = { lintPassed: true, lintIssues: [] } as never;
  for (const b of BAD) {
    // Honest note: buildUploadHook withholds the whole set.
    assert.equal(buildUploadHook(b), 'Your clip, cut for the feed', b);
    // Batch 112 flip: screened hook can never lintPassed, so
    // approval stays locked; nothing echoes the screened text.
    const ev = evaluateUploadCopy({ hook: b, scenes: [scene], postCaption: post });
    assert.equal(ev.lintPassed, false, b);
    assert.ok(!JSON.stringify(ev).includes(b), b);
    assert.equal(decideUploadReel(
      { status: 'pending_approval', lintPassed: ev.lintPassed }, 'approve').ok, false, b);
    const rec = recomputeUploadReelLint({
      hook: b, scenes: [scene],
      postCaption: { lintPassed: false, lintIssues: [b] } as never, checks: [],
    });
    assert.equal(rec.lintPassed, false, b);
    assert.ok(!JSON.stringify(rec).includes(b), b);
    const dec = decideUploadReel({ status: b, lintPassed: true } as never, 'approve');
    assert.equal(dec.ok, false, b);
    assert.ok(!dec.error?.includes(b), b);
  }
  // Batch 112 flip: post-caption issues bounded before echo.
  const flooded = evaluateUploadCopy({
    hook: 'idle cash loses value', scenes: [scene],
    postCaption: { lintPassed: false, lintIssues: Array(5000).fill('caption issue') } as never,
  });
  assert.equal(flooded.lintPassed, false);
  assert.ok(flooded.blockingIssues.length <= 52,
    String(flooded.blockingIssues.length));
  // Batch 112 flip: throwing getters fail closed generic.
  const getterEv = evaluateUploadCopy(
    getter('hook', { scenes: [scene], postCaption: post }) as never);
  assert.equal(getterEv.lintPassed, false);
  assert.ok(!JSON.stringify(getterEv).includes(PHONE));
  const getterDec = decideUploadReel(
    getter('status', { lintPassed: true }) as never, 'approve');
  assert.equal(getterDec.ok, false);
  assert.ok(!getterDec.error?.includes(PHONE));

  const good = {
    hook: 'idle cash loses value', caption: 'Idle cash loses value',
    voiceover: 'Money sitting still shrinks quietly',
    postCaptionIssue: 'caption too long',
    status: 'pending_approval', action: 'approve', sceneCount: 4,
  };
  assert.notEqual((await strictUploadReelPlan(good)).verdict, 'block');
  for (const hook of BENIGN) {
    assert.notEqual(
      (await strictUploadReelPlan({ ...good, hook })).verdict, 'block', hook);
  }
  for (const bad of [
    ...BAD.map((hook) => ({ ...good, hook })),
    { ...good, postCaptionIssue: 'cl34red for commercial use drains' },
    { ...good, status: 'secret_hunter2 drains cash' },
    { ...good, sceneCount: 999 },
    getter('hook', { ...good }),
  ]) {
    const r = await strictUploadReelPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch111 hunt editPlan: bad title is a validation error, never canonicalised/fingerprinted/compiled, getter generic (batch112 fix); guard blocks, benign passes', async () => {
  const planWith = (title: string) => ({
    version: 1, formatId: 'travel', title,
    scenes: [{
      id: 's1', startSec: 0, durationSec: 2, role: 'hook',
      techniques: [{ techniqueId: 'hard-cut', params: {} }],
    }],
    globalTechniques: [{ techniqueId: 'export-approval-gate', params: {} }],
  }) as never;
  for (const b of EDIT_BAD) {
    // Batch 112 flip: screened title unsafe, validation error
    // withheld generic, no canonical/fingerprint/compile.
    assert.equal(editPlanTextUnsafe(b), true, b);
    const plan = planWith(b);
    const issues = validateEditPlan(plan);
    assert.ok(issues.some((i) => i.severity === 'error'), b);
    assert.ok(!JSON.stringify(issues).includes(b), b);
    assert.equal(canonicalEditPlan(plan), null, b);
    assert.equal(editPlanFingerprint(plan), null, b);
    assert.equal(compileEditPlan(plan).steps.length, 0, b);
  }
  // Honest notes: digit-script phone blocked; canonical
  // getter read withheld null.
  assert.equal(editPlanTextUnsafe(DIGIT_PHONE), true);
  assert.ok(validateEditPlan(planWith(DIGIT_PHONE))
    .some((i) => i.severity === 'error'));
  assert.equal(canonicalEditPlan(planWith(DIGIT_PHONE)), null);
  assert.equal(canonicalEditPlan(getter('title', {
    version: 1, formatId: 'travel', scenes: [], globalTechniques: [],
  }) as never), null);
  // Batch 112 flip: throwing getter fails closed generic.
  const getterIssues = validateEditPlan(getter('title', {
    version: 1, formatId: 'travel', scenes: [], globalTechniques: [],
  }) as never);
  assert.ok(getterIssues.some((i) => i.severity === 'error'));
  assert.ok(!JSON.stringify(getterIssues).includes(PHONE));

  const good = {
    title: 'Travel montage sample', sceneRole: 'hook',
    formatId: 'travel', sceneCount: 2,
  };
  assert.notEqual((await strictEditPlanPlan(good)).verdict, 'block');
  for (const title of BENIGN) {
    assert.notEqual(
      (await strictEditPlanPlan({ ...good, title })).verdict, 'block', title);
  }
  for (const bad of [
    ...BAD.map((title) => ({ ...good, title })),
    { ...good, sceneRole: 'cl34red' },
    { ...good, sceneCount: 9999 },
    getter('title', { ...good }),
  ]) {
    const r = await strictEditPlanPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch111 hunt runAssetReferences: bad ids earn no trust, never selected (batch112 fix); guard blocks, benign passes', async () => {
  for (const b of BAD) {
    // Batch 112 flip: screened ids earn no direct/creator-owned/
    // claimed trust and are never selected.
    const mats = [{ id: b, origin: 'creator_original' }] as never;
    assert.deepEqual(
      referencedAssetIdsForRun({ scenes: [{ visualAssetId: b }] } as never, []),
      [], b);
    assert.equal(creatorOwnedMaterials(mats).length, 0, b);
    assert.deepEqual(sanitizedClaimedCreatorMaterialIds([b], mats), [], b);
    assert.equal(
      selectUsedMaterialsForRun({ usedCreatorMaterialIds: [b] } as never, mats).length,
      0, b);
    assert.equal(
      selectUsedMaterialsForRun(
        { scenes: [{ visualAssetId: b }] } as never, mats).length,
      0, b);
  }
  // Honest notes: getter-safe, bounded, ASCII phone refused.
  assert.deepEqual(referencedAssetIdsForRun(getter('scenes') as never, []), []);
  assert.deepEqual(
    referencedAssetIdsForRun({ scenes: [{ visualAssetId: PHONE }] } as never, []), []);
  assert.deepEqual(
    sanitizedClaimedCreatorMaterialIds(Array(501).fill('mat-1'), []), []);

  const good = {
    assetId: 'mat-2026-001', claimedId: 'mat-2026-001',
    origin: 'creator_original',
  };
  assert.notEqual(
    (await strictRunAssetReferencesPlan(good)).verdict, 'block');
  for (const assetId of BENIGN) {
    assert.notEqual((await strictRunAssetReferencesPlan(
      { ...good, assetId })).verdict, 'block', assetId);
  }
  for (const bad of [
    ...BAD.map((assetId) => ({ ...good, assetId })),
    { ...good, claimedId: 'secret_hunter2 drains cash' },
    { ...good, origin: 'everyone' },
    getter('assetId', { ...good }),
  ]) {
    const r = await strictRunAssetReferencesPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch111 hunt goldenSet: bad basis refused generic, getter generic (batch112 fix); guard blocks, benign passes', async () => {
  const results = runGoldenSet();
  for (const b of GOLDEN_BAD) {
    // Batch 112 flip: screened basis refused generic, not echoed.
    assert.throws(
      () => buildAgreementReport(results, `fixture ${b}`),
      (err: unknown) => err instanceof Error
        && /basis/.test(err.message) && !err.message.includes(b), b);
  }
  // Honest notes: guaranteeing basis refused; forged/getter
  // case withheld by evaluateGoldenCase.
  assert.throws(
    () => buildAgreementReport(results, `fixture ${BAD[5]}`), /basis/);
  const forged = evaluateGoldenCase(getter('id') as never);
  assert.equal(forged.systemOutcome, 'blocked');
  assert.equal(forged.agreed, false);
  assert.ok(!JSON.stringify(forged).includes(PHONE));
  // Batch 112 flip: throwing case getter refuses generic.
  assert.throws(() => buildAgreementReport(
    results.map((r, i) => (i ? r : getter('case', { ...r }))) as never),
  (err: unknown) => err instanceof Error
    && !err.message.includes(PHONE));

  const good = {
    basis: 'deterministic golden-set fixtures',
    caseId: 'boundary-pass', caseCount: 20,
  };
  assert.notEqual((await strictGoldenSetPlan(good)).verdict, 'block');
  for (const basis of BENIGN) {
    assert.notEqual(
      (await strictGoldenSetPlan({ ...good, basis })).verdict, 'block', basis);
  }
  for (const bad of [
    ...BAD.map((basis) => ({ ...good, basis })),
    { ...good, caseId: 'secret_hunter2 drains cash' },
    { ...good, caseCount: 9999 },
    getter('basis', { ...good }),
  ]) {
    const r = await strictGoldenSetPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch111 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH111_OWNER_FIXES.length, 4);
  assert.match(BATCH111_OWNER_FIXES[0], /^1\. src\/lib\/uploadReel/);
  assert.match(BATCH111_OWNER_FIXES[1], /^2\. src\/lib\/editPlan/);
  assert.match(BATCH111_OWNER_FIXES[2], /^3\. src\/lib\/runAssetReferences/);
  assert.match(BATCH111_OWNER_FIXES[3], /^4\. src\/lib\/goldenSet/);
  assert.deepEqual(BATCH111_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'fishing-cat-paw-dip-reveal',
    'marbled-cat-tail-curl-reveal',
    'flat-headed-cat-stream-step-reveal',
    'andean-cat-rock-perch-reveal',
  ]);
  for (const s of BATCH111_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
