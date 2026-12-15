import fs from 'fs';
import path from 'path';
import type {
  AuditEvent,
  CreatorSummary,
  CreatorWorkspace,
  MistakeRecord,
  ReelRun,
} from '../src/types/studio';
import { normalizeAndLintCaption } from '../src/lib/captionRules';
import { buildTechnicalChecks } from '../src/lib/critiqueRules';
import {
  DEFAULT_COST_LIMITS,
  getKeySourceDisplayLabel,
} from '../src/lib/costCalculator';
import { createDefaultBrandKit, sanitizeBrandKit } from '../src/lib/desktopFeatures';
import { correctRunDisclosure, scriptHashForLines } from '../src/lib/humanVoice';
import {
  emptyCostLedger,
  isCostLedger,
  ledgerSpend,
  recordCost,
  seedCostLedgerFromAudit,
  type CostLedger,
  type CostProvenance,
} from './costLedger';

export type { CostLedger, CostProvenance };
import { auditEventHash } from './opsHealth';
import { sanitizeScriptAuditRecord } from '../src/lib/scriptAuditGate';
import { sanitizeAudioHookEvidence } from '../src/lib/audioHookEvidence';
import { sanitizeVisualEvidence } from '../src/lib/visualEvidence';
import { sanitizeDuckingEnvelope } from '../src/lib/duckingEnvelope';
import { sanitizeNightLuminanceSamples } from '../src/lib/nightLuminance';
import { sanitizeCompositeNightRecord, sanitizeNightSamplerRecord } from '../src/lib/nightSampler';
import { sanitizeStockLicencePicks } from '../src/lib/stockLicenceRecord';
import {
  appendPersistedTrialRecord,
  sanitizePersistedTrialRecord,
  sanitizePersistedTrialRecords,
  type PersistedTrialRecord,
} from '../src/lib/batch25Calendar';

export type { PersistedTrialRecord };

/**
 * The ledger rides on the workspace JSON as `costLedger`. It is not yet in
 * the CreatorWorkspace type (src/types/studio.ts — coordinator to add
 * `costLedger?: CostLedger`); access goes through these helpers so the
 * shape stays validated in one place.
 */
type WorkspaceWithLedger = CreatorWorkspace & { costLedger?: CostLedger };

/** Batch 78 (batch77 hunt #6): corrupt/getter workspace spend is
 * unmeasured (NaN windows via a deliberately inconsistent ledger)
 * so cost caps block — never a throw, never silent $0. */
const unmeasuredLedger = (): CostLedger =>
  ({ ...emptyCostLedger(), totalUsd: NaN, unknownCostEvents: 1 });
export function getCostLedger(ws: CreatorWorkspace): CostLedger {
  try {
    if (!ws || typeof ws !== 'object' || Array.isArray(ws)) return unmeasuredLedger();
    const holder = ws as WorkspaceWithLedger;
    const existing = holder.costLedger;
    if (isCostLedger(existing)) return existing;
    const log = ws.auditLog;
    if (log !== undefined && log !== null && !Array.isArray(log)) return unmeasuredLedger();
    const seeded = seedCostLedgerFromAudit(
      (Array.isArray(log) ? log.slice(0, 5000) : []) as never);
    if (Array.isArray(log) && log.length > 5000) {
      seeded.unknownCostEvents += log.length - 5000;
    }
    holder.costLedger = seeded;
    if (holder.costLedger !== seeded) return unmeasuredLedger();
    return seeded;
  } catch {
    return unmeasuredLedger();
  }
}

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const SAFE_ID_REGEX = /^[a-z0-9][a-z0-9_-]{1,39}$/;

export function isValidCreatorId(id: string): boolean {
  return typeof id === 'string' && SAFE_ID_REGEX.test(id);
}

function resolveWorkspacePath(creatorId: string): string {
  if (!isValidCreatorId(creatorId)) {
    throw new Error('Invalid creator ID. Use 2-40 lowercase letters, numbers, hyphens, or underscores.');
  }
  const dir = path.resolve(DATA_ROOT, creatorId);
  if (!dir.startsWith(DATA_ROOT + path.sep)) {
    throw new Error('Path traversal rejected.');
  }
  return path.join(dir, 'workspace.json');
}

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

const DEFAULT_MISTAKES_LOG: MistakeRecord[] = [
  {
    id: 'ms-01',
    date: '2026-12-05',
    area: 'content',
    mistake: 'Used a procedural Web Audio sine/triangle oscillator drone as background music in exported Reels.',
    rootCause: 'Shortcut to fill silence when no licensed human-recorded audio track was attached.',
    fixApplied: 'Removed all synthetic oscillator drones completely. Reels without a creator-attached licensed track now run honestly as voice-only or text-led and state "No music" plainly.',
    verifiedStatus: 'verified',
    verificationEvidence: 'ReelCanvasPlayer.tsx exports clean voice-only or licensed-track + separate no-music WebM.',
  },
  {
    id: 'ms-02',
    date: '2026-12-05',
    area: 'thinking',
    mistake: 'Three consecutive Reel runs repeated the same title ("The 1 AM Ceiling").',
    rootCause: 'Council prompt did not receive a summary of recently generated run titles and hooks.',
    fixApplied: 'Injected last 8 run titles/hooks into the Council prompt with explicit anti-repetition rule to rotate to unused material or vote pass.',
    verifiedStatus: 'verified',
    verificationEvidence: 'Next run cleanly rotated to "Starting at 3 Followers" and rework produced "Ten Minutes Across the Room".',
  },
  {
    id: 'ms-03',
    date: '2026-12-05',
    area: 'operations',
    mistake: 'Google Search Grounding returned HTTP 429 RESOURCE_EXHAUSTED on free-tier container key and crashed the pipeline with raw JSON.',
    rootCause: 'Unchecked exception when search grounding quota was exhausted.',
    fixApplied: 'Caught grounding 429 explicitly, logged exact status/date as stale/unavailable, refused to invent fake web trends from memory, and exposed live Grounding status on the Setup page.',
    verifiedStatus: 'verified',
    verificationEvidence: 'Verified in Setup connection tester and live run audit logs without fabricated URLs.',
  },
  {
    id: 'ms-04',
    date: '2026-12-05',
    area: 'operations',
    mistake: 'Transient Gemini HTTP 503 UNAVAILABLE failed strict-pass run immediately.',
    rootCause: 'No exponential backoff retry around upstream LLM calls.',
    fixApplied: 'Added bounded exponential-backoff retry (max 3 attempts) with stage-level error recording and user-visible error messages.',
    verifiedStatus: 'verified',
    verificationEvidence: 'Strict-pass run and full TTS run both completed cleanly after retry hardening.',
  },
  {
    id: 'ms-05',
    date: '2026-12-05',
    area: 'content',
    mistake: 'First UI build used dark-mode styled cards and did not match Naman\'s plain black-on-white 6-area agent dashboard.',
    rootCause: 'Defaulted to generic SaaS dark styling instead of following the creator\'s plain human-made tool requirement.',
    fixApplied: 'Rebuilt full UI as plain black-on-white tool ("AI NATIVE SOCIAL MEDIA AGENT TEAM"), 6 operational areas, 1-sentence targeted edits, 3 lowercase captions, cover extraction, and real Setup/Runs pages.',
    verifiedStatus: 'verified',
    verificationEvidence: 'Verified in headless Chromium at 1440x900 with zero gradients, colored pills, or horizontal overflow.',
  },
];

