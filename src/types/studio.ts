export type AssetOrigin =
  | 'creator_original'
  | 'licensed_stock'
  | 'ai_generated_reference'
  | 'licensed_audio'
  | 'text_card';

import type { SceneCoherenceLint } from '../lib/coherenceLint';
import type { ReelRecipe, ReelVisualIntent } from '../lib/reelRecipe';
import type { AssetVerificationResult } from '../lib/assetVerification';

export type AssetKind =
  | 'long_video_transcript'
  | 'past_carousel'
  | 'script_note'
  | 'image_frame'
  | 'stock_fallback'
  | 'ai_generated_voice'
  | 'licensed_music_track';

export interface AssetProvenance {
  id: string;
  title: string;
  kind: AssetKind;
  origin: AssetOrigin;
  source: string;
  creatorCredit: string;
  licence: string;
  commercialAllowed: boolean;
  addedAt: string;
  contentText?: string;
  mediaUrl?: string;
  mimeType?: string;
  mediaKind?: 'image' | 'video' | 'audio';
  sourcePageUrl?: string;
  durationSec?: number;
  bpm?: number | null;
  bpmConfidence?: number;
  bpmNote?: string;
  beatTimestampsSec?: number[];
  moodTag?: string;
  tags: string[];
  /** When the downloaded file was verified on disk (exists, non-zero, decodable). */
  verifiedAt?: string;
  /** File size in bytes at verification time. */
  verifiedBytes?: number;
  /** Full verification result (ok / reason / decode check). */
  verification?: AssetVerificationResult;
}

export interface VoiceEditExample {
  id: string;
  originalDraft: string;
  creatorEdited: string;
  context: 'reel_script' | 'inbox_reply';
  loggedAt: string;
}

export interface VoiceRuleProposal {
  id: string;
  createdAt: string;
  field: 'tone' | 'languageMix' | 'pacing' | 'dos' | 'donts';
  proposedValue: string;
  reason: string;
  sourceEditId?: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface VoiceProfileSnapshot {
  id: string;
  savedAt: string;
  reason: string;
  tone: string;
  languageMix: string;
  pacing: string;
  dos: string[];
  donts: string[];
}

export interface VoiceProfile {
  tone: string;
  languageMix: string;
  pacing: string;
  audience: string;
  activeHours: string;
  dos: string[];
  donts: string[];
  offLimitsTopics: string[];
  safetyLevel: 'cautious' | 'balanced' | 'direct';
  weeklyTargetReels: number;
  ttsVoiceName: string;
  ttsStyleDirection: string;
  learnedEdits: VoiceEditExample[];
  pendingProposals: VoiceRuleProposal[];
  historySnapshots: VoiceProfileSnapshot[];
}

export interface TrendSignal {
  id: string;
  topic: string;
  region: 'USA' | 'India' | 'Global';
  platform: 'Instagram Reels' | 'TikTok (Research Only)' | 'YouTube Shorts' | 'Creator Library';
  sourceTitle: string;
  sourceUrl: string;
  observedDate: string;
  isStale?: boolean;
  fitForAudience: string;
  fitVerdict: 'strong' | 'moderate' | 'skip';
  freshTwist: string;
}

export interface CouncilArgument {
  role: 'Audience Strategist' | 'Voice Editor' | 'Cold Skeptic';
  stance: 'make' | 'revise' | 'pass';
  argument: string;
  keyRisk: string;
}

export interface ReelScene {
  sceneNumber: number;
  durationSec: number;
  beatCount?: number;
  beatSynced?: boolean;
  visualSourceType: AssetOrigin;
  visualAssetId?: string;
  visualDescription: string;
  onScreenCaption: string;
  voiceoverLine: string;
  soundCue: string;
  safeZoneNote: string;
  captionAnimation?: CaptionAnimationStyleId;
  transitionIn?: SceneTransitionType;
  kenBurnsPreset?: KenBurnsPreset;
  punchInAtSec?: number | null;
  /** How the footage is meant to relate to the line: a literal picture of it, a visual metaphor, or a text card (no footage). */
  visualIntent?: ReelVisualIntent;
  /** Concrete nouns the footage must show (used to rank candidates and for lint L2). */
  concreteNouns?: string[];
  /** Which rung of the fallback ladder supplied this scene's visual: a ranked candidate, a re-query, or a text card. */
  fallbackRung?: 'candidate' | 'requery' | 'text_card';
  /** Deterministic coherence lint for this scene (L1–L6). A failure blocks approval. */
  coherenceLint?: SceneCoherenceLint;
  /** Measured or estimated window of the spoken line inside the reel timeline. */
  voiceLineStartSec?: number;
  voiceLineEndSec?: number;
  /** Ranked footage candidates examined for this scene, with the nouns each matched. */
  candidateLog?: { query: string; provider: string; title: string; matchedNouns: string[]; chosen: boolean }[];
  /** The line was edited after the voice audio was generated. */
  voiceStale?: boolean;
}

export interface AudioLoudnessReport {
  preRmsDb: number;
  prePeakDb: number;
  preClipped: number;
  rmsDb: number;
  estimatedLufs: number;
  peakDb: number;
  clippedSamples: number;
  normalized: boolean;
  durationSec: number;
}

export interface ReelMusicTrackInfo {
  assetId: string;
  title: string;
  creatorCredit: string;
  licence: string;
  sourcePageUrl?: string;
  bpm: number | null;
  beatSynced: boolean;
  beatSyncNote: string;
  beatTimestampsSec?: number[];
  beatDetectorMethod?: string;
  volumeRatio: number;
}

export interface CaptionOption {
  id: string;
  style: 'quiet_11pm' | 'hinglish_relatable' | 'send_to_friend';
  label: string;
  text: string;
  lintPassed: boolean;
  lintIssues: string[];
}

export interface ScreenVoiceMoment {
  timestampSec: number;
  onScreenText: string;
  spokenOrHeard: string;
  aligned: boolean;
  note: string;
}

export interface TechnicalCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'not_measured';
  measuredValue: string;
  detail: string;
}

