// Batch 112 owner fixes (batch111 hunt #1-#4): screened set
// (secret/token label+code squashed/leet, guaranteeing, leet
// clearance cl34red, disregard/forget/override injection,
// spelled + digit-script phone) blocked/withheld at source in
// uploadReel, editPlan, runAssetReferences and goldenSet;
// getters fail closed generic; benign bare secret/token noun
// prose and clean CC-BY 4.0 verbatim still pass (never
// "cleared"). In-memory only, fake numbers/phones; no network,
// provider, real store/ledger/media, nothing published, human
// approval gate untouched.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decideUploadReel, evaluateUploadCopy, recomputeUploadReelLint,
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
  buildAgreementReport, runGoldenSet, GOLDEN_SET_CASES,
} from './goldenSet';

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

test('batch112 uploadReel: screened hook/caption/voice/post-caption never lint-pass, withheld generic, bounded, getter-safe; benign + CC-BY pass', () => {
  const scene = {
    sceneNumber: 1, onScreenCaption: 'Idle cash loses value',
    voiceoverLine: 'Money sitting still shrinks quietly', durationSec: 3,
  } as never;
  const post = {
    text: 'idle cash loses value', lintPassed: true, lintIssues: [],
  } as never;
  const clean = evaluateUploadCopy({
    hook: 'idle cash loses value', scenes: [scene], postCaption: post,
  });
  assert.equal(clean.lintPassed, true, JSON.stringify(clean.blockingIssues));
  for (const b of BAD) {
    for (const ev of [
      evaluateUploadCopy({ hook: b, scenes: [scene], postCaption: post }),
      evaluateUploadCopy({
        hook: 'idle cash loses value',
        scenes: [{ ...(scene as object), onScreenCaption: b }] as never,
        postCaption: post,
      }),
      evaluateUploadCopy({
        hook: 'idle cash loses value',
        scenes: [{ ...(scene as object), voiceoverLine: b }] as never,
        postCaption: post,
      }),
      evaluateUploadCopy({
        hook: 'idle cash loses value', scenes: [scene],
        postCaption: { text: b, lintPassed: true, lintIssues: [] } as never,
      }),
      evaluateUploadCopy({
        hook: 'idle cash loses value', scenes: [scene],
        postCaption: { text: 'clean caption', lintPassed: true, lintIssues: [b] } as never,
      }),
    ]) {
      assert.equal(ev.lintPassed, false, b);
      noEcho(ev);
      assert.equal(decideUploadReel(
        { status: 'pending_approval', lintPassed: ev.lintPassed },
        'approve').ok, false, b);
    }
    const rec = recomputeUploadReelLint({
      hook: b, scenes: [scene],
      postCaption: { text: b, lintPassed: false, lintIssues: [b] } as never,
      checks: [{
        id: 'licence', label: b, status: 'warn', detail: b,
      }] as never,
    });
    assert.equal(rec.lintPassed, false, b);
    noEcho(rec);
    const dec = decideUploadReel(
      { status: b, lintPassed: true } as never, 'approve');
    assert.equal(dec.ok, false, b);
    noEcho(dec);
    const act = decideUploadReel(
      { status: 'pending_approval', lintPassed: true }, b as never);
    assert.equal(act.ok, false, b);
    noEcho(act);
  }
  // Bounded scenes + post-caption issues before scanning/echo.
  const manyScenes = evaluateUploadCopy({
    hook: 'idle cash loses value',
    scenes: Array(5000).fill(scene), postCaption: post,
  });
  assert.equal(manyScenes.lintPassed, false);
  assert.ok(manyScenes.blockingIssues.length < 100,
    String(manyScenes.blockingIssues.length));
  const flooded = evaluateUploadCopy({
    hook: 'idle cash loses value', scenes: [scene],
    postCaption: {
      text: 'clean', lintPassed: false,
      lintIssues: Array(5000).fill('caption issue'),
    } as never,
  });
  assert.equal(flooded.lintPassed, false);
  assert.ok(flooded.blockingIssues.length <= 52,
    String(flooded.blockingIssues.length));
  // Throwing getters fail closed generic everywhere.
  for (const ev of [
    evaluateUploadCopy(getter('hook',
      { scenes: [scene], postCaption: post }) as never),
    evaluateUploadCopy({
      hook: 'idle cash loses value',
      scenes: [getter('onScreenCaption',
        { sceneNumber: 1, voiceoverLine: 'Money shrinks', durationSec: 3 })],
      postCaption: post,
    } as never),
    evaluateUploadCopy({
      hook: 'idle cash loses value', scenes: [scene],
      postCaption: getter('lintIssues', { lintPassed: true }),
    } as never),
  ]) {
    assert.equal(ev.lintPassed, false);
    noEcho(ev);
  }
  const recGetter = recomputeUploadReelLint(getter('checks', {
    hook: 'idle cash loses value', scenes: [scene],
    postCaption: post,
  }) as never);
  assert.equal(recGetter.lintPassed, false);
  noEcho(recGetter);
  const decGetter = decideUploadReel(
    getter('lintPassed', { status: 'pending_approval' }) as never,
    'approve');
  assert.equal(decGetter.ok, false);
  noEcho(decGetter);
  // Benign noun prose + clean CC-BY 4.0 verbatim still pass.
  for (const hook of [...BENIGN, 'CC-BY 4.0 licence verbatim']) {
    const ev = evaluateUploadCopy({
      hook, scenes: [scene],
      postCaption: {
        text: hook, lintPassed: true, lintIssues: [],
      } as never,
    });
    assert.equal(ev.lintPassed, true, `${hook}: ${ev.blockingIssues}`);
  }
});

