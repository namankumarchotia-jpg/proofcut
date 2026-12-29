import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildSceneVisualRecord,
  formatVerificationLine,
  summarizeVerification,
  uncheckedVerification,
} from './assetVerification';

describe('Asset verification record — one source of truth per scene', () => {
  it('formats a verified scene and a missing scene as plain per-scene lines', () => {
    const okRecord = buildSceneVisualRecord({
      sceneIndex: 1,
      mediaType: 'video',
      assetId: 'mat-1',
      cachePath: 'data/creators/c1/media/mat-1.mp4',
      bytes: 123456,
      sourceUrl: 'https://pixabay.com/videos/1',
      pageUrl: 'https://pixabay.com/videos/1',
      licence: 'Pixabay Content License (Free Commercial Use)',
      author: 'Pixabay Contributor',
      verification: {
        ok: true,
        bytes: 123456,
        kind: 'video',
        reason: 'ok',
        checkedAt: '2026-12-07T07:00:00.000Z',
        decodeChecked: true,
      },
    });
    assert.equal(okRecord.verifiedAt, '2026-12-07T07:00:00.000Z');
    assert.ok(formatVerificationLine(okRecord).includes('verified'));

    const missing = buildSceneVisualRecord({
      sceneIndex: 2,
      mediaType: 'image',
      assetId: 'mat-2',
      cachePath: 'data/creators/c1/media/mat-2.jpg',
      bytes: 0,
      sourceUrl: 'https://pixabay.com/photos/2',
      pageUrl: 'https://pixabay.com/photos/2',
      licence: 'Pixabay Content License (Free Commercial Use)',
      author: 'Pixabay Contributor',
      verification: {
        ok: false,
        bytes: 0,
        kind: 'image',
        reason: 'missing',
        checkedAt: '2026-12-07T07:00:00.000Z',
        decodeChecked: false,
      },
    });
    assert.ok(formatVerificationLine(missing).includes('Scene 2'));
    assert.ok(formatVerificationLine(missing).includes('file not found on disk'));
  });

  it('summarizes a run so a single failed scene is named, not hidden in a count', () => {
    const summary = summarizeVerification([
      buildSceneVisualRecord({
        sceneIndex: 1,
        mediaType: 'video',
        assetId: 'a',
        cachePath: 'data/c/a.mp4',
        bytes: 10,
        // Batch 91 flip: source/page URLs are scheme-allowlisted
        // (javascript:/relative previously verified); fixture
        // uses the clean https shape production records carry.
        sourceUrl: 'https://example.com/u',
        pageUrl: 'https://example.com/p',
        licence: 'l',
        author: 'a',
        verification: { ok: true, bytes: 10, kind: 'video', reason: 'ok', checkedAt: '2026-12-07T07:00:00.000Z', decodeChecked: true },
      }),
      buildSceneVisualRecord({
        sceneIndex: 2,
        mediaType: 'image',
        assetId: 'b',
        cachePath: 'data/c/b.jpg',
        bytes: 0,
        sourceUrl: 'https://example.com/u',
        pageUrl: 'https://example.com/p',
        licence: 'l',
        author: 'a',
        verification: { ok: false, bytes: 0, kind: 'image', reason: 'size_0', checkedAt: '2026-12-07T07:00:00.000Z', decodeChecked: false },
      }),
    ]);
    assert.equal(summary.allOk, false);
    assert.equal(summary.failed.length, 1);
    assert.equal(summary.failed[0].sceneIndex, 2);
    assert.equal(summary.lines.length, 2);
  });

  it('an unchecked verification is never treated as verified', () => {
    const v = uncheckedVerification('video');
    assert.equal(v.ok, false);
    assert.equal(v.reason, 'not_checked');
  });
});

describe('batch41 asset verification fail-closed', () => {
  it('empty list is unmeasured, never allOk; contradictory ok is downgraded', () => {
    assert.equal(summarizeVerification([]).allOk, false);
    const bad = buildSceneVisualRecord({
      sceneIndex: 1, mediaType: 'video', assetId: 'a',
      cachePath: '../../etc/passwd', bytes: 0, sourceUrl: '', pageUrl: '',
      licence: '', author: '',
      verification: { ok: true, bytes: 0, kind: 'image', reason: 'missing', checkedAt: 'garbage', decodeChecked: false },
    });
    assert.equal(bad.verification.ok, false);
    assert.equal(summarizeVerification([bad]).allOk, false);
    assert.ok(!formatVerificationLine(bad).includes('verified (0 bytes)'));
    assert.equal(summarizeVerification([null as never]).allOk, false);
  });
});