export interface TechnicalCheckReport {
  checkedAt: string;
  overallPassed: boolean;
  checks: TechnicalCheckItem[];
  moments: ScreenVoiceMoment[];
  stockOnlyOriginalityRisk: boolean;
  musicState: 'none_voice_only' | 'none_text_only' | 'licensed_human_track';
  musicNote: string;
}

export interface YouTubeShortsHandover {
  title: string;
  description: string;
  alteredOrSyntheticAnswer: 'Yes — disclose altered/synthetic content' | 'No — human footage & text only';
  disclosureReason: string;
}

export interface StrangerCritique {
  verdict: 'PASS' | 'FAIL';
  overallScore: number;
  hook2SecScore: number;
  soundOffReadabilityScore: number;
  voiceAuthenticityScore: number;
  originalityVsSlopScore: number;
  audioMatchScore: number;
  nightComfortScore: number;
  strangerSummary: string;
  pictureReview: string;
  soundReview: string;
  failedReasons: string[];
  suggestedFix: string;
  judgePromptHash?: string;
  reviewerModel: string;
  singleProviderNotice: string;
}

export type LlmProviderId = 'gemini' | 'meta' | 'openai' | 'grok' | 'groq' | 'cloudflare' | 'openrouter' | 'sambanova';

export type VoicePathId = 'elevenlabs_paid' | 'gemini_tts' | 'edge_tts' | 'text_led';

export interface StageCostBreakdown {
  stage: string;
  provider?: LlmProviderId | 'elevenlabs' | 'edge_tts' | 'local_dsp';
  model: string;
  attemptedChain?: string[];
  estimatedBeforeUsd?: number;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  groundingRequests: number;
  durationMs?: number;
  costUsd: number;
  costInr: number;
  status?: 'ok' | 'fallback' | 'failed';
  errorMessage?: string;
}

export interface ReelVersionSnapshot {
  version: number;
  savedAt: string;
  changeRequest: string;
  affectedPart: 'initial' | 'hook' | 'captions' | 'scenes' | 'voice_direction' | 'full_rework';
  title: string;
  hook: string;
  caption: string;
  captionOptions: CaptionOption[];
  scenes: ReelScene[];
}

export type ReelApprovalStatus =
  | 'pending_creator_approval'
  | 'approved_ready_to_post'
  | 'posted_manually'
  | 'rejected_by_creator'
  | 'blocked_failed_critique'
  | 'blocked_failed_pacing'
  | 'blocked_failed_lint'
  | 'passed_no_reel'
  | 'stopped_cost_limit';

export type ThumbnailOptionKind = 'first_frame' | 'best_contrast' | 'hook_moment';

export interface ThumbnailOption {
  id: ThumbnailOptionKind;
  label: 'First Frame' | 'Best-Contrast Frame' | 'Hook Moment';
  frameTimeSec: number;
  sceneNumber: number;
  captionOverlay: string;
  contrastScore?: number;
  reason: string;
  imageDataUrl?: string;
}

export interface HookScoreReason {
  factor: 'on_screen' | 'spoken_audio' | 'hook_in_first_3s' | 'pacing';
  label: string;
  points: number;
  maxPoints: number;
  evidence: string;
}

export interface HookScore {
  score: number;
  maxScore: 10;
  first3SecWindowSec: number;
  hookAppearsInFirst3Sec: boolean;
  transcriptAvailable: boolean;
  screenSummary: string;
  audioSummary: string;
  pacingSummary: string;
  reasons: HookScoreReason[];
}

export interface RetentionPointRead {
  stage: 'hook' | 'mid' | 'end';
  label: string;
  timeRangeSec: string;
  risk: 'low' | 'moderate' | 'high';
  reason: string;
}

