import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KARAOKE_STYLE_LIST,
  buildClipHandoverPack,
  buildSafeHashtagPack,
  buildSavedReelsPromptContext,
  computeClipRetentionCurve,
  computeLocalAnalytics,
  computeReframeCropBox,
  computeWordTimings,
  createDefaultBrandKit,
  parseBatchTopicsInput,
  sanitizeBrandKit,
} from './desktopFeatures';
import type { PostOutcome, ReelRun, SavedReelReference, ScheduledPostItem } from '../types/studio';

function makeSampleRun(overrides: Partial<ReelRun> = {}): ReelRun {
  return {
    id: 'run-sample-1',
    creatorId: 'dead_deeds',
    createdAt: '2026-12-06T06:00:00.000Z',
    durationMs: 12000,
    decision: 'made',
    recommendedFormat: 'reel',
    formatReason: 'Short late-night reflection.',
    title: 'the 1 am ceiling',
    hook: '1 am is only quiet because you stopped scrolling.',
    caption: '1 am is only quiet because you finally stopped scrolling. #deaddeeds',
    captionOptions: [
      {
        id: 'cap-quiet',
        style: 'quiet_11pm',
        label: 'Style 1 — Quiet 11 PM',
        text: '1 am is only quiet because you finally stopped scrolling. #deaddeeds',
        lintPassed: true,
        lintIssues: [],
      },
    ],
    hashtags: ['#deaddeeds'],
    suggestedPostTimeIst: '12:30 AM IST',
    trendsChecked: [],
    trendFreshnessNote: 'Creator material only.',
    council: [],
    usedCreatorMaterialIds: [],
    scenes: [
      {
        sceneNumber: 1,
        durationSec: 4.47,
        beatCount: 12,
        beatSynced: true,
        visualSourceType: 'creator_original',
        visualDescription: 'Desk at night',
        onScreenCaption: '1 am is only quiet because you stopped scrolling.',
        voiceoverLine: '1 am is only quiet because you stopped scrolling.',
        soundCue: 'Drum Beat Loop (161 BPM)',
        safeZoneNote: 'Center safe zone',
      },
      {
        sceneNumber: 2,
        durationSec: 4.47,
        beatCount: 12,
        beatSynced: true,
        visualSourceType: 'creator_original',
        visualDescription: 'Phone face down',
        onScreenCaption: 'put the screen face down for ten seconds.',
        voiceoverLine: 'put the screen face down for ten seconds.',
        soundCue: 'Drum Beat Loop (161 BPM)',
        safeZoneNote: 'Center safe zone',
      },
    ],
    audioTrackNote: 'Licensed track Drum Beat Loop (161 BPM).',
    musicTrack: {
      assetId: 'mat-ov-1',
      title: 'Drum Beat Loop',
      creatorCredit: 'NotKoby',
      licence: 'CC0 1.0',
      bpm: 161,
      beatSynced: true,
      beatSyncNote: 'Snapped to 161 BPM',
      volumeRatio: 0.16,
    },
    aiDisclosure: {
      usesAiVisuals: false,
      usesAiVoice: false,
      voiceCloned: false,
      disclosureText: 'No AI voice or visuals.',
      platformFlags: [],
    },
    critique: {
      verdict: 'PASS',
      overallScore: 8.1,
      hook2SecScore: 8.2,
      soundOffReadabilityScore: 8.8,
      voiceAuthenticityScore: 8.0,
      originalityVsSlopScore: 7.9,
      audioMatchScore: 7.8,
      nightComfortScore: 8.5,
      strangerSummary: 'Quiet and real.',
      pictureReview: 'Clean night framing.',
      soundReview: 'Matches beat.',
      failedReasons: [],
      suggestedFix: 'None.',
      reviewerModel: 'gemini-3.1-flash-lite',
      singleProviderNotice: 'Single provider.',
    },
    versions: [],
    costBreakdown: [],
    totalCostUsd: 0.002712,
    totalCostInr: 0.23,
    approvalStatus: 'pending_creator_approval',
    ...overrides,
  };
}

test('KARAOKE_STYLE_LIST provides at least 4 distinct caption styles', () => {
  assert.ok(KARAOKE_STYLE_LIST.length >= 4);
  const ids = new Set(KARAOKE_STYLE_LIST.map((s) => s.id));
  assert.equal(ids.has('quiet_11pm'), true);
  assert.equal(ids.has('bold_pop'), true);
  assert.equal(ids.has('minimal'), true);
  assert.equal(ids.has('hinglish'), true);
});

test('computeWordTimings produces monotonic word timestamps covering the full scene duration', () => {
  const words = computeWordTimings('1 am feels quieter. phone face down.', 4.5, 2.0);
  assert.equal(words.length, 7);
  assert.equal(words[0].startSec, 2.0);
  assert.equal(words[words.length - 1].endSec, 6.5);
  for (let i = 1; i < words.length; i++) {
    assert.ok(words[i].startSec >= words[i - 1].startSec);
    assert.ok(words[i].endSec > words[i].startSec);
  }
});

