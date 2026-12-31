import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createHash } from 'crypto';
import { issueApprovalToken, verifyApprovalToken } from './server/agencyApprovalToken';
import { sendAgencyAuditCsv } from './server/agencyAuditExport';
import { buildAssetRegistry } from './src/lib/assetRegistry';
import { buildCompletedTrace } from './src/lib/processPanel';
import { conceptFingerprint, parseInstructions, type PowerhouseInfo } from './src/lib/powerhouse';
import { createServer as createViteServer } from 'vite';
import {
  appendAuditEvent,
  appendTrialRecordToWorkspace,
  computeWorkspaceDaySpendUsd,
  computeWorkspaceMonthSpendUsd,
  deleteCreatorWorkspace,
  initCreatorStorage,
  isValidCreatorId,
  listCreatorSummaries,
  loadAllWorkspaces,
  mergeGeneratedRun,
  loadCreatorWorkspace,
  saveCreatorWorkspace,
  workspaceFileExists,
} from './server/store';
import { analyzeVideoWithGemini, isYouTubeUrl } from './server/videoLearning';
import {
  MakeReelJobBusyError,
  cancelMakeReelJob,
  configureMakeReelJobStore,
  getMakeReelJob,
  serializeMakeReelJob,
  startMakeReelJob,
} from './server/makeReelJobs';
import { apiTokenBootMessage, apiTokenEnvInput, checkApiToken, constantTimeTokenEqual } from './server/apiAuth';
import { deliveryGate, resolveDeliveryFile } from './server/deliveryAuth';
import { checkUploadCapacity, freeDiskBytes, sweepExpiredTempEntries } from './server/resourceGuards';
import { buildExportManifest, finalizeExportManifest, manifestGate } from './server/exportManifest';
import { applyExportLoudnessToFloorRecord } from './src/lib/failureFloor';
import { registerGuidedTakeRoutes, refreshGuidedTakeStaleness } from './server/guidedTake';
import { correctRunDisclosure, voiceBlockedGateReason, voiceScriptBindingBlockReason } from './src/lib/humanVoice';
import { isValidSeamCoverAssetId, planSeamRenderApply } from './server/seamRenderApply';
import { planBatch36QualityForRun } from './server/batch36QualityWiring';
import { planBatch38QualityForRun } from './server/batch38QualityWiring';
import { planBatch39QualityForRun } from './server/batch39QualityWiring';
import { planBatch40QualityForRun } from './server/batch40QualityWiring';
import { planBatch41QualityForRun } from './server/batch41QualityWiring';
import { planBatch42QualityForRun } from './server/batch42QualityWiring';
import { planBatch43QualityForRun } from './server/batch43QualityWiring';
import { planBatch44QualityForRun } from './server/batch44QualityWiring';
import { planBatch45QualityForRun } from './server/batch45QualityWiring';
import { planBatch46QualityForRun } from './server/batch46QualityWiring';
import { planBatch47QualityForRun } from './server/batch47QualityWiring';
import { planBatch48QualityForRun } from './server/batch48QualityWiring';
import { planBatch49QualityForRun } from './server/batch49QualityWiring';
import { planBatch50QualityForRun } from './server/batch50QualityWiring';
import { planBatch51QualityForRun } from './server/batch51QualityWiring';
import { planBatch52QualityForRun } from './server/batch52QualityWiring';
import { planBatch53QualityForRun } from './server/batch53QualityWiring';
import { planBatch54QualityForRun } from './server/batch54QualityWiring';
import { planBatch55QualityForRun } from './server/batch55QualityWiring';
import { planBatch56QualityForRun } from './server/batch56QualityWiring';
import { planBatch57QualityForRun } from './server/batch57QualityWiring';
import { planBatch58QualityForRun } from './server/batch58QualityWiring';
import { planBatch59QualityForRun } from './server/batch59QualityWiring';
import { planBatch60QualityForRun } from './server/batch60QualityWiring';
import { planBatch61QualityForRun } from './server/batch61QualityWiring';
import { planBatch62QualityForRun } from './server/batch62QualityWiring';
import { planBatch63QualityForRun } from './server/batch63QualityWiring';
import { planBatch64QualityForRun } from './server/batch64QualityWiring';
import { planBatch65QualityForRun } from './server/batch65QualityWiring';
import { planBatch66QualityForRun } from './server/batch66QualityWiring';
import { planBatch67QualityForRun } from './server/batch67QualityWiring';
import { planBatch68QualityForRun } from './server/batch68QualityWiring';
import { planBatch69QualityForRun } from './server/batch69QualityWiring';
import { planBatch70QualityForRun } from './server/batch70QualityWiring';
import { planBatch71QualityForRun } from './server/batch71QualityWiring';
import { planBatch72QualityForRun } from './server/batch72QualityWiring';
import { planBatch73QualityForRun } from './server/batch73QualityWiring';
import { planBatch74QualityForRun } from './server/batch74QualityWiring';
import { planBatch75QualityForRun } from './server/batch75QualityWiring';
import { planBatch76QualityForRun } from './server/batch76QualityWiring';
import { planBatch77QualityForRun } from './server/batch77QualityWiring';
import { planBatch78QualityForRun } from './server/batch78QualityWiring';
import { planBatch79QualityForRun } from './server/batch79QualityWiring';
import { planBatch80QualityForRun } from './server/batch80QualityWiring';
import { planBatch81QualityForRun } from './server/batch81QualityWiring';
import { planBatch82QualityForRun } from './server/batch82QualityWiring';
import { planBatch83QualityForRun } from './server/batch83QualityWiring';
import { planBatch84QualityForRun } from './server/batch84QualityWiring';
import { planBatch85QualityForRun } from './server/batch85QualityWiring';
import { planBatch86QualityForRun } from './server/batch86QualityWiring';
import { planBatch87QualityForRun } from './server/batch87QualityWiring';
import { planBatch88QualityForRun } from './server/batch88QualityWiring';
import { planBatch89QualityForRun } from './server/batch89QualityWiring';
import { planBatch90QualityForRun } from './server/batch90QualityWiring';
import { planBatch91QualityForRun } from './server/batch91QualityWiring';
import { planBatch92QualityForRun } from './server/batch92QualityWiring';
import { planBatch93QualityForRun } from './server/batch93QualityWiring';
import { planBatch94QualityForRun } from './server/batch94QualityWiring';
import { planBatch95QualityForRun } from './server/batch95QualityWiring';
import { planBatch96QualityForRun } from './server/batch96QualityWiring';
import { planBatch97QualityForRun } from './server/batch97QualityWiring';
import { planBatch98QualityForRun } from './server/batch98QualityWiring';
import { planBatch99QualityForRun } from './server/batch99QualityWiring';
import { planBatch100QualityForRun } from './server/batch100QualityWiring';
import { planBatch101QualityForRun } from './server/batch101QualityWiring';
import { planBatch102QualityForRun } from './server/batch102QualityWiring';
import { planBatch103QualityForRun } from './server/batch103QualityWiring';
import { planBatch104QualityForRun } from './server/batch104QualityWiring';
import { planBatch105QualityForRun } from './server/batch105QualityWiring';
import { planBatch106QualityForRun } from './server/batch106QualityWiring';
import { planBatch107QualityForRun } from './server/batch107QualityWiring';
import { planBatch108QualityForRun } from './server/batch108QualityWiring';
import { planBatch109QualityForRun } from './server/batch109QualityWiring';
import { planBatch110QualityForRun } from './server/batch110QualityWiring';
import { planBatch111QualityForRun } from './server/batch111QualityWiring';
import { planBatch112QualityForRun } from './server/batch112QualityWiring';
import { planBatch113QualityForRun } from './server/batch113QualityWiring';
import { planBatch114QualityForRun } from './server/batch114QualityWiring';
import { planBatch115QualityForRun } from './server/batch115QualityWiring';
import { planBatch116QualityForRun } from './server/batch116QualityWiring';
import { planBatch117QualityForRun } from './server/batch117QualityWiring';
import { planBatch118QualityForRun } from './server/batch118QualityWiring';
import { planBatch119QualityForRun } from './server/batch119QualityWiring';
import { planBatch120QualityForRun } from './server/batch120QualityWiring';
import { planBatch121QualityForRun } from './server/batch121QualityWiring';
import { planBatch122QualityForRun } from './server/batch122QualityWiring';
import { planBatch123QualityForRun } from './server/batch123QualityWiring';
import { planBatch124QualityForRun } from './server/batch124QualityWiring';
import { planSavedInstagramQualityForRun } from './server/savedInstagramQualityWiring';
import { referencedAssetIdsForRun } from './src/lib/runAssetReferences';
import { parseIdentityConfig, authorizeIdentity, identityConfigured, normalizeIdentityPath, workspacesFor, roleFor } from './server/workspaceIdentity';
import { creatorReviewGate, invalidateClientApprovalTokens } from './server/creatorReviewGate';
import { downloadInstagramReelClip, videoSourcingStatus } from './server/videoSourcing';
import { findExportManifest } from './server/deliveryAuth';
import { RateLimiter } from './server/rateLimit';
import { apiNotFoundBody, jsonBodyError, sendPlainError } from './server/plainError';
import { providerHealth } from './server/providerHealth';
import { healthPayload, sanitizeRequestId, staticCacheControl } from './server/opsHealth';
import { KNOWLEDGE_BOOK_ENTRIES } from './src/data/knowledgeBook';
import { generationPreflight, knowledgeConfidence, readinessScorecard } from './src/lib/allSpheres';
import { strictCheckApiRequest, strictHealthPayload, strictRateCheck } from './server/batch36Options';
import { strictResolveServerMode } from './server/batch52HuntOptions';
import { strictAuthorizeIdentity, strictDeliveryGate, strictParseIdentityConfig, strictResolveDeliveryFile } from './server/batch37Options';
import { strictApprovalContentAudit, strictCheckApiToken, strictSniffGate } from './server/batch38eOptions';
import {
  strictCheckAuthorization, strictDescribeGroundingProbe,
  strictOauthConfigStatus, strictReferencedAssetIds,
  strictScanUnverifiedClaims, strictUploadDigestRecord,
} from './server/batch40HuntOptions';
import { getLocalEnvironmentChecks, getStaticIntegrationChecks } from './server/setupChecks';
// ── W4 desktop bind/auth/headers (Round 2, delimited) ──
import {
  checkDesktopApiToken,
  desktopHandshakeResponse,
  resolveBindHost,
  securityHeaders,
} from './desktop/security';
import {
  isLearnedEditingStyle,
  type LearnedEditingStyle,
} from './src/lib/videoLearning';
import {
  PipelineStageError,
  applyOneSentenceTargetedEdit,
  draftSafeInboxReply,
  generateFullReelRun,
  generateTtsPreview,
  getKeySourceStatus,
  parseGeminiApiError,
  probeGeminiConnection,
} from './server/geminiPipeline';
import {
  getAllProvidersStatus,
  probeSingleProvider,
  setCachedProviderProbe,
} from './server/providers';
import { burnCaptionsIntoClip, reframeUploadedMediaFileTo916, reframeUploadedMediaTo916, MAX_UPLOAD_BYTES } from './server/videoReframe';
import { generateProviderCopy } from './server/qualityCopy';
import { generateHookVariants } from './server/hookVariants';
import { getLiveEngineRegistry } from './server/engineRegistry';
import { runRealEyesAndEarsOnRun } from './server/eyesAndEars';
import { hasRealEyesAndEarsEvidence } from './src/lib/eyesAndEars';
import {
  BEAT_DETECTOR_METHOD_LABEL,
  alignScenesToBeatGrid,
  sanitizeGeminiVoiceName,
} from './src/lib/audioProcessing';
import {
  CAPTION_ANIMATION_IDS,
  assignEditingCraftToScenes,
} from './src/lib/editingEffects';
import { renderRunToServerWebm } from './server/serverRender';
import {
  getAdapterStatuses,
  materialsToLicenceAssets,
  runExportQaWiring,
  runLicenceWiring,
  runRenderLogWiring,
} from './server/adapters/wiring';
import { describeGroundingProbe, scanUnverifiedClaims } from './src/lib/groundingPolicy';
import { relintRun } from './src/lib/lintInputs';
import { refreshScriptAudit, scriptGateForRun } from './src/lib/scriptAuditGate';
import { applyTimelineOp, critiqueIssues, exportPreset, type TimelineOp } from './src/lib/timelineEditor';
import { groundingState } from './server/groundingStore';
import { buildTechnicalChecks, canApproveReel, runCalibrationYardstick } from './src/lib/critiqueRules';
import {
  batch28ApprovalBlockReason,
  checksumGateForSession,
  intakeGateForUpload,
  outcomeGate,
} from './src/lib/batch28Wiring';
import {
  batch29GateForRun,
  batch29HardBlockReason,
  strictExportQaChecks,
} from './src/lib/batch29Wiring';
import {
  batch30GateForRun,
  batch30HardBlockReason,
} from './src/lib/batch30Wiring';
import { sniffGateForUpload, SNIFF_HEAD_BYTES } from './src/lib/contentSniff';
import {
  probeStagedUpload,
  readProbeSidecar,
  recomputeProbeGate,
  removeProbeSidecar,
  type ProbeGate,
} from './server/batch31ProbeWiring';
import {
  buildUploadDigestRecord,
  digestDisclosure,
  sanitizeChunkDigests,
  sanitizeUploadDigestRecord,
  sanitizeWholeFileDigest,
  type UploadDigestRecord,
} from './src/lib/uploadDigestRecord';
import { isValidSha256Hex } from './src/lib/uploadChecksum';
import { RECIPE_PRESET_IDS, type ReelRecipePresetId } from './src/lib/reelRecipe';
import { verifyAssetRecord } from './server/stockMedia';
import { DISTILLED_PROFILE_DATA } from './src/data/distilledProfiles';
import { formatVerificationLine } from './src/lib/assetVerification';
import {
  buildThumbnailOptionsBlueprint,
  computeHookScore,
  computeRetentionRead,
  truncateHookCaptionOverlay,
} from './src/lib/hookScore';
import {
  DEFAULT_COST_LIMITS,
  checkCostLimits,
  getKeySourceDisplayLabel,
  sumCostBreakdown,
} from './src/lib/costCalculator';
import {
  createDefaultBrandKit,
  parseBatchTopicsInput,
  sanitizeBrandKit,
} from './src/lib/desktopFeatures';
import {
  checkAsciBrandDisclosure,
  evaluateBriefCrossCheck,
  validateMaterialLicence,
} from './src/lib/briefCrossCheck';
import { computeMusicDuckingGain } from './src/lib/mediaSourcing';
import {
  runDeterministicInboxTriage,
  sanitizeUntrustedText,
  sortInboxQueue,
  validateSafeInboxDraft,
} from './src/lib/inboxTriage';
import type {
  AssetProvenance,
  BatchQueueJob,
  CaptionAnimationStyleId,
  CreatorWorkspace,
  GeminiKeySource,
  InboxItem,
  KaraokeCaptionStyleId,
  MistakeRecord,
  PostOutcome,
  PublishingPolicyDecision,
  ReelMusicTrackInfo,
  ReelRun,
  SavedReelReference,
  SceneTransitionType,
  ScheduledPostItem,
  SetupServiceCheck,
  ThumbnailOption,
  ThumbnailOptionKind,
  UploadReelRecord,
} from './src/types/studio';
import {
  buildUploadReelDraft,
  decideUploadReel,
  recomputeUploadReelLint,
  UPLOAD_CHUNK_BYTES,
  formatUploadMb,
  planUploadChunks,
  uploadExtensionFor,
  validateUploadMedia,
  type UploadReelDecision,
} from './src/lib/uploadReel';
import { registerCreatorVisualMaterial } from './src/lib/creatorVisualLane';
import {
  AGENCY_LICENCE_NOTE,
  authorizationSnapshot,
  canBuildFootageDraft,
  checkAuthorization,
  nextImportStatus,
  oauthConfigStatus,
  validateAgencyClientInput,
  validateClipSegment,
  type AgencyDecisionAction,
  type AgencyDecisionActor,
} from './src/lib/agencyClients';
import {
  APPROVAL_CHANGED_ERROR,
  APPROVAL_LEGACY_UNSAFE_ERROR,
  agencyClipApprovalFingerprint,
  agencyClipApprovalSafety,
  agencyClipResetAfterEdit,
  agencyDecisionGate,
  decideReelRunDecision,
  findAgencyClipForUploadReel,
  legacyAgencyClipApprovalFingerprint,
  legacyUploadReelApprovalFingerprint,
  reelContentEditBlock,
  reelRunApprovalContent,
  reelRunApprovalFingerprint,
  reelRunApprovalSafety,
  uploadReelApprovalContent,
  uploadReelApprovalFingerprint,
  uploadReelApprovalSafety,
  verifyReelRunApprovalBinding,
} from './src/lib/approvalIntegrity';
import { approvalLicenceGateForMode, assetRightsGateForMode, PERSONAL_LABEL, type ProofCutMode } from './src/lib/personalMode';
import { agencyClipExportGate } from './src/lib/agencyClients';
import { exportQaGate } from './src/lib/reviewFixRound2';
import type {
  AgencyClientRecord,
  AgencyClipDraftRecord,
  AgencyLibraryItemRecord,
  AgencyPlatform,
} from './src/types/studio';

function parseNullableNumber(val: unknown): number | null {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

async function startServer() {
  initCreatorStorage();
  // Persistent make-reel jobs (Round 2 store, wired Round 3): records
  // survive restart; interrupted jobs report honestly on poll.
  configureMakeReelJobStore({ dir: path.resolve(process.cwd(), 'data', 'jobs') });
  // Bind host resolved once so the API-token gate and listen() agree.
  const bind = resolveBindHost({
    desktopMode: process.env.PROOFCUT_DESKTOP === '1',
    hostEnv: process.env.HOST,
    allowLan: process.env.PROOFCUT_DESKTOP_ALLOW_LAN === '1',
  });
  if (bind.warning) console.warn(`[desktop] ${bind.warning}`);
  const bootTokenVerdict = checkApiToken({
    ...apiTokenEnvInput(process.env, bind.host),
    method: 'GET',
    path: '/api/creators',
  });
  const bootTokenMessage = apiTokenBootMessage(bootTokenVerdict, bind.host);
  if (bootTokenMessage) console.warn(bootTokenMessage);
  
/** Burn captions into the export and refresh the draft check. */
async function finalizeDraftBurn(
  creatorId: string,
  clip: import('./src/types/studio').ReframedClipRecord,
  draft: { scenes: Array<{ startSec: number; endSec: number; onScreenCaption: string }>; checks: Array<{ id: string; status: string; detail: string }> }
): Promise<void> {
  await burnCaptionsIntoClip(creatorId, clip, draft.scenes);
  const check = draft.checks.find((c) => c.id === 'captions_burned');
  if (check) {
    check.status = clip.captionsBurned ? 'pass' : 'warn';
    check.detail = clip.captionBurnNote ?? check.detail;
  }
}

/**
 * Approval hash-binding, edit side: if an approved reel's approvable
 * content changed, approval is withdrawn back to pending — what was
 * approved is no longer what would be posted. Compares before/after
 * content, so legacy approvals without a stored fingerprint are
 * covered too. Returns true when approval was reset.
 */
function resetRunApprovalIfContentChanged(
  ws: CreatorWorkspace,
  run: ReelRun,
  fingerprintBefore: string,
  editLabel: string
): boolean {
  if (run.approvalStatus !== 'approved_ready_to_post') return false;
  if (reelRunApprovalFingerprint(run) === fingerprintBefore) return false;
  run.approvalStatus = 'pending_creator_approval';
  run.approvedAt = undefined;
  run.approvedContentFingerprint = undefined;
  appendAuditEvent(ws, {
    stage: 'Creator Approval Gate',
    action: `Approval withdrawn for "${run.title}" after ${editLabel}`,
    why: 'Content changed after approval, so the approval no longer covers what would be posted. It must be reviewed and approved again.',
    evidence: 'Approval fingerprint mismatch after edit.',
    costUsd: 0,
    costInr: 0,
  });
  return true;
}

/**
 * Batch 27: binding inputs for the creator review gate. The internal
 * approval fingerprint is the AGENCY-clip fingerprint (which itself
 * binds the linked upload-reel fingerprint) — comparing it directly
 * to the upload-reel fingerprint, as before, could never match and
 * closed every review link after internal approval. Legacy internal
 * approvals dual-verify against the legacy agency form, gated by the
 * safety audit so unsafe legacy content cannot silently pass.
 */
function creatorReviewBinding(record: any, linkedReel: any) {
  if (!linkedReel) {
    return { linkedReelFingerprint: null, legacyLinkedReelFingerprint: null, legacyBindingSafe: false };
  }
  const linkedV2 = uploadReelApprovalFingerprint(linkedReel);
  const linkedLegacy = legacyUploadReelApprovalFingerprint(linkedReel);
  return {
    linkedReelFingerprint: agencyClipApprovalFingerprint(record, linkedV2),
    legacyLinkedReelFingerprint: legacyAgencyClipApprovalFingerprint(record, linkedLegacy),
    legacyBindingSafe:
      agencyClipApprovalSafety(record, linkedV2).safe && uploadReelApprovalSafety(linkedReel).safe,
  };
}

/**
 * v3 content edit (timeline / hook / critique fix): snapshot the prior
 * version, apply, re-lint, recompute hook/retention reads, and withdraw
 * approval if the approved content changed. Deterministic, no provider.
 */
function applyDeterministicRunEdit(
  ws: CreatorWorkspace,
  run: ReelRun,
  changeRequest: string,
  affectedPart: 'hook' | 'captions' | 'scenes',
  mutate: () => void
): void {
  const fingerprintBefore = reelRunApprovalFingerprint(run);
  run.versions = [
    ...(run.versions ?? []),
    {
      version: (run.versions?.length ?? 0) + 1,
      savedAt: new Date().toISOString(),
      changeRequest,
      affectedPart,
      title: run.title,
      hook: run.hook,
      caption: run.caption,
      captionOptions: run.captionOptions,
      scenes: run.scenes,
    },
  ];
  mutate();
  // Batch 23A: script audit summary follows the edited script.
  run.scriptAudit = refreshScriptAudit(run);
  run.coherenceLint = relintRun(run, ws.materials);
  run.scenes = run.scenes.map((sc) => ({
    ...sc,
    coherenceLint: run.coherenceLint?.scenes.find((l) => l.sceneNumber === sc.sceneNumber),
  }));
  run.hookScore = computeHookScore({
    hook: run.hook, scenes: run.scenes,
    audioWavBase64: run.audioWavBase64, eyesAndEars: run.eyesAndEars,
  });
  run.retentionRead = computeRetentionRead(run.scenes, run.hookScore);
  run.thumbnailOptions = buildThumbnailOptionsBlueprint({
    hook: run.hook, scenes: run.scenes, eyesAndEars: run.eyesAndEars,
  });
  run.selectedThumbnailId = undefined;
  // A draft blocked only by lint unblocks when the re-run lint passes.
  // Critique/pacing blocks stay: those need a rework/re-review, not an edit.
  // Batch 23A: script gate must pass too — a lint-only unblock would
  // claim pending while canApproveReel still blocks on the script.
  if (
    run.approvalStatus === 'blocked_failed_lint' &&
    run.coherenceLint?.allPassed &&
    (scriptGateForRun(run, 'agency')?.agencyPassed ?? true)
  ) {
    run.approvalStatus = 'pending_creator_approval';
  }
  resetRunApprovalIfContentChanged(ws, run, fingerprintBefore, changeRequest.toLowerCase());
  appendAuditEvent(ws, {
    stage: 'Timeline Editor',
    action: `${changeRequest} on "${run.title}" (v${run.versions.length} saved; prior version kept)`,
    why: 'Creator edited the draft directly. Checks re-ran; approval resets if content changed.',
    evidence: `Lint: ${run.coherenceLint ? (run.coherenceLint.allPassed ? 'all passed' : `${run.coherenceLint.failedRules.length} failure(s)`) : 'not run (no recipe on this draft)'}`,
    costUsd: 0,
    costInr: 0,
  });
}

function loadRunForEdit(req: any, res: any): { ws: CreatorWorkspace; run: ReelRun } | null {
  const ws = loadCreatorWorkspace(req.params.id);
  if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return null; }
  if (ws.systemPaused) { res.status(423).json({ error: 'System is PAUSED. Resume before making edits.' }); return null; }
  const run = ws.reelRuns.find((r) => r.id === req.params.runId);
  if (!run) { res.status(404).json({ error: 'Reel run not found.' }); return null; }
  const block = reelContentEditBlock(run.approvalStatus);
  if (block) { res.status(409).json({ error: block }); return null; }
  return { ws, run };
}

/**
 * Batch 35 seam approval surface helpers. The plan route is a
 * read-only preview (never approved, nothing spliced, nothing
 * saved); approval travels with the render request and is
 * re-validated there by planSeamRenderApply (approved + exact
 * fingerprint, dry verification) inside serverRender. Unapproved
 * or stale (scenes changed since approval) = no instructions,
 * advisory disclosure stands.
 */
function seamScenesForRun(run: ReelRun) {
  return (run.scenes ?? []).map((sc) => ({
    durationSec: sc.durationSec,
    visualSourceType: sc.visualSourceType,
    soundCue: sc.soundCue,
    voiceoverLine: sc.voiceoverLine,
  }));
}

function parseSeamCoverAssetIds(raw: unknown): Record<number, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<number, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>).slice(0, 64)) {
    const seamIndex = Number(key);
    if (!Number.isInteger(seamIndex) || seamIndex < 1 || seamIndex > 512) continue;
    // Batch 82: cover ids are screened slugs at the caller too —
    // a guarantee/phone/oversize id never reaches the planner.
    if (!isValidSeamCoverAssetId(value)) continue;
    out[seamIndex] = value;
  }
  return Object.keys(out).length ? out : undefined;
}

function parseSeamApplyBody(raw: unknown): {
  approved?: boolean;
  expectedFingerprint?: string;
  coverAssetIds?: Record<number, string>;
} | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const body = raw as Record<string, unknown>;
  return {
    // Only a literal true approves; anything else is unapproved and
    // the renderer splices nothing.
    approved: body.approved === true,
    expectedFingerprint:
      typeof body.expectedFingerprint === 'string' ? body.expectedFingerprint.slice(0, 128) : undefined,
    coverAssetIds: parseSeamCoverAssetIds(body.coverAssetIds),
  };
}

/**
 * Format-seam render request (15 Dec 2026). Only a literal true
 * approves applying the format; selection/plan/approval gates
 * re-run inside serverRender before encoding. Bounded shapes
 * only — screened plan text is withheld there, never echoed.
 */
function parseFormatSeamBody(raw: unknown): {
  approved?: boolean;
  niche?: string;
  goal?: string;
  userOverrideFormat?: string;
  formatPlan?: Record<string, unknown>;
  assetIds?: string[];
  assetDeclarations?: Array<{ id: string; buyerOwned: boolean; licence?: string }>;
  placement?: { mode: 'opening' | 'scene' | 'range' | 'full_reel'; sceneIndex?: number;
    startSceneIndex?: number; endSceneIndex?: number };
} | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const body = raw as Record<string, unknown>;
  const plan = body.formatPlan && typeof body.formatPlan === 'object'
    && !Array.isArray(body.formatPlan)
    ? Object.fromEntries(
        Object.entries(body.formatPlan as Record<string, unknown>).slice(0, 40))
    : undefined;
  return {
    approved: body.approved === true,
    niche: typeof body.niche === 'string' ? body.niche.slice(0, 200) : undefined,
    goal: typeof body.goal === 'string' ? body.goal.slice(0, 400) : undefined,
    userOverrideFormat: typeof body.userOverrideFormat === 'string'
      ? body.userOverrideFormat.slice(0, 64) : undefined,
    formatPlan: plan,
    assetIds: Array.isArray(body.assetIds)
      ? body.assetIds.filter((v): v is string =>
          typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(v)).slice(0, 8)
      : undefined,
    // Per-asset picker declarations: bounded shape only; order,
    // buyer-owned and licence screening re-checked in splice gate.
    assetDeclarations: Array.isArray(body.assetDeclarations)
      ? body.assetDeclarations.slice(0, 8).map((d) => {
          const r = d && typeof d === 'object' && !Array.isArray(d)
            ? d as Record<string, unknown> : {};
          return {
            id: typeof r.id === 'string' ? r.id.slice(0, 128) : '',
            buyerOwned: r.buyerOwned === true,
            licence: typeof r.licence === 'string'
              ? r.licence.slice(0, 300) : undefined,
          };
        })
      : undefined,
    // Placement: bounded shape only; mode/index validity and the
    // window fit are re-checked in the splice gate (never clamped).
    placement: (() => {
      const pl = body.placement;
      if (!pl || typeof pl !== 'object' || Array.isArray(pl)) return undefined;
      const r = pl as Record<string, unknown>;
      const idx = (v: unknown) =>
        typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 200
          ? v : undefined;
      return {
        mode: (typeof r.mode === 'string' ? r.mode.slice(0, 32) : '') as 'opening',
        sceneIndex: idx(r.sceneIndex),
        startSceneIndex: idx(r.startSceneIndex),
        endSceneIndex: idx(r.endSceneIndex),
      };
    })(),
  };
}

/** Raw streamed uploads: file bytes go straight to disk (no base64 JSON
 * inflation), capped at 3 GB, chunked. Draft endpoints then
 * reference the staged upload by id. Legacy base64 still accepted. */
interface ResolvedMediaUpload {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'video' | 'image';
  sourcePath?: string;
  base64Data?: string;
  /** Batch 29: content-sniff disclosure (signature vs claimed type). */
  sniffDisclosure?: string;
  /** Batch 29: persisted upload digest record, when one exists. */
  digestRecord?: UploadDigestRecord;
  /** Batch 31: ffprobe gate recomputed from the probe sidecar. */
  probeGate?: ProbeGate;
}

/** Read a staged file's head bytes for content sniffing. */
function readHeadBytes(filePath: string): Uint8Array {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(SNIFF_HEAD_BYTES);
    const read = fs.readSync(fd, buf, 0, SNIFF_HEAD_BYTES, 0);
    return new Uint8Array(buf.subarray(0, read));
  } finally {
    fs.closeSync(fd);
  }
}
/**
 * Batch 39 defence in depth: owner sniff gate + strict batch38
 * guard re-check of the same head bytes/mode (unlisted BMFF brand,
 * ambiguous EBML, corrupt mode). The strict probe filename keeps
 * only the extension — filename shape is already intake-gated
 * (batch 28) and legit Indic filenames may carry ZWJ, which the
 * guard's invisible set would otherwise block.
 */
function sniffGateWithStrictGuard(input: {
  filename: string;
  headBytes?: Uint8Array | null;
  mode: 'personal' | 'agency';
}) {
  const sniff = sniffGateForUpload(input);
  const ext = input.filename.includes('.')
    ? input.filename.slice(input.filename.lastIndexOf('.')).toLowerCase()
    : '';
  const strict = strictSniffGate({
    filename: `upload${/^[.][a-z0-9]{1,10}$/.test(ext) ? ext : '.mp4'}`,
    headBytes: input.headBytes ?? null,
    mode: input.mode,
  });
  if (strict.verdict === 'block' && sniff.allowed) {
    return { ...sniff, allowed: false, blocks: [...sniff.blocks, ...strict.reasons] };
  }
  return sniff;
}
/**
 * Batch41 defence in depth: a digestVerified claim must also pass
 * the strict batch40 guard (non-empty chunk array = capped total,
 * size/chunk consistency, client-supplied whole-file digest). The
 * owner recomputation already enforces this; if the strict guard
 * disagrees, the claim is downgraded and disclosure recomputed —
 * partial/unmeasured records pass through untouched.
 */
function digestRecordWithStrictGuard(record: UploadDigestRecord): UploadDigestRecord {
  if (!record.digestVerified) return record;
  const strict = strictUploadDigestRecord(record, Date.now());
  if (strict.verdict !== 'block') return record;
  const downgraded = { ...record, digestVerified: false };
  return { ...downgraded, disclosure: digestDisclosure(downgraded) };
}
function stagedVideosDir(creatorId: string): string {
  const dir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'videos');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function resolveMediaUpload(
  creatorId: string,
  body: Record<string, unknown> | undefined,
  fallbackName: string,
  fallbackMime: string,
  // Batch 29: sniff unknown-signature handling is mode-aware;
  // callers that cannot state a mode get agency (fail-closed).
  mode: 'personal' | 'agency' = 'agency'
): ResolvedMediaUpload | { error: string; status: number } {
  const filename = String(body?.filename ?? fallbackName).trim() || fallbackName;
  const mimeType = String(body?.mimeType ?? fallbackMime).trim() || fallbackMime;
  const uploadId = String(body?.uploadId ?? '').trim();
  if (uploadId) {
    if (!/^staged-[a-z0-9-]+$/.test(uploadId)) return { error: 'That upload reference is not valid. Upload the file again.', status: 400 };
    const dir = stagedVideosDir(creatorId);
    const found = fs.readdirSync(dir).find((f) => f.startsWith(`${uploadId}-src`));
    if (!found) return { error: 'The uploaded file expired or was already used. Upload it again.', status: 400 };
    const sourcePath = path.resolve(dir, found);
    const sizeBytes = fs.statSync(sourcePath).size;
    const validation = validateUploadMedia({ filename, mimeType, sizeBytes });
    // Batch 28: strict intake audit server-side (ext+MIME agree, no
    // double/dangerous extensions) before any generation/quota.
    const intake = intakeGateForUpload({ filename, mimeType, sizeBytes });
    if (!validation.ok || !validation.kind || !intake.allowed) {
      fs.rmSync(sourcePath, { force: true });
      return { error: [...validation.errors, ...intake.blocks].join(' '), status: 400 };
    }
    // Batch 29: content sniff — extension/MIME agreement is not
    // content proof. A recognised signature that disagrees with the
    // claimed type blocks in every mode; an unknown signature is
    // unmeasured (agency blocks, personal warns disclosed).
    const sniff = sniffGateWithStrictGuard({ filename, headBytes: readHeadBytes(sourcePath), mode });
    if (!sniff.allowed) {
      fs.rmSync(sourcePath, { force: true });
      return { error: sniff.blocks.join(' '), status: 400 };
    }
    // Batch 29: persisted digest sidecar from upload completion,
    // sanitised on load (old uploads have none = unmeasured).
    let digestRecord: UploadDigestRecord | undefined;
    try {
      const sanitized = sanitizeUploadDigestRecord(
        JSON.parse(fs.readFileSync(path.join(dir, `${uploadId}.digests.json`), 'utf8')),
      );
      digestRecord = sanitized ? digestRecordWithStrictGuard(sanitized) : undefined;
    } catch { /* no sidecar — digests unmeasured, disclosed below */ }
    // Batch 31: ffprobe gate recomputed from the persisted probe
    // sidecar (written at upload completion / raw intake after sniff
    // + digest). Blocked or agency-unmeasured refuses resolve with
    // 409 before any generation/quota; personal-unmeasured warns
    // disclosed. Old uploads without a sidecar read unmeasured —
    // never backfilled, never a silent pass.
    const probeGate = recomputeProbeGate(readProbeSidecar(dir, uploadId), {
      declaredKind: validation.kind,
      mode,
      sizeBytes,
      wholeFileSha256: digestRecord?.assembledWholeFileSha256 ?? null,
    });
    if (!probeGate.allowed) {
      return { error: probeGate.blocks.join(' '), status: 409 };
    }
    return {
      filename, mimeType, sizeBytes, kind: validation.kind, sourcePath,
      sniffDisclosure: [sniff.disclosure, digestRecord?.disclosure
        ?? 'Upload digests unmeasured: no persisted digest record for this upload — not digest-verified.',
        probeGate.disclosure, ...probeGate.warnings]
        .filter(Boolean).join(' '),
      digestRecord,
      probeGate,
    };
  }
  const base64Data = String(body?.base64Data ?? '');
  if (!base64Data) return { error: '', status: 400 };
  const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const sizeBytes = Math.floor((cleanB64.length * 3) / 4);
  const validation = validateUploadMedia({ filename, mimeType, sizeBytes });
  const intake = intakeGateForUpload({ filename, mimeType, sizeBytes });
  if (!validation.ok || !validation.kind || !intake.allowed) {
    return { error: [...validation.errors, ...intake.blocks].join(' '), status: 400 };
  }
  // Batch 29: sniff the decoded head of legacy base64 uploads too.
  const headBytes = new Uint8Array(
    Buffer.from(cleanB64.slice(0, Math.ceil(SNIFF_HEAD_BYTES / 3) * 4), 'base64'),
  );
  const sniff = sniffGateWithStrictGuard({ filename, headBytes, mode });
  if (!sniff.allowed) {
    return { error: sniff.blocks.join(' '), status: 400 };
  }
  // Batch 31: legacy base64 has no staged file to ffprobe and no
  // probe sidecar — unmeasured by construction. Agency blocks (use
  // the staged/chunked upload, which probes at completion); personal
  // warns disclosed. Never quoted as probe-verified.
  const probeGate = recomputeProbeGate(null, { declaredKind: validation.kind, mode, sizeBytes });
  if (!probeGate.allowed) {
    return { error: probeGate.blocks.join(' '), status: 409 };
  }
  return {
    filename, mimeType, sizeBytes, kind: validation.kind, base64Data,
    sniffDisclosure: [sniff.disclosure, probeGate.disclosure, ...probeGate.warnings]
      .filter(Boolean).join(' '),
    probeGate,
  };
}
async function reframeResolvedUpload(
  creatorId: string,
  up: ResolvedMediaUpload,
  params: {
    subjectXNorm: number; subjectYNorm: number;
    focalMode?: 'auto' | 'manual'; animateStill?: boolean;
    trimStartSec?: number; trimEndSec?: number; stillDurationSec?: number;
  }
) {
  const base = { creatorId, filename: up.filename, mimeType: up.mimeType, ...params };
  return up.sourcePath
    ? reframeUploadedMediaFileTo916({ ...base, sourcePath: up.sourcePath })
    : reframeUploadedMediaTo916({ ...base, base64Data: up.base64Data ?? '' });
}

