/**
 * Upload-to-Reel draft logic (pure, deterministic, no LLM call).
 *
 * A user uploads their own video/image; the server reframes it to 9:16
 * with the existing FFmpeg path, and this module turns that clip into a
 * reel draft: pacing-plan scene segments, a hook, on-screen captions,
 * voiceover lines, a post caption, and deterministic checks.
 *
 * Honesty rules baked in:
 *  - The uploaded media is NOT AI-analysed here. No vision model looks
 *    at it, so nothing claims the footage was "understood".
 *  - Batch 15C: on-screen captions are NEVER template filler
 *    ("watch the detail", "that is the whole story" — unrelated to
 *    anything said, killed). A caption derives from speech only:
 *    the supplied transcript segment for that scene (compression /
 *    sharpest phrase, caption-grammar verified), or authored
 *    copyOverride copy. With no transcript and no authored copy the
 *    caption is honestly EMPTY (scene 1 keeps the user's own topic
 *    title as a title card) and the caption-source check discloses
 *    captionless scenes; claiming burned captions then blocks.
 *  - Scene cuts are pacing-plan segments (learned style avg shot
 *    length when one is picked, otherwise a labelled default), not
 *    detected shots in the footage.
 *  - Voiceover lines contain no digits. Authored captions never copy
 *    the voiceover (same caption/voice guard as generated reels).
 *    Batch 16: a transcript scene is different in kind — the voice IS
 *    the upload's own speech and the caption is its subtitle, so a
 *    phrase caption derived from that speech (caption-grammar length,
 *    reading-speed and safe-zone checked) is correct, not a copy
 *    defect. The guard still blocks digits, object labels and
 *    captions sharing no content word with the speech, and applies
 *    in full whenever the voice is authored/template copy.
 *  - No music is added, so no licence is claimed for music. The media
 *    licence is recorded as user-supplied / rights not verified.
 *  - Auto-publish is always off; approval is a human decision and a
 *    lint failure blocks approval.
 *  - Batch 42 (batch41 hunt item 4): decision action/status/
 *    lintPassed exact-validated; empty scenes/hook never lint-pass;
 *    missingUploadChunks bounded by the upload ceiling; MIME
 *    allowlisted exactly; sizeBytes a positive integer; null/
 *    numeric inputs degrade; caption-fit and detected-cut counts
 *    only ever use finite in-range durations/timestamps.
 */
import type {
  CaptionOption,
  UploadReelCheck,
  UploadReelScene,
  UploadReelStatus,
} from '../types/studio';
import { assessCaptionFragment, normalizeAndLintCaption } from './captionRules';
import {
  CAPTION_GRAMMARS,
  captionAlignment,
  deriveCaptionFromSpeech,
  detectObjectLabelCaption,
} from './captionGrammar';
import { sharpestPhrase } from './captionLint';
import { buildShotSegments, snapSegmentBoundaries } from './qualityPipeline';
import {
  VISION_SKIPPED_LABEL,
  checkCaptionVoiceMismatch,
  planLearnedPacing,
  spellOutDigitsInVoiceover,
} from './generationQuality';
import { hasUnsafeClaimText } from './proofCard';

export const UPLOAD_REEL_MAX_BYTES = 3 * 1024 * 1024 * 1024; // 3 GB, chunked streamed upload
export const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MB parts
/**
 * Chunk plan for a finite, positive size within the upload cap.
 * Batch 28 (defect 1): NaN/Infinity previously yielded totalChunks NaN.
 * An invalid size now yields totalChunks 0 — a fail-closed "no plan"
 * signal callers must not upload against (validateUploadMedia first).
 */
export function planUploadChunks(sizeBytes: number): { chunkSize: number; totalChunks: number } {
  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > UPLOAD_REEL_MAX_BYTES) {
    return { chunkSize: UPLOAD_CHUNK_BYTES, totalChunks: 0 };
  }
  return { chunkSize: UPLOAD_CHUNK_BYTES, totalChunks: Math.max(1, Math.ceil(sizeBytes / UPLOAD_CHUNK_BYTES)) };
}
/** Upload ceiling in chunks (3 GB / 8 MB = 384). Batch 42. */
export const UPLOAD_MAX_CHUNKS = Math.ceil(UPLOAD_REEL_MAX_BYTES / UPLOAD_CHUNK_BYTES);
/**
 * Indices not yet received. A corrupt total (NaN/Infinity/non-integer/<1
 * or over the upload ceiling) throws instead of returning [] — []
 * reads as "nothing missing", which would let an unplanned upload
 * assemble as if complete, and an unbounded total must never drive
 * an unbounded allocation (batch 41 probe OOM at 1e9).
 */
export function missingUploadChunks(totalChunks: number, received: number[]): number[] {
  if (!Number.isInteger(totalChunks) || totalChunks < 1
    || totalChunks > UPLOAD_MAX_CHUNKS) {
    throw new RangeError(`missingUploadChunks: totalChunks ${String(totalChunks)} is not a positive integer within the ${UPLOAD_MAX_CHUNKS}-chunk upload ceiling — chunk plan is corrupt`);
  }
  if (received !== undefined && received !== null && !Array.isArray(received)) {
    throw new RangeError('missingUploadChunks: received chunk indices are corrupt — completeness unmeasured');
  }
  const have = new Set((received ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < totalChunks));
  return Array.from({ length: totalChunks }, (_, i) => i).filter((i) => !have.has(i));
}

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const UPLOAD_REEL_MAX_DURATION_SEC = 30;
/** Scene-plan ceiling. Was 12, which silently merged scenes at fast
 * learned pacing (30s at 1.5s/shot needs 20). 40 matches the fastest
 * measured pacing with headroom; duration cap above is the real limit. */
export const UPLOAD_REEL_MAX_SCENES = 40;
/** Default cut length when no learned style is picked. A planning
 * default, not a measured metric — labelled as such in the UI. */
export const UPLOAD_REEL_DEFAULT_PER_SCENE_SEC = 3;
export const UPLOAD_REEL_DEFAULT_TOTAL_SEC = 24;
/** Batch 112 (batch111 hunt #1, WORST): post-caption lint-issue
 * ceiling. Issues past it are never scanned or echoed; the
 * overflow itself blocks lint generic. */
export const UPLOAD_REEL_MAX_POST_CAPTION_ISSUES = 50;
const UPLOAD_COPY_MAX_TEXT_CHARS = 2000;
const UPLOAD_MAX_CHECKS = 100;
/** Read a property once without a throwing getter echoing out. */
const safeGet112 = (obj: unknown, key: string): { ok: boolean; value: unknown } => {
  try {
    return { ok: true, value: isRec(obj) ? obj[key] : undefined };
  } catch {
    return { ok: false, value: undefined };
  }
};
/** Bounded array snapshot: reads at most `max` elements, each
 * getter-safely; `over`/`corrupt` disclose what was not read. */
function boundedSnapshot112(
  v: unknown, max: number,
): { items: unknown[]; over: boolean; corrupt: boolean; isArray: boolean } {
  try {
    if (!Array.isArray(v)) {
      return { items: [], over: false, corrupt: false, isArray: false };
    }
    const len = v.length;
    const items: unknown[] = [];
    let corrupt = false;
    for (let i = 0; i < Math.min(len, max); i++) {
      try { items.push(v[i]); } catch { corrupt = true; items.push(undefined); }
    }
    return { items, over: len > max, corrupt, isArray: true };
  } catch {
    return { items: [], over: false, corrupt: true, isArray: false };
  }
}
/** Screened copy (proofCard belt: secret/token label+code incl.
 * squashed/leet, guaranteeing, leet clearance, disregard/forget/
 * override injection, spelled + digit-script phone) or over-long
 * text. Bare secret/token noun prose stays ordinary prose. */
const screenedUploadText112 = (text: unknown): boolean =>
  typeof text === 'string' && text.length > 0
  && (text.length > UPLOAD_COPY_MAX_TEXT_CHARS || hasUnsafeClaimText(text));

