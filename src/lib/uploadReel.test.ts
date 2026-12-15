import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildUploadHook,
  buildUploadReelDraft,
  decideUploadReel,
  planUploadScenes,
  recomputeUploadReelLint,
  UPLOAD_REEL_MAX_BYTES,
  missingUploadChunks,
  planUploadChunks,
  evaluateUploadCopy,
  uploadCaptionFit,
  uploadExtensionFor,
  validateUploadMedia,
} from './uploadReel';
import { checkCaptionVoiceMismatch } from './generationQuality';

describe('validateUploadMedia', () => {
  it('accepts mp4 video and png image under the cap', () => {
    assert.equal(
      validateUploadMedia({ filename: 'clip.mp4', mimeType: 'video/mp4', sizeBytes: 1024 }).kind,
      'video'
    );
    const img = validateUploadMedia({ filename: 'frame.png', mimeType: 'image/png', sizeBytes: 1024 });
    assert.equal(img.ok, true);
    assert.equal(img.kind, 'image');
  });

  it('accepts phone/creator formats and files up to 3 GB', () => {
    for (const [filename, mimeType, kind] of [
      ['clip.mkv', 'video/x-matroska', 'video'],
      ['clip.avi', '', 'video'],
      ['clip.m4v', 'video/x-m4v', 'video'],
      ['clip.3gp', 'video/3gpp', 'video'],
      ['clip.mpeg', 'video/mpeg', 'video'],
      ['clip.mov', 'video/quicktime', 'video'],
      ['photo.heic', 'image/heic', 'image'],
      ['anim.gif', 'image/gif', 'image'],
    ] as const) {
      const v = validateUploadMedia({ filename, mimeType, sizeBytes: 38 * 1024 * 1024 });
      assert.equal(v.ok, true, filename);
      assert.equal(v.kind, kind, filename);
    }
    assert.equal(UPLOAD_REEL_MAX_BYTES, 3 * 1024 * 1024 * 1024);
    assert.deepEqual(uploadExtensionFor('a.MKV', ''), { ext: '.mkv', isImage: false });
    assert.deepEqual(uploadExtensionFor('a.heic', ''), { ext: '.heic', isImage: true });
    assert.equal(uploadExtensionFor('a.txt', 'text/plain'), null);
    // Chunk math: 31 MB -> 4 parts of 8 MB; 3 GB -> 384 parts.
    assert.deepEqual(planUploadChunks(31 * 1024 * 1024), { chunkSize: 8 * 1024 * 1024, totalChunks: 4 });
    assert.equal(planUploadChunks(3 * 1024 * 1024 * 1024).totalChunks, 384);
    assert.deepEqual(missingUploadChunks(5, [0, 2, 4]), [1, 3]);
  });

  it('rejects unsupported types, empty files, and files over 3 GB with a plain reason', () => {
    assert.equal(
      validateUploadMedia({ filename: 'notes.txt', mimeType: 'text/plain', sizeBytes: 10 }).ok,
      false
    );
    assert.equal(
      validateUploadMedia({ filename: 'clip.mp4', mimeType: 'video/mp4', sizeBytes: 0 }).ok,
      false
    );
    const big = validateUploadMedia({
      filename: 'clip.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 3 * 1024 * 1024 * 1024 + 1024,
    });
    assert.equal(big.ok, false);
    assert.match(big.errors.join(' '), /limit is 3 GB/);
    const bad = validateUploadMedia({ filename: 'notes.txt', mimeType: 'text/plain', sizeBytes: 10 });
    assert.match(bad.errors.join(' '), /not a format ProofCut can open/);
  });
});

