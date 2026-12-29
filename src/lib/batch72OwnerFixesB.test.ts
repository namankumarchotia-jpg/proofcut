// Batch 72 track B: source fixes for batch71 hunt owner items 5-7
// (uploadDigestRecord, knowledgeEvidence, beatSnappedRecut).
// In-memory, fake numbers; no ledger/store/data, no
// provider/network. Licence verbatim, approval gate on, nothing
// publishes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildUploadDigestRecord, sanitizeChunkDigests,
  sanitizeUploadDigestRecord, UPLOAD_DIGEST_MAX_TOTAL_CHUNKS,
  UPLOAD_DIGEST_RECORD_VERSION,
} from './uploadDigestRecord';
import {
  auditKnowledgeSampleSize, evidenceForEntry,
  KNOWLEDGE_MAX_KEYWORDS, parseKnowledgeSampleSize,
} from './knowledgeEvidence';
import {
  applyBeatSnappedRecut, beatRecutFingerprint,
  planBeatSnappedRecut,
} from './beatSnappedRecut';

const PHONE = '9876543210';
const H = 'a'.repeat(64);
const noPhone = (v: unknown): void => {
  assert.ok(!JSON.stringify(v)?.includes(PHONE));
};

test('batch72 uploadDigestRecord: phone identity withheld, clean verifies', () => {
  const clean = {
    uploadId: 'staged-1', filename: 'clip.mp4', sizeBytes: 8,
    totalChunks: 1, chunkSize: 8, chunkSha256: [H],
    expectedWholeFileSha256: H, assembledWholeFileSha256: H,
    chunksReverified: true,
  };
  assert.equal(buildUploadDigestRecord(clean).digestVerified, true);
  // Date-stamped filename (8-digit run) is not a phone.
  assert.equal(buildUploadDigestRecord({
    ...clean, filename: '2026-12-14-clip.mp4',
  }).digestVerified, true);
  for (const bad of [
    { ...clean, uploadId: PHONE },
    { ...clean, uploadId: `+91 ${PHONE}` },
    { ...clean, filename: `${PHONE}.mp4` },
    { ...clean, filename: '98765 43210.mp4' },
  ]) {
    const rec = buildUploadDigestRecord(bad);
    assert.equal(rec.digestVerified, false);
    noPhone(rec);
  }
  const stored = sanitizeUploadDigestRecord({
    version: UPLOAD_DIGEST_RECORD_VERSION, uploadId: PHONE,
    filename: 'clip.mp4', sizeBytes: 8, totalChunks: 1, chunkSize: 8,
    chunkSha256: [H], expectedWholeFileSha256: H,
    assembledWholeFileSha256: H, digestVerified: true,
    recordedAt: '2026-01-01T00:00:00Z',
  });
  assert.equal(stored, undefined);
});

test('batch72 uploadDigestRecord: corrupt shape/recordedAt normalised', () => {
  const base = {
    uploadId: 'staged-1', filename: 'clip.mp4', sizeBytes: 8,
    totalChunks: 1, chunkSize: 8, chunkSha256: [H],
    expectedWholeFileSha256: H, assembledWholeFileSha256: H,
    chunksReverified: true,
  };
  for (const bad of [
    { ...base, sizeBytes: NaN },
    { ...base, totalChunks: '1' },
    { ...base, chunkSize: Infinity },
    { ...base, sizeBytes: 'eight' },
  ]) {
    const rec = buildUploadDigestRecord(bad as never);
    assert.equal(rec.digestVerified, false);
    assert.deepEqual(
      [rec.sizeBytes, rec.totalChunks, rec.chunkSize], [0, 0, 0]);
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(rec)));
  }
  for (const recordedAt of ['garbage', '2999-01-01T00:00:00Z', 42]) {
    const rec = buildUploadDigestRecord({ ...base, recordedAt } as never);
    assert.equal(rec.digestVerified, false, String(recordedAt));
    assert.equal(rec.recordedAt, '1970-01-01T00:00:00.000Z');
  }
  // Getter input fails closed, never throws.
  const getter = Object.defineProperty({}, 'uploadId', {
    get() { throw new Error('boom'); },
  });
  const rec = buildUploadDigestRecord(getter as never);
  assert.equal(rec.digestVerified, false);
  assert.equal(rec.uploadId, '');
});

test('batch72 uploadDigestRecord: chunk allocation capped well below 1M', () => {
  assert.ok(UPLOAD_DIGEST_MAX_TOTAL_CHUNKS <= 10_000);
  assert.equal(sanitizeChunkDigests([], 1_000_000).length, 0);
  assert.equal(
    sanitizeChunkDigests([], UPLOAD_DIGEST_MAX_TOTAL_CHUNKS).length,
    UPLOAD_DIGEST_MAX_TOTAL_CHUNKS);
  assert.deepEqual(sanitizeChunkDigests([H], 1), [H]);
});