export interface RetentionRead {
  isEstimate: true;
  disclaimer: string;
  totalDurationSec: number;
  points: [RetentionPointRead, RetentionPointRead, RetentionPointRead];
  summary: string;
}

export interface ReelRun {
  id: string;
  creatorId: string;
  createdAt: string;
  durationMs: number;
  decision: 'made' | 'nothing_worth_making' | 'recommend_non_reel';
  recommendedFormat: 'reel' | 'carousel' | 'still_post';
  formatReason: string;
  nothingWorthMakingReason?: string;
  title: string;
  hook: string;
  caption: string;
  selectedCaptionId?: string;
  captionOptions: CaptionOption[];
  hashtags: string[];
  suggestedPostTimeIst: string;
  trendsChecked: TrendSignal[];
  trendFreshnessNote: string;
  council: CouncilArgument[];
  usedCreatorMaterialIds: string[];
  scenes: ReelScene[];
  audioWavBase64?: string;
  audioMimeType?: string;
  audioVoiceName?: string;
  audioVoicePath?: VoicePathId;
  audioVoicePathDetail?: string;
  audioLoudness?: AudioLoudnessReport;
  audioTrackNote: string;
  licensedMusicAssetId?: string;
  musicTrack?: ReelMusicTrackInfo;
  aiDisclosure: {
    usesAiVisuals: boolean;
    usesAiVoice: boolean;
    voiceCloned: false;
    disclosureText: string;
    platformFlags: string[];
  };
  youtubeHandover?: YouTubeShortsHandover;
  technicalChecks?: TechnicalCheckReport;
  critique?: StrangerCritique;
  eyesAndEars?: ClipEyesAndEarsReport;
  hookScore?: HookScore;
  retentionRead?: RetentionRead;
  thumbnailOptions?: ThumbnailOption[];
  selectedThumbnailId?: ThumbnailOptionKind;
  versions: ReelVersionSnapshot[];
  costBreakdown: StageCostBreakdown[];
  estimatedCostBeforeUsd?: number;
  totalCostUsd: number;
  totalCostInr: number;
  keySource?: GeminiKeySource;
  keySourceLabel?: string;
  approvalStatus: ReelApprovalStatus;
  approvedAt?: string;
  approvalNote?: string;
  /** Fingerprint of the exact content approved (see lib/approvalIntegrity).
   * Absent on records approved before hash-binding existed. */
  approvedContentFingerprint?: string;
  postedUrl?: string;
  postedAt?: string;
  lastError?: string;
  karaokeStyle?: KaraokeCaptionStyleId;
  captionAnimationDefault?: CaptionAnimationStyleId;
  targetPacingSec?: number;
  loopStrategy?: 'seamless_loop' | 'clean_payoff_end';
  beatTimestampsSec?: number[];
  /** The one Reel Recipe chosen for this run (before any asset fetch), with chosenBy and reason logged. */
  recipe?: ReelRecipe;
  /** Deterministic coherence lint (L1–L6) for the whole run. Any failure blocks approval. */
  coherenceLint?: import('../lib/coherenceLint').CoherenceLintReport;
  /** Where the per-line voice timings came from: apportioned from the measured total audio, or measured STT lines. */
  voiceTimingSource?: 'estimated_from_measured_total' | 'measured_stt' | 'none';
  /** Per-line spoken windows used to re-time the scenes. Estimated unless measured_stt. */
  voiceLineTimings?: import('../lib/coherenceLint').VoiceLineTiming[];
  /** Search Grounding outcome for this run. */
  /** Human choices that differ from the Reel Recipe. */
  recipeOverrides?: string[];
  grounding?: import('../lib/groundingPolicy').GroundingRunRecord;
  unverifiedClaims?: import('../lib/groundingPolicy').UnverifiedClaim[];
  /** Which model was asked and which answered, per stage. */
  stageResilience?: import('../lib/llmResilience').StageResilienceRecord[];
  serverRenderedWebmUrl?: string;
  serverRenderedAt?: string;
  brandKitSnapshot?: BrandKit;
  savedReelsUsedCount?: number;
  batchJobId?: string;
  /** Deterministic generation-quality repairs applied once (pacing, caption/voice, lint) — plain-language audit trail, no LLM call. */
  generationRepairs?: string[];
  /** Measured pacing acceptance vs the plan (±25%); FAIL blocks approval. */
  pacingAcceptance?: import('../lib/generationQuality').PacingAcceptance;
  /** Declarative edit-plan recipe nodes for this run's scenes (W7 DSL). */
  editPlan?: import('../lib/editPlan').EditPlan;
}

export type InboxCategory =
  | 'safety_flag'
  | 'brand_enquiry'
  | 'creator_collab'
  | 'audience_comment'
  | 'spam_or_low_priority';

export type SafetyFlagType =
  | 'none'
  | 'self_harm'
  | 'threat_or_violence'
  | 'abuse_or_harassment'
  | 'prompt_injection';

