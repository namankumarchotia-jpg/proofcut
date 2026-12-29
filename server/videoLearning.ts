/**
 * Learn from Video — server side (Round 16).
 *
 * Asks Gemini to watch a reference video and measure how it is edited, then
 * returns a LearnedEditingStyle. No custom model is trained and no paid
 * dependency is added: it uses the already-registered Gemini key, resolved
 * exactly like the rest of the pipeline (multiLlm key resolution).
 *
 * Video inputs (in priority order):
 * 1. YouTube URL (primary) — Gemini reads a public YouTube URL directly as a
 *    fileData part; nothing is downloaded.
 * 2. A local file path, or base64 video data — uploaded through the Gemini
 *    Files API (client.files.upload), referenced by the returned file URI,
 *    then deleted with client.files.delete so quota stays clean. Google also
 *    auto-deletes uploaded files after 48h. The google-genai SDK does NOT use
 *    inline base64 for video, even below 20MB, so every file goes through
 *    the Files API. Supported formats: mp4, mov, mpeg, avi, flv, webm, wmv,
 *    3gp (2GB per-file cap).
 *
 * Output is deterministic: responseMimeType "application/json" plus a
 * responseSchema matching the LearnedEditingStyle patterns, so the result is
 * parseable without relying on free-form text.
 *
 * Agentic video understanding: the video part is sent with
 * mediaProcessing AGENTIC first (Gemini searches for the scenes that matter,
 * adjusts frame rate/resolution on those parts, and re-checks — good at
 * detecting cut points, and cheaper on tokens). If the model rejects it, the
 * same model is retried with standard processing. Models are tried in order
 * (Flash models with video support first).
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { GoogleGenAI, MediaProcessing, Type } from '@google/genai';
import { resolveGoogleKeyPrimary, resolveGoogleKeySecondary } from './multiLlm';
import { PipelineStageError, parseGeminiApiError } from './geminiPipeline';
import {
  buildVideoAnalysisPrompt,
  isYouTubeUrl,
  parseVideoAnalysis,
  type LearnedEditingStyle,
} from '../src/lib/videoLearning';

export { isYouTubeUrl };
import type { GeminiKeySource } from '../src/types/studio';
import {
  createQuotaBudget,
  getSharedQuotaBudget,
  isOwnerIssuedReserveAttempt,
  quotaLaneLabel,
  type FilesApiOp,
  type QuotaLane,
} from './quotaBudget';

/** Flash models with video support, tried in order until one answers. */
export const VIDEO_ANALYSIS_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.8-flash',
  'gemini-3.1-flash-lite',
] as const;

/** Extension → mime type for the formats the Files API accepts for video. */
const VIDEO_MIME_BY_EXTENSION: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
  '.avi': 'video/x-msvideo',
  '.flv': 'video/x-flv',
  '.webm': 'video/webm',
  '.wmv': 'video/x-ms-wmv',
  '.3gp': 'video/3gpp',
};

const MAX_VIDEO_ANALYSIS_MS = 180_000;
const FILE_ACTIVE_POLL_MS = 90_000;
const FILE_ACTIVE_POLL_INTERVAL_MS = 2_000;
/**
 * Batch 20B poll bound: at most this many files.get polls per
 * upload (backoff 2s doubling to 10s, so 12 polls span ~76s,
 * inside the 90s wall bound). The old loop polled every 2s for
 * 90s — up to ~45 uncounted provider calls per analysis.
 */
export const MAX_FILE_ACTIVE_POLLS = 12;
/** Batch 85 caps: base64 arrives inside a 16mb JSON body, so a
 * decoded cap above that is unreachable legitimately; staged files
 * are reference reels, not archives. Both fail closed pre-upload. */