const app = express();
  // P0: body mode is a request, never authority (see resolveServerMode).
  const serverMode = (req: any, workspaceId: string): ProofCutMode => {
    // Trust-proxy hardening: loopback means the SOCKET peer is
    // loopback AND no forwarding headers claim a proxied origin.
    // req.ip is never trusted here (Express trust-proxy settings or
    // a local reverse proxy must not mint owner context).
    const peer = String(req.socket?.remoteAddress || '');
    const forwarded = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.headers['forwarded'];
    const isLoopback = !forwarded && /^(127\.|::1$|::ffff:127\.)/.test(peer);
    const desktopTok = process.env.PROOFCUT_DESKTOP_TOKEN ?? '';
    const apiTok = process.env.PROOFCUT_API_TOKEN ?? '';
    const presentedDesktop = String(req.headers['x-proofcut-desktop-token'] ?? '');
    const cookie = String(req.headers.cookie ?? '');
    const cookieDesktop = cookie.split(';').map((c: string) => c.trim()).find((c: string) => c.startsWith('proofcut_desktop_token='))?.slice('proofcut_desktop_token='.length) ?? '';
    const presentedApi = String(req.headers['x-proofcut-api-token'] ?? String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''));
    // Batch 53: strict batch52 guard as second belt — any block
    // (mutated caps, accessor/corrupt context) reads agency.
    const modeCtx = {
      requestedMode: req.body?.mode, workspaceId,
      ownerWorkspaceId: process.env.PROOFCUT_OWNER_WORKSPACE_ID,
      isLoopback,
      desktopAuthenticated: constantTimeTokenEqual(presentedDesktop, desktopTok) || constantTimeTokenEqual(cookieDesktop, desktopTok),
      apiAuthenticated: constantTimeTokenEqual(presentedApi, apiTok),
    };
    const strictMode = strictResolveServerMode({ ctx: modeCtx });
    return strictMode.verdict === 'block' || !strictMode.value
      ? 'agency'
      : strictMode.value.resolution.mode;
  };

  const rateLimiter = new RateLimiter();

  // Claude Fix 1C: one delivery-gate path for /audio, /media, /videos.
  // Unreadable/missing workspace fails closed (503 WORKSPACE_UNREADABLE);
  // every blocked response carries Cache-Control: no-store so a 409
  // can never be cached and replayed after approval state changes.
  const passDeliveryGate = (res: any, creatorId: string, filename: string, filePath: string): boolean => {
    let gateWs: any = null;
    try { gateWs = loadCreatorWorkspace(creatorId); } catch { gateWs = null; }
    const gateManifest = gateWs ? findExportManifest(gateWs, filename) : null;
    const gate = deliveryGate(gateWs, filename, new Date(),
      gateManifest ? { fileSha256: createHash('sha256').update(fs.readFileSync(filePath)).digest('hex') } : {});
    res.setHeader('Cache-Control', gate.cacheControl);
    if (!gate.ok) {
      res.status(gate.status ?? 409).json({ error: gate.error, code: gate.code });
      return false;
    }
    // Batch38 defence in depth: strict batch37 guards re-check the
    // canonical filename (NFC, trailing dots folded — the variants
    // the source gate deliberately normalizes) and the resolved
    // on-disk entry (symlink/escape) before anything is served.
    const canonical = filename.normalize('NFC').replace(/[. ]+$/, '');
    const strictGate = strictDeliveryGate(gateWs, canonical);
    const strictFile = strictResolveDeliveryFile(path.dirname(filePath), path.basename(filePath));
    if (strictGate.verdict === 'block' || strictFile.verdict === 'block') {
      res.setHeader('Cache-Control', 'no-store');
      res.status(409).json({
        error: (strictGate.verdict === 'block' ? strictGate.reasons[0] : strictFile.reasons[0]) ?? 'Delivery guard blocked.',
        code: 'DELIVERY_GUARD_BLOCKED',
      });
      return false;
    }
    return true;
  };
  app.disable('x-powered-by');
  const bootAt = Date.now();
  app.use((req, res, next) => {
    const started = process.hrtime.bigint();
    res.setHeader('X-Request-Id', sanitizeRequestId(req.headers['x-request-id']));
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      if (!res.headersSent) res.setHeader('Server-Timing', `app;dur=${ms.toFixed(1)}`);
    });
    next();
  });
  app.use((req, res, next) => {
    // ── W4: security headers + desktop token (delimited) ──
    for (const [name, value] of Object.entries(
      securityHeaders(process.env.NODE_ENV === 'production'),
    )) {
      res.setHeader(name, value);
    }
    // CSRF guard: cross-site mutations to this local API are blocked
    // (server/apiGuard.ts, via the batch36 strict guard as defence in
    // depth — batch 37 owner fix normalizes encoded/case/trailing-
    // slash paths and untrimmed methods in the owner itself). Not a
    // substitute for auth on a public host. The normalized path and
    // method feed every guard below so an encoded /%61pi path cannot
    // bypass the token/identity/rate layers either.
    const rawForwardedHost = req.headers['x-forwarded-host'];
    const forwardedHost = Array.isArray(rawForwardedHost)
      ? rawForwardedHost[0]
      : rawForwardedHost;
    const verdict = strictCheckApiRequest({
      method: req.method,
      path: req.path,
      origin: req.headers.origin,
      host: req.headers.host,
      forwardedHost,
      allowedOrigin: process.env.APP_URL ?? null,
      secFetchSite: req.headers['sec-fetch-site'],
    });
    if (verdict.verdict === 'block' || !verdict.value) {
      res.status(403).json({ error: verdict.reasons[0] ?? 'Cross-site request blocked.', code: 'CROSS_SITE_BLOCKED' });
      return;
    }
    const guardPath = verdict.value.normalizedPath;
    const guardMethod = req.method.trim().toUpperCase();
    // Desktop mode: mutating /api needs the per-launch token the
    // Electron main process set as an HttpOnly cookie (or header).
    const tokenVerdict = checkDesktopApiToken({
      desktopMode: process.env.PROOFCUT_DESKTOP === '1',
      expectedToken: process.env.PROOFCUT_DESKTOP_TOKEN ?? '',
      method: guardMethod,
      path: guardPath,
      cookieHeader: req.headers.cookie,
      headerToken: req.headers['x-proofcut-desktop-token'] as string | undefined,
    });
    if (!tokenVerdict.allowed) {
      res.status(403).json({ error: tokenVerdict.reason, code: 'DESKTOP_TOKEN_REQUIRED' });
      return;
    }
    // Non-loopback API token (PROOFCUT_API_TOKEN); desktop token flow
    // above is unaffected. Token value is never logged or returned.
    const apiTokenVerdict = checkApiToken({
      ...apiTokenEnvInput(process.env, bind.host),
      method: guardMethod,
      path: guardPath,
      authorization: req.headers.authorization,
      headerToken: req.headers['x-proofcut-api-token'] as string | undefined,
    });
    if (!apiTokenVerdict.allowed) {
      res.status(apiTokenVerdict.status).json({ error: apiTokenVerdict.reason, code: apiTokenVerdict.code });
      return;
    }
    // Batch 39 defence in depth: strict batch38 guard re-checks the
    // raw request path (bare /api, encoded/case/double-slash forms)
    // against the same token config before identity/rate layers.
    const strictApiVerdict = strictCheckApiToken({
      ...apiTokenEnvInput(process.env, bind.host),
      method: req.method,
      path: req.path,
      authorization: req.headers.authorization,
      headerToken: req.headers['x-proofcut-api-token'] as string | undefined,
    });
    if (strictApiVerdict.verdict === 'block') {
      res.status(403).json({
        error: strictApiVerdict.reasons[0] ?? 'API token guard blocked.',
        code: 'API_TOKEN_GUARD_BLOCKED',
      });
      return;
    }
    // PR59 workspace identity/membership: when per-user tokens are
    // configured, workspace routes require a member identity.
    {
      const cfg = parseIdentityConfig(process.env);
      if (identityConfigured(cfg)) {
        // Batch38: authorizeIdentity normalizes the raw path itself
        // (decode/dot-segments/case), so encoded creator paths can
        // no longer bypass membership; the workspace id comes from
        // that same normalization, and the strict batch37 guards
        // re-check config + authorization as defence in depth.
        const segs = (normalizeIdentityPath(req.path) ?? '').split('/').filter(Boolean);
        const isCreators = segs[0]?.toLowerCase() === 'api' && segs[1]?.toLowerCase() === 'creators';
        const workspaceId = isCreators && segs[2] ? segs[2] : null;
        const presented = String(req.headers['x-proofcut-user-token'] ?? String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')) || undefined;
        const verdict = authorizeIdentity({ cfg, presentedToken: presented, method: guardMethod, path: req.path, workspaceId });
        if (!verdict.allowed) { res.status(verdict.status).json({ error: verdict.reason, code: verdict.code }); return; }
        const strictCfg = strictParseIdentityConfig(process.env);
        const strictVerdict = strictAuthorizeIdentity({ cfg, presentedToken: presented, method: guardMethod, path: req.path, workspaceId });
        if ((isCreators && strictCfg.verdict === 'block') || strictVerdict.verdict === 'block') {
          res.status(403).json({
            error: (strictVerdict.verdict === 'block' ? strictVerdict.reasons[0] : strictCfg.reasons[0]) ?? 'Identity guard blocked.',
            code: 'IDENTITY_GUARD_BLOCKED',
          });
          return;
        }
        (req as any).identity = { userId: verdict.userId, role: verdict.role };
      }
    }
    // Rate-limit expensive/abusable endpoints per client (strict
    // guard over the owner limiter; trailing-slash/encoded paths are
    // rated the same as the canonical route — batch 37).
    const rateVerdict = strictRateCheck(
      rateLimiter, guardMethod, guardPath,
      req.ip || req.socket.remoteAddress || 'unknown', Date.now(),
    );
    const limited =
      rateVerdict.verdict === 'block'
        ? { bucket: 'corrupt-request', retryAfterSec: 60 }
        : rateVerdict.value?.limited
          ? { bucket: rateVerdict.value.bucket ?? 'rate-limited', retryAfterSec: rateVerdict.value.retryAfterSec ?? 60 }
          : null;
    if (limited) {
      res.setHeader('Retry-After', String(limited.retryAfterSec));
      res.status(429).json({
        error: `Too many requests — wait ${limited.retryAfterSec}s and try again.`,
        code: 'RATE_LIMITED',
        retryAfterSec: limited.retryAfterSec,
      });
      return;
    }
    next();
  });
  // Preview-proxy fallback (9 Dec 2026): if the AI Studio preview proxy
  // blocks the make-reel POST as application/json, the client retries
  // once as text/plain (CORS simple request, JSON body). Parse that
  // shape ONLY on the make-reel route; the Origin/Sec-Fetch CSRF guard
  // above still applies, so cross-site simple requests stay blocked.
  app.use(
    '/api/creators/:id/studio/make-reel',
    express.json({ limit: '1mb', type: 'text/plain' })
  );
  app.use(express.json({ limit: '16mb' }));
  // Malformed JSON -> plain JSON 400 (not Express HTML). Body-parser
  // errors only; anything else continues to the routes' own handling.
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    const bodyError = jsonBodyError(err);
    if (!bodyError) { next(err); return; }
    res.status(bodyError.status).json({ error: bodyError.error, code: bodyError.code });
  });

  // Batch 8 guided recording: take upload + status (server/guidedTake.ts).
  registerGuidedTakeRoutes(app);

  // ── W4: desktop identity handshake (delimited) ──
  // Proves to Electron main that this process holds the per-launch
  // token, without revealing it. Desktop mode only.
  app.get('/api/desktop/handshake', (req, res) => {
    const token = process.env.PROOFCUT_DESKTOP_TOKEN ?? '';
    const nonce = typeof req.query.nonce === 'string' ? req.query.nonce : '';
    if (process.env.PROOFCUT_DESKTOP !== '1' || !token || !/^[a-f0-9]{16,64}$/.test(nonce)) {
      res.status(404).json({ error: 'Not available.' });
      return;
    }
    res.json({ proof: desktopHandshakeResponse(token, nonce) });
  });

  app.get('/api/health/live', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'live', service: 'proofcut', checkedAt: new Date().toISOString() });
  });
  app.get('/api/health/ready', (_req, res) => {
    const healthInput = {
      version: process.env.npm_package_version || '0.1.0',
      uptimeSec: (Date.now() - bootAt) / 1000,
      profileCount: DISTILLED_PROFILE_DATA.length,
      knowledgeCount: KNOWLEDGE_BOOK_ENTRIES.length,
      providerConfigured: getKeySourceStatus().platform.configured,
      storageReady: true,
    };
    // Strict guard first; the owner payload sanitises/degrades on
    // corrupt input instead of throwing or emitting Infinity (b37).
    const payload = strictHealthPayload(healthInput).value ?? healthPayload(healthInput);
    res.setHeader('Cache-Control', 'no-store');
    res.status(payload.status === 'ready' ? 200 : 503).json({
      ...payload,
      knowledgeConfidenceExample: knowledgeConfidence({ sampleSize: 3, sourceCount: 1 }),
      readiness: readinessScorecard([
        { id: 'storage', label: 'Workspace storage', ready: true, detail: 'Initialized at boot' },
        { id: 'provider', label: 'Provider configured', ready: payload.checks.provider === 'configured', detail: 'Configuration only, not live proof' },
        { id: 'live-e2e', label: 'Live generation proof', ready: false, detail: 'Owner run required', ownerOnly: true },
        { id: 'licence', label: 'Licence decided', ready: false, detail: 'Owner decision required', ownerOnly: true },
      ]),
      generationPreflightExample: generationPreflight({ hook: 'Save money every month', scenes: [{ durationSec: 3, caption: 'Start small', voiceover: 'Start with a small automatic transfer' }] }),
    });
  });

  // ── Setup & Real Connection Testing Routes (Section 2 & 27) ────────────────
  app.get('/api/setup/status', (_req, res) => {
    const checkedAt = new Date().toISOString();
    const keySources = getKeySourceStatus();
    const geminiKeyPresent = keySources.platform.configured;
    const checks: SetupServiceCheck[] = [
      {
        id: 'gemini-api',
        name: 'Gemini API (Council, Script, Critique, TTS)',
        category: 'model',
        status: geminiKeyPresent ? 'Waiting' : 'Not connected yet',
        checkedAt,
        detail: geminiKeyPresent
          ? `Platform GEMINI_API_KEY detected (${keySources.platform.masked}). Click "Test Selected Key Connection" to verify real response & latency.`
          : 'GEMINI_API_KEY is missing from server environment.',
        missingRequirement: geminiKeyPresent ? undefined : 'Configure GEMINI_API_KEY in server secrets.',
      },
      {
        id: 'gemini-grounding',
        name: 'Gemini Google Search Grounding (US Trend Radar)',
        category: 'model',
        status: geminiKeyPresent ? 'Waiting' : 'Not connected yet',
        checkedAt,
        detail: geminiKeyPresent
          ? (strictDescribeGroundingProbe(groundingState.getProbe('platform'), Date.now()).value?.detail
            ?? describeGroundingProbe(groundingState.getProbe('platform')).detail)
          : 'Requires GEMINI_API_KEY.',
      },
      ...getStaticIntegrationChecks(),
      ...getLocalEnvironmentChecks(),
    ];
    res.json({ checkedAt, keySources, checks });
  });

  app.post('/api/setup/test', async (req, res) => {
    const checkedAt = new Date().toISOString();
    const requestedKeySource: GeminiKeySource =
      req.body?.keySource === 'user_env' ? 'user_env' : 'platform';
    const keySources = getKeySourceStatus();
    const gemini = await probeGeminiConnection(requestedKeySource);

    const checks: SetupServiceCheck[] = [
      {
        id: 'gemini-api',
        name: `Gemini API Primary (gemini-4-hydrogen) · ${gemini.keySourceLabel}`,
        category: 'model',
        status: !gemini.keyConfigured ? 'Not connected yet' : gemini.textOk ? 'Working' : 'Failed',
        checkedAt,
        detail: gemini.textDetail,
        missingRequirement: gemini.textOk
          ? undefined
          : gemini.keyConfigured
          ? 'Primary gemini-4-hydrogen unavailable or quota exhausted; see fallback row below.'
          : 'Set USER_GEMINI_API_KEY in local .env / Secrets or switch to Platform Gemini Key.',
      },
      {
        id: 'gemini-api-fallback',
        name: `Gemini API Quota Fallback (gemini-3.1-flash-lite) · ${gemini.keySourceLabel}`,
        category: 'model',
        status: !gemini.keyConfigured ? 'Not connected yet' : gemini.fallbackTextOk ? 'Working' : 'Failed',
        checkedAt,
        detail: gemini.fallbackTextDetail,
        missingRequirement: gemini.fallbackTextOk
          ? undefined
          : 'Both primary and fallback text models are currently unavailable on this key.',
      },
      {
        id: 'gemini-tts',
        name: `Gemini Text-to-Speech (gemini-3.8-flash-lite-tts) · ${gemini.keySourceLabel}`,
        category: 'model',
        status: !gemini.keyConfigured ? 'Not connected yet' : gemini.ttsOk ? 'Working' : 'Failed',
        checkedAt,
        detail: gemini.ttsDetail,
        missingRequirement: gemini.ttsOk ? undefined : 'Check selected Gemini key / TTS quota (reels fall back to sound-off text if unavailable).',
      },
      {
        id: 'gemini-grounding',
        name: `Gemini Google Search Grounding (US Trend Radar) · ${gemini.keySourceLabel}`,
        category: 'model',
        status: !gemini.keyConfigured ? 'Not connected yet' : gemini.groundingOk ? 'Working' : 'Failed',
        checkedAt,
        detail: gemini.groundingDetail,
        missingRequirement: gemini.groundingOk
          ? undefined
          : 'None required: reels still run without Search Grounding, and unverified claims are labelled.',
      },
      ...getStaticIntegrationChecks(),
      ...getLocalEnvironmentChecks(),
    ];

    // Sync live probe cache for Gemini TTS so Provider Settings reflects live test results
    setCachedProviderProbe({
      id: 'gemini-tts',
      name: 'Gemini TTS Voiceover (gemini-3.8-flash-lite-tts)',
      category: 'voice',
      status: !gemini.keyConfigured ? 'Not connected yet' : gemini.ttsOk ? 'Working' : 'Failed',
      envVar: requestedKeySource === 'user_env' ? 'USER_GEMINI_API_KEY' : 'GEMINI_API_KEY',
      configured: gemini.keyConfigured,
      maskedKey:
        requestedKeySource === 'user_env' ? keySources.user_env.masked : keySources.platform.masked,
      commercialNote:
        'Prebuilt synthetic voices only (Charon, Kore, Puck, Fenrir, Aoede, Zephyr). Never clones real people. Loudness normalized to ~-16 LUFS / 0 clipped.',
      detail: gemini.ttsDetail,
      httpStatus: gemini.ttsStatusCode,
      checkedAt,
    });

    res.json({
      checkedAt,
      testedKeySource: requestedKeySource,
      testedKeyLabel: gemini.keySourceLabel,
      keySources,
      checks,
      providers: getAllProvidersStatus(requestedKeySource),
    });
  });

  // ── Live Engine & Script Sources Registry ──────────────────────────────────
  app.get('/api/engines', (req, res) => {
    try {
      const forceRefresh = req.query.refresh === 'true';
      const snapshot = getLiveEngineRegistry(forceRefresh);
      res.json(snapshot);
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to inspect engine registry.');
    }
  });

  app.post('/api/creators/:id/script-sources/pull', (req, res) => {
    const source = typeof req.body?.source === 'string' ? req.body.source : '';
    const refId = typeof req.body?.resourceId === 'string' ? req.body.resourceId.trim() : '';

    if (source === 'descript') {
      const token = process.env.DESCRIPT_API_TOKEN?.trim() || process.env.DESCRIPT_OAUTH_TOKEN?.trim();
      if (!token) {
        res.status(401).json({
          connected: false,
          status: 'Not connected — sign in / add API key',
          fallback: "ProofCut's built-in script step + FFmpeg 4.4.2",
          error:
            "Not connected — sign in / add API key. No live call made to Descript; use ProofCut's built-in script step or import a .fountain/.fdx file.",
        });
        return;
      }
      res.json({ connected: true, source: 'descript', resourceId: refId });
      return;
    }

    if (source === 'google_docs') {
      const token = process.env.GOOGLE_DOCS_ACCESS_TOKEN?.trim();
      if (!token) {
        res.status(401).json({
          connected: false,
          status: 'Not connected — sign in with Google',
          fallback: "ProofCut's built-in script step",
          error:
            "Not connected — sign in with Google (documents.readonly scope needed for GET https://docs.googleapis.com/v1/documents/{documentId}). No live call made; paste or import your script in ProofCut's built-in script step.",
        });
        return;
      }
      res.json({ connected: true, source: 'google_docs', resourceId: refId });
      return;
    }

    if (source === 'notion') {
      const token = process.env.NOTION_API_KEY?.trim() || process.env.NOTION_TOKEN?.trim();
      if (!token) {
        res.status(401).json({
          connected: false,
          status: 'Not connected — add Notion integration',
          fallback: "ProofCut's built-in script step",
          error:
            "Not connected — add Notion integration (Authorization: Bearer + Notion-Version required for /v1/blocks/{block_id}/children). No live call made; use ProofCut's built-in script step.",
        });
        return;
      }
      res.json({ connected: true, source: 'notion', resourceId: refId });
      return;
    }

    res.status(400).json({ error: 'Unsupported live script source requested.' });
  });

  // ── Provider Settings, Live Probes & TTS Play Test ────
  app.get('/api/providers/status', (req, res) => {
    const keySource: GeminiKeySource = req.query.keySource === 'user_env' ? 'user_env' : 'platform';
    res.json({
      checkedAt: new Date().toISOString(),
      providers: getAllProvidersStatus(keySource),
      // Plain-language seat health + measured reliability (ideas #4/#21).
      providerHealth: providerHealth.plainSummary(),
    });
  });

  // Compact video-sourcing status (YouTube rung + Instagram pasted URL).
  // Plain language: what is on, what is off, and why. No hub, no ledger.
  app.get('/api/video-sourcing/status', async (req, res) => {
    try {
      res.json({ checkedAt: new Date().toISOString(), ...(await videoSourcingStatus()) });
    } catch (err) {
      sendPlainError(res, 500, err, 'Video sourcing status failed');
    }
  });

  // Instagram pasted-URL pull: paste a reel link, get a scene clip asset
  // (licence unknown, human approval is the control). No search API exists.
  app.post('/api/creators/:id/video-sourcing/instagram', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const url = String(req.body?.url ?? '').trim();
      const trimToSec =
        typeof req.body?.trimToSec === 'number' && req.body.trimToSec > 0
          ? req.body.trimToSec
          : undefined;
      const { asset, note } = await downloadInstagramReelClip({
        workspace: ws,
        url,
        trimToSec,
      });
      saveCreatorWorkspace(ws);
      res.json({ asset, note });
    } catch (err) {
      sendPlainError(res, 400, err, 'Instagram clip pull failed');
    }
  });

  app.post('/api/providers/:providerId/test', async (req, res) => {
    try {
      const keySource: GeminiKeySource = req.body?.keySource === 'user_env' ? 'user_env' : 'platform';
      const provider = await probeSingleProvider(req.params.providerId, keySource);
      res.json({
        provider,
        providers: getAllProvidersStatus(keySource),
      });
    } catch (err) {
      sendPlainError(res, 400, err, 'Provider probe failed');
    }
  });

  app.post('/api/setup/tts-preview', async (req, res) => {
    try {
      const keySource: GeminiKeySource = req.body?.keySource === 'user_env' ? 'user_env' : 'platform';
      const voiceName = typeof req.body?.voiceName === 'string' ? req.body.voiceName : 'Charon';
      const sampleText = typeof req.body?.sampleText === 'string' ? req.body.sampleText : undefined;
      const preview = await generateTtsPreview({ keySource, voiceName, sampleText });
      const keySources = getKeySourceStatus();
      setCachedProviderProbe({
        id: 'gemini-tts',
        name: 'Gemini TTS Voiceover (gemini-3.8-flash-lite-tts)',
        category: 'voice',
        status: 'Working',
        envVar: keySource === 'user_env' ? 'USER_GEMINI_API_KEY' : 'GEMINI_API_KEY',
        configured: true,
        maskedKey: keySource === 'user_env' ? keySources.user_env.masked : keySources.platform.masked,
        commercialNote:
          'Prebuilt synthetic voices only (Charon, Kore, Puck, Fenrir, Aoede, Zephyr). Never clones real people. Loudness normalized to ~-16 LUFS / 0 clipped.',
        detail: `Live Play Test succeeded (${preview.voiceName}, ${preview.loudness.durationSec}s · RMS ${preview.loudness.rmsDb} dBFS · Peak ${preview.loudness.peakDb} dBFS · ${preview.loudness.clippedSamples} clipped) in ${preview.latencyMs}ms.`,
        httpStatus: 200,
        latencyMs: preview.latencyMs,
        checkedAt: new Date().toISOString(),
      });
      res.json({ ...preview, providers: getAllProvidersStatus(keySource) });
    } catch (err) {
      if (err instanceof PipelineStageError) {
        const status = [400, 402, 403, 404, 429, 502, 503, 504].includes(err.httpStatus)
          ? err.httpStatus
          : 500;
        res.status(status).json({
          error: err.message,
          stage: err.stage,
          model: err.model,
          statusCode: status,
          code: err.code,
        });
        return;
      }
      sendPlainError(res, 500, err, 'TTS preview failed');
    }
  });

  app.get('/api/creators/:id/audio/:filename', (req, res) => {
    try {
      const creatorId = req.params.id;
      const filename = req.params.filename;
      if (!isValidCreatorId(creatorId) || !/^[a-zA-Z0-9_-]+\.(mp3|wav|ogg|flac)\.*$/i.test(filename)) {
        res.status(400).json({ error: 'Invalid creator ID or audio filename.' });
        return;
      }
      const audioDir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'audio');
      const fullPath = resolveDeliveryFile(audioDir, filename);
      if (!fullPath) {
        res.status(404).json({ error: 'Audio file not found.' });
        return;
      }
      const ext = path.extname(filename.replace(/\.+$/, '')).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.mp3': 'audio/mpeg',
        '.wav': 'audio/wav',
        '.ogg': 'audio/ogg',
        '.flac': 'audio/flac',
      };
      if (!passDeliveryGate(res, creatorId, filename, fullPath)) return;
      res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
      res.sendFile(fullPath);
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to stream audio file');
    }
  });

  // Serve locally cached stock visuals (Pixabay / Openverse / downloaded clips) safely
  app.get('/api/creators/:id/media/:filename', (req, res) => {
    try {
      const creatorId = req.params.id;
      const filename = req.params.filename;
      if (!isValidCreatorId(creatorId) || !/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|mp4|webm|mov)\.*$/i.test(filename)) {
        res.status(400).json({ error: 'Invalid creator ID or media filename.' });
        return;
      }
      const mediaDir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'media');
      const fullPath = resolveDeliveryFile(mediaDir, filename);
      if (!fullPath) {
        res.status(404).json({ error: 'Media file not found.' });
        return;
      }
      // Central delivery authorization (PR58): same gate on
      // /media, /videos and /audio; agency files never cached.
      if (!passDeliveryGate(res, creatorId, filename, fullPath)) return;
      const ext = path.extname(filename.replace(/\.+$/, '')).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.webp': 'image/webp',
        '.mp4': 'video/mp4',
        '.webm': 'video/webm',
        '.mov': 'video/quicktime',
      };
      res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
      res.sendFile(fullPath);
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to serve media file');
    }
  });

  // ── Creator Workspace Routes ───────────────────────────────────────────────
  app.get('/api/creators', (req, res) => {
    try {
      const cfg = parseIdentityConfig(process.env);
      const all = listCreatorSummaries();
      const creators = identityConfigured(cfg)
        ? all.filter((c) => workspacesFor(cfg, (req as any).identity?.userId ?? null).includes(c.id))
        : all;
      res.json({ creators });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to list creators');
    }
  });

  app.post('/api/creators', (req, res) => {
    try {
      const rawId = String(req.body?.id ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '_')
        .slice(0, 36);
      const handle = String(req.body?.handle ?? '').trim();
      const displayName = String(req.body?.displayName ?? '').trim();
      const niche = String(req.body?.niche ?? '').trim();
      const audience = String(req.body?.audience ?? 'India, 18–28').trim();
      const followers = Math.max(0, Number(req.body?.followers ?? 0) || 0);

      if (!isValidCreatorId(rawId)) {
        res.status(400).json({ error: 'Creator ID must be 2–40 lowercase letters, numbers, hyphens, or underscores.' });
        return;
      }
      // PR59: with identity configured, creating a workspace requires
      // pre-configured owner membership for that id (no squatting).
      {
        const cfg = parseIdentityConfig(process.env);
        if (identityConfigured(cfg) && roleFor(cfg, rawId, (req as any).identity?.userId ?? null) !== 'owner') {
          res.status(403).json({ error: 'Your identity does not hold owner membership for this workspace id.', code: 'WORKSPACE_FORBIDDEN' });
          return;
        }
      }
      if (!handle || !displayName) {
        res.status(400).json({ error: 'Handle and display name are required.' });
        return;
      }
      if (loadCreatorWorkspace(rawId)) {
        res.status(409).json({ error: `Workspace "${rawId}" already exists.` });
        return;
      }

      const now = new Date().toISOString();
      const newWs: CreatorWorkspace = {
        id: rawId,
        handle: handle.startsWith('@') ? handle : `@${handle}`,
        displayName,
        roleLabel: 'Isolated Creator Workspace',
        niche: niche || 'Short-form creator channel',
        autoPublishEnabled: false,
        publishingPolicyDecision: 'manual_handover_only',
        systemPaused: false,
        geminiKeySource: 'platform',
        costLimits: { ...DEFAULT_COST_LIMITS },
        overnightInbox: {
          status: 'not_configured',
          note: 'No overnight scheduler configured yet. Paste messages manually to draft replies.',
        },
        accountHealth: {
          accountType: 'Personal (switch to Public Creator recommended)',
          recommendationEligible: 'Unknown — Instagram API not connected yet',
          trialReelsUnlocked: followers >= 200,
          policyWatchLastChecked: now.slice(0, 10),
          warnings: [],
        },
        baseline: {
          measuredDate: now.slice(0, 10),
          followers,
          carouselPosts: 0,
          reelsPublished: 0,
          views28d: 0,
          sourceNote: 'Creator-entered onboarding baseline.',
        },
        voiceProfile: {
          tone: 'Direct, authentic, grounded in the creator\'s own words.',
          languageMix: 'English + natural Hinglish',
          pacing: 'Concise 5–9 word lines readable in 1 second.',
          audience,
          activeHours: '22:00 – 01:00 IST',
          dos: ['Lead with a real specific moment at 0.0s.'],
          donts: ['Never use "unlock", "transform", numbered lists, or hashtag stacks.'],
          offLimitsTopics: ['Unverified claims', 'Communal or hate content'],
          safetyLevel: 'balanced',
          weeklyTargetReels: 3,
          ttsVoiceName: 'Charon',
          ttsStyleDirection: 'Natural, calm conversational voice',
          learnedEdits: [],
          pendingProposals: [],
          historySnapshots: [],
        },
        materials: [],
        reelRuns: [],
        inbox: [],
        outcomes: [],
        auditLog: [
          {
            id: `aud-${Date.now()}`,
            timestamp: now,
            stage: 'Workspace Created',
            action: `Provisioned isolated workspace ${rawId}`,
            why: 'Keep creator voice, materials, inbox, and proof strictly separate.',
            evidence: `Stored at data/creators/${rawId}/workspace.json`,
            costUsd: 0,
            costInr: 0,
          },
        ],
        mistakesLog: [],
      };

      saveCreatorWorkspace(newWs);
      res.status(201).json({ workspace: newWs });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to create workspace');
    }
  });

  app.get('/api/creators/:id', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      ws.inbox = sortInboxQueue(ws.inbox);
      res.json({ workspace: ws });
    } catch (err) {
      sendPlainError(res, 400, err, 'Invalid workspace request');
    }
  });

  app.get('/api/creators/:id/export', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      res.setHeader('Content-Disposition', `attachment; filename="${ws.id}-agent-team-export.json"`);
      res.json({ exportedAt: new Date().toISOString(), notice: 'Full creator-owned local data export.', workspace: ws });
    } catch (err) {
      sendPlainError(res, 400, err, 'Export failed');
    }
  });

  app.delete('/api/creators/:id', (req, res) => {
    try {
      const deleted = deleteCreatorWorkspace(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      res.json({ deleted: true, id: req.params.id });
    } catch (err) {
      sendPlainError(res, 400, err, 'Delete failed');
    }
  });

  // ── Kill-Switch Pause & Cost Limits (Section 18, 20, 23) ───────────────────
  app.post('/api/creators/:id/pause', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const paused = Boolean(req.body?.paused);
      ws.systemPaused = paused;
      ws.pausedAt = paused ? new Date().toISOString() : undefined;
      appendAuditEvent(ws, {
        stage: 'System Control',
        action: paused ? 'PAUSED ALL AGENT ACTIVITY' : 'Resumed agent activity',
        why: paused ? 'Creator activated instant kill-switch.' : 'Creator lifted pause.',
        evidence: `systemPaused=${paused}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to toggle pause');
    }
  });

  app.put('/api/creators/:id/cost-limits', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const rawPerReel = Number(req.body?.maxPerReelUsd ?? ws.costLimits.maxPerReelUsd);
      const rawDaily = Number(req.body?.maxDailyUsd ?? ws.costLimits.maxDailyUsd);
      const rawMonthly = Number(req.body?.maxMonthlyUsd ?? ws.costLimits.maxMonthlyUsd);

      if (!Number.isFinite(rawPerReel) || !Number.isFinite(rawDaily) || !Number.isFinite(rawMonthly)) {
        res.status(400).json({ error: 'All three cost caps must be valid numbers in USD.' });
        return;
      }

      const maxPerReelUsd = Math.round(Math.max(0.01, Math.min(100, rawPerReel)) * 100) / 100;
      const maxDailyUsd = Math.round(Math.max(0.05, Math.min(500, rawDaily)) * 100) / 100;
      const maxMonthlyUsd = Math.round(Math.max(0.1, Math.min(5000, rawMonthly)) * 100) / 100;

      ws.costLimits = { maxPerReelUsd, maxDailyUsd, maxMonthlyUsd };
      appendAuditEvent(ws, {
        stage: 'Cost Guard',
        action: `Updated cost caps: $${maxPerReelUsd.toFixed(2)}/reel, $${maxDailyUsd.toFixed(2)}/day, $${maxMonthlyUsd.toFixed(2)}/month`,
        why: 'Prevent unexpected API spend — checked from token-count estimates before calling Gemini.',
        evidence: JSON.stringify(ws.costLimits),
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to update cost limits');
    }
  });

  app.put('/api/creators/:id/key-source', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const nextSource = req.body?.geminiKeySource;
      if (nextSource !== 'platform' && nextSource !== 'user_env') {
        res.status(400).json({ error: 'geminiKeySource must be "platform" or "user_env".' });
        return;
      }
      ws.geminiKeySource = nextSource;
      const keySources = getKeySourceStatus();
      appendAuditEvent(ws, {
        stage: 'Gemini Key Source',
        action: `Switched workspace key source to ${getKeySourceDisplayLabel(nextSource)}`,
        why: 'Creator chose which server-side Gemini key is used for this workspace (keys are never stored or shown in the browser).',
        evidence:
          nextSource === 'user_env'
            ? `USER_GEMINI_API_KEY: ${keySources.user_env.masked ?? 'Not configured locally'}`
            : `GEMINI_API_KEY: ${keySources.platform.masked ?? 'Not configured'}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ workspace: ws, keySources });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to update Gemini key source');
    }
  });

  app.put('/api/creators/:id/publishing-policy', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const nextPolicy = req.body?.publishingPolicyDecision as PublishingPolicyDecision;
      if (
        nextPolicy !== 'manual_handover_only' &&
        nextPolicy !== 'stage2_official_api_after_review'
      ) {
        res.status(400).json({
          error:
            'publishingPolicyDecision must be "manual_handover_only" or "stage2_official_api_after_review". Auto-publishing remains hard-locked false.',
        });
        return;
      }
      ws.autoPublishEnabled = false;
      ws.publishingPolicyDecision = nextPolicy;
      appendAuditEvent(ws, {
        stage: 'Publishing Policy (Section 23.1)',
        action:
          nextPolicy === 'manual_handover_only'
            ? 'Recorded creator policy: Manual handover permanently (zero auto-publishing)'
            : 'Recorded creator policy: Manual handover in Stage 1; official Meta API deferred to Stage 2 after App Review',
        why: 'Resolves Section 23.1 open creator decision while keeping autoPublishEnabled hard-locked false.',
        evidence: `autoPublishEnabled=false · publishingPolicyDecision=${nextPolicy}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to save publishing policy');
    }
  });

  app.put('/api/creators/:id/account-health', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const validTypes: CreatorWorkspace['accountHealth']['accountType'][] = [
        'Personal (switch to Public Creator recommended)',
        'Public Creator',
        'Business',
      ];
      const validElig: CreatorWorkspace['accountHealth']['recommendationEligible'][] = [
        'Unknown — Instagram API not connected yet',
        'Eligible',
        'Restricted',
      ];
      const accountType = validTypes.includes(req.body?.accountType)
        ? (req.body.accountType as CreatorWorkspace['accountHealth']['accountType'])
        : ws.accountHealth.accountType;
      const recommendationEligible = validElig.includes(req.body?.recommendationEligible)
        ? (req.body.recommendationEligible as CreatorWorkspace['accountHealth']['recommendationEligible'])
        : ws.accountHealth.recommendationEligible;
      const currentFollowers =
        ws.baseline.followers + ws.outcomes.reduce((s, o) => s + (o.followerDelta ?? 0), 0);
      const trialReelsUnlocked = currentFollowers >= 200;
      const warnings: string[] = [];
      if (accountType.startsWith('Personal')) {
        warnings.push(
          `Switch ${ws.handle} to a Public Professional (Creator) account so Instagram Insights API & Account Status work.`
        );
      }
      if (!trialReelsUnlocked) {
        warnings.push(
          `Trial Reels remain locked until ${ws.handle} reaches 200 followers (currently ${currentFollowers} followers, baseline ${ws.baseline.measuredDate}).`
        );
      }
      if (recommendationEligible === 'Restricted') {
        warnings.push('Account recommendation eligibility marked Restricted — review Instagram Account Status before posting.');
      }
      const hasCreatorVisual = ws.materials.some(
        (m) => m.origin === 'creator_original' && Boolean(m.mediaUrl)
      );
      if (!hasCreatorVisual) {
        warnings.push(
          'Upload your own phone clips or voice notes soon — relying only on reference images raises Instagram unoriginal-content risk.'
        );
      }

      ws.accountHealth = {
        accountType,
        recommendationEligible,
        trialReelsUnlocked,
        policyWatchLastChecked: new Date().toISOString().slice(0, 10),
        warnings,
      };
      appendAuditEvent(ws, {
        stage: 'Account Health (Section 23.2)',
        action: `Updated account health: ${accountType} · Eligibility: ${recommendationEligible}`,
        why: 'Creator recorded current Instagram account type and policy-watch check.',
        evidence: `policyWatchLastChecked=${ws.accountHealth.policyWatchLastChecked} · trialReelsUnlocked=${trialReelsUnlocked}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to update account health');
    }
  });

  // ── Material & Voice Routes ────────────────────────────────────────────────
  app.post('/api/creators/:id/materials', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const title = String(req.body?.title ?? '').trim();
      const kind = (req.body?.kind as AssetProvenance['kind']) ?? 'script_note';
      const origin = (req.body?.origin as AssetProvenance['origin']) ?? 'creator_original';
      const source = String(req.body?.source ?? `${ws.handle} Direct Upload`).trim();
      const creatorCredit = String(req.body?.creatorCredit ?? ws.handle).trim();
      // No invented licence status: an omitted licence is unknown,
      // and commercial use is unconfirmed until explicitly asserted.
      const licence = String(req.body?.licence ?? '').trim() || 'licence unknown';
      const commercialAllowed = req.body?.commercialAllowed === true;
      const contentText = req.body?.contentText ? String(req.body.contentText).trim().slice(0, 4000) : undefined;
      const mediaUrl = req.body?.mediaUrl ? String(req.body.mediaUrl) : undefined;
      const tags = Array.isArray(req.body?.tags)
        ? req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 8)
        : [origin, kind];

      if (!title) {
        res.status(400).json({ error: 'Material title is required.' });
        return;
      }
      const licenceCheck = validateMaterialLicence({
        source,
        creatorCredit,
        licence,
        commercialAllowed,
      });
      if (!licenceCheck.valid) {
        res.status(400).json({ error: licenceCheck.reason });
        return;
      }

      const asset: AssetProvenance = {
        id: `mat-${globalThis.crypto.randomUUID()}`,
        title,
        kind,
        origin,
        source,
        creatorCredit,
        licence,
        commercialAllowed,
        addedAt: new Date().toISOString(),
        contentText,
        mediaUrl,
        tags,
      };

      ws.materials.unshift(asset);
      appendAuditEvent(ws, {
        stage: 'Material Library',
        action: `Added ${origin} asset "${title}"`,
        why: 'Prioritize creator-owned material and keep full provenance.',
        evidence: `Source: ${source} · Licence: ${licence}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ material: asset, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to save material');
    }
  });

  app.put('/api/creators/:id/materials/:materialId', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const mat = ws.materials.find((m) => m.id === req.params.materialId);
      if (!mat) {
        res.status(404).json({ error: 'Material item not found.' });
        return;
      }
      if (typeof req.body?.title === 'string' && req.body.title.trim()) {
        mat.title = req.body.title.trim();
      }
      if (
        typeof req.body?.kind === 'string' &&
        [
          'long_video_transcript',
          'past_carousel',
          'script_note',
          'image_frame',
          'stock_fallback',
          'ai_generated_voice',
          'licensed_music_track',
        ].includes(req.body.kind)
      ) {
        mat.kind = req.body.kind as AssetProvenance['kind'];
      }
      if (typeof req.body?.contentText === 'string') {
        mat.contentText = req.body.contentText.trim().slice(0, 4000);
      }
      // PR59 immutable asset identity: origin/source/licence/credit/
      // commercial flag/mediaUrl are sealed at creation. Changing
      // rights identity requires a new asset, never an in-place edit
      // that would silently rewrite past export manifests.
      for (const field of ['id', 'origin', 'source', 'licence', 'creatorCredit', 'commercialAllowed', 'mediaUrl', 'sourcePageUrl'] as const) {
        if (req.body?.[field] !== undefined && String(req.body[field]) !== String((mat as any)[field] ?? '')) {
          res.status(409).json({ error: `Asset identity field "${field}" is immutable. Add a new material with the corrected identity instead.`, code: 'ASSET_IDENTITY_IMMUTABLE' });
          return;
        }
      }
      appendAuditEvent(ws, {
        stage: 'Material Library',
        action: `Updated material "${mat.title}"`,
        why: 'Keep creator material copy and provenance accurate.',
        evidence: `Asset ID: ${mat.id}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ material: mat, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to update material');
    }
  });

  app.delete('/api/creators/:id/materials/:materialId', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const idx = ws.materials.findIndex((m) => m.id === req.params.materialId);
      if (idx === -1) {
        res.status(404).json({ error: 'Material item not found.' });
        return;
      }
      const [removed] = ws.materials.splice(idx, 1);
      appendAuditEvent(ws, {
        stage: 'Material Library',
        action: `Removed material "${removed.title}"`,
        why: 'Creator pruned asset from library.',
        evidence: `Removed asset ID: ${removed.id}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ deleted: true, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to delete material');
    }
  });

  app.put('/api/creators/:id/voice', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const vp = req.body?.voiceProfile;
      if (!vp || typeof vp !== 'object') {
        res.status(400).json({ error: 'voiceProfile object required.' });
        return;
      }
      // Save rollback snapshot BEFORE applying creator's explicit edit
      ws.voiceProfile.historySnapshots.unshift({
        id: `vp-${Date.now()}`,
        savedAt: new Date().toISOString(),
        reason: 'Snapshot before creator voice update',
        tone: ws.voiceProfile.tone,
        languageMix: ws.voiceProfile.languageMix,
        pacing: ws.voiceProfile.pacing,
        dos: [...ws.voiceProfile.dos],
        donts: [...ws.voiceProfile.donts],
      });
      if (ws.voiceProfile.historySnapshots.length > 12) {
        ws.voiceProfile.historySnapshots = ws.voiceProfile.historySnapshots.slice(0, 12);
      }

      ws.voiceProfile = {
        ...ws.voiceProfile,
        tone: String(vp.tone ?? ws.voiceProfile.tone).trim(),
        languageMix: String(vp.languageMix ?? ws.voiceProfile.languageMix).trim(),
        pacing: String(vp.pacing ?? ws.voiceProfile.pacing).trim(),
        audience: String(vp.audience ?? ws.voiceProfile.audience).trim(),
        activeHours: String(vp.activeHours ?? ws.voiceProfile.activeHours).trim(),
        ttsVoiceName: String(vp.ttsVoiceName ?? ws.voiceProfile.ttsVoiceName).trim(),
        ttsStyleDirection: String(vp.ttsStyleDirection ?? ws.voiceProfile.ttsStyleDirection).trim(),
        safetyLevel:
          vp.safetyLevel === 'cautious' || vp.safetyLevel === 'direct' ? vp.safetyLevel : 'balanced',
        weeklyTargetReels: Math.max(1, Math.min(14, Number(vp.weeklyTargetReels ?? ws.voiceProfile.weeklyTargetReels) || 3)),
        dos: Array.isArray(vp.dos) ? vp.dos.map((s: unknown) => String(s).trim()).filter(Boolean) : ws.voiceProfile.dos,
        donts: Array.isArray(vp.donts) ? vp.donts.map((s: unknown) => String(s).trim()).filter(Boolean) : ws.voiceProfile.donts,
        offLimitsTopics: Array.isArray(vp.offLimitsTopics)
          ? vp.offLimitsTopics.map((s: unknown) => String(s).trim()).filter(Boolean)
          : ws.voiceProfile.offLimitsTopics,
      };
      appendAuditEvent(ws, {
        stage: 'Voice Profile',
        action: 'Updated creator voice rules (prior snapshot kept for rollback)',
        why: 'Creator explicitly saved voice settings.',
        evidence: `Voice: ${ws.voiceProfile.ttsVoiceName} · Off-limits: ${ws.voiceProfile.offLimitsTopics.length}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to update voice profile');
    }
  });

  app.post('/api/creators/:id/voice/proposals/:proposalId/decision', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const prop = ws.voiceProfile.pendingProposals.find((p) => p.id === req.params.proposalId);
      if (!prop) {
        res.status(404).json({ error: 'Voice proposal not found.' });
        return;
      }
      const approve = req.body?.action === 'approve';
      prop.status = approve ? 'approved' : 'rejected';

      if (approve) {
        ws.voiceProfile.historySnapshots.unshift({
          id: `vp-${Date.now()}`,
          savedAt: new Date().toISOString(),
          reason: `Before accepting proposal: ${prop.reason}`,
          tone: ws.voiceProfile.tone,
          languageMix: ws.voiceProfile.languageMix,
          pacing: ws.voiceProfile.pacing,
          dos: [...ws.voiceProfile.dos],
          donts: [...ws.voiceProfile.donts],
        });
        if (prop.field === 'dos' && !ws.voiceProfile.dos.includes(prop.proposedValue)) {
          ws.voiceProfile.dos.unshift(prop.proposedValue);
        } else if (prop.field === 'donts' && !ws.voiceProfile.donts.includes(prop.proposedValue)) {
          ws.voiceProfile.donts.unshift(prop.proposedValue);
        } else if (prop.field === 'tone') {
          ws.voiceProfile.tone = prop.proposedValue;
        }
      }

      appendAuditEvent(ws, {
        stage: 'Voice Calibration',
        action: approve ? `Accepted proposed voice rule: "${prop.proposedValue}"` : `Rejected proposed voice rule`,
        why: 'System always asks creator before changing what it believes their voice is.',
        evidence: prop.reason,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to decide voice proposal');
    }
  });

  app.post('/api/creators/:id/voice/rollback', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const snap = ws.voiceProfile.historySnapshots.find((s) => s.id === req.body?.snapshotId);
      if (!snap) {
        res.status(404).json({ error: 'Voice snapshot not found.' });
        return;
      }
      ws.voiceProfile.tone = snap.tone;
      ws.voiceProfile.languageMix = snap.languageMix;
      ws.voiceProfile.pacing = snap.pacing;
      ws.voiceProfile.dos = [...snap.dos];
      ws.voiceProfile.donts = [...snap.donts];
      appendAuditEvent(ws, {
        stage: 'Voice Rollback',
        action: `Rolled back voice profile to snapshot ${snap.savedAt.slice(0, 16)}`,
        why: 'Protect creator voice from drift.',
        evidence: snap.reason,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Rollback failed');
    }
  });

  // ── One-Button Agent Team Run + Targeted 1-Sentence Edit + Approval ────────
  // Learn from Video (Round 16): analyse a reference video with Gemini and
  // return its learned editing style. Nothing is saved server-side; the
  // Studio saves the style in the browser (localStorage).
  app.post('/api/video-learning/analyze', async (req, res) => {
    try {
      const sourceLabel =
        typeof req.body?.sourceLabel === 'string' ? req.body.sourceLabel.trim() : '';
      const youtubeUrl =
        typeof req.body?.youtubeUrl === 'string' && req.body.youtubeUrl.trim()
          ? req.body.youtubeUrl.trim()
          : undefined;
      const base64Data =
        typeof req.body?.base64Data === 'string' && req.body.base64Data.trim()
          ? req.body.base64Data.trim()
          : undefined;
      const mimeType =
        typeof req.body?.mimeType === 'string' && req.body.mimeType.trim()
          ? req.body.mimeType.trim()
          : undefined;
      if (!sourceLabel) {
        res.status(400).json({ error: 'Enter a label for the reference video.' });
        return;
      }
      if (!youtubeUrl && !base64Data) {
        res.status(400).json({ error: 'Provide a YouTube URL or upload a video file.' });
        return;
      }
      if (youtubeUrl && !isYouTubeUrl(youtubeUrl)) {
        res.status(400).json({ error: 'That does not look like a YouTube URL.' });
        return;
      }
      const style = await analyzeVideoWithGemini({ sourceLabel, youtubeUrl, base64Data, mimeType });
      res.status(200).json({ style });
    } catch (err) {
      if (err instanceof PipelineStageError) {
        res.status(502).json({
          error: err.message,
          stage: err.stage,
          code: err.code,
        });
        return;
      }
      console.error('video-learning analyze error:', err);
      sendPlainError(res, 502, err, 'Video analysis failed.', { stage: 'Video Learning' });
    }
  });

  app.post('/api/creators/:id/studio/make-reel', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      if (ws.systemPaused) {
        res.status(423).json({ error: 'System is currently PAUSED. Resume in the top bar before running the team.' });
        return;
      }

      // Async job: return 202 now, client polls. Holding this request open
      // for the whole pipeline is what the preview proxy dropped as
      // "Failed to fetch" (8 Dec 2026).
      const idempotencyKey =
        (typeof req.headers['x-idempotency-key'] === 'string' && req.headers['x-idempotency-key']) ||
        (typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : undefined);
      const jobProvenance = {
        editPlanVersion: typeof req.body?.editPlanVersion === 'string' ? req.body.editPlanVersion : undefined,
        recipeId: typeof req.body?.recipePresetId === 'string' ? req.body.recipePresetId : undefined,
        recipeVersion: typeof req.body?.recipeVersion === 'string' ? req.body.recipeVersion : undefined,
        techniqueIds: Array.isArray(req.body?.techniqueIds) ? req.body.techniqueIds : undefined,
      };
      const job = startMakeReelJob(req.params.id, async (report, signal, jobContext) => {
        try {

      const userInstructions = typeof req.body?.instructions === 'string' ? req.body.instructions.trim().slice(0, 2000) : '';
      const powerhouseInfo = (req.body?.powerhouse && typeof req.body.powerhouse === 'object')
        ? (req.body.powerhouse as PowerhouseInfo) : undefined;
      const parsedInstructions = parseInstructions(userInstructions);
      const baseFocusPrompt = typeof req.body?.focusPrompt === 'string' ? req.body.focusPrompt : undefined;
      // User instructions are the highest creative constraint.
      const focusPrompt = [
        parsedInstructions.hasInstructions
          ? `USER INSTRUCTIONS (highest creative constraint — follow over every default; only law, honesty and human approval outrank them): ${parsedInstructions.raw}` +
            (parsedInstructions.avoidTerms.length ? `\nAvoid: ${parsedInstructions.avoidTerms.join(', ')}.` : '')
          : '',
        powerhouseInfo
          ? `POWERHOUSE ${powerhouseInfo.level}: ${powerhouseInfo.archetypeName} — ${powerhouseInfo.structure}. Internal diversity ${powerhouseInfo.noveltyScore}/100 vs recent videos (not an engagement prediction). Make hook, structure and visuals materially different from recent drafts.`
          : '',
        baseFocusPrompt ?? '',
      ].filter(Boolean).join('\n') || undefined;
      report({ stage: 'Powerhouse fresh-mind selection', progress: 4, message: powerhouseInfo
        ? `Powerhouse picked ${powerhouseInfo.archetypeName} (internal diversity ${powerhouseInfo.noveltyScore}/100 vs ${powerhouseInfo.historyCount} remembered). ${parsedInstructions.hasInstructions ? 'Your instructions lead.' : 'No instructions — free mind.'}`
        : (parsedInstructions.hasInstructions ? 'Your instructions lead this generation.' : undefined) });
      const topic =
        typeof req.body?.topic === 'string' && req.body.topic.trim()
          ? req.body.topic.trim().slice(0, 500)
          : undefined;
      const strictPassCheck = Boolean(req.body?.strictPassCheck ?? false);
      const includeVoiceover = Boolean(req.body?.includeVoiceover ?? true);
      const ttsVoiceName =
        typeof req.body?.ttsVoiceName === 'string' && req.body.ttsVoiceName.trim()
          ? req.body.ttsVoiceName.trim()
          : undefined;
      const licensedMusicAssetId =
        typeof req.body?.licensedMusicAssetId === 'string' && req.body.licensedMusicAssetId
          ? req.body.licensedMusicAssetId
          : undefined;
      const karaokeStyleRaw = req.body?.karaokeStyle;
      const karaokeStyle =
        karaokeStyleRaw === 'quiet_11pm' ||
        karaokeStyleRaw === 'bold_pop' ||
        karaokeStyleRaw === 'minimal' ||
        karaokeStyleRaw === 'hinglish'
          ? karaokeStyleRaw
          : undefined;
      const targetPacingRaw = Number(req.body?.targetPacingSec);
      const targetPacingSec =
        Number.isFinite(targetPacingRaw) && targetPacingRaw >= 1.5 && targetPacingRaw <= 8.5
          ? targetPacingRaw
          : undefined;
      const loopStrategy =
        req.body?.loopStrategy === 'seamless_loop' || req.body?.loopStrategy === 'clean_payoff_end'
          ? req.body.loopStrategy
          : undefined;
      const captionAnimationOverride = CAPTION_ANIMATION_IDS.includes(
        req.body?.captionAnimationOverride as CaptionAnimationStyleId
      )
        ? (req.body.captionAnimationOverride as CaptionAnimationStyleId)
        : undefined;
      const transitionOverride =
        req.body?.transitionOverride === 'crossfade' ||
        req.body?.transitionOverride === 'whip_pan' ||
        req.body?.transitionOverride === 'zoom_cut'
          ? (req.body.transitionOverride as SceneTransitionType)
          : undefined;
      const reworkFromRunId = typeof req.body?.reworkFromRunId === 'string' ? req.body.reworkFromRunId : undefined;
      const reworkFromRun = reworkFromRunId ? ws.reelRuns.find((r) => r.id === reworkFromRunId) : undefined;
      // Reel Recipe preset picked in the Studio (Auto Theme suggestion accepted, or
      // a human override). Invalid values are ignored — the pipeline suggests one.
      const recipePresetId = RECIPE_PRESET_IDS.includes(
        req.body?.recipePresetId as ReelRecipePresetId
      )
        ? (req.body.recipePresetId as ReelRecipePresetId)
        : undefined;
      const recipeOverrideReason =
        typeof req.body?.recipeOverrideReason === 'string' && req.body.recipeOverrideReason.trim()
          ? req.body.recipeOverrideReason.trim().slice(0, 200)
          : undefined;
      const themeId =
        typeof req.body?.themeId === 'string' && req.body.themeId.trim()
          ? req.body.themeId.trim().slice(0, 80)
          : undefined;
      // Rapid Numbered List format (Studio toggle). Only a plain object is
      // forwarded; the pipeline clamps values with disclosure.
      const rapidList =
        req.body?.rapidList && typeof req.body.rapidList === 'object' && !Array.isArray(req.body.rapidList)
          ? {
              pointCount: Number(req.body.rapidList.pointCount) || undefined,
              perPointSec: Number(req.body.rapidList.perPointSec) || undefined,
              typeScalePreset:
                typeof req.body.rapidList.typeScalePreset === 'string'
                  ? req.body.rapidList.typeScalePreset
                  : undefined,
              cardSource:
                req.body.rapidList.cardSource === 'stock' || req.body.rapidList.cardSource === 'none'
                  ? req.body.rapidList.cardSource
                  : 'meme',
              // Batch 6 verdict variant override; invalid values ignored,
              // brain selection applies and is disclosed.
              variant:
                req.body.rapidList.variant === 'classic_terse' ||
                req.body.rapidList.variant === 'verdict_5' ||
                req.body.rapidList.variant === 'two_tier'
                  ? req.body.rapidList.variant
                  : undefined,
              // Batch 8 verdict budget override; invalid values ignored,
              // brain selection applies and is disclosed. (Batch 9: route
              // forwarding was missing, so a forced A/B was not clean.)
              verdictBudgetMode:
                req.body.rapidList.verdictBudgetMode === 'tight_words' ||
                req.body.rapidList.verdictBudgetMode === 'long_scenes'
                  ? req.body.rapidList.verdictBudgetMode
                  : undefined,
            }
          : undefined;
      // Caption language mode + buyer goal for the engine brain. Invalid
      // values are ignored; the brain defaults apply and are disclosed.
      const captionLanguageMode =
        req.body?.captionLanguageMode === 'devanagari_hindi' ||
        req.body?.captionLanguageMode === 'roman_hinglish' ||
        req.body?.captionLanguageMode === 'english'
          ? req.body.captionLanguageMode
          : undefined;
      const goal =
        typeof req.body?.goal === 'string' && req.body.goal.trim()
          ? req.body.goal.trim().slice(0, 200)
          : undefined;
      // Batch 4 buyer-detail loop: buyer's own number/mistake/example,
      // human-supplied, fed verbatim to personal anchoring. Skippable.
      const buyerDetail =
        typeof req.body?.buyerDetail === 'string' && req.body.buyerDetail.trim()
          ? req.body.buyerDetail.trim().slice(0, 600)
          : undefined;
      // Batch 4 recorded take (headless/API): only files inside the
      // allowlisted local dirs; arbitrary paths are ignored, not read.
      const voiceTakeFilePath = (() => {
        const raw = typeof req.body?.voiceTakeFilePath === 'string' ? req.body.voiceTakeFilePath.trim() : '';
        if (!raw) return undefined;
        const resolved = path.resolve(raw.replace(/^~/, process.env.HOME ?? '~'));
        const allowedRoots = [
          path.resolve(process.cwd(), 'data'),
          path.resolve(process.env.HOME ?? '', 'workspace', 'user', 'files'),
        ];
        return allowedRoots.some((root) => resolved.startsWith(root + path.sep)) && fs.existsSync(resolved)
          ? resolved
          : undefined;
      })();
      // 20 Dec panel fix: declared script binding for the supplied
      // take. Lines are bounded strings; hash shape is validated in
      // the pipeline (declaredTakeScriptHash) -- malformed/absent
      // reads unbound and the take is refused fail-closed there.
      const voiceTakeScriptLines = Array.isArray(req.body?.voiceTakeScriptLines)
        ? req.body.voiceTakeScriptLines
            .filter((l: unknown): l is string => typeof l === 'string')
            .slice(0, 64)
            .map((l: string) => l.slice(0, 500))
        : undefined;
      const voiceTakeScriptHash =
        typeof req.body?.voiceTakeScriptHash === 'string'
          ? req.body.voiceTakeScriptHash.trim().slice(0, 64)
          : undefined;
      // Supplied-script mode (29 Dec 2026): exact caller lines used
      // verbatim, no LLM script generation. Shape-bounded here;
      // placeholder/empty lines fail closed in the pipeline with the
      // offending line named. Invalid shapes are ignored (generated
      // path), never partially applied.
      const suppliedScript = (() => {
        const raw = req.body?.suppliedScript;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
        const lines = Array.isArray(raw.lines)
          ? raw.lines.filter((l: unknown): l is string => typeof l === 'string').slice(0, 12).map((l: string) => l.slice(0, 500))
          : undefined;
        const scenes = Array.isArray(raw.scenes)
          ? raw.scenes.slice(0, 12).map((sc: any) => ({
              line: typeof sc?.line === 'string' ? sc.line.slice(0, 500) : '',
              caption: typeof sc?.caption === 'string' ? sc.caption.slice(0, 200) : undefined,
              visualDescription: typeof sc?.visualDescription === 'string' ? sc.visualDescription.slice(0, 400) : undefined,
              concreteNouns: Array.isArray(sc?.concreteNouns)
                ? sc.concreteNouns.filter((n: unknown): n is string => typeof n === 'string').slice(0, 4)
                : undefined,
            }))
          : undefined;
        if (!lines?.length && !scenes?.length) return undefined;
        return {
          lines, scenes,
          title: typeof raw.title === 'string' ? raw.title.slice(0, 200) : undefined,
          caption: typeof raw.caption === 'string' ? raw.caption.slice(0, 1000) : undefined,
        };
      })();
      // Learn from Video (Round 16): a learned editing style picked in the
      // Studio. Invalid values are ignored — the reel generates without it.
      // Slim payload (9 Dec 2026): distilled styles travel by id only and
      // resolve server-side from the bundled profiles, instead of the
      // full profile object (source URL + 13 pattern text fields) in
      // every generation POST. Custom/user-analysed styles still send
      // the full object via the legacy field.
      const learnedStyleById =
        typeof req.body?.learnedStyleId === 'string'
          ? DISTILLED_PROFILE_DATA.find(
              (p): p is LearnedEditingStyle =>
                isLearnedEditingStyle(p) && p.id === req.body.learnedStyleId
            )
          : undefined;
      const learnedStyle =
        learnedStyleById ??
        (isLearnedEditingStyle(req.body?.learnedStyle)
          ? (req.body.learnedStyle as LearnedEditingStyle)
          : undefined);

      const run = await generateFullReelRun({
        workspace: ws,
        focusPrompt,
        topic,
        learnedStyle,
        strictPassCheck,
        includeVoiceover,
        ttsVoiceName,
        licensedMusicAssetId,
        reworkFromRun,
        karaokeStyle,
        targetPacingSec,
        loopStrategy,
        captionAnimationOverride,
        transitionOverride,
        recipePresetId,
        recipeOverrideReason,
        themeId,
        rapidList,
        captionLanguageMode,
        goal,
        buyerDetail,
        voiceTakeFilePath,
        voiceTakeScriptLines,
        voiceTakeScriptHash,
        suppliedScript,
        visualLane: ['auto','human','screen','stock_ok'].includes(req.body?.visualLane) ? req.body.visualLane : undefined,
        // Blocker B: YouTube downloading opt-ins are exact-boolean
        // only and absent stays absent (off by default in agency
        // and personal mode, reference-link only). A non-boolean
        // value is not an opt-in and never enables a download rung.
        premiseClipHook: typeof req.body?.premiseClipHook === 'boolean' ? req.body.premiseClipHook : undefined,
        videoSourcing: typeof req.body?.videoSourcing === 'boolean' ? req.body.videoSourcing : undefined,
        // Batch 33C: resolved server mode (never raw req.body.mode) so
        // the meme-card download/probe gate warns in personal and
        // blocks unmeasured in agency. Batch-queue caller has no
        // stored mode and stays agency-default (disclosed owed).
        mode: serverMode(req, ws.id),
        // Batch 12D: pipeline budgets post-script stages against
        // the actual job watchdog deadline.
        jobDeadlineAtMs: jobContext.jobDeadlineAtMs,
        onProgress: report,
      });

      // Reload before saving: the job ran for minutes on a snapshot, and
      // saving it would revert approvals/edits made meanwhile. If the
      // workspace was deleted mid-job, do not resurrect it.
      const freshWs = loadCreatorWorkspace(req.params.id);
      if (!freshWs) {
        return { statusCode: 410, body: {
          error: 'This workspace was deleted while the reel was generating, so the run was not saved.',
          stage: 'Make Reel Job', code: 'WORKSPACE_DELETED',
        } };
      }
      if (signal.aborted) {
        return { statusCode: 499, body: { error: 'Generation cancelled.', stage: 'Make Reel Job', code: 'JOB_CANCELLED' } };
      }
      if (powerhouseInfo) {
        run.powerhouse = powerhouseInfo;
        if (powerhouseInfo.repetition && powerhouseInfo.repetition.verdict !== 'fresh') {
          run.generationRepairs = [...(run.generationRepairs ?? []),
            `Powerhouse repetition check (${powerhouseInfo.repetition.verdict}): ${powerhouseInfo.repetition.advisory}`];
        }
      }
      if (userInstructions) run.instructions = userInstructions;
      const mergedWs = mergeGeneratedRun(freshWs, ws, run);
      // Powerhouse diversity memory: remember this concept so the next
      // video is pushed away from it.
      {
        const entryBase = {
          niche: powerhouseInfo?.archetypeName ?? 'topic draft',
          topic: topic ?? run.title,
          hook: run.hook,
          archetype: powerhouseInfo?.archetype ?? 'unspecified',
          formatId: run.recommendedFormat,
          structure: powerhouseInfo?.structure ?? 'unspecified',
          pacingSecondsPerScene: targetPacingSec ?? run.targetPacingSec ?? 3,
          visualGrammar: powerhouseInfo?.visualGrammar ?? 'unspecified',
          captionStyle: karaokeStyle ?? run.karaokeStyle ?? 'unspecified',
          musicDirection: run.audioTrackNote ?? 'unspecified',
        };
        const entry = { ...entryBase, createdAt: new Date().toISOString(), fingerprint: conceptFingerprint(entryBase) };
        mergedWs.conceptHistory = [entry, ...(mergedWs.conceptHistory ?? [])].slice(0, 60);
      }

      appendAuditEvent(mergedWs, {
        stage: 'Agent Team Run',
        action:
          run.approvalStatus === 'stopped_cost_limit'
            ? `Stopped run before exceeding cost limit`
            : run.decision === 'nothing_worth_making'
            ? 'Council voted "Nothing worth making today"'
            : `Produced "${run.title}" (${run.recommendedFormat}) — Critique: ${run.critique?.verdict ?? 'N/A'} (${run.critique?.overallScore ?? 0}/10)`,
        why:
          run.nothingWorthMakingReason ??
          run.critique?.strangerSummary ??
          'Completed full local studio run.',
        evidence: `${run.durationMs}ms · ${run.trendsChecked.length} trend(s) · ${run.usedCreatorMaterialIds.length} asset(s) · ${run.captionOptions.length} caption styles`,
        model: run.costBreakdown.map((c) => c.model).filter((v, i, a) => a.indexOf(v) === i).join(' + '),
        costUsd: run.totalCostUsd,
        costInr: run.totalCostInr,
      }, {
        // Ledger provenance + honest unknown-cost counting (Round 2 ledger).
        runId: run.id,
        costUnknown: run.costBreakdown.some((c) => (c.errorMessage ?? '').includes('Cost unknown')),
        ...jobProvenance,
      });

      saveCreatorWorkspace(mergedWs);
      return { statusCode: 201, body: { run, workspace: mergedWs } };
    } catch (err) {
      if (err instanceof PipelineStageError) {
        const status = [400, 402, 403, 404, 423, 429, 502, 503, 504].includes(err.httpStatus)
          ? err.httpStatus
          : 500;
        let friendly = err.message;
        if (status === 429) {
          friendly = `Gemini API quota/rate limit reached (HTTP 429 ${err.code}) during ${err.stage}.`;
        } else if (status === 504) {
          friendly = `Request timed out (HTTP 504 ${err.code}) during ${err.stage}.`;
        } else if (status === 503) {
          friendly = `Gemini API temporarily overloaded (HTTP 503 ${err.code}) during ${err.stage} after retry.`;
        } else if (status === 403 || status === 400) {
          friendly = `Gemini API rejected the request (HTTP ${status} ${err.code}) during ${err.stage}.`;
        }
        return { statusCode: status, body: {
          error: friendly,
          stage: err.stage,
          model: err.model,
          provider: err.provider,
          providerAttempts: err.providerAttempts,
          plainMessage: err.plainMessage,
          nextStep: err.nextStep,
          chainDetail: err.chainDetail,
          elapsedMs: err.elapsedMs,
          statusCode: status,
          code: err.code,
          retryAfterSec: err.retryAfterSec,
        } };
      }

      const parsed = parseGeminiApiError(err);
      console.error('make-reel unexpected error:', err);
      return { statusCode: parsed.httpStatus || 500, body: {
        error: parsed.message,
        stage: 'Server Handler',
        statusCode: parsed.httpStatus || 500,
        code: parsed.code,
        retryAfterSec: parsed.retryAfterSec,
      } };
        }
      }, {
        idempotencyKey,
        provenance: jobProvenance,
        kind: req.body?.jobKind === 'full-auto' ? 'full-auto' : req.body?.reworkFromRunId ? 'rework' : 'generation',
      });
      res.status(202).json(serializeMakeReelJob(job));
    } catch (err) {
      if (err instanceof MakeReelJobBusyError) {
        res.status(429).json({
          error: err.message,
          stage: 'Make Reel Job',
          code: err.code,
          existingJobId: err.existingJobId,
        });
        return;
      }
      sendPlainError(res, 500, err, 'Could not start reel generation.', {
        stage: 'Server Handler',
        code: 'JOB_START_FAILED',
      });
    }
  });

  app.get('/api/creators/:id/studio/make-reel/:jobId', (req, res) => {
    const job = getMakeReelJob(req.params.id, req.params.jobId);
    if (!job) {
      res.status(404).json({
        error: 'Generation job not found (the server may have restarted). Check the run list, then generate again.',
        stage: 'Make Reel Job',
        code: 'JOB_NOT_FOUND',
        status: 'error',
        statusCode: 404,
      });
      return;
    }
    res.json(serializeMakeReelJob(job));
  });

  app.post('/api/creators/:id/studio/make-reel/:jobId/cancel', (req, res) => {
    const job = cancelMakeReelJob(req.params.id, req.params.jobId);
    if (!job) {
      res.status(404).json({
        error: 'Generation job not found.',
        stage: 'Make Reel Job',
        code: 'JOB_NOT_FOUND',
        status: 'error',
        statusCode: 404,
      });
      return;
    }
    res.json(serializeMakeReelJob(job));
  });

  app.post('/api/creators/:id/reels/:runId/targeted-edit', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      if (ws.systemPaused) {
        res.status(423).json({ error: 'System is PAUSED. Resume before making edits.' });
        return;
      }
      const runIdx = ws.reelRuns.findIndex((r) => r.id === req.params.runId);
      if (runIdx === -1) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }
      const instruction = String(req.body?.instruction ?? '').trim();
      const affectedPart = req.body?.affectedPart as 'hook' | 'captions' | 'scenes';
      if (!instruction || !['hook', 'captions', 'scenes'].includes(affectedPart)) {
        res.status(400).json({ error: 'Provide a one-sentence instruction and affectedPart (hook, captions, or scenes).' });
        return;
      }
      const editBlock = reelContentEditBlock(ws.reelRuns[runIdx].approvalStatus);
      if (editBlock) {
        res.status(409).json({ error: editBlock });
        return;
      }
      const fingerprintBeforeEdit = reelRunApprovalFingerprint(ws.reelRuns[runIdx]);

      const daySpentUsd = computeWorkspaceDaySpendUsd(ws);
      const monthSpentUsd = computeWorkspaceMonthSpendUsd(ws);
      const cap = checkCostLimits({
        spentTodayUsd: daySpentUsd,
        spentThisMonthUsd: monthSpentUsd,
        currentRunSpentUsd: ws.reelRuns[runIdx].totalCostUsd,
        estimatedNextStepUsd: 0.01,
        limits: ws.costLimits,
      });
      if (!cap.allowed) {
        res.status(402).json({ error: cap.reason });
        return;
      }

      const { updatedRun, stageCost } = await applyOneSentenceTargetedEdit({
        workspace: ws,
        run: ws.reelRuns[runIdx],
        affectedPart,
        instruction,
      });

      ws.reelRuns[runIdx] = updatedRun;
      resetRunApprovalIfContentChanged(ws, updatedRun, fingerprintBeforeEdit, 'a targeted edit');
      appendAuditEvent(ws, {
        stage: `Targeted Edit (${affectedPart})`,
        action: `Redid only "${affectedPart}" on "${updatedRun.title}" (v${updatedRun.versions.length} saved; prior version kept)`,
        why: instruction,
        evidence: `Cost: $${stageCost.costUsd.toFixed(4)} · ${stageCost.durationMs ?? 0}ms`,
        model: stageCost.model,
        costUsd: stageCost.costUsd,
        costInr: stageCost.costInr,
      });
      saveCreatorWorkspace(ws);
      res.json({ run: updatedRun, workspace: ws });
    } catch (err) {
      if (err instanceof PipelineStageError) {
        const status = [400, 402, 403, 404, 429, 502, 503, 504].includes(err.httpStatus)
          ? err.httpStatus
          : 500;
        res.status(status).json({
          error: err.message,
          stage: err.stage,
          model: err.model,
          statusCode: status,
          code: err.code,
          retryAfterSec: err.retryAfterSec,
        });
        return;
      }
      sendPlainError(res, 500, err, 'Targeted edit failed');
    }
  });

  app.post('/api/creators/:id/reels/:runId/restore-version', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }
      const versionNum = Number(req.body?.version);
      const snap = run.versions.find((v) => v.version === versionNum);
      if (!snap) {
        res.status(404).json({ error: 'Version not found.' });
        return;
      }
      const restoreBlock = reelContentEditBlock(run.approvalStatus);
      if (restoreBlock) {
        res.status(409).json({ error: restoreBlock });
        return;
      }
      const fingerprintBeforeRestore = reelRunApprovalFingerprint(run);
      run.title = snap.title;
      run.hook = snap.hook;
      run.caption = snap.caption;
      run.captionOptions = snap.captionOptions;
      run.scenes = snap.scenes;
      run.hookScore = computeHookScore({
        hook: run.hook,
        scenes: run.scenes,
        audioWavBase64: run.audioWavBase64,
        eyesAndEars: run.eyesAndEars,
      });
      run.retentionRead = computeRetentionRead(run.scenes, run.hookScore);
      run.thumbnailOptions = buildThumbnailOptionsBlueprint({
        hook: run.hook,
        scenes: run.scenes,
        eyesAndEars: run.eyesAndEars,
      });
      run.selectedThumbnailId = undefined;
      if (run.grounding?.factsNotSearchVerified) {
        const claimFields = [
          { where: 'hook', text: run.hook },
          { where: 'post caption', text: run.caption },
          ...run.scenes.flatMap((s) => [
            { where: `scene ${s.sceneNumber} voice`, text: s.voiceoverLine },
            { where: `scene ${s.sceneNumber} on-screen`, text: s.onScreenCaption },
          ]),
        ];
        // Batch41 defence-in-depth: strict scanner (Indic/Hindi
        // figures) when fields are clean; owner scanner otherwise.
        const strictClaims = strictScanUnverifiedClaims(claimFields);
        run.unverifiedClaims = strictClaims.verdict !== 'block' && strictClaims.value
          ? strictClaims.value.claims
          : scanUnverifiedClaims(claimFields);
      }
      run.coherenceLint = relintRun(run, ws.materials);
      run.scenes = run.scenes.map((sc) => ({
        ...sc,
        coherenceLint: run.coherenceLint?.scenes.find((l) => l.sceneNumber === sc.sceneNumber),
      }));
      run.scriptAudit = refreshScriptAudit(run);
      resetRunApprovalIfContentChanged(ws, run, fingerprintBeforeRestore, 'a version restore');
      appendAuditEvent(ws, {
        stage: 'Version Restore',
        action: `Restored v${snap.version} on "${run.title}"`,
        why: 'Creator reverted a targeted change.',
        evidence: `Snapshot from ${snap.savedAt}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ run, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Restore failed');
    }
  });


  // v3 timeline editor: trim / split / move / caption timing, persisted
  // with version snapshot + lint recompute + approval reset.
  app.post('/api/creators/:id/reels/:runId/timeline-edit', (req, res) => {
    try {
      const ctx = loadRunForEdit(req, res);
      if (!ctx) return;
      const { ws, run } = ctx;
      const op = req.body?.op as TimelineOp | undefined;
      if (!op || !['trim', 'split', 'move', 'caption_timing', 'caption_text', 'beat_recut'].includes(op.type)) {
        res.status(400).json({ error: 'Provide op: trim, split, move, caption_timing, caption_text or beat_recut.' });
        return;
      }
      const result = applyTimelineOp(run.scenes, op);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      applyDeterministicRunEdit(ws, run, result.summary ?? 'Timeline edit', 'scenes', () => {
        run.scenes = result.scenes;
      });
      saveCreatorWorkspace(ws);
      res.json({ run, workspace: ws, summary: result.summary });
    } catch (err) {
      sendPlainError(res, 500, err, 'Timeline edit failed');
    }
  });

  // Batch 35: seam plan preview for the TimelineEditorPanel approval
  // surface. Read-only: recomputed from the saved scenes, approved
  // is never accepted here, nothing is saved or spliced. The human
  // sees every seam, disclosure and unavailable reason, optionally
  // picks cover assets for needs_cover seams (licence shown, never
  // upgraded), then approves with the returned fingerprint — that
  // approval rides the render request and is re-validated there.
  app.post('/api/creators/:id/reels/:runId/seam-plan', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }
      // Same voice-track premise serverRender uses for J/L seams.
      const hasVoiceTrack = Boolean(run.audioWavBase64 && run.audioWavBase64.length > 80);
      const plan = planSeamRenderApply({
        scenes: seamScenesForRun(run),
        approved: false,
        hasVoiceTrack,
        coverAssetIds: parseSeamCoverAssetIds(req.body?.coverAssetIds),
      });
      const coverCandidates = (ws.materials ?? [])
        .filter((m) => m.mediaUrl && (m.mediaKind === 'video' || m.mediaKind === 'image'))
        .slice(0, 50)
        .map((m) => ({
          id: m.id,
          title: m.title,
          mediaKind: m.mediaKind,
          licence: m.licence,
          commercialAllowed: m.commercialAllowed,
        }));
      res.json({ ...plan, hasVoiceTrack, coverCandidates });
    } catch (err) {
      sendPlainError(res, 500, err, 'Seam plan failed');
    }
  });

  // Batch 36: quality-plan preview wiring the batch35 options
  // (first-3s stake echo, originality second use, creator
  // micro-takes, sound-off ladder, voice-duck rehearsal) into the
  // review surface. Read-only and advisory: recomputed from the
  // saved run, nothing saved, approval untouched, no provider
  // call, nothing published. Prior hooks come from this creator's
  // other runs; the BGM licence is resolved verbatim from the
  // workspace materials record (absent = unknown, never cleared).
  // Caller may supply secondUseText / recordedTakes metadata;
  // corrupt values block their section, never 500.
  app.post('/api/creators/:id/reels/:runId/quality-plan', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }
      const priorHooks = ws.reelRuns
        .filter((r) => r.id !== run.id && typeof r.hook === 'string' && r.hook.trim())
        .slice(0, 200)
        .map((r) => r.hook);
      const musicAssetId = run.licensedMusicAssetId ?? run.musicTrack?.assetId;
      const musicMaterial = musicAssetId
        ? (ws.materials ?? []).find((m) => m.id === musicAssetId)
        : undefined;
      const plan = planBatch36QualityForRun(run, {
        priorHooks,
        secondUseText: req.body?.secondUseText,
        recordedTakes: req.body?.recordedTakes,
        bgmLicence: musicMaterial
          ? { licenceNote: musicMaterial.licence, commercialAllowed: musicMaterial.commercialAllowed }
          : run.musicTrack?.licence
            ? { licenceNote: run.musicTrack.licence }
            : {},
      });
      // Batch 38 worker D: five more dry advisory options
      // (comment cold open, two-number tension, silent poster,
      // dual-track captions, end-card loop-back) as an additive
      // field — existing plan shape unchanged. Caller may supply
      // batch38 inputs; absent/corrupt values block their section,
      // never 500. Stake = persisted buyerDetail only, licence
      // verbatim, approval untouched, 0 provider calls.
      const batch38 = planBatch38QualityForRun(
        run,
        req.body?.batch38 && typeof req.body.batch38 === 'object' ? req.body.batch38 : {},
      );
      // Batch 39: the four batch38 hunt options (silent receipt
      // zoom, objection caption first, two-hand demo loop,
      // quiet-then-normal voice) as a further additive field —
      // existing plan/batch38 shape unchanged. Caller may supply
      // batch39 inputs; absent/corrupt values block their section,
      // never 500. Stake = persisted buyerDetail only, licence
      // verbatim, approval untouched, 0 provider calls.
      const batch39 = planBatch39QualityForRun(
        run,
        req.body?.batch39 && typeof req.body.batch39 === 'object' ? req.body.batch39 : {},
      );
      // Batch 40: the four batch39 hunt options (receipt read
      // aloud, hand-count checklist, one object one claim,
      // before-you-pay pause) as a further additive field —
      // existing plan/batch38/batch39 shape unchanged. Caller may
      // supply batch40 inputs; absent/corrupt values block their
      // section, never 500. Stake = persisted buyerDetail only,
      // licence verbatim, approval untouched, 0 provider calls.
      const batch40 = planBatch40QualityForRun(
        run,
        req.body?.batch40 && typeof req.body.batch40 === 'object' ? req.body.batch40 : {},
      );
      // Batch 41: the four batch40 hunt options (price-tag cover
      // reveal, shelf scan three seconds, paper answer fold-open,
      // doorstep one-step demo) as a further additive field —
      // existing plan/batch38/batch39/batch40 shape unchanged.
      // Caller may supply batch41 inputs; absent/corrupt values
      // block their section, never 500. Stake = persisted
      // buyerDetail only, licence verbatim, approval untouched,
      // 0 provider calls.
      const batch41 = planBatch41QualityForRun(
        run,
        req.body?.batch41 && typeof req.body.batch41 === 'object' ? req.body.batch41 : {},
      );
      // Batch 42: the four batch41 hunt options (ledger page-turn
      // proof, queue token number call, repair bench before/after
      // hands, menu board point-and-read) as a further additive
      // field — existing plan/batch38-41 shape unchanged. Caller
      // may supply batch42 inputs; absent/corrupt values block
      // their section, never 500. Stake = persisted buyerDetail
      // only, licence verbatim, approval untouched, 0 provider calls.
      const batch42 = planBatch42QualityForRun(
        run,
        req.body?.batch42 && typeof req.body.batch42 === 'object' ? req.body.batch42 : {},
      );
      // Batch 43: counter-bell/key-lock/notebook/tap-water options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch43 = planBatch43QualityForRun(
        run,
        req.body?.batch43 && typeof req.body.batch43 === 'object' ? req.body.batch43 : {},
      );
      // Batch 44: scale/umbrella/chalk-board/zip-bag options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch44 = planBatch44QualityForRun(
        run,
        req.body?.batch44 && typeof req.body.batch44 === 'object' ? req.body.batch44 : {},
      );
      // Batch 45: tape/padlock/kettle/curtain options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch45 = planBatch45QualityForRun(
        run,
        req.body?.batch45 && typeof req.body.batch45 === 'object' ? req.body.batch45 : {},
      );
      // Batch 46: mirror/shoe-lace/book-page/plant-water options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch46 = planBatch46QualityForRun(
        run,
        req.body?.batch46 && typeof req.body.batch46 === 'object' ? req.body.batch46 : {},
      );
      // Batch 47: desk-lamp/notebook/mug/backpack options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch47 = planBatch47QualityForRun(
        run,
        req.body?.batch47 && typeof req.body.batch47 === 'object' ? req.body.batch47 : {},
      );
      // Batch 48: key-door/umbrella/clock/shutter options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch48 = planBatch48QualityForRun(
        run,
        req.body?.batch48 && typeof req.body.batch48 === 'object' ? req.body.batch48 : {},
      );
      // Batch 49: receipt/gate/photo-print/fridge options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch49 = planBatch49QualityForRun(
        run,
        req.body?.batch49 && typeof req.body.batch49 === 'object' ? req.body.batch49 : {},
      );
      // Batch 50: envelope/drawer/blind/toolbox options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch50 = planBatch50QualityForRun(
        run,
        req.body?.batch50 && typeof req.body.batch50 === 'object' ? req.body.batch50 : {},
      );
      // Batch 51: locket/curtain/zipper/book options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch51 = planBatch51QualityForRun(
        run,
        req.body?.batch51 && typeof req.body.batch51 === 'object' ? req.body.batch51 : {},
      );
      // Batch 52: envelope/kettle/umbrella/drawer options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch52 = planBatch52QualityForRun(
        run,
        req.body?.batch52 && typeof req.body.batch52 === 'object' ? req.body.batch52 : {},
      );
      // Batch 53: jar/blind/suitcase/cabinet options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch53 = planBatch53QualityForRun(
        run,
        req.body?.batch53 && typeof req.body.batch53 === 'object' ? req.body.batch53 : {},
      );
      // Batch 54: toolbox/curtain/lunchbox/garage options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch54 = planBatch54QualityForRun(
        run,
        req.body?.batch54 && typeof req.body.batch54 === 'object' ? req.body.batch54 : {},
      );
      // Batch 55: microwave/tent/vinyl/aquarium options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch55 = planBatch55QualityForRun(
        run,
        req.body?.batch55 && typeof req.body.batch55 === 'object' ? req.body.batch55 : {},
      );
      // Batch 56: kettle/umbrella/typewriter/greenhouse options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch56 = planBatch56QualityForRun(
        run,
        req.body?.batch56 && typeof req.body.batch56 === 'object' ? req.body.batch56 : {},
      );
      // Batch 57: toaster/bathtub/bookshelf/piano options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch57 = planBatch57QualityForRun(
        run,
        req.body?.batch57 && typeof req.body.batch57 === 'object' ? req.body.batch57 : {},
      );
      // Batch 58: fridge/shower/record-sleeve/mailbox options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch58 = planBatch58QualityForRun(
        run,
        req.body?.batch58 && typeof req.body.batch58 === 'object' ? req.body.batch58 : {},
      );
      // Batch 59: elevator/escalator/velcro/drawbridge options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch59 = planBatch59QualityForRun(
        run,
        req.body?.batch59 && typeof req.body.batch59 === 'object' ? req.body.batch59 : {},
      );
      // Batch 60: washing-machine/umbrella/toolbox/greenhouse options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch60 = planBatch60QualityForRun(
        run,
        req.body?.batch60 && typeof req.body.batch60 === 'object' ? req.body.batch60 : {},
      );
      // Batch 61: postbox/caravan/kiln/projector options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch61 = planBatch61QualityForRun(
        run,
        req.body?.batch61 && typeof req.body.batch61 === 'object' ? req.body.batch61 : {},
      );
      // Batch 62: tidepool/windmill/observatory/canal-lock options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch62 = planBatch62QualityForRun(
        run,
        req.body?.batch62 && typeof req.body.batch62 === 'object' ? req.body.batch62 : {},
      );
      // Batch 63: lighthouse/sourdough/violin/greenhouse options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch63 = planBatch63QualityForRun(
        run,
        req.body?.batch63 && typeof req.body.batch63 === 'object' ? req.body.batch63 : {},
      );
      // Batch 64: tide-chart/marionette/seed-tray/ferris-wheel options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch64 = planBatch64QualityForRun(
        run,
        req.body?.batch64 && typeof req.body.batch64 === 'object' ? req.body.batch64 : {},
      );
      // Batch 65: harbour-crane/theatre-fly-tower/apiary/glacier options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch65 = planBatch65QualityForRun(
        run,
        req.body?.batch65 && typeof req.body.batch65 === 'object' ? req.body.batch65 : {},
      );
      // Batch 66: sundial/tide-mill/balloon/waterwheel options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch66 = planBatch66QualityForRun(
        run,
        req.body?.batch66 && typeof req.body.batch66 === 'object' ? req.body.batch66 : {},
      );
      // Batch 67: lighthouse/ferris-wheel/drawbridge/tidepool options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch67 = planBatch67QualityForRun(
        run,
        req.body?.batch67 && typeof req.body.batch67 === 'object' ? req.body.batch67 : {},
      );
      // Batch 68: carousel/clock/loom/pottery options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch68 = planBatch68QualityForRun(
        run,
        req.body?.batch68 && typeof req.body.batch68 === 'object' ? req.body.batch68 : {},
      );
      // Batch 69: windmill/sourdough/tide-pool/metronome options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch69 = planBatch69QualityForRun(
        run,
        req.body?.batch69 && typeof req.body.batch69 === 'object' ? req.body.batch69 : {},
      );
      // Batch 70: cable-car/drawbridge-drop/escalator/folding-bicycle options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch70 = planBatch70QualityForRun(
        run,
        req.body?.batch70 && typeof req.body.batch70 === 'object' ? req.body.batch70 : {},
      );
      // Batch 71: revolving-door/elevator/garage-door/accordion options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch71 = planBatch71QualityForRun(
        run,
        req.body?.batch71 && typeof req.body.batch71 === 'object' ? req.body.batch71 : {},
      );
      // Batch 72: portcullis/turnstile/trapdoor/harbour-lock options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch72 = planBatch72QualityForRun(
        run,
        req.body?.batch72 && typeof req.body.batch72 === 'object' ? req.body.batch72 : {},
      );
      // Batch 73: drawbridge/funicular/aqueduct/lighthouse options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch73 = planBatch73QualityForRun(
        run,
        req.body?.batch73 && typeof req.body.batch73 === 'object' ? req.body.batch73 : {},
      );
      // Batch 74: canal-lock/observatory/tidepool/granary options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch74 = planBatch74QualityForRun(
        run,
        req.body?.batch74 && typeof req.body.batch74 === 'object' ? req.body.batch74 : {},
      );
      // Batch 75: windmill/greenhouse/iceberg/pottery options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch75 = planBatch75QualityForRun(
        run,
        req.body?.batch75 && typeof req.body.batch75 === 'object' ? req.body.batch75 : {},
      );
      // Batch 76: salt-pan/bamboo/stepwell/mangrove options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch76 = planBatch76QualityForRun(
        run,
        req.body?.batch76 && typeof req.body.batch76 === 'object' ? req.body.batch76 : {},
      );
      // Batch 77: desert/coral/bog/mycelium options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch77 = planBatch77QualityForRun(
        run,
        req.body?.batch77 && typeof req.body.batch77 === 'object' ? req.body.batch77 : {},
      );
      // Batch 78: kelp/glacier/firefly/basalt options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch78 = planBatch78QualityForRun(
        run,
        req.body?.batch78 && typeof req.body.batch78 === 'object' ? req.body.batch78 : {},
      );
      // Batch 79: monsoon/baobab/ice-cave/dune options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch79 = planBatch79QualityForRun(
        run,
        req.body?.batch79 && typeof req.body.batch79 === 'object' ? req.body.batch79 : {},
      );
      // Batch 80: kelp/salt-flat/glacier/canyon options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch80 = planBatch80QualityForRun(
        run,
        req.body?.batch80 && typeof req.body.batch80 === 'object' ? req.body.batch80 : {},
      );
      // Batch 81: otter/heron/willow/fern options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch81 = planBatch81QualityForRun(
        run,
        req.body?.batch81 && typeof req.body.batch81 === 'object' ? req.body.batch81 : {},
      );
      // Batch 82: mangrove/glacier/lichen/coral options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch82 = planBatch82QualityForRun(
        run,
        req.body?.batch82 && typeof req.body.batch82 === 'object' ? req.body.batch82 : {},
      );
      // Batch 83: seagrass/waterfall/moss/anemone options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch83 = planBatch83QualityForRun(
        run,
        req.body?.batch83 && typeof req.body.batch83 === 'object' ? req.body.batch83 : {},
      );
      // Batch 84: puffin/redwood/foxglove/snowmelt options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch84 = planBatch84QualityForRun(
        run,
        req.body?.batch84 && typeof req.body.batch84 === 'object' ? req.body.batch84 : {},
      );
      // Batch 85: badger/lynx/orchid/cave-swift options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch85 = planBatch85QualityForRun(
        run,
        req.body?.batch85 && typeof req.body.batch85 === 'object' ? req.body.batch85 : {},
      );
      // Batch 86: axolotl/quokka/narwhal/pangolin options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch86 = planBatch86QualityForRun(
        run,
        req.body?.batch86 && typeof req.body.batch86 === 'object' ? req.body.batch86 : {},
      );
      // Batch 87: firefly/monsoon/osprey/birch options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch87 = planBatch87QualityForRun(
        run,
        req.body?.batch87 && typeof req.body.batch87 === 'object' ? req.body.batch87 : {},
      );
      // Batch 88: kingfisher/snowdrop/tidepool/pinecone options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch88 = planBatch88QualityForRun(
        run,
        req.body?.batch88 && typeof req.body.batch88 === 'object' ? req.body.batch88 : {},
      );
      // Batch 89: otter/baobab/hornbill/marmot options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch89 = planBatch89QualityForRun(
        run,
        req.body?.batch89 && typeof req.body.batch89 === 'object' ? req.body.batch89 : {},
      );
      // Batch 90: fennec/okapi/kakapo/saiga options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch90 = planBatch90QualityForRun(
        run,
        req.body?.batch90 && typeof req.body.batch90 === 'object' ? req.body.batch90 : {},
      );
      // Batch 91: tarsier/ocelot/kinkajou/serval options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch91 = planBatch91QualityForRun(
        run,
        req.body?.batch91 && typeof req.body.batch91 === 'object' ? req.body.batch91 : {},
      );
      // Batch 92: quokka/pangolin/narwhal/echidna options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch92 = planBatch92QualityForRun(
        run,
        req.body?.batch92 && typeof req.body.batch92 === 'object' ? req.body.batch92 : {},
      );
      // Batch 93: meerkat/caracal/binturong/aardvark options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch93 = planBatch93QualityForRun(
        run,
        req.body?.batch93 && typeof req.body.batch93 === 'object' ? req.body.batch93 : {},
      );
      // Batch 94: pangolin/okapi/fossa/echidna options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch94 = planBatch94QualityForRun(
        run,
        req.body?.batch94 && typeof req.body.batch94 === 'object' ? req.body.batch94 : {},
      );
      // Batch 95: numbat/quoll/bilby/bandicoot options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch95 = planBatch95QualityForRun(
        run,
        req.body?.batch95 && typeof req.body.batch95 === 'object' ? req.body.batch95 : {},
      );
      // Batch 96: wombat/platypus/sugar-glider/thorny-devil options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch96 = planBatch96QualityForRun(
        run,
        req.body?.batch96 && typeof req.body.batch96 === 'object' ? req.body.batch96 : {},
      );
      // Batch 97: aye-aye/manatee/pika/dugong options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch97 = planBatch97QualityForRun(
        run,
        req.body?.batch97 && typeof req.body.batch97 === 'object' ? req.body.batch97 : {},
      );
      // Batch 98: saola/vaquita/markhor/solenodon options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch98 = planBatch98QualityForRun(
        run,
        req.body?.batch98 && typeof req.body.batch98 === 'object' ? req.body.batch98 : {},
      );
      // Batch 99: indri/sifaka/takahe/hoatzin options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch99 = planBatch99QualityForRun(
        run,
        req.body?.batch99 && typeof req.body.batch99 === 'object' ? req.body.batch99 : {},
      );
      // Batch 100: jerboa/fossa/kagu/chevrotain options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch100 = planBatch100QualityForRun(
        run,
        req.body?.batch100 && typeof req.body.batch100 === 'object' ? req.body.batch100 : {},
      );
      // Batch 101: axolotl/quetzal/binturong/kiwi options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch101 = planBatch101QualityForRun(
        run,
        req.body?.batch101 && typeof req.body.batch101 === 'object' ? req.body.batch101 : {},
      );
      // Batch 102: margay/tamandua/olm/cacomixtle options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch102 = planBatch102QualityForRun(
        run,
        req.body?.batch102 && typeof req.body.batch102 === 'object' ? req.body.batch102 : {},
      );
      // Batch 103: tarsier/galago/loris/ayeaye options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch103 = planBatch103QualityForRun(
        run,
        req.body?.batch103 && typeof req.body.batch103 === 'object' ? req.body.batch103 : {},
      );
      // Batch 104: onager/pudu/serow/gerenuk options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch104 = planBatch104QualityForRun(
        run,
        req.body?.batch104 && typeof req.body.batch104 === 'object' ? req.body.batch104 : {},
      );
      // Batch 105: dikdik/klipspringer/sitatunga/springbok options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch105 = planBatch105QualityForRun(
        run,
        req.body?.batch105 && typeof req.body.batch105 === 'object' ? req.body.batch105 : {},
      );
      // Batch 106: gharial/proboscis/babirusa/anoa options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch106 = planBatch106QualityForRun(
        run,
        req.body?.batch106 && typeof req.body.batch106 === 'object' ? req.body.batch106 : {},
      );
      // Batch 107: markhor/saola/vaquita/kakapo options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch107 = planBatch107QualityForRun(
        run,
        req.body?.batch107 && typeof req.body.batch107 === 'object' ? req.body.batch107 : {},
      );
      // Batch 108: fossa/bilby/bandicoot/wombat options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch108 = planBatch108QualityForRun(
        run,
        req.body?.batch108 && typeof req.body.batch108 === 'object' ? req.body.batch108 : {},
      );
      // Batch 109: tenrec/desman/hirola/dibbler options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch109 = planBatch109QualityForRun(
        run,
        req.body?.batch109 && typeof req.body.batch109 === 'object' ? req.body.batch109 : {},
      );
      // Batch 110: oncilla/kodkod/colocolo/bay cat options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch110 = planBatch110QualityForRun(
        run,
        req.body?.batch110 && typeof req.body.batch110 === 'object' ? req.body.batch110 : {},
      );
      // Batch 111: jaguarundi/pampas cat/geoffroy cat/rusty-spotted cat options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch111 = planBatch111QualityForRun(
        run,
        req.body?.batch111 && typeof req.body.batch111 === 'object' ? req.body.batch111 : {},
      );
      // Batch 112: fishing cat/marbled cat/flat-headed cat/andean cat options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch112 = planBatch112QualityForRun(
        run,
        req.body?.batch112 && typeof req.body.batch112 === 'object' ? req.body.batch112 : {},
      );
      // Batch 113: clouded leopard/sunda clouded leopard/asian golden cat/chinese mountain cat options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch113 = planBatch113QualityForRun(
        run,
        req.body?.batch113 && typeof req.body.batch113 === 'object' ? req.body.batch113 : {},
      );
      // Batch 114: snow leopard/pallas cat/sand cat/black-footed cat options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch114 = planBatch114QualityForRun(
        run,
        req.body?.batch114 && typeof req.body.batch114 === 'object' ? req.body.batch114 : {},
      );
      // Batch 115: zorilla/grison/tayra/olinguito options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch115 = planBatch115QualityForRun(
        run,
        req.body?.batch115 && typeof req.body.batch115 === 'object' ? req.body.batch115 : {},
      );
      // Batch 116: civet/genet/hyrax/viscacha options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch116 = planBatch116QualityForRun(
        run,
        req.body?.batch116 && typeof req.body.batch116 === 'object' ? req.body.batch116 : {},
      );
      // Batch 117: aardwolf/potoroo/armadillo/coati options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch117 = planBatch117QualityForRun(
        run,
        req.body?.batch117 && typeof req.body.batch117 === 'object' ? req.body.batch117 : {},
      );
      // Batch 118: quenda/malleefowl/lyrebird/honey-possum options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch118 = planBatch118QualityForRun(
        run,
        req.body?.batch118 && typeof req.body.batch118 === 'object' ? req.body.batch118 : {},
      );
      // Batch 119: numbat/quoll/sugar-glider/thorny-devil options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch119 = planBatch119QualityForRun(
        run,
        req.body?.batch119 && typeof req.body.batch119 === 'object' ? req.body.batch119 : {},
      );
      // Batch 120: dhole/indri/jerboa/lechwe options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch120 = planBatch120QualityForRun(
        run,
        req.body?.batch120 && typeof req.body.batch120 === 'object' ? req.body.batch120 : {},
      );
      // Batch 121: potto/dunnart/wallaby/bettong options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch121 = planBatch121QualityForRun(
        run,
        req.body?.batch121 && typeof req.body.batch121 === 'object' ? req.body.batch121 : {},
      );
      // Batch 122: pademelon/cuscus/antechinus/planigale options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch122 = planBatch122QualityForRun(
        run,
        req.body?.batch122 && typeof req.body.batch122 === 'object' ? req.body.batch122 : {},
      );
      // Batch 123: chevrotain/echidna/platypus/aardvark options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch123 = planBatch123QualityForRun(
        run,
        req.body?.batch123 && typeof req.body.batch123 === 'object' ? req.body.batch123 : {},
      );
      // Batch 124: tuatara/noolbenger/woylie/bettong options,
      // additive field; absent/corrupt blocks section, never 500.
      const batch124 = planBatch124QualityForRun(
        run,
        req.body?.batch124 && typeof req.body.batch124 === 'object' ? req.body.batch124 : {},
      );
      const savedInstagram = planSavedInstagramQualityForRun(
        run,
        req.body?.savedInstagram && typeof req.body.savedInstagram === 'object' ? req.body.savedInstagram : {},
      );
      res.json({ ...plan, savedInstagram, batch38, batch39, batch40, batch41, batch42, batch43, batch44, batch45, batch46, batch47, batch48, batch49, batch50, batch51, batch52, batch53, batch54, batch55, batch56, batch57, batch58, batch59, batch60, batch61, batch62, batch63, batch64, batch65, batch66, batch67, batch68, batch69, batch70, batch71, batch72, batch73, batch74, batch75, batch76, batch77, batch78, batch79, batch80, batch81, batch82, batch83, batch84, batch85, batch86, batch87, batch88, batch89, batch90, batch91, batch92, batch93, batch94, batch95, batch96, batch97, batch98, batch99, batch100, batch101, batch102, batch103, batch104, batch105, batch106, batch107, batch108, batch109, batch110, batch111, batch112, batch113, batch114, batch115, batch116, batch117, batch118, batch119, batch120, batch121, batch122, batch123, batch124 });
    } catch (err) {
      sendPlainError(res, 500, err, 'Quality plan failed');
    }
  });

  // v3 hook variants: creator picks a template (or own words). No provider.
  app.post('/api/creators/:id/reels/:runId/hook-select', (req, res) => {
    try {
      const ctx = loadRunForEdit(req, res);
      if (!ctx) return;
      const { ws, run } = ctx;
      const hook = String(req.body?.hook ?? '').trim().slice(0, 140);
      if (!hook) {
        res.status(400).json({ error: 'Provide the hook text to use.' });
        return;
      }
      if (hook === run.hook) {
        res.status(400).json({ error: 'That is already the hook.' });
        return;
      }
      applyDeterministicRunEdit(ws, run, 'Hook changed', 'hook', () => {
        run.hook = hook;
        if (run.scenes.length > 0) {
          run.scenes = run.scenes.map((sc, i) => (i === 0 ? { ...sc, onScreenCaption: hook } : sc));
        }
      });
      saveCreatorWorkspace(ws);
      res.json({ run, workspace: ws, summary: 'Hook updated' });
    } catch (err) {
      sendPlainError(res, 500, err, 'Hook update failed');
    }
  });

  // v4 hook variants: provider-written when a provider is configured,
  // labelled templates otherwise (keyless / provider failure). Explicit
  // creator click only — this can spend provider quota, so it never runs
  // on page load. Nothing is saved; picking a hook goes via hook-select.
  app.post('/api/creators/:id/reels/:runId/hook-variants', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      if (ws.systemPaused) {
        res.status(423).json({ error: 'System is PAUSED. Resume before asking a provider for hooks.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }
      const result = await generateHookVariants({
        hook: run.hook,
        title: run.title,
        topic: typeof req.body?.topic === 'string' ? req.body.topic.slice(0, 240) : undefined,
        // Batch 38: figures bind to the persisted creator-supplied
        // buyerDetail (stake ledger) only — never to the generated
        // hook/title/topic, and never invented by the provider.
        buyerDetail: typeof run.buyerDetail === 'string' ? run.buyerDetail : undefined,
        // Batch 9: rapid-list runs keep the <=28-char hook title cap.
        maxTitleChars: run.rapidList ? 28 : undefined,
      });
      res.json(result);
    } catch (err) {
      sendPlainError(res, 500, err, 'Hook variants failed');
    }
  });

  // v3 critique repair: one-click deterministic fix, recomputed server-side
  // from the current draft (client cannot invent a fix), then re-checks run.
  app.post('/api/creators/:id/reels/:runId/critique-fix', (req, res) => {
    try {
      const ctx = loadRunForEdit(req, res);
      if (!ctx) return;
      const { ws, run } = ctx;
      const issueId = String(req.body?.issueId ?? '');
      const issue = critiqueIssues(run).find((i) => i.id === issueId);
      if (!issue) {
        res.status(404).json({ error: 'That issue is no longer present — checks were re-run. Refresh the list.' });
        return;
      }
      if (!issue.fix) {
        res.status(400).json({ error: 'No automatic fix exists for this issue; it needs a human edit or rework.' });
        return;
      }
      if (issue.fix.op) {
        const result = applyTimelineOp(run.scenes, issue.fix.op);
        if (!result.ok) {
          res.status(400).json({ error: result.error });
          return;
        }
        applyDeterministicRunEdit(ws, run, `Critique fix: ${issue.fix.label}`, 'scenes', () => {
          run.scenes = result.scenes;
        });
      } else if (issue.fix.hookText) {
        const hookText = issue.fix.hookText;
        applyDeterministicRunEdit(ws, run, `Critique fix: ${issue.fix.label}`, 'hook', () => {
          run.hook = hookText;
          if (run.scenes.length > 0) {
            run.scenes = run.scenes.map((sc, i) => (i === 0 ? { ...sc, onScreenCaption: hookText } : sc));
          }
        });
      }
      saveCreatorWorkspace(ws);
      res.json({ run, workspace: ws, summary: issue.fix.label, issues: critiqueIssues(run) });
    } catch (err) {
      sendPlainError(res, 500, err, 'Critique fix failed');
    }
  });

  app.post('/api/creators/:id/reels/:runId/decision', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }

      const action = req.body?.action as 'approve' | 'reject';
      const editedCaption = typeof req.body?.editedCaption === 'string' ? req.body.editedCaption.trim() : undefined;
      const selectedCaptionId = typeof req.body?.selectedCaptionId === 'string' ? req.body.selectedCaptionId : undefined;
      const approvalNote = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 400) : undefined;

      if (action !== 'approve' && action !== 'reject') {
        res.status(400).json({ error: 'Action must be "approve" or "reject".' });
        return;
      }
      const transition = decideReelRunDecision(run.approvalStatus, action);
      if (!transition.ok) {
        res.status(409).json({ error: transition.error });
        return;
      }

      if (action === 'approve') {
        // Batch 35: unknown/cloned voice refuses approval itself, in
        // personal mode too — batch 34 only surfaced releaseBlocked
        // in the export pack while this gate waved it through.
        const voiceBlockReason = voiceBlockedGateReason(run as Parameters<typeof voiceBlockedGateReason>[0]);
        if (voiceBlockReason) {
          res.status(409).json({ error: voiceBlockReason, code: 'VOICE_BLOCKED' });
          return;
        }
        // 20 Dec panel fix: voice bound to a different script than
        // the scenes (or unbound human audio) refuses approval in
        // personal mode too -- a wrong-script voice is an honesty
        // failure, not a taste gate the owner can waive.
        const bindingBlockReason = voiceScriptBindingBlockReason(run);
        if (bindingBlockReason) {
          res.status(409).json({ error: bindingBlockReason, code: 'VOICE_SCRIPT_MISMATCH' });
          return;
        }
        const check = canApproveReel(run);
        const personal = serverMode(req, ws.id) === 'personal';
        // Batch 17: catastrophic failure-floor failure is a hard
        // block even in personal mode — no silent holes approved.
        const hardBlock =
          run.decision === 'nothing_worth_making' ||
          run.approvalStatus === 'stopped_cost_limit' ||
          (run.failureFloor?.catastrophic.length ?? 0) > 0 ||
          // Batch 28: corrupt critique scores / scene durations /
          // persisted visual measurements block even in personal
          // mode — integrity failure, not a taste gate.
          batch28ApprovalBlockReason(run) !== null ||
          // Batch 29: batch-28 audit hard blocks (timeline
          // corruption, licence flag tamper, corrupt WAV header /
          // filter plan / measurements) block even in personal
          // mode; licence-status/quality blocks warn personal.
          batch29HardBlockReason(run) !== null ||
          // Batch 30: corrupt night-luminance samples block even in
          // personal mode; glare/ducking quality blocks warn personal.
          batch30HardBlockReason(run) !== null;
        if (!check.allowed && !(personal && !hardBlock)) {
          res.status(400).json({ error: check.reason });
          return;
        }
        // Batch 27 safety audit: corrupt approvable content (NaN scene
        // duration, Infinity timing, ...) must never be bound by a
        // fresh v2 approval — even in personal mode.
        const approvalSafety = reelRunApprovalSafety(run);
        // Batch 39 defence in depth: strict guard re-audits the exact
        // bound content for fingerprint-invisible properties.
        const strictApproval = strictApprovalContentAudit(
          reelRunApprovalContent(run, 'reel_run_v2')
        );
        if (strictApproval.verdict === 'block') {
          res.status(409).json({
            error: `Approvable content is corrupt — approval is blocked until the record is repaired. ${strictApproval.reasons[0] ?? ''}`,
          });
          return;
        }
        if (approvalSafety.corruptPaths.length > 0) {
          res.status(409).json({
            error: `Approvable content is corrupt at ${approvalSafety.corruptPaths.join(', ')} — approval is blocked until the record is repaired.`,
          });
          return;
        }
        if (selectedCaptionId) {
          if (!run.captionOptions.some((c) => c.id === selectedCaptionId)) {
            res.status(400).json({ error: 'Selected caption does not exist on this reel.' });
            return;
          }
          run.selectedCaptionId = selectedCaptionId;
        }
        if (editedCaption && editedCaption !== run.caption) {
          const editId = `ve-${Date.now()}`;
          ws.voiceProfile.learnedEdits.unshift({
            id: editId,
            originalDraft: run.caption,
            creatorEdited: editedCaption,
            context: 'reel_script',
            loggedAt: new Date().toISOString(),
          });
          // Section 4 & 10: Ask before changing what the system believes the creator's voice is
          ws.voiceProfile.pendingProposals.unshift({
            id: `vp-prop-${Date.now()}`,
            createdAt: new Date().toISOString(),
            field: 'dos',
            proposedValue: `Mirror creator phrasing style: "${editedCaption.slice(0, 90)}"`,
            reason: `Learned from your caption edit on "${run.title}". Approve to add to Voice Rules, or reject to keep one-off.`,
            sourceEditId: editId,
            status: 'pending',
          });
          run.caption = editedCaption;
        }
        run.approvalStatus = 'approved_ready_to_post';
        run.approvedAt = new Date().toISOString();
        run.approvalNote = approvalNote;
        // Bind approval to the exact content approved (after any
        // caption edit above). Later edits withdraw this approval.
        run.approvedContentFingerprint = reelRunApprovalFingerprint(run);

        appendAuditEvent(ws, {
          stage: 'Creator Approval Gate',
          action: `Approved "${run.title}" for manual handover & posting`,
          why: 'Creator reviewed video, cover, captions, disclosure, and critique. Nothing auto-posted.',
          evidence: `Handover ready (video, cover PNG, caption, suggested time ${run.suggestedPostTimeIst}). Approval fingerprint ${run.approvedContentFingerprint}.`,
          costUsd: 0,
          costInr: 0,
        });
      } else if (action === 'reject') {
        const rejectionReason = approvalNote || 'Rejected during creator review.';
        run.approvalStatus = 'rejected_by_creator';
        run.approvalNote = rejectionReason;
        run.approvedAt = undefined;
        run.approvedContentFingerprint = undefined;
        appendAuditEvent(ws, {
          stage: 'Creator Approval Gate',
          action: `Rejected "${run.title}"`,
          why: rejectionReason,
          evidence: 'Logged without mutating voice profile automatically.',
          costUsd: 0,
          costInr: 0,
        });
      }

      saveCreatorWorkspace(ws);
      res.json({ run, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Decision update failed');
    }
  });

  // Re-verify every scene's recorded visual on disk, using the SAME check the
  // writer used (verifyAssetRecord). The player calls this instead of trusting
  // preload errors: a browser playback failure is not a disk failure, and the
  // old "failed to load on disk" warning was computed from preload events that
  // never checked the disk at all. Text-card scenes have no file by design.
  app.get('/api/creators/:id/runs/:runId/verify-visuals', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }
      const scenes = run.scenes.map((sc) => {
        if (sc.visualSourceType === 'text_card' || sc.fallbackRung === 'text_card') {
          return {
            sceneNumber: sc.sceneNumber,
            isTextCard: true,
            ok: true,
            reason: 'ok',
            line: `Scene ${sc.sceneNumber} · text card · no file to verify — caption is the scene.`,
          };
        }
        const asset = sc.visualAssetId
          ? ws.materials.find((m) => m.id === sc.visualAssetId)
          : undefined;
        const verification = verifyAssetRecord(
          ws.id,
          asset?.mediaUrl,
          asset?.mediaKind === 'image' ? 'image' : 'video'
        );
        return {
          sceneNumber: sc.sceneNumber,
          isTextCard: false,
          ok: verification.ok,
          reason: verification.reason,
          bytes: verification.bytes,
          decodeChecked: verification.decodeChecked,
          mediaUrl: asset?.mediaUrl,
          line: formatVerificationLine({
            sceneIndex: sc.sceneNumber,
            mediaType: asset?.mediaKind === 'image' ? 'image' : 'video',
            assetId: asset?.id ?? '',
            cachePath: asset?.mediaUrl ?? '(no recorded asset)',
            bytes: verification.bytes,
            sourceUrl: asset?.mediaUrl ?? '',
            pageUrl: asset?.sourcePageUrl ?? '',
            licence: asset?.licence ?? '',
            author: asset?.creatorCredit ?? '',
            verifiedAt: verification.checkedAt,
            verification,
          }),
        };
      });
      res.json({
        runId: run.id,
        checkedAt: new Date().toISOString(),
        // Batch41: an empty scene list is unmeasured, never allOk.
        allOk: scenes.length > 0 && scenes.every((s) => s.ok),
        scenes,
      });
    } catch (err) {
      sendPlainError(res, 500, err, 'Visual verification failed');
    }
  });

  app.post('/api/creators/:id/reels/:runId/posted', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }
      if (run.approvalStatus !== 'approved_ready_to_post' && run.approvalStatus !== 'posted_manually') {
        res.status(400).json({ error: 'Approve the reel first before marking it posted.' });
        return;
      }
      // Batch 35: a legacy approval granted before the voice gate
      // existed does not ship a blocked voice — refuse mark-posted
      // until the voice source is identified and disclosed.
      const postedVoiceBlock = voiceBlockedGateReason(run as Parameters<typeof voiceBlockedGateReason>[0]);
      if (postedVoiceBlock) {
        res.status(409).json({ error: postedVoiceBlock, code: 'VOICE_BLOCKED' });
        return;
      }
      const postedBindingBlock = voiceScriptBindingBlockReason(run);
      if (postedBindingBlock) {
        res.status(409).json({ error: postedBindingBlock, code: 'VOICE_SCRIPT_MISMATCH' });
        return;
      }
      // Hash-binding second line of defence: the content being marked
      // posted must be the content that was approved. Batch 27: a
      // legacy fingerprint dual-verifies once and re-binds to v2, but
      // only when the safety audit passes; legacy over content the
      // old form collapses (NaN/undefined/-0) fails closed back to
      // pending instead of silently passing.
      const binding = verifyReelRunApprovalBinding(run, run.approvedContentFingerprint);
      if (binding.state === 'bound_mismatch' || binding.state === 'legacy_unsafe') {
        run.approvalStatus = 'pending_creator_approval';
        run.approvedAt = undefined;
        run.approvedContentFingerprint = undefined;
        saveCreatorWorkspace(ws);
        res.status(409).json({
          error: binding.state === 'legacy_unsafe' ? APPROVAL_LEGACY_UNSAFE_ERROR : APPROVAL_CHANGED_ERROR,
        });
        return;
      }
      if (binding.rebindFingerprint) {
        run.approvedContentFingerprint = binding.rebindFingerprint;
        appendAuditEvent(ws, {
          stage: 'Creator Approval Gate',
          action: `Approval fingerprint re-bound to v2 for "${run.title}" at posted check`,
          why: 'Legacy approval dual-verified once against the pre-v2 fingerprint and the safety audit passed; future checks verify the v2 fingerprint only.',
          evidence: `Binding state ${binding.state}; v2 fingerprint ${binding.rebindFingerprint}.`,
          costUsd: 0,
          costInr: 0,
        });
      }
      const postedUrl = String(req.body?.postedUrl ?? '').trim();
      const postedSlotIst = (req.body?.postedSlotIst as PostOutcome['postedSlotIst']) ?? '10:30 PM IST';
      run.approvalStatus = 'posted_manually';
      run.postedUrl = postedUrl || undefined;
      run.postedAt = new Date().toISOString();

      // Create an honest outcome placeholder with NULL metrics (never zero!) waiting for 48h real results
      if (!ws.outcomes.some((o) => o.reelRunId === run.id)) {
        ws.outcomes.unshift({
          id: `out-${Date.now()}`,
          creatorId: ws.id,
          reelRunId: run.id,
          title: run.title,
          format: run.recommendedFormat,
          postedDate: new Date().toISOString().slice(0, 10),
          postedSlotIst,
          postedUrl: postedUrl || undefined,
          source: 'creator_manual_entry',
          views: null,
          reach: null,
          saves: null,
          shares: null,
          likes: null,
          avgWatchTimeSec: null,
          skipRatePct: null,
          followerDelta: null,
          notes: 'Posted manually by creator. Enter real numbers after 24–48h (missing metrics stay blank).',
        });
      }

      appendAuditEvent(ws, {
        stage: 'Manual Posting Handover',
        action: `Creator posted "${run.title}" manually`,
        why: 'Creator keeps full publishing control; real post URL recorded for Results tracking.',
        evidence: postedUrl || 'Posted manually (URL optional).',
        costUsd: 0,
        costInr: 0,
      });

      saveCreatorWorkspace(ws);
      res.json({ run, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to log posted link');
    }
  });

  // ── Safe Inbox Triage Routes ───────────────────────────────────────────────
  app.post('/api/creators/:id/inbox/triage', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      if (ws.systemPaused) {
        res.status(423).json({ error: 'System is PAUSED. Resume before triaging new inbox messages.' });
        return;
      }

      const senderHandle = String(req.body?.senderHandle ?? '').trim();
      const rawText = String(req.body?.rawText ?? '').trim();
      const channel = (req.body?.channel as InboxItem['channel']) ?? 'instagram_comment';

      if (!senderHandle || !rawText) {
        res.status(400).json({ error: 'Sender handle and message text are required.' });
        return;
      }
      if (!['instagram_comment', 'instagram_dm', 'youtube_comment'].includes(channel)) {
        res.status(400).json({ error: 'Invalid channel.' });
        return;
      }

      // Batch32: triage the RAW text (source scans full message to a disclosed
      // 20k cap); pre-truncating to 2000 hid safety signals past that point.
      const det = runDeterministicInboxTriage(rawText, channel);
      const sanitized = sanitizeUntrustedText(rawText, 20000);

      let draftedReply: string | undefined;
      let draftGuardWarnings: string[] = [...(det.warnings ?? [])];
      let costUsd = 0;
      let costInr = 0;

      if (!det.aiDraftBlocked && det.category !== 'safety_flag') {
        const cap = checkCostLimits({
          spentTodayUsd: computeWorkspaceDaySpendUsd(ws),
          spentThisMonthUsd: computeWorkspaceMonthSpendUsd(ws),
          estimatedNextStepUsd: 0.003,
          limits: ws.costLimits,
        });
        if (!cap.allowed) {
          res.status(402).json({ error: cap.reason });
          return;
        }
        const result = await draftSafeInboxReply({
          workspace: ws,
          rawText: sanitized,
          category: det.category,
        });
        draftedReply = result.draftedReply;
        draftGuardWarnings = result.warnings;
        costUsd = result.cost.costUsd;
        costInr = result.cost.costInr;
      }

      const item: InboxItem = {
        id: `inb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        creatorId: ws.id,
        channel,
        senderHandle: senderHandle.startsWith('@') ? senderHandle : `@${senderHandle}`,
        receivedAt: new Date().toISOString(),
        rawText: sanitized,
        category: det.category,
        priorityRank: det.priorityRank,
        safetyFlag: det.safetyFlag,
        aiDraftBlocked: det.aiDraftBlocked,
        asciDisclosureReminder: det.asciDisclosureReminder,
        draftedReply,
        draftGuardWarnings,
        status: det.aiDraftBlocked ? 'needs_human_only' : 'pending_approval',
        triageReasoning: det.triageReasoning,
        costUsd,
      };

      ws.inbox = sortInboxQueue([item, ...ws.inbox]);
      appendAuditEvent(ws, {
        stage: 'Inbox Triage',
        action: det.aiDraftBlocked
          ? `Blocked AI draft on ${item.senderHandle} (${det.safetyFlag})`
          : `Triaged ${det.category} from ${item.senderHandle}`,
        why: det.triageReasoning,
        evidence: det.aiDraftBlocked ? 'Hard-locked for creator only.' : 'Draft checked by post-draft guard (no links/payments/OTPs).',
        model: det.aiDraftBlocked ? 'deterministic-safety-guard' : 'gemini-4-hydrogen',
        costUsd,
        costInr,
      });

      saveCreatorWorkspace(ws);
      res.status(201).json({ item, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Inbox triage failed');
    }
  });

  app.post('/api/creators/:id/inbox/:itemId/action', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const item = ws.inbox.find((i) => i.id === req.params.itemId);
      if (!item) {
        res.status(404).json({ error: 'Inbox message not found.' });
        return;
      }

      const action = req.body?.action as 'approve' | 'dismiss';
      const editedReply = typeof req.body?.editedReply === 'string' ? req.body.editedReply.trim() : undefined;

      if (action === 'approve') {
        if (item.aiDraftBlocked) {
          res.status(400).json({ error: 'Safety-flagged messages cannot be approved via AI draft.' });
          return;
        }
        if (editedReply && item.draftedReply && editedReply !== item.draftedReply) {
          const guardCheck = validateSafeInboxDraft(editedReply);
          if (guardCheck.blocked) {
            res.status(400).json({ error: `Draft blocked by safety guard: ${guardCheck.blockReasons.join(' ')} Rewrite it yourself.` });
            return;
          }
          const extraWarnings = [...guardCheck.warnings];
          if (item.category === 'brand_enquiry') {
            const asciCheck = checkAsciBrandDisclosure(guardCheck.safeDraft);
            if (!asciCheck.hasDisclosure && asciCheck.warning) {
              extraWarnings.push(asciCheck.warning);
            }
          }
          item.draftGuardWarnings = extraWarnings;

          const editId = `ve-${Date.now()}`;
          ws.voiceProfile.learnedEdits.unshift({
            id: editId,
            originalDraft: item.draftedReply,
            creatorEdited: guardCheck.safeDraft,
            context: 'inbox_reply',
            loggedAt: new Date().toISOString(),
          });
          ws.voiceProfile.pendingProposals.unshift({
            id: `vp-prop-${Date.now()}`,
            createdAt: new Date().toISOString(),
            field: 'dos',
            proposedValue: `Reply voice preference: "${guardCheck.safeDraft.slice(0, 90)}"`,
            reason: `Learned from your reply edit to ${item.senderHandle}. Approve to add to Voice Rules.`,
            sourceEditId: editId,
            status: 'pending',
          });
          item.creatorEditedReply = guardCheck.safeDraft;
        }
        item.status = 'approved_copied';
        appendAuditEvent(ws, {
          stage: 'Inbox Approval',
          action: `Approved reply draft for ${item.senderHandle}`,
          why: 'Creator sends every reply personally; nothing sent automatically.',
          evidence:
            item.draftGuardWarnings && item.draftGuardWarnings.length > 0
              ? `Ready to paste manually. Guard notes: ${item.draftGuardWarnings.join(' ')}`
              : 'Ready to paste manually.',
          costUsd: 0,
          costInr: 0,
        });
      } else if (action === 'dismiss') {
        item.status = 'dismissed';
        appendAuditEvent(ws, {
          stage: 'Inbox Review',
          action: `Marked ${item.senderHandle} as handled/dismissed`,
          why: 'Creator resolved manually.',
          evidence: `Category: ${item.category}`,
          costUsd: 0,
          costInr: 0,
        });
      } else {
        res.status(400).json({ error: 'Action must be "approve" or "dismiss".' });
        return;
      }

      ws.inbox = sortInboxQueue(ws.inbox);
      saveCreatorWorkspace(ws);
      res.json({ item, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Inbox action failed');
    }
  });

  app.delete('/api/creators/:id/inbox/:itemId', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const idx = ws.inbox.findIndex((i) => i.id === req.params.itemId);
      if (idx === -1) {
        res.status(404).json({ error: 'Inbox message not found.' });
        return;
      }
      const [removed] = ws.inbox.splice(idx, 1);
      appendAuditEvent(ws, {
        stage: 'DPDP Data Deletion (Section 23.5)',
        action: `Permanently deleted inbox message from ${removed.senderHandle}`,
        why: 'Creator exercised DPDP Act 2023 personal-data erasure for third-party DM/comment.',
        evidence: `Deleted item ID ${removed.id} (${removed.channel}) permanently from local storage.`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ deleted: true, id: removed.id, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to delete inbox message');
    }
  });

  // ── Real Results, Calibration Yardstick & Mistakes Log ─────────────────────
  app.post('/api/creators/:id/outcomes', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const title = String(req.body?.title ?? '').trim();
      if (!title) {
        res.status(400).json({ error: 'Post title is required.' });
        return;
      }

      const outcome: PostOutcome = {
        id: `out-${Date.now()}`,
        creatorId: ws.id,
        reelRunId: req.body?.reelRunId ? String(req.body.reelRunId) : undefined,
        title,
        format:
          req.body?.format === 'carousel' || req.body?.format === 'still_post'
            ? req.body.format
            : 'reel',
        postedDate: String(req.body?.postedDate ?? new Date().toISOString().slice(0, 10)),
        postedSlotIst: req.body?.postedSlotIst ?? '10:30 PM IST',
        postedUrl: req.body?.postedUrl ? String(req.body.postedUrl).trim() : undefined,
        source: 'creator_manual_entry',
        views: parseNullableNumber(req.body?.views),
        reach: parseNullableNumber(req.body?.reach),
        saves: parseNullableNumber(req.body?.saves),
        shares: parseNullableNumber(req.body?.shares),
        likes: parseNullableNumber(req.body?.likes),
        avgWatchTimeSec: parseNullableNumber(req.body?.avgWatchTimeSec),
        skipRatePct: parseNullableNumber(req.body?.skipRatePct),
        followerDelta: parseNullableNumber(req.body?.followerDelta),
        notes: req.body?.notes ? String(req.body.notes).trim().slice(0, 300) : undefined,
      };

      // Batch 28: plausibility audit blocks corrupt hand-copied
      // numbers from entering the proof ledger; warns disclosed.
      const rawNum = (v: unknown) => (v === '' || v === null || v === undefined ? null : Number(v));
      const outcomeAudit = outcomeGate(
        {
          views: rawNum(req.body?.views), reach: rawNum(req.body?.reach),
          saves: rawNum(req.body?.saves), shares: rawNum(req.body?.shares),
          likes: rawNum(req.body?.likes),
          avgWatchTimeSec: rawNum(req.body?.avgWatchTimeSec),
          skipRatePct: rawNum(req.body?.skipRatePct),
          followerDelta: rawNum(req.body?.followerDelta),
        },
        { baselineFollowers: ws.baseline.followers },
      );
      if (!outcomeAudit.allowed) {
        res.status(400).json({ error: `Outcome not saved — ${outcomeAudit.blocks.join(' ')}` });
        return;
      }
      ws.outcomes.unshift(outcome);
      appendAuditEvent(ws, {
        stage: 'Real Results',
        action: `Logged measured post outcome for "${title}"`,
        why: 'Missing numbers stay blank (never zero); conclusions wait for sufficient sample size.',
        evidence: `Views: ${outcome.views ?? 'blank'} · Sends: ${outcome.shares ?? 'blank'} · Saves: ${outcome.saves ?? 'blank'}`,
        costUsd: 0,
        costInr: 0,
      });

      saveCreatorWorkspace(ws);
      res.status(201).json({ outcome, workspace: ws, warnings: outcomeAudit.warns });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to log outcome');
    }
  });

  app.put('/api/creators/:id/outcomes/:outcomeId', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const outcome = ws.outcomes.find((o) => o.id === req.params.outcomeId);
      if (!outcome) {
        res.status(404).json({ error: 'Outcome row not found.' });
        return;
      }
      // Batch 28: audit the candidate row before mutating the
      // stored one — a corrupt edit blocks and changes nothing.
      const rawNumPut = (v: unknown) => (v === '' || v === null || v === undefined ? null : Number(v));
      const putAudit = outcomeGate(
        {
          views: rawNumPut(req.body?.views), reach: rawNumPut(req.body?.reach),
          saves: rawNumPut(req.body?.saves), shares: rawNumPut(req.body?.shares),
          likes: rawNumPut(req.body?.likes),
          avgWatchTimeSec: rawNumPut(req.body?.avgWatchTimeSec),
          skipRatePct: rawNumPut(req.body?.skipRatePct),
          followerDelta: rawNumPut(req.body?.followerDelta),
        },
        { baselineFollowers: ws.baseline.followers },
      );
      if (!putAudit.allowed) {
        res.status(400).json({ error: `Outcome not updated — ${putAudit.blocks.join(' ')}` });
        return;
      }
      outcome.views = parseNullableNumber(req.body?.views);
      outcome.reach = parseNullableNumber(req.body?.reach);
      outcome.saves = parseNullableNumber(req.body?.saves);
      outcome.shares = parseNullableNumber(req.body?.shares);
      outcome.likes = parseNullableNumber(req.body?.likes);
      outcome.avgWatchTimeSec = parseNullableNumber(req.body?.avgWatchTimeSec);
      outcome.skipRatePct = parseNullableNumber(req.body?.skipRatePct);
      outcome.followerDelta = parseNullableNumber(req.body?.followerDelta);
      if (typeof req.body?.postedUrl === 'string') {
        outcome.postedUrl = req.body.postedUrl.trim() || undefined;
      }
      if (typeof req.body?.notes === 'string') {
        outcome.notes = req.body.notes.trim().slice(0, 300) || undefined;
      }
      saveCreatorWorkspace(ws);
      res.json({ outcome, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to update outcome');
    }
  });

  app.post('/api/creators/:id/yardstick/run', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const result = runCalibrationYardstick();
      appendAuditEvent(ws, {
        stage: 'Calibration Yardstick',
        action: result.allPassed
          ? `Yardstick passed (${result.cases.length}/${result.cases.length} reference reels matched expected PASS/FAIL)`
          : 'Yardstick FAILED — judge calibration drifted',
        why: 'Confirm quality gates still pass strong creator reels and fail weak/slop hooks.',
        evidence: result.cases.map((c) => `${c.id}:${c.actual}`).join(', '),
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ result, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Yardstick failed');
    }
  });

  app.post('/api/creators/:id/cross-check/run', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const includeLiveApiProbe = Boolean(req.body?.includeLiveApiProbe ?? false);
      const allWorkspaces = loadAllWorkspaces();
      const otherWorkspaces = allWorkspaces.filter((w) => w.id !== ws.id);
      const keySources = getKeySourceStatus();
      const setupChecks: SetupServiceCheck[] = [
        ...getStaticIntegrationChecks(),
        ...getLocalEnvironmentChecks(),
      ];

      let liveGeminiProbe:
        | {
            primaryOk: boolean;
            primaryDetail: string;
            fallbackOk: boolean;
            fallbackDetail: string;
            ttsOk: boolean;
            ttsDetail: string;
            groundingOk: boolean;
            groundingDetail: string;
          }
        | undefined;

      if (includeLiveApiProbe) {
        const probe = await probeGeminiConnection(ws.geminiKeySource ?? 'platform');
        liveGeminiProbe = {
          primaryOk: probe.textOk,
          primaryDetail: probe.textDetail,
          fallbackOk: probe.fallbackTextOk,
          fallbackDetail: probe.fallbackTextDetail,
          ttsOk: probe.ttsOk,
          ttsDetail: probe.ttsDetail,
          groundingOk: probe.groundingOk,
          groundingDetail: probe.groundingDetail,
        };
      }

      const report = evaluateBriefCrossCheck({
        workspace: ws,
        otherWorkspaces,
        setupChecks,
        keySources,
        storagePathExists: workspaceFileExists(ws.id),
        pathTraversalRejected: !isValidCreatorId('../etc'),
        mainPyExists: fs.existsSync(path.resolve(process.cwd(), 'main.py')),
        liveGeminiProbe,
      });

      appendAuditEvent(ws, {
        stage: 'Brief Cross-Check (Section 23 & 26)',
        action: `Ran live 10-point Brief Cross-Check: ${report.passedCount}/10 PASS · ${report.partialCount}/10 PARTIAL (external) · ${report.failedCount}/10 FAIL`,
        why: includeLiveApiProbe
          ? 'Live code, disk isolation, deterministic safety self-tests, and Gemini API quota probe.'
          : 'Live code, disk isolation, and deterministic safety self-tests.',
        evidence: report.items.map((i) => `#${i.number}:${i.status}`).join(' '),
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ report, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Cross-check failed');
    }
  });

  app.post('/api/creators/:id/mistakes', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const mistake = String(req.body?.mistake ?? '').trim();
      const rootCause = String(req.body?.rootCause ?? '').trim();
      const fixApplied = String(req.body?.fixApplied ?? '').trim();
      const area = (req.body?.area as MistakeRecord['area']) ?? 'content';
      if (!mistake || !rootCause || !fixApplied) {
        res.status(400).json({ error: 'Mistake, root cause, and fix are required.' });
        return;
      }
      const record: MistakeRecord = {
        id: `ms-${Date.now()}`,
        date: new Date().toISOString().slice(0, 10),
        area,
        mistake,
        rootCause,
        fixApplied,
        verifiedStatus: req.body?.verifiedStatus === 'verified' ? 'verified' : 'open_monitoring',
        verificationEvidence: String(req.body?.verificationEvidence ?? 'Logged by creator for verification.').trim(),
      };
      ws.mistakesLog.unshift(record);
      saveCreatorWorkspace(ws);
      res.status(201).json({ record, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to log mistake');
    }
  });

  // ── Desktop-Product Features: Brand Kit, Saved Reels, Batch Queue, 9:16 Reframe, Beat-Sync, Schedule ──

  app.put('/api/creators/:id/brand-kit', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const nextKit = sanitizeBrandKit(req.body ?? {}, ws.brandKit ?? createDefaultBrandKit());
      ws.brandKit = nextKit;
      appendAuditEvent(ws, {
        stage: 'Brand Kit',
        action: `Updated creator Brand Kit (${nextKit.fontFamily} · ${nextKit.defaultCaptionStyle} · ${nextKit.defaultMusicMood})`,
        why: 'Keep per-creator visual identity, safe-zone preset, caption style, and music mood consistent across new reels.',
        evidence: `BG ${nextKit.backgroundHex} · Text ${nextKit.textHex} · Accent ${nextKit.accentHex} · Scrim ${nextKit.scrimOpacity}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ brandKit: nextKit, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to save brand kit');
    }
  });

  app.put('/api/creators/:id/saved-reels/toggle', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      ws.savedReelsEnabled = req.body?.enabled === true;
      appendAuditEvent(ws, {
        stage: 'Saved Reels Reference',
        action: ws.savedReelsEnabled
          ? `Enabled local Saved Reels style reference (${(ws.savedReels ?? []).length} saved item(s))`
          : 'Disabled Saved Reels style reference (OFF — zero saved-reel data used in generation)',
        why: 'Saved Instagram reels are strictly opt-in and OFF by default; no Instagram login/scraping is used.',
        evidence: `savedReelsEnabled=${ws.savedReelsEnabled}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ savedReelsEnabled: ws.savedReelsEnabled, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to toggle saved reels');
    }
  });

  app.post('/api/creators/:id/saved-reels', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const title = String(req.body?.title ?? '').trim().slice(0, 100);
      const hookNote = String(req.body?.hookNote ?? '').trim().slice(0, 200);
      if (!title || !hookNote) {
        res.status(400).json({ error: 'Title and hook/style note are required.' });
        return;
      }
      const rawUrl = String(req.body?.sourceUrl ?? '').trim();
      const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl.slice(0, 300) : undefined;
      const item: SavedReelReference = {
        id: `sref-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title,
        creatorHandle: String(req.body?.creatorHandle ?? '@manual_note').trim().slice(0, 50),
        sourceUrl: safeUrl,
        hookNote,
        pacingNote: String(req.body?.pacingNote ?? 'Quiet late-night pacing').trim().slice(0, 200),
        whySaved: String(req.body?.whySaved ?? 'Style rhythm reference').trim().slice(0, 200),
        addedAt: new Date().toISOString(),
      };
      ws.savedReels = [item, ...(ws.savedReels ?? [])].slice(0, 30);
      saveCreatorWorkspace(ws);
      res.status(201).json({ item, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to save reel reference');
    }
  });

  app.delete('/api/creators/:id/saved-reels/:refId', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      ws.savedReels = (ws.savedReels ?? []).filter((r) => r.id !== req.params.refId);
      saveCreatorWorkspace(ws);
      res.json({ workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to delete saved reel reference');
    }
  });

  app.post('/api/creators/:id/batch-queue', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const brandKit = ws.brandKit ?? createDefaultBrandKit();
      const rawTopics = String(req.body?.topicsText ?? '').trim();
      const topics = Array.isArray(req.body?.items)
        ? (req.body.items as unknown[])
            .map((x) => String(x ?? '').trim())
            .filter((x) => x.length >= 4)
            .slice(0, 20)
        : parseBatchTopicsInput(rawTopics);

      if (topics.length === 0) {
        res.status(400).json({ error: 'Enter at least one topic or long-video transcript line (min 4 characters).' });
        return;
      }

      const sourceType: BatchQueueJob['sourceType'] =
        req.body?.sourceType === 'long_video_transcript' || req.body?.sourceType === 'uploaded_video'
          ? req.body.sourceType
          : 'topic_prompt';
      const licensedMusicAssetId = req.body?.licensedMusicAssetId
        ? String(req.body.licensedMusicAssetId)
        : undefined;
      const includeVoiceover = req.body?.includeVoiceover !== false;
      const ttsVoiceName = sanitizeGeminiVoiceName(req.body?.ttsVoiceName || ws.voiceProfile.ttsVoiceName);
      const allowedStyles: KaraokeCaptionStyleId[] = ['quiet_11pm', 'bold_pop', 'minimal', 'hinglish'];
      const captionStyle: KaraokeCaptionStyleId = allowedStyles.includes(req.body?.captionStyle)
        ? req.body.captionStyle
        : brandKit.defaultCaptionStyle;

      const now = new Date().toISOString();
      const addedJobs: BatchQueueJob[] = topics.map((text, idx) => ({
        id: `bjob-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        title: text.slice(0, 72),
        sourceType,
        sourceText: text.slice(0, 1200),
        licensedMusicAssetId,
        includeVoiceover,
        ttsVoiceName,
        captionStyle,
        status: 'queued',
        createdAt: now,
        attempts: 0,
        costUsd: 0,
        costInr: 0,
        generatedRunIds: [],
        statusMessage: 'Queued — ready to process sequentially under workspace cost caps.',
      }));

      ws.batchQueue = [...(ws.batchQueue ?? []), ...addedJobs];
      appendAuditEvent(ws, {
        stage: 'Batch Queue',
        action: `Added ${addedJobs.length} job(s) to sequential batch queue`,
        why: 'Process multiple topics/videos one at a time respecting per-reel/daily/monthly cost caps and Gemini quotas.',
        evidence: addedJobs.map((j) => j.title).join(' | ').slice(0, 240),
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ addedJobs, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to enqueue batch jobs');
    }
  });

  // Batch 27C: persist one validated first-3s trial record on the
  // workspace. The store trial slice re-validates the payload
  // (unvalidated counts cannot be stored), dedupes by record id,
  // and touches neither approval state nor posting — recording
  // results approves and posts nothing; posting stays manual.
  app.post('/api/creators/:id/first3s-trial-records', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      let appended;
      try {
        appended = appendTrialRecordToWorkspace(ws, req.body?.record);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Trial record could not be validated.' });
        return;
      }
      if (!appended.deduped) {
        appendAuditEvent(ws, {
          stage: 'First-3s Trial',
          action: `Saved trial record ${appended.record.id} (${appended.record.results.length} recorded cell(s))`,
          why: 'Operator-recorded platform counts persisted for later comparison. Nothing was approved or posted; posting stays manual.',
          evidence: `Anchor ${appended.record.anchorVariantId}; ${appended.record.quotaCallsSpent} actual quota call(s) recorded.${appended.droppedOldest ? ' Oldest saved trial record dropped at the storage cap.' : ''}`,
          costUsd: 0,
          costInr: 0,
        });
        saveCreatorWorkspace(ws);
      }
      res.status(appended.deduped ? 200 : 201).json({
        record: appended.record,
        deduped: appended.deduped,
        droppedOldest: appended.droppedOldest,
        workspace: ws,
      });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to save trial record');
    }
  });

  app.post('/api/creators/:id/batch-queue/pause', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      ws.batchQueuePaused = req.body?.paused === true;
      saveCreatorWorkspace(ws);
      res.json({ batchQueuePaused: ws.batchQueuePaused, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to update batch queue pause state');
    }
  });

  app.post('/api/creators/:id/batch-queue/:jobId/retry', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const job = (ws.batchQueue ?? []).find((j) => j.id === req.params.jobId);
      if (!job) {
        res.status(404).json({ error: 'Batch job not found.' });
        return;
      }
      job.status = 'queued';
      job.lastError = undefined;
      job.retryAfterSec = undefined;
      job.statusMessage = 'Re-queued for retry by creator.';
      ws.batchQueuePaused = false;
      saveCreatorWorkspace(ws);
      res.json({ job, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to retry batch job');
    }
  });

  app.delete('/api/creators/:id/batch-queue/:jobId', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      ws.batchQueue = (ws.batchQueue ?? []).filter((j) => j.id !== req.params.jobId);
      saveCreatorWorkspace(ws);
      res.json({ workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to remove batch job');
    }
  });

  app.post('/api/creators/:id/batch-queue/process-next', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      if (ws.systemPaused) {
        res.status(409).json({ error: 'System is paused. Click "Resume System" in the top bar first.' });
        return;
      }
      if (ws.batchQueuePaused && req.body?.forceResume !== true) {
        res.status(409).json({ error: 'Batch queue is paused. Click Resume Queue or Retry a job to continue.' });
        return;
      }

      const targetJobId = req.body?.jobId ? String(req.body.jobId) : null;
      const queue = ws.batchQueue ?? [];
      const job = targetJobId
        ? queue.find((j) => j.id === targetJobId)
        : queue.find((j) => j.status === 'queued');

      if (!job) {
        res.status(404).json({ error: 'No queued batch jobs remaining.' });
        return;
      }

      ws.batchQueuePaused = false;
      job.status = 'processing';
      job.startedAt = new Date().toISOString();
      job.attempts += 1;
      job.statusMessage = 'Running Agent Team pipeline (checking cost caps and Gemini quota)...';
      saveCreatorWorkspace(ws);

      try {
        const run = await generateFullReelRun({
          workspace: ws,
          focusPrompt: job.sourceText,
          strictPassCheck: false,
          includeVoiceover: job.includeVoiceover,
          ttsVoiceName: job.ttsVoiceName,
          licensedMusicAssetId: job.licensedMusicAssetId,
          karaokeStyle: job.captionStyle,
          batchJobId: job.id,
        });

        ws.reelRuns.unshift(run);
        if (run.approvalStatus === 'stopped_cost_limit') {
          job.status = 'paused_cost_cap';
          job.lastError = run.lastError || run.nothingWorthMakingReason || 'Cost cap reached.';
          job.statusMessage = `Paused by cost cap — raise cap in Setup/Runs then click Retry. (${job.lastError})`;
          ws.batchQueuePaused = true;
        } else {
          const ttsFailedStage = run.costBreakdown.find(
            (s) => s.stage.toLowerCase().includes('voiceover') && s.status === 'failed'
          );
          job.status = 'completed';
          job.completedAt = new Date().toISOString();
          job.costUsd = Number((job.costUsd + run.totalCostUsd).toFixed(6));
          job.costInr = Number((job.costInr + run.totalCostInr).toFixed(2));
          if (!job.generatedRunIds.includes(run.id)) {
            job.generatedRunIds.unshift(run.id);
          }
          job.statusMessage = ttsFailedStage
            ? `Generated "${run.title}" (${run.critique?.verdict ?? run.decision}) · Voiceover hit Gemini TTS quota (text-led fallback kept honestly).`
            : `Generated "${run.title}" (${run.critique?.verdict ?? run.decision} ${run.critique ? `${run.critique.overallScore}/10` : ''}).`;
        }

        appendAuditEvent(ws, {
          stage: 'Batch Queue',
          action: `Processed batch job "${job.title}" -> ${job.status.toUpperCase()}`,
          why: 'Sequential batch execution respecting cost limits and honest quota reporting.',
          evidence: `Run ${run.id} · ${job.statusMessage}`,
          model: run.costBreakdown.map((c) => c.model).join(', '),
          costUsd: run.totalCostUsd,
          costInr: run.totalCostInr,
        });
        saveCreatorWorkspace(ws);
        res.json({ job, run, workspace: ws });
      } catch (genErr) {
        const isStageErr = genErr instanceof PipelineStageError;
        const parsed = isStageErr
          ? { httpStatus: genErr.httpStatus, code: genErr.code, detail: genErr.detail || genErr.message, retryAfterSec: genErr.retryAfterSec }
          : parseGeminiApiError(genErr);

        const isQuota = parsed.httpStatus === 429 || parsed.code === 'RESOURCE_EXHAUSTED';
        job.status = isQuota ? 'paused_quota' : 'failed';
        job.lastError = `HTTP ${parsed.httpStatus} (${parsed.code}): ${parsed.detail.slice(0, 320)}`;
        job.retryAfterSec = parsed.retryAfterSec;
        job.statusMessage = isQuota
          ? 'Paused honestly on Gemini quota (HTTP 429). Job kept in queue — click Retry when quota resets or switch to your own key in Setup.'
          : `Failed cleanly without dropping job — click Retry to try again. (${job.lastError})`;
        if (isQuota) {
          ws.batchQueuePaused = true;
        }
        appendAuditEvent(ws, {
          stage: 'Batch Queue',
          action: `Batch job "${job.title}" ${isQuota ? 'paused on quota (HTTP 429)' : 'failed cleanly'}`,
          why: 'Queue never silently drops jobs or fakes clips on upstream errors.',
          evidence: job.lastError,
          costUsd: 0,
          costInr: 0,
        });
        saveCreatorWorkspace(ws);
        res.status(isQuota ? 429 : 500).json({
          error: job.statusMessage,
          detail: job.lastError,
          job,
          workspace: ws,
        });
      }
    } catch (err) {
      sendPlainError(res, 500, err, 'Batch processor failed');
    }
  });

  app.get('/api/creators/:id/videos/:filename', (req, res) => {
    try {
      const creatorId = req.params.id;
      const filename = req.params.filename;
      if (!isValidCreatorId(creatorId) || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
        res.status(400).json({ error: 'Invalid creator ID or video filename.' });
        return;
      }
      const videosDir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'videos');
      const filePath = resolveDeliveryFile(videosDir, filename);
      if (!filePath) {
        res.status(404).json({ error: 'Reframed media file not found.' });
        return;
      }
      if (!passDeliveryGate(res, creatorId, filename, filePath)) return;
      res.sendFile(filePath);
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to serve reframed clip');
    }
  });


  // Streamed raw media upload (3 GB cap enforced while streaming).
  app.post('/api/creators/:id/media-upload', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
    const filename = String(req.query.filename ?? 'upload.mp4').slice(0, 160);
    const mimeType = String(req.query.mimeType ?? req.headers['content-type'] ?? '').split(';')[0].trim();
    const detected = uploadExtensionFor(filename, mimeType);
    // Batch 28: strict intake audit before streaming to disk.
    // Size is not known pre-stream (placeholder 1); the real size
    // is re-audited in resolveMediaUpload before generation.
    const rawIntake = intakeGateForUpload({ filename, mimeType, sizeBytes: 1 });
    if (!detected || !rawIntake.allowed) {
      res.status(400).json({
        error: [...validateUploadMedia({ filename, mimeType, sizeBytes: 1 }).errors, ...rawIntake.blocks].join(' '),
      });
      req.resume();
      return;
    }
    const dir = stagedVideosDir(ws.id);
    // Clean staged uploads older than an hour.
    for (const f of fs.readdirSync(dir)) {
      if (!f.startsWith('staged-')) continue;
      try {
        const fp = path.join(dir, f);
        if (Date.now() - fs.statSync(fp).mtimeMs > 60 * 60 * 1000) fs.rmSync(fp, { force: true });
      } catch { /* ignore */ }
    }
    const uploadId = `staged-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const dest = path.join(dir, `${uploadId}-src${detected.ext}`);
    const out = fs.createWriteStream(dest);
    let received = 0;
    let rejected = false;
    // Batch 29: hash + head-capture while streaming for the digest
    // sidecar and content sniff (whole file never held in memory).
    const wholeHash = createHash('sha256');
    let headBytes = Buffer.alloc(0);
    req.on('data', (chunk: Buffer) => {
      received += chunk.length;
      wholeHash.update(chunk);
      if (headBytes.length < SNIFF_HEAD_BYTES) {
        headBytes = Buffer.concat([headBytes, chunk.subarray(0, SNIFF_HEAD_BYTES - headBytes.length)]);
      }
      if (received > MAX_UPLOAD_BYTES && !rejected) {
        rejected = true;
        out.destroy();
        fs.rmSync(dest, { force: true });
        res.status(413).json({
          error: `This file is over ${formatUploadMb(received)} — the limit is 3 GB. Trim it or export a smaller copy, then upload again.`,
        });
        req.destroy();
      }
    });
    req.pipe(out);
    out.on('finish', async () => {
      if (rejected) return;
      if (received === 0) {
        fs.rmSync(dest, { force: true });
        res.status(400).json({ error: `"${filename}" looks empty (0 MB). Pick the original file and try again.` });
        return;
      }
      // Batch 29: content sniff before the staged file is usable.
      // Mismatch blocks every mode; unknown signature is unmeasured
      // (agency blocks, personal warns disclosed).
      const sniff = sniffGateWithStrictGuard({
        filename, headBytes: new Uint8Array(headBytes), mode: serverMode(req, ws.id),
      });
      if (!sniff.allowed) {
        fs.rmSync(dest, { force: true });
        res.status(400).json({ error: sniff.blocks.join(' ') });
        return;
      }
      // Batch 29: persist the server-computed whole-file digest as a
      // sidecar record. No client chunk digests exist on this path,
      // so digestVerified stays false (unmeasured, disclosed) — the
      // recorded hash is for later tamper checks, not client proof.
      const assembledWholeFileSha256 = wholeHash.digest('hex');
      const digestRecord = digestRecordWithStrictGuard(buildUploadDigestRecord({
        uploadId, filename, sizeBytes: received,
        totalChunks: Math.max(1, Math.ceil(received / UPLOAD_CHUNK_BYTES)),
        chunkSize: UPLOAD_CHUNK_BYTES,
        chunkSha256: [],
        assembledWholeFileSha256,
        chunksReverified: false,
      }));
      try {
        fs.writeFileSync(path.join(dir, `${uploadId}.digests.json`), JSON.stringify(digestRecord));
      } catch { /* sidecar is evidence, not a gate; absence reads unmeasured */ }
      // Batch 31: ffprobe after sniff + digest, before the staged
      // file is quoted as usable. Blocked (corrupt/mismatched) and
      // agency-unmeasured reject intake 409 and delete the staged
      // bytes; personal-unmeasured warns disclosed. The ProbeSummary
      // sidecar binds to size + whole-file digest for resolve.
      const probeGate = await probeStagedUpload({
        dir, uploadId, stagedPath: dest, filename,
        declaredKind: detected.isImage ? 'image' : 'video',
        sniffedFamily: sniff.sniff.family,
        sizeBytes: received,
        wholeFileSha256: assembledWholeFileSha256,
        mode: serverMode(req, ws.id),
      });
      if (!probeGate.allowed) {
        fs.rmSync(dest, { force: true });
        fs.rmSync(path.join(dir, `${uploadId}.digests.json`), { force: true });
        removeProbeSidecar(dir, uploadId);
        res.status(409).json({ error: probeGate.blocks.join(' '), probeVerdict: probeGate.verdict });
        return;
      }
      res.status(201).json({
        uploadId, filename, mimeType, sizeBytes: received,
        kind: detected.isImage ? 'image' : 'video',
        sniffDisclosure: sniff.disclosure,
        digestVerified: digestRecord.digestVerified,
        checksumWarnings: [digestRecord.disclosure, ...probeGate.warnings],
        probeVerdict: probeGate.verdict,
        probeDisclosure: probeGate.disclosure,
      });
    });
    out.on('error', () => {
      fs.rmSync(dest, { force: true });
      if (!res.headersSent) res.status(500).json({ error: 'Upload failed while saving the file. Try again.' });
    });
    req.on('error', () => { out.destroy(); fs.rmSync(dest, { force: true }); });
  });


  // ── Chunked upload sessions (8 MB parts, resumable, cancellable) ──
  // Parts stream to disk; assembly streams parts into the staged file;
  // the whole file is never held in memory or sent as base64.
  interface UploadSessionMeta {
    uploadId: string; filename: string; mimeType: string;
    sizeBytes: number; totalChunks: number; createdAt: string;
    /**
     * Batch 29: per-chunk client digests verified at PUT and
     * persisted here (null = client sent none for that chunk), plus
     * the optional client whole-file digest from init. Absent on
     * sessions created before batch 29 — digests unmeasured, never
     * backfilled.
     */
    chunkSha256?: Array<string | null>;
    expectedWholeFileSha256?: string | null;
  }
  const sessionMetaPath = (dir: string, id: string) => path.join(dir, `${id}.json`);
  const sessionPartsDir = (dir: string, id: string) => path.join(dir, `${id}.parts`);
  const readSession = (dir: string, id: string): UploadSessionMeta | null => {
    if (!/^staged-[a-z0-9-]+$/.test(id)) return null;
    try {
      const meta = JSON.parse(fs.readFileSync(sessionMetaPath(dir, id), 'utf8')) as UploadSessionMeta;
      // Batch 29: sanitize persisted digests on load — malformed
      // entries degrade to null (unmeasured), never trusted.
      meta.chunkSha256 = sanitizeChunkDigests(meta.chunkSha256, meta.totalChunks);
      meta.expectedWholeFileSha256 = sanitizeWholeFileDigest(meta.expectedWholeFileSha256);
      return meta;
    } catch { return null; }
  };
  const writeSession = (dir: string, meta: UploadSessionMeta) => {
    fs.writeFileSync(sessionMetaPath(dir, meta.uploadId), JSON.stringify(meta));
  };
  const receivedChunks = (dir: string, id: string): number[] => {
    const pd = sessionPartsDir(dir, id);
    if (!fs.existsSync(pd)) return [];
    return fs.readdirSync(pd)
      .map((f) => /^part-(\d+)$/.exec(f)?.[1])
      .filter((x): x is string => x != null)
      .map(Number).sort((a, b) => a - b);
  };
  // Batch 38: staged-upload sweep/capacity run through
  // resourceGuards (fail-closed prefixes/age, unknown disk space is
  // unmeasured null — never Infinity-as-unlimited).
  const cleanupOldUploadSessions = (dir: string) => {
    sweepExpiredTempEntries(dir, { prefixes: ['staged-'] });
  };

  app.post('/api/creators/:id/media-upload/init', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
    const filename = String(req.body?.filename ?? 'upload.mp4').slice(0, 160);
    const mimeType = String(req.body?.mimeType ?? '').trim();
    const sizeBytes = Number(req.body?.sizeBytes ?? 0);
    const validation = validateUploadMedia({ filename, mimeType, sizeBytes });
    // Batch 28: strict intake audit at session init — blocked
    // files never get an upload session.
    const intake = intakeGateForUpload({ filename, mimeType, sizeBytes });
    if (!validation.ok || !validation.kind || !intake.allowed) {
      res.status(400).json({ error: [...validation.errors, ...intake.blocks].join(' ') });
      return;
    }
    // Batch 29: optional client whole-file digest, persisted in the
    // session meta and verified against the assembled bytes. A
    // malformed digest is rejected at init, not discovered at
    // completion.
    const expectedWholeFileSha256 = req.body?.sha256 == null
      ? null
      : String(req.body.sha256).trim().toLowerCase();
    if (expectedWholeFileSha256 !== null && !isValidSha256Hex(expectedWholeFileSha256)) {
      res.status(400).json({ error: 'The whole-file checksum sent with this upload is malformed. Restart the upload.' });
      return;
    }
    const dir = stagedVideosDir(ws.id);
    cleanupOldUploadSessions(dir);
    // Assembly briefly needs a second copy; guard keeps 256 MB headroom.
    const capacity = checkUploadCapacity({
      sizeBytes,
      maxBytes: MAX_UPLOAD_BYTES,
      freeBytes: freeDiskBytes(dir),
      formatMb: formatUploadMb,
    });
    if (!capacity.ok) {
      res.status(capacity.status ?? 507).json({ error: capacity.error });
      return;
    }
    const { totalChunks } = planUploadChunks(sizeBytes);
    const uploadId = `staged-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const meta: UploadSessionMeta = {
      uploadId, filename, mimeType, sizeBytes, totalChunks,
      createdAt: new Date().toISOString(),
      chunkSha256: Array.from({ length: totalChunks }, () => null),
      expectedWholeFileSha256,
    };
    fs.mkdirSync(sessionPartsDir(dir, uploadId), { recursive: true });
    writeSession(dir, meta);
    res.status(201).json({ uploadId, chunkSize: UPLOAD_CHUNK_BYTES, totalChunks, receivedChunks: [] });
  });

  app.get('/api/creators/:id/media-upload/:uploadId', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
    const dir = stagedVideosDir(ws.id);
    const meta = readSession(dir, req.params.uploadId);
    if (!meta) { res.status(404).json({ error: 'Upload session not found or expired. Start the upload again.' }); return; }
    res.json({ ...meta, chunkSize: UPLOAD_CHUNK_BYTES, receivedChunks: receivedChunks(dir, meta.uploadId) });
  });

  app.put('/api/creators/:id/media-upload/:uploadId/chunks/:index', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); req.resume(); return; }
    const dir = stagedVideosDir(ws.id);
    const meta = readSession(dir, req.params.uploadId);
    const index = Number(req.params.index);
    if (!meta || !Number.isInteger(index) || index < 0 || index >= meta.totalChunks) {
      res.status(400).json({ error: 'That upload part is not valid. Restart the upload.' });
      req.resume();
      return;
    }
    const expected = Math.min(UPLOAD_CHUNK_BYTES, meta.sizeBytes - index * UPLOAD_CHUNK_BYTES);
    const expectedSha256 = String(req.headers['x-chunk-sha256'] ?? '').trim().toLowerCase();
    if (expectedSha256 && !isValidSha256Hex(expectedSha256)) {
      res.status(400).json({ error: `Upload part ${index + 1} arrived with a malformed checksum and was discarded. It will be re-sent.`, index, checksumMismatch: true });
      req.resume();
      return;
    }
    // Batch 29: always hash the part so a client-supplied digest can
    // be verified and then persisted in the session meta.
    const chunkHash = createHash('sha256');
    const dest = path.join(sessionPartsDir(dir, meta.uploadId), `part-${index}`);
    const tmp = `${dest}.tmp-${Math.random().toString(36).slice(2, 6)}`;
    const out = fs.createWriteStream(tmp);
    let received = 0;
    let rejected = false;
    req.on('data', (chunk: Buffer) => {
      received += chunk.length;
      chunkHash.update(chunk);
      if (received > expected && !rejected) {
        rejected = true;
        out.destroy();
        fs.rmSync(tmp, { force: true });
        res.status(400).json({ error: 'Upload part was larger than expected. Restart the upload.' });
        req.destroy();
      }
    });
    req.pipe(out);
    out.on('finish', () => {
      if (rejected) return;
      if (received !== expected) {
        fs.rmSync(tmp, { force: true });
        res.status(400).json({ error: `Upload part ${index + 1} arrived incomplete (${received} of ${expected} bytes). It will be retried.` });
        return;
      }
      const actualSha256 = chunkHash.digest('hex');
      if (expectedSha256 && actualSha256 !== expectedSha256) {
        fs.rmSync(tmp, { force: true });
        res.status(400).json({ error: `Upload part ${index + 1} failed its checksum and was discarded. It will be re-sent.`, index, checksumMismatch: true });
        return;
      }
      fs.renameSync(tmp, dest);
      // Batch 29: persist the verified client digest in the session
      // meta so completion can re-verify assembly against it. No
      // header = null (unmeasured), never the server hash dressed
      // up as client verification.
      const freshMeta = readSession(dir, meta.uploadId) ?? meta;
      freshMeta.chunkSha256 = sanitizeChunkDigests(freshMeta.chunkSha256, freshMeta.totalChunks);
      freshMeta.chunkSha256[index] = expectedSha256 || null;
      writeSession(dir, freshMeta);
      res.json({ uploadId: meta.uploadId, index, receivedChunks: receivedChunks(dir, meta.uploadId) });
    });
    out.on('error', () => {
      fs.rmSync(tmp, { force: true });
      if (!res.headersSent) res.status(500).json({ error: 'Could not save that upload part. It will be retried.' });
    });
    req.on('error', () => { out.destroy(); fs.rmSync(tmp, { force: true }); });
  });

  app.post('/api/creators/:id/media-upload/:uploadId/complete', async (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
    const dir = stagedVideosDir(ws.id);
    const meta = readSession(dir, req.params.uploadId);
    if (!meta) { res.status(404).json({ error: 'Upload session not found or expired. Start the upload again.' }); return; }
    const received = receivedChunks(dir, meta.uploadId);
    // Batch 28/29: checksum-manifest audit before assembly, now over
    // the digests persisted in the session meta (sanitised on load).
    // Old sessions without digests read unmeasured (warn, disclosed);
    // corrupt session shape or missing parts block assembly.
    const checksumGate = checksumGateForSession({
      totalChunks: meta.totalChunks,
      chunkSize: UPLOAD_CHUNK_BYTES,
      receivedChunks: received,
      chunkSha256: meta.chunkSha256,
      wholeFileSha256: meta.expectedWholeFileSha256 ?? null,
    });
    if (!checksumGate.allowed) {
      const incomplete = received.length !== meta.totalChunks;
      res.status(incomplete ? 409 : 400).json({
        error: incomplete
          ? `Upload is not complete yet (${received.length} of ${meta.totalChunks} parts received). Resume the upload to send the missing parts.`
          : `Upload session is corrupt — ${checksumGate.blocks.join(' ')} Restart the upload.`,
        receivedChunks: received,
      });
      return;
    }
    const detected = uploadExtensionFor(meta.filename, meta.mimeType);
    if (!detected) { res.status(400).json({ error: 'That file format is not supported.' }); return; }
    const dest = path.join(dir, `${meta.uploadId}-src${detected.ext}`);
    try {
      const out = fs.createWriteStream(dest);
      // Batch 29: hash each part and the whole file while assembling
      // so persisted client digests are re-verified against the bytes
      // actually on disk (a part corrupted/tampered after PUT fails
      // here, not later inside FFmpeg).
      const wholeHash = createHash('sha256');
      const corruptParts: number[] = [];
      for (let i = 0; i < meta.totalChunks; i++) {
        const partHash = createHash('sha256');
        await new Promise<void>((resolve, reject) => {
          const inp = fs.createReadStream(path.join(sessionPartsDir(dir, meta.uploadId), `part-${i}`));
          inp.on('data', (chunk: Buffer | string) => { partHash.update(chunk); wholeHash.update(chunk); });
          inp.on('error', reject);
          inp.on('end', resolve);
          inp.pipe(out, { end: false });
        });
        const persisted = meta.chunkSha256?.[i] ?? null;
        if (persisted && partHash.digest('hex') !== persisted) corruptParts.push(i);
      }
      await new Promise<void>((resolve, reject) => { out.end(() => resolve()); out.on('error', reject); });
      const assembled = fs.statSync(dest).size;
      if (assembled !== meta.sizeBytes) {
        fs.rmSync(dest, { force: true });
        res.status(400).json({ error: 'Assembled file size did not match the upload. Restart the upload.' });
        return;
      }
      if (corruptParts.length) {
        // Keep the session so the client re-sends only the bad
        // parts; drop the corrupt part files + their digests so
        // resume actually re-sends them.
        fs.rmSync(dest, { force: true });
        for (const i of corruptParts) {
          fs.rmSync(path.join(sessionPartsDir(dir, meta.uploadId), `part-${i}`), { force: true });
          if (meta.chunkSha256) meta.chunkSha256[i] = null;
        }
        writeSession(dir, meta);
        res.status(409).json({
          error: `Upload part(s) ${corruptParts.map((i) => i + 1).join(', ')} failed checksum re-verification at assembly and were discarded. Resume the upload to re-send them.`,
          receivedChunks: receivedChunks(dir, meta.uploadId),
          checksumMismatch: true,
        });
        return;
      }
      const assembledWholeFileSha256 = wholeHash.digest('hex');
      if (meta.expectedWholeFileSha256 && assembledWholeFileSha256 !== meta.expectedWholeFileSha256) {
        fs.rmSync(dest, { force: true });
        res.status(409).json({
          error: 'Assembled file failed its whole-file checksum — the uploaded bytes do not match the checksum sent at init. Restart the upload.',
          receivedChunks: received,
          checksumMismatch: true,
        });
        return;
      }
      // Batch 29: content sniff on the assembled bytes before the
      // staged file is usable (mismatch blocks every mode; unknown
      // signature agency-blocks / personal-warns).
      const sniff = sniffGateWithStrictGuard({
        filename: meta.filename, headBytes: readHeadBytes(dest), mode: serverMode(req, ws.id),
      });
      if (!sniff.allowed) {
        fs.rmSync(dest, { force: true });
        res.status(400).json({ error: sniff.blocks.join(' ') });
        return;
      }
      // Batch 29: seal the digest record beside the staged file.
      // digestVerified is true only when every chunk digest was
      // client-supplied and re-verified above and the whole-file
      // digest matches; old/partial sessions stay unmeasured.
      const digestRecord = digestRecordWithStrictGuard(buildUploadDigestRecord({
        uploadId: meta.uploadId, filename: meta.filename, sizeBytes: assembled,
        totalChunks: meta.totalChunks, chunkSize: UPLOAD_CHUNK_BYTES,
        chunkSha256: meta.chunkSha256 ?? [],
        expectedWholeFileSha256: meta.expectedWholeFileSha256 ?? null,
        assembledWholeFileSha256,
        chunksReverified: true,
      }));
      try {
        fs.writeFileSync(path.join(dir, `${meta.uploadId}.digests.json`), JSON.stringify(digestRecord));
      } catch { /* sidecar is evidence, not a gate; absence reads unmeasured */ }
      // Batch 31: ffprobe the assembled file after sniff + digest
      // re-verification, before staging is quoted as usable.
      // Blocked / agency-unmeasured = 409; the session is kept so
      // the client can replace parts (blocked) or retry completion
      // once ffprobe exists (unmeasured). Personal-unmeasured warns.
      const probeGate = await probeStagedUpload({
        dir, uploadId: meta.uploadId, stagedPath: dest, filename: meta.filename,
        declaredKind: detected.isImage ? 'image' : 'video',
        sniffedFamily: sniff.sniff.family,
        sizeBytes: assembled,
        wholeFileSha256: assembledWholeFileSha256,
        mode: serverMode(req, ws.id),
      });
      if (!probeGate.allowed) {
        fs.rmSync(dest, { force: true });
        fs.rmSync(path.join(dir, `${meta.uploadId}.digests.json`), { force: true });
        removeProbeSidecar(dir, meta.uploadId);
        res.status(409).json({
          error: probeGate.blocks.join(' '),
          probeVerdict: probeGate.verdict,
          receivedChunks: receivedChunks(dir, meta.uploadId),
        });
        return;
      }
      fs.rmSync(sessionPartsDir(dir, meta.uploadId), { recursive: true, force: true });
      fs.rmSync(sessionMetaPath(dir, meta.uploadId), { force: true });
      res.status(201).json({
        uploadId: meta.uploadId, filename: meta.filename, mimeType: meta.mimeType,
        sizeBytes: assembled, kind: detected.isImage ? 'image' : 'video',
        digestVerified: digestRecord.digestVerified,
        checksumWarnings: [
          ...(digestRecord.digestVerified ? [] : [digestRecord.disclosure]),
          ...probeGate.warnings,
        ],
        sniffDisclosure: sniff.disclosure,
        probeVerdict: probeGate.verdict,
        probeDisclosure: probeGate.disclosure,
      });
    } catch {
      fs.rmSync(dest, { force: true });
      res.status(500).json({ error: 'Could not assemble the uploaded parts. Resume the upload to try again.' });
    }
  });

  app.delete('/api/creators/:id/media-upload/:uploadId', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
    const dir = stagedVideosDir(ws.id);
    const id = req.params.uploadId;
    if (/^staged-[a-z0-9-]+$/.test(id)) {
      fs.rmSync(sessionPartsDir(dir, id), { recursive: true, force: true });
      fs.rmSync(sessionMetaPath(dir, id), { force: true });
      fs.rmSync(path.join(dir, `${id}.digests.json`), { force: true });
      removeProbeSidecar(dir, id);
      for (const f of fs.readdirSync(dir)) {
        if (f.startsWith(`${id}-src`)) fs.rmSync(path.join(dir, f), { force: true });
      }
    }
    res.json({ cancelled: true });
  });

  app.post('/api/creators/:id/reframe-video', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const subjectXNorm = Number(req.body?.subjectXNorm ?? 0.5);
      const subjectYNorm = Number(req.body?.subjectYNorm ?? 0.5);
      const addToMaterials = req.body?.addToMaterials !== false;
      const up = resolveMediaUpload(ws.id, req.body, 'clip.mp4', 'video/mp4', serverMode(req, ws.id));
      if ('error' in up) {
        res.status(up.status).json({ error: up.error || 'Upload a video or image file to reframe to 9:16.' });
        return;
      }
      const clip = await reframeResolvedUpload(ws.id, up, { subjectXNorm, subjectYNorm });

      ws.reframedClips = [clip, ...(ws.reframedClips ?? [])].slice(0, 20);

      if (addToMaterials) {
        // Batch 7: reframed VIDEO registers too (was png-only), with a
        // user-declared visual role for the human-presence lane.
        // Batch 49A: this authenticated creator-upload route is the
        // attestation/provenance for the creator-owned stamp.
        registerCreatorVisualMaterial({ materials: ws.materials, clip, handle: ws.handle, role: req.body?.visualRole, sourceLabel: 'Creator Upload (FFmpeg 9:16 Reframe)', creatorOwnedAttested: true });
      }

      appendAuditEvent(ws, {
        stage: '9:16 Video Reframe',
        action: `Reframed "${clip.sourceFilename}" (${clip.sourceWidth}x${clip.sourceHeight} -> ${clip.outputWidth}x${clip.outputHeight}) via FFmpeg`,
        why: 'Crop horizontal/square creator footage cleanly to vertical 9:16 around the chosen subject position.',
        evidence: clip.trackingHonestNote,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ clip, workspace: ws });
    } catch (err) {
      sendPlainError(res, 400, err, 'FFmpeg 9:16 reframe failed');
    }
  });