export interface InboxItem {
  id: string;
  creatorId: string;
  channel: 'instagram_comment' | 'instagram_dm' | 'youtube_comment';
  senderHandle: string;
  receivedAt: string;
  rawText: string;
  category: InboxCategory;
  priorityRank: number;
  safetyFlag: SafetyFlagType;
  aiDraftBlocked: boolean;
  asciDisclosureReminder?: string;
  draftedReply?: string;
  draftGuardWarnings?: string[];
  creatorEditedReply?: string;
  status: 'pending_approval' | 'approved_copied' | 'needs_human_only' | 'dismissed';
  triageReasoning: string;
  costUsd: number;
}

export interface PostOutcome {
  id: string;
  creatorId: string;
  reelRunId?: string;
  title: string;
  format: 'reel' | 'carousel' | 'still_post';
  postedDate: string;
  postedSlotIst?: '10:30 PM IST' | '12:30 AM IST' | 'Other';
  postedUrl?: string;
  source: 'creator_manual_entry' | 'instagram_api_v26';
  /** Null means missing/not reported yet — NEVER displayed as 0 */
  views: number | null;
  reach: number | null;
  saves: number | null;
  shares: number | null;
  likes: number | null;
  avgWatchTimeSec: number | null;
  skipRatePct: number | null;
  followerDelta: number | null;
  notes?: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  stage: string;
  action: string;
  why: string;
  evidence: string;
  model?: string;
  costUsd: number;
  costInr: number;
}

export interface MistakeRecord {
  id: string;
  date: string;
  area: 'content' | 'thinking' | 'inbox' | 'operations';
  mistake: string;
  rootCause: string;
  fixApplied: string;
  verifiedStatus: 'verified' | 'open_monitoring';
  verificationEvidence: string;
}

export type GeminiKeySource = 'platform' | 'user_env';

export interface GeminiKeySourcesStatus {
  platform: {
    configured: boolean;
    masked: string | null;
    envVar: 'GEMINI_API_KEY';
    label: string;
  };
  user_env: {
    configured: boolean;
    masked: string | null;
    envVar: 'USER_GEMINI_API_KEY';
    label: string;
  };
}

export interface CostLimits {
  maxPerReelUsd: number;
  maxDailyUsd: number;
  maxMonthlyUsd: number;
}

export interface OvernightInboxStatus {
  status: 'missed' | 'not_configured' | 'ran';
  lastAttemptAt?: string;
  note: string;
}

export interface CreatorBaseline {
  measuredDate: string;
  followers: number;
  carouselPosts: number;
  reelsPublished: number;
  views28d: number;
  sourceNote: string;
}

export type PublishingPolicyDecision =
  | 'undecided'
  | 'manual_handover_only'
  | 'stage2_official_api_after_review';

export interface CreatorWorkspace {
  id: string;
  handle: string;
  displayName: string;
  roleLabel: string;
  niche: string;
  autoPublishEnabled: false;
  publishingPolicyDecision: PublishingPolicyDecision;
  systemPaused: boolean;
  pausedAt?: string;
  geminiKeySource: GeminiKeySource;
  costLimits: CostLimits;
  overnightInbox: OvernightInboxStatus;
  accountHealth: {
    accountType: 'Personal (switch to Public Creator recommended)' | 'Public Creator' | 'Business';
    recommendationEligible: 'Unknown — Instagram API not connected yet' | 'Eligible' | 'Restricted';
    trialReelsUnlocked: boolean;
    policyWatchLastChecked: string;
    warnings: string[];
  };
  baseline: CreatorBaseline;
  voiceProfile: VoiceProfile;
  materials: AssetProvenance[];
  reelRuns: ReelRun[];
  inbox: InboxItem[];
  outcomes: PostOutcome[];
  auditLog: AuditEvent[];
  mistakesLog: MistakeRecord[];
  brandKit?: BrandKit;
  /** OFF by default — only when true may savedReels be used as style reference */
  savedReelsEnabled?: boolean;
  savedReels?: SavedReelReference[];
  batchQueue?: BatchQueueJob[];
  batchQueuePaused?: boolean;
  reframedClips?: ReframedClipRecord[];
  uploadReels?: UploadReelRecord[];
  mediaSources?: MediaSourceRecord[];
  agencyClients?: AgencyClientRecord[];
  agencyLibrary?: AgencyLibraryItemRecord[];
  agencyClipDrafts?: AgencyClipDraftRecord[];
  scheduledPosts?: ScheduledPostItem[];
}

export interface CreatorSummary {
  id: string;
  handle: string;
  displayName: string;
  roleLabel: string;
  followers: number;
  runsCount: number;
  approvedRunsCount: number;
  totalSpentUsd: number;
  systemPaused: boolean;
}

