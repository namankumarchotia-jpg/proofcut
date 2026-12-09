import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildThumbnailOptionsBlueprint,
  computeHookScore,
  computeRetentionRead,
  truncateHookCaptionOverlay,
} from './hookScore';
import { canApproveReel } from './critiqueRules';
import { parseFountainScript } from './screenplayParser';
import type { ClipEyesAndEarsReport, ReelScene, StrangerCritique } from '../types/studio';

const PASSING_CRITIQUE: StrangerCritique = {
  verdict: 'PASS',
  overallScore: 8.2,
  hook2SecScore: 8.2,
  soundOffReadabilityScore: 8.5,
  voiceAuthenticityScore: 8.0,
  originalityVsSlopScore: 8.0,
  audioMatchScore: 7.8,
  nightComfortScore: 8.4,
  strangerSummary: 'Grounded late-night reel.',
  pictureReview: 'Readable inside safe zones.',
  soundReview: 'Calm voiceover.',
  failedReasons: [],
  suggestedFix: 'None.',
  reviewerModel: 'gemini-4-hydrogen',
  singleProviderNotice: 'Single provider notice.',
};

test('computeHookScore scores a strong hook from dead_deeds_sample.fountain high with traceable reasons', () => {
  const samplePath = path.resolve(process.cwd(), 'public/samples/dead_deeds_sample.fountain');
  const raw = fs.readFileSync(samplePath, 'utf8');
  const parsed = parseFountainScript(raw);

  assert.equal(parsed.title, 'The 3-Follower Reality');
  assert.ok(parsed.characters.includes('NAMAN'));
  assert.equal(parsed.scenes.length, 2);

  const scenes: ReelScene[] = [
    {
      sceneNumber: 1,
      durationSec: 3,
      visualSourceType: 'creator_original',
      visualDescription: parsed.scenes[0].action.join(' '),
      onScreenCaption: 'three followers saw my last reel at 1:15 am.',
      voiceoverLine: parsed.scenes[0].dialogue[0].line,
      soundCue: 'No music',
      safeZoneNote: 'Center safe zone',
    },
    {
      sceneNumber: 2,
      durationSec: 4,
      visualSourceType: 'creator_original',
      visualDescription: parsed.scenes[1].action.join(' '),
      onScreenCaption: 'build for those three first.',
      voiceoverLine: parsed.scenes[1].dialogue[0].line,
      soundCue: 'Cut cleanly at balcony streetlight',
      safeZoneNote: 'Center safe zone',
    },
  ];

  const eyesAndEars: ClipEyesAndEarsReport = {
    analyzedAt: new Date().toISOString(),
    analysisStatus: 'available',
    durationMs: 120,
    visionProviderChain: ['gemini-4-hydrogen'],
    visionModelUsed: 'gemini-4-hydrogen',
    sttEngineUsed: 'local-whisper',
    desktopEngineStatus: 'Available',
    frames: [
      {
        frameIndex: 0,
        timestampSec: 0.4,
        action: 'Phone screen lit in dark hostel room while ceiling fan turns.',
        facesAndEmotion: 'Creator calm',
        onScreenText: 'three followers saw my last reel',
        sceneChangeDetected: false,
        visualHookNote: 'Phone glow cuts immediately into dark room.',
        thumbnailScore: 8.5,
        visionModel: 'gemini-4-hydrogen',
        visionProvider: 'gemini',
      },
    ],
    recommendedThumbnailFrameIndex: 0,
    transcriptLines: [
      {
        startSec: 0.2,
        endSec: 2.9,
        text: parsed.scenes[0].dialogue[0].line,
        sttEngine: 'local-whisper',
      },
    ],
    measuredBpm: null,
    beatSynced: false,
    beatGridNote: 'Voice-led timing.',
    loudness: null,
    nonSpeechSegments: [],
    nonSpeechSummary: 'Clean speech.',
    silenceRatioPct: 10,
    speechRatioPct: 90,
    musicRatioPct: 0,
    emphasisPeaksCount: 1,
    traceableOverallScore: 8.4,
    scoreCitations: [],
    costBreakdown: [],
    totalCostUsd: 0,
    totalCostInr: 0,
  };

  const result = computeHookScore({
    hook: 'three followers saw my last reel',
    scenes,
    eyesAndEars,
  });

  assert.equal(result.hookAppearsInFirst3Sec, true);
  assert.equal(result.transcriptAvailable, true);
  assert.equal(result.reasons.length, 4);
  assert.ok(result.score >= 8.5, `Expected strong hook >= 8.5, got ${result.score}`);
  assert.ok(result.reasons.every((r) => r.evidence.length > 0));
});

