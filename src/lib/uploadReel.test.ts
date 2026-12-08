import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildUploadHook,
  buildUploadReelDraft,
  decideUploadReel,
  planUploadScenes,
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

  it('rejects unsupported types, empty files, and files over 12 MB', () => {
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
      sizeBytes: 13 * 1024 * 1024,
    });
    assert.equal(big.ok, false);
    assert.match(big.errors.join(' '), /12 MB/);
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
    assert.match(draft.scenes[0].voiceoverLine, /five/);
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