test('batch72 knowledgeEvidence: digit-script conflict blocks, clean n=3', () => {
  // The batch71 example: name n=3 vs Devanagari provenance.
  const conflict = auditKnowledgeSampleSize({
    name: 'hook rule (n=3)', keywords: ['n=3'],
    whereItComesFrom: 'measured across n=९९९९९ videos',
  });
  assert.equal(conflict.n, null);
  assert.ok(conflict.blocks.length > 0);
  assert.equal(evidenceForEntry({
    name: 'hook rule n=3',
    whereItComesFrom: 'measured across n=९ videos',
  }).strength, 'unmeasured');
  // Other scripts fold too (Bengali ৯, Thai ๙, fullwidth ９).
  for (const nine of ['৯', '๙', '９', '٩']) {
    assert.equal(parseKnowledgeSampleSize({
      name: 'hook rule (n=3)',
      whereItComesFrom: `measured across n=${nine} videos`,
    }), null, nine);
  }
  // Agreeing folded digits read clean.
  assert.equal(parseKnowledgeSampleSize({
    name: 'hook rule (n=३)', keywords: ['n=३'],
    whereItComesFrom: 'measured across n=३ videos',
  }), 3);
  assert.equal(parseKnowledgeSampleSize({
    name: 'hook rule (n=3)', keywords: ['n=3'],
    whereItComesFrom: 'measured across n=3 videos',
  }), 3);
});

test('batch72 knowledgeEvidence: scanning bounded before matchAll', () => {
  const huge = auditKnowledgeSampleSize({
    name: 'hook rule (n=3)',
    keywords: Array(200_000).fill('n=3'),
  });
  assert.equal(huge.n, null);
  assert.match(huge.blocks.join(' '), /not scanned/);
  assert.equal(auditKnowledgeSampleSize({
    name: `hook ${'x'.repeat(100_000)} (n=3)`,
  }).n, null);
  assert.equal(auditKnowledgeSampleSize({
    name: 'hook rule (n=3)',
    keywords: Array(KNOWLEDGE_MAX_KEYWORDS).fill('pacing'),
  }).n, 3);
  const getter = Object.defineProperty({}, 'name', {
    get() { throw new Error('boom'); },
  });
  assert.equal(auditKnowledgeSampleSize(getter as never).n, null);
});

test('batch72 beatSnappedRecut: phone scene id refused, never echoed', () => {
  const beatMap = {
    source: 'declared', bpm: null, beatsSec: [3], downbeatsSec: [3],
  } as never;
  const plan = planBeatSnappedRecut(
    [{ id: PHONE, durationSec: 3 }, { id: 's2', durationSec: 3 }],
    beatMap);
  assert.equal(plan.ok, false);
  assert.equal(plan.applyable, false);
  noPhone(plan);
  noPhone(beatRecutFingerprint([{ id: PHONE, durationSec: 3 }]));
  const clean = planBeatSnappedRecut(
    [{ id: 's1', durationSec: 3 }, { id: 's2', durationSec: 3 }],
    beatMap);
  assert.equal(clean.applyable, true);
  assert.equal(clean.approvalRequired, true);
  assert.equal(clean.autoApply, false);
  assert.equal(applyBeatSnappedRecut(
    [{ id: PHONE, durationSec: 3 }, { id: 's2', durationSec: 3 }],
    clean, { approved: true }).applied, false);
});

test('batch72 beatSnappedRecut: fingerprint bounded, getter fail-closed', () => {
  const huge = Array.from({ length: 100_000 }, (_, i) => (
    { id: `s${i}`, durationSec: 1 }));
  assert.equal(beatRecutFingerprint(huge), 'invalid');
  const plan = planBeatSnappedRecut(huge, {
    source: 'none', bpm: null, beatsSec: [], downbeatsSec: [],
  } as never);
  assert.equal(plan.ok, false);
  assert.ok(plan.errors.length < 100, String(plan.errors.length));
  assert.ok(plan.inputFingerprint.length < 1000);
  const getterScene = Object.defineProperty({}, 'id', {
    get() { throw new Error('boom'); },
  });
  const getterPlan = planBeatSnappedRecut(
    [getterScene, { id: 's2', durationSec: 3 }] as never,
    { source: 'declared', bpm: null, beatsSec: [3], downbeatsSec: [3] } as never);
  assert.equal(getterPlan.ok, false);
  assert.equal(getterPlan.applyable, false);
  assert.equal(beatRecutFingerprint([getterScene] as never), 'invalid');
  assert.equal(applyBeatSnappedRecut(
    [getterScene] as never, getterPlan, { approved: true }).applied, false);
});