describe('planUploadScenes', () => {
  it('segments a measured video at the learned pacing rate', () => {
    // Vivian Tu style: 2.8s/shot. A 25.2s clip -> 9 scenes.
    const plan = planUploadScenes({ isImage: false, durationSec: 25.2, avgShotLengthSec: 2.8 });
    assert.equal(plan.source, 'learned_style');
    assert.equal(plan.durationMeasured, true);
    assert.equal(plan.sceneCount, 9);
    assert.equal(plan.totalSec, 25.2);
    assert.equal(plan.segments[0].startSec, 0);
    assert.equal(plan.segments[8].endSec, 25.2);
    for (const seg of plan.segments) assert.ok(Math.abs(seg.durationSec - 2.8) < 0.01);
  });

  it('caps long uploads at 30s and labels the default pacing', () => {
    const plan = planUploadScenes({ isImage: false, durationSec: 90 });
    assert.equal(plan.source, 'default');
    assert.equal(plan.totalSec, 30);
    assert.equal(plan.sceneCount, 10);
  });

  it('holds an image for the pacing-plan target total', () => {
    const plan = planUploadScenes({ isImage: true, avgShotLengthSec: 2.8 });
    assert.equal(plan.durationMeasured, false);
    assert.equal(plan.sceneCount, 9);
    assert.ok(Math.abs(plan.totalSec - 25.2) < 0.01);
  });

  it('keeps a very short clip as one scene instead of padding it', () => {
    const plan = planUploadScenes({ isImage: false, durationSec: 2, avgShotLengthSec: 2.8 });
    assert.equal(plan.sceneCount, 1);
    assert.equal(plan.totalSec, 2);
  });
});

describe('buildUploadReelDraft', () => {
  it('builds a lint-passing draft with honest labels', () => {
    const draft = buildUploadReelDraft({
      filename: 'morning-run.mp4',
      isImage: false,
      durationSec: 25.2,
      topic: 'index funds',
      styleLabel: 'Vivian Tu — Finance',
      avgShotLengthSec: 2.8,
    });
    assert.equal(draft.lintPassed, true);
    assert.equal(draft.scenes.length, 9);
    assert.match(draft.pacingLabel, /n=1/);
    assert.match(draft.licenceNote, /not verified/);
    assert.match(draft.musicNote, /No music added/);
    assert.ok(draft.honestyNotes.some((n) => n.includes('not AI-analysed')));
    assert.ok(draft.checks.some((c) => c.id === 'vision' && c.status === 'warn'));
  });

  it('never puts digits in the voiceover or copies captions aloud', () => {
    const draft = buildUploadReelDraft({
      filename: 'tips.mp4',
      isImage: false,
      durationSec: 24,
      topic: 'top 5 money tips',
    });
    for (const scene of draft.scenes) {
      assert.equal(/\d/.test(scene.voiceoverLine), false, scene.voiceoverLine);
      assert.deepEqual(
        checkCaptionVoiceMismatch(scene.onScreenCaption, scene.voiceoverLine),
        []
      );
    }
    // Opening voice must not read the hook/topic back (guard is strict).
    assert.doesNotMatch(draft.scenes[0].voiceoverLine.toLowerCase(), /money tips/);
  });

  it('blocks approval when the post caption breaks creator rules', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4',
      isImage: false,
      durationSec: 24,
      topic: 'transform your mornings',
    });
    assert.equal(draft.lintPassed, false);
    assert.ok(draft.blockingIssues.some((b) => b.includes('Post caption')));
  });

  it('warns instead of blocking when the clip is outside 20-30s', () => {
    const draft = buildUploadReelDraft({
      filename: 'short.mp4',
      isImage: false,
      durationSec: 6,
      topic: 'quick demo',
    });
    assert.equal(draft.lintPassed, true);
    const check = draft.checks.find((c) => c.id === 'duration_range');
    assert.equal(check?.status, 'warn');
  });

  it('derives topic and hook from the filename when none is given', () => {
    const draft = buildUploadReelDraft({
      filename: 'sunrise-over-the-harbour.mov',
      isImage: false,
      durationSec: 24,
    });
    assert.match(draft.topic, /sunrise over the harbour/);
    assert.ok(draft.hook.split(/\s+/).length <= 9);
    assert.equal(buildUploadHook(''), 'Your clip, cut for the feed');
  });
});

