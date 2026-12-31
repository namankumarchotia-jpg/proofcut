import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildThumbnailOptionsBlueprint,
  computeHookScore,
  computeRetentionRead,
  first3HookOverlapSec,
  hookNegationMismatch,
  isUsableFrameEvidence,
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

  // Never end mid-phrase on a dangling preposition, article, or auxiliary.
  assert.equal(
    truncateHookCaptionOverlay('Your index fund is losing to hidden fees', 6),
    'Your index fund is losing'
  );
  assert.equal(
    truncateHookCaptionOverlay('Stop waiting for a crash. Start investing monthly', 7),
    'Stop waiting for a crash.'
  );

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
    coherenceLint: { allPassed: true, failedRules: [], checkedAt: new Date().toISOString(), scenes: [{ sceneNumber: 1, passed: true, results: (['L1','L2','L3','L4','L5','L6','T1','C1'] as const).map((rule) => ({ rule, passed: true, status: 'pass' as const, reason: 'checked' })) }] },
    selectedThumbnailId: 'best_contrast',
    audioVoicePath: 'text_led' as const, // batch123 known voice source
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
      // Batch 103: spelled counting line now reads as a spelled
      // phone (screened, unmeasured) — dense-speech filler uses
      // ordinary words at the same 20-word density instead.
      voiceoverLine: 'your savings leak quietly every single month while rent keeps rising and prices climb higher daily without any warning sign',
      soundCue: 'Cut', safeZoneNote: 'Center',
    }],
  });
  const audio = dense.reasons.find((r) => r.factor === 'spoken_audio');
  assert.ok(audio && audio.points <= 1.0, `dense speech points ${audio?.points}`);
  const screen = dense.reasons.find((r) => r.factor === 'on_screen');
  // 4-word caption, no number on screen, no real frame: base 1.8, no +0.7 metadata bonus.
  assert.equal(screen?.points, 1.8);
});

// ── Batch 34: negation flip, fake frame evidence, Hindi/Unicode ──

const b34Scene = (o: Record<string, unknown> = {}): ReelScene => ({
  sceneNumber: 1, durationSec: 3, visualSourceType: 'licensed_stock',
  visualDescription: '', onScreenCaption: '', voiceoverLine: '',
  soundCue: '', safeZoneNote: '', ...o,
} as ReelScene);

test('batch34: negation flip earns no hook credit; matching negation does', () => {
  const flipped = computeHookScore({
    hook: 'Never buy this index fund today',
    scenes: [b34Scene({ onScreenCaption: 'Buy this index fund today now', voiceoverLine: 'Buy this index fund today now' })],
  });
  assert.equal(flipped.hookAppearsInFirst3Sec, false);
  assert.ok(flipped.score < 4, `flipped score ${flipped.score}`);
  assert.equal(flipped.reasons.find((r) => r.factor === 'hook_in_first_3s')?.points, 0);
  assert.match(flipped.reasons[2].evidence, /Negation mismatch/);
  const matching = computeHookScore({
    hook: 'Never buy this index fund today',
    scenes: [b34Scene({ onScreenCaption: 'Never buy this index fund today', voiceoverLine: 'Never buy this index fund today' })],
  });
  assert.equal(matching.hookAppearsInFirst3Sec, true);
  assert.ok(matching.score >= 8.5);
  assert.equal(hookNegationMismatch('मत खरीदो यह फंड', 'खरीदो यह फंड अभी'), true);
});

test('batch34: Hindi hook tokenises and appears verbatim', () => {
  const hindi = computeHookScore({
    hook: 'मेरा किराया वेतन खा गया',
    scenes: [b34Scene({ onScreenCaption: 'मेरा किराया वेतन खा गया', voiceoverLine: 'मेरा किराया वेतन खा गया' })],
  });
  assert.equal(hindi.hookAppearsInFirst3Sec, true);
  assert.ok(hindi.score >= 8.5, `hindi score ${hindi.score}`);
  const absent = computeHookScore({
    hook: 'मेरा किराया वेतन खा गया',
    scenes: [b34Scene({ onScreenCaption: 'कुछ और ही बात है यहाँ', voiceoverLine: 'कुछ और ही बात है यहाँ' })],
  });
  assert.equal(absent.hookAppearsInFirst3Sec, false);
});

test('batch34: fake frame/transcript evidence earns nothing and is never quoted as confirms', () => {
  const fake = computeHookScore({
    hook: 'Rent ate my salary',
    scenes: [b34Scene({ onScreenCaption: 'Rent ate my salary', voiceoverLine: 'Rent ate my salary' })],
    eyesAndEars: {
      frames: [{ timestampSec: -99, visionModel: undefined, onScreenText: 'Rent ate my salary', action: 'invented', thumbnailScore: 999 }],
      transcriptLines: [{ startSec: -50, endSec: -49, text: 'Rent ate my salary' }],
    } as never,
  });
  assert.ok(!fake.reasons[0].evidence.includes('sampled frame confirms'));
  assert.equal(fake.reasons[0].points, 1.8); // no frame specific-detail bonus
  assert.equal(isUsableFrameEvidence({ timestampSec: 1, visionModel: 'gemini-x', thumbnailScore: 8 }, 10), true);
  assert.equal(isUsableFrameEvidence({ timestampSec: 1, visionModel: 'unavailable', thumbnailScore: 8 }, 10), false);
  assert.equal(isUsableFrameEvidence({ timestampSec: NaN, visionModel: 'gemini-x', thumbnailScore: 999 }, 10), false);
  const thumbs = buildThumbnailOptionsBlueprint({
    hook: 'Rent ate salary',
    scenes: [b34Scene({ durationSec: 10 })],
    eyesAndEars: {
      frames: [{ timestampSec: NaN, visionModel: 'made-up', thumbnailScore: 999, action: 'invented' }],
      recommendedThumbnailFrameIndex: 0, transcriptLines: [],
    } as never,
  });
  assert.ok(thumbs.every((t) => Number.isFinite(t.frameTimeSec) && t.frameTimeSec >= 0 && t.frameTimeSec <= 10));
  assert.ok(!thumbs[1].reason.includes('999/10'));
});

test('batch34: late caption and sub-0.5s clamp earn no first-3s credit', () => {
  const lateScenes = [
    b34Scene({ durationSec: 2.99 }),
    b34Scene({ sceneNumber: 2, durationSec: 10, onScreenCaption: 'Rent ate my salary', voiceoverLine: 'Rent ate my salary' }),
  ];
  const late = computeHookScore({ hook: 'Rent ate my salary', scenes: lateScenes });
  assert.equal(late.hookAppearsInFirst3Sec, false);
  assert.ok(late.score < 4, `late score ${late.score}`);
  assert.ok(first3HookOverlapSec('Rent ate my salary', lateScenes) < 0.5);
  assert.ok(first3HookOverlapSec('Rent ate my salary', [b34Scene({ durationSec: 2.5, onScreenCaption: 'Rent ate my salary' })]) >= 0.5);
});

test('batch34: retention without a hook score is unmeasured, never low-risk', () => {
  const ret = computeRetentionRead([
    b34Scene({ durationSec: 2 }),
    b34Scene({ sceneNumber: 2, durationSec: 2 }),
    b34Scene({ sceneNumber: 3, durationSec: 2 }),
  ]);
  assert.equal(ret.points[0].risk, 'moderate');
  assert.match(ret.points[0].reason, /unmeasured/);
  assert.ok(!ret.points[0].reason.includes('puts the hook on screen immediately'));
});