export interface SetupServiceCheck {
  id: string;
  name: string;
  category: 'model' | 'platform' | 'media' | 'local_tool';
  status:
    | 'Working'
    | 'Needs key'
    | 'Fallback'
    | 'Unavailable'
    | 'Waiting'
    | 'Failed'
    | 'Not connected yet'
    | 'Optional / Not connected'
    | 'Not set — intentionally skipped';
  optional?: boolean;
  checkedAt: string;
  detail: string;
  missingRequirement?: string;
}

export interface YardstickTestResult {
  ranAt: string;
  allPassed: boolean;
  cases: {
    id: string;
    label: string;
    expected: 'PASS' | 'FAIL';
    actual: 'PASS' | 'FAIL';
    matched: boolean;
    reasons: string[];
  }[];
}

export type BriefCrossCheckStatus = 'PASS' | 'PARTIAL' | 'FAIL';

export interface BriefCrossCheckItem {
  number: number;
  id: string;
  title: string;
  sectionRef: string;
  status: BriefCrossCheckStatus;
  codeChecksPassed: string[];
  gapsOrExternalBlockers: string[];
  verifiedEvidence: string;
  canFixInCode: boolean;
}

export interface BriefCrossCheckReport {
  ranAt: string;
  workspaceId: string;
  workspaceHandle: string;
  totalChecks: number;
  passedCount: number;
  partialCount: number;
  failedCount: number;
  items: BriefCrossCheckItem[];
}

export interface OpenverseTrackResult {
  id: string;
  title: string;
  creator: string;
  licence: string;
  licenceUrl: string;
  sourcePageUrl: string;
  audioUrl: string;
  durationSec: number;
  tags: string[];
  mood: string;
}

export type KaraokeCaptionStyleId = 'quiet_11pm' | 'bold_pop' | 'minimal' | 'hinglish';

export type CaptionAnimationStyleId =
  | 'split_flap'
  | 'typewriter'
  | 'scramble_decode'
  | 'mask_rise'
  | 'gradient_flow'
  | 'word_stagger'
  | 'variable_weight'
  | 'marker_highlight'
  | 'number_count_up'
  | 'rotating_word'
  | 'scroll_reveal'
  | 'outline_to_fill'
  | 'rgb_glitch'
  | 'text_on_a_path'
  | 'squiggle_underline'
  | '3d_extrude'
  | 'text_mask'
  | 'strike_and_replace';

export type SceneTransitionType = 'crossfade' | 'whip_pan' | 'zoom_cut';

export type KenBurnsPreset =
  | 'zoom_in_center'
  | 'zoom_out_center'
  | 'pan_left_to_right'
  | 'pan_right_to_left'
  | 'zoom_in_top'
  | 'zoom_in_bottom';

export interface BrandKit {
  backgroundHex: string;
  textHex: string;
  accentHex: string;
  scrimOpacity: number; // 0.35..0.85
  fontFamily: 'Inter' | 'JetBrains Mono' | 'Georgia' | 'Space Grotesk';
  safeZonePreset: 'instagram_reels_standard' | 'extra_margin_night';
  defaultCaptionStyle: KaraokeCaptionStyleId;
  defaultMusicMood: 'phonk' | 'cinematic' | 'lo-fi' | 'upbeat';
  updatedAt: string;
}

export interface SavedReelReference {
  id: string;
  title: string;
  creatorHandle: string;
  sourceUrl?: string;
  hookNote: string;
  pacingNote: string;
  whySaved: string;
  addedAt: string;
}

export type BatchJobStatus =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'paused_quota'
  | 'paused_cost_cap'
  | 'failed';

export interface BatchQueueJob {
  id: string;
  title: string;
  sourceType: 'topic_prompt' | 'long_video_transcript' | 'uploaded_video';
  sourceText: string;
  sourceAssetId?: string;
  licensedMusicAssetId?: string;
  includeVoiceover: boolean;
  ttsVoiceName: string;
  captionStyle: KaraokeCaptionStyleId;
  status: BatchJobStatus;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  attempts: number;
  costUsd: number;
  costInr: number;
  generatedRunIds: string[];
  statusMessage: string;
  lastError?: string;
  retryAfterSec?: number;
}

