import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  chunksNeedingResend,
  emptyChecksumManifest,
  isValidSha256Hex,
  manifestComplete,
  sha256Hex,
  verifyChecksum,
  verifyChecksumHex,
} from './uploadChecksum';

const enc = (s: string) => new TextEncoder().encode(s);
// Well-known SHA-256 test vector for "abc".
const ABC_SHA256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

describe('uploadChecksum', () => {
  it('matches the known SHA-256 vector', async () => {
    assert.equal(await sha256Hex(enc('abc')), ABC_SHA256);
  });
  it('same-size corruption is caught (the old size-only check missed it)', async () => {
    const good = enc('chunk-data-0123456789');
    const bad = enc('chunk-data-012345678X'); // same length, one byte flipped
    const digest = await sha256Hex(good);
    assert.equal((await verifyChecksum(good, digest)).ok, true);
    const res = await verifyChecksum(bad, digest);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'mismatch');
  });
  it('malformed expected digest is rejected, not compared', async () => {
    const res = await verifyChecksum(enc('abc'), 'not-a-digest');
    assert.deepEqual(res, { ok: false, actual: null, reason: 'malformed_expected' });
    assert.equal(isValidSha256Hex(ABC_SHA256.toUpperCase()), true);
    assert.equal(isValidSha256Hex('xyz'), false);
  });
  it('hex comparison normalises case and rejects malformed input', () => {
    assert.equal(verifyChecksumHex(ABC_SHA256, ABC_SHA256.toUpperCase()), true);
    assert.equal(verifyChecksumHex(ABC_SHA256, '0'.repeat(64)), false);
    assert.equal(verifyChecksumHex('nope', ABC_SHA256), false);
  });
  it('manifest tracks which chunks need re-send', () => {
    const m = emptyChecksumManifest(20 * 1024 * 1024, 8 * 1024 * 1024, ABC_SHA256);
    assert.equal(m.totalChunks, 3);
    assert.equal(m.wholeFileSha256, ABC_SHA256);
    assert.deepEqual(chunksNeedingResend(m), [0, 1, 2]);
    m.chunkSha256[0] = ABC_SHA256;
    m.chunkSha256[1] = 'garbage';
    m.chunkSha256[2] = ABC_SHA256;
    assert.deepEqual(chunksNeedingResend(m), [1]);
    assert.equal(manifestComplete(m), false);
    m.chunkSha256[1] = ABC_SHA256;
    // Batch65 flip: duplicate digests + no size binding no longer
    // read complete; distinct digests with the file size do.
    assert.equal(manifestComplete(m), false);
    assert.equal(manifestComplete(m, 20 * 1024 * 1024), false);
    m.chunkSha256 = [ABC_SHA256, 'b'.repeat(64), 'c'.repeat(64)];
    m.wholeFileSha256 = 'd'.repeat(64);
    assert.equal(manifestComplete(m, 20 * 1024 * 1024), true);
  });
});

describe('batch41 uploadChecksum fail-closed', () => {
  it('fractional shapes never complete; duplicates disclosed', async () => {
    const { checksumManifestWarnings } = await import('./uploadChecksum');
    assert.equal(manifestComplete({ chunkSize: 0.5, totalChunks: 1, chunkSha256: [ABC_SHA256], wholeFileSha256: ABC_SHA256 }), false);
    assert.equal(emptyChecksumManifest(10.5, 8, ABC_SHA256).totalChunks, 0);
    assert.equal(verifyChecksumHex(123 as never, ABC_SHA256), false);
    const warnings = checksumManifestWarnings({ chunkSize: 8, totalChunks: 2, chunkSha256: [ABC_SHA256, ABC_SHA256], wholeFileSha256: ABC_SHA256 });
    assert.equal(warnings.length, 2);
  });
});