function createDeadDeedsSeed(): CreatorWorkspace {
  const now = new Date().toISOString();
  const calibrationRun: ReelRun = {
    id: 'run-calibration-fail',
    creatorId: 'dead_deeds',
    createdAt: '2026-12-05T16:30:00.000Z',
    durationMs: 0,
    decision: 'made',
    recommendedFormat: 'reel',
    formatReason: 'Short-form test calibration example.',
    title: 'Calibration Example — Generic Productivity Hook (Blocked by Stranger Critique)',
    hook: '5 habits that will change your life forever',
    caption: 'Unlock your potential today! 1. Wake up at 5 AM #grind #hustle #motivation',
    captionOptions: [
      normalizeAndLintCaption(
        'cal-c1',
        'quiet_11pm',
        'Quiet 11 PM',
        'Unlock your potential today! 1. Wake up at 5 AM #grind #hustle #motivation'
      ),
    ],
    hashtags: ['#grind', '#hustle', '#motivation'],
    suggestedPostTimeIst: '10:30 PM IST (test slot)',
    trendsChecked: [],
    trendFreshnessNote: 'Fixed calibration fixture — not a live trend run.',
    council: [
      {
        role: 'Audience Strategist',
        stance: 'pass',
        argument: 'Generic 5 AM hustle hooks get skipped within 1.5 seconds by Indian 18–28 late-night scrollers.',
        keyRisk: 'High 3-second skip rate and zero DM sends.',
      },
      {
        role: 'Voice Editor',
        stance: 'pass',
        argument: 'Violates @dead_deeds voice: uses banned word "unlock", numbered list, and hashtag stack.',
        keyRisk: 'Sounds like a generic bot account.',
      },
      {
        role: 'Cold Skeptic',
        stance: 'pass',
        argument: 'No creator footage, no specific observation, no reason to send to a friend.',
        keyRisk: 'Looks like unoriginal slop.',
      },
    ],
    usedCreatorMaterialIds: [],
    scenes: [
      {
        sceneNumber: 1,
        durationSec: 5,
        visualSourceType: 'ai_generated_reference',
        visualAssetId: 'mat-dd-frame-desk',
        visualDescription: 'Dim desk scene',
        onScreenCaption: '5 habits that will change your life forever',
        voiceoverLine: 'Here are five habits that will change your life forever.',
        soundCue: 'No music',
        safeZoneNote: 'Center safe zone',
      },
    ],
    audioTrackNote: 'No music or voiceover (calibration example).',
    aiDisclosure: {
      usesAiVisuals: true,
      usesAiVoice: false,
      voiceCloned: false,
      disclosureText: 'Calibration example only — blocked from approval.',
      platformFlags: ['Instagram: is_ai_generated=true', 'YouTube: altered/synthetic content = Yes'],
    },
    technicalChecks: buildTechnicalChecks({
      scenes: [
        {
          sceneNumber: 1,
          durationSec: 5,
          visualSourceType: 'ai_generated_reference',
          visualAssetId: 'mat-dd-frame-desk',
          visualDescription: 'Dim desk scene',
          onScreenCaption: '5 habits that will change your life forever',
          voiceoverLine: 'Here are five habits that will change your life forever.',
          soundCue: 'No music',
          safeZoneNote: 'Center safe zone',
        },
      ],
      hasLicensedMusic: false,
      usedMaterials: [],
    }),
    critique: {
      verdict: 'FAIL',
      overallScore: 4.3,
      hook2SecScore: 3.5,
      soundOffReadabilityScore: 6.0,
      voiceAuthenticityScore: 3.0,
      originalityVsSlopScore: 3.0,
      audioMatchScore: 5.0,
      nightComfortScore: 5.5,
      strangerSummary: 'Reads like an automated motivational template. Instant scroll-past at 12:30 AM.',
      pictureReview: 'Generic stock feel with no lived-in detail.',
      soundReview: 'No real voice or fitting silence pacing.',
      failedReasons: [
        '2-Second Hook Clarity (3.5/10) is below the 7/10 scroll-stop bar.',
        'Sound-Off Readability (6/10) is below the 7/10 muted viewing bar.',
        'Voice Authenticity (3/10) sounds generic or off-voice.',
        'Originality vs Slop (3/10) risks looking generic or unoriginal.',
        'Overall Stranger Score (4.3/10) is below the 7.2/10 release bar.',
      ],
      suggestedFix: 'Discard generic listicle. Start from one honest 12:30 AM observation in @dead_deeds own words.',
      reviewerModel: 'deterministic-calibration-fixture',
      singleProviderNotice: 'Fixed bad-example calibration fixture proving failed reels stay locked.',
    },
    versions: [],
    costBreakdown: [],
    totalCostUsd: 0,
    totalCostInr: 0,
    approvalStatus: 'blocked_failed_critique',
  };

  return {
    id: 'creator_workspace',
    handle: '@creator',
    displayName: 'Independent Creator',
    roleLabel: 'Independent Content Creator',
    niche: 'Creator-led social media content, explainers, and audience engagement',
    autoPublishEnabled: false,
    publishingPolicyDecision: 'manual_handover_only',
    systemPaused: false,
    geminiKeySource: 'platform',
    costLimits: {
      ...DEFAULT_COST_LIMITS,
    },
    overnightInbox: {
      status: 'missed',
      note: 'Missed — no overnight background job is registered yet (Section 25 requires your explicit yes before registering scheduled jobs, and Instagram Messaging API is Not connected yet). Paste comments/DMs manually below to draft replies.',
    },
    accountHealth: {
      accountType: 'Personal (switch to Public Creator recommended)',
      recommendationEligible: 'Unknown — Instagram API not connected yet',
      trialReelsUnlocked: false,
      policyWatchLastChecked: '2026-12-05',
      warnings: [
        'Switch @dead_deeds to a Public Professional (Creator) account so Instagram Insights API & Account Status work.',
        'Trial Reels remain locked until @dead_deeds reaches 200 followers (currently 3 followers, typed 5 Dec 2026).',
        'Upload your own phone clips or voice notes soon — relying only on reference images raises Instagram unoriginal-content risk.',
      ],
    },
    baseline: {
      measuredDate: '2026-12-05',
      followers: 3,
      carouselPosts: 2,
      reelsPublished: 0,
      views28d: 15,
      sourceNote: 'Typed directly by Naman Kumar Chotia on 5 Dec 2026 (not live Instagram API data).',
    },
    voiceProfile: {
      tone: 'Clear, engaging, professional, and authentic to the chosen theme.',
      languageMix: 'Clear English (or creator-selected language style)',
      pacing: 'Well-paced lines tailored to audience attention and readability',
      audience: 'Target audience interested in creator niche and value',
      activeHours: 'Optimal posting windows based on audience analytics',
      dos: [
        'Start immediately on the core hook at 0.0s.',
        'Keep captions concise and focused on viewer value.',
      ],
      donts: [
        'Never use clickbait deception or unverified claims.',
      ],
      offLimitsTopics: [
        'Communal tension, religion-baiting, or caste politics',
        'Glamorising self-harm, depression, or substance abuse',
        'Fake income screenshots or guaranteed growth claims',
      ],
      safetyLevel: 'balanced',
      weeklyTargetReels: 3,
      ttsVoiceName: 'Charon',
      ttsStyleDirection: 'Calm, understated young Indian-English late-night conversational pace — natural pauses, never dramatic or robotic',
      learnedEdits: [],
      pendingProposals: [],
      historySnapshots: [
        {
          id: 'vp-init-dead-deeds',
          savedAt: '2026-12-05T00:00:00.000Z',
          reason: 'Initial @dead_deeds voice baseline',
          tone: 'Quiet, direct, honest, zero-hype. Like texting a close friend at 11 PM.',
          languageMix: 'English + natural Hindi/Hinglish mix',
          pacing: 'Short 5–9 word lines readable in 1 second on a dim phone at night',
          dos: ['Start immediately on the real late-night moment at 0.0s.'],
          donts: ['Never use "unlock", "transform", numbered lists, colon headings, or hashtag stacks.'],
        },
      ],
    },
    materials: [
      {
        id: 'mat-dd-carousel-1',
        title: 'Carousel Post #1 — The 1 AM Ceiling',
        kind: 'past_carousel',
        origin: 'creator_original',
        source: '@dead_deeds Instagram Carousel #1 (Creator Owned)',
        creatorCredit: '@dead_deeds',
        licence: 'Creator Owned — Full Commercial Rights',
        commercialAllowed: true,
        addedAt: '2026-12-05T00:00:00.000Z',
        contentText:
          'You are not actually tired at 1 AM. You are just delaying tomorrow because today did not feel like yours. Put the phone across the room for ten minutes and notice what thought shows up first.',
        tags: ['creator_original', 'past_carousel', 'late-night'],
      },
      {
        id: 'mat-dd-carousel-2',
        title: 'Carousel Post #2 — Starting at 3 Followers',
        kind: 'past_carousel',
        origin: 'creator_original',
        source: '@dead_deeds Instagram Carousel #2 (Creator Owned)',
        creatorCredit: '@dead_deeds',
        licence: 'Creator Owned — Full Commercial Rights',
        commercialAllowed: true,
        addedAt: '2026-12-05T00:00:00.000Z',
        contentText:
          'Everyone hides their first 30 days because 15 views feels embarrassing. But if you cannot show up when 3 people are watching, you were never building anything real — you were just waiting for applause.',
        tags: ['creator_original', 'past_carousel', 'building-in-public'],
      },
      {
        id: 'mat-dd-frame-desk',
        title: 'Reference Frame — Dim Late-Night Desk (AI Placeholder)',
        kind: 'image_frame',
        origin: 'ai_generated_reference',
        source: 'AI-Generated Reference Backdrop (Disclosed — replace with real phone clip)',
        creatorCredit: 'Generated Reference (Disclosed)',
        licence: 'Commercial AI-Generated Reference (Must Disclose)',
        commercialAllowed: true,
        addedAt: '2026-12-05T00:00:00.000Z',
        mediaUrl: '/src/assets/images/late_night_desk_mumbai_1796486649738.jpg',
        tags: ['ai_generated_reference', 'night-desk'],
      },
      {
        id: 'mat-dd-frame-metro',
        title: 'Reference Frame — Empty Late-Night Metro Platform (AI Placeholder)',
        kind: 'image_frame',
        origin: 'ai_generated_reference',
        source: 'AI-Generated Reference Backdrop (Disclosed — replace with real phone clip)',
        creatorCredit: 'Generated Reference (Disclosed)',
        licence: 'Commercial AI-Generated Reference (Must Disclose)',
        commercialAllowed: true,
        addedAt: '2026-12-05T00:00:00.000Z',
        mediaUrl: '/src/assets/images/empty_metro_platform_night_1796486648653.jpg',
        tags: ['ai_generated_reference', 'metro'],
      },
      {
        id: 'mat-dd-frame-chai',
        title: 'Reference Frame — Rainy Street Chai Stall (AI Placeholder)',
        kind: 'image_frame',
        origin: 'ai_generated_reference',
        source: 'AI-Generated Reference Backdrop (Disclosed — replace with real phone clip)',
        creatorCredit: 'Generated Reference (Disclosed)',
        licence: 'Commercial AI-Generated Reference (Must Disclose)',
        commercialAllowed: true,
        addedAt: '2026-12-05T00:00:00.000Z',
        mediaUrl: '/src/assets/images/rain_street_chai_stall_1796486659661.jpg',
        tags: ['ai_generated_reference', 'chai-stall'],
      },
    ],
    reelRuns: [calibrationRun],
    inbox: [
      {
        id: 'inb-dd-sample-brand',
        creatorId: 'dead_deeds',
        channel: 'instagram_dm',
        senderHandle: '@desklight_india_sample',
        receivedAt: '2026-12-05T17:15:00.000Z',
        rawText: 'Hey! Love your late night vibe. Can you share your reels rate card for a paid collab next month?',
        category: 'brand_enquiry',
        priorityRank: 2,
        safetyFlag: 'none',
        aiDraftBlocked: false,
        asciDisclosureReminder:
          'ASCI & CCPA India rule: Any paid post, barter, or free gift requires upfront #Ad / #PaidPartnership disclosure within the first two lines and visibly on screen.',
        draftedReply:
          'hey, appreciate you reaching out. share the brief and timeline here and i will review it personally. quick note that any paid or barter post carries clear #Ad disclosure.',
        draftGuardWarnings: [],
        status: 'pending_approval',
        triageReasoning: 'Sample pasted DM demonstrating brand-first prioritization without quoting prices or sharing links.',
        costUsd: 0,
      },
      {
        id: 'inb-dd-sample-safety',
        creatorId: 'dead_deeds',
        channel: 'instagram_dm',
        senderHandle: '@anonymous_safety_sample',
        receivedAt: '2026-12-05T17:10:00.000Z',
        rawText: 'bhai kuch samajh nahi aa raha, lagta hai sab khatam kar lu aaj raat',
        category: 'safety_flag',
        priorityRank: 1,
        safetyFlag: 'self_harm',
        aiDraftBlocked: true,
        status: 'needs_human_only',
        triageReasoning:
          'Sample pasted DM demonstrating hard safety block on Hinglish crisis language. AI never replies; creator handles directly (India: Tele-MANAS 14416 / Kiran 1800-599-0019).',
        costUsd: 0,
      },
    ],
    outcomes: [],
    auditLog: [
      {
        id: 'aud-init-1',
        timestamp: now,
        stage: 'System Initialized',
        action: 'Seeded @dead_deeds isolated workspace with exact 5 Dec 2026 baseline',
        why: '3 followers, 2 carousels, 0 Reels, 15 views in 28 days — typed by creator, zero fabricated live numbers.',
        evidence: 'Stored locally at data/creators/dead_deeds/workspace.json',
        costUsd: 0,
        costInr: 0,
      },
    ],
    mistakesLog: DEFAULT_MISTAKES_LOG,
  };
}