test('computeHookScore penalizes weak generic openers and slow pacing', () => {
  const scenes: ReelScene[] = [
    {
      sceneNumber: 1,
      durationSec: 7,
      visualSourceType: 'ai_generated_reference',
      visualDescription: 'Generic montage',
      onScreenCaption: 'Hey guys welcome back to my channel for another productivity tip today',
      voiceoverLine: 'Hey guys welcome back to my channel subscribe for more.',
      soundCue: 'No music',
      safeZoneNote: 'Center',
    },
  ];

  const result = computeHookScore({
    hook: 'hey guys welcome back',
    scenes,
  });

  assert.ok(result.score < 5.5, `Expected weak generic hook < 5.5, got ${result.score}`);
  const pacingReason = result.reasons.find((r) => r.factor === 'pacing');
  assert.ok(pacingReason && pacingReason.points < 1.0);
});

test('computeHookScore scores hook absent from first 3 seconds as 0/3 on hook_in_first_3s', () => {
  const scenes: ReelScene[] = [
    {
      sceneNumber: 1,
      durationSec: 4,
      visualSourceType: 'creator_original',
      visualDescription: 'Empty dark hallway',
      onScreenCaption: 'random midnight b-roll clip',
      voiceoverLine: 'Just walking around the hostel corridor late.',
      soundCue: 'No music',
      safeZoneNote: 'Center',
    },
    {
      sceneNumber: 2,
      durationSec: 4,
      visualSourceType: 'creator_original',
      visualDescription: 'Phone desk',
      onScreenCaption: 'three followers saw my last reel',
      voiceoverLine: 'Three followers saw my last reel.',
      soundCue: 'Cut',
      safeZoneNote: 'Center',
    },
  ];

  const result = computeHookScore({
    hook: 'three followers saw my last reel',
    scenes,
  });

  assert.equal(result.hookAppearsInFirst3Sec, false);
  const hookFactor = result.reasons.find((r) => r.factor === 'hook_in_first_3s');
  assert.equal(hookFactor?.points, 0);
  assert.ok(hookFactor?.evidence.toLowerCase().includes('absent'));
});

test('computeHookScore marks empty transcript honestly with 0 points on spoken_audio', () => {
  const scenes: ReelScene[] = [
    {
      sceneNumber: 1,
      durationSec: 3,
      visualSourceType: 'creator_original',
      visualDescription: 'Desk lamp glow at 1 AM',
      onScreenCaption: 'three followers saw my reel',
      voiceoverLine: '',
      soundCue: 'Text-led / no audio',
      safeZoneNote: 'Center',
    },
  ];

  const result = computeHookScore({
    hook: 'three followers saw my reel',
    scenes,
  });

  assert.equal(result.transcriptAvailable, false);
  const audioFactor = result.reasons.find((r) => r.factor === 'spoken_audio');
  assert.equal(audioFactor?.points, 0);
  assert.ok(audioFactor?.evidence.toLowerCase().includes('empty transcript'));
});

test('buildThumbnailOptionsBlueprint returns 3 distinct options with <=6-word caption overlay', () => {
  const scenes: ReelScene[] = [
    {
      sceneNumber: 1,
      durationSec: 3,
      visualSourceType: 'creator_original',
      visualDescription: 'Hostel room phone screen glow',
      onScreenCaption: 'three followers saw my last reel before sleep',
      voiceoverLine: 'Three followers.',
      soundCue: 'No music',
      safeZoneNote: 'Center',
    },
    {
      sceneNumber: 2,
      durationSec: 4,
      visualSourceType: 'creator_original',
      visualDescription: 'Balcony streetlight on wet concrete',
      onScreenCaption: 'build for those three first.',
      voiceoverLine: 'Build for those three.',
      soundCue: 'Cut',
      safeZoneNote: 'Center',
    },
  ];

  const overlay = truncateHookCaptionOverlay(
    'Three followers actually saw my last reel before sleep',
    6
  );
  assert.ok(overlay.split(/\s+/).length <= 6);

  const opts = buildThumbnailOptionsBlueprint({
    hook: 'Three followers actually saw my last reel before sleep',
    scenes,
  });
  assert.equal(opts.length, 3);
  assert.deepEqual(
    opts.map((o) => o.id),
    ['first_frame', 'best_contrast', 'hook_moment']
  );
  assert.equal(new Set(opts.map((o) => o.frameTimeSec)).size, 3);
  assert.ok(opts.every((o) => o.captionOverlay.split(/\s+/).length <= 6));
});