describe('decideUploadReel', () => {
  it('approves a lint-passing pending reel', () => {
    assert.deepEqual(
      decideUploadReel({ status: 'pending_approval', lintPassed: true }, 'approve'),
      { ok: true, status: 'approved' }
    );
  });

  it('blocks approval when lint failed', () => {
    const res = decideUploadReel({ status: 'pending_approval', lintPassed: false }, 'approve');
    assert.equal(res.ok, false);
    assert.match(res.error ?? '', /blocked from approval/);
  });

  it('allows rework and reject, and treats rejected as terminal', () => {
    assert.equal(
      decideUploadReel({ status: 'pending_approval', lintPassed: false }, 'rework').status,
      'rework_requested'
    );
    assert.equal(
      decideUploadReel({ status: 'approved', lintPassed: true }, 'rework').status,
      'rework_requested'
    );
    assert.equal(
      decideUploadReel({ status: 'rework_requested', lintPassed: true }, 'reject').status,
      'rejected'
    );
    assert.equal(decideUploadReel({ status: 'rejected', lintPassed: true }, 'approve').ok, false);
    assert.equal(decideUploadReel({ status: 'approved', lintPassed: true }, 'approve').ok, false);
  });
});

describe('quality fixes 8 Dec 2026', () => {
  it('reject after approve is blocked', () => {
    const res = decideUploadReel({ status: 'approved', lintPassed: true }, 'reject');
    assert.equal(res.ok, false);
  });

  it('excerpt post caption override does not claim own footage', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4',
      isImage: false,
      durationSec: 15,
      title: 'Studio — meme',
      topic: 'funny moment commentary',
      hookTopic: 'Test Studio',
      postCaptionText: 'funny moment — excerpt via Test Studio, credited.',
      detectedCutsSec: [5, 10],
      framingRetainedPct: 42,
      outputWidth: 1080,
      outputHeight: 1920,
      captionsBurned: true,
    });
    assert.doesNotMatch(draft.postCaption.text, /my own footage/);
    assert.match(draft.hook, /Test Studio/);
    assert.equal(draft.checks.find((c) => c.id === 'framing')?.status, 'warn');
    assert.equal(draft.checks.find((c) => c.id === 'export_resolution')?.status, 'pass');
    assert.equal(draft.checks.find((c) => c.id === 'captions_burned')?.status, 'pass');
  });
});

describe('silence vs shot cuts (Round 2)', () => {
  it('silence snaps are counted and labelled as silence, never shot cuts', async () => {
    const { planUploadScenes, buildUploadReelDraft } = await import('./uploadReel');
    const plan = planUploadScenes({
      isImage: false, durationSec: 12, avgShotLengthSec: 3,
      detectedCutsSec: [], silenceStartsSec: [3.1, 6.2],
    });
    assert.equal(plan.snappedBoundaryCount, 0);
    assert.ok(plan.silenceSnappedCount >= 1, JSON.stringify(plan));
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 12,
      detectedCutsSec: [], silenceStartsSec: [3.1, 6.2],
    });
    const check = draft.checks.find((c) => c.id === 'scene_cuts');
    assert.match(check?.detail ?? '', /silence starts/);
    assert.doesNotMatch(check?.detail ?? '', /snapped to FFmpeg-detected shot cuts/);
  });
  it('shot cuts take precedence over silence', async () => {
    const { planUploadScenes } = await import('./uploadReel');
    const plan = planUploadScenes({
      isImage: false, durationSec: 12, avgShotLengthSec: 3,
      detectedCutsSec: [4, 8], silenceStartsSec: [3.1, 6.2],
    });
    assert.ok(plan.snappedBoundaryCount >= 1);
    assert.equal(plan.silenceSnappedCount, 0);
  });
});