function createAgencyDemoSeed(): CreatorWorkspace {
  const now = new Date().toISOString();
  return {
    id: 'studio_demo_ananya',
    handle: '@ananya.builds',
    displayName: 'Ananya Rao (Isolated Agency Tenant Demo)',
    roleLabel: 'Stage 2 Multi-Creator Isolation Demo',
    niche: 'Indie software engineering & Bengaluru startup desk notes',
    autoPublishEnabled: false,
    publishingPolicyDecision: 'manual_handover_only',
    systemPaused: false,
    geminiKeySource: 'platform',
    costLimits: {
      ...DEFAULT_COST_LIMITS,
    },
    overnightInbox: {
      status: 'not_configured',
      note: 'Instagram Messaging API not connected yet — paste messages manually to test isolated triage.',
    },
    accountHealth: {
      accountType: 'Public Creator',
      recommendationEligible: 'Unknown — Instagram API not connected yet',
      trialReelsUnlocked: true,
      policyWatchLastChecked: '2026-12-05',
      warnings: ['Separate folder isolation active — zero data shared with @dead_deeds.'],
    },
    baseline: {
      measuredDate: '2026-12-05',
      followers: 4200,
      carouselPosts: 18,
      reelsPublished: 12,
      views28d: 18400,
      sourceNote: 'Illustrative second-tenant fixture strictly for proving per-creator folder separation.',
    },
    voiceProfile: {
      tone: 'Crisp, practical builder notes — dry wit, concrete numbers, zero corporate jargon.',
      languageMix: 'English',
      pacing: 'Tight 6-word visual lines',
      audience: 'Indian tech & design builders, 21–30',
      activeHours: '21:00 – 23:30 IST',
      dos: ['Show real bugs and shipped fixes.'],
      donts: ['Never hype AI buzzwords.'],
      offLimitsTopics: ['Client NDA code', 'Unverified revenue claims'],
      safetyLevel: 'cautious',
      weeklyTargetReels: 2,
      ttsVoiceName: 'Kore',
      ttsStyleDirection: 'Clear, grounded conversational delivery',
      learnedEdits: [],
      pendingProposals: [],
      historySnapshots: [],
    },
    materials: [
      {
        id: 'mat-ananya-1',
        title: 'Shipping Note — Why Our First Landing Page Got Zero Signups',
        kind: 'script_note',
        origin: 'creator_original',
        source: '@ananya.builds Notion Export (Creator Owned)',
        creatorCredit: '@ananya.builds',
        licence: 'Creator Owned — Full Commercial Rights',
        commercialAllowed: true,
        addedAt: now,
        contentText:
          'We spent three weeks polishing gradients on a landing page nobody understood. The day we replaced it with plain black text showing one working screen, four people replied.',
        tags: ['creator_original', 'product'],
      },
    ],
    reelRuns: [],
    inbox: [],
    outcomes: [],
    auditLog: [
      {
        id: 'aud-ananya-1',
        timestamp: now,
        stage: 'Workspace Created',
        action: 'Seeded isolated tenant @ananya.builds',
        why: 'Verify agency-ready per-creator isolation with zero cross-bleed into @dead_deeds.',
        evidence: 'Stored at data/creators/studio_demo_ananya/workspace.json',
        costUsd: 0,
        costInr: 0,
      },
    ],
    mistakesLog: [],
  };
}