test('computeRetentionRead marks estimate explicitly and cites scene timings', () => {
  const scenes: ReelScene[] = [
    {
      sceneNumber: 1,
      durationSec: 3,
      visualSourceType: 'creator_original',
      visualDescription: 'Shot 1',
      onScreenCaption: 'three followers saw my last reel',
      voiceoverLine: 'Three followers.',
      soundCue: 'Cut',
      safeZoneNote: 'Center',
    },
    {
      sceneNumber: 2,
      durationSec: 7,
      visualSourceType: 'creator_original',
      visualDescription: 'Shot 2',
      onScreenCaption: 'everyone talks about ten thousand views before building anything real',
      voiceoverLine: 'Everyone talks.',
      soundCue: 'Cut',
      safeZoneNote: 'Center',
    },
  ];

  const read = computeRetentionRead(scenes);
  assert.equal(read.isEstimate, true);
  assert.ok(read.disclaimer.toLowerCase().includes('not real instagram insights'));
  assert.equal(read.totalDurationSec, 10);
  assert.equal(read.points.length, 3);
  assert.equal(read.points[2].risk, 'high');
  assert.ok(read.points[2].reason.includes('7s'));
});

test('canApproveReel requires both hookScore and selectedThumbnailId alongside passing Stranger Critique', () => {
  const hookScore = computeHookScore({
    hook: 'three followers saw my last reel',
    scenes: [
      {
        sceneNumber: 1,
        durationSec: 3,
        visualSourceType: 'creator_original',
        visualDescription: 'Hostel desk',
        onScreenCaption: 'three followers saw my last reel',
        voiceoverLine: 'Three followers saw my last reel.',
        soundCue: 'Cut',
        safeZoneNote: 'Center',
      },
    ],
  });

  // Missing hookScore -> blocked
  const noHookScore = canApproveReel({
    decision: 'made',
    approvalStatus: 'pending_creator_approval',
    critique: PASSING_CRITIQUE,
    selectedThumbnailId: 'hook_moment',
  });
  assert.equal(noHookScore.allowed, false);

  // Missing thumbnail pick -> blocked
  const noThumb = canApproveReel({
    decision: 'made',
    approvalStatus: 'pending_creator_approval',
    critique: PASSING_CRITIQUE,
    hookScore,
  });
  assert.equal(noThumb.allowed, false);

  // Failed Stranger Critique still blocks even with thumbnail + hookScore
  const failedCritique = canApproveReel({
    decision: 'made',
    approvalStatus: 'blocked_failed_critique',
    critique: { ...PASSING_CRITIQUE, verdict: 'FAIL', failedReasons: ['Weak'] },
    hookScore,
    selectedThumbnailId: 'first_frame',
  });
  assert.equal(failedCritique.allowed, false);

  // Critique PASS + hookScore + clean lint + selectedThumbnailId -> allowed
  const ok = canApproveReel({
    decision: 'made',
    approvalStatus: 'pending_creator_approval',
    critique: PASSING_CRITIQUE,
    hookScore,
    coherenceLint: { allPassed: true, failedRules: [], scenes: [], checkedAt: new Date().toISOString() },
    selectedThumbnailId: 'best_contrast',
  });
  assert.equal(ok.allowed, true);
});

test('computeHookScore caps inflation: dense speech and metadata-only detail earn no bonus', () => {
  const dense = computeHookScore({
    hook: 'your savings leak quietly',
    scenes: [{
      sceneNumber: 1, durationSec: 2.8, visualSourceType: 'licensed_stock',
      visualDescription: 'a very detailed description of a phone on a desk at night',
      onScreenCaption: 'your savings leak quietly',
      voiceoverLine: 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty',
      soundCue: 'Cut', safeZoneNote: 'Center',
    }],
  });
  const audio = dense.reasons.find((r) => r.factor === 'spoken_audio');
  assert.ok(audio && audio.points <= 1.0, `dense speech points ${audio?.points}`);
  const screen = dense.reasons.find((r) => r.factor === 'on_screen');
  // 4-word caption, no number on screen, no real frame: base 1.8, no +0.7 metadata bonus.
  assert.equal(screen?.points, 1.8);
});