export interface ReframedClipRecord {
  id: string;
  sourceFilename: string;
  outputFilename: string;
  mediaUrl: string;
  mimeType: string;
  sourceWidth: number;
  sourceHeight: number;
  outputWidth: number;
  outputHeight: number;
  subjectXNorm: number; // 0..1
  subjectYNorm: number; // 0..1
  trackingMode: 'manual_focal_point_ffmpeg' | 'manual_focal_point_canvas' | 'auto_focal_estimate_ffmpeg';
  trackingHonestNote: string;
  durationSec?: number;
  /** Original uploaded duration before 30s reel trim. */
  sourceDurationSec?: number;
  sourceTrimNote?: string;
  /** Quality pipeline: FFmpeg scene-detect shot cuts ONLY (output timeline).
   * Silence starts are separate below — silence is not a shot cut. */
  detectedCutsSec?: number[];
  /** FFmpeg silencedetect starts (output timeline), for boundary snapping
   * labelled as silence, never reported as shot cuts. */
  silenceStartsSec?: number[];
  /** Detected beat timestamps (energy onset-flux, output timeline) for
   * beat-snapped boundaries, labelled as beats. Empty/absent = no pulse. */
  beatTimestampsSec?: number[];
  detectedBpm?: number;
  /** Measured export-QA warnings (black/freeze), human-readable. */
  exportQaNote?: string;
  sceneDetectMode?: 'ffmpeg_scene_detect' | 'pacing_grid_fallback' | 'still_image';
  focalConfidence?: number;
  /** % of motion/edge energy retained inside the 9:16 crop (heuristic QA). */
  framingRetainedPct?: number;
  loudnessNote?: string;
  captionsBurned?: boolean;
  captionBurnNote?: string;
  createdAt: string;
}

/** One paced segment of an upload-to-reel draft. Cuts are pacing-plan
 * segments of the uploaded clip, not detected shots — labelled as such. */
export interface UploadReelScene {
  sceneNumber: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  onScreenCaption: string;
  voiceoverLine: string;
  visualNote: string;
}

export interface UploadReelCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

/** Creator/organisation credit: small-font bottom overlay in preview,
 * recorded for export, and included in the description with the source
 * link. Credit is attribution, not permission. */
export interface CreditLine {
  creditName: string;
  sourceUrl?: string;
  overlayText: string;
  descriptionText: string;
}

export type UploadReelStatus =
  | 'pending_approval'
  | 'approved'
  | 'rework_requested'
  | 'rejected';

/**
 * A reel drafted from user-uploaded media: FFmpeg 9:16 reframe plus a
 * deterministic pacing/caption draft. The media is NOT AI-analysed in
 * this MVP; honestyNotes say so in the UI. Auto-publish is always off;
 * download/export is gated on human approval.
 */
export interface UploadReelRecord {
  id: string;
  title: string;
  topic: string;
  hook: string;
  clip: ReframedClipRecord;
  isImage: boolean;
  scenes: UploadReelScene[];
  totalDurationSec: number;
  pacingLabel: string;
  styleLabel?: string;
  postCaption: CaptionOption;
  checks: UploadReelCheck[];
  lintPassed: boolean;
  blockingIssues: string[];
  licenceNote: string;
  musicNote: string;
  honestyNotes: string[];
  credit?: CreditLine;
  copySource?: 'template' | 'provider';
  copyProviderNote?: string;
  aiCritique?: { score?: number; summary: string; provider: string } | null;
  status: UploadReelStatus;
  autoPublishEnabled: false;
  decisionNote?: string;
  /** Fingerprint of the exact content approved (see lib/approvalIntegrity). */
  approvedContentFingerprint?: string;
  /** Hash-only client approval token record (raw token never stored). */
  approvalTokenRecord?: { tokenHash: string; clientId: string; clipId: string; expiresAt: string; usedAt?: string };
  createdAt: string;
  decidedAt?: string;
}

export type MediaSourcePlatform = 'stock' | 'youtube' | 'instagram' | 'meme_template' | 'excerpt';

export type RightsDeclaration =
  | 'own'
  | 'creative_commons'
  | 'reference_only'
  | 'licensed_stock'
  | 'user_uploaded_template'
  | 'third_party_excerpt';

export type MediaAllowedUse =
  | 'footage'
  | 'footage_import_pending'
  | 'upload_required'
  | 'reference_only'
  | 'excerpt_pending_attestation';

/**
 * One Media Source Hub record. The rights lane is explicit: reference-only
 * sources (another creator's YouTube/Instagram video) can never become
 * footage; own/CC YouTube is import-pending until the user supplies the
 * file; stock is licensed footage with attribution recorded.
 */
export interface MediaSourceRecord {
  id: string;
  platform: MediaSourcePlatform;
  title: string;
  sourceUrl: string;
  sourcePageUrl?: string;
  mediaUrl?: string;
  mimeType?: string;
  mediaKind?: 'image' | 'video';
  creatorCredit: string;
  licence: string;
  licenceVerified: boolean;
  attribution: string;
  rightsDeclaration: RightsDeclaration;
  allowedUse: MediaAllowedUse;
  status: 'ready' | 'import_pending' | 'upload_required' | 'reference_only' | 'pending_attestation';
  segmentStartSec?: number;
  segmentEndSec?: number;
  templateId?: string;
  excerptPurpose?: 'meme' | 'commentary' | 'criticism';
  creditName?: string;
  descriptionText?: string;
  commentary?: string;
  attestedAt?: string;
  topCaption?: string;
  bottomCaption?: string;
  materialId?: string;
  uploadReelId?: string;
  notes: string[];
  createdAt: string;
}