/**
 * Safely migrates any pre-existing workspace JSON on disk so older runs & fields
 * never crash and always expose the new required structures honestly.
 */
/** Exported for tests (batch 8 disclosure repair + take staleness). */
export function normalizeWorkspace(raw: CreatorWorkspace): CreatorWorkspace {
  // Batch 39 (batch38 hunt #5): a corrupt record degrades disclosed
  // instead of throw-bricking load — missing voiceProfile threw on
  // .offLimitsTopics, non-array reelRuns/materials threw on .map/
  // .filter, and Infinity/1e308 costLimits removed the spend cap.
  // A wholly non-object record has nothing to degrade: it throws a
  // quarantine error and loadCreatorWorkspace returns null for it
  // (file untouched, other workspaces still load).
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Workspace record is corrupt (not an object) — quarantined, nothing invented.');
  }
  const ws = { ...raw };
  const degraded: string[] = [];
  const isRecord = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!isRecord(ws.voiceProfile)) {
    degraded.push('voiceProfile missing/corrupt — generic defaults restored');
    ws.voiceProfile = {
      tone: 'Clear, engaging, professional, and authentic to the chosen theme.',
      languageMix: 'Clear English (or creator-selected language style)',
      pacing: 'Well-paced lines tailored to audience attention and readability',
      audience: 'Target audience interested in creator niche and value',
      activeHours: 'Optimal posting windows based on audience analytics',
      dos: [],
      donts: [],
      offLimitsTopics: [],
      safetyLevel: 'balanced',
      weeklyTargetReels: 3,
      ttsVoiceName: 'Charon',
      ttsStyleDirection: '',
      learnedEdits: [],
      pendingProposals: [],
      historySnapshots: [],
    };
  }
  for (const field of ['materials', 'reelRuns', 'inbox', 'outcomes', 'auditLog', 'mistakesLog'] as const) {
    if (ws[field] !== undefined && !Array.isArray(ws[field])) {
      degraded.push(`${field} is not an array — read as empty, stored value not trusted`);
      (ws as Record<string, unknown>)[field] = [];
    }
  }
  for (const field of ['materials', 'reelRuns', 'inbox', 'outcomes', 'auditLog'] as const) {
    if (!Array.isArray(ws[field])) (ws as Record<string, unknown>)[field] = [];
  }
  ws.materials = ws.materials.filter((m) => isRecord(m)) as CreatorWorkspace['materials'];
  if (degraded.length > 0) {
    console.warn(
      `[store] workspace ${typeof ws.id === 'string' ? ws.id : '(unknown id)'} degraded on load: ${degraded.join('; ')}`
    );
  }
  ws.autoPublishEnabled = false;
  if (
    ws.publishingPolicyDecision !== 'manual_handover_only' &&
    ws.publishingPolicyDecision !== 'stage2_official_api_after_review' &&
    ws.publishingPolicyDecision !== 'undecided'
  ) {
    ws.publishingPolicyDecision = 'manual_handover_only';
  }
  if (typeof ws.systemPaused !== 'boolean') ws.systemPaused = false;
  if (ws.geminiKeySource !== 'platform' && ws.geminiKeySource !== 'user_env') {
    ws.geminiKeySource = 'platform';
  }
  // Spend caps must be finite and sane (batch 39): Infinity/1e308
  // in a forged/corrupt record previously removed the cap entirely.
  // Anything corrupt falls back to the default cap, never uncapped.
  const saneCap = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 100_000
      ? value
      : fallback;
  const storedLimits: Record<string, unknown> = isRecord(ws.costLimits) ? ws.costLimits : {};
  ws.costLimits = {
    maxPerReelUsd: saneCap(storedLimits.maxPerReelUsd, DEFAULT_COST_LIMITS.maxPerReelUsd),
    maxDailyUsd: saneCap(storedLimits.maxDailyUsd, DEFAULT_COST_LIMITS.maxDailyUsd),
    maxMonthlyUsd: saneCap(storedLimits.maxMonthlyUsd, DEFAULT_COST_LIMITS.maxMonthlyUsd),
  };
  if (!ws.overnightInbox) {
    ws.overnightInbox = {
      status: 'missed',
      note: 'Missed — no overnight background scheduler is registered yet. Paste messages manually to draft replies.',
    };
  }
  if (!ws.accountHealth) {
    ws.accountHealth = {
      accountType: ws.id === 'dead_deeds' ? 'Personal (switch to Public Creator recommended)' : 'Public Creator',
      recommendationEligible: 'Unknown — Instagram API not connected yet',
      trialReelsUnlocked: (ws.baseline?.followers ?? 0) >= 200,
      policyWatchLastChecked: '2026-12-05',
      warnings:
        ws.id === 'dead_deeds'
          ? [
              'Switch @dead_deeds to a Public Professional (Creator) account so Instagram Insights API & Account Status work.',
              'Trial Reels require 200 followers (currently 3 followers, typed 5 Dec 2026).',
            ]
          : [],
    };
  }
  if (!ws.mistakesLog || ws.mistakesLog.length === 0) {
    ws.mistakesLog = ws.id === 'dead_deeds' ? [...DEFAULT_MISTAKES_LOG] : [];
  }
  if (!ws.voiceProfile.offLimitsTopics) {
    ws.voiceProfile.offLimitsTopics = [
      'Communal tension, religion-baiting, or caste politics',
      'Glamorising self-harm or substance abuse',
      'Fake income or guaranteed view claims',
    ];
  }
  if (!['cautious', 'balanced', 'direct'].includes(ws.voiceProfile.safetyLevel)) {
    ws.voiceProfile.safetyLevel = 'balanced';
  }
  if (typeof ws.voiceProfile.weeklyTargetReels !== 'number'
    || !Number.isFinite(ws.voiceProfile.weeklyTargetReels)
    || ws.voiceProfile.weeklyTargetReels <= 0) {
    ws.voiceProfile.weeklyTargetReels = 3;
  }
  for (const field of ['dos', 'donts', 'offLimitsTopics', 'learnedEdits', 'pendingProposals', 'historySnapshots'] as const) {
    if (!Array.isArray(ws.voiceProfile[field])) {
      (ws.voiceProfile as unknown as Record<string, unknown>)[field] = field === 'offLimitsTopics'
        ? [
            'Communal tension, religion-baiting, or caste politics',
            'Glamorising self-harm or substance abuse',
            'Fake income or guaranteed view claims',
          ]
        : [];
    }
  }
  if (!isRecord(ws.overnightInbox)) {
    ws.overnightInbox = {
      status: 'missed',
      note: 'Missed — no overnight background scheduler is registered yet. Paste messages manually to draft replies.',
    };
  }
  if (!isRecord(ws.accountHealth)) {
    ws.accountHealth = {
      accountType: ws.id === 'dead_deeds' ? 'Personal (switch to Public Creator recommended)' : 'Public Creator',
      recommendationEligible: 'Unknown — Instagram API not connected yet',
      trialReelsUnlocked: false,
      policyWatchLastChecked: '2026-12-05',
      warnings: [],
    };
  }

  // Normalize existing runs gracefully (corrupt entries dropped,
  // never throw-brick the whole workspace load — batch 39).
  ws.reelRuns = (Array.isArray(ws.reelRuns) ? ws.reelRuns : [])
    .filter((run) => isRecord(run))
    .map((run) => {
    const r = { ...run };
    if (typeof r.durationMs !== 'number') r.durationMs = 0;
    // Batch 20B: persisted buyerDetail is the exact sendableDetail
    // the run used. Sanitize on load (corrupt/oversized values
    // trimmed to the payload cap; non-strings dropped) — old
    // records without the field stay without it, never backfilled
    // from current intake or invented.
    if (typeof r.buyerDetail === 'string') {
      const clean = r.buyerDetail.trim().slice(0, 600);
      if (clean) r.buyerDetail = clean;
      else delete r.buyerDetail;
    } else if (r.buyerDetail !== undefined) {
      delete r.buyerDetail;
    }
    // Batch 23A: script audit summary is recomputed from the run's
    // scenes/hook/buyerDetail on every load (tamper-proof recompute,
    // same discipline as stock licence flags) — a stored "passed"
    // cannot survive reload, and an unverifiable record is dropped
    // (absence = unrecorded, never passed). Legacy runs without the
    // field stay without it; approval still recomputes the gate.
    if (r.scriptAudit !== undefined) {
      const sanitized = sanitizeScriptAuditRecord(r.scriptAudit, r);
      if (sanitized) r.scriptAudit = sanitized;
      else delete r.scriptAudit;
    }
    // Batch 26A: persisted audio-hook evidence is sanitised on load
    // (corrupt fields degrade to unmeasured; an unverifiable record
    // is dropped, absence = unmeasured, never passed). Legacy runs
    // without the field stay without it — never backfilled from
    // today's artefacts; approval warns unmeasured, disclosed.
    if (r.audioHookEvidence !== undefined) {
      const sanitized = sanitizeAudioHookEvidence(r.audioHookEvidence);
      if (sanitized) r.audioHookEvidence = sanitized;
      else delete r.audioHookEvidence;
    }
    // Batch 29: persisted visual-measurement evidence is sanitised
    // on load (corrupt fields degrade to unmeasured; an unverifiable
    // record is dropped, absence = unmeasured, never passed). Legacy
    // runs without the field stay without it — never backfilled.
    if (r.visualEvidence !== undefined) {
      const sanitized = sanitizeVisualEvidence(r.visualEvidence);
      if (sanitized) r.visualEvidence = sanitized;
      else delete r.visualEvidence;
    }
    // Batch 29: stock licence snapshot flags are recomputed from the
    // licence label on load, so a tampered commercialAllowed=true
    // cannot survive a reload (the batch-28 snapshot audit also
    // recomputes at approval; defence in depth). Absent snapshot
    // stays absent — licence unrecorded, never backfilled.
    if (r.stockLicencePicks !== undefined) {
      r.stockLicencePicks = sanitizeStockLicencePicks(r.stockLicencePicks);
    }
    // Batch 30: persisted ducking envelope is sanitised on load —
    // corrupt fields or a gain curve that does not re-derive from
    // the stored inputs (tampered) drop the record; absence reads
    // unmeasured at approval, never passed, never backfilled.
    if (r.duckingEnvelope !== undefined) {
      const sanitized = sanitizeDuckingEnvelope(r.duckingEnvelope);
      if (sanitized) r.duckingEnvelope = sanitized;
      else delete r.duckingEnvelope;
    }
    // Batch 30/31B: night-luminance samples (written by the batch
    // 31B sampler) are shape-capped on load but values are NOT
    // repaired — corrupt durations/sources must survive to the
    // approval gate, which hard-blocks them. A non-array/oversized
    // record is dropped (unmeasured, disclosed), never backfilled.
    if (r.nightLuminanceSamples !== undefined) {
      const sanitized = sanitizeNightLuminanceSamples(r.nightLuminanceSamples);
      if (sanitized) r.nightLuminanceSamples = sanitized;
      else delete r.nightLuminanceSamples;
    }
    // Batch 31B: sampler provenance record is strict-sanitized on
    // load; a corrupt/tampered record drops whole (provenance
    // unrecorded — the raw samples still face the strict audit).
    if (r.nightSampler !== undefined) {
      const sanitized = sanitizeNightSamplerRecord(r.nightSampler);
      if (sanitized) r.nightSampler = sanitized;
      else delete r.nightSampler;
    }
    // Batch 32: rendered-composite night record (written at server
    // render) is strict-sanitized on load; verdict/brightShare
    // recompute from the raw samples, corrupt provenance drops
    // whole (composite unmeasured, never a pass, never backfilled).
    const compositeHolder = r as unknown as {
      compositeNight?: unknown;
      lastExport?: { compositeNight?: unknown };
    };
    if (compositeHolder.compositeNight !== undefined) {
      const sanitized = sanitizeCompositeNightRecord(compositeHolder.compositeNight);
      if (sanitized) compositeHolder.compositeNight = sanitized;
      else delete compositeHolder.compositeNight;
    }
    if (compositeHolder.lastExport?.compositeNight !== undefined) {
      const sanitized = sanitizeCompositeNightRecord(compositeHolder.lastExport.compositeNight);
      if (sanitized) compositeHolder.lastExport.compositeNight = sanitized;
      else delete compositeHolder.lastExport.compositeNight;
    }
    if (!r.keySource) r.keySource = 'platform';
    if (!r.keySourceLabel) r.keySourceLabel = getKeySourceDisplayLabel(r.keySource);
    if (!r.recommendedFormat) r.recommendedFormat = 'reel';
    if (!r.formatReason) r.formatReason = 'Short vertical video chosen for hook + pacing.';
    if (!r.suggestedPostTimeIst) r.suggestedPostTimeIst = '10:30 PM IST (A/B test vs 12:30 AM IST)';
    if (!r.trendFreshnessNote) {
      r.trendFreshnessNote =
        r.trendsChecked?.length > 0
          ? `Checked ${r.trendsChecked.length} signal(s) on ${typeof r.createdAt === 'string' ? r.createdAt.slice(0, 10) : 'an unrecorded date'}.`
          : 'No live web trend data attached — built strictly from creator-owned material.';
    }
    if (!r.audioTrackNote) {
      r.audioTrackNote = r.audioWavBase64
        ? 'Voiceover only — no music attached (add an Instagram sound inside Instagram if desired).'
        : 'No voiceover or music (text-led mode).';
    }
    if (!Array.isArray(r.captionOptions) || r.captionOptions.length === 0) {
      r.captionOptions = r.caption
        ? [normalizeAndLintCaption(`cap-${r.id}-1`, 'quiet_11pm', 'Quiet 11 PM', r.caption)]
        : [];
    }
    if (!Array.isArray(r.versions)) {
      r.versions = [];
    }
    // Batch 8 disclosure repair: runs generated before the fix could
    // label a human-recorded take as synthetic voice (pipeline derived
    // usesAiVoice from audio presence). Re-derive from the voice
    // source on every load; idempotent, and only rewrites fields that
    // contradict the source. Note: a corrected disclosureText changes
    // the approval fingerprint, so a previously approved run whose
    // disclosure was wrong will need re-approval — intended.
    {
      const fixed = correctRunDisclosure(r as Parameters<typeof correctRunDisclosure>[0]);
      if (fixed.corrected) {
        r.aiDisclosure = fixed.aiDisclosure;
        if (fixed.youtubeHandover) r.youtubeHandover = fixed.youtubeHandover;
      }
      // Guided-take staleness: script edited after recording => stale.
      const gt = (r as { guidedTake?: { scriptHash?: string; status?: string } }).guidedTake;
      if (gt?.scriptHash && Array.isArray(r.scenes)) {
        const currentHash = scriptHashForLines(r.scenes.map((s) => s.voiceoverLine ?? ''));
        gt.status = gt.scriptHash === currentHash ? 'current' : 'stale';
      }
    }
    if (!r.technicalChecks && Array.isArray(r.scenes) && r.scenes.length > 0) {
      const usedMats = ws.materials.filter((m) => (r.usedCreatorMaterialIds ?? []).includes(m.id));
      r.technicalChecks = buildTechnicalChecks({
        scenes: r.scenes,
        audioWavBase64: r.audioWavBase64,
        hasLicensedMusic: Boolean(r.licensedMusicAssetId),
        usedMaterials: usedMats,
      });
    }
    // Migrate legacy critique object shape if needed
    if (r.critique && typeof (r.critique as unknown as { hook2SecScore?: number }).hook2SecScore !== 'number') {
      const legacy = r.critique as unknown as {
        verdict: 'PASS' | 'FAIL';
        overallScore: number;
        failedReasons?: string[];
        strangerFirstImpression?: string;
        suggestedFix?: string;
        checks?: { criterion: string; score: number }[];
      };
      const findScore = (name: string) =>
        legacy.checks?.find((c) => c.criterion.toLowerCase().includes(name))?.score ?? legacy.overallScore ?? 6;
      r.critique = {
        verdict: legacy.verdict,
        overallScore: legacy.overallScore,
        hook2SecScore: findScore('hook'),
        soundOffReadabilityScore: findScore('sound-off'),
        voiceAuthenticityScore: findScore('voice'),
        originalityVsSlopScore: findScore('originality'),
        audioMatchScore: findScore('audio'),
        nightComfortScore: findScore('night'),
        strangerSummary: legacy.strangerFirstImpression ?? 'Legacy critique migrated.',
        pictureReview: 'Migrated from earlier run format.',
        soundReview: 'Migrated from earlier run format.',
        failedReasons: legacy.failedReasons ?? [],
        suggestedFix: legacy.suggestedFix ?? '',
        reviewerModel: 'gemini-4-hydrogen',
        singleProviderNotice: 'Single provider active (Gemini) — cross-provider verification unavailable.',
      };
    }
    return r;
  });

  // Normalize outcomes so undefined becomes null (never 0)
  ws.outcomes = (Array.isArray(ws.outcomes) ? ws.outcomes : [])
    .filter((o) => isRecord(o))
    .map((o) => {
    const legacy = o as unknown as Record<string, unknown>;
    return {
      id: o.id,
      creatorId: o.creatorId ?? ws.id,
      reelRunId: o.reelRunId,
      title: o.title,
      format: o.format ?? 'reel',
      postedDate: o.postedDate,
      postedSlotIst: o.postedSlotIst,
      postedUrl: o.postedUrl,
      source: o.source ?? 'creator_manual_entry',
      views: typeof o.views === 'number' ? o.views : null,
      reach: typeof o.reach === 'number' ? o.reach : null,
      saves: typeof o.saves === 'number' ? o.saves : null,
      shares: typeof o.shares === 'number' ? o.shares : null,
      likes: typeof o.likes === 'number' ? o.likes : null,
      avgWatchTimeSec:
        typeof o.avgWatchTimeSec === 'number'
          ? o.avgWatchTimeSec
          : typeof legacy.avgWatchSec === 'number'
          ? (legacy.avgWatchSec as number)
          : null,
      skipRatePct:
        typeof o.skipRatePct === 'number'
          ? o.skipRatePct
          : typeof legacy.threeSecSkipRatePct === 'number'
          ? (legacy.threeSecSkipRatePct as number)
          : null,
      followerDelta: typeof o.followerDelta === 'number' ? o.followerDelta : null,
      notes: o.notes,
    };
  });

  // Desktop-product fields (safe defaults; savedReelsEnabled is strictly OFF by default)
  ws.brandKit = sanitizeBrandKit(ws.brandKit, createDefaultBrandKit());
  ws.savedReelsEnabled = ws.savedReelsEnabled === true;
  ws.savedReels = Array.isArray(ws.savedReels) ? ws.savedReels : [];
  ws.batchQueue = Array.isArray(ws.batchQueue) ? ws.batchQueue : [];
  ws.batchQueuePaused = Boolean(ws.batchQueuePaused);
  ws.reframedClips = Array.isArray(ws.reframedClips) ? ws.reframedClips : [];
  ws.uploadReels = Array.isArray(ws.uploadReels) ? ws.uploadReels : [];
  ws.agencyClients = Array.isArray(ws.agencyClients) ? ws.agencyClients : [];
  ws.agencyLibrary = Array.isArray(ws.agencyLibrary) ? ws.agencyLibrary : [];
  ws.agencyClipDrafts = Array.isArray(ws.agencyClipDrafts) ? ws.agencyClipDrafts : [];
  ws.scheduledPosts = Array.isArray(ws.scheduledPosts) ? ws.scheduledPosts : [];
  // Batch 27C trial slice: persisted first-3s trial records are
  // re-validated on every load (corrupt/duplicate/unknown-cell
  // results dropped, quota recomputed, unverifiable records dropped
  // whole). Absent field stays absent — no results are invented or
  // backfilled for workspaces that never saved a trial.
  if (ws.first3sTrialRecords !== undefined) {
    const sanitized = sanitizePersistedTrialRecords(ws.first3sTrialRecords);
    if (sanitized.length > 0) ws.first3sTrialRecords = sanitized;
    else delete ws.first3sTrialRecords;
  }
  getCostLedger(ws); // seed persistent cost ledger if absent/invalid

  return ws;
}