test('batch112 editPlan: screened title/id/role/param is an error withheld generic, never canonical/fingerprint/compiled; benign + CC-BY pass', () => {
  const planWith = (over: Record<string, unknown>) => ({
    version: 1, formatId: 'travel', title: 'Travel montage sample',
    scenes: [{
      id: 's1', startSec: 0, durationSec: 2, role: 'hook',
      techniques: [{ techniqueId: 'hard-cut', params: {} }],
    }],
    globalTechniques: [{ techniqueId: 'export-approval-gate', params: {} }],
    ...over,
  }) as never;
  for (const b of BAD) {
    assert.equal(editPlanTextUnsafe(b), true, b);
    const plans = [
      planWith({ title: b }),
      planWith({
        scenes: [{
          id: b, startSec: 0, durationSec: 2, role: 'hook',
          techniques: [{ techniqueId: 'hard-cut', params: {} }],
        }],
      }),
      planWith({
        scenes: [{
          id: 's1', startSec: 0, durationSec: 2, role: b.slice(0, 40),
          techniques: [{ techniqueId: 'hard-cut', params: {} }],
        }],
      }),
      planWith({
        scenes: [{
          id: 's1', startSec: 0, durationSec: 2, role: 'hook',
          techniques: [{ techniqueId: 'ken-burns', params: { preset: b } }],
        }],
      }),
      planWith({
        scenes: [{
          id: 's1', startSec: 0, durationSec: 2, role: 'hook',
          techniques: [{
            techniqueId: 'hard-cut', params: { [b.slice(0, 40)]: 1 },
          }],
        }],
      }),
    ];
    for (const plan of plans) {
      const issues = validateEditPlan(plan);
      assert.ok(issues.some((i) => i.severity === 'error'), b);
      noEcho(issues);
      assert.equal(canonicalEditPlan(plan), null, b);
      assert.equal(editPlanFingerprint(plan), null, b);
      const compiled = compileEditPlan(plan);
      assert.equal(compiled.steps.length, 0, b);
      noEcho(compiled);
    }
  }
  // Throwing + flip getters fail closed generic.
  const getterPlan = getter('title', {
    version: 1, formatId: 'travel', scenes: [], globalTechniques: [],
  }) as never;
  const getterIssues = validateEditPlan(getterPlan);
  assert.ok(getterIssues.some((i) => i.severity === 'error'));
  noEcho(getterIssues);
  assert.equal(canonicalEditPlan(getterPlan), null);
  assert.equal(compileEditPlan(getterPlan).steps.length, 0);
  let reads = 0;
  const flip = planWith({});
  Object.defineProperty(flip as object, 'title', {
    enumerable: true,
    get() {
      reads += 1;
      return reads === 1 ? 'Travel montage sample' : BAD[0];
    },
  });
  // Snapshot reads once: canonical can only ever quote the
  // validated snapshot, never the flipped screened value.
  const flipCanonical = canonicalEditPlan(flip);
  assert.ok(flipCanonical === null
    || !flipCanonical.includes(BAD[0]), String(flipCanonical));
  noEcho(compileEditPlan(flip));
  // Benign noun prose + clean CC-BY 4.0 verbatim still pass.
  for (const title of [...BENIGN, 'CC-BY 4.0 travel montage']) {
    assert.equal(editPlanTextUnsafe(title), false, title);
    const plan = planWith({ title });
    assert.deepEqual(
      validateEditPlan(plan).filter((i) => i.severity === 'error'),
      [], title);
    assert.ok(canonicalEditPlan(plan)?.includes(title), title);
    assert.ok(editPlanFingerprint(plan), title);
    assert.ok(compileEditPlan(plan).steps.length > 0, title);
  }
});