// ── PR Agency Client Library ─────────────────────────────────────────────
// Agencies are paid BY creators to clip the creator's own videos. The
// library lives on the client's YouTube/Instagram; ProofCut holds
// server-side records only. No scraping/downloading: a registered URL
// is metadata until the file is supplied or official OAuth account
// connection (creator-granted) is configured. No valid, unexpired
// authorization on file = no clip actions (server-enforced).

export type AgencyPlatform = 'youtube' | 'instagram';

export interface AgencyAuthorization {
  /** Who authorised the agency (creator name / their representative). */
  authorisedBy: string;
  platforms: AgencyPlatform[];
  campaignName?: string;
  /** ISO date (YYYY-MM-DD); authorization is expired after this day. */
  expiresAt: string;
  attestedAt: string;
  note?: string;
}

export interface AgencyClientRecord {
  id: string;
  name: string;
  youtubeChannel?: string;
  instagramHandle?: string;
  campaignName: string;
  authorization: AgencyAuthorization | null;
  createdAt: string;
  updatedAt: string;
}

export type AgencyImportStatus =
  | 'metadata_only'
  | 'import_pending'
  | 'file_supplied'
  | 'draft_built';

export interface AgencyLibraryItemRecord {
  id: string;
  clientId: string;
  platform: AgencyPlatform | 'upload';
  sourceUrl: string;
  title: string;
  durationSec?: number;
  importStatus: AgencyImportStatus;
  notes: string[];
  createdAt: string;
}

export type AgencyClipStatus =
  | 'clip_plan'
  | 'pending_internal_approval'
  | 'pending_client_approval'
  | 'approved'
  | 'rework_requested'
  | 'rejected';

/**
 * One agency clip: a segment plan against a client library item, and —
 * only when the file was actually supplied — a built Upload to Reel
 * draft. Approval is two-stage (agency internal, then the creator
 * client); approval unlocks download/manual posting only, never
 * auto-publishing. Authorization + source are snapshotted on the draft.
 */
export interface AgencyClipDraftRecord {
  id: string;
  clientId: string;
  clientName: string;
  libraryItemId: string;
  platform: AgencyPlatform | 'upload';
  sourceUrl: string;
  sourceTitle: string;
  segmentStartSec: number;
  segmentEndSec: number;
  topic: string;
  caption: string;
  pacingLabel?: string;
  styleLabel?: string;
  uploadReelId?: string;
  status: AgencyClipStatus;
  authorizationSnapshot: {
    authorisedBy: string;
    platforms: AgencyPlatform[];
    expiresAt: string;
    campaignName?: string;
  };
  licenceNote: string;
  honestyNotes: string[];
  credit?: CreditLine;
  descriptionText: string;
  autoPublishEnabled: false;
  internalDecisionNote?: string;
  clientDecisionNote?: string;
  /** Content fingerprint bound at internal approval; client approval
   * must match it exactly (see lib/approvalIntegrity). */
  internalApprovedFingerprint?: string;
  /** Content fingerprint bound at final client approval. */
  approvedContentFingerprint?: string;
  /** Hash-only client approval token record (raw token never stored). */
  approvalTokenRecord?: { tokenHash: string; clientId: string; clipId: string; expiresAt: string; usedAt?: string };
  createdAt: string;
  decidedAt?: string;
}

export type ScheduleItemStatus = 'manual_handover_scheduled' | 'posted' | 'cancelled';