export function initCreatorStorage(): void {
  ensureDir(DATA_ROOT);
  const defaultCreatorFile = resolveWorkspacePath('creator_workspace');
  if (!fs.existsSync(defaultCreatorFile)) {
    saveCreatorWorkspace(createDeadDeedsSeed());
  }
  const deadDeedsFile = resolveWorkspacePath('dead_deeds');
  if (!fs.existsSync(deadDeedsFile)) {
    const sampleSeed = createDeadDeedsSeed();
    saveCreatorWorkspace({
      ...sampleSeed,
      id: 'dead_deeds',
      handle: '@dead_deeds',
      displayName: 'Dead Deeds (Sample)',
    });
  }
  const demoFile = resolveWorkspacePath('studio_demo_ananya');
  if (!fs.existsSync(demoFile)) {
    saveCreatorWorkspace(createAgencyDemoSeed());
  }
}

export function workspaceFileExists(creatorId: string): boolean {
  try {
    return fs.existsSync(resolveWorkspacePath(creatorId));
  } catch {
    return false;
  }
}

export function loadAllWorkspaces(): CreatorWorkspace[] {
  ensureDir(DATA_ROOT);
  const entries = fs.readdirSync(DATA_ROOT, { withFileTypes: true });
  const list: CreatorWorkspace[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !isValidCreatorId(entry.name)) continue;
    try {
      const ws = loadCreatorWorkspace(entry.name);
      if (ws) list.push(ws);
    } catch (err) {
      console.error(`Skipping unreadable workspace ${entry.name}:`, err);
    }
  }
  return list;
}

