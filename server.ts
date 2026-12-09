import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createHash } from 'crypto';
import { issueApprovalToken, verifyApprovalToken } from './server/agencyApprovalToken';
import { buildAssetRegistry } from './src/lib/assetRegistry';
import { execSync } from 'child_process';
import { createServer as createViteServer } from 'vite';
import {
  appendAuditEvent,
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
import { downloadInstagramUrlAsAsset } from './server/videoSourcing';
import { isInstagramUrl } from './src/lib/videoSourcing';
import { validateRightsAttestation, commercialAllowedForLicence } from './src/lib/rightsAttestation';
import {
  MakeReelJobBusyError,
  cancelMakeReelJob,
  configureMakeReelJobStore,
  getMakeReelJob,
  serializeMakeReelJob,
  startMakeReelJob,
} from './server/makeReelJobs';
import { checkApiToken } from './server/apiAuth';
import { RateLimiter } from './server/rateLimit';
import { sendPlainError } from './server/plainError';
import { providerHealth } from './server/providerHealth';
import { checkApiRequest } from './server/apiGuard';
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
  downloadAndAnalyzeOpenverseTrack,
  getAllProvidersStatus,
  probeSingleProvider,
  searchOpenverseTracks,
  setCachedProviderProbe,
} from './server/providers';
import { burnCaptionsIntoClip, reframeUploadedMediaFileTo916, reframeUploadedMediaTo916, MAX_UPLOAD_BYTES } from './server/videoReframe';
import { generateProviderCopy } from './server/qualityCopy';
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
import { describeGroundingProbe, scanUnverifiedClaims } from './src/lib/groundingPolicy';
import { relintRun } from './src/lib/lintInputs';
import { groundingState } from './server/groundingStore';
import { buildTechnicalChecks, canApproveReel, runCalibrationYardstick } from './src/lib/critiqueRules';
import { RECIPE_PRESET_IDS, type ReelRecipePresetId } from './src/lib/reelRecipe';
import {
  downloadAndCacheStockAsset,
  searchOpenverseImages,
  searchPexelsVideos,
  searchPixabayImages,
  searchPixabayVideos,
  stockProviderStatus,
  verifyAssetRecord,
  type StockCandidate,
} from './server/stockMedia';
import {
  applyMemeCaptions,
  assertCanUseAsFootage,
  buildLicenceRecord,
  buildMemeTemplateOptions,
  classifyMediaUrl,
  normalizeStockResult,
  resolveRightsLane,
  validateExcerpt,
  validateSegment,
  validateStockCandidateOrigin,
  EXCERPT_LICENCE_LABEL,
  EXCERPT_WARN_SEC,
} from './src/lib/mediaSources';
import { KNOWLEDGE_BOOK_ENTRIES } from './src/data/knowledgeBook';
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
  MediaSourceRecord,
  RightsDeclaration,
  UploadReelRecord,
} from './src/types/studio';
import {
  buildUploadReelDraft,
  decideUploadReel,
  UPLOAD_CHUNK_BYTES,
  formatUploadMb,
  planUploadChunks,
  uploadExtensionFor,
  validateUploadMedia,
  type UploadReelDecision,
} from './src/lib/uploadReel';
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
  CREDIT_ATTRIBUTION_NOTE,
  appendCreditToDescription,
  buildCreditLine,
} from './src/lib/credits';
import {
  APPROVAL_CHANGED_ERROR,
  agencyClipResetAfterEdit,
  agencyDecisionGate,
  decideReelRunDecision,
  findAgencyClipForUploadReel,
  reelContentEditBlock,
  reelRunApprovalFingerprint,
  uploadReelApprovalFingerprint,
  verifyApprovalBinding,
} from './src/lib/approvalIntegrity';
import type {
  AgencyClientRecord,
  AgencyClipDraftRecord,
  AgencyLibraryItemRecord,
  AgencyPlatform,
} from './src/types/studio';

function safeExecFirstLine(cmd: string): string | null {
  try {
    return execSync(cmd, { encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'pipe'] })
      .trim()
      .split('\n')[0] || null;
  } catch {
    return null;
  }
}

function getLocalEnvironmentChecks(): SetupServiceCheck[] {
  const checkedAt = new Date().toISOString();
  const osInfo = safeExecFirstLine('uname -srm') ?? 'Unknown OS';
  const nodeVer = safeExecFirstLine('node -v');
  const pythonVer = safeExecFirstLine('python3 --version');
  const ffmpegVer = safeExecFirstLine('ffmpeg -version');
  const mainPyExists = fs.existsSync(path.resolve(process.cwd(), 'main.py'));

  return [
    {
      id: 'local-runtime',
      name: 'Local Computer & Runtime',
      category: 'local_tool',
      status: nodeVer ? 'Working' : 'Failed',
      checkedAt,
      detail: `${osInfo} · Node ${nodeVer ?? 'missing'} · ${pythonVer ?? 'Python missing'}`,
    },
    {
      id: 'local-ffmpeg',
      name: 'FFmpeg & FFprobe Media Tools',
      category: 'local_tool',
      status: ffmpegVer ? 'Working' : 'Not connected yet',
      checkedAt,
      detail: ffmpegVer ?? 'FFmpeg not found on PATH.',
      missingRequirement: ffmpegVer ? undefined : 'Install ffmpeg to enable CLI transcoding.',
    },
    {
      id: 'legacy-python-pipeline',
      name: 'Existing Python Pipeline (main.py make --auto)',
      category: 'local_tool',
      status: mainPyExists ? 'Working' : 'Not connected yet',
      checkedAt,
      detail: mainPyExists
        ? 'Found main.py in workspace root.'
        : 'Not found in this folder. Built fresh TypeScript local agent system without pretending it is your v1/v2 Python script.',
      missingRequirement: mainPyExists ? undefined : 'Copy your local main.py into this workspace folder if you want to bridge it.',
    },
  ];
}

