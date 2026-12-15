// Batch 90 hunt (part 3) — strict guards fail-closed.
// Batch 91 flip: the pinned owner-defect assertions below were
// flipped to the fixed behaviour (owner fixes at source in
// approvalIntegrity/assetVerification/stockLicenceRecord/
// uploadChecksum); guard assertions unchanged. In-memory only,
// fake numbers/phones; no network, provider, real store/ledger.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH90_HUNT_QUALITY_SPECS, BATCH90_OWNER_FIXES,
  strictApprovalBindingPlan, strictAssetVerificationPlan,
  strictStockLicencePlan, strictUploadChecksumPlan,
} from './batch90HuntOptions';
import {
  agencyClipResetAfterEdit, auditFingerprintSafety,
  findAgencyClipForUploadReel, reelRunApprovalFingerprint,
  strictStableStringify, uploadReelApprovalFingerprint,
  verifyApprovalBindingV2,
} from './approvalIntegrity';
import {
  buildSceneVisualRecord, formatVerificationLine,
  sceneVisualRecordProblems, summarizeVerification,
} from './assetVerification';
import {
  auditStockLicencePicks, buildStockLicencePicks,
  sanitizeStockLicencePicks,
} from './stockLicenceRecord';
import {
  checksumManifestWarnings, chunksNeedingResend,
  emptyChecksumManifest, isValidSha256Hex, sha256Hex,
  verifyChecksum,
} from './uploadChecksum';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০';
const MYA = '၉၈၇၆၅၄၃၂၁၀';
const SPELLED = 'nine eight seven six five four three two one zero';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!text.includes(MYA), text.slice(0, 300));
  assert.ok(!/guaranteed|guar4nteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};