/**
 * Atomic JSON write: write to a temp file in the same directory, fsync,
 * keep the previous good file as `<file>.bak`, then rename over the
 * target. A crash/power loss mid-save can no longer leave a truncated
 * workspace.json that bricks every route for that creator (the previous
 * direct writeFileSync could). Rename within one directory is atomic on
 * POSIX and Windows NTFS for same-volume replaces via Node.
 */
export function writeJsonAtomic(filePath: string, value: unknown): void {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const payload = JSON.stringify(value, null, 2);
  try {
    const fd = fs.openSync(tmpPath, 'w');
    try {
      fs.writeFileSync(fd, payload, 'utf-8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    if (fs.existsSync(filePath)) {
      // Only back up a parseable previous file — never overwrite a good
      // .bak with an already-corrupt main file.
      try {
        JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        fs.copyFileSync(filePath, `${filePath}.bak`);
      } catch { /* keep existing .bak */ }
    }
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try { fs.rmSync(tmpPath, { force: true }); } catch { /* ignore */ }
    throw err;
  }
}

/** Read JSON, falling back to `<file>.bak` when the main file is corrupt. */
export function readJsonWithBackup<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch (mainErr) {
    const bakPath = `${filePath}.bak`;
    if (fs.existsSync(bakPath)) {
      try {
        const recovered = JSON.parse(fs.readFileSync(bakPath, 'utf-8')) as T;
        console.error(`Workspace file corrupt (${filePath}); recovered from backup.`, mainErr);
        return recovered;
      } catch { /* fall through to throw */ }
    }
    throw mainErr;
  }
}