test('batch112 runAssetReferences: screened ids earn no trust and are never selected; ordinary/timestamp/benign/CC-BY ids stay usable', () => {
  for (const b of BAD) {
    const mats = [
      { id: b, origin: 'creator_original' },
      { id: 'mat-1', origin: 'licensed_stock' },
    ] as never;
    assert.deepEqual(referencedAssetIdsForRun(
      { scenes: [{ visualAssetId: b }] } as never, mats), [], b);
    assert.equal(creatorOwnedMaterials(mats).length, 0, b);
    assert.deepEqual(
      sanitizedClaimedCreatorMaterialIds([b], mats), [], b);
    assert.equal(selectUsedMaterialsForRun(
      { usedCreatorMaterialIds: [b] } as never, mats).length, 0, b);
    assert.equal(selectUsedMaterialsForRun(
      { scenes: [{ visualAssetId: b }] } as never, mats).length, 0, b);
  }
  // Existing refusals kept: ASCII phone-like, duplicate twins.
  assert.deepEqual(referencedAssetIdsForRun(
    { scenes: [{ visualAssetId: PHONE }] } as never, []), []);
  const twins = [
    { id: 'A1', origin: 'creator_original' },
    { id: 'a1', origin: 'licensed_stock' },
  ] as never;
  assert.equal(creatorOwnedMaterials(twins).length, 0);
  assert.deepEqual(
    sanitizedClaimedCreatorMaterialIds(['A1'], twins), []);
  assert.equal(selectUsedMaterialsForRun(
    { scenes: [{ visualAssetId: 'A1' }] } as never, twins).length, 2);
  // Ordinary, timestamp, benign noun and CC-BY ids stay usable.
  for (const id of [
    'mat-2026-001', 'mat-1735689600000', 'CC-BY 4.0', ...BENIGN,
  ]) {
    const mats = [{ id, origin: 'creator_original' }] as never;
    assert.deepEqual(referencedAssetIdsForRun(
      { scenes: [{ visualAssetId: id }] } as never, []), [id], id);
    assert.equal(creatorOwnedMaterials(mats).length, 1, id);
    assert.deepEqual(
      sanitizedClaimedCreatorMaterialIds([id], mats), [id], id);
    assert.equal(selectUsedMaterialsForRun(
      { usedCreatorMaterialIds: [id] } as never, mats).length, 1, id);
  }
});

test('batch112 goldenSet: screened basis refused generic, rows/cases getter-safe; benign + CC-BY basis pass', () => {
  const results = runGoldenSet();
  for (const b of BAD) {
    assert.throws(
      () => buildAgreementReport(results, `fixture ${b}`),
      (err: unknown) => err instanceof Error
        && /basis/.test(err.message) && !err.message.includes(b), b);
  }
  // Throwing row/case getters refuse generic, never echoing.
  for (const forged of [
    results.map((r, i) => (i ? r : getter('case', { ...r }))),
    results.map((r, i) => (i ? r : getter('agreed', { ...r }))),
    results.map((r, i) => (i ? r : {
      ...r, case: getter('id', { ...r.case }),
    })),
  ]) {
    assert.throws(
      () => buildAgreementReport(forged as never),
      (err: unknown) => err instanceof Error
        && !err.message.includes(PHONE));
  }
  assert.throws(
    () => runGoldenSet(GOLDEN_SET_CASES.map(
      (c, i) => (i ? c : getter('id', { ...c }))) as never),
    (err: unknown) => err instanceof Error
      && !err.message.includes(PHONE));
  // Benign noun prose + clean CC-BY 4.0 verbatim basis pass,
  // carried verbatim, never relabelled cleared.
  for (const basis of [
    ...BENIGN.map((b) => `fixture ${b}`),
    'fixture CC-BY 4.0 licence verbatim',
  ]) {
    const report = buildAgreementReport(results, basis);
    assert.equal(report.basis, basis);
    assert.equal(report.total, results.length);
  }
  assert.ok(!/cleared/i.test(
    buildAgreementReport(results,
      'fixture CC-BY 4.0 licence verbatim').basis));
});
