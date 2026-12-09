import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReelDisclosureManifest,
  checkAsciBrandDisclosure,
  evaluateBriefCrossCheck,
  validateMaterialLicence,
} from './briefCrossCheck';
import type { CreatorWorkspace, GeminiKeySourcesStatus, SetupServiceCheck } from '../types/studio';

function makeWorkspace(overrides: Partial<CreatorWorkspace> = {}): CreatorWorkspace {
  return {
    id: 'dead_deeds',
    handle: '@dead_deeds',
    displayName: 'Naman Kumar Chotia (@dead_deeds)',
    roleLabel: 'Stage 1 Proof Account',
    niche: 'Late-night reflections',
    autoPublishEnabled: false,
    publishingPolicyDecision: 'manual_handover_only',
    systemPaused: false,
    geminiKeySource: 'platform',
    costLimits: { maxPerReelUsd: 0.25, maxDailyUsd: 2.0, maxMonthlyUsd: 5.0 },
    overnightInbox: { status: 'missed', note: 'No overnight scheduler configured.' },
    accountHealth: {
      accountType: 'Personal (switch to Public Creator recommended)',
      recommendationEligible: 'Unknown — Instagram API not connected yet',
      trialReelsUnlocked: false,
      policyWatchLastChecked: '2026-12-05',
      warnings: [],
    },
    baseline: {
      measuredDate: '2026-12-05',
      followers: 3,
      carouselPosts: 2,
      reelsPublished: 0,
      views28d: 15,
      sourceNote: 'Typed directly by Naman on 5 Dec 2026.',
    },
    voiceProfile: {
      tone: 'Quiet 11 PM friend',
      languageMix: 'English + Hinglish',
      pacing: 'Short lines',
      audience: 'India 18-28',
      activeHours: '22:30-01:30 IST',
      dos: ['Be honest'],
      donts: ['No unlock/transform'],
      offLimitsTopics: ['Hate'],
      safetyLevel: 'balanced',
      weeklyTargetReels: 3,
      ttsVoiceName: 'Charon',
      ttsStyleDirection: 'Calm',
      learnedEdits: [],
      pendingProposals: [],
      historySnapshots: [],
    },
    materials: [
      {
        id: 'mat-1',
        title: 'Carousel #1',
        kind: 'past_carousel',
        origin: 'creator_original',
        source: '@dead_deeds Instagram',
        creatorCredit: '@dead_deeds',
        licence: 'Creator Owned — Full Commercial Rights',
        commercialAllowed: true,
        addedAt: '2026-12-05T00:00:00.000Z',
        tags: ['creator_original'],
      },
    ],
    reelRuns: [
      {
        id: 'run-live-1',
        creatorId: 'dead_deeds',
        createdAt: '2026-12-05T20:00:00.000Z',
        durationMs: 12000,
        decision: 'made',
        recommendedFormat: 'reel',
        formatReason: 'Short vertical observation.',
        title: '12:30 am scrolling',
        hook: '12:30 am and your thumb keeps moving',
        caption: 'quiet night check',
        captionOptions: [],
        hashtags: ['#deaddeeds'],
        suggestedPostTimeIst: '12:30 AM IST',
        trendsChecked: [],
        trendFreshnessNote: 'Creator material only',
        council: [],
        usedCreatorMaterialIds: ['mat-1'],
        scenes: [
          {
            sceneNumber: 1,
            durationSec: 5,
            visualSourceType: 'creator_original',
            visualAssetId: 'mat-1',
            visualDescription: 'Dim desk',
            onScreenCaption: '12:30 am and your thumb keeps moving',
            voiceoverLine: 'Twelve thirty am and your thumb keeps moving.',
            soundCue: 'No music',
            safeZoneNote: 'Center',
          },
        ],
        audioTrackNote: 'Voiceover only — no music attached.',
        aiDisclosure: {
          usesAiVisuals: false,
          usesAiVoice: true,
          voiceCloned: false,
          disclosureText: 'Prebuilt synthetic voiceover disclosed; no voice cloning.',
          platformFlags: ['Instagram: is_ai_generated=true', 'YouTube: altered/synthetic content = Yes'],
        },
        versions: [],
        costBreakdown: [
          {
            stage: '2. Script',
            model: 'gemini-3.1-flash-lite',
            inputTokens: 1000,
            outputTokens: 500,
            thoughtTokens: 0,
            groundingRequests: 0,
            costUsd: 0.004,
            costInr: 0.34,
          },
        ],
        totalCostUsd: 0.005733,
        totalCostInr: 0.49,
        keySource: 'platform',
        keySourceLabel: 'Platform Gemini Key (GEMINI_API_KEY)',
        approvalStatus: 'pending_creator_approval',
      },
    ],
    inbox: [
      {
        id: 'inb-brand',
        creatorId: 'dead_deeds',
        channel: 'instagram_dm',
        senderHandle: '@brand',
        receivedAt: '2026-12-05T18:00:00.000Z',
        rawText: 'Paid collab?',
        category: 'brand_enquiry',
        priorityRank: 2,
        safetyFlag: 'none',
        aiDraftBlocked: false,
        asciDisclosureReminder: 'ASCI #Ad required.',
        draftedReply: 'share the brief here. paid posts include #Ad disclosure.',
        status: 'pending_approval',
        triageReasoning: 'Brand enquiry',
        costUsd: 0,
      },
    ],
    outcomes: [],
    auditLog: [],
    mistakesLog: [],
    ...overrides,
  };
}