// Batch 15C: upload transcript (speech) for caption derivation.
// Accepts array of strings or {text,startSec,endSec} lines; anything
// else is ignored (captions then stay honestly empty, never templated).
function parseUploadTranscript(raw: unknown): Array<string | { text: string; startSec?: number; endSec?: number }> | undefined {
  if (!Array.isArray(raw)) return undefined;
  const lines: Array<string | { text: string; startSec?: number; endSec?: number }> = raw.slice(0, 200).flatMap((line): Array<string | { text: string; startSec?: number; endSec?: number }> => {
    if (typeof line === 'string') return line.trim() ? [line.trim().slice(0, 500)] : [];
    if (line && typeof line === 'object' && typeof (line as any).text === 'string' && (line as any).text.trim()) {
      const startSec = Number((line as any).startSec); const endSec = Number((line as any).endSec);
      return [{ text: String((line as any).text).trim().slice(0, 500),
        ...(Number.isFinite(startSec) ? { startSec } : {}),
        ...(Number.isFinite(endSec) ? { endSec } : {}) }];
    }
    return [];
  });
  return lines.length ? lines : undefined;
}

  // Upload-to-Reel: user media -> FFmpeg 9:16 reframe (existing path) ->
  // deterministic pacing/caption draft -> human approval gate. The media
  // is not AI-analysed; the draft labels that honestly. Auto-publish off.
  app.post('/api/creators/:id/upload-reel', async (req, res) => {
    const processStartedAt = Date.now();
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const up = resolveMediaUpload(ws.id, req.body, 'clip.mp4', 'video/mp4', serverMode(req, ws.id));
      if ('error' in up) {
        res.status(up.status).json({ error: up.error || 'Upload a video or image file to build a reel from.' });
        return;
      }
      const validation = { ok: true, kind: up.kind };
      const avgShotRaw = req.body?.avgShotLengthSec;
      const avgShotLengthSec =
        avgShotRaw == null || avgShotRaw === '' ? null : Number(avgShotRaw);
      if (
        avgShotLengthSec != null &&
        (!Number.isFinite(avgShotLengthSec) || avgShotLengthSec < 0.3 || avgShotLengthSec > 30)
      ) {
        res.status(400).json({ error: 'Learned style pacing must be between 0.3s and 30s per shot.' });
        return;
      }
      const styleLabel = String(req.body?.styleLabel ?? '').trim().slice(0, 120) || undefined;

      const trimStartRaw = Number(req.body?.trimStartSec ?? 0);
      const clip = await reframeResolvedUpload(ws.id, up, {
        subjectXNorm: Number(req.body?.subjectXNorm ?? 0.5),
        subjectYNorm: Number(req.body?.subjectYNorm ?? 0.5),
        focalMode: req.body?.focalMode === 'manual' ? 'manual' : 'auto',
        animateStill: true,
        trimStartSec: Number.isFinite(trimStartRaw) && trimStartRaw > 0 ? trimStartRaw : undefined,
      });
      const isImage = validation.kind === 'image';
      const draftInput = {
        filename: clip.sourceFilename,
        isImage,
        durationSec: clip.durationSec,
        detectedCutsSec: clip.detectedCutsSec,
        silenceStartsSec: clip.silenceStartsSec,
        beatTimestampsSec: clip.beatTimestampsSec,
        framingRetainedPct: clip.framingRetainedPct,
        outputWidth: clip.outputWidth,
        outputHeight: clip.outputHeight,
        title: String(req.body?.title ?? ''),
        topic: String(req.body?.topic ?? ''),
        styleLabel,
        avgShotLengthSec,
        transcript: parseUploadTranscript(req.body?.transcript),
      };
      let draft = buildUploadReelDraft(draftInput);
      // Provider copy + critique when a text provider is configured;
      // template draft stands (labelled) otherwise or on any failure.
      let copySource: 'template' | 'provider' = 'template';
      let copyProviderNote =
        'Template copy: no text provider configured or provider copy unavailable. Add a free GROQ_API_KEY in AI Studio Secrets for AI-written hook/captions.';
      let aiCritique: UploadReelRecord['aiCritique'] = null;
      if (req.body?.aiCopy !== false) {
        const providerCopy = await generateProviderCopy({
          title: draft.title,
          topic: draft.topic,
          sceneCount: draft.scenes.length,
          totalDurationSec: draft.totalDurationSec,
        });
        if (providerCopy) {
          const enhanced = buildUploadReelDraft({
            ...draftInput,
            copyOverride: {
              hook: providerCopy.hook,
              captions: providerCopy.captions,
              voiceLines: providerCopy.voiceLines,
            },
          });
          if (enhanced.blockingIssues.length === 0) {
            draft = enhanced;
            copySource = 'provider';
            copyProviderNote = providerCopy.providerNote;
            aiCritique = providerCopy.critique;
          } else {
            copyProviderNote =
              'Provider copy failed the caption/voice guard, so template copy was kept.';
          }
        }
      }
      await finalizeDraftBurn(ws.id, clip, draft);
      const record: UploadReelRecord = {
        id: `upload-reel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: draft.title,
        topic: draft.topic,
        hook: draft.hook,
        clip,
        isImage,
        scenes: draft.scenes,
        totalDurationSec: draft.totalDurationSec,
        pacingLabel: draft.pacingLabel,
        styleLabel,
        postCaption: draft.postCaption,
        checks: draft.checks,
        lintPassed: draft.lintPassed,
        blockingIssues: draft.blockingIssues,
        licenceNote: draft.licenceNote,
        musicNote: draft.musicNote,
        honestyNotes: draft.honestyNotes,
        transcriptTexts: draft.transcriptTexts,
        transcriptProvenance: draft.transcriptProvenance,
        copySource,
        copyProviderNote,
        aiCritique,
        status: 'pending_approval',
        autoPublishEnabled: false,
        createdAt: new Date().toISOString(),
      };
      registerCreatorVisualMaterial({ materials: ws.materials, clip, handle: ws.handle, role: req.body?.visualRole, creatorOwnedAttested: true }); // batch49A upload-route attestation
      ws.uploadReels = [record, ...(ws.uploadReels ?? [])].slice(0, 20);
      appendAuditEvent(ws, {
        stage: 'Upload to Reel',
        action: `Built upload reel "${record.title}" (${record.scenes.length} scenes, ${record.totalDurationSec}s) from "${clip.sourceFilename}"`,
        why: 'User media reframed to 9:16 and segmented by pacing plan; deterministic captions, no AI analysis of the footage, waiting for human approval.',
        evidence: record.pacingLabel,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({
        uploadReel: record,
        workspace: ws,
        // Synchronous route (one request, no polling): completed trace only,
        // labelled not-live so the panel never implies streaming.
        processLive: false,
        processEvents: buildCompletedTrace([
          { stageLabel: 'Upload to Reel — reframe', narration: `Reframed your ${isImage ? 'image' : 'video'} to 9:16 and found the scene cuts.` },
          { stageLabel: 'Scenes & Pacing Plan', narration: `Split it into ${record.scenes.length} scenes (${record.totalDurationSec}s total).` },
          { stageLabel: 'Hook & captions copy', narration: copySource === 'provider' ? 'A provider wrote the hook and captions; they passed the caption guard.' : 'Template hook and captions were used (no provider copy). This is labelled on the draft.' },
          { stageLabel: 'Checks', narration: record.lintPassed ? 'Caption and pacing checks passed.' : 'Some checks need your eye — see the draft notes.' },
          { stageLabel: 'Draft ready', narration: 'Draft saved for your approval. Nothing posts automatically.' },
        ], processStartedAt, Date.now()),
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? `Could not build a reel from that upload: ${err.message}`
            : 'Could not build a reel from that upload.',
      });
    }
  });


  // Editable hook/captions: template/provider copy is a starting point.
  // Saving re-burns captions from the clean master and returns the
  // draft to pending approval (edits invalidate prior approval).
  app.post('/api/creators/:id/upload-reels/:reelId/copy', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
      const record = (ws.uploadReels ?? []).find((r) => r.id === req.params.reelId);
      if (!record) { res.status(404).json({ error: 'Upload reel not found.' }); return; }
      if (record.status === 'rejected') {
        res.status(409).json({ error: 'Rejected reels cannot be edited. Build a new one.' });
        return;
      }
      const hook = String(req.body?.hook ?? record.hook).trim().slice(0, 70);
      const captions = Array.isArray(req.body?.captions) ? req.body.captions : [];
      if (hook.split(/\s+/).filter(Boolean).length > 9) {
        res.status(400).json({ error: 'Hook must be 9 words or fewer.' });
        return;
      }
      const voiceLines = Array.isArray(req.body?.voiceLines) ? req.body.voiceLines : [];
      record.hook = hook;
      record.scenes = record.scenes.map((scene, i) => ({
        ...scene,
        onScreenCaption:
          i === 0
            ? hook
            : String(captions[i] ?? scene.onScreenCaption).trim().slice(0, 80) ||
              scene.onScreenCaption,
        voiceoverLine:
          String(voiceLines[i] ?? scene.voiceoverLine).trim().slice(0, 90) ||
          scene.voiceoverLine,
      }));
      // Recompute lint/checks from the edited copy: a fixed draft must
      // become approvable, and an edit that breaks the guard must
      // block approval again (stale lint was the 11 Dec P1).
      const relint = recomputeUploadReelLint({
        hook: record.hook,
        scenes: record.scenes,
        postCaption: record.postCaption,
        checks: record.checks,
        // Batch 17: recorded transcript provenance — subtitle scenes
        // relint as subtitles; legacy records (no provenance) keep
        // the full authored-caption guard.
        transcriptTexts: record.transcriptTexts,
        transcriptProvenance: record.transcriptProvenance,
      });
      record.lintPassed = relint.lintPassed;
      record.blockingIssues = relint.blockingIssues;
      record.checks = relint.checks;
      record.copySource = 'template';
      record.copyProviderNote = 'Hook/captions edited by the creator.';
      await finalizeDraftBurn(ws.id, record.clip, record);
      record.status = 'pending_approval';
      record.decidedAt = undefined;
      record.approvedContentFingerprint = undefined;
      // If this draft belongs to an agency clip, the edit also
      // withdraws BOTH agency approval stages — internal and client
      // approved the previous copy, not this one.
      const agencyClip = findAgencyClipForUploadReel(ws.agencyClipDrafts, record.id);
      const agencyReset = agencyClip ? agencyClipResetAfterEdit(agencyClip) : null;
      if (agencyClip && agencyReset) {
        Object.assign(agencyClip, agencyReset);
      }
      appendAuditEvent(ws, {
        stage: 'Upload to Reel',
        action: `Edited hook/captions on "${record.title}" and re-burned export; back to pending approval${agencyReset ? ' and agency internal+client approval withdrawn' : ''}`,
        why: 'Creator-edited copy replaces template/provider text; approval must be re-earned.',
        evidence: record.clip.captionBurnNote ?? '',
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ uploadReel: record, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Copy edit failed');
    }
  });

  app.post('/api/creators/:id/upload-reels/:reelId/decision', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const record = (ws.uploadReels ?? []).find((r) => r.id === req.params.reelId);
      if (!record) {
        res.status(404).json({ error: 'Upload reel not found.' });
        return;
      }
      const action = String(req.body?.action ?? '') as UploadReelDecision;
      if (!['approve', 'rework', 'reject'].includes(action)) {
        res.status(400).json({ error: 'Action must be "approve", "rework" or "reject".' });
        return;
      }
      // Agency-owned drafts are decided ONLY through the two-stage
      // agency gate. Approving one here would bypass client approval
      // and the authorization re-check.
      const owningAgencyClip = findAgencyClipForUploadReel(ws.agencyClipDrafts, record.id);
      if (owningAgencyClip) {
        res.status(409).json({
          error: `This draft belongs to an agency clip for ${owningAgencyClip.clientName}. Decide it in Agency Clients (internal approval, then client approval), not here.`,
        });
        return;
      }
      const mode0 = serverMode(req, ws.id);
      const result = decideUploadReel(mode0 === 'personal' ? { ...record, lintPassed: true } : record, action);
      if (!result.ok || !result.status) {
        res.status(409).json({ error: result.error ?? 'That decision is not allowed.' });
        return;
      }
      // Mode applies only to the owner's own drafts: agency-owned
      // drafts were already refused above, so personal mode can
      // never bypass agency authorization/client approval.
      const mode = serverMode(req, ws.id);
      let attestationNote = '';
      let licenceWarnings: string[] = [];
      let attestationRecorded = false;
      if (action === 'approve') {
        // Batch 40: the ack must arrive as the exact typed phrase
        // string. Never String()-coerce: a forged array [phrase],
        // boolean or object is not an acknowledgement.
        const licenceAck = typeof req.body?.licenceAck === 'string' ? req.body.licenceAck : undefined;
        const licenceGate = approvalLicenceGateForMode(mode, record.licenceNote, licenceAck);
        if (!licenceGate.ok) { res.status(409).json({ error: licenceGate.blockedReasons[0], warnings: licenceGate.warnings }); return; }
        licenceWarnings = licenceGate.warnings;
        attestationRecorded = licenceGate.attestationRecorded;
        if (licenceGate.attestationRecorded) {
          attestationNote = mode === 'personal'
            ? ` ${PERSONAL_LABEL}; owner attestation recorded. Rights are not cleared by this attestation.`
            : ' Licence-risk acknowledgement recorded. Rights are not cleared by this acknowledgement.';
        } else if (licenceWarnings.length) {
          attestationNote = ` ${licenceWarnings.join(' ')}`;
        }
        if (licenceGate.attestationRecorded && licenceWarnings.length) {
          attestationNote += ` ${licenceWarnings.join(' ')}`;
        }
      }
      // Batch 27 safety audit: never bind corrupt approvable content.
      if (action === 'approve') {
        const uploadSafety = uploadReelApprovalSafety(record);
        const strictUploadApproval = strictApprovalContentAudit(
          uploadReelApprovalContent(record, 'upload_reel_v2')
        );
        if (strictUploadApproval.verdict === 'block') {
          res.status(409).json({
            error: `Approvable content is corrupt — approval is blocked until the record is repaired. ${strictUploadApproval.reasons[0] ?? ''}`,
          });
          return;
        }
        if (uploadSafety.corruptPaths.length > 0) {
          res.status(409).json({
            error: `Approvable content is corrupt at ${uploadSafety.corruptPaths.join(', ')} — approval is blocked until the record is repaired.`,
          });
          return;
        }
      }
      record.status = result.status;
      record.decisionNote = String(req.body?.note ?? '').trim().slice(0, 300) || undefined;
      record.decidedAt = new Date().toISOString();
      record.approvedContentFingerprint =
        result.status === 'approved' ? uploadReelApprovalFingerprint(record) : undefined;
      appendAuditEvent(ws, {
        stage: 'Upload to Reel',
        action: `Upload reel "${record.title}" -> ${record.status} (auto-publish remains OFF)`,
        why: 'Human approval gate for user-uploaded media; approval unlocks download/manual handover only, never auto-posting.',
        evidence: (record.decisionNote || record.pacingLabel) + attestationNote,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ uploadReel: record, workspace: ws, licenceWarnings, attestationRecorded });
    } catch (err) {
      sendPlainError(res, 500, err, 'Decision failed');
    }
  });


  // ── PR Agency Client Library ───────────────────────────────────────────
  // Agencies clip their clients' own videos under recorded
  // authorization. Library records are server-side metadata; nothing
  // is scraped or downloaded from YouTube/Instagram. A footage draft
  // exists only when the file is supplied (or, later, when official
  // creator-granted OAuth connection is configured and used).
  // No valid authorization = no clip actions (409). Two-stage
  // approval: agency internal, then creator client. Auto-publish OFF.

  app.get('/api/creators/:id/agency/audit.csv', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
      sendAgencyAuditCsv(res, ws);
    } catch (err) { sendPlainError(res, 500, err, 'Audit export failed'); }
  });

  app.get('/api/creators/:id/agency/oauth-status', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      res.json({ oauth: strictOauthConfigStatus(process.env).value?.platforms ?? oauthConfigStatus(process.env) });
    } catch (err) {
      sendPlainError(res, 500, err, 'OAuth status failed');
    }
  });

  app.post('/api/creators/:id/agency/clients', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const now = new Date().toISOString();
      const validation = validateAgencyClientInput(req.body ?? {}, now);
      if (!validation.ok || !validation.client) {
        res.status(400).json({ error: validation.errors.join(' ') });
        return;
      }
      const client: AgencyClientRecord = {
        id: `agency-client-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...validation.client,
        createdAt: now,
        updatedAt: now,
      };
      ws.agencyClients = [client, ...(ws.agencyClients ?? [])].slice(0, 50);
      appendAuditEvent(ws, {
        stage: 'Agency Clients',
        action: `Added agency client "${client.name}"${client.authorization ? ` (authorized by ${client.authorization.authorisedBy} for ${client.authorization.platforms.join(' + ')} until ${client.authorization.expiresAt})` : ' (no authorization recorded yet)'}`,
        why: 'PR agency client workspace: clipping client content requires recorded, unexpired authorization.',
        evidence: [client.youtubeChannel, client.instagramHandle].filter(Boolean).join(' · '),
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ client, workspace: ws });
    } catch (err) {
      sendPlainError(res, 400, err, 'Could not add client.');
    }
  });

  app.put('/api/creators/:id/agency/clients/:clientId', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const existing = (ws.agencyClients ?? []).find((c) => c.id === req.params.clientId);
      if (!existing) {
        res.status(404).json({ error: 'Agency client not found.' });
        return;
      }
      const now = new Date().toISOString();
      const validation = validateAgencyClientInput(req.body ?? {}, now);
      if (!validation.ok || !validation.client) {
        res.status(400).json({ error: validation.errors.join(' ') });
        return;
      }
      Object.assign(existing, validation.client, { updatedAt: now });
      // PR59: revocation/removal kills outstanding creator tokens now.
      if (!existing.authorization || existing.authorization.revokedAt) {
        invalidateClientApprovalTokens(ws, existing.id);
      }
      appendAuditEvent(ws, {
        stage: 'Agency Clients',
        action: `Updated agency client "${existing.name}"${existing.authorization ? ` (authorization until ${existing.authorization.expiresAt})` : ' (authorization removed)'}`,
        why: 'Client details/authorization maintained by the agency; expiry blocks new clips server-side.',
        evidence: existing.campaignName || existing.name,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ client: existing, workspace: ws });
    } catch (err) {
      sendPlainError(res, 400, err, 'Could not update client.');
    }
  });

  app.post('/api/creators/:id/agency/clients/:clientId/library', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const client = (ws.agencyClients ?? []).find((c) => c.id === req.params.clientId);
      if (!client) {
        res.status(404).json({ error: 'Agency client not found.' });
        return;
      }
      const platform = String(req.body?.platform ?? '') as AgencyPlatform | 'upload';
      if (!['youtube', 'instagram', 'upload'].includes(platform)) {
        res.status(400).json({ error: 'Platform must be youtube, instagram, or upload.' });
        return;
      }
      let sourceUrl = String(req.body?.sourceUrl ?? '').trim().slice(0, 500);
      let title = String(req.body?.title ?? '').trim().slice(0, 140);
      if (platform === 'youtube' || platform === 'instagram') {
        const urlOk =
          platform === 'youtube'
            ? /^https:\/\/(www\.)?(youtube\.com\/(watch\?v=|shorts\/)|youtu\.be\/)[\w-]{6,}/.test(sourceUrl)
            : /^https:\/\/(www\.)?instagram\.com\/(reel|p)\/[\w-]+/.test(sourceUrl);
        if (!urlOk) {
          res.status(400).json({
            error: `Paste a single ${platform === 'youtube' ? 'YouTube watch/Shorts' : 'Instagram reel/post'} URL from ${client.name}\u2019s account.`,
          });
          return;
        }
        title = title || `${platform === 'youtube' ? 'YouTube' : 'Instagram'} library item`;
      } else if (!title) {
        res.status(400).json({ error: 'Give the uploaded library item a title.' });
        return;
      }
      const durationRaw = req.body?.durationSec;
      const durationSec =
        durationRaw == null || durationRaw === '' ? undefined : Number(durationRaw);
      if (durationSec != null && (!Number.isFinite(durationSec) || durationSec <= 0)) {
        res.status(400).json({ error: 'Duration must be a positive number of seconds.' });
        return;
      }
      const oauth = (strictOauthConfigStatus(process.env).value?.platforms ?? oauthConfigStatus(process.env)).find((p) => p.platform === platform);
      const item: AgencyLibraryItemRecord = {
        id: `agency-lib-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        clientId: client.id,
        platform,
        sourceUrl,
        title,
        durationSec,
        importStatus:
          platform !== 'upload' && oauth?.configured ? 'import_pending' : 'metadata_only',
        notes: [
          platform === 'upload'
            ? 'Library record for a client file the agency holds; supply the file when building a clip.'
            : 'Metadata only — nothing was scraped or downloaded. The footage lives on the client\u2019s account until the file is supplied or official OAuth connection is configured.',
        ],
        createdAt: new Date().toISOString(),
      };
      ws.agencyLibrary = [item, ...(ws.agencyLibrary ?? [])].slice(0, 200);
      appendAuditEvent(ws, {
        stage: 'Agency Clients',
        action: `Registered ${platform} library item "${item.title}" for ${client.name} (${item.importStatus})`,
        why: 'Server-side library record; client footage stays on the client account, no scraping/downloading.',
        evidence: sourceUrl || item.title,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ item, workspace: ws });
    } catch (err) {
      sendPlainError(res, 400, err, 'Could not register library item.');
    }
  });

  app.post('/api/creators/:id/agency/clients/:clientId/clips', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const client = (ws.agencyClients ?? []).find((c) => c.id === req.params.clientId);
      if (!client) {
        res.status(404).json({ error: 'Agency client not found.' });
        return;
      }
      const item = (ws.agencyLibrary ?? []).find(
        (i) => i.id === String(req.body?.libraryItemId ?? '') && i.clientId === client.id
      );
      if (!item) {
        res.status(404).json({ error: 'Library item not found for this client.' });
        return;
      }
      // Authorization gate first: no valid authorization, no clip action.
      const verdict = checkAuthorization(client, item.platform);
      if (!verdict.ok) {
        res.status(409).json({ error: verdict.error, authorizationState: verdict.state });
        return;
      }
      // Batch41 defence-in-depth: strict guard re-checks attestation
      // freshness / expiry horizon / handle identity.
      const strictVerdict = strictCheckAuthorization(client, item.platform, Date.now());
      if (strictVerdict.verdict === 'block') {
        res.status(409).json({ error: strictVerdict.reasons[0], authorizationState: 'invalid' });
        return;
      }
      const segment = validateClipSegment(
        req.body?.segmentStartSec,
        req.body?.segmentEndSec,
        item.durationSec
      );
      if (!segment.ok || segment.startSec == null || segment.endSec == null) {
        res.status(400).json({ error: segment.error });
        return;
      }
      const topic =
        String(req.body?.topic ?? '').trim().slice(0, 80) || item.title.slice(0, 80);
      const caption = String(req.body?.caption ?? '').trim().slice(0, 200);
      const descriptionText = caption || topic;
      const styleLabel = String(req.body?.styleLabel ?? '').trim().slice(0, 120) || undefined;
      const avgShotRaw = req.body?.avgShotLengthSec;
      const avgShotLengthSec =
        avgShotRaw == null || avgShotRaw === '' ? null : Number(avgShotRaw);
      if (
        avgShotLengthSec != null &&
        (!Number.isFinite(avgShotLengthSec) || avgShotLengthSec < 0.3 || avgShotLengthSec > 30)
      ) {
        res.status(400).json({ error: 'Learned style pacing must be between 0.3s and 30s per shot.' });
        return;
      }

      const fileSupplied = Boolean(String(req.body?.base64Data ?? '') || String(req.body?.uploadId ?? ''));
      const footage = canBuildFootageDraft(item, fileSupplied);
      const now = new Date().toISOString();
      let uploadReel: UploadReelRecord | undefined;
      let pacingLabel: string | undefined;
      const honestyNotes: string[] = [
        'Client-authorized clipping under the authorization snapshotted on this draft; ProofCut did not independently verify the agreement.',
        'Auto-publish is OFF. Approval (agency internal, then creator client) unlocks download/manual posting only.',
      ];

      if (footage.ok && fileSupplied) {
        const up = resolveMediaUpload(ws.id, req.body, 'client-clip.mp4', 'video/mp4', serverMode(req, ws.id));
        if ('error' in up) {
          res.status(up.status).json({ error: up.error || 'Upload the client file to build this clip.' });
          return;
        }
        const validation = { ok: true, kind: up.kind };
        const clip = await reframeResolvedUpload(ws.id, up, {
          subjectXNorm: Number(req.body?.subjectXNorm ?? 0.5),
          subjectYNorm: Number(req.body?.subjectYNorm ?? 0.5),
          focalMode: req.body?.focalMode === 'manual' ? 'manual' : 'auto',
          animateStill: true,
          trimStartSec: segment.startSec,
          trimEndSec: segment.endSec,
        });
        const draft = buildUploadReelDraft({
          filename: clip.sourceFilename,
          isImage: validation.kind === 'image',
          durationSec: clip.durationSec,
          detectedCutsSec: clip.detectedCutsSec,
        silenceStartsSec: clip.silenceStartsSec,
        beatTimestampsSec: clip.beatTimestampsSec,
          framingRetainedPct: clip.framingRetainedPct,
          outputWidth: clip.outputWidth,
          outputHeight: clip.outputHeight,
          title: String(req.body?.title ?? '').trim() || `${client.name}: ${topic}`,
          topic,
          styleLabel,
          avgShotLengthSec,
          transcript: parseUploadTranscript(req.body?.transcript),
        });
        pacingLabel = draft.pacingLabel;
        await finalizeDraftBurn(ws.id, clip, draft);
        uploadReel = {
          id: `upload-reel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: draft.title,
          topic: draft.topic,
          hook: draft.hook,
          clip,
          isImage: validation.kind === 'image',
          scenes: draft.scenes,
          totalDurationSec: draft.totalDurationSec,
          pacingLabel: draft.pacingLabel,
          styleLabel,
          postCaption: {
            ...draft.postCaption,
            text: caption || draft.postCaption.text,
          },
          checks: [
            ...draft.checks,
            {
              id: 'agency_authorization',
              label: 'Client authorization',
              status: 'pass',
              detail: `Authorized by ${client.authorization?.authorisedBy} for ${client.authorization?.platforms.join(' + ')} until ${client.authorization?.expiresAt}. Source: ${item.sourceUrl || item.title}.`,
            },
          ],
          lintPassed: draft.lintPassed,
          blockingIssues: draft.blockingIssues,
          licenceNote: AGENCY_LICENCE_NOTE,
          musicNote: draft.musicNote,
          honestyNotes: [...honestyNotes, ...draft.honestyNotes],
          transcriptTexts: draft.transcriptTexts,
          transcriptProvenance: draft.transcriptProvenance,
          status: 'pending_approval',
          autoPublishEnabled: false,
          createdAt: now,
        };
        ws.uploadReels = [uploadReel, ...(ws.uploadReels ?? [])].slice(0, 20);
        item.importStatus = nextImportStatus(item.importStatus, 'draft_built', { fileSupplied: true });
        honestyNotes.push(
          `Segment ${segment.startSec}s–${segment.endSec}s was trimmed from the supplied file and reframed to 9:16; captions derive from supplied transcript speech or stay honestly empty (no template captions), media was not AI-analysed.`
        );
      } else {
        honestyNotes.push(
          footage.error ??
            'Clip plan only — no footage file yet, so nothing here can be approved or posted.'
        );
      }

      const record: AgencyClipDraftRecord = {
        id: `agency-clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        clientId: client.id,
        clientName: client.name,
        libraryItemId: item.id,
        platform: item.platform,
        sourceUrl: item.sourceUrl,
        sourceTitle: item.title,
        segmentStartSec: segment.startSec,
        segmentEndSec: segment.endSec,
        topic,
        caption,
        pacingLabel,
        styleLabel,
        uploadReelId: uploadReel?.id,
        status: uploadReel ? 'pending_internal_approval' : 'clip_plan',
        authorizationSnapshot: authorizationSnapshot(client),
        licenceNote: AGENCY_LICENCE_NOTE,
        descriptionText,
        honestyNotes,
        autoPublishEnabled: false,
        createdAt: now,
      };
      ws.agencyClipDrafts = [record, ...(ws.agencyClipDrafts ?? [])].slice(0, 100);
      appendAuditEvent(ws, {
        stage: 'Agency Clients',
        action: uploadReel
          ? `Built agency clip draft for ${client.name} from "${item.title}" (${segment.startSec}s–${segment.endSec}s), pending internal then client approval`
          : `Recorded agency clip plan for ${client.name} from "${item.title}" (${segment.startSec}s–${segment.endSec}s), pending media file`,
        why: 'Client-authorized clipping with authorization + source recorded; no scraping/downloading; auto-publish OFF.',
        evidence: `${item.sourceUrl || item.title} · authorized until ${client.authorization?.expiresAt}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({
        clip: record,
        uploadReel: uploadReel ?? null,
        warnings: segment.warnings,
        workspace: ws,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? `Could not create that agency clip: ${err.message}`
            : 'Could not create that agency clip.',
      });
    }
  });


  app.post('/api/creators/:id/agency/clips/:clipId/approval-token', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
    const record = (ws.agencyClipDrafts ?? []).find((c) => c.id === req.params.clipId);
    if (!record) { res.status(404).json({ error: 'Agency clip not found.' }); return; }
    if (record.status !== 'pending_client_approval') {
      res.status(409).json({ error: `Creator approval token can only be issued after internal approval (clip is "${record.status}").` }); return;
    }
    const issued = issueApprovalToken({ clientId: record.clientId, clipId: record.id });
    record.approvalTokenRecord = issued.record;
    saveCreatorWorkspace(ws);
    // Raw token returned once, never logged or stored.
    res.json({ approvalToken: issued.token, expiresAt: issued.record.expiresAt, clipId: record.id, reviewPath: `/review/${req.params.id}/${record.id}#token=${encodeURIComponent(issued.token)}` });
  });

  app.get('/api/creators/:id/asset-registry', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
    const registry = buildAssetRegistry((ws.materials ?? []) as unknown as Parameters<typeof buildAssetRegistry>[0]);
    res.json({ entries: registry.entries, flagged: registry.flagged, note: 'Licence unknown is never commercial-allowed.' });
  });

  app.post('/api/creators/:id/agency/clips/:clipId/decision', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const record = (ws.agencyClipDrafts ?? []).find((c) => c.id === req.params.clipId);
      if (!record) {
        res.status(404).json({ error: 'Agency clip not found.' });
        return;
      }
      const actor = String(req.body?.actor ?? '') as AgencyDecisionActor;
      // PR59: internal decisions need member identity when configured;
      // client decisions are capability-token scoped (gate below).
      if (actor === 'internal') {
        const cfg = parseIdentityConfig(process.env);
        if (identityConfigured(cfg)) {
          const role = roleFor(cfg, req.params.id, (req as any).identity?.userId ?? null);
          if (role !== 'owner' && role !== 'editor') {
            res.status(403).json({ error: 'Internal agency decisions require an owner/editor identity in this workspace.', code: 'WORKSPACE_FORBIDDEN' });
            return;
          }
        }
      }
      const action = String(req.body?.action ?? '') as AgencyDecisionAction;
      if (!['internal', 'client'].includes(actor) || !['approve', 'rework', 'reject'].includes(action)) {
        res.status(400).json({
          error: 'Decision needs actor "internal" or "client" and action "approve", "rework" or "reject".',
        });
        return;
      }
      // Client decisions require the issued approval token when one exists
      // (hash-only storage, single-use, expiry). Internal stage unaffected.
      if (actor === 'client' && !record.approvalTokenRecord) {
        res.status(403).json({ error: 'Creator decisions (approve, rework, reject) require a single-use approval token issued to the creator. Staff attestation alone cannot decide for the client. Issue a token first.' });
        return;
      }
      if (actor === 'client' && record.approvalTokenRecord) {
        const presented = String(req.body?.approvalToken ?? '');
        const linkedForGate = record.uploadReelId ? ((ws.uploadReels ?? []).find((r) => r.id === record.uploadReelId) ?? null) : null;
        const verdict = creatorReviewGate({ ws, record, presentedToken: presented, ...creatorReviewBinding(record, linkedForGate) });
        if (!verdict.ok) { res.status(verdict.status).json({ error: verdict.reason, code: verdict.code }); return; }
      }
      // Hard gates on top of the two-stage state machine: current
      // authorization re-check, failing checks block both stages, and
      // client approval must match the fingerprint bound internally.
      const client = (ws.agencyClients ?? []).find((c) => c.id === record.clientId) ?? null;
      const linkedReel = record.uploadReelId
        ? ((ws.uploadReels ?? []).find((r) => r.id === record.uploadReelId) ?? null)
        : null;
      const result = agencyDecisionGate({
        clip: record,
        client,
        linkedReel,
        linkedReelFingerprint: linkedReel ? uploadReelApprovalFingerprint(linkedReel) : null,
        legacyLinkedReelFingerprint: linkedReel
          ? legacyUploadReelApprovalFingerprint(linkedReel)
          : null,
        actor,
        action,
      });
      if (!result.ok || !result.status) {
        res.status(409).json({ error: result.error ?? 'That decision is not allowed.' });
        return;
      }
      // Final approval must land on a draft still pending its human
      // gate; never silently diverge clip-approved / reel-not.
      if (result.status === 'approved' && linkedReel && linkedReel.status !== 'pending_approval') {
        res.status(409).json({
          error: `The linked draft is "${linkedReel.status}", not pending approval, so this clip cannot be final-approved. Rebuild or re-decide the draft first.`,
        });
        return;
      }
      record.status = result.status;
      const note = String(req.body?.note ?? '').trim().slice(0, 300) || undefined;
      if (actor === 'internal') record.internalDecisionNote = note;
      else record.clientDecisionNote = note;
      record.decidedAt = new Date().toISOString();
      if (actor === 'client' && record.approvalTokenRecord) record.approvalTokenRecord.usedAt = record.decidedAt;
      if (action === 'approve' && actor === 'internal') {
        record.internalApprovedFingerprint = result.fingerprint;
      }
      // Batch 27: legacy internal approval dual-verified at the client
      // stage re-binds to v2 here, so it is never legacy-verified twice.
      if (result.rebindInternalFingerprint) {
        record.internalApprovedFingerprint = result.rebindInternalFingerprint;
        appendAuditEvent(ws, {
          stage: 'Agency Clients',
          action: `Internal approval fingerprint re-bound to v2 for ${record.clientName}`,
          why: 'Legacy internal approval dual-verified once and the safety audit passed; future checks verify the v2 fingerprint only.',
          evidence: `Binding state ${result.bindingState}; v2 fingerprint ${result.rebindInternalFingerprint}.`,
          costUsd: 0,
          costInr: 0,
        });
      }
      if (result.status === 'approved') {
        record.approvedContentFingerprint = result.fingerprint;
      }
      // Keep the linked upload reel's human gate in step at EVERY
      // terminal-ish outcome, not just approval: an agency-rejected
      // or rework clip must not leave an approvable draft behind.
      if (linkedReel && result.status === 'approved') {
        linkedReel.status = 'approved';
        linkedReel.decidedAt = record.decidedAt;
        linkedReel.decisionNote = 'Approved by agency internal review and creator client.';
        linkedReel.approvedContentFingerprint = uploadReelApprovalFingerprint(linkedReel);
      } else if (linkedReel && result.status === 'rework_requested') {
        linkedReel.status = 'rework_requested';
        linkedReel.decidedAt = record.decidedAt;
        linkedReel.decisionNote = `Rework requested at ${actor} review.`;
        linkedReel.approvedContentFingerprint = undefined;
      } else if (linkedReel && result.status === 'rejected') {
        linkedReel.status = 'rejected';
        linkedReel.decidedAt = record.decidedAt;
        linkedReel.decisionNote = `Rejected at ${actor} review.`;
        linkedReel.approvedContentFingerprint = undefined;
      }
      appendAuditEvent(ws, {
        stage: 'Agency Clients',
        action: `Agency clip for ${record.clientName}: ${actor} ${action} -> ${record.status} (auto-publish remains OFF)`,
        why: 'Two-stage approval: agency internal, then creator client. Approval unlocks download/manual posting only.',
        evidence: note || record.sourceUrl || record.sourceTitle,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ clip: record, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Decision failed');
    }
  });



  // Creator review link: real page, token verified server-side,
  // decision posts to the existing two-stage gate. Token never logged.
  app.get('/api/review/:creatorId/:clipId', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.creatorId);
    const record = (ws?.agencyClipDrafts ?? []).find((c: any) => c.id === req.params.clipId);
    const linkedReel = record?.uploadReelId ? (ws?.uploadReels ?? []).find((r: any) => r.id === record.uploadReelId) : null;
    const verdict = creatorReviewGate({ ws, record, presentedToken: String(req.headers['x-proofcut-review-token'] ?? ''), ...creatorReviewBinding(record, linkedReel) });
    if (!verdict.ok) { res.status(verdict.status).json({ error: verdict.reason, code: verdict.code }); return; }
    const previewUrl = linkedReel?.clip?.outputFilename ? `/api/review/${req.params.creatorId}/${record!.id}/preview` : null;
    res.json({ clipId: record!.id, clientName: record!.clientName, sourceTitle: record!.sourceTitle, status: record!.status, expiresAt: record!.approvalTokenRecord!.expiresAt, autoPublish: false, previewUrl });
  });

  // Token-scoped creator preview: the ONLY pre-approval delivery path,
  // bound to a valid single-use approval token for this clip.
  app.get('/api/review/:creatorId/:clipId/preview', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.creatorId);
    const record = (ws?.agencyClipDrafts ?? []).find((c: any) => c.id === req.params.clipId);
    const linkedReel = record?.uploadReelId ? (ws?.uploadReels ?? []).find((r: any) => r.id === record.uploadReelId) : null;
    const verdict = creatorReviewGate({ ws, record, presentedToken: String(req.headers['x-proofcut-review-token'] ?? ''), ...creatorReviewBinding(record, linkedReel) });
    if (!verdict.ok) { res.status(verdict.status).json({ error: verdict.reason, code: verdict.code }); return; }
    const filename = linkedReel?.clip?.outputFilename;
    if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) { res.status(404).json({ error: 'No preview file for this clip yet.' }); return; }
    for (const sub of ['media', 'videos']) {
      const dir = path.resolve(process.cwd(), 'data', 'creators', req.params.creatorId, sub);
      const full = path.resolve(dir, filename);
      if (full.startsWith(dir + path.sep) && fs.existsSync(full)) {
        res.setHeader('Cache-Control', 'no-store');
        res.sendFile(full);
        return;
      }
    }
    res.status(404).json({ error: 'Preview file not found.' });
  });

  app.get('/review/:creatorId/:clipId', (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ProofCut creator review</title></head>
<body style="font-family:system-ui;max-width:640px;margin:40px auto;padding:0 16px;color:#171A2E">
<h1>Creator review</h1><p id="info">Checking your review link…</p>
<video id="preview" controls playsinline style="width:100%;max-height:70vh;background:#000" hidden></video>
<div id="actions" hidden>
<button id="approve" style="min-height:44px;padding:0 20px;background:#B92C14;color:#fff;border:0;font-weight:600">Approve</button>
<button id="rework" style="min-height:44px;padding:0 20px">Request rework</button>
<button id="reject" style="min-height:44px;padding:0 20px">Reject</button></div>
<p id="msg" role="status"></p>
<p style="color:#454B66;font-size:14px">Approval unlocks download/manual posting only. Auto-publish stays off.</p>
<script>
const q=new URLSearchParams(location.hash.slice(1));const token=q.get('token')||'';history.replaceState(null,'',location.pathname);
const parts=location.pathname.split('/');const creatorId=parts[2],clipId=parts[3];
fetch('/api/review/'+creatorId+'/'+clipId,{headers:{'x-proofcut-review-token':token}}).then(async r=>{
 const d=await r.json();
 if(!r.ok){document.getElementById('info').textContent=d.error||'Review link invalid.';return;}
 document.getElementById('info').textContent='Clip for '+d.clientName+': '+(d.sourceTitle||d.clipId)+' · status '+d.status;
 if(d.previewUrl){fetch(d.previewUrl,{headers:{'x-proofcut-review-token':token}}).then(r=>r.blob()).then(b=>{const v=document.getElementById('preview');v.src=URL.createObjectURL(b);v.hidden=false;});}
 document.getElementById('actions').hidden=false;
}).catch(()=>{document.getElementById('info').textContent='Could not check review link.';});
for(const action of ['approve','rework','reject']){
 document.getElementById(action).onclick=async()=>{
  const r=await fetch('/api/creators/'+creatorId+'/agency/clips/'+clipId+'/decision',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({actor:'client',action,approvalToken:token})});
  const d=await r.json().catch(()=>({}));
  document.getElementById('msg').textContent=r.ok?('Recorded: '+action+'. Thank you.'):(d.error||'Decision failed.');
  if(r.ok)document.getElementById('actions').hidden=true;
 };
}
</script></body></html>`);
  });

  app.post('/api/creators/:id/reels/:runId/render-webm', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }

      const includeMusic = req.body?.includeMusic !== false;
      const karaokeAllowed: KaraokeCaptionStyleId[] = ['quiet_11pm', 'bold_pop', 'minimal', 'hinglish'];
      const karaokeStyle = karaokeAllowed.includes(req.body?.karaokeStyle)
        ? (req.body.karaokeStyle as KaraokeCaptionStyleId)
        : undefined;
      const captionAnimationOverride = CAPTION_ANIMATION_IDS.includes(
        req.body?.captionAnimationOverride as CaptionAnimationStyleId
      )
        ? (req.body.captionAnimationOverride as CaptionAnimationStyleId)
        : undefined;
      const transitionOverride =
        req.body?.transitionOverride === 'crossfade' ||
        req.body?.transitionOverride === 'whip_pan' ||
        req.body?.transitionOverride === 'zoom_cut'
          ? (req.body.transitionOverride as SceneTransitionType)
          : undefined;

      // Batch 68: a supplied unknown preset id refuses (400, value
      // withheld) instead of silently rendering the default frame;
      // an omitted id keeps the explicit vertical default.
      const requestedPresetId = typeof req.body?.exportPresetId === 'string'
        ? req.body.exportPresetId : undefined;
      const preset = requestedPresetId === undefined
        ? exportPreset('vertical_9_16') : exportPreset(requestedPresetId);
      if (!preset) {
        res.status(400).json({
          error: 'Unknown export preset (value withheld) — choose a listed frame size; nothing was rendered.',
          code: 'EXPORT_PRESET_UNKNOWN',
        });
        return;
      }
      // PR59 authoritative manifest, sealed BEFORE rendering from the
      // assets this run actually references. Agency rights/identity
      // failures block before any encoding work or file exists.
      const renderMode = serverMode(req, ws.id);
      const registryEntries = buildAssetRegistry((ws.materials ?? []) as any).entries as any;
      const referencedAssetIds = referencedAssetIdsForRun(run, ws.materials ?? []);
      // Batch41 defence-in-depth: duplicate/corrupt material ids or
      // corrupt asset references block export before encoding — a
      // creator claim must never select a stock twin.
      const strictRefs = strictReferencedAssetIds(run, ws.materials ?? []);
      if (strictRefs.verdict === 'block') {
        res.status(409).json({
          error: `Asset references are ambiguous/corrupt — export is blocked until the material records are repaired. ${strictRefs.reasons[0] ?? ''}`,
          code: 'ASSET_REFERENCES_AMBIGUOUS',
        });
        return;
      }
      // Batch 8: seal the voice-source disclosure with the export and
      // gate a stale guided take (script changed after recording):
      // agency blocks, personal renders with a warning.
      const guidedTake = refreshGuidedTakeStaleness(run);
      if (guidedTake?.status === 'stale' && renderMode === 'agency') {
        res.status(409).json({ error: 'Guided voice take is stale: the script changed after recording, so voice and script no longer match. Re-record to the current script before agency export.', code: 'GUIDED_TAKE_STALE' });
        return;
      }
      // 20 Dec panel fix: script-binding mismatch/unbound human
      // audio blocks render in BOTH modes before any encoding --
      // personal mode no longer renders a voice reading a different
      // script than the scenes claim.
      const renderBindingBlock = voiceScriptBindingBlockReason(run);
      if (renderBindingBlock) {
        res.status(409).json({ error: renderBindingBlock, code: 'VOICE_SCRIPT_MISMATCH' });
        return;
      }
      const voiceDisclosure = correctRunDisclosure(run as Parameters<typeof correctRunDisclosure>[0]);
      // Batch 35: export itself refuses a blocked (unknown/cloned)
      // voice before any encoding work, in personal mode too —
      // previously only the pack/manifest surfaced it and personal
      // renders shipped with a warning.
      if (voiceDisclosure.blocked) {
        res.status(409).json({
          error: voiceBlockedGateReason(run as Parameters<typeof voiceBlockedGateReason>[0])
            ?? 'Voice source is unverified — export is blocked until the voice is identified and disclosed.',
          code: 'VOICE_BLOCKED',
        });
        return;
      }
      // Batch 29: batch-28 audits recomputed from the run record
      // BEFORE encoding spend — timeline/licence/filter-plan/
      // beat-sound/visual-evidence/WAV-header. Agency blocks here;
      // personal renders with the warnings disclosed. The summary is
      // sealed into the export manifest for delivery recheck.
      const batch29Gate = batch29GateForRun(run, {
        mode: renderMode, transitionOverride, requireScenes: true, skipExportQa: true,
      });
      if (batch29Gate.blockedReasons.length) {
        res.status(409).json({
          error: `Batch-28 audit gate blocked this render before encoding: ${batch29Gate.blockedReasons.join(' ')}`,
          code: 'BATCH29_AUDIT_BLOCKED',
          batch29Warnings: batch29Gate.warnings,
        });
        return;
      }
      // Batch 30: strict night luminance + persisted ducking
      // envelope recomputed before encoding spend. Agency blocks
      // on measured glare / ducking-depth fail; corrupt night
      // samples block both modes; unmeasured warns disclosed.
      const batch30Gate = batch30GateForRun(run, { mode: renderMode });
      if (batch30Gate.blockedReasons.length) {
        res.status(409).json({
          error: `Batch-30 audit gate blocked this render before encoding: ${batch30Gate.blockedReasons.join(' ')}`,
          code: 'BATCH30_AUDIT_BLOCKED',
          batch30Warnings: batch30Gate.warnings,
        });
        return;
      }
      const pendingManifest = buildExportManifest({
        mode: renderMode, entries: registryEntries, referencedAssetIds, qaChecks: [],
        voiceDisclosure: { ...voiceDisclosure.voiceDisclosure, disclosureText: voiceDisclosure.aiDisclosure.disclosureText },
        batch29Audit: {
          verdict: batch29Gate.warnings.length ? 'warn' : 'pass',
          blockedReasons: batch29Gate.blockedReasons,
          warnings: batch29Gate.warnings,
          disclosure: batch29Gate.disclosure,
        },
      });
      const preVerdict = manifestGate(pendingManifest, registryEntries, { allowPending: true, allowNoAssets: referencedAssetIds.length === 0, currentVoiceDisclosure: voiceDisclosure.voiceDisclosure });
      if (renderMode === 'agency' && !preVerdict.ok) {
        res.status(409).json({ error: `Rights/identity gate blocked commercial export before rendering: ${preVerdict.blockedReasons.join(' ')}`, code: 'RIGHTS_GATE_BLOCKED', exportManifest: pendingManifest });
        return;
      }
      // Phase 4 wiring (flag-gated off by default): licence register
      // gate over referenced materials before encoding spend. Agency
      // blocks unknown/EXAMPLE/missing-proof assets; personal warns
      // disclosed. Flag off = no decision, flow unchanged.
      const licenceWiring = runLicenceWiring({
        assets: materialsToLicenceAssets(
          (ws.materials ?? []) as unknown as Array<Record<string, unknown>>,
          referencedAssetIds,
        ),
        mode: renderMode === 'agency' ? 'agency' : 'personal',
      });
      if (licenceWiring.decision === 'block') {
        res.status(409).json({
          error: `Licence register gate blocked this export: ${licenceWiring.detail}`,
          code: 'LICENCE_GATE_BLOCKED',
          licenceGate: licenceWiring,
        });
        return;
      }
      (run as any).pendingExportManifest = pendingManifest;
      saveCreatorWorkspace(ws);

      // Batch 32: caption/beat/LUT pre-render gate runs inside the
      // render before encoding (corrupt blocks both modes,
      // unmeasured captions block agency / warn personal); the
      // buyer's chosen look rides in from the request when supplied.
      const rendered = await renderRunToServerWebm({
        workspace: ws,
        run,
        includeMusic,
        karaokeStyle,
        captionAnimationOverride,
        transitionOverride,
        width: preset.width,
        height: preset.height,
        lutPresetId: typeof req.body?.lutPresetId === 'string' ? req.body.lutPresetId : null,
        cubePath: typeof req.body?.cubePath === 'string' ? req.body.cubePath : null,
        preRenderMode: renderMode,
        // Batch 35: human-approved seam plan from the timeline
        // panel. Absent = advisory only as before; supplied =
        // re-validated in serverRender (approved + fingerprint +
        // dry verification) — unapproved/stale splices nothing and
        // the result (with disclosures) returns in the response.
        seamApply: parseSeamApplyBody(req.body?.seamApply),
        // Format-seam splice: approved format treatment over its
        // placement window; gates re-run in serverRender (409 on
        // unapproved/plan-fail), result returns in the response.
        formatSeam: parseFormatSeamBody(req.body?.formatSeam),
      });

      const qaChecks = [
        { id: 'caption-qc', label: 'Caption QC (pre-render gate)', status: rendered.batch32PreRender.plan.guards.caption.verdict === 'pass' ? 'pass' : rendered.batch32PreRender.verdict === 'warn' ? 'not_measured' : 'fail', measuredValue: rendered.batch32PreRender.captionLabel },
        { id: 'pre-render-gate', label: 'Caption/beat/LUT pre-render gate', status: rendered.batch32PreRender.verdict === 'pass' ? 'pass' : rendered.batch32PreRender.verdict === 'warn' ? 'not_measured' : 'fail', measuredValue: rendered.batch32PreRender.disclosure },
        // Batch 32: rendered-composite night read sealed into
        // export QA — pass only when every scene measured from
        // rendered pixels and glare-free; unmeasured is
        // not_measured in personal (warns disclosed) and fail in
        // agency (export QA gate blocks), partial/glare fails.
        { id: 'composite-night', label: 'Rendered-composite night luminance', status: rendered.batch32CompositeNight.record.verdict === 'pass' ? 'pass' : rendered.batch32CompositeNight.record.verdict === 'unmeasured' && renderMode !== 'agency' ? 'not_measured' : 'fail', measuredValue: rendered.batch32CompositeNight.disclosure },
        { id: 'dimensions', label: 'Frame size', status: rendered.qa.width > 0 && rendered.qa.height > 0 ? 'pass' : 'not_measured', measuredValue: `${rendered.qa.width}x${rendered.qa.height}` },
        { id: 'size', label: 'File size', status: rendered.sizeBytes > 0 ? 'pass' : 'not_measured', measuredValue: `${rendered.sizeBytes} bytes` },
        { id: 'qa', label: 'Render QA', status: rendered.qa.passed ? 'pass' : 'fail', measuredValue: rendered.qa.notes.join(' ') || 'QA did not pass' },
        // Batch 18A: export-measured loudness + plan stamp as
        // first-class QA checks (measured values only; unmeasured
        // stays not_measured, never estimated into a pass).
        { id: 'loudness', label: 'Measured loudness', status: rendered.qa.measuredLufs == null ? 'not_measured' : rendered.qa.loudnessWithinTolerance ? 'pass' : 'fail', measuredValue: rendered.qa.measuredLufs == null ? 'No loudness measurement (no audio or unmeasurable)' : `${rendered.qa.measuredLufs} LUFS, true peak ${rendered.qa.measuredTruePeakDb ?? 'unmeasured'} dBTP` },
        { id: 'plan-stamp', label: 'Render plan stamp', status: rendered.qa.planStampVerified ? 'pass' : 'fail', measuredValue: rendered.qa.stampedPlanFingerprint ? `Stamped ${rendered.qa.stampedPlanFingerprint}` : 'No plan fingerprint stamp in file metadata' },
        // Batch 29: strict export QA (batch28Options) over the
        // rendered file — corrupt measurements fail (never pass),
        // true peak checked against the disclosed ceiling,
        // unmeasured stays not_measured. Sealed in the manifest;
        // exportQaGate blocks agency on fail, personal warns.
        ...strictExportQaChecks({
          presetWidth: preset.width,
          presetHeight: preset.height,
          measuredWidth: rendered.qa.width,
          measuredHeight: rendered.qa.height,
          measuredDurationSec: rendered.qa.durationSec,
          sceneTotalSec: (run.scenes ?? []).reduce((a, s) => a + (s.durationSec || 0), 0),
          sceneCount: (run.scenes ?? []).length,
          measuredLufs: rendered.qa.measuredLufs,
          measuredTruePeakDb: rendered.qa.measuredTruePeakDb,
          hasAudio: rendered.qa.hasAudio,
          sizeBytes: rendered.sizeBytes,
        }).checks,
      ] as any;
      const qaGate = exportQaGate(qaChecks);
      if (renderMode === 'agency' && (!qaGate.ok || rendered.sizeBytes <= 0)) {
        res.status(422).json({ error: `Export QA gate blocked this render: ${qaGate.blockedReasons.join(' ') || rendered.qa.notes.join(' ') || 'QA did not pass.'}` });
        return;
      }
      // Seal output identity: SHA-256 of the exact rendered bytes.
      let outputSha256 = '';
      for (const sub of ['media', 'videos']) {
        const fp = path.resolve(process.cwd(), 'data', 'creators', ws.id, sub, rendered.filename);
        if (fs.existsSync(fp)) { outputSha256 = createHash('sha256').update(fs.readFileSync(fp)).digest('hex'); break; }
      }
      // Phase 4 wiring (flag-gated off by default): FFmpeg preset QA
      // over the rendered file. Flag on + vertical preset: preset
      // re-encode beside the render (1080x1920 H.264 CFR30 AAC
      // 48kHz faststart, loudnorm -14 LUFS) and QA on that output.
      // Agency blocks on QA fail; personal warns disclosed. Missing
      // ffmpeg is an honest status, never a render failure.
      let renderedFilePath = '';
      for (const sub of ['media', 'videos']) {
        const fp = path.resolve(process.cwd(), 'data', 'creators', ws.id, sub, rendered.filename);
        if (fs.existsSync(fp)) { renderedFilePath = fp; break; }
      }
      const adapterQa = renderedFilePath
        ? await runExportQaWiring({
            inputPath: renderedFilePath,
            presetOutputPath: preset.id === 'vertical_9_16'
              ? renderedFilePath.replace(/(\.[^.]+)?$/, '.preset.mp4')
              : undefined,
            contactSheetPath: renderedFilePath.replace(/(\.[^.]+)?$/, '.contact.jpg'),
          })
        : null;
      if (adapterQa && (adapterQa.status === 'pass' || adapterQa.status === 'fail')) {
        qaChecks.push({
          id: 'adapter-ffmpeg-qa',
          label: 'Adapter export preset QA (1080x1920 H.264 30fps AAC 48kHz)',
          status: adapterQa.status === 'pass' ? 'pass' : 'fail',
          measuredValue: adapterQa.detail,
        } as any);
        if (renderMode === 'agency' && adapterQa.status === 'fail') {
          res.status(422).json({
            error: `Adapter export QA gate blocked this render: ${adapterQa.detail}`,
            code: 'ADAPTER_QA_BLOCKED',
            adapterQa,
          });
          return;
        }
      }
      let exportManifest;
      try {
        exportManifest = finalizeExportManifest(pendingManifest, {
        outputFilename: rendered.filename,
        outputSha256,
        qaChecks,
        // Batch 18A: seal the render-plan fingerprint stamped into
        // the file + the loudness measured on the rendered file.
        planFingerprint: rendered.planFingerprint,
        measuredLoudness: {
          measuredLufs: rendered.qa.measuredLufs,
          measuredTruePeakDb: rendered.qa.measuredTruePeakDb,
          source: rendered.qa.measuredLufs == null ? 'export_unmeasured' : 'export_measured',
        },
        });
      } catch (finErr) {
        res.status(422).json({ error: `Export manifest could not be sealed: ${finErr instanceof Error ? finErr.message : 'invalid manifest'}`, code: 'MANIFEST_SEAL_INVALID' });
        return;
      }
      // Batch 76: supply the recorded approval proof when the run
      // is approved (validated at the gate); rendering a preview
      // before approval stays a rights/QA check, and delivery
      // unlock (deliveryAuth) requires the proof.
      const manifestVerdict = manifestGate(exportManifest, registryEntries, {
        allowNoAssets: referencedAssetIds.length === 0,
        currentVoiceDisclosure: voiceDisclosure.voiceDisclosure,
        fileSha256: outputSha256 || undefined,
        expectedPlanFingerprint: rendered.planFingerprint,
        stampedPlanFingerprint: rendered.qa.stampedPlanFingerprint,
        ...((run.approvalStatus === 'approved_ready_to_post'
          || run.approvalStatus === 'posted_manually')
          ? {
            approvalProof: {
              status: run.approvalStatus, approver: 'creator',
              approvedAt: run.approvedAt ?? '',
              fingerprint: run.approvedContentFingerprint ?? '',
            },
          }
          : {}),
      });
      if (renderMode === 'agency' && !manifestVerdict.ok) {
        res.status(409).json({ error: `Export manifest gate blocked delivery: ${manifestVerdict.blockedReasons.join(' ')}`, code: 'MANIFEST_GATE_BLOCKED', exportManifest });
        return;
      }
      const gateWarnings = [...new Set([
        ...(licenceWiring.decision === 'warn' ? [licenceWiring.detail] : []),
        ...(adapterQa && adapterQa.status !== 'disabled' && adapterQa.status !== 'pass'
          ? [adapterQa.detail] : []),
        ...(renderMode === 'personal' ? qaGate.blockedReasons : []),
        ...batch29Gate.warnings,
        ...preVerdict.warnings,
        ...manifestVerdict.warnings,
        ...(guidedTake?.status === 'stale' ? ['Guided voice take is stale: the script changed after recording. Re-record to the current script.'] : []),
      ])];
      run.serverRenderedWebmUrl = rendered.mediaUrl;
      run.serverRenderedAt = new Date().toISOString();
      run.lastExport = {
        presetId: preset.id,
        width: rendered.qa.width,
        height: rendered.qa.height,
        durationSec: rendered.qa.durationSec,
        measuredLufs: rendered.qa.measuredLufs,
        measuredTruePeakDb: rendered.qa.measuredTruePeakDb,
        hasAudio: rendered.qa.hasAudio,
        sizeBytes: rendered.sizeBytes,
        renderedAt: run.serverRenderedAt,
        planFingerprint: rendered.planFingerprint,
        manifest: exportManifest,
        // Batch 32: rendered-composite night provenance + raw
        // samples, bound to the exact output bytes by SHA-256.
        // Sanitize-on-load (server/store.ts) recomputes the
        // verdict from samples; absence = composite unmeasured.
        compositeNight: {
          ...rendered.batch32CompositeNight.record,
          renderedFile: {
            ...rendered.batch32CompositeNight.record.renderedFile,
            sha256: outputSha256 || null,
          },
        },
        preRenderGate: {
          version: rendered.batch32PreRender.version,
          verdict: rendered.batch32PreRender.verdict,
          mode: rendered.batch32PreRender.mode,
          lutPresetId: rendered.batch32PreRender.lutPresetId,
          lutApplied: Boolean(rendered.batch32PreRender.lutFilterToApply),
          unmeasured: rendered.batch32PreRender.unmeasured,
          warnings: rendered.batch32PreRender.warnings,
          disclosure: rendered.batch32PreRender.disclosure,
        },
      } as any;
      (run as any).compositeNight = (run.lastExport as any).compositeNight;
      // Batch 18A: feed export-measured LUFS/TP back into the
      // failure-floor record, replacing the generation-time honest
      // unmeasured loudness verdict with the measured one.
      const updatedFloor = applyExportLoudnessToFloorRecord(run.failureFloor, {
        measuredLufs: rendered.qa.measuredLufs,
        measuredTruePeakDb: rendered.qa.measuredTruePeakDb,
        renderedAt: run.serverRenderedAt,
      });
      if (updatedFloor) run.failureFloor = updatedFloor;
      (run as any).pendingExportManifest = undefined;
      appendAuditEvent(ws, {
        stage: 'Server FFmpeg Render',
        action: `Rendered "${run.title}" to ${preset.label} ${rendered.qa.width}x${rendered.qa.height} MP4 (${Math.round(rendered.sizeBytes / 1024)} KB · zoompan + xfade + libass)`,
        why: 'Produce a real server-encoded .webm file with Ken Burns motion, scene transitions, and 18-style animated captions.',
        evidence: `${rendered.filename} · Transitions: ${rendered.transitionsUsed.join(', ') || 'single'} · Caption style: ${rendered.captionAnimationDefault}`,
        costUsd: 0,
        costInr: 0,
      });
      // Phase 4 wiring (flag-gated off by default): one experiment-log
      // row per render. Unknown metrics stay empty; a log error is
      // disclosed in the response, never a render failure.
      const renderLog = runRenderLogWiring({
        project: run.title ?? run.id,
        format: preset.id,
        hookText: typeof (run as any).hook === 'string' ? (run as any).hook : undefined,
        captionMode: karaokeStyle ?? captionAnimationOverride,
        musicSource: includeMusic ? 'included' : 'none',
        toolsUsed: [
          'server-render',
          ...(adapterQa && adapterQa.status !== 'disabled' ? ['ffmpeg-qa'] : []),
          ...(licenceWiring.decision !== 'disabled' ? ['licence-gate'] : []),
        ],
        qaPass: adapterQa && (adapterQa.status === 'pass' || adapterQa.status === 'fail')
          ? adapterQa.status === 'pass'
          : rendered.qa.passed,
        notes: `${rendered.filename} ${rendered.qa.width}x${rendered.qa.height} ${rendered.qa.durationSec}s mode=${renderMode}`,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({
        ...rendered, exportPreset: preset, run, workspace: ws, gateWarnings, mode: renderMode, exportManifest,
        adapterQa, licenceGate: licenceWiring, renderLog,
        adapterStatuses: getAdapterStatuses(),
        processLive: false,
        processEvents: buildCompletedTrace([
          { stageLabel: 'Server FFmpeg Render', narration: `Encoded the reel at ${rendered.qa.width}x${rendered.qa.height} with transitions and burned-in captions.` },
          { stageLabel: 'Checks', narration: `Export QA measured ${rendered.qa.durationSec}s${rendered.qa.measuredLufs != null ? ` at ${rendered.qa.measuredLufs} LUFS` : ''}.` },
          { stageLabel: 'Draft ready', narration: 'Rendered file is ready to download. Approval and posting stay manual.' },
        ], Date.now(), Date.now()),
      });
    } catch (err) {
      sendPlainError(res, 422, err, 'Server FFmpeg .webm render failed.');
    }
  });

  app.put('/api/creators/:id/reels/:runId/karaoke-style', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }
      const allowed: KaraokeCaptionStyleId[] = ['quiet_11pm', 'bold_pop', 'minimal', 'hinglish'];
      const style = req.body?.karaokeStyle as KaraokeCaptionStyleId;
      if (!allowed.includes(style)) {
        res.status(400).json({ error: 'Invalid karaoke caption style.' });
        return;
      }
      const karaokeBlock = reelContentEditBlock(run.approvalStatus);
      if (karaokeBlock) {
        res.status(409).json({ error: karaokeBlock });
        return;
      }
      const fingerprintBeforeKaraoke = reelRunApprovalFingerprint(run);
      run.karaokeStyle = style;
      resetRunApprovalIfContentChanged(ws, run, fingerprintBeforeKaraoke, 'a caption-style change');
      saveCreatorWorkspace(ws);
      res.json({ run, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to update karaoke style');
    }
  });

  app.put('/api/creators/:id/reels/:runId/thumbnails', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }

      const allowedIds: ThumbnailOptionKind[] = ['first_frame', 'best_contrast', 'hook_moment'];
      const incoming = Array.isArray(req.body?.thumbnailOptions) ? req.body.thumbnailOptions : [];
      if (incoming.length === 0) {
        res.status(400).json({ error: 'Provide thumbnailOptions array.' });
        return;
      }

      const blueprint = buildThumbnailOptionsBlueprint({
        hook: run.hook,
        scenes: run.scenes,
        eyesAndEars: run.eyesAndEars,
      });
      const existingMap = new Map((run.thumbnailOptions ?? []).map((t) => [t.id, t]));

      const merged: ThumbnailOption[] = blueprint.map((base) => {
        const match = incoming.find((item: Partial<ThumbnailOption>) => item?.id === base.id);
        const existing = existingMap.get(base.id);
        const safeUrl =
          typeof match?.imageDataUrl === 'string' &&
          /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(match.imageDataUrl) &&
          match.imageDataUrl.length < 750_000
            ? match.imageDataUrl
            : existing?.imageDataUrl;
        const frameTime =
          typeof match?.frameTimeSec === 'number' && Number.isFinite(match.frameTimeSec) && match.frameTimeSec >= 0
            ? Math.round(match.frameTimeSec * 100) / 100
            : base.frameTimeSec;
        const sceneNumber =
          typeof match?.sceneNumber === 'number' && Number.isFinite(match.sceneNumber) && match.sceneNumber >= 1
            ? Math.round(match.sceneNumber)
            : base.sceneNumber;
        const contrastScore =
          typeof match?.contrastScore === 'number' && Number.isFinite(match.contrastScore)
            ? Math.round(match.contrastScore * 100) / 100
            : existing?.contrastScore;
        const reason =
          typeof match?.reason === 'string' && match.reason.trim()
            ? match.reason.trim().slice(0, 220)
            : base.reason;
        const captionOverlay = truncateHookCaptionOverlay(
          typeof match?.captionOverlay === 'string' && match.captionOverlay.trim()
            ? match.captionOverlay
            : base.captionOverlay || run.hook,
          6
        );
        return {
          ...base,
          frameTimeSec: frameTime,
          sceneNumber,
          contrastScore,
          reason,
          captionOverlay,
          imageDataUrl: safeUrl,
        };
      });

      run.thumbnailOptions = merged;
      const requestedSel = req.body?.selectedThumbnailId as ThumbnailOptionKind | undefined;
      if (requestedSel && allowedIds.includes(requestedSel)) {
        run.selectedThumbnailId = requestedSel;
      }

      saveCreatorWorkspace(ws);
      res.json({ run, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to save thumbnails');
    }
  });

  app.put('/api/creators/:id/reels/:runId/thumbnail-selection', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }

      const allowedIds: ThumbnailOptionKind[] = ['first_frame', 'best_contrast', 'hook_moment'];
      const selectedId = req.body?.selectedThumbnailId as ThumbnailOptionKind;
      if (!allowedIds.includes(selectedId)) {
        res.status(400).json({
          error: 'selectedThumbnailId must be first_frame, best_contrast, or hook_moment.',
        });
        return;
      }

      const thumbnailBlock = reelContentEditBlock(run.approvalStatus);
      if (thumbnailBlock) {
        res.status(409).json({ error: thumbnailBlock });
        return;
      }
      const fingerprintBeforeThumbnail = reelRunApprovalFingerprint(run);
      if (!run.thumbnailOptions || run.thumbnailOptions.length === 0) {
        run.thumbnailOptions = buildThumbnailOptionsBlueprint({
          hook: run.hook,
          scenes: run.scenes,
          eyesAndEars: run.eyesAndEars,
        });
      }
      run.selectedThumbnailId = selectedId;
      resetRunApprovalIfContentChanged(ws, run, fingerprintBeforeThumbnail, 'a thumbnail change');

      const chosen = run.thumbnailOptions.find((t) => t.id === selectedId);
      appendAuditEvent(ws, {
        stage: 'Thumbnail Selection',
        action: `Picked "${chosen?.label ?? selectedId}" thumbnail for "${run.title}"`,
        why: 'Creator must pick 1 of 3 real-frame thumbnail options before approval.',
        evidence: `${chosen?.frameTimeSec ?? 0}s · Overlay: "${chosen?.captionOverlay ?? ''}"`,
        costUsd: 0,
        costInr: 0,
      });

      saveCreatorWorkspace(ws);
      res.json({ run, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to select thumbnail');
    }
  });

  app.post('/api/creators/:id/reels/:runId/eyes-ears', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === req.params.runId);
      if (!run) {
        res.status(404).json({ error: 'Reel run not found.' });
        return;
      }

      const spentToday = computeWorkspaceDaySpendUsd(ws);
      const spentMonth = computeWorkspaceMonthSpendUsd(ws);
      const limitCheck = checkCostLimits({
        spentTodayUsd: spentToday,
        spentThisMonthUsd: spentMonth,
        currentRunSpentUsd: run.totalCostUsd,
        estimatedNextStepUsd: 0.005,
        limits: ws.costLimits,
      });
      if (!limitCheck.allowed) {
        res.status(402).json({ error: limitCheck.reason || 'Cost limit reached.' });
        return;
      }

      const report = await runRealEyesAndEarsOnRun({ workspace: ws, run });
      run.eyesAndEars = report;
      run.hookScore = computeHookScore({
        hook: run.hook,
        scenes: run.scenes,
        audioWavBase64: run.audioWavBase64,
        eyesAndEars: report,
      });
      run.retentionRead = computeRetentionRead(run.scenes, run.hookScore);
      const prevThumbMap = new Map((run.thumbnailOptions ?? []).map((t) => [t.id, t]));
      run.thumbnailOptions = buildThumbnailOptionsBlueprint({
        hook: run.hook,
        scenes: run.scenes,
        eyesAndEars: report,
      }).map((t) => {
        const prev = prevThumbMap.get(t.id);
        return prev?.imageDataUrl
          ? { ...t, imageDataUrl: prev.imageDataUrl, contrastScore: prev.contrastScore }
          : t;
      });
      if (report.costBreakdown.length > 0) {
        run.costBreakdown = [...(run.costBreakdown ?? []), ...report.costBreakdown];
        const totals = sumCostBreakdown(run.costBreakdown);
        run.totalCostUsd = totals.totalCostUsd;
        run.totalCostInr = totals.totalCostInr;
      }

      appendAuditEvent(ws, {
        stage: 'Eyes & Ears Inspection',
        action: hasRealEyesAndEarsEvidence(report)
          ? `Inspected "${run.title}" (${report.analysisStatus ?? 'available'}, traceable score ${report.traceableOverallScore}/10)`
          : `Eyes & Ears inspection unavailable for "${run.title}": ${report.unavailableReason ?? 'missing binary, frames, or key'}`,
        why: 'Ground clip scores strictly in sampled visual frames, speech-to-text, BPM, and loudness DSP.',
        evidence: `Vision: ${report.visionModelUsed} · STT: ${report.sttEngineUsed} · Frames: ${report.frames.length}`,
        model: report.visionModelUsed,
        costUsd: report.totalCostUsd,
        costInr: report.totalCostInr,
      });

      saveCreatorWorkspace(ws);
      res.json({ run, eyesAndEars: report, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Eyes & Ears inspection failed');
    }
  });

  app.post('/api/creators/:id/schedule', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const reelRunId = String(req.body?.reelRunId ?? '').trim();
      const scheduledDateTimeIst = String(req.body?.scheduledDateTimeIst ?? '').trim();
      const platform = req.body?.platform === 'YouTube Shorts' ? 'YouTube Shorts' : 'Instagram Reels';
      const caption = String(req.body?.caption ?? '').trim();
      if (!reelRunId || !scheduledDateTimeIst) {
        res.status(400).json({ error: 'Select a reel run and date/time to schedule manual handover.' });
        return;
      }
      const run = ws.reelRuns.find((r) => r.id === reelRunId);
      if (!run) {
        res.status(404).json({ error: 'Selected reel run not found.' });
        return;
      }
      // Manual handover is downstream of human approval: only an
      // approved reel whose content still matches its approval
      // fingerprint can be scheduled, with the approved caption.
      if (run.approvalStatus !== 'approved_ready_to_post') {
        res.status(409).json({
          error: 'Approve the reel in Studio first, then schedule it for manual handover.',
        });
        return;
      }
      // Batch 27: legacy dual-verify once + re-bind to v2, safety-gated;
      // legacy-unsafe fails closed back to pending (see posted check).
      const scheduleBinding = verifyReelRunApprovalBinding(run, run.approvedContentFingerprint);
      if (scheduleBinding.state === 'bound_mismatch' || scheduleBinding.state === 'legacy_unsafe') {
        run.approvalStatus = 'pending_creator_approval';
        run.approvedAt = undefined;
        run.approvedContentFingerprint = undefined;
        saveCreatorWorkspace(ws);
        res.status(409).json({
          error:
            scheduleBinding.state === 'legacy_unsafe'
              ? APPROVAL_LEGACY_UNSAFE_ERROR
              : APPROVAL_CHANGED_ERROR,
        });
        return;
      }
      if (scheduleBinding.rebindFingerprint) {
        run.approvedContentFingerprint = scheduleBinding.rebindFingerprint;
        appendAuditEvent(ws, {
          stage: 'Creator Approval Gate',
          action: `Approval fingerprint re-bound to v2 for "${run.title}" at schedule check`,
          why: 'Legacy approval dual-verified once against the pre-v2 fingerprint and the safety audit passed; future checks verify the v2 fingerprint only.',
          evidence: `Binding state ${scheduleBinding.state}; v2 fingerprint ${scheduleBinding.rebindFingerprint}.`,
          costUsd: 0,
          costInr: 0,
        });
      }
      if (caption && caption !== run.caption.trim()) {
        res.status(409).json({
          error:
            'The handover caption differs from the approved caption. Edit the caption in Studio and approve again, or schedule with the approved caption.',
        });
        return;
      }

      const now = new Date().toISOString();
      const item: ScheduledPostItem = {
        id: `sch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        reelRunId: run.id,
        reelTitle: run.title,
        platform,
        scheduledDateTimeIst: scheduledDateTimeIst.slice(0, 60),
        caption: (caption || run.caption).slice(0, 1200),
        status: 'manual_handover_scheduled',
        deliveryMode: 'manual_handover',
        notes: req.body?.notes ? String(req.body.notes).trim().slice(0, 300) : undefined,
        createdAt: now,
        updatedAt: now,
      };
      ws.scheduledPosts = [item, ...(ws.scheduledPosts ?? [])];
      appendAuditEvent(ws, {
        stage: 'Schedule (Manual Handover)',
        action: `Scheduled "${run.title}" for ${item.platform} at ${item.scheduledDateTimeIst} (Manual Handover)`,
        why: 'Buffer API is not connected — manual handover scheduling tracks timing and caption without faking auto-posting.',
        evidence: `Item ${item.id} · Auto-publish OFF`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ item, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to schedule item');
    }
  });

  app.put('/api/creators/:id/schedule/:itemId', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const item = (ws.scheduledPosts ?? []).find((s) => s.id === req.params.itemId);
      if (!item) {
        res.status(404).json({ error: 'Scheduled item not found.' });
        return;
      }
      const scheduledRun = ws.reelRuns.find((r) => r.id === item.reelRunId);
      // The scheduled caption is the approved caption; changing it
      // here would hand over copy nobody approved.
      if (
        typeof req.body?.caption === 'string' &&
        scheduledRun &&
        req.body.caption.trim() !== scheduledRun.caption.trim()
      ) {
        res.status(409).json({
          error:
            'The handover caption must stay the approved caption. Edit the caption in Studio and approve again to change it.',
        });
        return;
      }
      if (
        req.body?.status === 'posted' &&
        scheduledRun &&
        scheduledRun.approvalStatus !== 'approved_ready_to_post' &&
        scheduledRun.approvalStatus !== 'posted_manually'
      ) {
        res.status(409).json({
          error: 'This reel is no longer approved, so it cannot be marked posted from the schedule.',
        });
        return;
      }
      if (
        req.body?.status === 'manual_handover_scheduled' ||
        req.body?.status === 'posted' ||
        req.body?.status === 'cancelled'
      ) {
        item.status = req.body.status;
      }
      if (typeof req.body?.scheduledDateTimeIst === 'string' && req.body.scheduledDateTimeIst.trim()) {
        item.scheduledDateTimeIst = req.body.scheduledDateTimeIst.trim().slice(0, 60);
      }
      if (typeof req.body?.caption === 'string') {
        item.caption = req.body.caption.trim().slice(0, 1200);
      }
      item.updatedAt = new Date().toISOString();
      saveCreatorWorkspace(ws);
      res.json({ item, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to update schedule item');
    }
  });

  app.delete('/api/creators/:id/schedule/:itemId', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      ws.scheduledPosts = (ws.scheduledPosts ?? []).filter((s) => s.id !== req.params.itemId);
      saveCreatorWorkspace(ws);
      res.json({ workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to delete schedule item');
    }
  });

  // Unknown API routes: JSON 404, never SPA HTML (clients sniffing
  // content type was the 11 Dec P3). Registered after every /api route.
  app.use('/api', (req, res) => {
    res.status(404).json(apiNotFoundBody(req.path));
  });

  // ── Vite Middleware / Static Production Assets ─────────────────────────────
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, {
      setHeaders: (res, filePath) => res.setHeader('Cache-Control', staticCacheControl(filePath)),
    }));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, bind.host, () => {
    console.log(`AI Native Social Media Agent Team running at http://${bind.host}:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