export const MAX_VIDEO_BASE64_BYTES = 16 * 1024 * 1024;
export const MAX_VIDEO_FILE_BYTES = 50 * 1024 * 1024;
const ALLOWED_VIDEO_MIMES = new Set(Object.values(VIDEO_MIME_BY_EXTENSION));
const EXT_BY_MIME: Record<string, string> = {
  'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/mpeg': '.mpeg',
  'video/x-msvideo': '.avi', 'video/x-flv': '.flv', 'video/webm': '.webm',
  'video/x-ms-wmv': '.wmv', 'video/3gpp': '.3gp',
};
// Sensitive-value screen (batch 85): phone/email/spelled-digit runs
// in any digit script, guarantee/clearance wording. Bare words like
// "secret" in a label are content, not a credential value.
const DIGIT_BASES85 = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits85 = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES85) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
function sensitive85(text: string): boolean {
  const folded = foldDigits85(text)
    .replace(/\d{4}-\d{2}-\d{2}/g, '0')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '0');
  return /guarante|guar[a4]nte|clearance|rights[ -]cleared/i.test(text)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i.test(text)
    || /\b(bearer\s+\S{8,}|(api[_-]?key|password|otp|cvv)\s*[:=]\s*\S+)/i.test(text);
}
const INVISIBLE85 = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/u;
/** Bound + redact a disclosure/error fragment; never echo raw. */
function cleanNote85(v: unknown, max = 300): string {
  if (typeof v !== 'string' || !v.trim()) return 'quota budget detail withheld';
  const text = v.replace(/\s+/g, ' ').trim().slice(0, max);
  return sensitive85(text) || INVISIBLE85.test(text)
    ? 'quota budget detail withheld (sensitive text screened)'
    : text;
}
/** A caller seam may only ever DENY. An unbranded allowed:true is
 * never authority: the owner budget must also allow (batch 85). */
function seamDenial85(
  fn: (() => unknown) | undefined,
): { denied: boolean; disclosure: string } {
  if (!fn) return { denied: false, disclosure: '' };
  try {
    const r = fn() as { allowed?: unknown; disclosure?: unknown } | null;
    if (!r || typeof r !== 'object' || typeof r.allowed !== 'boolean') {
      return { denied: true, disclosure: 'caller quota seam returned a corrupt reservation — withheld' };
    }
    return r.allowed
      ? { denied: false, disclosure: '' }
      : { denied: true, disclosure: cleanNote85(r.disclosure) };
  } catch {
    return { denied: true, disclosure: 'caller quota seam failed — withheld' };
  }
}

/** Structured-output schema for the analysis: the 13 pattern fields. */
export const LEARNED_STYLE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    avgShotLengthSec: { type: Type.NUMBER },
    cutsPerMinute: { type: Type.NUMBER },
    pacing: { type: Type.STRING, enum: ['slow', 'medium', 'fast'] },
    transitions: { type: Type.ARRAY, items: { type: Type.STRING } },
    captionStyle: { type: Type.STRING },
    captionAnimation: { type: Type.STRING },
    effects: { type: Type.ARRAY, items: { type: Type.STRING } },
    musicSync: { type: Type.STRING, enum: ['on-beat', 'off-beat'] },
    colorLook: { type: Type.STRING },
    hookStyle: { type: Type.STRING },
    structure: { type: Type.ARRAY, items: { type: Type.STRING } },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    replicate: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    'avgShotLengthSec',
    'cutsPerMinute',
    'pacing',
    'transitions',
    'captionStyle',
    'captionAnimation',
    'effects',
    'musicSync',
    'colorLook',
    'hookStyle',
    'structure',
    'strengths',
    'replicate',
  ],
};

/**
 * Batch 85: mime is bound to the file extension. A caller mimeType
 * is accepted only when it is an exact allowlisted video mime AND
 * equals the extension-derived mime — it can never relabel a
 * secret.txt as video/mp4 for upload.
 */
export function inferVideoMimeType(fileName: string, mimeType?: string): string | null {
  if (typeof fileName !== 'string' || fileName.length > 1024) return null;
  const ext = path.extname(fileName).toLowerCase();
  const derived = VIDEO_MIME_BY_EXTENSION[ext] ?? null;
  if (mimeType !== undefined && mimeType !== null && mimeType !== '') {
    if (typeof mimeType !== 'string' || !ALLOWED_VIDEO_MIMES.has(mimeType)) return null;
    return mimeType === derived ? derived : null;
  }
  return derived;
}

/**
 * Batch 85: a local filePath must resolve (symlinks included) inside
 * staged creator storage — the tree data/ dir or ~/workspace/user/files,
 * the same roots the voice-take lane allowlists. Arbitrary local
 * paths are refused before any read or upload, without echoing them.
 */