const DEFAULT_KEY_SOURCES: GeminiKeySourcesStatus = {
  platform: {
    configured: true,
    masked: 'Configured (ends in …1234)',
    envVar: 'GEMINI_API_KEY',
    label: 'Platform Gemini Key (GEMINI_API_KEY)',
  },
  user_env: {
    configured: false,
    masked: null,
    envVar: 'USER_GEMINI_API_KEY',
    label: 'My Own Local Key (USER_GEMINI_API_KEY)',
  },
};

const DEFAULT_SETUP_CHECKS: SetupServiceCheck[] = [
  { id: 'local-runtime', name: 'Node', category: 'local_tool', status: 'Working', checkedAt: '2026-12-05', detail: 'Node v22' },
  { id: 'local-ffmpeg', name: 'FFmpeg', category: 'local_tool', status: 'Working', checkedAt: '2026-12-05', detail: 'ffmpeg 7.1' },
  { id: 'instagram-api', name: 'IG', category: 'platform', status: 'Not connected yet', checkedAt: '2026-12-05', detail: 'Not connected' },
  { id: 'youtube-api', name: 'YT', category: 'platform', status: 'Not connected yet', checkedAt: '2026-12-05', detail: 'Not connected' },
  { id: 'pexels-api', name: 'Pexels', category: 'media', status: 'Not connected yet', checkedAt: '2026-12-05', detail: 'Not connected' },
  { id: 'pixabay-api', name: 'Pixabay', category: 'media', status: 'Not connected yet', checkedAt: '2026-12-05', detail: 'Not connected' },
  { id: 'elevenlabs-api', name: 'ElevenLabs', category: 'media', status: 'Not connected yet', checkedAt: '2026-12-05', detail: 'Not connected' },
];

test('validateMaterialLicence blocks placeholder and non-commercial strings when commercialAllowed=true', () => {
  assert.equal(
    validateMaterialLicence({
      source: 'Upload',
      creatorCredit: '@dead_deeds',
      licence: 'Verify Commercial Licence (e.g., Openverse CC0)',
      commercialAllowed: true,
    }).valid,
    false
  );
  assert.equal(
    validateMaterialLicence({
      source: 'ElevenLabs',
      creatorCredit: 'ElevenLabs',
      licence: 'ElevenLabs Free Plan',
      commercialAllowed: true,
    }).valid,
    false
  );
  assert.equal(
    validateMaterialLicence({
      source: 'Openverse Freesound',
      creatorCredit: 'Artist',
      licence: 'CC0 Public Domain (verified on source page)',
      commercialAllowed: true,
    }).valid,
    true
  );
  // Non-commercial allowed to be stored ONLY if commercialAllowed=false (excluded from generation)
  assert.equal(
    validateMaterialLicence({
      source: 'Reference',
      creatorCredit: 'Artist',
      licence: 'Non-Commercial Reference Only',
      commercialAllowed: false,
    }).valid,
    true
  );
  // The codebase's own "licence unknown" label is not a confirmed
  // commercial licence (regression: pattern only matched the
  // reversed "unknown licence" word order).
  assert.equal(
    validateMaterialLicence({
      source: 'Instagram download',
      creatorCredit: 'Some Creator',
      licence: 'licence unknown',
      commercialAllowed: true,
    }).valid,
    false
  );
  assert.equal(
    validateMaterialLicence({
      source: 'Instagram download',
      creatorCredit: 'Some Creator',
      licence: 'licence unknown',
      commercialAllowed: false,
    }).valid,
    true
  );
});

test('checkAsciBrandDisclosure warns when #Ad disclosure is removed from brand reply', () => {
  assert.equal(checkAsciBrandDisclosure('Sure, email me the brief. Any paid post includes #Ad disclosure.').hasDisclosure, true);
  assert.equal(checkAsciBrandDisclosure('Sure, send me the brief and deliverables here.').hasDisclosure, false);
});