test('computeReframeCropBox produces exact 9:16 crop centered on subject and clamped inside bounds', () => {
  // 1920x1080 landscape centered at x=0.5 -> cropW = 606 (even), cropH = 1080
  const centerCrop = computeReframeCropBox(1920, 1080, 0.5, 0.5);
  assert.equal(centerCrop.height, 1080);
  assert.equal(centerCrop.width % 2, 0);
  assert.ok(Math.abs(centerCrop.width / centerCrop.height - 9 / 16) < 0.01);
  assert.ok(centerCrop.x > 600 && centerCrop.x < 700);
  assert.equal(centerCrop.y, 0);

  // Extreme left edge (subjectX=0) clamps x to 0
  const leftCrop = computeReframeCropBox(1920, 1080, 0.0, 0.5);
  assert.equal(leftCrop.x, 0);

  // Extreme right edge (subjectX=1) clamps x + width <= 1920
  const rightCrop = computeReframeCropBox(1920, 1080, 1.0, 0.5);
  assert.equal(rightCrop.x + rightCrop.width, 1920);
});

test('buildSavedReelsPromptContext strictly returns empty string when toggle is OFF', () => {
  const refs: SavedReelReference[] = [
    {
      id: 'sr-1',
      title: 'Midnight chai silence',
      creatorHandle: '@someone',
      hookNote: '2-second pause before whisper',
      pacingNote: '4 cuts in 14s',
      whySaved: 'Great night mood',
      addedAt: '2026-12-06T00:00:00.000Z',
    },
  ];
  assert.equal(buildSavedReelsPromptContext(false, refs), '');
  const enabledOut = buildSavedReelsPromptContext(true, refs);
  assert.ok(enabledOut.includes('SAVED_REELS_REFERENCE'));
  assert.ok(enabledOut.includes('Midnight chai silence'));
});

test('sanitizeBrandKit rejects invalid hex strings and clamps scrim opacity', () => {
  const clean = sanitizeBrandKit({
    backgroundHex: 'not-a-hex',
    textHex: '#f5f5f5',
    accentHex: 'javascript:alert(1)',
    scrimOpacity: 5.0,
    fontFamily: 'Georgia',
    defaultCaptionStyle: 'hinglish',
    defaultMusicMood: 'phonk',
  });
  const def = createDefaultBrandKit();
  assert.equal(clean.backgroundHex, def.backgroundHex);
  assert.equal(clean.textHex, '#F5F5F5');
  assert.equal(clean.accentHex, def.accentHex);
  assert.equal(clean.scrimOpacity, 0.85);
  assert.equal(clean.fontFamily, 'Georgia');
  assert.equal(clean.defaultCaptionStyle, 'hinglish');
  assert.equal(clean.defaultMusicMood, 'phonk');
});

test('computeClipRetentionCurve respects 7.2/10 release bar and returns honest estimate points', () => {
  const passRun = makeSampleRun();
  const passCurve = computeClipRetentionCurve(passRun);
  assert.equal(passCurve.isEstimate, true);
  assert.equal(passCurve.meetsReleaseBar, true);
  assert.equal(passCurve.points.length, 2);
  assert.ok(passCurve.points[0].estimatedRetentionPct <= 100);
  assert.ok(passCurve.points[1].estimatedRetentionPct <= passCurve.points[0].estimatedRetentionPct);

  const failRun = makeSampleRun({
    critique: {
      ...passRun.critique!,
      verdict: 'FAIL',
      overallScore: 5.3,
      hook2SecScore: 4.5,
    },
  });
  const failCurve = computeClipRetentionCurve(failRun);
  assert.equal(failCurve.meetsReleaseBar, false);
  assert.ok(failCurve.estimatedCompletionPct < passCurve.estimatedCompletionPct);
});