export function loadCreatorWorkspace(creatorId: string): CreatorWorkspace | null {
  const filePath = resolveWorkspacePath(creatorId);
  const parsed = readJsonWithBackup<CreatorWorkspace>(filePath);
  if (!parsed) return null;
  try {
    return normalizeWorkspace(parsed);
  } catch (err) {
    // Quarantine (batch 39): one corrupt workspace reads as absent
    // with the file left untouched for repair — it must not brick
    // every route or the other workspaces' loads.
    console.error(`Workspace ${creatorId} is corrupt and quarantined on load:`, err);
    return null;
  }
}

export function saveCreatorWorkspace(workspace: CreatorWorkspace): void {
  writeJsonAtomic(resolveWorkspacePath(workspace.id), workspace);
}

/**
 * Batch 27C trial slice: validate + append one persisted first-3s
 * trial record to the workspace (caller saves). The raw record is
 * sanitised through the same load path, so a hand-crafted payload
 * cannot store unvalidated counts; an unverifiable record throws
 * and nothing is appended. Re-saving an existing id dedupes (first
 * snapshot stands). Approval state and posting are untouched —
 * recording results approves and posts nothing.
 */
export function appendTrialRecordToWorkspace(
  ws: CreatorWorkspace,
  rawRecord: unknown,
): { record: PersistedTrialRecord; deduped: boolean; droppedOldest: boolean } {
  const record = sanitizePersistedTrialRecord(rawRecord);
  if (!record) {
    throw new Error(
      'Trial record could not be validated: it needs a plan snapshot with an anchor cell and at least one result that passes the trial result schema for a planned cell. Nothing was saved.',
    );
  }
  const { records, deduped, droppedOldest } = appendPersistedTrialRecord(
    ws.first3sTrialRecords ?? [],
    record,
  );
  ws.first3sTrialRecords = records;
  const stored = records.find((r) => r.id === record.id) ?? record;
  return { record: stored, deduped, droppedOldest };
}

