export type AssetOrigin =
  | 'creator_original'
  | 'licensed_stock'
  | 'ai_generated_reference'
  | 'licensed_audio'
  | 'text_card'
  /** Batch 10B: receipt/data card from buyer-supplied figures only. */
  | 'proof_card'
  /** Third-party material with no licence grant (e.g. meme templates).
   * Always licence "licence unknown", commercialAllowed false. */
  | 'third_party_reference';

import type { SceneCoherenceLint } from '../lib/coherenceLint';
import type { ReelRecipe, ReelVisualIntent } from '../lib/reelRecipe';
import type { AssetVerificationResult } from '../lib/assetVerification';
import type { FocalPoint } from '../lib/compositionScore';
import type { ProofCardPlan } from '../lib/proofCard';
import type { HookCardPlan } from '../lib/hookVisualMatch';
import type { CreatorPlaceholderScene } from '../lib/creatorShotList';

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
  /** Batch 7 user-declared creator visual role; never claimed as detected. */
  visualRole?: 'on_camera' | 'screen_proof' | 'b_roll' | 'still';
  /** Detected shot cuts in this creator clip, when reframing measured them. */
  detectedCutsSec?: number[];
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
  fallbackRung?: 'candidate' | 'requery' | 'youtube' | 'text_card' | 'creator' | 'premise_youtube' | 'proof_card' | 'hook_card' | 'instagram';
  /** Batch 10B proof-card plan (buyer figures verbatim); set iff fallbackRung is 'proof_card'. */
  proofCard?: ProofCardPlan;
  /** Batch 11 hook card plan; set when scene 1 visual does not match hook stake. */
  hookCard?: HookCardPlan;
  /** Batch 11 needs-buyer-input placeholder with exact shot instruction. */
  creatorPlaceholder?: CreatorPlaceholderScene;
  /** Start offset inside the source clip for creator/premise segments. */
  sourceStartSec?: number;
  /** Deterministic coherence lint for this scene (L1–L6). A failure blocks approval. */
  coherenceLint?: SceneCoherenceLint;
  /** Measured or estimated window of the spoken line inside the reel timeline. */
  voiceLineStartSec?: number;
  voiceLineEndSec?: number;
  /** Ranked footage candidates examined for this scene, with the nouns each matched. */
  candidateLog?: { query: string; provider: string; title: string; matchedNouns: string[]; chosen: boolean }[];
  /** The line was edited after the voice audio was generated. */
  voiceStale?: boolean;
  /** Caption timing inside the scene (timeline editor). Absent = whole scene. */
  captionOffsetSec?: number;
  captionDurationSec?: number;
  /** Main-subject centre from stock vision (frame fractions 0..1); render crops focal-biased. Absent = centre crop. */
  focalPoint?: FocalPoint;
  /** Vision relevance 0-1 of chosen stock vs scene need. Absent = vision not run/unscored. */
  visionRelevance?: number;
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
  /** Deterministic caption repairs applied before linting (v4 guard audit). */
  repairNotes?: string[];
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
  /** 21 Dec: disclosed-TTS ceiling label; synthetic is never human. */
  voiceCeilingLabel?: string;
  reviewerModel: string;
  singleProviderNotice: string;
}

export type LlmProviderId = 'gemini' | 'meta' | 'openai' | 'grok' | 'groq' | 'cloudflare' | 'openrouter' | 'sambanova';

export type VoicePathId = 'elevenlabs_paid' | 'gemini_tts' | 'edge_tts' | 'text_led' | 'human_take';

/**
 * Per-cell take/TTS script binding (20 Dec panel fix): the audio on a
 * run is bound to the exact script it reads, by hash of the
 * normalized (canonicalScriptLines) voiceover lines. A human take
 * declares the hash of the lines it was recorded to; TTS generated
 * in-pipeline is bound to the run script by construction. A binding
 * whose scriptHash no longer matches the run's scenes — or human
 * audio with no binding at all — blocks approval/render fail-closed
 * (lib/humanVoice voiceScriptBindingBlockReason). This is what stops
 * one cell's take (e.g. a finance recording) shipping under another
 * cell's script (e.g. squat form) as if it were that cell's voice.
 */