function getStaticIntegrationChecks(): SetupServiceCheck[] {
  const checkedAt = new Date().toISOString();
  const hasIg = Boolean(process.env.INSTAGRAM_ACCESS_TOKEN);
  const hasYt = Boolean(process.env.YOUTUBE_CLIENT_ID);
  const hasPexels = Boolean(process.env.PEXELS_API_KEY);
  const hasPixabay = Boolean(process.env.PIXABAY_API_KEY);
  const hasFreesound = Boolean(process.env.FREESOUND_API_KEY?.trim());
  const hasEleven = Boolean(process.env.ELEVENLABS_API_KEY);
  const hasSecondProvider = Boolean(process.env.OPENAI_API_KEY);
  const hasPiper = Boolean(safeExecFirstLine('piper --help'));
  const hasEdgeTts = Boolean(safeExecFirstLine('edge-tts --version'));

  return [
    {
      id: 'second-llm-provider',
      name: 'Second AI Provider (Multi-Provider Council Cross-Check)',
      category: 'model',
      status: hasSecondProvider ? 'Working' : 'Not connected yet',
      checkedAt,
      detail: hasSecondProvider
        ? 'Secondary provider key detected.'
        : 'Only Gemini is configured (Council uses Gemini → OpenAI → Grok → OpenRouter; Anthropic is intentionally skipped).',
      missingRequirement: hasSecondProvider ? undefined : 'Optional: add OPENAI_API_KEY in local secrets for multi-provider council checks (Anthropic is intentionally skipped).',
    },
    {
      id: 'anthropic-api',
      name: 'Anthropic Claude API',
      category: 'model',
      status: 'Not set — intentionally skipped',
      checkedAt,
      detail: 'Not set — intentionally skipped (paid model; not in multi-LLM council: Gemini → OpenAI → Grok → OpenRouter).',
      missingRequirement: undefined,
    },
    {
      id: 'instagram-api',
      name: 'Instagram API with Instagram Login (Meta Graph v26.0)',
      category: 'platform',
      status: hasIg ? 'Waiting' : 'Not connected yet',
      checkedAt,
      detail: hasIg
        ? 'INSTAGRAM_ACCESS_TOKEN present — Insights sync available (note: Meta metrics lag up to 48 hours; empty data != zero).'
        : 'Not connected yet. Manual post handover + manual result entry are active instead. Never auto-posts.',
      missingRequirement: hasIg
        ? undefined
        : 'Needs Public Creator IG account, Meta Developer App, instagram_business_basic + instagram_business_manage_insights, and INSTAGRAM_ACCESS_TOKEN.',
    },
    {
      id: 'google-chat-oauth',
      name: 'Google Chat API (Optional — Workspace Team Review)',
      category: 'platform',
      status: 'Optional / Not connected',
      optional: true,
      checkedAt,
      detail:
        'Optional integration — not connected. Requires a Business or Enterprise Google Workspace account (does not work on consumer @gmail.com) and is not needed for Setup, Reel generation, or manual handover. Connect optionally in the Google Chat card below if your team uses Google Workspace.',
    },
    {
      id: 'youtube-api',
      name: 'YouTube Data API v3 (Shorts Handover)',
      category: 'platform',
      status: hasYt ? 'Waiting' : 'Not connected yet',
      checkedAt,
      detail: hasYt
        ? 'YOUTUBE_CLIENT_ID present.'
        : 'Not connected yet. Studio generates complete YouTube Shorts title, description, and Altered/Synthetic disclosure answer for manual upload.',
      missingRequirement: hasYt ? undefined : 'Optional after Instagram works: Google Cloud OAuth credentials for YouTube Data API v3.',
    },
    {
      id: 'pexels-api',
      name: 'Pexels Stock Footage API',
      category: 'media',
      status: process.env.PEXELS_API_KEY?.trim() ? 'Waiting' : 'Needs key',
      checkedAt,
      detail: process.env.PEXELS_API_KEY?.trim()
        ? 'PEXELS_API_KEY configured locally. Click Test to verify live Pexels API access.'
        : 'Free API tier — needs PEXELS_API_KEY in server env. Openverse & Pixabay handle stock media without it.',
      missingRequirement: process.env.PEXELS_API_KEY?.trim() ? undefined : 'Optional free key: set PEXELS_API_KEY in server .env.',
    },
    {
      id: 'pixabay-api',
      name: 'Pixabay Stock Media API (Images & Video Only)',
      category: 'media',
      status: hasPixabay ? 'Waiting' : 'Not connected yet',
      checkedAt,
      detail: hasPixabay
        ? 'PIXABAY_API_KEY configured (24-hour local search cache required by Pixabay terms).'
        : 'Not connected yet. Note: Pixabay API covers images/videos, not music, and mandates 24-hour search result caching.',
      missingRequirement: hasPixabay ? undefined : 'Optional: set PIXABAY_API_KEY.',
    },
    {
      id: 'freesound-api',
      name: 'FreeSound SFX & BGM API',
      category: 'media',
      status: hasFreesound ? 'Waiting' : 'Needs key',
      checkedAt,
      detail: hasFreesound
        ? 'FREESOUND_API_KEY configured locally. Test in Providers table below to verify live APIv2 access.'
        : 'Needs key: set FREESOUND_API_KEY (free account key at freesound.org/apiv2/apply) to search CC0/CC-BY SFX & stems.',
      missingRequirement: hasFreesound ? undefined : 'Optional free key: set FREESOUND_API_KEY in server .env.',
    },
    {
      id: 'imgflip-api',
      name: 'Imgflip Public Meme Templates API',
      category: 'media',
      status: 'Waiting',
      checkedAt,
      detail: 'Free public /get_memes catalog requires zero key — click Test in Providers table below to fetch live meme templates.',
    },
    {
      id: 'pixabay-music',
      name: 'Pixabay Music (Web Catalog Only)',
      category: 'media',
      status: 'Fallback',
      checkedAt,
      detail: 'Fallback: Pixabay REST API covers images & video only (no JSON search API for music). Openverse Audio provides live automated BGM.',
    },
    {
      id: 'local-piper-tts',
      name: 'Piper Local Neural TTS',
      category: 'local_tool',
      status: hasPiper ? 'Working' : 'Unavailable',
      checkedAt,
      detail: hasPiper
        ? 'Piper TTS detected locally.'
        : 'Unavailable in AI Studio cloud preview container — offline desktop fallback. Gemini TTS handles narration.',
    },
    {
      id: 'local-edge-tts',
      name: 'edge-tts Voiceover Fallback',
      category: 'local_tool',
      status: hasEdgeTts ? 'Working' : 'Unavailable',
      checkedAt,
      detail: hasEdgeTts
        ? 'edge-tts CLI detected locally.'
        : 'Unavailable in AI Studio cloud preview container — desktop CLI fallback. Gemini TTS handles narration.',
    },
    {
      id: 'elevenlabs-api',
      name: 'ElevenLabs Voice API',
      category: 'media',
      status: hasEleven ? 'Waiting' : 'Not connected yet',
      checkedAt,
      detail: hasEleven
        ? 'ELEVENLABS_API_KEY configured (verify paid commercial plan and use Infinity voice IDs; legacy Default voices expire 31 Dec 2026).'
        : 'Not connected yet. Warning: Free plan is strictly non-commercial, blocks Voice Library via API, and legacy Default voices expire 31 Dec 2026.',
      missingRequirement: hasEleven ? undefined : 'Optional paid tier key if you want commercial non-Gemini voices (never clone real people).',
    },
  ];
}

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
    bindHost: bind.host,
    desktopMode: process.env.PROOFCUT_DESKTOP === '1',
    apiToken: process.env.PROOFCUT_API_TOKEN,
    requireToken: process.env.PROOFCUT_REQUIRE_API_TOKEN === '1',
    method: 'GET',
    path: '/api/creators',
  });
  if (bootTokenVerdict.allowed && bootTokenVerdict.warning) {
    console.warn(`[security] ${bootTokenVerdict.warning}`);
  }
  