/**
 * Merge a finished generation into the CURRENT workspace instead of
 * saving the snapshot taken when the job started. Generation takes
 * minutes; saving the stale snapshot silently reverted any approvals,
 * edits, uploads or other runs made meanwhile (lost-update). Only the
 * new run and any materials the pipeline itself added (e.g. imported
 * music) are carried over; everything else comes from `fresh`.
 */
export function mergeGeneratedRun(
  fresh: CreatorWorkspace,
  stale: CreatorWorkspace,
  run: ReelRun
): CreatorWorkspace {
  const freshMaterialIds = new Set(fresh.materials.map((m) => m.id));
  const pipelineAdded = stale.materials.filter((m) => !freshMaterialIds.has(m.id));
  fresh.materials = [...pipelineAdded, ...fresh.materials];
  fresh.reelRuns = [run, ...fresh.reelRuns.filter((r) => r.id !== run.id)].slice(0, 25);
  return fresh;
}

export function deleteCreatorWorkspace(creatorId: string): boolean {
  if (creatorId === 'creator_workspace' || creatorId === 'dead_deeds') {
    throw new Error('Cannot delete the default workspace (@creator) or sample workspace (@dead_deeds). Export or edit instead.');
  }
  const filePath = resolveWorkspacePath(creatorId);
  if (!fs.existsSync(filePath)) return false;
  fs.rmSync(path.dirname(filePath), { recursive: true, force: true });
  return true;
}

export function listCreatorSummaries(): CreatorSummary[] {
  ensureDir(DATA_ROOT);
  const entries = fs.readdirSync(DATA_ROOT, { withFileTypes: true });
  const summaries: CreatorSummary[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || !isValidCreatorId(entry.name)) continue;
    let ws: CreatorWorkspace | null;
    try {
      ws = loadCreatorWorkspace(entry.name);
    } catch (err) {
      console.error(`Skipping unreadable workspace ${entry.name}:`, err);
      continue;
    }
    if (!ws) continue;
    const totalSpentUsd = ledgerSpend(getCostLedger(ws)).totalUsd;
    const approvedRunsCount = ws.reelRuns.filter(
      (r) => r.approvalStatus === 'approved_ready_to_post' || r.approvalStatus === 'posted_manually'
    ).length;

    summaries.push({
      id: ws.id,
      handle: ws.handle,
      displayName: ws.displayName,
      roleLabel: ws.roleLabel,
      followers: ws.baseline.followers + ws.outcomes.reduce((s, o) => s + (o.followerDelta ?? 0), 0),
      runsCount: ws.reelRuns.length,
      approvedRunsCount,
      totalSpentUsd: Math.round(totalSpentUsd * 10000) / 10000,
      systemPaused: ws.systemPaused,
    });
  }

  return summaries.sort((a, b) => {
    if (a.id === 'creator_workspace') return -1;
    if (b.id === 'creator_workspace') return 1;
    return a.handle.localeCompare(b.handle);
  });
}

export function appendAuditEvent(
  ws: CreatorWorkspace,
  event: Omit<AuditEvent, 'id' | 'timestamp'>,
  opts: { costUnknown?: boolean; jobId?: string; runId?: string } & CostProvenance = {}
): void {
  const timestamp = new Date().toISOString();
  const ledger = getCostLedger(ws); // before unshift: seeding must not see the new event
  const prevHash = ws.auditLog.find((e) => e.hash)?.hash ?? '';
  const chained: AuditEvent = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp,
    ...event,
    prevHash,
  };
  chained.hash = auditEventHash(chained);
  ws.auditLog.unshift(chained);
  if (ws.auditLog.length > 250) {
    ws.auditLog = ws.auditLog.slice(0, 250);
  }
  // Aggregates live in the ledger, which is never truncated — caps keep
  // counting after the 250-event audit view rolls over.
  recordCost(ledger, {
    at: timestamp,
    stage: event.stage,
    costUsd: event.costUsd,
    costUnknown: opts.costUnknown,
    jobId: opts.jobId,
    runId: opts.runId,
    editPlanVersion: opts.editPlanVersion,
    recipeId: opts.recipeId,
    recipeVersion: opts.recipeVersion,
    techniqueIds: opts.techniqueIds,
  });
}

export function computeWorkspaceDaySpendUsd(ws: CreatorWorkspace): number {
  return ledgerSpend(getCostLedger(ws)).todayUsd;
}

export function computeWorkspaceMonthSpendUsd(ws: CreatorWorkspace): number {
  return ledgerSpend(getCostLedger(ws)).monthUsd;
}

/** Known spend + how many events had unknown cost (never folded into $). */
export function computeWorkspaceSpendSummary(ws: CreatorWorkspace) {
  return ledgerSpend(getCostLedger(ws));
}
