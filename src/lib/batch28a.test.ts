/**
 * Batch 28 piece A — owner-module fixes for batch27 defects 1-4:
 * uploadReel ext/MIME agreement + chunk-plan guards, uploadChecksum
 * corrupt-manifest handling, providerOutputRepair 0-10 score range,
 * hookScore corrupt-duration fail-closed. Each block pins the probed
 * defect and the legit behaviour that must survive.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatUploadMb,
  missingUploadChunks,
  planUploadChunks,
  uploadExtensionFor,
  validateUploadMedia,
} from './uploadReel';
import {
  chunksNeedingResend,
  emptyChecksumManifest,
  manifestComplete,
} from './uploadChecksum';
import { coerceCritiqueScore, normalizeCritiqueOutput } from './providerOutputRepair';
import {
  buildThumbnailOptionsBlueprint,
  computeHookScore,
  computeRetentionRead,
  truncateHookCaptionOverlay,
} from './hookScore';
import type { ReelScene } from '../types/studio';

const SHA = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

describe('defect 1: uploadReel ext/MIME agreement', () => {
  it('blocks renamed/dangerous/double-extension files even with a video MIME', () => {
    for (const [filename, mimeType] of [
      ['a.mp4.exe', 'video/mp4'],
      ['x.html', 'video/mp4'],
      ['evil.mp4', 'application/octet-stream'],
      ['evil.exe.mp4', 'video/mp4'],
      ['photo.jpg.png', 'image/png'],
      ['clip.mp4', 'image/png'],
      ['photo.png', 'video/mp4'],
      ['clip.mp4', 'text/html'],
      ['notes.txt', 'video/mp4'],
      ['noextension', 'video/mp4'],
      ['.mp4', 'video/mp4'],
    ] as const) {
      const v = validateUploadMedia({ filename, mimeType, sizeBytes: 1000 });
      assert.equal(v.ok, false, filename);
      assert.equal(v.kind, null, filename);
      assert.equal(uploadExtensionFor(filename, mimeType), null, filename);
    }
  });

  it('preserves legit uploads: matching family, empty MIME, container variance', () => {
    for (const [filename, mimeType, kind] of [
      ['clip.mp4', 'video/mp4', 'video'],
      ['clip.mov', 'video/mp4', 'video'], // container variance within family
      ['clip.avi', '', 'video'], // browsers report '' for .avi/.mkv
      ['clip.mkv', '', 'video'],
      ['photo.heic', '', 'image'],
      ['photo.jpg', 'image/jpg', 'image'],
      ['my.video.2024.mp4', 'video/mp4; codecs="avc1"', 'video'],
      ['frame.png', 'image/png', 'image'],
    ] as const) {
      const v = validateUploadMedia({ filename, mimeType, sizeBytes: 1000 });
      assert.equal(v.ok, true, `${filename} ${v.errors.join(' ')}`);
      assert.equal(v.kind, kind, filename);
    }
    assert.deepEqual(uploadExtensionFor('a.MKV', ''), { ext: '.mkv', isImage: false });
    assert.deepEqual(uploadExtensionFor('a.jpeg', 'image/jpeg'), { ext: '.jpg', isImage: true });
  });

  it('chunk plan requires finite positive size within cap; missing list fails closed', () => {
    assert.deepEqual(planUploadChunks(31 * 1024 * 1024), { chunkSize: 8 * 1024 * 1024, totalChunks: 4 });
    assert.equal(planUploadChunks(3 * 1024 * 1024 * 1024).totalChunks, 384);
    for (const bad of [NaN, Infinity, -Infinity, 0, -5, 3 * 1024 * 1024 * 1024 + 1]) {
      assert.equal(planUploadChunks(bad).totalChunks, 0, String(bad));
    }
    assert.deepEqual(missingUploadChunks(5, [0, 2, 4]), [1, 3]);
    assert.deepEqual(missingUploadChunks(3, [0, 1, 2, 99, -1, NaN]), []);
    for (const bad of [NaN, Infinity, 0, -1, 2.5]) {
      assert.throws(() => missingUploadChunks(bad, []), RangeError, String(bad));
    }
  });

  it('formatUploadMb is NaN-safe', () => {
    assert.equal(formatUploadMb(NaN), 'unknown size');
    assert.equal(formatUploadMb(Infinity), 'unknown size');
    assert.equal(formatUploadMb(-1024), 'unknown size');
    assert.equal(formatUploadMb(0), '0.0 MB');
    assert.equal(formatUploadMb(5 * 1024 * 1024), '5.0 MB');
    assert.equal(formatUploadMb(2 * 1024 * 1024 * 1024), '2.00 GB');
  });
});

describe('defect 2: uploadChecksum corrupt manifest', () => {
  it('NaN/0 chunkSize never throws and never reads complete', () => {
    for (const m of [
      emptyChecksumManifest(NaN, 8),
      emptyChecksumManifest(1024, 0),
      emptyChecksumManifest(1024, NaN),
      emptyChecksumManifest(Infinity, 8),
      emptyChecksumManifest(-5, 8),
      emptyChecksumManifest(0, 8),
      emptyChecksumManifest(1e12, 1), // absurd chunk count, no unbounded array
    ]) {
      assert.equal(m.totalChunks, 0);
      assert.deepEqual(m.chunkSha256, []);
      assert.equal(manifestComplete(m), false);
      // Batch65 flip: corrupt resend list is null, not [] (which
      // means nothing missing).
      assert.equal(chunksNeedingResend(m), null);
    }
    // Hand-built corrupt manifests (deserialized) also fail closed.
    assert.equal(
      manifestComplete({ chunkSize: 8, totalChunks: NaN, chunkSha256: [], wholeFileSha256: SHA }),
      false
    );
    assert.equal(
      manifestComplete({ chunkSize: 0, totalChunks: 1, chunkSha256: [SHA], wholeFileSha256: SHA }),
      false
    );
  });

  it('complete requires chunk digests AND the whole-file digest', () => {
    const m = emptyChecksumManifest(16, 8);
    m.chunkSha256 = [SHA, SHA];
    assert.equal(manifestComplete(m), false); // no whole-file digest
    m.wholeFileSha256 = 'garbage';
    assert.equal(manifestComplete(m), false);
    m.wholeFileSha256 = SHA;
    // Batch65 flip: duplicate digests / missing size binding no
    // longer read complete; distinct digests + size do.
    assert.equal(manifestComplete(m), false);
    assert.equal(manifestComplete(m, 16), false);
    m.chunkSha256 = [SHA, 'b'.repeat(64)];
    m.wholeFileSha256 = 'c'.repeat(64);
    assert.equal(manifestComplete(m, 16), true);
    // Legit path unchanged: whole digest supplied at construction.
    const legit = emptyChecksumManifest(20 * 1024 * 1024, 8 * 1024 * 1024, SHA);
    assert.equal(legit.totalChunks, 3);
    assert.deepEqual(chunksNeedingResend(legit), [0, 1, 2]);
    legit.chunkSha256 = [SHA, 'b'.repeat(64), 'c'.repeat(64)];
    legit.wholeFileSha256 = 'd'.repeat(64);
    assert.equal(manifestComplete(legit, 20 * 1024 * 1024), true);
    // Short digest array lists its missing tail, still not complete.
    const short = { chunkSize: 8, totalChunks: 3, chunkSha256: [SHA], wholeFileSha256: SHA };
    assert.deepEqual(chunksNeedingResend(short), [1, 2]);
    assert.equal(manifestComplete(short), false);
  });
});

describe('defect 3: critique scores are 0-10, never clamped', () => {
  it('coerceCritiqueScore rejects out-of-range, keeps in-range forms', () => {
    for (const bad of [999, 99, 10.5, -3, -0.1, NaN, Infinity, '99', '85%', '-5', 'great', null]) {
      assert.equal(coerceCritiqueScore(bad), null, String(bad));
    }
    assert.equal(coerceCritiqueScore(0), 0);
    assert.equal(coerceCritiqueScore(10), 10);
    assert.equal(coerceCritiqueScore(8.5), 8.5);
    assert.equal(coerceCritiqueScore('8/10'), 8);
    assert.equal(coerceCritiqueScore('9/10'), 9);
    assert.equal(coerceCritiqueScore('7.5'), 7.5);
  });

  it('normalizeCritiqueOutput is unusable with 99/-5, scores excluded not clamped', () => {
    const good = {
      hook2SecScore: 8,
      soundOffReadabilityScore: 8,
      voiceAuthenticityScore: 8,
      originalityVsSlopScore: 8,
      audioMatchScore: 8,
      nightComfortScore: 8,
    };
    assert.equal(normalizeCritiqueOutput(good).usable, true);
    const bad = normalizeCritiqueOutput({ ...good, hook2SecScore: 99, soundOffReadabilityScore: -5 });
    assert.equal(bad.usable, false);
    assert.deepEqual(bad.missingScores.sort(), ['hook2SecScore', 'soundOffReadabilityScore']);
    assert.equal(bad.scores.hook2SecScore, undefined);
    assert.equal(bad.scores.soundOffReadabilityScore, undefined);
    assert.ok(bad.repairs.some((r) => /out of range/.test(r) && /not clamped/.test(r)));
  });
});

const scene = (durationSec: number, n = 1): ReelScene => ({
  sceneNumber: n,
  durationSec,
  visualSourceType: 'creator_original',
  visualDescription: 'Shot',
  onScreenCaption: 'three followers saw my last reel',
  voiceoverLine: 'Three followers saw my last reel.',
  soundCue: 'Cut',
  safeZoneNote: 'Center',
});

describe('defect 4: hookScore corrupt durations fail closed', () => {
  it('NaN/Infinity/negative/zero scene duration scores unmeasured 0', () => {
    for (const bad of [NaN, Infinity, -5, 0]) {
      const r = computeHookScore({ hook: 'three followers saw my last reel', scenes: [scene(bad)] });
      assert.equal(r.score, 0, String(bad));
      assert.equal(r.hookAppearsInFirst3Sec, false);
      assert.ok(r.reasons.every((x) => x.points === 0 && /Unmeasured/.test(x.evidence)));
      assert.ok(!/NaNs|Infinitys|-5s with/.test(r.pacingSummary) || /not finite/.test(r.pacingSummary));
    }
    // Corrupt later scene also blocks (timeline is unknowable).
    const later = computeHookScore({
      hook: 'three followers saw my last reel',
      scenes: [scene(3, 1), scene(NaN, 2)],
    });
    assert.equal(later.score, 0);
    // Legit scene still scores.
    const ok = computeHookScore({ hook: 'three followers saw my last reel', scenes: [scene(3)] });
    assert.ok(ok.score > 5, `legit score ${ok.score}`);
  });

  it('truncateHookCaptionOverlay survives corrupt maxWords', () => {
    // Batch 103: spelled counting line now reads as a spelled
    // phone (screened, no overlay) — filler uses ordinary words.
    const text = 'idle cash loses value every single month quietly';
    assert.equal(truncateHookCaptionOverlay(text, NaN), 'idle cash loses value every single');
    assert.equal(truncateHookCaptionOverlay(text, -2), 'idle cash loses value every single');
    assert.equal(truncateHookCaptionOverlay(text, Infinity), 'idle cash loses value every single');
    assert.equal(truncateHookCaptionOverlay(text, 0), 'idle cash loses value every single');
    assert.equal(truncateHookCaptionOverlay(text, 3), 'idle cash loses');
    assert.equal(truncateHookCaptionOverlay(text, 2.9), 'idle cash');
    assert.equal(truncateHookCaptionOverlay('short hook', 6), 'short hook');
    assert.equal(truncateHookCaptionOverlay('', 6), '');
  });

  it('retention never calls corrupt timing tight; thumbnails refuse corrupt timing', () => {
    for (const bad of [-10, NaN, Infinity, 0]) {
      const read = computeRetentionRead([scene(bad), scene(3, 2)]);
      assert.equal(read.totalDurationSec, 0, String(bad));
      assert.ok(read.points.every((p) => p.risk === 'high'));
      assert.ok(!/tight/i.test(read.summary.replace(/not[^.]*tight/i, '')) || /Unmeasured/.test(read.summary));
      assert.ok(/Unmeasured/.test(read.summary));
      assert.deepEqual(
        buildThumbnailOptionsBlueprint({ hook: 'three followers', scenes: [scene(bad)] }),
        []
      );
    }
    const ok = computeRetentionRead([scene(3), scene(3, 2)]);
    assert.equal(ok.totalDurationSec, 6);
    assert.equal(buildThumbnailOptionsBlueprint({ hook: 'three followers', scenes: [scene(3)] }).length, 3);
  });
});