describe('beat-snap upload cuts (Round 3)', () => {
  it('beats snap boundaries when no shot cuts, labelled as beats', async () => {
    const { planUploadScenes, buildUploadReelDraft } = await import('./uploadReel');
    const beats = [0.5, 1.0, 1.5, 2.0, 2.5, 3.1, 3.6, 4.1, 4.6, 5.1, 5.6, 6.1, 6.6, 7.1, 7.6, 8.1, 8.6, 9.1, 9.6, 10.1, 10.6, 11.1, 11.6];
    const plan = planUploadScenes({
      isImage: false, durationSec: 12, avgShotLengthSec: 3,
      detectedCutsSec: [], beatTimestampsSec: beats, silenceStartsSec: [3.0],
    });
    assert.ok(plan.beatSnappedCount >= 1, JSON.stringify(plan));
    assert.equal(plan.silenceSnappedCount, 0);
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 12,
      detectedCutsSec: [], beatTimestampsSec: beats,
    });
    const check = draft.checks.find((c) => c.id === 'scene_cuts');
    assert.match(check?.detail ?? '', /snapped to detected beats/);
  });
  it('shot cuts still take precedence over beats', async () => {
    const { planUploadScenes } = await import('./uploadReel');
    const plan = planUploadScenes({
      isImage: false, durationSec: 12, avgShotLengthSec: 3,
      detectedCutsSec: [4, 8], beatTimestampsSec: [3.1, 6.1, 9.1],
    });
    assert.ok(plan.snappedBoundaryCount >= 1);
    assert.equal(plan.beatSnappedCount, 0);
  });
});

describe('template drafts with normal topics are approvable (11 Dec P1)', () => {
  for (const topic of ['index funds basics', 'morning market walk', 'audit agency draft', 'how index funds actually work for beginners']) {
    it(`lint passes end-to-end for "${topic}"`, () => {
      const draft = buildUploadReelDraft({ filename: 'clip.mp4', isImage: false, durationSec: 24, topic });
      assert.equal(draft.lintPassed, true, JSON.stringify(draft.blockingIssues));
      assert.deepEqual(draft.blockingIssues, []);
      assert.equal(draft.checks.find((c) => c.id === 'caption_voice_guard')?.status, 'pass');
      assert.equal(decideUploadReel({ status: 'pending_approval', lintPassed: draft.lintPassed }, 'approve').ok, true);
      for (const scene of draft.scenes) {
        assert.deepEqual(checkCaptionVoiceMismatch(scene.onScreenCaption, scene.voiceoverLine), []);
      }
    });
  }
  it('guard stays strict: provider copy that copies caption still blocks', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 24, topic: 'index funds basics',
      copyOverride: { hook: 'Index funds basics explained simply', captions: ['Index funds basics explained simply'], voiceLines: ['Index funds basics explained simply today'] },
    });
    assert.equal(draft.lintPassed, false);
  });
});