export interface VoiceScriptBinding {
  version: 'voice-script-binding-v1-2026-12-20';
  /** What produced the bound audio. 'none' = text-led, no voice audio. */
  source: 'human_take' | 'tts' | 'none';
  /** Hash of the normalized lines the audio reads (script-<16 hex>). */
  scriptHash: string;
  /** Hash of the run script lines at binding time. */
  runScriptHash: string;
  status: 'matched' | 'mismatched' | 'unbound' | 'no_audio';
  /** Human-readable, disclosed reason — never a silent swap. */
  disclosure: string;
  /** A supplied human take that was refused (mismatch/unbound), if any. */
  rejectedTake?: {
    boundScriptHash: string | null;
    reason: string;
  };
}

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
  | 'blocked_failed_format'
  | 'passed_no_reel'
  | 'stopped_cost_limit';

export type ThumbnailOptionKind = 'first_frame' | 'best_contrast' | 'hook_moment';

export interface ThumbnailOption {
  id: ThumbnailOptionKind;
  label:
    | 'First Frame'
    | 'Best-Contrast Frame'
    | 'Mid-Reel Frame (contrast unmeasured)'
    | 'Hook Moment';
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

export type ContentTypeId =
  | 'talking_head_finance'
  | 'list_verdict'
  | 'tutorial_demo'
  | 'comedy'
  | 'travel_cinematic';

export interface VisualSourcingStatus {
  youtube: {
    status: 'used' | 'skipped' | 'failed';
    reason: string;
  };
  instagram: {
    status: 'pasted_only' | 'skipped';
    reason: string;
  };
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
  /** Script-hash binding of the run's voice audio (see VoiceScriptBinding). */
  voiceScriptBinding?: VoiceScriptBinding;
  /** 21 Dec per-scene human-take intake records (lib/perSceneTakeIntake).
   *  Intake alone never relabels the voice human. */
  perSceneTakes?: import('../lib/perSceneTakeIntake').PerSceneTakeRecord[];
  perSceneTakeIntakeLabel?: string;
  /** Batch 8 guided-recording take bound to this run's script hash (server/guidedTake GuidedTakeRecord). */
  guidedTake?: {
    takeId: string;
    runId: string;
    scriptHash: string;
    scriptLines: string[];
    status: 'current' | 'stale';
    uploadedAt: string;
    mimeType: string;
    sourceFilename: string;
    storedPath: string;
    alignedWavPath: string;
    takeSha256: string;
    durationSec: number;
    alignment: {
      assessment: unknown;
      sourceDurationSec: number;
      alignedDurationSec: number;
      segmentCount: number;
      scenes: Array<{ sceneNumber: number; driftSec: number; trimmedSec: number; slotDurationSec: number; status: string }>;
      warnings: string[];
      limits: string[];
      loudness: unknown;
    };
    approvalResetFrom: string | null;
  };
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
  /** Batch 17: rendered-TTS ears verification from existing
   * transcriptLines (zero extra STT quota). Proxy, NOT a judge score. */
  ttsEars?: import('../lib/ttsEarsHarness').TtsEarsVerification;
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
  contentType?: ContentTypeId;
  visualSourcingStatus?: VisualSourcingStatus;
  targetPacingSec?: number;
  loopStrategy?: 'seamless_loop' | 'clean_payoff_end';
  beatTimestampsSec?: number[];
  /** The one Reel Recipe chosen for this run (before any asset fetch), with chosenBy and reason logged. */
  recipe?: ReelRecipe;
  /** Deterministic coherence lint (L1–L6) for the whole run. Any failure blocks approval. */
  coherenceLint?: import('../lib/coherenceLint').CoherenceLintReport;
  /** Where the per-line voice timings came from: apportioned from the measured total audio, or measured STT lines. */
  voiceTimingSource?: 'estimated_from_measured_total' | 'measured_stt' | 'segment_aligned_take' | 'none';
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
  /** Last export preset + measured QA (ffprobe/loudnorm). Measured only. */
  lastExport?: {
    presetId: string;
    width: number;
    height: number;
    durationSec: number | null;
    measuredLufs: number | null;
    measuredTruePeakDb?: number | null;
    hasAudio: boolean;
    sizeBytes: number;
    renderedAt: string;
    /**
     * Batch 18A: fingerprint of the render plan this file was
     * rendered from, also stamped into the MP4 metadata at render
     * time so a swapped/stale file is detectable. Absent on exports
     * made before the stamp existed — absence is unknown, not match.
     */
    planFingerprint?: string;
    /** Sealed authoritative export manifest (PR59), delivery-rechecked. */
    manifest?: unknown;
  };
  /** Pre-render sealed manifest awaiting render completion (PR59). */
  pendingExportManifest?: unknown;
  brandKitSnapshot?: BrandKit;
  savedReelsUsedCount?: number;
  batchJobId?: string;
  /** Deterministic generation-quality repairs applied once (pacing, caption/voice, lint) — plain-language audit trail, no LLM call. */
  generationRepairs?: string[];
  /** Supplied-script mode record (lib/suppliedScript): exact caller
   * lines used verbatim + their script hash. Absent on generated runs. */
  suppliedScript?: import('../lib/suppliedScript').SuppliedScriptRecord;
  /**
   * Batch 17 failure-floor record (lib/failureFloor): catastrophic
   * guarantee failures block approval. Absent on older runs —
   * absence is unknown, never read as floor-met.
   */
  failureFloor?: import('../lib/failureFloor').FailureFloorRecord;
  /** Measured pacing acceptance vs the plan (±25%); FAIL blocks approval. */
  pacingAcceptance?: import('../lib/generationQuality').PacingAcceptance;
  /** Declarative edit-plan recipe nodes for this run's scenes (W7 DSL). */
  editPlan?: import('../lib/editPlan').EditPlan;
  /** Creative Powerhouse selection + user instructions used for this draft. */
  powerhouse?: import('../lib/powerhouse').PowerhouseInfo;
  instructions?: string;
  /**
   * Batch 20B: the exact assessed sendableDetail this run was
   * generated with (payload buyerDetail, trimmed, <=600 chars) —
   * persisted so the creator shot list for THIS run names figures
   * from this run's detail, never from whatever intake is current
   * when the run is reopened. Absent = none supplied, or a run
   * recorded before this field existed (distinguish via
   * originality.buyerDetailSupplied; absence is never read as a
   * detail). Withheld intake segments were never sent and are
   * never stored here.
   */
  buyerDetail?: string;
  /**
   * Batch 22B: per-pick stock licence snapshot taken at generation
   * time (lib/stockLicenceRecord), so the run record itself answers
   * what licence each stock/third-party scene was picked under
   * without re-joining the mutable asset registry. Absent on runs
   * recorded before this field existed — absence is licence
   * UNRECORDED (fail-closed), never read as licensed, and old runs
   * are never backfilled from today's registry.
   */
  stockLicencePicks?: import('../lib/stockLicenceRecord').StockLicencePickRecord[];
  /**
   * Batch 23A script audit summary (lib/scriptAuditGate): dry rubric,
   * payoff verdict, script-visual coherence and the bounded-repair
   * log for this run's final script. Display evidence only — the
   * approval gate recomputes from scenes/hook/buyerDetail, and the
   * record is recomputed on load, so editing this summary cannot
   * unblock a reel. Absent on runs recorded before this field
   * existed — absence is unrecorded, never read as passed (approval
   * still recomputes the gate from the scenes).
   */
  scriptAudit?: import('../lib/scriptAuditGate').ScriptAuditRecord;
  /**
   * Batch 26A persisted audio-hook evidence (lib/audioHookEvidence):
   * raw measurements only (onset times, first-word time, BGM/voice
   * levels, hook peak/RMS, coverage, loudness, measuredAt, source/
   * method) — no stored verdict. Approval recomputes the audio-hook
   * audit from these numbers; a measured fail blocks agency
   * approval, unmeasured warns disclosed. Absent on runs recorded
   * before this field existed — absence is unmeasured (disclosed
   * degrade), never read as passed and never backfilled on load.
   */
  audioHookEvidence?: import('../lib/audioHookEvidence').AudioHookEvidence;
  /**
   * Batch 29 persisted visual-measurement evidence
   * (lib/visualEvidence): raw measurements only (subject box, mean
   * colour, type base, layout rects, caption-band alpha, measuredAt,
   * source/method, scenes fingerprint) — no stored verdict. Approval
   * recomputes the batch-27 visual audit from these numbers
   * (lib/batch29Wiring); absent/stale/partial evidence warns
   * unmeasured disclosed, never passes. Absent on runs recorded
   * before this field existed — never backfilled on load.
   */
  visualEvidence?: import('../lib/visualEvidence').VisualMeasurementEvidence;
  /**
   * Batch 30 persisted BGM ducking envelope (lib/duckingEnvelope):
   * raw inputs (voice windows, envelope/render gains, ramp) + derived
   * gain-curve points + plan fingerprint — no stored verdict.
   * Approval recomputes the stacked-ducking audit from these inputs;
   * absent/stale/tampered reads unmeasured disclosed, never assumed
   * envelope=1 and never backfilled on load.
   */
  duckingEnvelope?: import('../lib/duckingEnvelope').DuckingEnvelopeRecord;
  /**
   * Batch 30 persisted per-scene night-luminance samples
   * (lib/nightLuminance), written by the batch 31B sampler
   * (lib/nightSampler + server/nightFrameSampler: local ffmpeg
   * source-frame pixels / card colour, zero provider quota).
   * Approval recomputes the strict night audit with expected-scene
   * completeness; corrupt samples hard-block, measured glare
   * blocks agency / warns personal, absent/partial samples warn
   * or block unmeasured — night is never read as passed from
   * declaration. Absent on runs recorded before the sampler.
   */
  nightLuminanceSamples?: import('../lib/nightLuminance').SceneLuminanceSample[];
  /**
   * Batch 31B sampler provenance (lib/nightSampler): per-scene
   * method/status/reason + quota disclosure. Display/audit
   * evidence only — approval recomputes from the raw samples
   * above, so editing this record cannot unblock a reel.
   * Sanitized on load; corrupt records drop, never backfilled.
   */
  nightSampler?: import('../lib/nightSampler').NightSamplerRecord;
  /** Rapid Numbered List format record (config, points, layout, lint) when
   * the run was generated in that format. Absent on ordinary runs. */
  rapidList?: import('../lib/rapidListFormat').RapidListRunRecord;
  /** Engine brain plan + audit for this run (automatic technique selection). */
  brain?: {
    plan: import('../lib/brainRules').BrainPlan;
    issues: import('../lib/brainRules').BrainIssue[];
  };
  /** Batch 4 originality/hook record: lint before -> after repair, buyer
   * detail supplied or placeholders owed, hook tournament scores. */
  originality?: {
    beforeScore: number;
    finalScore: number;
    repairRetries: number;
    buyerDetailSupplied: boolean;
    /** Batch 5: detail present in final script (null = none supplied);
     * anchored = placed deterministically after the model ignored it. */
    buyerDetailUsed?: boolean | null;
    buyerDetailAnchored?: boolean;
    /** Batch 5 stance-first measures on the final script. */
    verdictLines?: number;
    claimLines?: number;
    enemyOrMythLines?: number;
    concreteSceneLines?: number;
    needsBuyerInput: import('../lib/originalityLint').BuyerInputNeed[];
    hookTournament: {
      candidates: { id: string; text: string; family: string; score: number }[];
      winnerId: string;
      reasoning: string;
    } | null;
  };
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
  prevHash?: string;
  hash?: string;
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
  agencyClients?: AgencyClientRecord[];
  agencyLibrary?: AgencyLibraryItemRecord[];
  agencyClipDrafts?: AgencyClipDraftRecord[];
  scheduledPosts?: ScheduledPostItem[];
  /** Powerhouse diversity memory: recent concept fingerprints. */
  conceptHistory?: import('../lib/powerhouse').PowerhouseHistoryEntry[];
  /**
   * Batch 27C: persisted first-3s trial records (validated results
   * only, sanitised on load in server/store.ts). Saving a record
   * approves and posts nothing; posting stays manual.
   */
  first3sTrialRecords?: import('../lib/batch25Calendar').PersistedTrialRecord[];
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
  /** Batch 17: per-scene transcript speech + provenance recorded at
   * draft build, so copy-edit relint can judge subtitle scenes.
   * Absent on legacy records — relint then applies the full guard. */
  transcriptTexts?: string[];
  transcriptProvenance?: import('../lib/uploadReel').UploadTranscriptProvenance;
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
  /** ISO timestamp the creator/agency revoked this authorization.
   *  Revocation blocks clipping, approval and clip export immediately,
   *  ahead of expiry. The record is kept (not deleted) for audit. */
  revokedAt?: string;
  revokedBy?: string;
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
    /** Batch41: revocation is snapshotted too — never silently dropped. */
    revokedAt?: string;
    revokedBy?: string;
  };
  licenceNote: string;
  honestyNotes: string[];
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
  | 'autoclip'
  | 'postiz'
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
  | 'Configured — unverified'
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
  /**
   * Batch 17: null when the dimension was observed but no honest
   * quality score exists for it (status 'unknown') — presence of
   * evidence is a fact, not a score. Only a measured/model-scored
   * dimension carries a number; constants never flatter.
   */
  score: number | null;
  status?: 'measured' | 'unknown' | 'unavailable';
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
  /**
   * Batch 18A: STT word-level marks when the ears lane produced
   * them, persisted with the run so karaoke/L1 alignment survives
   * save/load and re-render. Read through sanitizeEarsWordMarks
   * (lib/ttsEarsHarness) — corrupt stored marks are dropped, never
   * used as timing evidence. Absent = segment marks only.
   */
  wordMarks?: import('../lib/ttsEarsHarness').EarsWordMark[];
  /** Batch 17: STT lane chain incl. quota reservations/denials and
   * 429 no-retry disclosure. Absent on older runs. */
  sttAttemptedChain?: string[];
  /** Heard delivery features (pace variance/pauses/energy) for the critique voice score; absent on older runs. */
  voiceDelivery?: import('../lib/voiceDelivery').VoiceDeliveryFeatures;
  measuredBpm: number | null;
  beatSynced: boolean;
  beatGridNote: string;
  loudness: AudioLoudnessReport | null;
  nonSpeechSegments: AudioActivitySegment[];
  nonSpeechSummary: string;
  /** Batch 89: null = unmeasured, never a fabricated 100/0. */
  silenceRatioPct: number | null;
  speechRatioPct: number | null;
  musicRatioPct: number | null;
  emphasisPeaksCount: number | null;
  /**
   * Mean of the dimensions that carry a real measured/model score
   * only (batch 17); 0 when none do — read scoredDimensionCount
   * before presenting it. Never fed to the critique prompt.
   */
  traceableOverallScore: number;
  /** Dimensions with a numeric score; absent on older runs. */
  scoredDimensionCount?: number;
  scoreCitations: TraceableScoreCitation[];
  costBreakdown: StageCostBreakdown[];
  totalCostUsd: number;
  totalCostInr: number;
}