/** Burn captions+credit into the export and refresh the draft check. */
async function finalizeDraftBurn(
  creatorId: string,
  clip: import('./src/types/studio').ReframedClipRecord,
  draft: { scenes: Array<{ startSec: number; endSec: number; onScreenCaption: string }>; checks: Array<{ id: string; status: string; detail: string }> },
  creditOverlayText?: string | null
): Promise<void> {
  await burnCaptionsIntoClip(creatorId, clip, draft.scenes, creditOverlayText);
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
  fallbackMime: string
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
    if (!validation.ok || !validation.kind) {
      fs.rmSync(sourcePath, { force: true });
      return { error: validation.errors.join(' '), status: 400 };
    }
    return { filename, mimeType, sizeBytes, kind: validation.kind, sourcePath };
  }
  const base64Data = String(body?.base64Data ?? '');
  if (!base64Data) return { error: '', status: 400 };
  const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const sizeBytes = Math.floor((cleanB64.length * 3) / 4);
  const validation = validateUploadMedia({ filename, mimeType, sizeBytes });
  if (!validation.ok || !validation.kind) return { error: validation.errors.join(' '), status: 400 };
  return { filename, mimeType, sizeBytes, kind: validation.kind, base64Data };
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
  const rateLimiter = new RateLimiter();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    // ── W4: security headers + desktop token (delimited) ──
    for (const [name, value] of Object.entries(
      securityHeaders(process.env.NODE_ENV === 'production'),
    )) {
      res.setHeader(name, value);
    }
    // CSRF guard: cross-site mutations to this local API are blocked
    // (server/apiGuard.ts). Not a substitute for auth on a public host.
    const verdict = checkApiRequest({
      method: req.method,
      path: req.path,
      origin: req.headers.origin,
      host: req.headers.host,
      secFetchSite: req.headers['sec-fetch-site'],
    });
    if (!verdict.allowed) {
      res.status(403).json({ error: verdict.reason, code: 'CROSS_SITE_BLOCKED' });
      return;
    }
    // Desktop mode: mutating /api needs the per-launch token the
    // Electron main process set as an HttpOnly cookie (or header).
    const tokenVerdict = checkDesktopApiToken({
      desktopMode: process.env.PROOFCUT_DESKTOP === '1',
      expectedToken: process.env.PROOFCUT_DESKTOP_TOKEN ?? '',
      method: req.method,
      path: req.path,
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
      bindHost: bind.host,
      desktopMode: process.env.PROOFCUT_DESKTOP === '1',
      apiToken: process.env.PROOFCUT_API_TOKEN,
      requireToken: process.env.PROOFCUT_REQUIRE_API_TOKEN === '1',
      method: req.method,
      path: req.path,
      authorization: req.headers.authorization,
      headerToken: req.headers['x-proofcut-api-token'] as string | undefined,
    });
    if (!apiTokenVerdict.allowed) {
      res.status(apiTokenVerdict.status).json({ error: apiTokenVerdict.reason, code: apiTokenVerdict.code });
      return;
    }
    // Rate-limit expensive/abusable endpoints per client.
    const limited = rateLimiter.check(req.method, req.path, req.ip || req.socket.remoteAddress || 'unknown');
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
          ? describeGroundingProbe(groundingState.getProbe('platform')).detail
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

    // Live optional Openverse CC0 audio search reachability probe
    let openverseCheck: SetupServiceCheck;
    const tOv = Date.now();
    try {
      const ovRes = await fetch('https://api.openverse.org/v1/audio/?q=piano&license=cc0&page_size=1', {
        signal: AbortSignal.timeout(5000),
      });
      if (ovRes.ok) {
        const ovData = (await ovRes.json()) as { result_count?: number };
        openverseCheck = {
          id: 'openverse-cc0',
          name: 'Openverse CC0 Audio Search (Real Human Tracks)',
          category: 'media',
          status: 'Working',
          checkedAt,
          detail: `Reachable in ${Date.now() - tOv}ms (${ovData.result_count ?? 0} CC0 sample matches). Verify each track's source page licence before commercial use.`,
        };
      } else {
        openverseCheck = {
          id: 'openverse-cc0',
          name: 'Openverse CC0 Audio Search (Real Human Tracks)',
          category: 'media',
          status: 'Failed',
          checkedAt,
          detail: `Openverse returned HTTP ${ovRes.status}. Reels run without music honestly when unavailable.`,
        };
      }
    } catch (err) {
      openverseCheck = {
        id: 'openverse-cc0',
        name: 'Openverse CC0 Audio Search (Real Human Tracks)',
        category: 'media',
        status: 'Failed',
        checkedAt,
        detail: 'Network/timeout error reaching Openverse. Never faked.',
      };
    }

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
      openverseCheck,
      ...getStaticIntegrationChecks(),
      ...getLocalEnvironmentChecks(),
    ];

    // Sync live probe cache for Gemini TTS and Openverse so Provider Settings reflects live test results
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
    setCachedProviderProbe({
      id: 'openverse',
      name: 'Openverse CC0 / CC-BY Audio (Free Commercial Music)',
      category: 'music',
      status: openverseCheck.status === 'Working' ? 'Working' : 'Failed',
      envVar: 'None required (free public API)',
      configured: true,
      maskedKey: 'No key needed (public CC0/CC-BY)',
      commercialNote:
        'Strictly filters commercial-allowed CC0 & CC-BY tracks with creator credit & source page link. Zero synthetic synth loops.',
      detail: openverseCheck.detail,
      httpStatus: openverseCheck.status === 'Working' ? 200 : undefined,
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

  // ── Provider Settings, Live Probes, TTS Play Test & Openverse CC0 Music ────
  app.get('/api/providers/status', (req, res) => {
    const keySource: GeminiKeySource = req.query.keySource === 'user_env' ? 'user_env' : 'platform';
    res.json({
      checkedAt: new Date().toISOString(),
      providers: getAllProvidersStatus(keySource),
      // Plain-language seat health + measured reliability (ideas #4/#21).
      providerHealth: providerHealth.plainSummary(),
    });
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

  app.get('/api/providers/openverse/search', async (req, res) => {
    try {
      const mood = typeof req.query.mood === 'string' ? req.query.mood : 'cinematic';
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const result = await searchOpenverseTracks({ mood, query: q });
      setCachedProviderProbe({
        id: 'openverse',
        name: 'Openverse CC0 / CC-BY Audio (Free Commercial Music)',
        category: 'music',
        status: 'Working',
        envVar: 'None required (free public API)',
        configured: true,
        maskedKey: 'No key needed (public CC0/CC-BY)',
        commercialNote:
          'Strictly filters commercial-allowed CC0 & CC-BY tracks with creator credit & source page link. Zero synthetic synth loops.',
        detail: `Live Openverse search ("${result.queryUsed}") returned ${result.tracks.length} commercial tracks (${result.totalMatches} total matches) in ${result.latencyMs}ms.`,
        httpStatus: 200,
        latencyMs: result.latencyMs,
        checkedAt: new Date().toISOString(),
      });
      res.json(result);
    } catch (err) {
      sendPlainError(res, 502, err, 'Openverse audio search failed.');
    }
  });

  // Serve locally downloaded Openverse/creator audio safely (path-confined, zero traversal)
  app.get('/api/creators/:id/audio/:filename', (req, res) => {
    try {
      const creatorId = req.params.id;
      const filename = req.params.filename;
      if (!isValidCreatorId(creatorId) || !/^[a-zA-Z0-9_-]+\.(mp3|wav|ogg|flac)$/i.test(filename)) {
        res.status(400).json({ error: 'Invalid creator ID or audio filename.' });
        return;
      }
      const audioDir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'audio');
      const fullPath = path.resolve(audioDir, filename);
      if (!fullPath.startsWith(audioDir + path.sep) || !fs.existsSync(fullPath)) {
        res.status(404).json({ error: 'Audio file not found.' });
        return;
      }
      const ext = path.extname(filename).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.mp3': 'audio/mpeg',
        '.wav': 'audio/wav',
        '.ogg': 'audio/ogg',
        '.flac': 'audio/flac',
      };
      res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'private, max-age=3600');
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
      if (!isValidCreatorId(creatorId) || !/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|mp4|webm|mov)$/i.test(filename)) {
        res.status(400).json({ error: 'Invalid creator ID or media filename.' });
        return;
      }
      const mediaDir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'media');
      const fullPath = path.resolve(mediaDir, filename);
      if (!fullPath.startsWith(mediaDir + path.sep) || !fs.existsSync(fullPath)) {
        res.status(404).json({ error: 'Media file not found.' });
        return;
      }
      const ext = path.extname(filename).toLowerCase();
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
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.sendFile(fullPath);
    } catch (err) {
      sendPlainError(res, 500, err, 'Failed to serve media file');
    }
  });

  app.post('/api/creators/:id/materials/import-openverse', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const title = String(req.body?.title ?? '').trim().slice(0, 120);
      const creator = String(req.body?.creator ?? 'Unknown creator').trim().slice(0, 80) || 'Unknown creator';
      const licence = String(req.body?.licence ?? '').trim().slice(0, 120) || 'licence unknown';
      const sourcePageUrl = String(req.body?.sourcePageUrl ?? '').trim() || undefined;
      const audioUrl = String(req.body?.audioUrl ?? '').trim();
      const mood = String(req.body?.mood ?? 'cinematic').trim().slice(0, 40);
      const fallbackDurationSec = Number(req.body?.durationSec ?? 0) || 0;

      if (!title || !audioUrl) {
        res.status(400).json({
          error: 'Track title and audioUrl are required.',
        });
        return;
      }

      const assetId = `mat-ov-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const analyzed = await downloadAndAnalyzeOpenverseTrack({
        creatorId: ws.id,
        assetId,
        audioUrl,
        fallbackDurationSec,
      });

      const asset: AssetProvenance = {
        id: assetId,
        title,
        kind: 'licensed_music_track',
        origin: 'licensed_audio',
        source: `Openverse Audio (${mood})`,
        creatorCredit: creator,
        licence,
        commercialAllowed: commercialAllowedForLicence(licence),
        addedAt: new Date().toISOString(),
        mediaUrl: analyzed.localMediaUrl,
        mimeType: 'audio/mpeg',
        mediaKind: 'audio',
        sourcePageUrl,
        durationSec: analyzed.durationSec,
        bpm: analyzed.bpmResult.bpm,
        bpmConfidence: analyzed.bpmResult.confidence,
        bpmNote: analyzed.bpmResult.note,
        beatTimestampsSec: analyzed.bpmResult.beatTimestampsSec,
        moodTag: mood,
        contentText: `${analyzed.bpmResult.note} (${analyzed.durationSec}s · ${Math.round(
          analyzed.fileSizeBytes / 1024
        )} KB local audio)`,
        tags: ['openverse', 'licensed_audio', mood, analyzed.bpmResult.bpm ? `${analyzed.bpmResult.bpm}bpm` : 'timed'],
      };

      ws.materials.unshift(asset);
      appendAuditEvent(ws, {
        stage: 'Openverse Music Import',
        action: `Imported commercial track "${title}" by ${creator} (${
          analyzed.bpmResult.bpm ? `${analyzed.bpmResult.bpm} BPM` : 'BPM not detected'
        })`,
        why: 'Real human-recorded CC0/CC-BY music with local FFmpeg BPM analysis for beat-synced scene cuts.',
        evidence: `Licence: ${licence} · Source: ${sourcePageUrl || audioUrl} · ${analyzed.bpmResult.note}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ material: asset, bpmResult: analyzed.bpmResult, workspace: ws });
    } catch (err) {
      sendPlainError(res, 502, err, 'Failed to import Openverse track.');
    }
  });

  // ── Creator Workspace Routes ───────────────────────────────────────────────
  app.get('/api/creators', (_req, res) => {
    try {
      res.json({ creators: listCreatorSummaries() });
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
        id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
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
      if (typeof req.body?.source === 'string' && req.body.source.trim()) {
        mat.source = req.body.source.trim();
      }
      if (typeof req.body?.licence === 'string' && req.body.licence.trim()) {
        mat.licence = req.body.licence.trim();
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

  // ── Video sourcing (Round 17): Instagram pasted-URL download ─────────────
  // Instagram is never searched (no public search API; the app's Instagram
  // token is invalid). A pasted reel/post URL is downloaded with yt-dlp,
  // verified on disk, and saved into the workspace materials so it can be
  // used as a scene visual. Licence is recorded as "licence unknown".
  app.post('/api/creators/:id/video-sourcing/instagram', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const url =
        typeof req.body?.url === 'string' && req.body.url.trim() ? req.body.url.trim() : '';
      if (!url) {
        res.status(400).json({ error: 'Provide an Instagram reel or post URL.' });
        return;
      }
      if (!isInstagramUrl(url)) {
        res.status(400).json({ error: 'That does not look like an Instagram reel or post URL.' });
        return;
      }
      const gate = validateRightsAttestation(req.body?.rightsAttestation);
      if (!gate.ok) {
        res.status(403).json({ error: gate.reason, code: 'rights_attestation_required' });
        return;
      }
      const asset = await downloadInstagramUrlAsAsset({ creatorId: ws.id, url, rightsAttestation: gate.attestation });
      ws.materials.unshift(asset);
      saveCreatorWorkspace(ws);
      res.status(200).json({ asset });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      console.error('instagram video-sourcing error:', err);
      sendPlainError(res, 502, err, 'Instagram download failed.', {
        stage: 'Video Sourcing',
        ...(code ? { code } : {}),
      });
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
      const job = startMakeReelJob(req.params.id, async (report, signal) => {
        try {

      const focusPrompt = typeof req.body?.focusPrompt === 'string' ? req.body.focusPrompt : undefined;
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
      const mergedWs = mergeGeneratedRun(freshWs, ws, run);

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
      }, { idempotencyKey, provenance: jobProvenance });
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
        run.unverifiedClaims = scanUnverifiedClaims([
          { where: 'hook', text: run.hook },
          { where: 'post caption', text: run.caption },
          ...run.scenes.flatMap((s) => [
            { where: `scene ${s.sceneNumber} voice`, text: s.voiceoverLine },
            { where: `scene ${s.sceneNumber} on-screen`, text: s.onScreenCaption },
          ]),
        ]);
      }
      run.coherenceLint = relintRun(run, ws.materials);
      run.scenes = run.scenes.map((sc) => ({
        ...sc,
        coherenceLint: run.coherenceLint?.scenes.find((l) => l.sceneNumber === sc.sceneNumber),
      }));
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
        const check = canApproveReel(run);
        if (!check.allowed) {
          res.status(400).json({ error: check.reason });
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
        allOk: scenes.every((s) => s.ok),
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
      // Hash-binding second line of defence: the content being marked
      // posted must be the content that was approved. Legacy approvals
      // (no fingerprint) bind the current content here, once.
      const currentFingerprint = reelRunApprovalFingerprint(run);
      const binding = verifyApprovalBinding(run.approvedContentFingerprint, currentFingerprint);
      if (binding === 'bound_mismatch') {
        run.approvalStatus = 'pending_creator_approval';
        run.approvedAt = undefined;
        run.approvedContentFingerprint = undefined;
        saveCreatorWorkspace(ws);
        res.status(409).json({ error: APPROVAL_CHANGED_ERROR });
        return;
      }
      if (binding === 'unbound_legacy') {
        run.approvedContentFingerprint = currentFingerprint;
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

      const sanitized = sanitizeUntrustedText(rawText);
      const det = runDeterministicInboxTriage(sanitized, channel);

      let draftedReply: string | undefined;
      let draftGuardWarnings: string[] = [];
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
      res.status(201).json({ outcome, workspace: ws });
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
      const filePath = path.resolve(videosDir, filename);
      if (!filePath.startsWith(videosDir + path.sep) || !fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Reframed media file not found.' });
        return;
      }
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
    if (!detected) {
      res.status(400).json({ error: validateUploadMedia({ filename, mimeType, sizeBytes: 1 }).errors.join(' ') });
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
    req.on('data', (chunk: Buffer) => {
      received += chunk.length;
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
    out.on('finish', () => {
      if (rejected) return;
      if (received === 0) {
        fs.rmSync(dest, { force: true });
        res.status(400).json({ error: `"${filename}" looks empty (0 MB). Pick the original file and try again.` });
        return;
      }
      res.status(201).json({
        uploadId, filename, mimeType, sizeBytes: received,
        kind: detected.isImage ? 'image' : 'video',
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
  }
  const sessionMetaPath = (dir: string, id: string) => path.join(dir, `${id}.json`);
  const sessionPartsDir = (dir: string, id: string) => path.join(dir, `${id}.parts`);
  const readSession = (dir: string, id: string): UploadSessionMeta | null => {
    if (!/^staged-[a-z0-9-]+$/.test(id)) return null;
    try { return JSON.parse(fs.readFileSync(sessionMetaPath(dir, id), 'utf8')); } catch { return null; }
  };
  const receivedChunks = (dir: string, id: string): number[] => {
    const pd = sessionPartsDir(dir, id);
    if (!fs.existsSync(pd)) return [];
    return fs.readdirSync(pd)
      .map((f) => /^part-(\d+)$/.exec(f)?.[1])
      .filter((x): x is string => x != null)
      .map(Number).sort((a, b) => a - b);
  };
  const freeDiskBytes = (dir: string): number => {
    try {
      const st = fs.statfsSync(dir);
      return Number(st.bavail) * Number(st.bsize);
    } catch { return Number.POSITIVE_INFINITY; }
  };
  const cleanupOldUploadSessions = (dir: string) => {
    for (const f of fs.readdirSync(dir)) {
      if (!f.startsWith('staged-')) continue;
      try {
        const fp = path.join(dir, f);
        if (Date.now() - fs.statSync(fp).mtimeMs > 24 * 60 * 60 * 1000) {
          fs.rmSync(fp, { recursive: true, force: true });
        }
      } catch { /* ignore */ }
    }
  };

  app.post('/api/creators/:id/media-upload/init', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
    const filename = String(req.body?.filename ?? 'upload.mp4').slice(0, 160);
    const mimeType = String(req.body?.mimeType ?? '').trim();
    const sizeBytes = Number(req.body?.sizeBytes ?? 0);
    const validation = validateUploadMedia({ filename, mimeType, sizeBytes });
    if (!validation.ok || !validation.kind) {
      res.status(400).json({ error: validation.errors.join(' ') });
      return;
    }
    const dir = stagedVideosDir(ws.id);
    cleanupOldUploadSessions(dir);
    const free = freeDiskBytes(dir);
    // Assembly briefly needs a second copy; keep 256 MB headroom for output.
    const needed = sizeBytes + 256 * 1024 * 1024;
    if (free < needed) {
      res.status(507).json({
        error: `Not enough server disk space for a ${formatUploadMb(sizeBytes)} upload (about ${formatUploadMb(Math.max(0, free))} free). Free space or upload a smaller/trimmed file.`,
      });
      return;
    }
    const { totalChunks } = planUploadChunks(sizeBytes);
    const uploadId = `staged-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const meta: UploadSessionMeta = {
      uploadId, filename, mimeType, sizeBytes, totalChunks,
      createdAt: new Date().toISOString(),
    };
    fs.mkdirSync(sessionPartsDir(dir, uploadId), { recursive: true });
    fs.writeFileSync(sessionMetaPath(dir, uploadId), JSON.stringify(meta));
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
    const chunkHash = expectedSha256 ? createHash('sha256') : null;
    const dest = path.join(sessionPartsDir(dir, meta.uploadId), `part-${index}`);
    const tmp = `${dest}.tmp-${Math.random().toString(36).slice(2, 6)}`;
    const out = fs.createWriteStream(tmp);
    let received = 0;
    let rejected = false;
    req.on('data', (chunk: Buffer) => {
      received += chunk.length;
      chunkHash?.update(chunk);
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
      if (chunkHash && chunkHash.digest('hex') !== expectedSha256) {
        fs.rmSync(tmp, { force: true });
        res.status(400).json({ error: `Upload part ${index + 1} failed its checksum and was discarded. It will be re-sent.`, index, checksumMismatch: true });
        return;
      }
      fs.renameSync(tmp, dest);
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
    if (received.length !== meta.totalChunks) {
      res.status(409).json({
        error: `Upload is not complete yet (${received.length} of ${meta.totalChunks} parts received). Resume the upload to send the missing parts.`,
        receivedChunks: received,
      });
      return;
    }
    const detected = uploadExtensionFor(meta.filename, meta.mimeType);
    if (!detected) { res.status(400).json({ error: 'That file format is not supported.' }); return; }
    const dest = path.join(dir, `${meta.uploadId}-src${detected.ext}`);
    try {
      const out = fs.createWriteStream(dest);
      for (let i = 0; i < meta.totalChunks; i++) {
        await new Promise<void>((resolve, reject) => {
          const inp = fs.createReadStream(path.join(sessionPartsDir(dir, meta.uploadId), `part-${i}`));
          inp.on('error', reject);
          inp.on('end', resolve);
          inp.pipe(out, { end: false });
        });
      }
      await new Promise<void>((resolve, reject) => { out.end(() => resolve()); out.on('error', reject); });
      const assembled = fs.statSync(dest).size;
      if (assembled !== meta.sizeBytes) {
        fs.rmSync(dest, { force: true });
        res.status(400).json({ error: 'Assembled file size did not match the upload. Restart the upload.' });
        return;
      }
      fs.rmSync(sessionPartsDir(dir, meta.uploadId), { recursive: true, force: true });
      fs.rmSync(sessionMetaPath(dir, meta.uploadId), { force: true });
      res.status(201).json({
        uploadId: meta.uploadId, filename: meta.filename, mimeType: meta.mimeType,
        sizeBytes: assembled, kind: detected.isImage ? 'image' : 'video',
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
      const up = resolveMediaUpload(ws.id, req.body, 'clip.mp4', 'video/mp4');
      if ('error' in up) {
        res.status(up.status).json({ error: up.error || 'Upload a video or image file to reframe to 9:16.' });
        return;
      }
      const clip = await reframeResolvedUpload(ws.id, up, { subjectXNorm, subjectYNorm });

      ws.reframedClips = [clip, ...(ws.reframedClips ?? [])].slice(0, 20);

      if (addToMaterials && clip.mimeType === 'image/png') {
        const mat: AssetProvenance = {
          id: `mat-rf-${Date.now()}`,
          title: `Reframed 9:16 — ${clip.sourceFilename}`,
          kind: 'image_frame',
          origin: 'creator_original',
          source: 'Creator Upload (FFmpeg 9:16 Reframe)',
          creatorCredit: ws.handle,
          licence: 'Creator-Owned Original',
          commercialAllowed: true,
          addedAt: clip.createdAt,
          mediaUrl: clip.mediaUrl,
          tags: ['reframed-9x16', 'creator-original'],
        };
        ws.materials.unshift(mat);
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

  // Upload-to-Reel: user media -> FFmpeg 9:16 reframe (existing path) ->
  // deterministic pacing/caption draft -> human approval gate. The media
  // is not AI-analysed; the draft labels that honestly. Auto-publish off.
  app.post('/api/creators/:id/upload-reel', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const up = resolveMediaUpload(ws.id, req.body, 'clip.mp4', 'video/mp4');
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
      const uploadCredit = buildCreditLine({
        creditName: String(req.body?.creditName ?? '').trim(),
        sourceUrl: String(req.body?.sourceUrl ?? '').trim(),
        context: 'uploaded media',
      });
      await finalizeDraftBurn(ws.id, clip, draft, uploadCredit?.overlayText);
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
        credit: uploadCredit ?? undefined,
        copySource,
        copyProviderNote,
        aiCritique,
        status: 'pending_approval',
        autoPublishEnabled: false,
        createdAt: new Date().toISOString(),
      };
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
      res.status(201).json({ uploadReel: record, workspace: ws });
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
      record.hook = hook;
      record.scenes = record.scenes.map((scene, i) => ({
        ...scene,
        onScreenCaption:
          i === 0
            ? hook
            : String(captions[i] ?? scene.onScreenCaption).trim().slice(0, 80) ||
              scene.onScreenCaption,
      }));
      record.copySource = 'template';
      record.copyProviderNote = 'Hook/captions edited by the creator.';
      await finalizeDraftBurn(ws.id, record.clip, record, record.credit?.overlayText);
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
      const result = decideUploadReel(record, action);
      if (!result.ok || !result.status) {
        res.status(409).json({ error: result.error ?? 'That decision is not allowed.' });
        return;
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
        evidence: record.decisionNote || record.pacingLabel,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.json({ uploadReel: record, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Decision failed');
    }
  });


  // ── Media Source Hub ─────────────────────────────────────────────────────
  // Stock search/import (licensed footage), YouTube/Instagram URL records
  // with an explicit rights declaration (reference-only can never become
  // footage), and meme-template drafts. No scraping, no YouTube download
  // is faked: own/CC YouTube is import-pending until the user supplies
  // the file via Upload to Reel. Auto-publish stays OFF everywhere.

  app.get('/api/creators/:id/media-sources/stock-search', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const q = String(req.query.q ?? '').trim().slice(0, 90);
      if (!q) {
        res.status(400).json({ error: 'Type a search phrase, e.g. "city night traffic".' });
        return;
      }
      const kind = req.query.kind === 'image' ? 'image' : 'video';
      const providers = stockProviderStatus();
      const searches: Array<Promise<StockCandidate[]>> =
        kind === 'video'
          ? [searchPixabayVideos(q), searchPexelsVideos(q)]
          : [searchPixabayImages(q), searchOpenverseImages(q)];
      const settled = await Promise.allSettled(searches);
      const results = settled
        .flatMap((s) => (s.status === 'fulfilled' ? s.value : []))
        .map((c) => normalizeStockResult(c));
      const notes: string[] = [];
      if (providers.pixabay === 'needs_key') {
        notes.push('Pixabay needs a free PIXABAY_API_KEY in AI Studio Secrets — skipped for now.');
      }
      if (kind === 'video' && providers.pexels === 'needs_key') {
        notes.push('Pexels needs a free PEXELS_API_KEY in AI Studio Secrets — skipped for now.');
      }
      if (kind === 'image') {
        notes.push('Openverse images are keyless; licence shown per result, verify before commercial export.');
      }
      if (results.length === 0) {
        notes.push('No results returned. Try different keywords, or add the free stock keys above.');
      }
      res.json({ query: q, kind, providers, results, notes });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? `Stock search failed: ${err.message}` : 'Stock search failed.',
      });
    }
  });

  app.post('/api/creators/:id/media-sources/stock-import', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const raw = (req.body?.candidate ?? {}) as Record<string, unknown>;
      const provider = String(raw.provider ?? '');
      const knownProviders = ['Pixabay Video', 'Pixabay Photo', 'Openverse Image', 'Pexels Video', 'Pexels Photo'];
      if (!knownProviders.includes(provider)) {
        res.status(400).json({ error: 'Pick a result from stock search first.' });
        return;
      }
      const mediaType = raw.mediaType === 'image' ? 'image' : 'video';
      // Licence is derived server-side by provider, never trusted from the client.
      const licence =
        provider.startsWith('Pixabay')
          ? 'Pixabay Content License (Free Commercial Use)'
          : provider.startsWith('Pexels')
            ? 'Pexels License (Free Commercial Use)'
            : String(raw.licence ?? '').trim().slice(0, 120) || 'licence unknown';
      const candidate: StockCandidate = {
        id: String(raw.id ?? '').slice(0, 80) || `stock-${Date.now()}`,
        title: String(raw.title ?? 'Stock media').trim().slice(0, 140),
        mediaUrl: String(raw.mediaUrl ?? '').trim(),
        sourcePageUrl: String(raw.sourcePageUrl ?? '').trim().slice(0, 500),
        creatorCredit: String(raw.creatorCredit ?? 'Unknown creator').trim().slice(0, 80),
        provider: provider as StockCandidate['provider'],
        mediaType,
        licence,
        tags: Array.isArray(raw.tags) ? raw.tags.map((t) => String(t).slice(0, 40)).slice(0, 8) : [],
      };
      if (!candidate.mediaUrl.startsWith('https://')) {
        res.status(400).json({ error: 'That stock result has no usable media URL.' });
        return;
      }
      // Licence is derived from the provider name, so the media must
      // actually be hosted by that provider — otherwise any URL could
      // be laundered into "verified free commercial use" footage.
      const origin = validateStockCandidateOrigin({
        provider,
        mediaUrl: candidate.mediaUrl,
        sourcePageUrl: candidate.sourcePageUrl,
        licence,
      });
      if (!origin.ok) {
        res.status(400).json({ error: origin.error });
        return;
      }
      const mode = req.body?.mode === 'upload_reel' ? 'upload_reel' : 'material';
      const asset = await downloadAndCacheStockAsset({
        creatorId: ws.id,
        candidate,
        sceneNumber: 1,
      });
      asset.commercialAllowed = origin.commercialAllowed;
      ws.materials.unshift(asset);
      const licenceRecord = buildLicenceRecord({
        provider,
        creatorCredit: candidate.creatorCredit,
        licence,
        sourcePageUrl: candidate.sourcePageUrl,
        verified: provider !== 'Openverse Image',
      });
      const record: MediaSourceRecord = {
        id: `media-src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        platform: 'stock',
        title: candidate.title,
        sourceUrl: candidate.sourcePageUrl || candidate.mediaUrl,
        sourcePageUrl: candidate.sourcePageUrl,
        mediaUrl: asset.mediaUrl,
        mimeType: asset.mimeType,
        mediaKind: mediaType,
        creatorCredit: candidate.creatorCredit,
        licence: licenceRecord.licence,
        licenceVerified: licenceRecord.licenceVerified,
        attribution: licenceRecord.attribution,
        rightsDeclaration: 'licensed_stock',
        allowedUse: 'footage',
        status: 'ready',
        materialId: asset.id,
        notes: ['Licensed stock downloaded and verified on disk; attribution recorded.'],
        createdAt: new Date().toISOString(),
      };

      let uploadReel: UploadReelRecord | undefined;
      if (mode === 'upload_reel') {
        const filename = path.basename(asset.mediaUrl ?? '');
        const localPath = path.resolve(process.cwd(), 'data', 'creators', ws.id, 'media', filename);
        const buf = fs.readFileSync(localPath);
        const clip = await reframeUploadedMediaTo916({
          creatorId: ws.id,
          filename,
          mimeType: asset.mimeType || (mediaType === 'image' ? 'image/jpeg' : 'video/mp4'),
          base64Data: buf.toString('base64'),
          subjectXNorm: 0.5,
          subjectYNorm: 0.5,
          focalMode: 'auto',
          animateStill: true,
        });
        const draft = buildUploadReelDraft({
          filename: clip.sourceFilename,
          isImage: mediaType === 'image',
          durationSec: clip.durationSec,
          detectedCutsSec: clip.detectedCutsSec,
        silenceStartsSec: clip.silenceStartsSec,
        beatTimestampsSec: clip.beatTimestampsSec,
          framingRetainedPct: clip.framingRetainedPct,
          outputWidth: clip.outputWidth,
          outputHeight: clip.outputHeight,
          title: candidate.title,
          topic: String(req.body?.topic ?? '').trim() || candidate.title,
        });
        await finalizeDraftBurn(
          ws.id,
          clip,
          draft,
          candidate.creatorCredit ? `Credit: ${candidate.creatorCredit}` : null
        );
        await finalizeDraftBurn(
          ws.id,
          clip,
          draft,
          candidate.creatorCredit ? `Credit: ${candidate.creatorCredit}` : null
        );
        uploadReel = {
          id: `upload-reel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: draft.title,
          topic: draft.topic,
          hook: draft.hook,
          clip,
          isImage: mediaType === 'image',
          scenes: draft.scenes,
          totalDurationSec: draft.totalDurationSec,
          pacingLabel: draft.pacingLabel,
          postCaption: draft.postCaption,
          checks: draft.checks,
          lintPassed: draft.lintPassed,
          blockingIssues: draft.blockingIssues,
          licenceNote: `Licensed stock footage. ${licenceRecord.attribution}.`,
          musicNote: draft.musicNote,
          honestyNotes: [
            ...draft.honestyNotes,
            'Base footage is licensed stock from the Media Source Hub, not user-uploaded media.',
          ],
          status: 'pending_approval',
          autoPublishEnabled: false,
          createdAt: new Date().toISOString(),
        };
        ws.uploadReels = [uploadReel, ...(ws.uploadReels ?? [])].slice(0, 20);
        record.uploadReelId = uploadReel.id;
      }
      ws.mediaSources = [record, ...(ws.mediaSources ?? [])].slice(0, 50);
      appendAuditEvent(ws, {
        stage: 'Media Source Hub',
        action: `Imported stock ${mediaType} "${candidate.title}" from ${provider}${mode === 'upload_reel' ? ' and built an Upload to Reel draft' : ' into materials'}`,
        why: 'Licensed stock footage with attribution, instead of images only.',
        evidence: licenceRecord.attribution,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ mediaSource: record, material: asset, uploadReel, workspace: ws });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? `Stock import failed: ${err.message}` : 'Stock import failed.',
      });
    }
  });

  app.post('/api/creators/:id/media-sources/url', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const classified = classifyMediaUrl(String(req.body?.url ?? ''));
      if (classified.platform !== 'youtube' && classified.platform !== 'instagram') {
        res.status(400).json({
          error: 'Paste a YouTube or Instagram video/reel URL. Other links belong in materials or notes.',
        });
        return;
      }
      if (!classified.mediaId || !classified.canonicalUrl) {
        res.status(400).json({
          error: `That ${classified.platform === 'youtube' ? 'YouTube' : 'Instagram'} link does not point to a single video. Paste a watch, Shorts, or reel URL.`,
        });
        return;
      }
      const declaration = String(req.body?.declaration ?? '') as RightsDeclaration;
      if (!['own', 'creative_commons', 'reference_only'].includes(declaration)) {
        res.status(400).json({
          error: 'Declare the rights first: your own video, Creative Commons, or reference only.',
        });
        return;
      }
      const segment = validateSegment(req.body?.segmentStartSec, req.body?.segmentEndSec);
      if (!segment.ok) {
        res.status(400).json({ error: segment.error });
        return;
      }
      const lane = resolveRightsLane(classified.platform, declaration);
      const licence =
        declaration === 'creative_commons'
          ? 'Creative Commons (declared by user; keep attribution)'
          : declaration === 'own'
            ? 'Creator-owned (declared by user, not verified)'
            : 'licence unknown — reference only, no reuse';
      const licenceRecord = buildLicenceRecord({
        provider: classified.platform === 'youtube' ? 'YouTube' : 'Instagram',
        creatorCredit: String(req.body?.creatorCredit ?? '').trim().slice(0, 80) || 'Unknown creator',
        licence,
        sourcePageUrl: classified.canonicalUrl,
        verified: false,
      });
      const record: MediaSourceRecord = {
        id: `media-src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        platform: classified.platform,
        title:
          String(req.body?.title ?? '').trim().slice(0, 140) ||
          `${classified.platform === 'youtube' ? 'YouTube' : 'Instagram'} ${classified.kind} ${classified.mediaId}`,
        sourceUrl: classified.canonicalUrl,
        sourcePageUrl: classified.canonicalUrl,
        creatorCredit: String(req.body?.creatorCredit ?? '').trim().slice(0, 80) || 'Unknown creator',
        licence: licenceRecord.licence,
        licenceVerified: false,
        attribution: licenceRecord.attribution,
        rightsDeclaration: declaration,
        allowedUse: lane.allowedUse,
        status: lane.status,
        segmentStartSec: segment.startSec,
        segmentEndSec: segment.endSec,
        notes: [...lane.notes, lane.nextStep],
        createdAt: new Date().toISOString(),
      };
      ws.mediaSources = [record, ...(ws.mediaSources ?? [])].slice(0, 50);
      appendAuditEvent(ws, {
        stage: 'Media Source Hub',
        action: `Recorded ${classified.platform} source "${record.title}" as ${lane.allowedUse}`,
        why: 'Explicit rights lane: reference-only footage is never reused; own/CC waits for the user-supplied file.',
        evidence: `${classified.canonicalUrl} · declaration=${declaration}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ mediaSource: record, nextStep: lane.nextStep, workspace: ws });
    } catch (err) {
      sendPlainError(res, 400, err, 'Could not record that source.');
    }
  });

  app.post('/api/creators/:id/media-sources/:sourceId/use-as-footage', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const record = (ws.mediaSources ?? []).find((r) => r.id === req.params.sourceId);
      if (!record) {
        res.status(404).json({ error: 'Media source not found.' });
        return;
      }
      const verdict = assertCanUseAsFootage(record);
      if (!verdict.ok) {
        res.status(409).json({ error: verdict.error, mediaSource: record });
        return;
      }
      res.json({ ok: true, mediaSource: record, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Footage check failed');
    }
  });

  app.post('/api/creators/:id/media-sources/meme-draft', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const templates = buildMemeTemplateOptions(KNOWLEDGE_BOOK_ENTRIES);
      const template = templates.find((t) => t.id === String(req.body?.templateId ?? ''));
      if (!template) {
        res.status(400).json({ error: 'Pick a meme template format first.' });
        return;
      }
      const captions = applyMemeCaptions({
        templateName: template.name,
        topText: String(req.body?.topText ?? ''),
        bottomText: String(req.body?.bottomText ?? ''),
      });
      if (!captions.lintPassed) {
        res.status(400).json({ error: captions.issues.join(' ') });
        return;
      }
      const hasUpload = Boolean(String(req.body?.base64Data ?? '') || String(req.body?.uploadId ?? ''));
      const record: MediaSourceRecord = {
        id: `media-src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        platform: 'meme_template',
        title: template.name,
        sourceUrl: '',
        creatorCredit: 'Template format (Knowledge Book)',
        licence: template.licence,
        licenceVerified: false,
        attribution: `${template.name} format — ${template.licence} (not verified by ProofCut)`,
        rightsDeclaration: 'user_uploaded_template',
        allowedUse: 'upload_required',
        status: 'upload_required',
        templateId: template.id,
        topCaption: captions.topCaption,
        bottomCaption: captions.bottomCaption,
        notes: [
          'Meme format with caption slots; licence status as labelled, not cleared by ProofCut.',
          hasUpload
            ? 'Template image supplied by user; draft built in Upload to Reel for approval.'
            : 'Upload your own template image to turn this into a reel draft.',
        ],
        createdAt: new Date().toISOString(),
      };

      let uploadReel: UploadReelRecord | undefined;
      if (hasUpload) {
        const up = resolveMediaUpload(ws.id, req.body, 'meme-template.png', 'image/png');
        if ('error' in up || up.kind !== 'image') {
          res.status(400).json({
            error: ('error' in up && up.error) || 'Meme template must be an image (PNG, JPG, WebP, HEIC or GIF), max 3 GB.',
          });
          return;
        }
        const clip = await reframeResolvedUpload(ws.id, up, {
          subjectXNorm: 0.5, subjectYNorm: 0.5, focalMode: 'auto', animateStill: true,
        });
        const draft = buildUploadReelDraft({
          filename: clip.sourceFilename,
          isImage: true,
          durationSec: clip.durationSec,
          framingRetainedPct: clip.framingRetainedPct,
          outputWidth: clip.outputWidth,
          outputHeight: clip.outputHeight,
          title: template.name,
          topic: captions.bottomCaption,
        });
        const scenes = draft.scenes.map((scene, i) => ({
          ...scene,
          onScreenCaption:
            i === 0
              ? captions.topCaption
              : i === draft.scenes.length - 1
                ? captions.bottomCaption
                : scene.onScreenCaption,
          voiceoverLine: i === 0 ? captions.voiceoverLine : scene.voiceoverLine,
        }));
        await finalizeDraftBurn(ws.id, clip, { scenes, checks: draft.checks }, null);
        uploadReel = {
          id: `upload-reel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: draft.title,
          topic: draft.topic,
          hook: captions.topCaption.split(/\s+/).slice(0, 9).join(' '),
          clip,
          isImage: true,
          scenes,
          totalDurationSec: draft.totalDurationSec,
          pacingLabel: draft.pacingLabel,
          postCaption: draft.postCaption,
          checks: [
            ...draft.checks,
            {
              id: 'meme_captions',
              label: 'Meme captions',
              status: 'pass' as const,
              detail: `Top "${captions.topCaption}" / bottom "${captions.bottomCaption}" passed the caption guard; voiceover is a separate spoken line.`,
            },
          ],
          lintPassed: draft.lintPassed,
          blockingIssues: draft.blockingIssues,
          licenceNote: `Meme template format: ${template.licence} (not verified). Template image supplied by user; rights asserted by uploader.`,
          musicNote: draft.musicNote,
          honestyNotes: [
            ...draft.honestyNotes,
            'Meme captions are burned into the exported file when the ASS renderer succeeds; check the captions_burned check.',
          ],
          status: 'pending_approval',
          autoPublishEnabled: false,
          createdAt: new Date().toISOString(),
        };
        ws.uploadReels = [uploadReel, ...(ws.uploadReels ?? [])].slice(0, 20);
        record.uploadReelId = uploadReel.id;
        record.mediaUrl = clip.mediaUrl;
        record.mimeType = clip.mimeType;
        record.mediaKind = 'image';
      }
      ws.mediaSources = [record, ...(ws.mediaSources ?? [])].slice(0, 50);
      appendAuditEvent(ws, {
        stage: 'Media Source Hub',
        action: `Meme draft "${template.name}" (top: "${captions.topCaption}", bottom: "${captions.bottomCaption}")${uploadReel ? ' built in Upload to Reel' : ' recorded, awaiting template image'}`,
        why: 'Meme formats with caption slots and labelled licence status, approval-gated like every reel.',
        evidence: record.attribution,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ mediaSource: record, uploadReel, workspace: ws });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? `Meme draft failed: ${err.message}` : 'Meme draft failed.',
      });
    }
  });



  // Meme/commentary excerpt lane: user uploads an excerpt they already
  // have (anime/movie scene, creator meme moment). No downloader, no
  // bundled clip library. Source + link, purpose, transformative
  // commentary and explicit user attestation are required; licence is
  // recorded as rights-not-verified. Approval gate, auto-publish OFF.
  app.post('/api/creators/:id/media-sources/excerpt', async (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      const up = resolveMediaUpload(ws.id, req.body, 'excerpt.mp4', 'video/mp4');
      if ('error' in up) {
        res.status(up.status).json({
          error: up.error || 'Upload the excerpt clip you already have. ProofCut does not download clips from YouTube or Instagram.',
        });
        return;
      }
      const validation = { ok: true, kind: up.kind };
      const sourceName = String(req.body?.sourceName ?? '').trim().slice(0, 120);
      const sourceUrl = String(req.body?.sourceUrl ?? '').trim().slice(0, 500);
      const purpose = String(req.body?.purpose ?? '');
      const commentary = String(req.body?.commentary ?? '').trim().slice(0, 500);
      const attested = req.body?.attested === true;
      const preCheck = validateExcerpt({
        sourceName,
        sourceUrl,
        purpose,
        commentary,
        attested,
      });
      if (!preCheck.ok) {
        res.status(400).json({ error: preCheck.errors.join(' ') });
        return;
      }
      const clip = await reframeResolvedUpload(ws.id, up, {
        subjectXNorm: 0.5, subjectYNorm: 0.5, focalMode: 'auto', animateStill: true,
      });
      const checked = validateExcerpt({
        sourceName,
        sourceUrl,
        purpose,
        commentary,
        attested,
        durationSec: clip.durationSec,
      });
      const isImage = validation.kind === 'image';
      const draft = buildUploadReelDraft({
        filename: clip.sourceFilename,
        isImage,
        durationSec: clip.durationSec,
        detectedCutsSec: clip.detectedCutsSec,
        silenceStartsSec: clip.silenceStartsSec,
        beatTimestampsSec: clip.beatTimestampsSec,
        framingRetainedPct: clip.framingRetainedPct,
        outputWidth: clip.outputWidth,
        outputHeight: clip.outputHeight,
        title: String(req.body?.title ?? '').trim() || `${sourceName} — ${purpose}`,
        topic: commentary,
        hookTopic: sourceName,
        postCaptionText: `${commentary} — excerpt via ${sourceName}, credited in video and description.`,
      });
      const credit = buildCreditLine({
        creditName: String(req.body?.creditName ?? '').trim() || sourceName,
        sourceUrl,
        context: `meme/commentary excerpt (${purpose})`,
      });
      const descriptionText = appendCreditToDescription(commentary, credit);
      await finalizeDraftBurn(ws.id, clip, draft, credit?.overlayText);
      const uploadReel: UploadReelRecord = {
        id: `upload-reel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: draft.title,
        topic: draft.topic,
        hook: draft.hook,
        clip,
        isImage,
        scenes: draft.scenes,
        totalDurationSec: draft.totalDurationSec,
        pacingLabel: draft.pacingLabel,
        postCaption: {
          ...draft.postCaption,
          text: appendCreditToDescription(draft.postCaption.text, credit),
        },
        credit: credit ?? undefined,
        checks: [
          ...draft.checks,
          {
            id: 'creator_credit',
            label: 'Creator / organisation credit',
            status: 'pass' as const,
            detail: credit
              ? `Small-font bottom overlay: "${credit.overlayText}". Description includes credit + source link. ${CREDIT_ATTRIBUTION_NOTE}`
              : 'No credit name recorded.',
          },
          {
            id: 'excerpt_attribution',
            label: 'Excerpt attribution',
            status: 'pass' as const,
            detail: `Source: ${sourceName} (${sourceUrl}). Licence: ${EXCERPT_LICENCE_LABEL}.`,
          },
          {
            id: 'excerpt_commentary',
            label: 'Transformative commentary',
            status: 'pass' as const,
            detail: `Purpose: ${purpose}. Your commentary: "${commentary}"`,
          },
          {
            id: 'excerpt_length',
            label: 'Excerpt length',
            status: checked.warnings.length > 0 ? ('warn' as const) : ('pass' as const),
            detail:
              checked.warnings[0] ??
              `Excerpt within the ${EXCERPT_WARN_SEC}s guidance. Guidance only, not a legal clearance.`,
          },
          {
            id: 'excerpt_attestation',
            label: 'User attestation',
            status: 'warn' as const,
            detail:
              'You attested that you checked rights and harmfulness yourself. ProofCut did not verify rights and does not clear this excerpt.',
          },
        ],
        lintPassed: draft.lintPassed,
        blockingIssues: draft.blockingIssues,
        licenceNote: `${EXCERPT_LICENCE_LABEL}. Source: ${sourceName} (${sourceUrl}). Only post if your own rights check holds.`,
        musicNote: draft.musicNote,
        honestyNotes: [
          ...draft.honestyNotes,
          'Excerpt supplied by you; ProofCut did not download it and holds no library of third-party clips.',
          ...checked.warnings,
        ],
        status: 'pending_approval',
        autoPublishEnabled: false,
        createdAt: new Date().toISOString(),
      };
      ws.uploadReels = [uploadReel, ...(ws.uploadReels ?? [])].slice(0, 20);
      const record: MediaSourceRecord = {
        id: `media-src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        platform: 'excerpt',
        title: uploadReel.title,
        sourceUrl,
        sourcePageUrl: sourceUrl,
        mediaUrl: clip.mediaUrl,
        mimeType: clip.mimeType,
        mediaKind: isImage ? 'image' : 'video',
        creatorCredit: sourceName,
        licence: EXCERPT_LICENCE_LABEL,
        licenceVerified: false,
        attribution: `${sourceName} (${sourceUrl}) — ${EXCERPT_LICENCE_LABEL}`,
        rightsDeclaration: 'third_party_excerpt',
        allowedUse: 'footage',
        status: 'ready',
        excerptPurpose: purpose as MediaSourceRecord['excerptPurpose'],
        creditName: credit?.creditName,
        descriptionText,
        commentary,
        attestedAt: new Date().toISOString(),
        uploadReelId: uploadReel.id,
        notes: [
          'User-supplied excerpt with attestation and transformative commentary.',
          ...checked.warnings,
          'Approval unlocks download/manual posting only; auto-publish remains OFF.',
        ],
        createdAt: new Date().toISOString(),
      };
      ws.mediaSources = [record, ...(ws.mediaSources ?? [])].slice(0, 50);
      appendAuditEvent(ws, {
        stage: 'Media Source Hub',
        action: `Excerpt draft "${uploadReel.title}" from ${sourceName} (${purpose}, attested by user)`,
        why: 'Meme/commentary workflow with attribution, transformative commentary and explicit user attestation; no downloading or clip library.',
        evidence: record.attribution,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ mediaSource: record, uploadReel, warnings: checked.warnings, workspace: ws });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? `Excerpt draft failed: ${err.message}` : 'Excerpt draft failed.',
      });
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

  app.get('/api/creators/:id/agency/oauth-status', (req, res) => {
    try {
      const ws = loadCreatorWorkspace(req.params.id);
      if (!ws) {
        res.status(404).json({ error: 'Creator workspace not found.' });
        return;
      }
      res.json({ oauth: oauthConfigStatus(process.env) });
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
        const classified = classifyMediaUrl(sourceUrl);
        if (classified.platform !== platform || !classified.mediaId || !classified.canonicalUrl) {
          res.status(400).json({
            error: `Paste a single ${platform === 'youtube' ? 'YouTube watch/Shorts' : 'Instagram reel/post'} URL from ${client.name}\u2019s account.`,
          });
          return;
        }
        sourceUrl = classified.canonicalUrl;
        title =
          title ||
          `${platform === 'youtube' ? 'YouTube' : 'Instagram'} ${classified.kind} ${classified.mediaId}`;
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
      const oauth = oauthConfigStatus(process.env).find((p) => p.platform === platform);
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
      const credit = buildCreditLine({
        creditName: String(req.body?.creditName ?? '').trim() || client.name,
        sourceUrl: String(req.body?.creditSourceUrl ?? '').trim() || item.sourceUrl,
        context: `agency client clip for ${client.name}${client.campaignName ? ` (${client.campaignName})` : ''}`,
      });
      const descriptionText = appendCreditToDescription(caption || topic, credit);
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
        CREDIT_ATTRIBUTION_NOTE,
      ];

      if (footage.ok && fileSupplied) {
        const up = resolveMediaUpload(ws.id, req.body, 'client-clip.mp4', 'video/mp4');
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
        });
        pacingLabel = draft.pacingLabel;
        await finalizeDraftBurn(ws.id, clip, draft, credit?.overlayText);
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
            text: appendCreditToDescription(caption || draft.postCaption.text, credit),
          },
          credit: credit ?? undefined,
          checks: [
            ...draft.checks,
            {
              id: 'creator_credit',
              label: 'Creator / organisation credit',
              status: 'pass',
              detail: credit
                ? `Small-font bottom overlay: "${credit.overlayText}". Description includes credit + source link. ${CREDIT_ATTRIBUTION_NOTE}`
                : 'No credit name recorded.',
            },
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
          status: 'pending_approval',
          autoPublishEnabled: false,
          createdAt: now,
        };
        ws.uploadReels = [uploadReel, ...(ws.uploadReels ?? [])].slice(0, 20);
        item.importStatus = nextImportStatus(item.importStatus, 'draft_built');
        honestyNotes.push(
          `Segment ${segment.startSec}s–${segment.endSec}s was trimmed from the supplied file and reframed to 9:16; captions are deterministic templates, media was not AI-analysed.`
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
        credit: credit ?? undefined,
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
    if (record.status === 'approved' || record.status === 'rejected') {
      res.status(409).json({ error: 'This clip is already decided; no approval token needed.' }); return;
    }
    const issued = issueApprovalToken({ clientId: record.clientId, clipId: record.id });
    record.approvalTokenRecord = issued.record;
    saveCreatorWorkspace(ws);
    // Raw token returned once, never logged or stored.
    res.json({ approvalToken: issued.token, expiresAt: issued.record.expiresAt, clipId: record.id });
  });

  app.get('/api/creators/:id/asset-registry', (req, res) => {
    const ws = loadCreatorWorkspace(req.params.id);
    if (!ws) { res.status(404).json({ error: 'Creator workspace not found.' }); return; }
    const registry = buildAssetRegistry((ws.materials ?? []) as unknown as Parameters<typeof buildAssetRegistry>[0]);
    res.json({ entries: registry.entries, flagged: registry.flagged, note: 'Licence unknown is never commercial-allowed. Credit is attribution, not permission.' });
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
      const action = String(req.body?.action ?? '') as AgencyDecisionAction;
      if (!['internal', 'client'].includes(actor) || !['approve', 'rework', 'reject'].includes(action)) {
        res.status(400).json({
          error: 'Decision needs actor "internal" or "client" and action "approve", "rework" or "reject".',
        });
        return;
      }
      // Client decisions require the issued approval token when one exists
      // (hash-only storage, single-use, expiry). Internal stage unaffected.
      if (actor === 'client' && record.approvalTokenRecord) {
        const presented = String(req.body?.approvalToken ?? '');
        const verdict = verifyApprovalToken(record.approvalTokenRecord, presented, { clientId: record.clientId, clipId: record.id });
        if (!verdict.ok) { res.status(403).json({ error: verdict.reason ?? 'Approval token invalid.' }); return; }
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


  app.post('/api/creators/:id/reels/:runId/beat-sync', (req, res) => {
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
      const beatSyncBlock = reelContentEditBlock(run.approvalStatus);
      if (beatSyncBlock) {
        res.status(409).json({ error: beatSyncBlock });
        return;
      }
      const fingerprintBeforeBeatSync = reelRunApprovalFingerprint(run);
      const assetId = String(req.body?.licensedMusicAssetId ?? '').trim();
      const musicAsset = assetId
        ? ws.materials.find(
            (m) =>
              m.id === assetId &&
              m.kind === 'licensed_music_track' &&
              Boolean(m.mediaUrl)
          )
        : undefined;

      if (assetId && !musicAsset) {
        res.status(404).json({ error: 'Selected music track was not found.' });
        return;
      }

      if (!musicAsset) {
        run.licensedMusicAssetId = undefined;
        run.musicTrack = undefined;
        run.beatTimestampsSec = undefined;
        run.scenes = assignEditingCraftToScenes({
          scenes: run.scenes.map((sc) => ({
            ...sc,
            beatSynced: false,
            beatCount: undefined,
            soundCue: 'No music — voice/silence only',
          })),
          karaokeStyle: run.karaokeStyle ?? ws.brandKit?.defaultCaptionStyle ?? 'quiet_11pm',
          captionAnimationOverride: run.captionAnimationDefault,
        });
      } else {
        const aligned = alignScenesToBeatGrid(run.scenes, musicAsset.bpm ?? null, {
          targetSceneSec: run.targetPacingSec,
          beatTimestampsSec: musicAsset.beatTimestampsSec,
        });
        run.scenes = assignEditingCraftToScenes({
          scenes: aligned.scenes.map((sc) => ({
            ...sc,
            soundCue: `Track "${musicAsset.title}" (${musicAsset.bpm ? `${musicAsset.bpm} BPM` : 'timed'}, ducked 20–26 dB under voice)`,
          })),
          karaokeStyle: run.karaokeStyle ?? ws.brandKit?.defaultCaptionStyle ?? 'quiet_11pm',
          captionAnimationOverride: run.captionAnimationDefault,
        });
        const musicTrack: ReelMusicTrackInfo = {
          assetId: musicAsset.id,
          title: musicAsset.title,
          creatorCredit: musicAsset.creatorCredit,
          licence: musicAsset.licence || 'licence unknown',
          sourcePageUrl: musicAsset.sourcePageUrl,
          bpm: musicAsset.bpm ?? null,
          beatSynced: aligned.beatSynced,
          beatSyncNote: aligned.beatSyncNote,
          beatTimestampsSec: musicAsset.beatTimestampsSec,
          beatDetectorMethod: BEAT_DETECTOR_METHOD_LABEL,
          volumeRatio: computeMusicDuckingGain(Boolean(run.audioWavBase64)),
        };
        run.licensedMusicAssetId = musicAsset.id;
        run.musicTrack = musicTrack;
        run.beatTimestampsSec = musicAsset.beatTimestampsSec;
      }

      const usedMaterials = ws.materials.filter(
        (m) =>
          run.usedCreatorMaterialIds.includes(m.id) ||
          run.scenes.some((s) => s.visualAssetId === m.id) ||
          (musicAsset && m.id === musicAsset.id)
      );
      run.technicalChecks = buildTechnicalChecks({
        scenes: run.scenes,
        audioWavBase64: run.audioWavBase64,
        hasLicensedMusic: Boolean(run.musicTrack),
        musicTrack: run.musicTrack,
        usedMaterials,
      });
      run.audioTrackNote = run.technicalChecks.musicNote;
      run.hookScore = computeHookScore({
        hook: run.hook,
        scenes: run.scenes,
        audioWavBase64: run.audioWavBase64,
        eyesAndEars: run.eyesAndEars,
      });
      run.retentionRead = computeRetentionRead(run.scenes, run.hookScore);
      const prevThumbMap = new Map((run.thumbnailOptions ?? []).map((t) => [t.id, t]));
      run.thumbnailOptions = buildThumbnailOptionsBlueprint({
        hook: run.hook,
        scenes: run.scenes,
        eyesAndEars: run.eyesAndEars,
      }).map((t) => {
        const prev = prevThumbMap.get(t.id);
        return prev?.imageDataUrl
          ? { ...t, imageDataUrl: prev.imageDataUrl, contrastScore: prev.contrastScore }
          : t;
      });

      resetRunApprovalIfContentChanged(ws, run, fingerprintBeforeBeatSync, 'a music/beat-sync change');
      saveCreatorWorkspace(ws);
      res.json({ run, workspace: ws });
    } catch (err) {
      sendPlainError(res, 500, err, 'Beat-sync update failed');
    }
  });

  app.post('/api/creators/:id/reels/:runId/render-webm', (req, res) => {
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

      const rendered = renderRunToServerWebm({
        workspace: ws,
        run,
        includeMusic,
        karaokeStyle,
        captionAnimationOverride,
        transitionOverride,
      });

      run.serverRenderedWebmUrl = rendered.mediaUrl;
      run.serverRenderedAt = new Date().toISOString();
      appendAuditEvent(ws, {
        stage: 'Server FFmpeg Render',
        action: `Rendered "${run.title}" to 9:16 .webm (${Math.round(rendered.sizeBytes / 1024)} KB · zoompan + xfade + libass)`,
        why: 'Produce a real server-encoded .webm file with Ken Burns motion, scene transitions, and 18-style animated captions.',
        evidence: `${rendered.filename} · Transitions: ${rendered.transitionsUsed.join(', ') || 'single'} · Caption style: ${rendered.captionAnimationDefault}`,
        costUsd: 0,
        costInr: 0,
      });
      saveCreatorWorkspace(ws);
      res.status(201).json({ ...rendered, run, workspace: ws });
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
      const scheduleFingerprint = reelRunApprovalFingerprint(run);
      const scheduleBinding = verifyApprovalBinding(
        run.approvedContentFingerprint,
        scheduleFingerprint
      );
      if (scheduleBinding === 'bound_mismatch') {
        run.approvalStatus = 'pending_creator_approval';
        run.approvedAt = undefined;
        run.approvedContentFingerprint = undefined;
        saveCreatorWorkspace(ws);
        res.status(409).json({ error: APPROVAL_CHANGED_ERROR });
        return;
      }
      if (scheduleBinding === 'unbound_legacy') {
        run.approvedContentFingerprint = scheduleFingerprint;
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
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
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