test('evaluateBriefCrossCheck honestly returns 6 PASS, 4 PARTIAL (external blockers), 0 FAIL on healthy workspace', () => {
  const report = evaluateBriefCrossCheck({
    workspace: makeWorkspace(),
    otherWorkspaces: [makeWorkspace({ id: 'studio_demo_ananya', materials: [], reelRuns: [], inbox: [] })],
    setupChecks: DEFAULT_SETUP_CHECKS,
    keySources: DEFAULT_KEY_SOURCES,
    storagePathExists: true,
    pathTraversalRejected: true,
    mainPyExists: false,
    liveGeminiProbe: {
      primaryOk: false,
      primaryDetail: 'HTTP 429 RESOURCE_EXHAUSTED FreeTier limit=20',
      fallbackOk: true,
      fallbackDetail: 'Connected gemini-3.1-flash-lite in 310ms',
      ttsOk: true,
      ttsDetail: 'Connected gemini-3.8-flash-lite-tts in 950ms',
      groundingOk: false,
      groundingDetail: 'HTTP 429 RESOURCE_EXHAUSTED',
    },
  });

  assert.equal(report.totalChecks, 10);
  assert.equal(report.passedCount, 6);
  assert.equal(report.partialCount, 4);
  assert.equal(report.failedCount, 0);
  assert.equal(report.items.find((i) => i.id === 's23-trust')?.status, 'PASS');
  assert.equal(report.items.find((i) => i.id === 's23-platform')?.status, 'PARTIAL');
  assert.equal(report.items.find((i) => i.id === 's23-licences')?.status, 'PARTIAL');
  assert.equal(report.items.find((i) => i.id === 's23-ai-honesty')?.status, 'PASS');
  assert.equal(report.items.find((i) => i.id === 's23-privacy')?.status, 'PARTIAL');
  assert.equal(report.items.find((i) => i.id === 's23-security')?.status, 'PASS');
  assert.equal(report.items.find((i) => i.id === 's23-claims')?.status, 'PASS');
  assert.equal(report.items.find((i) => i.id === 's23-costs')?.status, 'PASS');
  assert.equal(report.items.find((i) => i.id === 's23-where')?.status, 'PASS');
  assert.equal(report.items.find((i) => i.id === 's26-recheck')?.status, 'PARTIAL');
});

test('evaluateBriefCrossCheck catches real defects ($0.01 cap, unverified licence, cross-tenant leak)', () => {
  const brokenWs = makeWorkspace({
    publishingPolicyDecision: 'undecided',
    costLimits: { maxPerReelUsd: 0.01, maxDailyUsd: 2.0, maxMonthlyUsd: 5.0 },
    materials: [
      {
        id: 'mat-shared',
        title: 'Unverified Track',
        kind: 'licensed_music_track',
        origin: 'licensed_audio',
        source: 'Upload',
        creatorCredit: 'Unknown',
        licence: 'Verify Commercial Licence',
        commercialAllowed: true,
        addedAt: '2026-12-05T00:00:00.000Z',
        tags: [],
      },
    ],
  });
  const otherWs = makeWorkspace({
    id: 'other_creator',
    materials: [{ ...brokenWs.materials[0] }],
    reelRuns: [],
    inbox: [],
  });

  const report = evaluateBriefCrossCheck({
    workspace: brokenWs,
    otherWorkspaces: [otherWs],
    setupChecks: DEFAULT_SETUP_CHECKS,
    keySources: DEFAULT_KEY_SOURCES,
    storagePathExists: true,
    pathTraversalRejected: true,
    mainPyExists: false,
  });

  assert.equal(report.items.find((i) => i.id === 's23-trust')?.status, 'PARTIAL');
  assert.equal(report.items.find((i) => i.id === 's23-licences')?.status, 'FAIL');
  assert.equal(report.items.find((i) => i.id === 's23-costs')?.status, 'FAIL');
  assert.equal(report.items.find((i) => i.id === 's23-where')?.status, 'FAIL');
  assert.equal(report.failedCount, 3);
});

test('buildReelDisclosureManifest outputs complete provenance & AI disclosure JSON', () => {
  const ws = makeWorkspace();
  const manifest = buildReelDisclosureManifest(ws.reelRuns[0], ws.materials, ws.handle);
  assert.equal(manifest.autoPublishEnabled, false);
  assert.equal((manifest.aiDisclosure as { voiceCloned: boolean }).voiceCloned, false);
  assert.equal((manifest.assetsProvenance as unknown[]).length, 1);
});