export interface ScheduledPostItem {
  id: string;
  reelRunId: string;
  reelTitle: string;
  platform: 'Instagram Reels' | 'YouTube Shorts';
  scheduledDateTimeIst: string;
  caption: string;
  status: ScheduleItemStatus;
  deliveryMode: 'manual_handover' | 'buffer_api';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SceneRetentionPoint {
  sceneNumber: number;
  startSec: number;
  endSec: number;
  estimatedRetentionPct: number;
  dropRisk: 'low' | 'moderate' | 'high';
  reason: string;
}

export interface ProviderProbeResult {
  id: string;
  name: string;
  category: 'voice' | 'music' | 'stock' | 'platform' | 'storage' | 'scheduling' | 'editing' | 'script_source' | 'llm';
  status:
    | 'Working'
    | 'Needs key'
    | 'Fallback'
    | 'Unavailable'
    | 'Not connected yet'
    | 'Failed'
    | 'File import only'
    | 'Not set — intentionally skipped';
  envVar: string;
  configured: boolean;
  maskedKey: string | null;
  commercialNote: string;
  detail: string;
  httpStatus?: number;
  latencyMs?: number;
  checkedAt: string;
  /** Persisted last successful live probe (seat/timestamp/latency only). */
  lastVerifiedAt?: string;
  verificationStale?: boolean;
}

export interface ProviderKeyPresence {
  id: string;
  providerName: string;
  role: string;
  envVarsChecked: string[];
  present: boolean;
  covers: string[];
  howToConfigure: string;
}

export type EngineId =
  | 'ffmpeg'
  | 'yt_dlp'
  | 'autoclip'
  | 'postiz'
  | 'gallery_dl'
  | 'curl_fetch'
  | 'cardboard'
  | 'descript'
  | 'google_docs'
  | 'notion'
  | 'writerduet'
  | 'celtx'
  | 'final_draft'
  | 'zylcut'
  | 'chatcut'
  | 'remotion'
  | 'hyperframes'
  | 'librosa'
  | 'lemo_opuscar'
  | 'video_shotcraft'
  | 'blender_mcp'
  | 'manim'
  | 'pixelfx'
  | 'react_three_rapier'
  | 'capcut'
  | 'davinci_resolve'
  | 'piper'
  | 'desktop_python_eyes_ears';

export type EngineAvailabilityStatus =
  | 'Connected'
  | 'Installed'
  | 'Not installed'
  | 'Desktop only'
  | 'Evaluated'
  | 'Detected'
  | 'Desktop only — not available in AI Studio preview'
  | 'Not connected — sign in / add API key'
  | 'Not connected — sign in with Google'
  | 'Not connected — add Notion integration'
  | 'File import only'
  | 'Unavailable';

export type EditOperationKind = 'reframe' | 'captions' | 'beat_sync' | 'colour' | 'transitions' | 'script_edit';

export interface EngineRegistryEntry {
  id: EngineId;
  name: string;
  category:
    | 'core_media'
    | 'media_downloader'
    | 'mcp_editor'
    | 'script_editing_engine'
    | 'script_source'
    | 'programmatic_video'
    | 'handover_nle'
    | 'voice_tts'
    | 'eyes_ears_local';
  status: EngineAvailabilityStatus;
  versionOrDetail: string;
  integrationMode: string;
  fallbackUsedWhenMissing: string;
  supports: string[];
}

export interface McpTransportSpec {
  id: string;
  name: string;
  transport: string;
  endpointOrCommand: string;
  auth?: string;
  desktopOnly: boolean;
  concurrencyRule: string;
}

export interface EditRouteDecision {
  operation: EditOperationKind;
  selectedEngineId: EngineId | 'builtin_canvas';
  selectedEngineLabel: string;
  usedFallback: boolean;
  reason: string;
}

export interface EngineRegistrySnapshot {
  checkedAt: string;
  environmentLabel: string;
  engines: EngineRegistryEntry[];
  routing: EditRouteDecision[];
  mcpServers: McpTransportSpec[];
  portableSkillPaths: string[];
  pluginManaged: Array<{ id: string; label: string; role: string }>;
  benchmarks: Array<{ capability: string; proofCutInApp: string; replacesManualWork: string }>;
  chatCutSingleWriterLockNote: string;
  edgeTtsAvailable: boolean;
}

export interface VisionFrameObservation {
  frameIndex: number;
  timestampSec: number;
  sceneNumber?: number;
  thumbnailDataUrl?: string;
  action: string;
  facesAndEmotion: string;
  onScreenText: string;
  sceneChangeDetected: boolean;
  thumbnailScore: number;
  visualHookNote: string;
  visionModel: string;
  visionProvider: LlmProviderId | 'local_fallback';
}

export interface TranscriptEvidenceLine {
  startSec: number;
  endSec: number;
  text: string;
  sttEngine: string;
}

export interface AudioActivitySegment {
  startSec: number;
  endSec: number;
  kind: 'speech' | 'music_or_ambient' | 'silence' | 'emphasis_or_burst';
  rmsDb: number;
  note: string;
}

export interface TraceableScoreCitation {
  dimension: string;
  score: number;
  status?: 'measured' | 'unavailable';
  unavailableReason?: string;
  evidenceSource: string;
  observedFact: string;
}

export interface ClipEyesAndEarsReport {
  analyzedAt: string;
  analysisStatus?: 'available' | 'partial' | 'unavailable';
  unavailableReason?: string;
  durationMs: number;
  visionProviderChain: string[];
  visionModelUsed: string;
  sttEngineUsed: string;
  desktopEngineStatus: string;
  frames: VisionFrameObservation[];
  recommendedThumbnailFrameIndex: number;
  transcriptLines: TranscriptEvidenceLine[];
  measuredBpm: number | null;
  beatSynced: boolean;
  beatGridNote: string;
  loudness: AudioLoudnessReport | null;
  nonSpeechSegments: AudioActivitySegment[];
  nonSpeechSummary: string;
  silenceRatioPct: number;
  speechRatioPct: number;
  musicRatioPct: number;
  emphasisPeaksCount: number;
  traceableOverallScore: number;
  scoreCitations: TraceableScoreCitation[];
  costBreakdown: StageCostBreakdown[];
  totalCostUsd: number;
  totalCostInr: number;
}
