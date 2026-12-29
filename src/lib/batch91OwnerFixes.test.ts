// Batch 91 part 1 — owner fixes for batch90 hunt items 1-4:
// approvalIntegrity, assetVerification, stockLicenceRecord,
// uploadChecksum. In-memory only, fake numbers/phones; no
// network/provider/real store/ledger/media, nothing published,
// human approval gate untouched, licence verbatim never cleared.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  agencyClipResetAfterEdit, auditFingerprintSafety,
  contentFingerprint, findAgencyClipForUploadReel,
  reelRunApprovalFingerprint, strictContentFingerprint,
  uploadReelApprovalFingerprint, verifyApprovalBindingV2,
  verifyReelRunApprovalBinding, verifyUploadReelApprovalBinding,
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
  emptyChecksumManifest, manifestComplete, sha256Hex,
  verifyChecksum,
} from './uploadChecksum';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০';
const MYA = '၉၈၇၆၅၄၃၂၁၀';
const SPELLED = 'nine eight seven six five four three two one zero';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!text.includes(MYA), text.slice(0, 300));
  assert.ok(!/guaranteed|guar4nteed/i.test(text), text.slice(0, 300));
};
const NOW = new Date().toISOString();

test('batch91 approval: legacy rebind only from recomputed legacyContent', () => {
  const legacyContent = { kind: 'reel_run', title: 'approved' };
  const stored = contentFingerprint(legacyContent);
  const legit = verifyApprovalBindingV2(stored, {
    v2Content: { kind: 'reel_run_v2', title: 'approved' },
    legacyContent,
  });
  assert.equal(legit.state, 'bound_match_legacy_rebind');
  assert.ok(legit.rebindFingerprint);
  // Forged caller fingerprint + different content: mismatch.
  const forged = verifyApprovalBindingV2(stored, {
    v2Content: { kind: 'reel_run_v2', title: 'never approved' },
    legacyFingerprint: stored,
  });
  assert.equal(forged.state, 'bound_mismatch');
  // Caller safety paths are redacted, never echoed.
  const echoed = verifyApprovalBindingV2(undefined, {
    v2Content: { kind: 'x' },
    safety: {
      safe: false,
      unsafePaths: [`$.guaranteed ${PHONE} (undefined)`],
      corruptPaths: [],
    },
  });
  assert.equal(echoed.state, 'legacy_unsafe');
  noEcho(echoed);
  // Throwing getter input fails closed, no echo.
  const evil: Record<string, unknown> = {};
  Object.defineProperty(evil, 'v2Content', {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  const unreadable = verifyApprovalBindingV2(stored, evil as never);
  assert.equal(unreadable.state, 'bound_mismatch');
  noEcho(unreadable);
  // Deep audit reads corrupt, not RangeError.
  let deep: Record<string, unknown> = { v: NaN };
  for (let i = 0; i < 5000; i++) deep = { a: deep };
  const audit = auditFingerprintSafety(deep);
  assert.equal(audit.safe, false);
  assert.ok(audit.corruptPaths.length > 0);
});

const reelRun = () => ({
  title: 't', hook: 'h', caption: 'c', selectedCaptionId: null,
  hashtags: [], scenes: [{
    sceneNumber: 1, durationSec: 4, visualSourceType: 'licensed_stock',
    visualAssetId: 'a1', visualDescription: 'd', onScreenCaption: 'c',
    voiceoverLine: 'v', soundCue: 's', transitionIn: null,
    voiceLineStartSec: 0, voiceLineEndSec: 2, voiceStale: false,
  }],
  licensedMusicAssetId: null, musicTrack: null, karaokeStyle: null,
  selectedThumbnailId: null, aiDisclosure: { disclosureText: 'AI' },
}) as never;

test('batch91 approval: voice timing/stale bound; prior v2 rebinds once', () => {
  const run = reelRun();
  const retimed = structuredClone(run) as { scenes: Record<string, unknown>[] };
  retimed.scenes[0].voiceLineStartSec = 1;
  assert.notEqual(reelRunApprovalFingerprint(run),
    reelRunApprovalFingerprint(retimed as never));
  const stale = structuredClone(run) as { scenes: Record<string, unknown>[] };
  stale.scenes[0].voiceStale = true;
  assert.notEqual(reelRunApprovalFingerprint(run),
    reelRunApprovalFingerprint(stale as never));
  // Stored pre-batch91 v2 fingerprint (no voice fields) dual-
  // verifies once and rebinds to the fuller current v2.
  const priorContent = {
    kind: 'reel_run_v2', title: 't', hook: 'h', caption: 'c',
    selectedCaptionId: null, hashtags: [],
    scenes: [{
      sceneNumber: 1, durationSec: 4,
      visualSourceType: 'licensed_stock', visualAssetId: 'a1',
      visualDescription: 'd', onScreenCaption: 'c',
      voiceoverLine: 'v', soundCue: 's', captionAnimation: null,
      transitionIn: null,
    }],
    licensedMusicAssetId: null, musicTrack: null, karaokeStyle: null,
    selectedThumbnailId: null, disclosureText: 'AI',
  };
  const storedPrior = strictContentFingerprint(priorContent);
  const migrated = verifyReelRunApprovalBinding(run, storedPrior);
  assert.equal(migrated.state, 'bound_match_legacy_rebind');
  assert.equal(migrated.rebindFingerprint, reelRunApprovalFingerprint(run));
  // After rebind, a voice swap is a mismatch.
  assert.equal(verifyReelRunApprovalBinding(
    retimed as never, migrated.rebindFingerprint).state, 'bound_mismatch');
});

const uploadReel = () => ({
  title: 't', hook: 'h',
  scenes: [{ sceneNumber: 1, startSec: 0, endSec: 2,
    onScreenCaption: 'c', voiceoverLine: 'v' }],
  postCaption: { id: 'c1', style: 'quiet_11pm', label: 'l',
    text: 'cap', lintPassed: true, lintIssues: [] },
  licenceNote: 'licence unknown',
  clip: { outputFilename: 'o.mp4', mediaUrl: '/m.mp4' },
  totalDurationSec: 2,
}) as never;

test('batch91 approval: caption style/id bound; prior v2 rebinds once', () => {
  const up = uploadReel();
  const swapped = structuredClone(up) as { postCaption: Record<string, unknown> };
  swapped.postCaption.id = 'c2';
  assert.notEqual(uploadReelApprovalFingerprint(up),
    uploadReelApprovalFingerprint(swapped as never));
  const priorContent = {
    kind: 'upload_reel_v2', title: 't', hook: 'h',
    scenes: [{ sceneNumber: 1, startSec: 0, endSec: 2,
      onScreenCaption: 'c', voiceoverLine: 'v' }],
    postCaptionText: 'cap', licenceNote: 'licence unknown',
    clipOutputFilename: 'o.mp4', clipMediaUrl: '/m.mp4',
    totalDurationSec: 2,
  };
  const migrated = verifyUploadReelApprovalBinding(
    up, strictContentFingerprint(priorContent));
  assert.equal(migrated.state, 'bound_match_legacy_rebind');
  assert.equal(migrated.rebindFingerprint, uploadReelApprovalFingerprint(up));
});

test('batch91 approval: exact agency status + duplicate ambiguity', () => {
  assert.equal(agencyClipResetAfterEdit(
    { status: 'approved' } as never)?.status, 'pending_internal_approval');
  assert.equal(agencyClipResetAfterEdit({ status: 'rejected' } as never), null);
  assert.equal(agencyClipResetAfterEdit({ status: 'REJECTED' } as never), null);
  assert.equal(agencyClipResetAfterEdit({} as never), null);
  const one = [{ uploadReelId: 'u1', status: 'approved' }] as never[];
  assert.equal(findAgencyClipForUploadReel(one as never, 'u1')?.status, 'approved');
  assert.equal(findAgencyClipForUploadReel([
    { uploadReelId: 'u1', status: 'approved' },
    { uploadReelId: 'u1', status: 'approved' },
  ] as never, 'u1'), undefined);
});

const goodRecord = () => ({
  sceneIndex: 1, mediaType: 'video', assetId: 'asset-1',
  cachePath: 'data/creators/x/media/1735689600000-clip.mp4',
  sha256: 'a'.repeat(64), bytes: 1234, durationSec: 2,
  sourceUrl: 'https://videos.example.test/video-files/987654321/1.mp4',
  pageUrl: 'https://example.test/p/1',
  licence: 'Pexels License', author: 'A Creator', verifiedAt: NOW,
  verification: { ok: true, bytes: 1234, kind: 'video', reason: 'ok',
    checkedAt: NOW, decodeChecked: true },
});

test('batch91 asset: legit record verifies; clock/url/byte defects fail', () => {
  assert.deepEqual(sceneVisualRecordProblems(goodRecord()), []);
  assert.equal(summarizeVerification([goodRecord() as never]).allOk, true);
  // Local media sourceUrl form stays legitimate.
  assert.deepEqual(sceneVisualRecordProblems({
    ...goodRecord(), sourceUrl: '/api/creators/x/media/clip.mp4',
  }), []);
  for (const bad of [
    { ...goodRecord(), verifiedAt: '2999-01-01T00:00:00Z' },
    { ...goodRecord(), verifiedAt: '' },
    { ...goodRecord(), verifiedAt: new Date(Date.now() - 86_400_000).toISOString() },
    { ...goodRecord(), verification: { ...goodRecord().verification,
      checkedAt: '1970-01-01T00:00:00Z' } },
    { ...goodRecord(), bytes: 999_999_999_999_999,
      verification: { ...goodRecord().verification, bytes: 999_999_999_999_999 } },
    { ...goodRecord(), sourceUrl: 'javascript:alert(1)' },
    { ...goodRecord(), sourceUrl: 'http://example.test/v' },
    { ...goodRecord(), pageUrl: 'https://example.test/p?key=secret123' },
    { ...goodRecord(), pageUrl: `https://example.test/p?phone=${PHONE}` },
    { ...goodRecord(), cachePath: `data/creators/x/media/${PHONE}.mp4` },
    { ...goodRecord(), cachePath: 'data/%252e%252e%252fetc/passwd' },
    { ...goodRecord(), author: `call ${MYA}` },
    { ...goodRecord(), author: `call ${SPELLED}` },
    { ...goodRecord(), sha256: ` ${'A'.repeat(64)}` },
  ]) {
    const problems = sceneVisualRecordProblems(bad);
    assert.ok(problems.length > 0, JSON.stringify(bad).slice(0, 120));
    noEcho(problems);
    assert.equal(summarizeVerification([bad as never]).allOk, false);
  }
});

test('batch91 asset: build drops extras, withholds tainted fields', () => {
  const built = buildSceneVisualRecord({
    ...goodRecord(),
    sourceUrl: 'javascript:alert(1)',
    cachePath: `data/x/${PHONE}.mp4`,
    extra: `guaranteed ${PHONE}`,
  } as never) as unknown as Record<string, unknown>;
  assert.equal(built.extra, undefined);
  assert.equal(built.sourceUrl, '');
  assert.equal(built.cachePath, '');
  assert.equal((built.verification as { ok: boolean }).ok, false);
  assert.equal(built.verifiedAt, '');
  noEcho(built);
  const good = buildSceneVisualRecord(goodRecord() as never);
  assert.equal(good.verification.ok, true);
  assert.equal(good.verifiedAt, NOW);
  assert.equal(good.licence, 'Pexels License'); // verbatim, never cleared
  assert.ok(formatVerificationLine(good).includes('verified'));
  // Getter input never throws/echoes.
  const evil: Record<string, unknown> = { ...goodRecord() };
  Object.defineProperty(evil, 'cachePath', {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  assert.ok(sceneVisualRecordProblems(evil).length > 0);
  noEcho(formatVerificationLine(evil as never));
});

const stockScene = {
  sceneNumber: 1, visualSourceType: 'licensed_stock',
  fallbackRung: 'candidate', visualAssetId: 'asset-real',
} as never;
const stockPick = (over: Record<string, unknown> = {}) => ({
  sceneNumber: 1, assetId: 'asset-real', rung: 'candidate',
  visualSourceType: 'licensed_stock', licence: 'CC0',
  licenceUnknown: false, commercialAllowed: true,
  nonCommercial: false, noDerivatives: false, source: 'x',
  creatorCredit: 'y', sourcePageUrl: null, provenanceNote: 'n',
  ...over,
}) as never;

test('batch91 stock: pick bound to scene asset/rung/source', () => {
  assert.equal(auditStockLicencePicks(
    { scenes: [stockScene], picks: [stockPick()] }).unknownShare, 0);
  for (const pick of [
    stockPick({ assetId: 'asset-OTHER' }),
    stockPick({ assetId: null }),
    stockPick({ rung: 'youtube' }),
    stockPick({ visualSourceType: 'third_party_reference' }),
    stockPick({ licence: 'guar4nteed all-rights-cleared CC0' }),
    stockPick({ licence: `CC0 call ${BEN}` }),
  ]) {
    const audit = auditStockLicencePicks(
      { scenes: [stockScene], picks: [pick] });
    assert.equal(audit.unknownShare, 1);
    noEcho(audit);
  }
});

test('batch91 stock: build/sanitize screening, licence verbatim when clean', () => {
  const built = buildStockLicencePicks({
    scenes: [stockScene],
    assets: [{
      id: 'asset-real', licence: 'CC-BY 4.0', source: 'stock',
      creatorCredit: 'A Creator',
      sourcePageUrl: 'https://example.test/p/1',
    }] as never,
  });
  assert.equal(built[0].licence, 'CC-BY 4.0'); // verbatim, never cleared
  assert.equal(built[0].licenceUnknown, false);
  assert.equal(auditStockLicencePicks(
    { scenes: [stockScene], picks: built }).unknownShare, 0);
  const tainted = buildStockLicencePicks({
    scenes: [stockScene],
    assets: [{
      id: 'asset-real',
      licence: 'guar4nteed all-rights-cleared CC0',
      source: `guaranteed ${PHONE}`,
      creatorCredit: `all rights cleared ${BEN}`,
      sourcePageUrl: `https://example.test/p?key=secret123&phone=${PHONE}`,
    }] as never,
  });
  assert.equal(tainted[0].licence, 'licence unknown');
  assert.equal(tainted[0].licenceUnknown, true);
  assert.equal(tainted[0].commercialAllowed, false);
  assert.equal(tainted[0].source, null);
  assert.equal(tainted[0].creatorCredit, null);
  assert.equal(tainted[0].sourcePageUrl, null);
  noEcho(tainted);
  const sanitized = sanitizeStockLicencePicks([{
    ...(stockPick() as Record<string, unknown>),
    sourcePageUrl: `https://example.test/${'a'.repeat(600)}`,
    provenanceNote: `guaranteed ${SPELLED}`,
    creatorCredit: `call ${MYA}`,
  }]);
  assert.equal(sanitized[0].sourcePageUrl, null);
  assert.ok(!sanitized[0].provenanceNote.includes(SPELLED));
  assert.equal(sanitized[0].creatorCredit, null);
  noEcho(sanitized);
});

test('batch91 checksum: warnings disclose every gap, clean manifest silent', () => {
  const a = 'a'.repeat(64); const b = 'b'.repeat(64); const c = 'c'.repeat(64);
  assert.deepEqual(checksumManifestWarnings({
    chunkSize: 8, totalChunks: 2, chunkSha256: [a, b],
    wholeFileSha256: c }), []);
  // Single-chunk whole == chunk is legitimate.
  assert.deepEqual(checksumManifestWarnings({
    chunkSize: 8, totalChunks: 1, chunkSha256: [a],
    wholeFileSha256: a }), []);
  for (const manifest of [
    { chunkSize: 8, totalChunks: 2, chunkSha256: [null, null],
      wholeFileSha256: null },
    { chunkSize: 8, totalChunks: 3, chunkSha256: [a, null, null],
      wholeFileSha256: a },
    { chunkSize: 8, totalChunks: 1, chunkSha256: ['garbage'],
      wholeFileSha256: 'garbage' },
    { chunkSize: 8, totalChunks: 1, chunkSha256: [a.toUpperCase()],
      wholeFileSha256: a },
  ]) {
    assert.ok(checksumManifestWarnings(manifest as never).length > 0);
  }
  assert.equal(manifestComplete({
    chunkSize: 8, totalChunks: 2, chunkSha256: [a, null],
    wholeFileSha256: c }, 16), false);
  assert.equal(manifestComplete({
    chunkSize: 8, totalChunks: 2, chunkSha256: [a, b],
    wholeFileSha256: c }, 16), true);
});

test('batch91 checksum: resend/build fail closed, views aligned', async () => {
  const a = 'a'.repeat(64);
  assert.deepEqual(chunksNeedingResend({
    chunkSize: 8, totalChunks: 2, chunkSha256: [a, null],
    wholeFileSha256: null }), [1]);
  assert.equal(chunksNeedingResend({
    chunkSize: 8, totalChunks: 1, chunkSha256: [a],
    wholeFileSha256: 'garbage' }), null);
  // Non-canonical chunk digest needs re-send/re-normalisation.
  assert.deepEqual(chunksNeedingResend({
    chunkSize: 8, totalChunks: 1, chunkSha256: [a.toUpperCase()],
    wholeFileSha256: 'b'.repeat(64) }), [0]);
  const malformed = emptyChecksumManifest(16, 8, 'not-a-hash');
  assert.equal(malformed.totalChunks, 0);
  assert.equal(manifestComplete(malformed, 16), false);
  // Valid whole digest normalises explicitly at build.
  assert.equal(emptyChecksumManifest(16, 8, a.toUpperCase())
    .wholeFileSha256, a);
  const buf = new Uint8Array([1, 2, 3, 4]);
  const digest = await sha256Hex(buf);
  assert.equal((await verifyChecksum(
    new DataView(buf.buffer) as never, digest)).ok, true);
  assert.equal((await verifyChecksum(
    new Int32Array(buf.buffer) as never, digest)).ok, true);
  assert.equal((await verifyChecksum(
    buf.buffer as never, digest)).ok, true);
});