function confinedVideoPath(filePath: string): string | null {
  try {
    const resolved = path.resolve(filePath.replace(/^~/, process.env.HOME ?? '~'));
    const real = fs.realpathSync(resolved);
    const roots = [
      path.resolve(process.cwd(), 'data'),
      path.resolve(process.env.HOME ?? '', 'workspace', 'user', 'files'),
    ].map((root) => {
      try { return fs.realpathSync(root); } catch { return root; }
    });
    if (!roots.some((root) => real.startsWith(root + path.sep))) return null;
    const stat = fs.statSync(real);
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_VIDEO_FILE_BYTES) return null;
    return real;
  } catch {
    return null;
  }
}

function resolveGeminiKey(keySource: GeminiKeySource = 'platform'): string | null {
  return resolveGoogleKeyPrimary(keySource) ?? resolveGoogleKeySecondary(keySource);
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface FilesApiHooks {
  reserve: (op: FilesApiOp) => { allowed: boolean; disclosure: string };
  noteRateLimited: () => { disclosure: string };
  disclose: (note: string) => void;
  pollIntervalMs?: number;
  maxPolls?: number;
}

function filesQuotaDeniedError(disclosure: string, uploadedName?: string): Error {
  const err = new PipelineStageError({
    stage: 'Video Learning',
    model: VIDEO_ANALYSIS_MODELS[0],
    httpStatus: 402,
    code: 'QUOTA_BUDGET_DENIED',
    message: `Video learning skipped for quota budget — ${cleanNote85(disclosure, 600)}`,
    elapsedMs: 0,
  }) as PipelineStageError & { uploadedFileName?: string };
  if (uploadedName) err.uploadedFileName = uploadedName;
  return err;
}

function isRateLimitError(err: unknown): boolean {
  const parsed = parseGeminiApiError(err);
  return parsed.httpStatus === 429 || parsed.isQuotaOrRateLimit;
}

/**
 * Uploads a local video file through the Gemini Files API and waits until
 * Gemini reports it ACTIVE (ready to analyse). Returns the file URI and
 * name. The caller must delete the remote file afterwards.
 *
 * Batch 20B: upload and every poll reserve on the dedicated Files
 * sub-ledger BEFORE the attempt (denial = no call, disclosed); a
 * 429 stops the Files lane for the day and aborts; polling is
 * bounded by count (MAX_FILE_ACTIVE_POLLS, backoff) and wall time.
 */
async function uploadVideoFile(
  ai: VideoLearningClient,
  filePath: string,
  mimeType: string,
  hooks: FilesApiHooks
): Promise<{ uri: string; name: string }> {
  const uploadReservation = hooks.reserve('upload');
  if (!uploadReservation.allowed) {
    throw filesQuotaDeniedError(uploadReservation.disclosure);
  }
  let uploaded: { uri?: string; name?: string };
  try {
    uploaded = await ai.files.upload({ file: filePath, config: { mimeType } });
  } catch (err) {
    if (isRateLimitError(err)) {
      throw filesQuotaDeniedError(hooks.noteRateLimited().disclosure);
    }
    throw new Error(`Gemini Files API upload failed (${parseGeminiApiError(err).message}).`);
  }
  // Batch 85: uploaded name/uri are provider-returned text — validate
  // shape and screen before either is echoed, disclosed or deleted by.
  const validName = typeof uploaded.name === 'string'
    && /^files\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(uploaded.name)
    && !sensitive85(uploaded.name) ? uploaded.name : null;
  const validUri = typeof uploaded.uri === 'string'
    && uploaded.uri.length <= 512 && !INVISIBLE85.test(uploaded.uri)
    && !sensitive85(uploaded.uri)
    && (/^https:\/\//.test(uploaded.uri) || /^files\/[A-Za-z0-9._-]+$/.test(uploaded.uri))
    ? uploaded.uri : null;
  if (!validUri || !validName) {
    throw new Error('Gemini Files API upload returned a corrupt file reference — withheld; Google auto-deletes uploads after 48h.');
  }
  const uploadedRef = { uri: validUri, name: validName };
  const startedAt = Date.now();
  // Batch 85: caller poll count can only shrink the bound, never grow it.
  const maxPolls = Number.isFinite(hooks.maxPolls)
    ? Math.min(MAX_FILE_ACTIVE_POLLS, Math.max(1, Math.floor(hooks.maxPolls as number)))
    : MAX_FILE_ACTIVE_POLLS;
  let intervalMs = Number.isFinite(hooks.pollIntervalMs)
    ? Math.min(10_000, Math.max(0, hooks.pollIntervalMs as number))
    : FILE_ACTIVE_POLL_INTERVAL_MS;
  for (let poll = 1; poll <= maxPolls; poll++) {
    const pollReservation = hooks.reserve('poll');
    if (!pollReservation.allowed) {
      throw filesQuotaDeniedError(
        `${pollReservation.disclosure} Uploaded file ${uploadedRef.name} was not analysed; ` +
          'delete is attempted in cleanup and Google auto-deletes uploads after 48h.',
        uploadedRef.name
      );
    }
    let current: { state?: string };
    try {
      current = await ai.files.get({ name: uploadedRef.name });
    } catch (err) {
      if (isRateLimitError(err)) {
        const note = hooks.noteRateLimited().disclosure;
        const denied = filesQuotaDeniedError(
          `${note} Uploaded file ${uploadedRef.name} was not analysed and will not be ` +
            'delete-polled on a stopped lane; Google auto-deletes uploads after 48h.',
          uploadedRef.name
        ) as Error & { filesLaneStopped?: boolean };
        denied.filesLaneStopped = true;
        throw denied;
      }
      const failed = new Error(
        `Gemini Files API status check failed (${parseGeminiApiError(err).message}).`
      ) as Error & { uploadedFileName?: string };
      failed.uploadedFileName = uploadedRef.name;
      throw failed;
    }
    if (current.state === 'ACTIVE') {
      return { uri: uploadedRef.uri, name: uploadedRef.name };
    }
    if (current.state === 'FAILED') {
      const err = new Error('Gemini could not process the uploaded video file.') as Error & {
        uploadedFileName?: string;
      };
      err.uploadedFileName = uploadedRef.name;
      throw err;
    }
    if (poll === maxPolls || Date.now() - startedAt > FILE_ACTIVE_POLL_MS) {
      const err = new Error(
        `Gemini is still processing the uploaded video after ${poll} bounded poll(s); try again in a minute.`
      ) as Error & { uploadedFileName?: string };
      err.uploadedFileName = uploadedRef.name;
      throw err;
    }
    await sleep(intervalMs);
    intervalMs = Math.min(10_000, intervalMs * 2);
  }
  throw new Error('Gemini is still processing the uploaded video; try again in a minute.');
}

export interface AnalyzeVideoInput {
  sourceLabel: string;
  youtubeUrl?: string;
  /** Local path to a video file (desktop/CLI use). */
  filePath?: string;
  /** Base64-encoded video bytes (from the Studio file picker). */
  base64Data?: string;
  mimeType?: string;
  keySource?: GeminiKeySource;
  /**
   * Batch 19 quota lane: 'video_learning' for Studio Learn-from-Video,
   * 'sweep_ml' for the distillation batch (external ML job — same
   * shared pool, its own reservation). Default 'video_learning'.
   */
  quotaLane?: Extract<QuotaLane, 'video_learning' | 'sweep_ml'>;
  /**
   * Batch 19: reservation before EVERY generateContent attempt.
   * Denial = no provider call, disclosed, lane stops (no next-model
   * bypass). Default: shared budget on quotaLane.
   */
  reserveAttempt?: (attempt: number) => { allowed: boolean; disclosure: string };
  /** Remaining lane slots, peeked before a Files API upload. */
  quotaRemaining?: () => number;
  /**
   * Batch 20B Files API sub-ledger seams (upload/poll/delete).
   * Default: shared quota budget. With a mocked clientFactory and
   * no seams, an in-memory budget is used so tests never spend the
   * real ledger.
   */
  reserveFilesApiCall?: FilesApiHooks['reserve'];
  noteFilesApiRateLimited?: FilesApiHooks['noteRateLimited'];
  /** Remaining Files sub-ledger slots, peeked before upload. */
  filesApiRemaining?: () => number;
  /** Disclosure sink for delete-denial / lane-stop notes. */
  onFilesApiDisclosure?: (note: string) => void;
  /** Test seams for bounded polling. */
  filePollIntervalMs?: number;
  maxFilePolls?: number;
  /** Test seam: mocked client (no quota spend, no network). */
  clientFactory?: (apiKey: string) => VideoLearningClient;
}

/** Minimal client shape so tests can inject a mock. */
export interface VideoLearningClient {
  models: {
    generateContent: (req: Record<string, unknown>) => Promise<{ text?: string }>;
  };
  files: {
    upload: (req: { file: string; config: { mimeType: string } }) => Promise<{
      uri?: string;
      name?: string;
    }>;
    get: (req: { name: string }) => Promise<{ state?: string }>;
    delete: (req: { name: string }) => Promise<unknown>;
  };
}

/**
 * Analyses one reference video with Gemini and returns its learned editing
 * style. Throws a clear error when no video input is given, no Gemini key is
 * configured, or every model/processing-mode attempt fails.
 */
export async function analyzeVideoWithGemini(rawInput: AnalyzeVideoInput): Promise<LearnedEditingStyle> {
  // Batch 85: snapshot once, getter-safe; corrupt input fails
  // closed generic, never a raw getter throw/echo.
  let input: AnalyzeVideoInput;
  try {
    if (!rawInput || typeof rawInput !== 'object') throw new Error('corrupt');
    input = {
      sourceLabel: rawInput.sourceLabel, youtubeUrl: rawInput.youtubeUrl,
      filePath: rawInput.filePath, base64Data: rawInput.base64Data,
      mimeType: rawInput.mimeType, keySource: rawInput.keySource,
      quotaLane: rawInput.quotaLane, reserveAttempt: rawInput.reserveAttempt,
      quotaRemaining: rawInput.quotaRemaining,
      reserveFilesApiCall: rawInput.reserveFilesApiCall,
      noteFilesApiRateLimited: rawInput.noteFilesApiRateLimited,
      filesApiRemaining: rawInput.filesApiRemaining,
      onFilesApiDisclosure: rawInput.onFilesApiDisclosure,
      filePollIntervalMs: rawInput.filePollIntervalMs,
      maxFilePolls: rawInput.maxFilePolls, clientFactory: rawInput.clientFactory,
    };
  } catch {
    throw new Error('Video analysis input was corrupt/unreadable — withheld, no provider call made.');
  }
  for (const f of ['reserveAttempt', 'quotaRemaining', 'reserveFilesApiCall',
    'noteFilesApiRateLimited', 'filesApiRemaining', 'onFilesApiDisclosure',
    'clientFactory'] as const) {
    if (input[f] !== undefined && typeof input[f] !== 'function') {
      throw new Error('Video analysis input was corrupt/unreadable — withheld, no provider call made.');
    }
  }
  if (input.keySource !== undefined && input.keySource !== 'platform'
    && input.keySource !== 'user_env') {
    throw new Error('Video analysis key source unknown — withheld, garbage never falls through to platform keys.');
  }
  if (input.quotaLane !== undefined && input.quotaLane !== 'video_learning'
    && input.quotaLane !== 'sweep_ml') {
    throw new Error('Video analysis quota lane unknown — withheld, no provider call made.');
  }
  const sourceLabel = typeof input.sourceLabel === 'string' ? input.sourceLabel.trim() : '';
  if (!sourceLabel || sourceLabel.length > 200
    || INVISIBLE85.test(sourceLabel) || sensitive85(sourceLabel)) {
    throw new Error('A clean label for the reference video is required (bounded, no sensitive text).');
  }
  const youtubeUrl = typeof input.youtubeUrl === 'string' ? input.youtubeUrl.trim() || undefined : undefined;
  const filePath = typeof input.filePath === 'string' ? input.filePath.trim() || undefined : undefined;
  const base64Data = typeof input.base64Data === 'string' ? input.base64Data.trim() || undefined : undefined;
  if ((input.youtubeUrl !== undefined && typeof input.youtubeUrl !== 'string')
    || (input.filePath !== undefined && typeof input.filePath !== 'string')
    || (input.base64Data !== undefined && typeof input.base64Data !== 'string')
    || (input.mimeType !== undefined && typeof input.mimeType !== 'string')) {
    throw new Error('Video analysis input was corrupt/unreadable — withheld, no provider call made.');
  }
  if (!youtubeUrl && !filePath && !base64Data) {
    throw new Error('No video given: provide a YouTube URL or upload a video file.');
  }
  if (youtubeUrl && (youtubeUrl.length > 512 || !isYouTubeUrl(youtubeUrl))) {
    throw new Error('That does not look like a YouTube URL.');
  }

  const apiKey = resolveGeminiKey(input.keySource ?? 'platform');
  if (!apiKey && !input.clientFactory) {
    throw new PipelineStageError({
      stage: 'Video Learning',
      model: VIDEO_ANALYSIS_MODELS[0],
      httpStatus: 502,
      code: 'API_KEY_MISSING',
      message: 'GEMINI_API_KEY is not configured in the server environment, so video analysis cannot run.',
      elapsedMs: 0,
    });
  }
  // The key value itself is never logged, printed or returned.
  const ai: VideoLearningClient = input.clientFactory
    ? input.clientFactory(apiKey ?? 'test-key')
    : (new GoogleGenAI({
        apiKey: apiKey as string,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      }) as unknown as VideoLearningClient);
  // Batch 19 quota: reserve before every generateContent attempt on
  // the shared pool. Denial / 429 stops the lane — no model or
  // processing-mode bypass around a spent/refused pool.
  const quotaLane = input.quotaLane ?? 'video_learning';
  // Batch 85: an owner-issued (branded) reserveAttempt is sole
  // authority. Any other caller seam may only deny; the owner
  // budget (in-memory with a mocked client, shared otherwise) must
  // also allow, so allowed:true/Infinity forgeries cannot bypass.
  const ownerBudget = input.clientFactory
    ? createQuotaBudget({ stateFile: null })
    : getSharedQuotaBudget();
  const brandedReserve = isOwnerIssuedReserveAttempt(input.reserveAttempt)
    ? input.reserveAttempt : undefined;
  const reserveAttempt = (attempt: number) => {
    if (brandedReserve) {
      const r = brandedReserve(attempt);
      return r && typeof r.allowed === 'boolean'
        ? { allowed: r.allowed, disclosure: cleanNote85(r.disclosure) }
        : { allowed: false, disclosure: 'owner quota reservation corrupt — withheld' };
    }
    const seam = seamDenial85(
      input.reserveAttempt ? () => input.reserveAttempt!(attempt) : undefined);
    if (seam.denied) return { allowed: false, disclosure: seam.disclosure };
    const r = ownerBudget.reserveAttempt(quotaLane)(attempt);
    return { allowed: r.allowed, disclosure: cleanNote85(r.disclosure) };
  };
  const peekRemaining = (
    seamFn: (() => number) | undefined, ownerValue: number,
  ): number => {
    if (!seamFn) return ownerValue;
    try {
      const v = seamFn();
      // A seam peek can only lower the owner's count, never raise
      // it (Infinity/non-finite is ignored, owner count stands).
      return typeof v === 'number' && Number.isFinite(v)
        ? Math.min(ownerValue, Math.max(0, Math.floor(v))) : ownerValue;
    } catch { return 0; }
  };
  const quotaRemaining = () => peekRemaining(
    input.quotaRemaining,
    ownerBudget.snapshot().lanes[quotaLane].remainingInCap);
  const quotaDeniedError = (disclosure: string) =>
    new PipelineStageError({
      stage: 'Video Learning',
      model: VIDEO_ANALYSIS_MODELS[0],
      httpStatus: 402,
      code: 'QUOTA_BUDGET_DENIED',
      message:
        `${quotaLaneLabel(quotaLane)} skipped for quota budget — no provider call made (${cleanNote85(disclosure, 600)}). ` +
        'The shared Gemini free pool is reserved for generation/critique first; try again tomorrow or raise the lane cap.',
      elapsedMs: 0,
    });
  // Batch 20B Files API hooks: dedicated sub-ledger, reserve
  // before every upload/poll/delete. Mocked clients without seams
  // use an in-memory budget so tests never spend the real ledger.
  // Batch 85: Files seams likewise may only deny/stop; every
  // upload/poll/delete also reserves on the owner sub-ledger.
  const filesHooks: FilesApiHooks = {
    reserve: (op) => {
      const seam = seamDenial85(
        input.reserveFilesApiCall ? () => input.reserveFilesApiCall!(op) : undefined);
      if (seam.denied) return { allowed: false, disclosure: seam.disclosure };
      const r = ownerBudget.reserveFilesApiCall(op);
      return { allowed: r.allowed, disclosure: cleanNote85(r.disclosure) };
    },
    noteRateLimited: () => {
      let seamNote = '';
      if (input.noteFilesApiRateLimited) {
        try {
          seamNote = cleanNote85(input.noteFilesApiRateLimited().disclosure);
        } catch { seamNote = 'caller Files rate-limit seam failed — lane stopped'; }
      }
      const owner = ownerBudget.noteFilesApiRateLimited();
      return { disclosure: seamNote || cleanNote85(owner.disclosure) };
    },
    disclose: (note) => {
      const clean = cleanNote85(note, 600);
      try {
        if (input.onFilesApiDisclosure) input.onFilesApiDisclosure(clean);
        else console.warn(`[video-learning] ${clean}`);
      } catch { /* disclosure sink must never break cleanup */ }
    },
    // Production poll floor 500ms; a mocked-client test seam may
    // poll faster (no real provider call is being paced).
    pollIntervalMs: Number.isFinite(input.filePollIntervalMs)
      ? Math.min(10_000, Math.max(input.clientFactory ? 0 : 500, input.filePollIntervalMs as number))
      : FILE_ACTIVE_POLL_INTERVAL_MS,
    maxPolls: input.maxFilePolls,
  };
  const filesApiRemaining = () => peekRemaining(
    input.filesApiRemaining, ownerBudget.snapshot().filesApi.remaining);
  let filesLaneStopped = false;
  const prompt = buildVideoAnalysisPrompt(sourceLabel);

  // Resolve the video to a fileData part. Uploads go through the Files API;
  // a YouTube URL is passed straight through for Gemini to read.
  let videoFileUri: string;
  let videoMimeType: string;
  let uploadedFileName: string | null = null;
  let tempFilePath: string | null = null;
  try {
    if (youtubeUrl) {
      videoFileUri = youtubeUrl;
      videoMimeType = 'video/mp4';
    } else {
      let localPath: string;
      if (filePath) {
        // Batch 85: staged creator storage only, symlink-resolved,
        // size-bounded; the refused path is never echoed.
        const confined = confinedVideoPath(filePath);
        if (!confined) {
          throw new Error(
            'Video file withheld: local paths must be a bounded video file inside staged creator storage (data/ or ~/workspace/user/files).'
          );
        }
        localPath = confined;
      } else {
        // Batch 85: cap before decode/write/upload; mime must be an
        // exact allowlisted video mime and sets the temp extension.
        const encoded = base64Data as string;
        const maxEncoded = Math.ceil(MAX_VIDEO_BASE64_BYTES / 3) * 4;
        if (encoded.length > maxEncoded || !/^[A-Za-z0-9+/=_-]+$/.test(encoded)) {
          throw new Error('Uploaded video withheld: base64 payload is corrupt or over the size cap — no upload made.');
        }
        const mimeIn = input.mimeType?.trim() || 'video/mp4';
        if (!ALLOWED_VIDEO_MIMES.has(mimeIn)) {
          throw new Error('Unsupported video format. Use mp4, mov, mpeg, avi, flv, webm, wmv or 3gp.');
        }
        const bytes = Buffer.from(encoded, 'base64');
        if (bytes.length === 0) throw new Error('The uploaded video file is empty.');
        if (bytes.length > MAX_VIDEO_BASE64_BYTES) {
          throw new Error('Uploaded video withheld: over the size cap — no upload made.');
        }
        tempFilePath = path.join(os.tmpdir(), `proofcut-video-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${EXT_BY_MIME[mimeIn]}`);
        fs.writeFileSync(tempFilePath, bytes, { mode: 0o600 });
        localPath = tempFilePath;
      }
      const mimeType = inferVideoMimeType(localPath, input.mimeType);
      if (!mimeType) {
        throw new Error(
          'Unsupported video format. Use mp4, mov, mpeg, avi, flv, webm, wmv or 3gp.'
        );
      }
      // Peek before uploading: never push a file to the Files API
      // only to discover the analysis call itself is budget-denied.
      // Batch 20B: also require upload+poll+delete headroom on the
      // Files sub-ledger so a file is never stranded un-deletable
      // by our own cap.
      if (filesApiRemaining() < 3) {
        throw filesQuotaDeniedError(
          `Gemini Files API sub-ledger has ${filesApiRemaining()} slot(s) left today ` +
            '(upload + poll + delete need at least 3); video not uploaded and not analysed — ' +
            'no provider call made, disclosed.'
        );
      }
      if (quotaRemaining() <= 0) {
        throw quotaDeniedError(
          input.reserveAttempt
            ? `${quotaLaneLabel(quotaLane)} lane has 0 slot(s) left today; video not uploaded and not analysed`
            : ownerBudget.skipDisclosure(
                quotaLane,
                'video not uploaded and not analysed'
              )
        );
      }
      try {
        const uploaded = await uploadVideoFile(ai, localPath, mimeType, filesHooks);
        videoFileUri = uploaded.uri;
        videoMimeType = mimeType;
        uploadedFileName = uploaded.name;
      } catch (err) {
        // Cleanup still owes a delete for a file that uploaded but
        // never became ACTIVE (bounded polls / denial / FAILED).
        let name: unknown;
        try { name = (err as { uploadedFileName?: unknown })?.uploadedFileName; } catch { name = undefined; }
        if (typeof name === 'string'
          && /^files\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(name)
          && !sensitive85(name)) uploadedFileName = name;
        let laneStopped = false;
        try { laneStopped = (err as { filesLaneStopped?: boolean })?.filesLaneStopped === true; } catch { laneStopped = true; }
        if (laneStopped) {
          filesLaneStopped = true;
        }
        throw err;
      }
    }

    let lastError: unknown = null;
    let attemptNo = 0;
    outer: for (const model of VIDEO_ANALYSIS_MODELS) {
      // Agentic first (model-driven scene search, best at cut points), then
      // standard fixed-rate processing if the model rejects agentic mode.
      for (const processing of [MediaProcessing.AGENTIC, undefined] as const) {
        attemptNo += 1;
        const reservation = reserveAttempt(attemptNo);
        if (!reservation.allowed) {
          throw quotaDeniedError(reservation.disclosure);
        }
        try {
          const videoPart: Record<string, unknown> = {
            fileData: { fileUri: videoFileUri, mimeType: videoMimeType },
          };
          if (processing) videoPart.mediaProcessing = processing;
          const res = await withTimeout(
            ai.models.generateContent({
              model,
              contents: { parts: [videoPart, { text: prompt }] },
              config: {
                responseMimeType: 'application/json',
                responseSchema: LEARNED_STYLE_RESPONSE_SCHEMA,
              },
            }),
            MAX_VIDEO_ANALYSIS_MS,
            `Video analysis (${model}${processing ? ', agentic' : ''})`
          );
          const rawText = typeof res.text === 'string' ? res.text : '';
          if (rawText.length > 200_000) throw new Error(`${model} returned an oversize response — withheld.`);
          const text = rawText.trim();
          if (!text) throw new Error(`${model} returned an empty response.`);
          return parseVideoAnalysis(text, {
            sourceLabel,
            sourceUrl: youtubeUrl,
            model,
          });
        } catch (err) {
          lastError = err;
          // Batch 19: a 429 stops the lane — the next model /
          // processing mode draws the same shared pool.
          const parsedErr = parseGeminiApiError(err);
          if (parsedErr.httpStatus === 429 || parsedErr.isQuotaOrRateLimit) {
            break outer;
          }
          // Try the next processing mode / model.
        }
      }
    }
    const parsed = parseGeminiApiError(lastError);
    throw new PipelineStageError({
      stage: 'Video Learning',
      model: VIDEO_ANALYSIS_MODELS.join(' / '),
      httpStatus: 502,
      code: 'VIDEO_ANALYSIS_FAILED',
      message: `Video analysis failed on every model (${parsed.message}).`,
      elapsedMs: 0,
    });
  } finally {
    // Always clean up: delete the remote Files API file and any temp file.
    // Batch 20B: delete reserves on the Files sub-ledger first;
    // denial or a 429-stopped lane = no delete call, disclosed
    // (Google auto-deletes uploads after 48h).
    if (uploadedFileName) {
      if (filesLaneStopped) {
        filesHooks.disclose(
          `Files API delete for ${uploadedFileName} not attempted: lane stopped by 429; ` +
            'Google auto-deletes the upload after 48h.'
        );
      } else {
        const deleteReservation = filesHooks.reserve('delete');
        if (!deleteReservation.allowed) {
          filesHooks.disclose(
            `${deleteReservation.disclosure} Upload ${uploadedFileName} left for ` +
              'Google 48h auto-delete.'
          );
        } else {
          try {
            await ai.files.delete({ name: uploadedFileName });
          } catch (err) {
            if (isRateLimitError(err)) {
              filesHooks.disclose(filesHooks.noteRateLimited().disclosure);
            }
            // Google auto-deletes uploaded files after 48h; a failed delete is not fatal.
          }
        }
      }
    }
    if (tempFilePath) {
      try {
        fs.unlinkSync(tempFilePath);
      } catch {
        // Ignore temp-file cleanup errors.
      }
    }
  }
}