export const UPLOAD_VIDEO_EXTS: readonly string[] = Object.freeze(
  ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v', '.3gp', '.mpeg', '.mpg']);
export const UPLOAD_IMAGE_EXTS: readonly string[] = Object.freeze(
  ['.png', '.jpg', '.jpeg', '.webp', '.heic', '.heif', '.gif']);
/** File-picker accept list; extension/MIME agreement also runs, FFmpeg is final arbiter. */
export const UPLOAD_ACCEPT =
  'video/mp4,video/webm,video/quicktime,video/x-matroska,video/x-msvideo,video/x-m4v,video/3gpp,video/mpeg,image/png,image/jpeg,image/webp,image/heic,image/heif,image/gif,.mkv,.avi,.m4v,.3gp,.mpeg,.mpg,.heic,.heif,.gif';
export const UPLOAD_FORMATS_LABEL =
  'MP4, MOV, MKV, WebM, AVI, M4V, 3GP, MPEG video or PNG, JPG, WebP, HEIC, GIF photo — max 3 GB';
export function formatUploadMb(bytes: number): string {
  // NaN/Infinity/negative sizes are unmeasured, never "NaN MB".
  if (!Number.isFinite(bytes) || bytes < 0) return 'unknown size';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
export const formatUploadSize = formatUploadMb;

/**
 * Batch 28 (defect 1): extension and MIME must AGREE. Previously either
 * alone was enough, so "a.mp4.exe" / "x.html" with a spoofed video MIME
 * and "evil.mp4" with application/octet-stream all passed intake.
 * Rules: the FINAL extension must be an accepted media extension;
 * a dangerous final extension or a media/dangerous inner extension
 * (double extension) blocks; a non-empty MIME must be allowlisted
 * EXACTLY and in the same family (batch 42: family agreement alone
 * admitted image/svg+xml for .png and video/x-evil for .mp4;
 * containers legitimately vary within the allowlist, .mov as
 * video/mp4, .jpg as image/jpg). An EMPTY MIME stays allowed:
 * browsers report '' for .mkv/.avi/.heic, and content sniffing
 * (ffprobe) remains the server's verification step — agreement is
 * never presented as content proof.
 */
const UPLOAD_MIME_ALLOW = new Set([
  'video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska',
  'video/x-msvideo', 'video/x-m4v', 'video/3gpp', 'video/mpeg',
  'image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/heic',
  'image/heif', 'image/gif',
]);
const DANGEROUS_EXTS = new Set([
  '.exe', '.dll', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.dmg', '.pkg',
  '.html', '.htm', '.js', '.mjs', '.jar', '.scr', '.com', '.vbs', '.wsf',
  '.php', '.asp', '.aspx', '.jsp', '.svg',
]);

interface UploadTypeRead {
  kind: 'video' | 'image' | null;
  ext: string;
  problem: string | null;
}

function readUploadType(filename: string, mimeType: string): UploadTypeRead {
  const rawName = typeof filename === 'string' ? filename : '';
  if (hasUnsafeClaimText(rawName)) {
    return { kind: null, ext: '', problem: 'filename carries sensitive/guarantee/injection/clearance text — withheld without echo; rename the file' };
  }
  if (rawName.includes('/') || rawName.includes('\\')
    || rawName.includes('..') || INVISIBLE.test(rawName)) {
    return { kind: null, ext: '', problem: 'filename carries a path/traversal/invisible characters — upload identity untrusted' };
  }
  const name = rawName.trim().toLowerCase();
  const mime = (typeof mimeType === 'string' ? mimeType : '')
    .split(';')[0].trim().toLowerCase();
  const finalExt = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
  const stem = finalExt ? name.slice(0, -finalExt.length) : name;
  const innerExt = stem.includes('.') ? stem.slice(stem.lastIndexOf('.')) : '';
  const extKind: 'video' | 'image' | null =
    stem && UPLOAD_VIDEO_EXTS.includes(finalExt)
      ? 'video'
      : stem && UPLOAD_IMAGE_EXTS.includes(finalExt)
        ? 'image'
        : null;
  if (DANGEROUS_EXTS.has(finalExt)) {
    return { kind: null, ext: finalExt, problem: `final extension "${finalExt}" is executable/markup, not media — renamed files are not accepted` };
  }
  if (!extKind) {
    return { kind: null, ext: finalExt, problem: `extension "${finalExt || '(none)'}" is not an accepted video/image extension` };
  }
  if (
    innerExt &&
    (UPLOAD_VIDEO_EXTS.includes(innerExt) || UPLOAD_IMAGE_EXTS.includes(innerExt) || DANGEROUS_EXTS.has(innerExt))
  ) {
    return { kind: null, ext: finalExt, problem: `double extension "${innerExt}${finalExt}" — the media extension must be the only one` };
  }
  if (mime) {
    if (!UPLOAD_MIME_ALLOW.has(mime)) {
      return {
        kind: null,
        ext: finalExt,
        problem: `file type "${mime}" is not an allowlisted media type — family agreement is not agreement`,
      };
    }
    const mimeKind = mime.startsWith('video/') ? 'video' : 'image';
    if (mimeKind !== extKind) {
      return {
        kind: null,
        ext: finalExt,
        problem: `extension "${finalExt}" says ${extKind} but the file type "${mime}" does not agree — renamed or corrupt file`,
      };
    }
  }
  return { kind: extKind, ext: finalExt, problem: null };
}

/** Canonical on-disk extension for an accepted upload, or null. */
export function uploadExtensionFor(filename: string, mimeType: string): { ext: string; isImage: boolean } | null {
  const read = readUploadType(filename, mimeType);
  if (!read.kind) return null;
  return { ext: read.ext === '.jpeg' ? '.jpg' : read.ext, isImage: read.kind === 'image' };
}

export interface UploadMediaValidation {
  ok: boolean;
  kind: 'video' | 'image' | null;
  errors: string[];
}

export function validateUploadMedia(input: {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}): UploadMediaValidation {
  if (!isRec(input)) {
    return {
      ok: false, kind: null,
      errors: [`Upload is corrupt — no file was read. Use ${UPLOAD_FORMATS_LABEL}.`],
    };
  }
  const errors: string[] = [];
  const filename = typeof input.filename === 'string' ? input.filename : '';
  // Batch 59 (batch58 hunt #2): a phone filename validated ok and
  // error messages echoed it verbatim. Sensitive/guarantee/
  // injection/clearance filenames reject, withheld without echo.
  const filenameUnsafe = hasUnsafeClaimText(filename);
  const shownName = filenameUnsafe ? '(withheld filename)' : filename;
  if (filenameUnsafe) {
    errors.push(`Upload filename carries sensitive/guarantee/injection/clearance text — rename the file without it and try again. Use ${UPLOAD_FORMATS_LABEL}.`);
  }
  if (!filename.trim() || filename.length > 200) {
    errors.push(`Upload filename is missing/corrupt. Use ${UPLOAD_FORMATS_LABEL}.`);
  }
  if (input.mimeType !== undefined && input.mimeType !== null
    && typeof input.mimeType !== 'string') {
    errors.push(`"${shownName}" has a corrupt file type. Use ${UPLOAD_FORMATS_LABEL}.`);
  }
  const read = readUploadType(filename,
    typeof input.mimeType === 'string' ? input.mimeType : '');
  if (!read.kind) {
    errors.push(
      `"${shownName}" is not a format ProofCut can open yet (${read.problem}). Use ${UPLOAD_FORMATS_LABEL}.`
    );
  }
  if (!Number.isInteger(input.sizeBytes) || (input.sizeBytes as number) <= 0) {
    errors.push(`"${shownName}" looks empty or its size is corrupt (not a positive whole number of bytes). Pick the original file and try again.`);
  } else if ((input.sizeBytes as number) > UPLOAD_REEL_MAX_BYTES) {
    errors.push(
      `This file is ${formatUploadMb(input.sizeBytes as number)} — the limit is 3 GB. Trim it or export a smaller copy, then upload again.`
    );
  }
  return { ok: errors.length === 0, kind: read.kind, errors };
}

export interface UploadSceneSegment {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface UploadScenePlan {
  perSceneSec: number;
  totalSec: number;
  sceneCount: number;
  source: 'learned_style' | 'default';
  durationMeasured: boolean;
  segments: UploadSceneSegment[];
  detectedCutCount: number;
  snappedBoundaryCount: number;
  /** Boundaries snapped to silence starts (only when no shot cuts). */
  silenceSnappedCount: number;
  silenceCount: number;
  /** Boundaries snapped to detected beats (only when no shot cuts). */
  beatSnappedCount: number;
  beatCount: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/**
 * Segments the (reframed) clip into pacing-plan scenes. Video uses its
 * measured duration (capped at the reframe's 30s); an image becomes a
 * still held for the plan's target total. Learned pacing comes from
 * planLearnedPacing so upload reels cut at the same rate the Studio
 * preview promises for that style.
 */
export function planUploadScenes(input: {
  isImage: boolean;
  durationSec?: number | null;
  avgShotLengthSec?: number | null;
  /** FFmpeg scene-detect shot cuts only. */
  detectedCutsSec?: number[] | null;
  /** Silence starts: secondary snap candidates, labelled as silence. */
  silenceStartsSec?: number[] | null;
  /** Beat timestamps: snap candidates after shot cuts, before silence. */
  beatTimestampsSec?: number[] | null;
}): UploadScenePlan {
  const inp = (isRec(input) ? input : { isImage: false }) as typeof input;
  const isImage = inp.isImage === true;
  // Implausible pacing/duration is unmeasured, never clamped into a
  // plan that pretends to be measured (batch 42).
  const avgShot = typeof inp.avgShotLengthSec === 'number'
    && Number.isFinite(inp.avgShotLengthSec)
    && inp.avgShotLengthSec > 0 && inp.avgShotLengthSec <= 60
    ? inp.avgShotLengthSec : null;
  const pacing = planLearnedPacing(avgShot);
  const perSceneSec = pacing?.perSceneSec ?? UPLOAD_REEL_DEFAULT_PER_SCENE_SEC;
  const measured =
    !isImage &&
    inp.durationSec != null &&
    Number.isFinite(inp.durationSec) &&
    inp.durationSec > 0 && inp.durationSec <= 86_400;
  const totalSec = round2(
    isImage
      ? pacing?.targetTotalSec ?? UPLOAD_REEL_DEFAULT_TOTAL_SEC
      : measured
        ? clamp(inp.durationSec as number, 0.5, UPLOAD_REEL_MAX_DURATION_SEC)
        : pacing?.targetTotalSec ?? UPLOAD_REEL_DEFAULT_TOTAL_SEC
  );
  // Only finite in-range timestamps count/snap: NaN/Infinity/
  // out-of-range cuts are corrupt detections, never counted.
  const stampCeiling = measured ? (inp.durationSec as number) : 86_400;
  const cleanStamps = (arr: unknown): number[] => Array.isArray(arr)
    ? [...new Set(arr.filter((t): t is number =>
        typeof t === 'number' && Number.isFinite(t)
        && t >= 0 && t <= stampCeiling))].slice(0, 10_000)
    : [];
  const detectedCuts = cleanStamps(inp.detectedCutsSec);
  const silenceStarts = cleanStamps(inp.silenceStartsSec);
  const beatStamps = cleanStamps(inp.beatTimestampsSec);
  const sceneCount = clamp(Math.round(totalSec / perSceneSec), 1, UPLOAD_REEL_MAX_SCENES);
  const segments: UploadSceneSegment[] = [];
  let cursor = 0;
  for (let i = 0; i < sceneCount; i++) {
    const end = i === sceneCount - 1 ? totalSec : round2(((i + 1) * totalSec) / sceneCount);
    segments.push({
      startSec: round2(cursor),
      endSec: end,
      durationSec: round2(end - cursor),
    });
    cursor = end;
  }
  const shotPlan = isImage
    ? null
    : buildShotSegments(totalSec, perSceneSec, detectedCuts);
  // Snap priority: real shot cuts > detected beats > silence starts.
  // Each source is counted/labelled separately — a beat or a silence
  // is never reported as a shot cut. Beat tolerance is tighter (0.35s)
  // because a beat grid is dense; snapping far would fight the pacing.
  const beatSnap =
    !shotPlan && !isImage && beatStamps.length > 0
      ? snapSegmentBoundaries(segments, beatStamps, 0.35)
      : null;
  const silenceSnap =
    !shotPlan && !beatSnap?.snappedCount && !isImage && silenceStarts.length > 0
      ? snapSegmentBoundaries(segments, silenceStarts)
      : null;
  const snap = shotPlan
    ? { segments: shotPlan.segments, snappedCount: shotPlan.cutsUsed }
    : beatSnap?.snappedCount
      ? { segments: beatSnap.segments, snappedCount: 0 }
      : silenceSnap
        ? { segments: silenceSnap.segments, snappedCount: 0 }
        : { segments, snappedCount: 0 };
  return {
    perSceneSec,
    totalSec,
    sceneCount: snap.segments.length,
    source: pacing ? 'learned_style' : 'default',
    durationMeasured: measured,
    segments: snap.segments,
    detectedCutCount: detectedCuts.length,
    snappedBoundaryCount: snap.snappedCount,
    silenceSnappedCount: silenceSnap?.snappedCount ?? 0,
    silenceCount: silenceStarts.length,
    beatSnappedCount: beatSnap?.snappedCount ?? 0,
    beatCount: beatStamps.length,
  };
}

/** Batch 59: unsafe authored/upload text is withheld, never echoed
 * into a draft title/hook/caption/post caption. */
const safeUploadText = (text: string): string =>
  text && !hasUnsafeClaimText(text) && !INVISIBLE.test(text) ? text : '';

function cleanText(raw: string, maxLen: number): string {
  return (typeof raw === 'string' ? raw : '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/** Word-boundary cap (batch 15C): never cut a caption/voice word in half. */
function cleanWords(raw: string, maxLen: number): string {
  const text = (typeof raw === 'string' ? raw : '').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLen) return text;
  const cut = text.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[,;:]+$/, '');
}

function titleCaseWords(text: string): string {
  return text.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

function topicFromFilename(filename: string): string {
  const base = (typeof filename === 'string' ? filename : '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ');
  return cleanText(base, 60);
}

/** Hook from the user's own topic/title: short, no banned openers. */
export function buildUploadHook(topic: string): string {
  const t = cleanText(topic, 60);
  // Batch 59 (batch58 hunt #2): a phone+guarantee+injection topic
  // landed inside the generated hook itself. Unsafe topics get the
  // generic hook, withheld without echo.
  if (!t || hasUnsafeClaimText(t) || INVISIBLE.test(t)) {
    return 'Your clip, cut for the feed';
  }
  const words = t.replace(/[.,!?;:]+$/g, '').split(' ').slice(0, 5).join(' ').replace(/[.,!?;:]+$/g, '');
  return `${titleCaseWords(words)}, without the noise`;
}

/** Batch 15C: template captions killed — see header. Voice templates
 * remain only as a labelled narration script when no transcript of
 * the upload's own speech is supplied; they never become captions. */
const MIDDLE_VOICE = [
  'Notice what changes here',
  'This is where it turns',
  'Look at the small detail',
  'It builds from here',
  'Almost there, keep watching',
  'The payoff is coming',
];
/**
 * Opening voice lines deliberately do NOT repeat the topic: scene 1's
 * caption is the hook ("<Topic>, without the noise"), so a voice line
 * like "Here is <topic>" reads the caption back and trips the strict
 * caption/voice guard for any topic with 3+ substantive words — which
 * made normal template drafts unapprovable (11 Dec 2026 verification).
 */
const OPENING_VOICE = [
  'Watch closely, this opening sets it up',
  'Start here, then see what follows',
  'Give this a moment to land',
  'Begin here.',
];
/** First template voice line that passes the (unchanged, strict) guard. */
function templateVoiceFor(caption: string, candidates: readonly string[]): string {
  return (
    candidates.find((c) => checkCaptionVoiceMismatch(caption, c).length === 0) ??
    'Begin here.'
  );
}

/** One line of the upload's own speech, as transcribed/supplied. */
/** Where per-scene transcript text came from. Batch 17: relint only
 * applies the subtitle distinction when provenance is a supplied
 * transcript recorded at draft build — transcriptTexts passed without
 * provenance (or inferred from voice lines) never unblocks the
 * authored-caption guard. Legacy records without provenance relint
 * under the full guard, disclosed by the blocking issue itself. */
export type UploadTranscriptProvenance = 'supplied_transcript' | 'none';

export interface UploadTranscriptLine {
  text: string;
  startSec?: number;
  endSec?: number;
}

/**
 * Map transcript lines onto pacing scenes (batch 15C). Timed lines
 * join the scene(s) they overlap (a line spanning a boundary belongs
 * to the scene containing its midpoint, so speech is never duplicated
 * across captions); untimed lines distribute by order across scenes.
 * Scenes with no speech get '' — never template filler.
 */
export function transcriptForScenes(
  transcript: ReadonlyArray<string | UploadTranscriptLine> | undefined,
  segments: readonly UploadSceneSegment[],
): string[] {
  const segs = Array.isArray(segments) ? segments : [];
  const lines = (Array.isArray(transcript) ? transcript : [])
    .map((l): UploadTranscriptLine => (typeof l === 'string' ? { text: l }
      : isRec(l) ? l as unknown as UploadTranscriptLine : { text: '' }))
    .map((l) => {
      const text = cleanText(typeof l.text === 'string' ? l.text : '', 400);
      // Batch 59 (batch58 hunt #2): transcript lines relayed
      // phone+guarantee verbatim into scenes. Unsafe lines are
      // withheld (empty text, slot kept so scene mapping of the
      // remaining lines does not shift).
      const withheld = !!text && (hasUnsafeClaimText(text) || INVISIBLE.test(text));
      return { ...l, text: withheld ? '' : text, withheld };
    })
    .filter((l) => l.text || l.withheld);
  const out = segs.map(() => '');
  if (!lines.length || !segs.length) return out;
  const timed = lines.every(
    (l) => Number.isFinite(l.startSec) && Number.isFinite(l.endSec) && (l.endSec as number) > (l.startSec as number),
  );
  lines.forEach((line, i) => {
    let idx: number;
    if (timed) {
      const mid = ((line.startSec as number) + (line.endSec as number)) / 2;
      idx = segs.findIndex((s) => mid >= s.startSec && mid < s.endSec);
      if (idx < 0) idx = mid < segs[0].startSec ? 0 : segs.length - 1;
    } else {
      idx = Math.min(segs.length - 1, Math.floor((i * segs.length) / lines.length));
    }
    if (line.text) out[idx] = out[idx] ? `${out[idx]} ${line.text}` : line.text;
  });
  return out;
}

/** Grammar for upload speech captions: synced phrase subtitles. */
export const UPLOAD_SPEECH_CAPTION_GRAMMAR = CAPTION_GRAMMARS.talking_head_finance;

export interface UploadCaptionFit {
  words: number;
  chars: number;
  /** Wrapped lines at the grammar's chars-per-line safe-zone budget. */
  lines: number;
  charsPerSec: number | null;
  /** Blocking-grade fit (reading speed uses the gate's 1.4x ceiling). */
  fits: boolean;
  reasons: string[];
}

function wrapLineCountUpload(text: string, maxChars: number): number {
  let lines = 1;
  let lineLen = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (lineLen === 0) lineLen = word.length;
    else if (lineLen + 1 + word.length <= maxChars) lineLen += 1 + word.length;
    else { lines += 1; lineLen = word.length; }
  }
  return lines;
}

/**
 * Caption-grammar fit for a speech subtitle (batch 16): phrase length
 * (grammar maxWords), safe-zone wrap (maxLines at maxCharsPerLine)
 * and reading speed (maxCharsPerSec, blocking at the caption gate's
 * 1.4x ceiling). Derivation targets the strict ceiling; this read is
 * the blocking gate for authored subtitles on speech scenes.
 */
export function uploadCaptionFit(caption: string, durationSec?: number): UploadCaptionFit {
  const grammar = UPLOAD_SPEECH_CAPTION_GRAMMAR;
  const text = (typeof caption === 'string' ? caption : '').trim();
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const lines = text ? wrapLineCountUpload(text, grammar.maxCharsPerLine) : 0;
  // A supplied-but-corrupt duration (NaN/Infinity/<=0) is
  // unmeasured and never fits (batch 42); omitted = no speed check.
  const durationCorrupt = durationSec !== undefined && durationSec !== null
    && (!Number.isFinite(durationSec) || durationSec <= 0 || durationSec > 3600);
  const charsPerSec = !durationCorrupt && durationSec
    ? text.length / durationSec : null;
  const reasons: string[] = [];
  if (typeof caption !== 'string' || INVISIBLE.test(text)) {
    reasons.push('caption is corrupt or carries invisible/bidi characters');
  }
  if (durationCorrupt) {
    reasons.push('caption duration is corrupt/unmeasured — reading speed cannot be verified');
  }
  if (words > grammar.maxWords) {
    reasons.push(`caption is ${words} words, over the ${grammar.type} phrase budget of ${grammar.maxWords}`);
  }
  if (lines > grammar.maxLines) {
    reasons.push(`caption wraps to ${lines} lines at ${grammar.maxCharsPerLine} chars/line, over the safe-zone budget of ${grammar.maxLines}`);
  }
  if (charsPerSec !== null && charsPerSec > grammar.maxCharsPerSec * 1.4) {
    reasons.push(`caption reading speed ${charsPerSec.toFixed(1)} chars/sec is over the ${grammar.maxCharsPerSec} ceiling for ${durationSec!.toFixed(1)}s on screen`);
  }
  return { words, chars: text.length, lines, charsPerSec, fits: reasons.length === 0, reasons };
}

/**
 * Phrase caption from a spoken line, or '' (batch 15C source rule,
 * batch 16 length). The old 3-word cap existed only because the
 * authored-caption/voice guard treats a 4+ word speech-derived
 * caption as the line read back; for an upload transcript the voice
 * is the original speech and the caption is its subtitle, so phrase
 * length is correct. Length now follows the caption grammar:
 * up to maxWords (7) phrase words, bounded by scene duration
 * (reading speed) and safe-zone wrap. Candidates are windows of the
 * speech itself — alignment is inherent — verified complete, not an
 * object label, and fit-checked. No candidate passing = honest
 * empty for the gate, never template/object filler. The guard
 * distinction is enforced in evaluateUploadCopy: subtitle scenes
 * (voice = transcript speech) vs authored voice (guard in full).
 */
export function captionFromSpeech(
  spokenLine: string,
  opts: { durationSec?: number } = {},
): string {
  const spoken = cleanText(typeof spokenLine === 'string' ? spokenLine : '', 400);
  if (!spoken) return '';
  const grammar = UPLOAD_SPEECH_CAPTION_GRAMMAR;
  const duration = opts && Number.isFinite(opts.durationSec)
    && (opts.durationSec as number) > 0 && (opts.durationSec as number) <= 3600
    ? opts.durationSec as number : null;
  // Reading-speed word cap: ~2.6 words/sec is a readable subtitle
  // pace inside the grammar's chars/sec ceiling; short scenes get
  // shorter phrases, never an unreadable wall.
  const maxWords = duration
    ? Math.max(3, Math.min(grammar.maxWords, Math.floor(duration * 2.6)))
    : grammar.maxWords;
  const maxChars = Math.min(
    grammar.maxCharsPerLine * grammar.maxLines,
    duration ? Math.floor(grammar.maxCharsPerSec * duration) : Number.POSITIVE_INFINITY,
  );
  const words = spoken.replace(/[.!?]+$/, '').split(/\s+/).filter(Boolean);
  const NUMBER_WORD =
    /^(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million)$/i;
  const SCALE_WORD = /^(hundred|thousand|lakh|crore|million|billion)$/i;
  const UNIT_WORD = /^(rupees?|months?|years?|minutes?|seconds?|hours?|days?|weeks?|percent|%)$/i;
  const VERB_WORD =
    /\b(is|are|was|were|has|have|will|would|can|could|should|must|ate|rose|fell|lost|won|paid|kept|took|made|left|grew|bought|sold|spent|earned|saved|died|broke|stop|keep|lose|pay|cost|eat|grow|shrink|rise|fall|raise|charge|take|give|make|leave|hold|wait|check|move|quit|skip|avoid|start|buy|sell|earn|spend|save|watch|show|hide|break|fix|build|fail|win|beat|help|kill|steal|burn|melt|drain|leak|erode|trap|drop|climb|rot|lag|bite|cut|lock|count|add|double|halve|lower|bleed|crush|treat|use|think|trust|want|need|know|feel|look|turn|become|ignore|chase|copy|pick|choose|protect|profit|fund|cover|spread|reduce|track|compound|means|open|close|mix|pour|heat|stir|fold|press|lift|drove|drive|rest|fold|let|finally)(s|es|ed|ing)?\b/i;
  const DANGLING_END =
    /^(the|a|an|and|or|but|of|to|in|on|at|for|with|from|by|then|than|as|if|so|into|over|per|every|single)$/i;
  const bare = (w: string) => w.toLowerCase().replace(/[^a-z0-9%']/g, '');

  // Subtitle completeness is broader than the authored-caption
  // fragment guard (whose verb list is verdict-shaped): an instruction
  // or report phrase from speech ("let it rest for an hour", "the
  // committee reviewed the quarterly report") is a complete subtitle
  // even with no verdict word. Dangling starts/ends still fail.
  const hasSpeechVerb = (text: string): boolean =>
    VERB_WORD.test(text) ||
    text.split(/\s+/).some((w) =>
      /^(fold|rest|let|review|discuss|drive|drove|add|mix|pour|heat|stir|press|lift|wait|check|move|start|finish|open|close|wash|cut|serve|taste|season|boil|bake|fry)(s|es|ed|ing)?$/i.test(bare(w)) ||
      (/^[a-z]{4,}(ed|ing)$/i.test(bare(w)) && !/^(morning|evening|during|king|thing|hundred)$/i.test(bare(w)))
    );
  const subtitleComplete = (caption: string): boolean => {
    if (assessCaptionFragment(caption).complete) return true;
    const ws = caption.split(/\s+/).filter(Boolean);
    if (ws.length < 4) return false;
    if (/^(and|or|but|then|so|of|to|in|on|at|for|with|from|by)$/i.test(bare(ws[0]))) return false;
    if (DANGLING_END.test(bare(ws[ws.length - 1]))) return false;
    return hasSpeechVerb(caption) || ws.some((w) => /\d/.test(w) || NUMBER_WORD.test(bare(w)));
  };
  const acceptable = (caption: string): boolean => {
    if (!caption) return false;
    if (caption.split(/\s+/).filter(Boolean).length > maxWords) return false;
    if (caption.length > maxChars) return false;
    if (wrapLineCountUpload(caption, grammar.maxCharsPerLine) > grammar.maxLines) return false;
    if (!subtitleComplete(caption)) return false;
    if (detectObjectLabelCaption({ caption, voiceoverLine: spoken }).isObjectLabel) return false;
    if (captionAlignment(caption, spoken).score === 0) return false;
    return true;
  };

  let best: { text: string; score: number } | null = null;
  const maxSize = Math.min(maxWords, words.length);
  for (let size = 3; size <= maxSize; size++) {
    for (let i = 0; i + size <= words.length; i++) {
      const window = words.slice(i, i + size);
      const text = window.join(' ').replace(/[,;:]+$/, '');
      if (DANGLING_END.test(bare(window[size - 1]))) continue;
      if (!acceptable(text)) continue;
      const hasVerb = hasSpeechVerb(text);
      const hasFigure = window.some((w) => /\d/.test(w) || NUMBER_WORD.test(bare(w)));
      if (!hasVerb && !hasFigure) continue;
      let score = 0;
      // Phrase length is the point: prefer 5–7 word phrases over
      // 3-word fragments when quality is comparable.
      score += Math.min(size, 6) * 1.4;
      if (window.some((w) => /\d/.test(w))) score += 5;
      if (window.some((w) => NUMBER_WORD.test(bare(w)))) score += 4;
      if (window.some((w, j) => NUMBER_WORD.test(bare(w)) && UNIT_WORD.test(bare(window[j + 1] ?? '')))) score += 2;
      if (window.some((w, j) => SCALE_WORD.test(bare(w)) && UNIT_WORD.test(bare(window[j + 1] ?? '')))) score += 2;
      if (hasVerb) score += 3;
      score += window.filter((w) => bare(w).length > 3).length * 0.5;
      // Clause-boundary starts read as phrases, mid-clause starts as cuts.
      if (i === 0 || /[,.;:!?]$/.test(words[i - 1]) || /^(and|but|so|then)$/i.test(bare(words[i - 1]))) score += 3;
      if (/^(i|we|you|it|the|a|an|my|your)$/i.test(bare(window[0]))) score -= 1;
      if (/^(quietly|finally|gently|completely|really|actually|every|single|while)$/i.test(bare(window[0]))) score -= 2;
      if (window.slice(1).some((w) => bare(w) === 'then')) score -= 2;
      // Mid-thought endings: adverb or bare transitive verb last.
      if (/^(finally|gently|quietly|completely|kept|paid|took|made|left|gave|brought|let|rest|fold)$/i.test(bare(window[size - 1]))) score -= 3;
      if (/^(me|it|them|us)$/i.test(bare(window[size - 1]))) score -= 1;
      if (SCALE_WORD.test(bare(window[size - 1]))) score -= 4;
      if (NUMBER_WORD.test(bare(window[size - 1]))) score -= 2;
      if (/\b(and|but|so|then)\b/i.test(text) && size < 5) score -= 1;
      if (!best || score > best.score) best = { text, score };
    }
  }
  if (best) return cleanText(best.text, 80);
  // Fallbacks, same fit/alignment/object checks — never filler.
  for (const candidate of [sharpestPhrase(spoken), deriveCaptionFromSpeech(spoken, grammar)?.caption]) {
    const caption = cleanText(candidate || '', 80);
    if (caption && acceptable(caption)) return caption;
  }
  return '';
}

export interface UploadReelDraft {
  /** Per-scene transcript speech ('' = no speech that scene). Carried
   * onto the record so copy-edit relint judges subtitle scenes as
   * subtitles, not authored copies. */
  transcriptTexts: string[];
  transcriptProvenance: UploadTranscriptProvenance;
  title: string;
  topic: string;
  hook: string;
  scenes: UploadReelScene[];
  totalDurationSec: number;
  pacingLabel: string;
  postCaption: CaptionOption;
  checks: UploadReelCheck[];
  lintPassed: boolean;
  blockingIssues: string[];
  licenceNote: string;
  musicNote: string;
  honestyNotes: string[];
}

/**
 * Builds the deterministic draft. Text comes only from the user's
 * title/topic (or filename) plus fixed templates — nothing is claimed
 * about what the footage shows.
 */
export function buildUploadReelDraft(input: {
  filename: string;
  isImage: boolean;
  durationSec?: number | null;
  title?: string;
  topic?: string;
  styleLabel?: string;
  avgShotLengthSec?: number | null;
  detectedCutsSec?: number[] | null;
  silenceStartsSec?: number[] | null;
  beatTimestampsSec?: number[] | null;
  /** Override post caption. */
  postCaptionText?: string;
  /** Topic used only for the hook, when topic drives other copy. */
  hookTopic?: string;
  framingRetainedPct?: number | null;
  outputWidth?: number;
  outputHeight?: number;
  captionsBurned?: boolean;
  copyOverride?: { hook?: string; captions?: string[]; voiceLines?: string[] };
  /**
   * Transcript of the upload's own speech (batch 15C). When supplied,
   * scene voice lines are that speech and captions derive from it;
   * when absent, captions are honestly empty (title on scene 1 only)
   * instead of template filler unrelated to anything said.
   */
  transcript?: ReadonlyArray<string | UploadTranscriptLine>;
}): UploadReelDraft {
  if (!isRec(input)) {
    input = { filename: '', isImage: false } as typeof input;
  }
  if (!isRec(input.copyOverride)) input.copyOverride = undefined;
  else {
    if (!Array.isArray(input.copyOverride.captions)) {
      input.copyOverride.captions = undefined;
    }
    if (!Array.isArray(input.copyOverride.voiceLines)) {
      input.copyOverride.voiceLines = undefined;
    }
  }
  const framingPct = typeof input.framingRetainedPct === 'number'
    && Number.isFinite(input.framingRetainedPct)
    ? Math.min(100, Math.max(0, input.framingRetainedPct)) : null;
  const topic = safeUploadText(cleanText(input.topic || '', 80))
    || safeUploadText(topicFromFilename(input.filename));
  const title = safeUploadText(cleanText(input.title || '', 90))
    || titleCaseWords(topic) || 'Uploaded reel';
  const hook =
    safeUploadText(cleanText(input.copyOverride?.hook || '', 70)) ||
    buildUploadHook(input.hookTopic ? cleanText(input.hookTopic, 60) : topic);
  const plan = planUploadScenes(input);
  const transcriptTexts = transcriptForScenes(input.transcript, plan.segments);
  const hasTranscript = transcriptTexts.some(Boolean);

  const scenes: UploadReelScene[] = plan.segments.map((seg, i) => {
    const isFirst = i === 0;
    const isLast = i === plan.segments.length - 1 && plan.segments.length > 1;
    const spoken = transcriptTexts[i] ?? '';
    // Batch 15C: caption from authored copy or from speech; scene 1
    // may carry the user's topic title; every other no-speech scene
    // is honestly captionless. No template/object-label path remains.
    const onScreenCaption =
      safeUploadText(cleanWords(input.copyOverride?.captions?.[i] || '', 80)) ||
      (spoken ? captionFromSpeech(spoken, { durationSec: seg.durationSec }) : isFirst ? hook : '');
    const voiceRaw =
      safeUploadText(cleanWords(input.copyOverride?.voiceLines?.[i] || '', 90)) ||
      (spoken
        ? cleanWords(spoken, 160)
        : hasTranscript
          ? // Transcript supplied but this scene has no speech: honest
            // silence, never a template narration over the gap.
            ''
          : isFirst
          ? templateVoiceFor(onScreenCaption, OPENING_VOICE)
          : isLast
            ? templateVoiceFor(onScreenCaption, ['That is it, that is the clip', 'And that is where it ends', 'Done.'])
            : templateVoiceFor(onScreenCaption, [
                MIDDLE_VOICE[(i - 1) % MIDDLE_VOICE.length],
                ...MIDDLE_VOICE,
              ]));
    // Voiceover hard rule: no digits, ever — spell them out.
    const voiceoverLine = spellOutDigitsInVoiceover(cleanWords(voiceRaw, 160)).text;
    return {
      sceneNumber: i + 1,
      startSec: seg.startSec,
      endSec: seg.endSec,
      durationSec: seg.durationSec,
      onScreenCaption,
      voiceoverLine,
      visualNote: input.isImage
        ? 'Your uploaded image, reframed to 9:16 and held for this scene.'
        : `Your uploaded footage from ${seg.startSec}s to ${seg.endSec}s, reframed to 9:16.`,
    };
  });

  const postCaption = normalizeAndLintCaption(
    'upload-reel-caption',
    'quiet_11pm',
    'Post caption',
    safeUploadText(typeof input.postCaptionText === 'string' ? input.postCaptionText : '') ||
      (topic
        ? `${topic.toLowerCase()} — cut from my own footage, nothing added that was not there.`
        : 'cut from my own footage, nothing added that was not there.'),
    // User-authored copy: a rule break stays a visible blocking issue.
    { repair: false }
  );

  const transcriptProvenance: UploadTranscriptProvenance = hasTranscript
    ? 'supplied_transcript'
    : 'none';
  const { blockingIssues, hookWords } = evaluateUploadCopy({
    hook,
    scenes,
    postCaption,
    transcriptTexts,
    transcriptProvenance,
    captionsBurned: input.captionsBurned,
  });
  const captionlessScenes = scenes.filter((s) => !s.onScreenCaption.trim()).length;

  const totalInRange = plan.totalSec >= 20 && plan.totalSec <= 30;
  const checks: UploadReelCheck[] = [
    {
      id: 'caption_voice_guard',
      label: 'Caption / voiceover guard',
      status: blockingIssues.some((b) => b.startsWith('Scene')) ? 'fail' : 'pass',
      detail:
        'Authored captions never copy the voiceover and voiceover has no digits; transcript scenes carry phrase subtitles derived from the upload speech itself (reading-speed/safe-zone checked), never object labels.',
    },
    {
      id: 'hook_length',
      label: 'Hook length',
      status: hookWords <= 9 ? 'pass' : 'fail',
      detail: `Hook is ${hookWords} words: "${hook}".`,
    },
    {
      id: 'duration_range',
      label: 'Reel length',
      status: totalInRange ? 'pass' : 'warn',
      detail: totalInRange
        ? `${plan.totalSec}s total, inside the 20–30s target.`
        : `${plan.totalSec}s total, outside the 20–30s target — kept as uploaded, not padded or stretched.`,
    },
    {
      id: 'post_caption_lint',
      label: 'Post caption lint',
      status: postCaption.lintPassed ? 'pass' : 'fail',
      detail: postCaption.lintPassed
        ? 'Caption passes the creator caption rules.'
        : postCaption.lintIssues.join(' '),
    },
    {
      id: 'vision',
      label: 'Visual review',
      status: 'warn',
      detail: `${VISION_SKIPPED_LABEL} — no AI looked at this footage, so no visual score is claimed.`,
    },
    {
      id: 'licence',
      label: 'Media licence',
      status: 'warn',
      detail: 'User-supplied media; rights asserted by the uploader, not verified by ProofCut.',
    },
    {
      id: 'scene_cuts',
      label: 'Scene cuts',
      status: plan.snappedBoundaryCount > 0 || plan.beatSnappedCount > 0 || plan.silenceSnappedCount > 0 ? 'pass' : 'warn',
      detail:
        plan.snappedBoundaryCount > 0
          ? `${plan.snappedBoundaryCount} of ${Math.max(0, plan.sceneCount - 1)} boundaries snapped to FFmpeg-detected shot cuts (${plan.detectedCutCount} shot cuts detected).`
          : plan.beatSnappedCount > 0
            ? `No usable shot cuts; ${plan.beatSnappedCount} boundaries snapped to detected beats (${plan.beatCount} beats detected) — beat-snapped, not shot cuts.`
            : plan.silenceSnappedCount > 0
            ? `No usable shot cuts; ${plan.silenceSnappedCount} boundaries snapped to silence starts (${plan.silenceCount} detected) — silence, not shot cuts.`
            : plan.detectedCutCount > 0
              ? `${plan.detectedCutCount} shot cuts detected, none usable within the scene cap/tolerance — pacing segments kept.`
              : 'No shot cuts detected; pacing-grid segments kept and labelled as such.',
    },
    {
      id: 'framing',
      label: 'Subject framing',
      status:
        framingPct == null
          ? 'warn'
          : framingPct >= 70
            ? 'pass'
            : 'warn',
      detail:
        framingPct == null
          ? 'Framing energy not measured for this media.'
          : `About ${Math.round(framingPct)}% of motion/detail energy is inside the 9:16 crop (heuristic estimate, not face tracking).${framingPct < 70 ? ' Subject may be clipped — adjust the focal point and rebuild.' : ''}`,
    },
    {
      id: 'export_resolution',
      label: 'Export resolution',
      status: input.outputWidth === 1080 && input.outputHeight === 1920 ? 'pass' : 'warn',
      detail: `Export is ${Number.isInteger(input.outputWidth) ? input.outputWidth : '?'}x${Number.isInteger(input.outputHeight) ? input.outputHeight : '?'} (target 1080x1920).`,
    },
    {
      id: 'caption_source',
      label: 'Caption source',
      status: captionlessScenes === 0 ? 'pass' : 'warn',
      detail:
        captionlessScenes === 0
          ? hasTranscript
            ? 'Every caption derives from the supplied transcript speech (or authored copy); no template/object-label captions.'
            : 'Every caption is authored copy (or the scene-1 topic title); no template/object-label captions.'
          : `${captionlessScenes} of ${scenes.length} scene(s) are captionless: no transcript speech or authored copy to derive a caption from, and template filler is never invented. Supply a transcript or authored captions for sound-off viewers.`,
    },
    {
      id: 'captions_burned',
      label: 'Captions in exported file',
      status: input.captionsBurned ? 'pass' : 'warn',
      detail: input.captionsBurned
        ? 'Captions and credit are burned into the exported file (ASS render).'
        : 'Captions are preview overlay only for this draft; the downloaded file may not contain them.',
    },
  ];

  const pacingLabel =
    plan.source === 'learned_style'
      ? `${plan.sceneCount} scenes × ~${plan.perSceneSec}s from ${safeUploadText(cleanText(input.styleLabel || '', 80)) || 'the selected learned style'} (n=1 measured profile)`
      : `${plan.sceneCount} scenes × ~${plan.perSceneSec}s at the default cut length (no learned style picked)`;

  return {
    transcriptTexts,
    transcriptProvenance,
    title,
    topic,
    hook,
    scenes,
    totalDurationSec: plan.totalSec,
    pacingLabel,
    postCaption,
    checks,
    lintPassed: blockingIssues.length === 0,
    blockingIssues,
    licenceNote:
      'User-supplied media. Rights are asserted by the uploader and were not verified by ProofCut — only post footage you own or are licensed to use.',
    musicNote:
      'No music added by ProofCut, so no music licence is claimed. Any audio already in your upload stays as-is; its licence status is unknown to ProofCut.',
    honestyNotes: [
      'Your media was reframed and segmented by pacing plan only — it was not AI-analysed, and ProofCut does not claim to know what the footage shows.',
      input.copyOverride
        ? 'Hook/captions/voiceover were written by the configured provider chain from your title/topic/context (media itself was not vision-analysed unless a vision check says so).'
        : hasTranscript
          ? 'Phrase captions derive from the supplied transcript of the upload\u2019s own speech (subtitle length by caption grammar, reading speed and safe zone); voice lines are that speech. No template captions are invented.'
          : 'No transcript was supplied, so scenes without authored copy are captionless (scene 1 carries your topic title only) — template captions unrelated to speech are never invented. Voiceover lines are a labelled deterministic narration script from your title/topic, not a transcript of the upload.',
      input.isImage
        ? 'A still image is held for the pacing-plan target total; scenes advance the captions over the same frame.'
        : plan.durationMeasured
          ? plan.snappedBoundaryCount > 0
            ? 'Scene boundaries were snapped to FFmpeg-detected shot cuts where they fell near the pacing grid; remaining boundaries are pacing segments.'
            : 'Scene cuts divide the measured clip duration evenly at the pacing rate; no detected shot boundary fell near the grid.'
          : 'Clip duration was not measured, so scene timing uses the pacing-plan target total.',
      'Deterministic checks only — this is not an AI critique score.',
    ],
  };
}

/** Copy-dependent lint, shared by draft build and copy edits. */
export function evaluateUploadCopy(input: {
  hook: string;
  scenes: readonly UploadReelScene[];
  postCaption: CaptionOption;
  /** Per-scene transcript text when the upload's speech is known. */
  transcriptTexts?: readonly string[];
  /** Required for transcriptTexts to count (batch 17 provenance). */
  transcriptProvenance?: UploadTranscriptProvenance;
  /** Draft claims captions are burned into the export. */
  captionsBurned?: boolean;
}): { blockingIssues: string[]; hookWords: number; lintPassed: boolean } {
  const blockingIssues: string[] = [];
  // Batch 42: empty/corrupt copy is unmeasured, never lintPassed.
  if (!isRec(input)) {
    return {
      blockingIssues: ['Upload copy is missing/corrupt — lint unmeasured, never passing.'],
      hookWords: 0, lintPassed: false,
    };
  }
  // Batch 112 (batch111 hunt #1): snapshot every field once,
  // getter-safely and bounded, before judging. A throwing getter
  // fails closed generic (never echoing); scenes/post-caption
  // issues past their ceilings are never scanned or echoed and
  // the overflow itself blocks. Screened hook/caption/voice/
  // transcript/post-caption text can never lintPassed toward
  // decideUploadReel approval.
  const hookRead = safeGet112(input, 'hook');
  const scenesRead = safeGet112(input, 'scenes');
  const postRead = safeGet112(input, 'postCaption');
  const transcriptRead = safeGet112(input, 'transcriptTexts');
  const provenanceRead = safeGet112(input, 'transcriptProvenance');
  const burnedRead = safeGet112(input, 'captionsBurned');
  if (!hookRead.ok || !scenesRead.ok || !postRead.ok
    || !transcriptRead.ok || !provenanceRead.ok || !burnedRead.ok) {
    blockingIssues.push('Upload copy is unreadable/corrupt — lint unmeasured, never passing.');
  }
  const hook = typeof hookRead.value === 'string'
    && hookRead.value.length <= UPLOAD_COPY_MAX_TEXT_CHARS
    ? hookRead.value : '';
  if (typeof hookRead.value === 'string'
    && hookRead.value.length > UPLOAD_COPY_MAX_TEXT_CHARS) {
    blockingIssues.push('Hook is over-long/corrupt — withheld, lint unmeasured.');
  } else if (screenedUploadText112(hook)) {
    blockingIssues.push('Hook carries sensitive/guarantee/injection/clearance text — withheld, never lint-passing toward approval.');
  }
  if (!hook.trim() || INVISIBLE.test(hook)) {
    blockingIssues.push('Hook is empty or carries invisible/bidi characters — an empty hook never lints clean.');
  }
  const sceneView = boundedSnapshot112(scenesRead.value, UPLOAD_REEL_MAX_SCENES);
  if (sceneView.corrupt) {
    blockingIssues.push('Scene copy is unreadable/corrupt — lint unmeasured, never passing.');
  }
  if (sceneView.over) {
    blockingIssues.push(`More than ${UPLOAD_REEL_MAX_SCENES} scenes — copy is over-bound/corrupt, scenes past the ceiling not scanned, never lint-passing.`);
  }
  const rawScenes = sceneView.items;
  if (rawScenes.length === 0) {
    blockingIssues.push('No scenes — empty copy is unmeasured, never lintPassed.');
  }
  const scenes = rawScenes.map((scene, i) => {
    const numRead = safeGet112(scene, 'sceneNumber');
    const capRead = safeGet112(scene, 'onScreenCaption');
    const voiceRead = safeGet112(scene, 'voiceoverLine');
    const durRead = safeGet112(scene, 'durationSec');
    const sceneNumber = Number.isInteger(numRead.value)
      && (numRead.value as number) >= 1 ? numRead.value as number : i + 1;
    const caption = typeof capRead.value === 'string'
      && capRead.value.length <= UPLOAD_COPY_MAX_TEXT_CHARS
      ? capRead.value : '';
    const voice = typeof voiceRead.value === 'string'
      && voiceRead.value.length <= UPLOAD_COPY_MAX_TEXT_CHARS
      ? voiceRead.value : '';
    if (!isRec(scene) || !numRead.ok || !capRead.ok || !voiceRead.ok
      || !durRead.ok || sceneNumber !== numRead.value
      || typeof capRead.value !== 'string'
      || typeof voiceRead.value !== 'string'
      || (capRead.value as string).length > UPLOAD_COPY_MAX_TEXT_CHARS
      || (voiceRead.value as string).length > UPLOAD_COPY_MAX_TEXT_CHARS
      || INVISIBLE.test(caption) || INVISIBLE.test(voice)) {
      blockingIssues.push(
        `Scene ${sceneNumber}: scene copy is corrupt (number/caption/voice) — lint unmeasured.`);
    }
    if (screenedUploadText112(caption)) {
      blockingIssues.push(
        `Scene ${sceneNumber}: caption carries sensitive/guarantee/injection/clearance text — withheld, never lint-passing toward approval.`);
    }
    if (screenedUploadText112(voice)) {
      blockingIssues.push(
        `Scene ${sceneNumber}: voiceover carries sensitive/guarantee/injection/clearance text — withheld, never lint-passing toward approval.`);
    }
    return {
      sceneNumber,
      onScreenCaption: caption,
      voiceoverLine: voice,
      durationSec: typeof durRead.value === 'number'
        ? durRead.value : Number.NaN,
    };
  });
  // Provenance gate: speech-derived subtitle treatment only for a
  // transcript recorded as supplied at draft build. Texts without
  // provenance are ignored (full authored guard), never trusted.
  const transcriptView = boundedSnapshot112(
    transcriptRead.value, UPLOAD_REEL_MAX_SCENES);
  if (transcriptView.corrupt || transcriptView.over) {
    blockingIssues.push('Transcript copy is unreadable/over-bound — lint unmeasured, never passing.');
  }
  const trustedTranscriptTexts =
    provenanceRead.value === 'supplied_transcript'
      && transcriptView.isArray
      ? transcriptView.items.map((t) => (typeof t === 'string'
          && t.length <= UPLOAD_COPY_MAX_TEXT_CHARS ? t : ''))
      : undefined;
  if (trustedTranscriptTexts?.some((t) => screenedUploadText112(t))) {
    blockingIssues.push('Transcript carries sensitive/guarantee/injection/clearance text — withheld, never lint-passing toward approval.');
  }
  const captionsBurned = burnedRead.value === true;
  scenes.forEach((scene, i) => {
    const spokenEarly = (trustedTranscriptTexts?.[i] ?? '').trim();
    // Batch 16 subtitle distinction: when the scene voice IS the
    // transcript speech, a speech-derived phrase caption is a
    // subtitle, not the authored caption read back — the partial-copy
    // rule does not apply. Digits-in-voice always blocks; object
    // labels and no-shared-word captions block below; authored or
    // template voice keeps the guard in full, unchanged.
    const voiceIsSpeech =
      Boolean(spokenEarly) &&
      captionAlignment(scene.voiceoverLine, spokenEarly).score >=
        UPLOAD_SPEECH_CAPTION_GRAMMAR.minAlignment;
    const subtitleCaption =
      voiceIsSpeech &&
      captionAlignment(scene.onScreenCaption, spokenEarly).score >=
        UPLOAD_SPEECH_CAPTION_GRAMMAR.minAlignment;
    for (const issue of checkCaptionVoiceMismatch(scene.onScreenCaption, scene.voiceoverLine)) {
      if (issue.kind === 'caption_copies_voiceover' && subtitleCaption) continue;
      blockingIssues.push(`Scene ${scene.sceneNumber}: ${issue.reason}`);
    }
    if (voiceIsSpeech && scene.onScreenCaption.trim()) {
      for (const reason of uploadCaptionFit(scene.onScreenCaption, scene.durationSec).reasons) {
        blockingIssues.push(`Scene ${scene.sceneNumber}: ${reason}.`);
      }
    }
    if (!Number.isFinite(scene.durationSec) || scene.durationSec <= 0
      || scene.durationSec > 60) {
      blockingIssues.push(`Scene ${scene.sceneNumber} has no valid duration.`);
    }
    // Batch 15C caption gate: captions come from speech, never
    // template/object labels. Object labels always block; a caption
    // sharing no content token with known speech blocks; speech with
    // no derivable caption blocks (supply authored copy); claiming
    // burned captions over captionless scenes blocks. Captionless
    // no-speech scenes are disclosed by the caption_source check,
    // not blocked — a silent upload may ship captionless honestly.
    const caption = scene.onScreenCaption.trim();
    // Batch 112: a screened caption is never quoted back.
    const shownCaption = screenedUploadText112(caption)
      ? '(withheld caption)' : caption;
    const spoken = (trustedTranscriptTexts?.[i] ?? '').trim();
    if (
      caption &&
      (detectObjectLabelCaption({ caption, voiceoverLine: spoken || scene.voiceoverLine }).isObjectLabel ||
        // Separator noun-list ("notebook · pen") is an object label
        // even on a speech-gap scene where alignment cannot judge it.
        (/[·•|]/.test(caption) && !assessCaptionFragment(caption).complete))
    ) {
      blockingIssues.push(
        `Scene ${scene.sceneNumber}: object-label caption "${shownCaption}" — captions derive from speech, never image elements.`,
      );
    }
    if (spoken && caption && captionAlignment(caption, spoken).score === 0 && !captionAlignment(caption, spoken).sharedNumber) {
      blockingIssues.push(
        `Scene ${scene.sceneNumber}: caption "${shownCaption}" shares no content word with the spoken line — derive it from the transcript or remove it.`,
      );
    }
    if (spoken && !caption) {
      blockingIssues.push(
        `Scene ${scene.sceneNumber}: speech is known but no caption could be derived from it — supply authored caption copy for this scene.`,
      );
    }
    if (captionsBurned && !caption) {
      blockingIssues.push(
        `Scene ${scene.sceneNumber}: captions are claimed burned into the export but this scene has no caption.`,
      );
    }
  });
  const postCaption = isRec(postRead.value) ? postRead.value : null;
  const postPassedRead = safeGet112(postCaption, 'lintPassed');
  const postIssuesRead = safeGet112(postCaption, 'lintIssues');
  const postTextRead = safeGet112(postCaption, 'text');
  const postView = boundedSnapshot112(
    postIssuesRead.value, UPLOAD_REEL_MAX_POST_CAPTION_ISSUES);
  if (!postCaption || !postPassedRead.ok || !postIssuesRead.ok
    || !postTextRead.ok || typeof postPassedRead.value !== 'boolean'
    || !postView.isArray || postView.corrupt) {
    blockingIssues.push('Post caption lint state is corrupt — never assumed passing.');
  } else {
    if (postView.over) {
      blockingIssues.push(`Post caption carries more than ${UPLOAD_REEL_MAX_POST_CAPTION_ISSUES} lint issues — over-bound/corrupt, issues past the ceiling not scanned or echoed, never lint-passing.`);
    }
    if (typeof postTextRead.value === 'string'
      && screenedUploadText112(postTextRead.value)) {
      blockingIssues.push('Post caption carries sensitive/guarantee/injection/clearance text — withheld, never lint-passing toward approval.');
    } else if (postTextRead.value !== undefined
      && typeof postTextRead.value !== 'string') {
      blockingIssues.push('Post caption text is corrupt — never assumed passing.');
    }
    const issues: string[] = [];
    let screenedIssue = false;
    for (const issue of postView.items) {
      if (typeof issue !== 'string' || !issue.length) {
        screenedIssue = true;
      } else if (screenedUploadText112(issue)) {
        screenedIssue = true;
      } else {
        issues.push(issue);
      }
    }
    if (screenedIssue) {
      blockingIssues.push('Post caption lint issue carries sensitive/guarantee/injection/clearance text or is corrupt — withheld generic, never lint-passing toward approval.');
    }
    if (postPassedRead.value !== true) {
      blockingIssues.push(...(issues.length
        ? issues.map((i) => `Post caption: ${i}`)
        : screenedIssue ? [] : ['Post caption: lint failed.']));
    }
  }
  const hookWords = hook.split(/\s+/).filter(Boolean).length;
  if (hookWords > 9) blockingIssues.push(`Hook is ${hookWords} words (maximum is 9).`);
  return { blockingIssues, hookWords, lintPassed: blockingIssues.length === 0 };
}

/**
 * Recompute lint after a hook/caption/voice edit (11 Dec 2026 P1: edits
 * previously kept stale lintPassed/blockingIssues/checks, so a fixed
 * draft stayed unapprovable and a broken edit stayed approvable).
 * Copy-dependent checks are refreshed; media checks are preserved.
 */
export function recomputeUploadReelLint(input: {
  hook: string;
  scenes: readonly UploadReelScene[];
  postCaption: CaptionOption;
  checks: readonly UploadReelCheck[];
  /** From the record (draft-build provenance); omit = full guard. */
  transcriptTexts?: readonly string[];
  transcriptProvenance?: UploadTranscriptProvenance;
  captionsBurned?: boolean;
}): { lintPassed: boolean; blockingIssues: string[]; checks: UploadReelCheck[] } {
  // Batch 112: snapshot fields once, getter-safely; evaluate
  // re-snapshots scene/post-caption internals the same way.
  // Screened hook/post-caption text is withheld generic in
  // check details, never echoed; preserved checks carrying
  // screened label/detail are withheld generic too.
  const inp = (isRec(input) ? input : {}) as Record<string, unknown>;
  const hookRead = safeGet112(inp, 'hook');
  const scenesRead = safeGet112(inp, 'scenes');
  const postRead = safeGet112(inp, 'postCaption');
  const checksRead = safeGet112(inp, 'checks');
  const transcriptRead = safeGet112(inp, 'transcriptTexts');
  const provenanceRead = safeGet112(inp, 'transcriptProvenance');
  const burnedRead = safeGet112(inp, 'captionsBurned');
  const plainInput = {
    hook: hookRead.value, scenes: scenesRead.value,
    postCaption: postRead.value,
    transcriptTexts: transcriptRead.value,
    transcriptProvenance: provenanceRead.value,
    captionsBurned: burnedRead.value,
  } as unknown as typeof input;
  const evaluated = evaluateUploadCopy(plainInput);
  const blockingIssues = [...evaluated.blockingIssues];
  if (!checksRead.ok) {
    blockingIssues.push('Upload checks are unreadable/corrupt — withheld generic.');
  }
  const hookWords = evaluated.hookWords;
  const lintPassed = blockingIssues.length === 0;
  const sceneView = boundedSnapshot112(scenesRead.value, UPLOAD_REEL_MAX_SCENES);
  const scenes = sceneView.items;
  const captionless = scenes.filter((scene) => {
    const cap = safeGet112(scene, 'onScreenCaption');
    return !cap.ok || typeof cap.value !== 'string' || !cap.value.trim();
  }).length;
  const hookText = typeof hookRead.value === 'string'
    && hookRead.value.length <= UPLOAD_COPY_MAX_TEXT_CHARS
    ? hookRead.value : '';
  const hookScreened = !hookRead.ok
    || (typeof hookRead.value === 'string'
      && hookRead.value.length > UPLOAD_COPY_MAX_TEXT_CHARS)
    || screenedUploadText112(hookText);
  const postCaption = isRec(postRead.value) ? postRead.value : null;
  const postPassed = safeGet112(postCaption, 'lintPassed');
  const postIssues = safeGet112(postCaption, 'lintIssues');
  const postText = safeGet112(postCaption, 'text');
  const postView = boundedSnapshot112(
    postIssues.value, UPLOAD_REEL_MAX_POST_CAPTION_ISSUES);
  const cleanPostIssues = postView.items.filter(
    (i): i is string => typeof i === 'string' && i.length > 0
      && !screenedUploadText112(i));
  const postScreened = !postRead.ok || !postPassed.ok
    || !postIssues.ok || !postText.ok || postView.corrupt
    || postView.over || !postView.isArray
    || cleanPostIssues.length !== postView.items.length
    || (typeof postText.value === 'string'
      && screenedUploadText112(postText.value));
  const postCaptionOk = postCaption !== null
    && postPassed.value === true && !postScreened;
  const postCaptionIssues = postScreened
    ? 'Post caption lint issue/text carries sensitive/guarantee/injection/clearance text or is corrupt/over-bound — withheld generic.'
    : cleanPostIssues.length
      ? cleanPostIssues.join(' ')
      : 'Post caption lint state is corrupt.';
  const sceneBlocked = blockingIssues.some((b) => b.startsWith('Scene'));
  const refreshed: Record<string, Partial<UploadReelCheck>> = {
    caption_voice_guard: {
      status: sceneBlocked ? 'fail' : 'pass',
      detail: sceneBlocked
        ? blockingIssues.filter((b) => b.startsWith('Scene')).join(' ')
        : 'Authored captions never copy the voiceover and voiceover has no digits; transcript scenes carry phrase subtitles derived from the upload speech itself (reading-speed/safe-zone checked), never object labels.',
    },
    hook_length: {
      status: !hookScreened && hookWords >= 1 && hookWords <= 9
        ? 'pass' : 'fail',
      detail: hookScreened
        ? `Hook is ${hookWords} words: "(withheld hook)".`
        : `Hook is ${hookWords} words: "${hookText}".`,
    },
    post_caption_lint: {
      status: postCaptionOk ? 'pass' : 'fail',
      detail: postCaptionOk
        ? 'Caption passes the creator caption rules.'
        : postCaptionIssues,
    },
    caption_source: {
      status: captionless === 0 && scenes.length > 0 ? 'pass' : 'warn',
      detail:
        captionless === 0 && scenes.length > 0
          ? 'Every caption derives from speech or authored copy; no template/object-label captions.'
          : `${captionless} of ${scenes.length} scene(s) are captionless: no transcript speech or authored copy to derive a caption from, and template filler is never invented.`,
    },
  };
  const seen = new Set<string>();
  const checkView = boundedSnapshot112(checksRead.value, UPLOAD_MAX_CHECKS);
  const checks = checkView.items
    .filter(isRec)
    .map((c) => {
      const idRead = safeGet112(c, 'id');
      const labelRead = safeGet112(c, 'label');
      const statusRead = safeGet112(c, 'status');
      const detailRead = safeGet112(c, 'detail');
      const id = typeof idRead.value === 'string'
        && !screenedUploadText112(idRead.value) ? idRead.value : 'withheld_check';
      const label = typeof labelRead.value === 'string'
        && labelRead.value.length <= UPLOAD_COPY_MAX_TEXT_CHARS
        && !screenedUploadText112(labelRead.value)
        ? labelRead.value : '(withheld check)';
      const status = statusRead.value === 'pass'
        || statusRead.value === 'warn' || statusRead.value === 'fail'
        ? statusRead.value : 'warn';
      const detail = typeof detailRead.value === 'string'
        && detailRead.value.length <= UPLOAD_COPY_MAX_TEXT_CHARS
        && !screenedUploadText112(detailRead.value)
        ? detailRead.value : '(withheld check detail)';
      const clean = { id, label, status, detail } as UploadReelCheck;
      if (refreshed[id]) {
        seen.add(id); return { ...clean, ...refreshed[id] };
      }
      return clean;
    }) as UploadReelCheck[];
  for (const [id, patch] of Object.entries(refreshed)) {
    if (!seen.has(id)) {
      checks.push({
        id,
        label: id === 'caption_voice_guard' ? 'Caption / voiceover guard' : id === 'hook_length' ? 'Hook length' : id === 'caption_source' ? 'Caption source' : 'Post caption lint',
        status: patch.status ?? 'warn',
        detail: patch.detail ?? '',
      });
    }
  }
  return { lintPassed, blockingIssues, checks };
}

export type UploadReelDecision = 'approve' | 'rework' | 'reject';

export interface UploadReelDecisionResult {
  ok: boolean;
  status?: UploadReelStatus;
  error?: string;
}

/**
 * Human approval gate. Approve is only possible from pending_approval
 * with lint passing; rejected is terminal; nothing here publishes —
 * approval only unlocks download/manual handover, auto-publish stays off.
 */
export function decideUploadReel(
  current: { status: UploadReelStatus; lintPassed: boolean },
  action: UploadReelDecision
): UploadReelDecisionResult {
  // Exact validation (batch 42): a garbage action never falls
  // through to rejected, lintPassed:"yes" never approves, and an
  // unknown status is refused rather than decided.
  if (!isRec(current)) {
    return { ok: false, error: 'Upload reel state is corrupt; decision refused.' };
  }
  // Batch 112: snapshot status/lintPassed getter-safely; an
  // unknown status/action is refused generic, never echoed
  // (it may carry screened text).
  const statusRead = safeGet112(current, 'status');
  const lintRead = safeGet112(current, 'lintPassed');
  const status = statusRead.value;
  const lintPassed = lintRead.value;
  if (!statusRead.ok || !lintRead.ok
    || !['pending_approval', 'approved', 'rework_requested', 'rejected']
      .includes(status as string)) {
    return { ok: false, error: 'Upload reel status is unknown/corrupt; decision refused.' };
  }
  if (!['approve', 'rework', 'reject'].includes(action as string)) {
    return { ok: false, error: 'Decision action is unknown/corrupt; use approve, rework or reject.' };
  }
  if (typeof lintPassed !== 'boolean') {
    return { ok: false, error: 'Lint state is corrupt (not an exact boolean); decision refused.' };
  }
  if (status === 'rejected') {
    return { ok: false, error: 'This upload reel was rejected. Build a new one to try again.' };
  }
  if (action === 'approve') {
    if (status !== 'pending_approval') {
      return { ok: false, error: `Cannot approve from status "${status as string}".` };
    }
    if (!lintPassed) {
      return {
        ok: false,
        error: 'Checks are failing, so this reel is blocked from approval. Request rework instead.',
      };
    }
    return { ok: true, status: 'approved' };
  }
  if (action === 'rework') {
    if (status === 'rework_requested') {
      return { ok: false, error: 'Rework was already requested for this reel.' };
    }
    return { ok: true, status: 'rework_requested' };
  }
  // action === 'reject' is the only remaining validated action.
  if (status === 'approved') {
    return {
      ok: false,
      error: 'This reel is already approved. Request rework instead of rejecting it.',
    };
  }
  return { ok: true, status: 'rejected' };
}