describe('copy edit recomputes lint (11 Dec P1)', () => {
  it('fixing copy clears stale blocking issues and refreshes checks', () => {
    const bad = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 24, topic: 'index funds basics',
      copyOverride: { hook: 'Index funds basics explained simply', captions: ['Index funds basics explained simply'], voiceLines: ['Index funds basics explained simply today'] },
    });
    assert.equal(bad.lintPassed, false);
    const scenes = bad.scenes.map((sc, i) => i === 0 ? { ...sc, onScreenCaption: 'Watch this closely' } : sc);
    const relint = recomputeUploadReelLint({ hook: 'Watch this closely', scenes, postCaption: bad.postCaption, checks: bad.checks });
    assert.equal(relint.lintPassed, true, JSON.stringify(relint.blockingIssues));
    assert.deepEqual(relint.blockingIssues, []);
    assert.equal(relint.checks.find((c) => c.id === 'caption_voice_guard')?.status, 'pass');
    assert.match(relint.checks.find((c) => c.id === 'hook_length')?.detail ?? '', /Watch this closely/);
    // Media checks preserved untouched.
    assert.equal(relint.checks.find((c) => c.id === 'vision')?.status, 'warn');
  });
  it('breaking copy on edit blocks approval again', () => {
    const good = buildUploadReelDraft({ filename: 'clip.mp4', isImage: false, durationSec: 24, topic: 'index funds basics' });
    assert.equal(good.lintPassed, true);
    const scenes = good.scenes.map((sc, i) => i === 0 ? { ...sc, onScreenCaption: sc.voiceoverLine } : sc);
    const relint = recomputeUploadReelLint({ hook: good.hook, scenes, postCaption: good.postCaption, checks: good.checks });
    assert.equal(relint.lintPassed, false);
    assert.equal(relint.checks.find((c) => c.id === 'caption_voice_guard')?.status, 'fail');
    assert.equal(decideUploadReel({ status: 'pending_approval', lintPassed: relint.lintPassed }, 'approve').ok, false);
  });
});

describe('batch42 uploadReel owner fixes', () => {
  it('decision action/status/lintPassed exact-validated', () => {
    assert.equal(decideUploadReel(
      { status: 'pending_approval', lintPassed: true }, 'publish' as never).ok, false);
    assert.equal(decideUploadReel(
      { status: 'pending_approval', lintPassed: 'yes' } as never, 'approve').ok, false);
    assert.equal(decideUploadReel(
      { status: 'posted' as never, lintPassed: true }, 'approve').ok, false);
    assert.equal(decideUploadReel(null as never, 'approve').ok, false);
  });
  it('empty scenes/hook never lint-pass; null inputs degrade', () => {
    assert.equal(evaluateUploadCopy({
      hook: '', scenes: [],
      postCaption: { lintPassed: true, lintIssues: [] },
    } as never).lintPassed, false);
    assert.equal(evaluateUploadCopy(null as never).lintPassed, false);
    assert.equal(validateUploadMedia(null as never).ok, false);
    assert.equal(validateUploadMedia(
      { filename: 'a.mp4', mimeType: 'video/mp4', sizeBytes: 0.5 }).ok, false);
    assert.equal(validateUploadMedia(
      { filename: 'a.png', mimeType: 'image/svg+xml', sizeBytes: 100 }).ok, false);
    assert.equal(validateUploadMedia(
      { filename: 'a.mp4', mimeType: 'video/x-evil', sizeBytes: 100 }).ok, false);
    assert.equal(validateUploadMedia(
      { filename: '../../a.mp4', mimeType: 'video/mp4', sizeBytes: 100 }).ok, false);
  });
  it('missingUploadChunks bounded by the upload ceiling', () => {
    assert.deepEqual(missingUploadChunks(384, [0]), Array.from(
      { length: 383 }, (_, i) => i + 1));
    assert.throws(() => missingUploadChunks(385, []), RangeError);
    assert.throws(() => missingUploadChunks(1e9, []), RangeError);
    assert.throws(() => missingUploadChunks(3, 'x' as never), RangeError);
  });
  it('finite durations/cuts only: caption fit and detected counts', () => {
    assert.equal(uploadCaptionFit('hello world', Infinity).fits, false);
    assert.equal(uploadCaptionFit('hello world', Number.NaN).fits, false);
    const plan = planUploadScenes({
      isImage: false, durationSec: 24,
      detectedCutsSec: [6, Number.NaN, Infinity, 999, -1, 12, 12],
    });
    assert.equal(plan.detectedCutCount, 2);
    const corrupt = planUploadScenes({
      isImage: false, durationSec: Infinity, avgShotLengthSec: Number.NaN,
    } as never);
    assert.equal(corrupt.durationMeasured, false);
    assert.ok(Number.isFinite(corrupt.totalSec));
  });
});