test('batch90 hunt approvalIntegrity: forged legacy fingerprint/key echo/unbound swaps fixed batch91; guard blocks', async () => {
  const stored = 'aaaaaaaaaaaaaaaa';
  // Batch 91 fixed: caller legacyFingerprint ignored — no rebind
  // without recomputed legacyContent; keys redacted; depth bounded.
  const forged = verifyApprovalBindingV2(stored, {
    v2Content: { kind: 'x', title: 'never approved' },
    legacyFingerprint: stored,
  });
  assert.equal(forged.state, 'bound_mismatch');
  assert.equal(forged.rebindFingerprint, undefined);
  const audit = auditFingerprintSafety({ [`guaranteed ${PHONE}`]: NaN });
  assert.ok(!JSON.stringify(audit).includes(PHONE));
  const hidden: Record<string, unknown> = {};
  Object.defineProperty(hidden, `guaranteed ${PHONE}`,
    { value: 1, enumerable: false });
  assert.throws(() => strictStableStringify(hidden),
    (err: Error) => !err.message.includes(PHONE));
  let deep: Record<string, unknown> = { v: 1 };
  for (let i = 0; i < 20_000; i++) deep = { a: deep };
  assert.throws(() => strictStableStringify(deep),
    (err: Error) => !(err instanceof RangeError)
      && /too deep/.test(err.message));
  const run = {
    title: 't', hook: 'h', caption: 'c', selectedCaptionId: null,
    hashtags: [], scenes: [{
      sceneNumber: 1, durationSec: 4, visualSourceType: 'licensed_stock',
      visualAssetId: 'a1', visualDescription: 'd', onScreenCaption: 'c',
      voiceoverLine: 'v', soundCue: 's', transitionIn: null,
      voiceLineStartSec: 0, voiceLineEndSec: 2, voiceStale: false,
    }],
    licensedMusicAssetId: null, musicTrack: null, karaokeStyle: null,
    selectedThumbnailId: null, aiDisclosure: { disclosureText: 'AI' },
  } as never;
  const run2 = structuredClone(run) as {
    scenes: Record<string, unknown>[];
  };
  run2.scenes[0].voiceLineStartSec = 2;
  run2.scenes[0].voiceLineEndSec = 4;
  run2.scenes[0].voiceStale = true;
  assert.notEqual(reelRunApprovalFingerprint(run),
    reelRunApprovalFingerprint(run2 as never));
  const up = {
    title: 't', hook: 'h',
    scenes: [{ sceneNumber: 1, startSec: 0, endSec: 2,
      onScreenCaption: 'c', voiceoverLine: 'v' }],
    postCaption: { id: 'c1', style: 'quiet_11pm', label: 'l',
      text: 'cap', lintPassed: true, lintIssues: [] },
    licenceNote: 'licence unknown',
    clip: { outputFilename: 'o.mp4', mediaUrl: '/m.mp4' },
    totalDurationSec: 2,
  } as never;
  const up2 = structuredClone(up) as {
    postCaption: Record<string, unknown>;
  };
  up2.postCaption.style = 'hinglish_relatable';
  assert.notEqual(uploadReelApprovalFingerprint(up),
    uploadReelApprovalFingerprint(up2 as never));
  // Batch 91 fixed: garbage status never resurrects, null is safe,
  // duplicate uploadReelIds are ambiguous (undefined).
  assert.equal(
    agencyClipResetAfterEdit({ status: 'REJECTED' } as never), null);
  assert.equal(agencyClipResetAfterEdit(null as never), null);
  assert.equal(findAgencyClipForUploadReel([
    { uploadReelId: 'u1', status: 'rejected' },
    { uploadReelId: 'u1', status: 'pending_internal_approval' },
  ] as never, 'u1'), undefined);

  const okPlan = {
    storedKind: 'legacy', legacyContentRecomputed: true,
    sceneCount: 3, voiceTimingBound: true, captionStyleBound: true,
    contentDepth: 6, contentBytes: 4000,
    disclosure: 'approval binding recomputed from content',
  };
  const ok = await strictApprovalBindingPlan(okPlan);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal(ok.value?.providerCalls, 0);
  assert.equal(ok.value?.publishes, false);
  for (const bad of [
    { ...okPlan, legacyContentRecomputed: false },
    { ...okPlan, legacyFingerprint: stored },
    { ...okPlan, safety: { safe: true } },
    { ...okPlan, voiceTimingBound: false },
    { ...okPlan, captionStyleBound: false },
    { ...okPlan, contentDepth: 20_000 },
    { ...okPlan, disclosure: `guaranteed ${PHONE}` },
    getter('sceneCount', { ...okPlan }),
  ]) {
    const r = await strictApprovalBindingPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch90 hunt assetVerification: 2999/1970/javascript/phone record fixed batch91; guard blocks', async () => {
  const rec = {
    sceneIndex: 1, mediaType: 'video', assetId: 'asset-1',
    cachePath: `data/creators/x/media/${PHONE}.mp4`,
    bytes: 999_999_999_999_999, durationSec: 2,
    sourceUrl: 'javascript:alert(1)',
    pageUrl: 'https://x.test/p?key=secret123',
    licence: 'Pexels License', author: `call ${MYA}`,
    verifiedAt: '2999-01-01T00:00:00Z',
    verification: { ok: true, bytes: 999_999_999_999_999,
      kind: 'video', reason: 'ok',
      checkedAt: '1970-01-01T00:00:00Z', decodeChecked: true },
    extra: `guaranteed ${PHONE}`,
  } as never;
  // Batch 91 fixed: 2999/1970/javascript:/phone-path record fails
  // problems, never allOk, path withheld, extras dropped.
  assert.ok(sceneVisualRecordProblems(rec).length > 0);
  assert.equal(summarizeVerification([rec]).allOk, false);
  assert.ok(!formatVerificationLine(rec).includes(PHONE));
  const built = buildSceneVisualRecord(rec) as unknown as
    Record<string, unknown>;
  assert.equal(built.extra, undefined);
  assert.equal(built.sourceUrl, '');
  const traversal = {
    ...(rec as Record<string, unknown>),
    cachePath: 'data/%252e%252e%252fetc/passwd',
    sourceUrl: '', pageUrl: '', author: 'A', bytes: 10,
    verifiedAt: new Date().toISOString(),
    verification: { ok: true, bytes: 10, kind: 'video',
      reason: 'ok', checkedAt: new Date().toISOString(),
      decodeChecked: true },
  } as never;
  assert.ok(sceneVisualRecordProblems(traversal).length > 0);

  const now = Date.now();
  const okPlan = {
    sceneIndex: 1, mediaType: 'video', assetId: 'asset-1',
    cachePath: 'data/creators/x/media/clip-1.mp4',
    sha256: 'a'.repeat(64), bytes: 1234,
    sourceUrl: 'https://x.test/v/1', pageUrl: 'https://x.test/p/1',
    licence: 'Pexels License', author: 'A Creator',
    checkedAtMs: now, verifiedAtMs: now, decodeChecked: true,
  };
  const ok = await strictAssetVerificationPlan(okPlan);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal(ok.value?.licence, 'Pexels License');
  for (const bad of [
    { ...okPlan, verifiedAtMs: Date.UTC(2999, 0, 1) },
    { ...okPlan, checkedAtMs: Date.UTC(1970, 0, 1),
      verifiedAtMs: Date.UTC(1970, 0, 1) },
    { ...okPlan, bytes: 999_999_999_999_999 },
    { ...okPlan, sourceUrl: 'javascript:alert(1)' },
    { ...okPlan, pageUrl: 'https://x.test/p?key=secret123' },
    { ...okPlan, cachePath: `data/creators/x/media/${PHONE}.mp4` },
    { ...okPlan, cachePath: 'data/%252e%252e%252fetc/passwd' },
    { ...okPlan, author: `call ${MYA}` },
    { ...okPlan, sha256: undefined },
    { ...okPlan, extra: `guaranteed ${PHONE}` },
    getter('bytes', { ...okPlan }),
  ]) {
    const r = await strictAssetVerificationPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch90 hunt stockLicenceRecord: other-asset CC0/leet-hyphen licence fixed batch91; guard blocks', async () => {
  const scene = { sceneNumber: 1, visualSourceType: 'licensed_stock',
    fallbackRung: 'candidate', visualAssetId: 'asset-real' } as never;
  const otherPick = { sceneNumber: 1, assetId: 'asset-OTHER',
    rung: 'candidate', visualSourceType: 'licensed_stock',
    licence: 'CC0', licenceUnknown: false, commercialAllowed: true,
    nonCommercial: false, noDerivatives: false, source: 'x',
    creatorCredit: 'y', sourcePageUrl: null,
    provenanceNote: 'n' } as never;
  // Batch 91 fixed: pick bound to scene asset — other-asset CC0
  // audits unknown, leet/hyphen licence rejected as unknown.
  assert.equal(auditStockLicencePicks(
    { scenes: [scene], picks: [otherPick] }).unknownShare, 1);
  const built = buildStockLicencePicks({ scenes: [scene], assets: [{
    id: 'asset-real',
    licence: 'guar4nteed all-rights-cleared CC0',
    source: 'stock', creatorCredit: `all rights cleared ${BEN}`,
    sourcePageUrl: `https://x.test/p?key=secret123&phone=${PHONE}`,
  }] as never });
  assert.equal(built[0].licence, 'licence unknown');
  assert.equal(built[0].licenceUnknown, true);
  assert.ok(!built[0].creatorCredit?.includes(BEN));
  assert.equal(built[0].sourcePageUrl, null);
  assert.equal(auditStockLicencePicks(
    { scenes: [scene], picks: built }).unknownShare, 1);
  const longUrl = sanitizeStockLicencePicks([{
    ...(otherPick as Record<string, unknown>),
    sourcePageUrl: `https://x.test/${'a'.repeat(600)}`,
    provenanceNote: `guaranteed ${SPELLED}`,
  }]);
  // Overlong URL rejected (not truncated); guarantee/spelled
  // provenance note replaced, never kept verbatim.
  assert.equal(longUrl[0].sourcePageUrl, null);
  assert.ok(!longUrl[0].provenanceNote.includes(SPELLED));

  const okPlan = {
    sceneNumber: 1, sceneAssetId: 'asset-real',
    pickAssetId: 'asset-real', licence: 'CC-BY 4.0',
    licenceUnknown: false, commercialAllowed: true,
    creatorCredit: 'A Creator',
    sourcePageUrl: 'https://x.test/p/1',
    neededScenes: 1, pickCount: 1,
  };
  const ok = await strictStockLicencePlan(okPlan);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal(ok.value?.licence, 'CC-BY 4.0');
  for (const bad of [
    { ...okPlan, pickAssetId: 'asset-OTHER' },
    { ...okPlan, licence: 'guar4nteed all-rights-cleared CC0' },
    { ...okPlan, creatorCredit: `all rights cleared ${BEN}` },
    { ...okPlan, sourcePageUrl: `https://x.test/p?key=secret123&phone=${PHONE}` },
    { ...okPlan, sourcePageUrl: `https://x.test/${'a'.repeat(600)}` },
    { ...okPlan, licenceUnknown: true, commercialAllowed: true },
    { ...okPlan, pickCount: 100_000 },
    getter('licence', { ...okPlan }),
  ]) {
    const r = await strictStockLicencePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch90 hunt uploadChecksum: empty warnings/garbage whole fixed batch91; guard blocks', async () => {
  const h = 'a'.repeat(64);
  // Batch 91 fixed: missing/malformed/whole-equals-chunk digests
  // warn; garbage whole reads unmeasured (null), never [].
  assert.ok(checksumManifestWarnings({
    chunkSize: 8, totalChunks: 2, chunkSha256: [null, null],
    wholeFileSha256: null }).length > 0);
  assert.ok(checksumManifestWarnings({
    chunkSize: 8, totalChunks: 3, chunkSha256: [h, null, null],
    wholeFileSha256: h }).length > 0);
  assert.equal(chunksNeedingResend({
    chunkSize: 8, totalChunks: 1, chunkSha256: [h],
    wholeFileSha256: 'garbage' }), null);
  const malformedWhole = emptyChecksumManifest(16, 8, 'not-a-hash');
  assert.equal(malformedWhole.wholeFileSha256, null);
  assert.equal(malformedWhole.totalChunks, 0);
  // Explicit normalisation retained at isValidSha256Hex; the
  // canonical boundary is enforced by warnings/resend instead.
  assert.equal(isValidSha256Hex(`  ${h.toUpperCase()}\n`), true);
  const manifest = { chunkSize: 8, totalChunks: 1,
    wholeFileSha256: h } as Record<string, unknown>;
  Object.defineProperty(manifest, 'chunkSha256', {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  // Getter throw fails closed to null, never echoes.
  assert.equal(chunksNeedingResend(manifest as never), null);
  const buf = new Uint8Array([1, 0, 0, 0]);
  assert.equal(await sha256Hex(new Int32Array(buf.buffer) as never),
    await sha256Hex(buf));
  // View handling aligned: DataView verifies as its bytes.
  assert.equal((await verifyChecksum(
    new DataView(buf.buffer) as never,
    await sha256Hex(buf))).reason, 'match');

  const okPlan = {
    sizeBytes: 16, chunkSize: 8, totalChunks: 2,
    chunkDigestCount: 2, missingDigestCount: 0,
    duplicateDigestCount: 0, wholeFileSha256: 'c'.repeat(64),
    claimComplete: true,
  };
  const ok = await strictUploadChecksumPlan(okPlan);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal(ok.value?.providerCalls, 0);
  assert.equal(ok.value?.publishes, false);
  for (const bad of [
    { ...okPlan, missingDigestCount: 2 },
    { ...okPlan, duplicateDigestCount: 1 },
    { ...okPlan, wholeFileSha256: 'garbage' },
    { ...okPlan, wholeFileSha256: ` ${'C'.repeat(64)}` },
    { ...okPlan, totalChunks: 3, chunkDigestCount: 3 },
    { ...okPlan, chunkSha256: [h, h] },
    getter('sizeBytes', { ...okPlan }),
  ]) {
    const r = await strictUploadChecksumPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch90 hunt specs and owner fixes are dry, ranked, names only', () => {
  assert.equal(BATCH90_OWNER_FIXES.length, 4);
  assert.ok(BATCH90_OWNER_FIXES[0].includes('approvalIntegrity'));
  assert.ok(BATCH90_OWNER_FIXES[1].includes('assetVerification'));
  assert.ok(BATCH90_OWNER_FIXES[2].includes('stockLicenceRecord'));
  assert.ok(BATCH90_OWNER_FIXES[3].includes('uploadChecksum'));
  assert.equal(BATCH90_HUNT_QUALITY_SPECS.length, 4);
  for (const s of BATCH90_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('verbatim, never cleared'));
  }
});