test('buildSafeHashtagPack enforces max-1-hashtag rule and excludes hype tags', () => {
  const run = makeSampleRun({ hashtags: ['#deaddeeds'] });
  const pack = buildSafeHashtagPack(run, '@dead_deeds');
  assert.equal(pack.primaryRecommendedTag, '#deaddeeds');
  assert.ok(pack.ruleNote.includes('at most 1 hashtag'));
  for (const tag of [pack.primaryRecommendedTag, ...pack.optionalSinglePickAlternatives]) {
    assert.ok(!/#(grind|hustle|motivation|viral)/i.test(tag));
  }

  const handover = buildClipHandoverPack(run, '@dead_deeds', createDefaultBrandKit(), true);
  assert.equal(handover.runId, 'run-sample-1');
  assert.equal(handover.coverPngIncluded, true);
  // Licence sheet + QA line from recorded data only (#10)
  const sheet = handover.licenceSheet as Array<{ role: string; licence: string }>;
  assert.ok(sheet.some((a) => a.role === 'Music'));
  const qa = handover.qa as { durationSec: number; sceneCount: number; loudness: unknown };
  assert.equal(qa.sceneCount, 2);
  assert.equal(qa.durationSec, 8.9);
});

test('computeLocalAnalytics excludes calibration fixture from live stats and computes exact pass rate & cost', () => {
  const cal = makeSampleRun({ id: 'run-calibration-fail', totalCostUsd: 0, totalCostInr: 0 });
  const r1 = makeSampleRun({ id: 'run-1', totalCostUsd: 0.004, totalCostInr: 0.34 });
  const r2 = makeSampleRun({
    id: 'run-2',
    totalCostUsd: 0.002,
    totalCostInr: 0.17,
    critique: { ...r1.critique!, verdict: 'FAIL', overallScore: 5.0 },
  });
  const sched: ScheduledPostItem[] = [
    {
      id: 'sch-1',
      reelRunId: 'run-1',
      reelTitle: 'the 1 am ceiling',
      platform: 'Instagram Reels',
      scheduledDateTimeIst: '2026-12-07 22:30 IST',
      caption: '1 am is quiet. #deaddeeds',
      status: 'manual_handover_scheduled',
      deliveryMode: 'manual_handover',
      createdAt: '2026-12-06T06:00:00.000Z',
      updatedAt: '2026-12-06T06:00:00.000Z',
    },
  ];
  const outcomes: PostOutcome[] = [];
  const stats = computeLocalAnalytics([r2, r1, cal], outcomes, sched);
  assert.equal(stats.totalRuns, 3);
  assert.equal(stats.liveRunsCount, 2);
  assert.equal(stats.calibrationFixturesCount, 1);
  assert.equal(stats.passedCritiqueCount, 1);
  assert.equal(stats.failedCritiqueCount, 1);
  assert.equal(stats.passRatePct, 50);
  assert.equal(stats.totalSpentUsd, 0.006);
  assert.equal(stats.scheduledCount, 1);
  assert.equal(stats.critiqueTrend.length, 2);
});

test('parseBatchTopicsInput splits bulleted/numbered multi-line input cleanly', () => {
  const items = parseBatchTopicsInput('1. Why 1 AM hits different\n- Starting from 3 followers\n\n  x\n3) Phone face down');
  assert.deepEqual(items, [
    'Why 1 AM hits different',
    'Starting from 3 followers',
    'Phone face down',
  ]);
});

// ── Batch 8: handover pack never exports a contradictory disclosure ─
test('handover pack: human take labelled synthetic is corrected in the pack', () => {
  const run = makeSampleRun({
    audioVoicePath: 'human_take',
    audioWavBase64: 'AAAA',
    audioVoiceName: 'Human recorded take',
    aiDisclosure: {
      usesAiVisuals: false,
      usesAiVoice: true,
      voiceCloned: false,
      disclosureText:
        'AI Disclosure: Uses prebuilt synthetic voice (Human recorded take, never cloned). Keep platform AI disclosure enabled when uploading.',
      platformFlags: ['Instagram: Enable "AI Info" label'],
    },
  } as Partial<ReelRun>);
  const pack = buildClipHandoverPack(run, '@creator', createDefaultBrandKit(), false) as {
    aiDisclosure: { usesAiVoice: boolean; disclosureText: string };
    voiceDisclosure: { kind: string };
  };
  assert.equal(pack.aiDisclosure.usesAiVoice, false);
  assert.match(pack.aiDisclosure.disclosureText, /human-recorded voice/);
  assert.equal(pack.voiceDisclosure.kind, 'human_recorded');
});

test('handover pack: TTS stays synthetic-disclosed', () => {
  const run = makeSampleRun({
    audioVoicePath: 'gemini_tts',
    audioWavBase64: 'AAAA',
    audioVoiceName: 'Charon',
    aiDisclosure: {
      usesAiVisuals: false,
      usesAiVoice: true,
      voiceCloned: false,
      disclosureText:
        'AI Disclosure: Uses prebuilt synthetic voice (Charon, never cloned). Keep platform AI disclosure enabled when uploading.',
      platformFlags: ['Instagram: Enable "AI Info" label'],
    },
  } as Partial<ReelRun>);
  const pack = buildClipHandoverPack(run, '@creator', createDefaultBrandKit(), false) as {
    aiDisclosure: { usesAiVoice: boolean; disclosureText: string };
    voiceDisclosure: { kind: string };
  };
  assert.equal(pack.aiDisclosure.usesAiVoice, true);
  assert.match(pack.aiDisclosure.disclosureText, /prebuilt synthetic voice/);
  assert.equal(pack.voiceDisclosure.kind, 'synthetic_tts');
});
