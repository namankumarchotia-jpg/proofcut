import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

// Async FFmpeg (Round 2): every subprocess is promisified execFile, so a
// 30s reframe no longer blocks the Node event loop for the whole server.
// Independent analysis passes (focal / shot / silence / loudness) run in
// parallel. Callers must await: reframeUploadedMediaTo916,
// reframeUploadedMediaFileTo916 and burnCaptionsIntoClip now return
// Promises (server.ts wiring documented in the Round 2 report).
const execFileAsync = promisify(execFile);
import { computeReframeCropBox } from '../src/lib/desktopFeatures';
import { detectBpmFromPcm16 } from '../src/lib/audioProcessing';
import {
  assessBlackFreeze,
  buildAssCaptions,
  buildSinglePassLoudnormFilter,
  buildTwoPassLoudnormFilter,
  estimateFocalFromGrayFrames,
  isLoudnormFailure,
  parseBlackDetectOutput,
  parseFreezeDetectOutput,
  parseLoudnormJson,
  parseSceneDetectOutput,
  type AssSceneCaption,
  type LoudnormMeasurement,
} from '../src/lib/qualityPipeline';
import type { ReframedClipRecord } from '../src/types/studio';
import { uploadExtensionFor, formatUploadMb } from '../src/lib/uploadReel';
import { groundingTextSensitive } from '../src/lib/groundingPolicy';
import { confinedStagedPath } from './ffprobeVerify';

/** Batch 82 guards for the ffmpeg builders below: inputs are
 * safe local paths only (https/pipe: would make ffmpeg fetch),
 * trim/duration numbers finite and bounded before they template
 * into argv, filenames screened before echo, creator/clip ids
 * slug-shaped before they join paths or the ass= filtergraph. */
// Batch 86 owner fix (batch85 hunt #3): trimLen capped at the
// 30s reel cap (3600s analysis decode before) and every analysis
// entry point confines filePath by realpath to staged creator
// storage (data/ or ~/workspace/user/files, batch85 videoLearning
// pattern) — shape alone let /etc/hostname into ffmpeg argv.
const trimOk = (start: unknown, len: unknown): boolean =>
  typeof start === 'number' && Number.isFinite(start) && start >= 0 && start <= 86_400
  && typeof len === 'number' && Number.isFinite(len) && len > 0 && len <= 30;
const confinedAnalysisPath = (filePath: unknown): string | null =>
  confinedStagedPath(filePath, { maxBytes: MAX_UPLOAD_BYTES });
const safeDisplayFilename = (filename: unknown, ext = '.mp4'): string => {
  const base = typeof filename === 'string' ? path.basename(filename).slice(0, 80) : '';
  return base && !groundingTextSensitive(base)
    && !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/u.test(base)
    ? base : `upload${ext} (name withheld)`;
};
export const REFRAME_MAX_ANALYSIS_POINTS = 5000;

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024 * 1024; // 3 GB chunked-upload cap
export const EXPORT_WIDTH = 1080;
export const EXPORT_HEIGHT = 1920;

function ensureSafeVideosDir(creatorId: string): string {
  if (typeof creatorId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(creatorId)) {
    throw new Error('Invalid creator directory path (withheld).');
  }
  const dir = path.resolve(DATA_ROOT, creatorId, 'videos');
  if (!dir.startsWith(DATA_ROOT + path.sep)) {
    throw new Error('Invalid creator directory path.');
  }
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

async function probeMedia(filePath: string): Promise<{
  width: number;
  height: number;
  durationSec?: number;
  hasAudio: boolean;
  rotationDeg: number;
}> {
  const confined = confinedAnalysisPath(filePath);
  if (!confined) {
    throw new Error('Could not read valid video/image dimensions via ffprobe (path withheld).');
  }
  filePath = confined;
  const { stdout: raw } = await execFileAsync(
    'ffprobe',
    [
      '-v', 'error',
      '-show_entries',
      'stream=codec_type,width,height:stream_tags=rotate:stream_side_data=rotation:format=duration',
      '-of', 'json',
      filePath,
    ],
    { encoding: 'utf8', timeout: 10_000, maxBuffer: 4 * 1024 * 1024 }
  );
  const parsed = JSON.parse(raw) as {
    streams?: Array<{
      codec_type?: string;
      width?: number;
      height?: number;
      tags?: { rotate?: string };
      side_data_list?: Array<{ rotation?: number }>;
    }>;
    format?: { duration?: string };
  };
  const video = parsed.streams?.find((s) => s.codec_type === 'video') ?? parsed.streams?.[0];
  // Phone footage is usually coded landscape with a 90/270 rotation flag;
  // ffmpeg autorotates on decode, so crop maths must use display dims,
  // not coded dims, or the crop box lands on the wrong axes.
  const rotationDeg = Math.abs(
    Number(video?.side_data_list?.find((d) => d.rotation != null)?.rotation ??
      video?.tags?.rotate ?? 0) || 0
  ) % 360;
  const swapped = rotationDeg === 90 || rotationDeg === 270;
  const width = Number((swapped ? video?.height : video?.width) || 0);
  const height = Number((swapped ? video?.width : video?.height) || 0);
  const dur = Number(parsed.format?.duration || 0);
  if (!Number.isInteger(width) || !Number.isInteger(height)
    || width < 16 || height < 16 || width > 16384 || height > 16384) {
    throw new Error('Could not read valid video/image dimensions via ffprobe.');
  }
  return {
    width,
    height,
    durationSec: Number.isFinite(dur) && dur > 0 ? Math.round(dur * 10) / 10 : undefined,
    hasAudio: Boolean(parsed.streams?.some((s) => s.codec_type === 'audio')),
    rotationDeg,
  };
}

function detectExtension(mimeType: string, filename: string): { ext: string; isImage: boolean } {
  return uploadExtensionFor(filename, mimeType) ?? { ext: '.mp4', isImage: false };
}

async function runFfmpeg(args: string[], timeoutMs: number): Promise<string> {
  // Analysis passes write findings to stderr even on success, and a
  // non-zero exit still carries usable findings — never throw here.
  try {
    const { stdout, stderr } = await execFileAsync('ffmpeg', args, {
      timeout: timeoutMs,
      maxBuffer: 64 * 1024 * 1024,
    });
    return `${stdout ?? ''}\n${stderr ?? ''}`;
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string };
    return `${e.stdout ?? ''}\n${e.stderr ?? ''}`;
  }
}

/** Encode pass: rejects on non-zero exit / timeout like execFileSync did. */
async function runFfmpegEncode(
  args: string[],
  timeoutMs: number,
  cwd?: string
): Promise<void> {
  await execFileAsync('ffmpeg', args, {
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
    ...(cwd ? { cwd } : {}),
  });
}

/**
 * Detect shot cuts + silence starts in the (trimmed) source with free
 * local ffmpeg. Returns cut times relative to the trimmed output.
 * Failure is non-fatal: empty list -> pacing-grid fallback, labelled.
 */
export async function detectShotCuts(
  filePath: string,
  trimStartSec: number,
  trimLenSec: number
): Promise<number[]> {
  const confined = confinedAnalysisPath(filePath);
  if (!confined || !trimOk(trimStartSec, trimLenSec)) return [];
  const out = await runFfmpeg(
    [
      '-hide_banner',
      ...(trimStartSec > 0 ? ['-ss', String(trimStartSec)] : []),
      '-i', confined,
      '-t', String(trimLenSec),
      '-vf', "select='gt(scene,0.3)',showinfo",
      '-an', '-f', 'null', '-',
    ],
    60_000
  );
  return parseSceneDetectOutput(out)
    .filter((t) => Number.isFinite(t) && t >= 0 && t < trimLenSec - 0.2)
    .slice(0, REFRAME_MAX_ANALYSIS_POINTS);
}

export async function detectSilenceStarts(
  filePath: string,
  trimStartSec: number,
  trimLenSec: number
): Promise<number[]> {
  const confined = confinedAnalysisPath(filePath);
  if (!confined || !trimOk(trimStartSec, trimLenSec)) return [];
  const out = await runFfmpeg(
    [
      '-hide_banner',
      ...(trimStartSec > 0 ? ['-ss', String(trimStartSec)] : []),
      '-i', confined,
      '-t', String(trimLenSec),
      '-af', 'silencedetect=noise=-35dB:d=0.35',
      '-vn', '-f', 'null', '-',
    ],
    60_000
  );
  const starts: number[] = [];
  const re = /silence_start:\s*([0-9.]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(out)) !== null && starts.length < REFRAME_MAX_ANALYSIS_POINTS) {
    const t = Number(m[1]);
    if (Number.isFinite(t) && t > 0.2 && t < trimLenSec - 0.2) {
      starts.push(Math.round(t * 100) / 100);
    }
  }
  return starts;
}

/** First loudnorm pass: measure integrated loudness of the trimmed
 * audio. Null on silence/failure — caller falls back to single-pass
 * and labels it. Never invents a measurement. */
export async function measureLoudness(
  filePath: string,
  trimStartSec: number,
  trimLenSec: number
): Promise<LoudnormMeasurement | null> {
  const confined = confinedAnalysisPath(filePath);
  if (!confined || !trimOk(trimStartSec, trimLenSec)) return null;
  const out = await runFfmpeg(
    [
      '-hide_banner',
      ...(trimStartSec > 0 ? ['-ss', String(trimStartSec)] : []),
      '-i', confined,
      '-t', String(trimLenSec),
      '-vn', '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json',
      '-f', 'null', '-',
    ],
    60_000
  );
  const m = parseLoudnormJson(out);
  // Near-silence measures -inf / below the gate; normalising it would
  // just amplify noise, so treat it as unmeasurable.
  return m && m.inputI > -60 ? m : null;
}

/** Beat detection on the trimmed audio: decode mono 22.05kHz PCM16 with
 * ffmpeg, run the existing energy onset-flux detector. Returns empty
 * beats (never invented) when there is no rhythmic pulse / <4s audio. */
export async function detectBeats(
  filePath: string,
  trimStartSec: number,
  trimLenSec: number
): Promise<{ beatTimestampsSec: number[]; bpm: number | null }> {
  const confined = confinedAnalysisPath(filePath);
  if (!confined || !trimOk(trimStartSec, trimLenSec)) {
    return { beatTimestampsSec: [], bpm: null };
  }
  try {
    const { stdout } = await execFileAsync(
      'ffmpeg',
      [
        '-hide_banner',
        ...(trimStartSec > 0 ? ['-ss', String(trimStartSec)] : []),
        '-i', confined,
        '-t', String(Math.min(trimLenSec, 30)),
        '-vn', '-ac', '1', '-ar', '22050', '-f', 's16le', '-',
      ],
      { timeout: 60_000, encoding: 'buffer', maxBuffer: 8 * 1024 * 1024 }
    );
    const samples = new Int16Array(
      stdout.buffer, stdout.byteOffset, Math.floor(stdout.length / 2)
    );
    const res = detectBpmFromPcm16(samples, 22050);
    return {
      beatTimestampsSec: (res.beatTimestampsSec ?? [])
        .filter((t) => Number.isFinite(t) && t >= 0 && t < trimLenSec - 0.2)
        .slice(0, REFRAME_MAX_ANALYSIS_POINTS),
      bpm: res.detected && res.bpm !== null && Number.isFinite(res.bpm) && res.bpm > 0 && res.bpm <= 400
        ? res.bpm : null,
    };
  } catch {
    return { beatTimestampsSec: [], bpm: null };
  }
}

const FOCAL_W = 64;
const FOCAL_H = 36;

/** Extract tiny grayscale frames and estimate subject centre + framing. */
export async function estimateSubjectFocal(
  filePath: string,
  isImage: boolean,
  trimStartSec: number,
  trimLenSec: number
 ): Promise<{ xNorm: number; yNorm: number; confidence: number; frames: Uint8Array[] } | null> {
  const confined = confinedAnalysisPath(filePath);
  if (!confined || typeof isImage !== 'boolean'
    || !trimOk(trimStartSec, trimLenSec)) return null;
  try {
    const args = isImage
      ? ['-hide_banner', '-i', confined, '-vf', `scale=${FOCAL_W}:${FOCAL_H},format=gray`,
         '-frames:v', '1', '-f', 'rawvideo', '-']
      : ['-hide_banner',
         ...(trimStartSec > 0 ? ['-ss', String(trimStartSec)] : []),
         '-i', confined, '-t', String(Math.min(trimLenSec, 30)),
         '-vf', `fps=2,scale=${FOCAL_W}:${FOCAL_H},format=gray`,
         '-f', 'rawvideo', '-'];
    const { stdout: buf } = await execFileAsync('ffmpeg', args, {
      timeout: 45_000,
      encoding: 'buffer',
      maxBuffer: 16 * 1024 * 1024,
    });
    const size = FOCAL_W * FOCAL_H;
    const frames: Uint8Array[] = [];
    for (let off = 0; off + size <= buf.length && frames.length < 120; off += size) {
      frames.push(new Uint8Array(buf.subarray(off, off + size)));
    }
    const est = estimateFocalFromGrayFrames(frames, FOCAL_W, FOCAL_H);
    if (!est) return null;
    return { ...est, frames };
  } catch {
    return null;
  }
}

/** % of motion/edge energy inside the crop box (framing QA heuristic). */
export function framingRetainedPct(
  frames: Uint8Array[],
  crop: { x: number; y: number; width: number; height: number },
  srcW: number,
  srcH: number
): number | null {
  // Batch 86: real Uint8Array frames of exact 64x36 size, frame
  // count bounded to the focal-pass maximum (10000 accepted
  // before), crop getter-safe snapshot inside the source, and
  // corrupt input returns null — never NaN (NaN frames gave NaN
  // pct before).
  let cx: unknown; let cy: unknown; let cw: unknown; let ch: unknown;
  try {
    const c = crop as Record<string, unknown>;
    cx = c?.x; cy = c?.y; cw = c?.width; ch = c?.height;
  } catch { return null; }
  const size = FOCAL_W * FOCAL_H;
  if (!Array.isArray(frames) || frames.length === 0 || frames.length > 120
    || !frames.every((f) => f instanceof Uint8Array && f.length === size)
    || ![cx, cy, cw, ch].every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    || (cw as number) <= 0 || (ch as number) <= 0
    || !Number.isInteger(srcW) || !Number.isInteger(srcH)
    || srcW < 16 || srcH < 16 || srcW > 16_384 || srcH > 16_384
    || (cx as number) + (cw as number) > srcW
    || (cy as number) + (ch as number) > srcH) return null;
  const x0 = ((cx as number) / srcW) * FOCAL_W;
  const x1 = (((cx as number) + (cw as number)) / srcW) * FOCAL_W;
  const y0 = ((cy as number) / srcH) * FOCAL_H;
  const y1 = (((cy as number) + (ch as number)) / srcH) * FOCAL_H;
  let total = 0;
  let inside = 0;
  for (let f = 0; f < frames.length; f++) {
    const frame = frames[f];
    const prev = f > 0 ? frames[f - 1] : null;
    if (prev) {
      let motionSum = 0;
      for (let i = 0; i < size; i++) motionSum += Math.abs(frame[i] - prev[i]);
      if (motionSum / size > 28) continue; // scene-cut frame
    }
    for (let y = 1; y < FOCAL_H - 1; y++) {
      for (let x = 1; x < FOCAL_W - 1; x++) {
        const i = y * FOCAL_W + x;
        const edge =
          Math.abs(frame[i + 1] - frame[i - 1]) + Math.abs(frame[i + FOCAL_W] - frame[i - FOCAL_W]);
        const motion = prev ? Math.abs(frame[i] - prev[i]) * 2 : 0;
        const w = edge + motion;
        if (w < 24) continue;
        total += w;
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) inside += w;
      }
    }
  }
  if (total <= 0) return null;
  const pct = Math.round((inside / total) * 1000) / 10;
  return Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct : null;
}

/**
 * Reframes uploaded media to 9:16 1080x1920 with local FFmpeg:
 * scene/silence detection for cut snapping, auto focal estimate
 * (manual override kept), loudnorm audio toward -14 LUFS / TP -1,
 * still images animated with a slow zoompan when requested.
 * Honest labels throughout — no ML face tracking is claimed.
 */
export interface ReframeParams {
  creatorId: string;
  filename: string;
  mimeType: string;
  subjectXNorm: number;
  subjectYNorm: number;
  focalMode?: 'auto' | 'manual';
  trimStartSec?: number;
  trimEndSec?: number;
  animateStill?: boolean;
  stillDurationSec?: number;
}

// Batch 86: getter-safe snapshot — a throwing params/clip getter
// echoed guarantee-phone text before; corrupt input now fails
// with a generic withheld error / honest unburned note.
function snapshotReframeParams<T extends ReframeParams>(params: T): T {
  try {
    const r = params as unknown as Record<string, unknown>;
    return {
      creatorId: r?.creatorId, filename: r?.filename, mimeType: r?.mimeType,
      subjectXNorm: r?.subjectXNorm, subjectYNorm: r?.subjectYNorm,
      focalMode: r?.focalMode, trimStartSec: r?.trimStartSec,
      trimEndSec: r?.trimEndSec, animateStill: r?.animateStill,
      stillDurationSec: r?.stillDurationSec,
      base64Data: r?.base64Data, sourcePath: r?.sourcePath,
    } as unknown as T;
  } catch {
    throw new Error('Reframe parameters corrupt (withheld).');
  }
}

export async function reframeUploadedMediaTo916(params: ReframeParams & { base64Data: string }): Promise<ReframedClipRecord> {
  params = snapshotReframeParams(params);
  if (typeof params?.base64Data !== 'string'
    || params.base64Data.length > Math.ceil(MAX_UPLOAD_BYTES * 1.4) + 1024) {
    throw new Error('This file exceeds the 3 GB limit. Trim it or export a smaller copy, then upload again.');
  }
  const cleanB64 = params.base64Data.includes(',') ? params.base64Data.split(',')[1] : params.base64Data;
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length === 0) throw new Error(`"${safeDisplayFilename(params.filename)}" looks empty (0 MB). Pick the original file and try again.`);
  if (buf.length > MAX_UPLOAD_BYTES) {
    throw new Error(`This file is ${formatUploadMb(buf.length)} — the limit is 3 GB. Trim it or export a smaller copy, then upload again.`);
  }
  const videosDir = ensureSafeVideosDir(params.creatorId);
  const clipId = `reframe-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const { ext, isImage } = detectExtension(params.mimeType, params.filename);
  const safeInputPath = path.resolve(videosDir, `${clipId}-src${ext}`);
  if (!safeInputPath.startsWith(videosDir + path.sep)) throw new Error('Path confinement check failed.');
  fs.writeFileSync(safeInputPath, buf);
  return processReframedMedia(params, videosDir, clipId, safeInputPath, ext, isImage);
}

/** Reframe a file already streamed to disk by the raw upload endpoint. Consumes (deletes) the staged file. */
export async function reframeUploadedMediaFileTo916(params: ReframeParams & { sourcePath: string }): Promise<ReframedClipRecord> {
  params = snapshotReframeParams(params);
  const videosDir = ensureSafeVideosDir(params.creatorId);
  // Batch 86: realpath confinement — a symlink staged inside
  // videosDir pointing outside is refused, not followed.
  const confined = typeof params.sourcePath === 'string'
    ? confinedStagedPath(params.sourcePath, { maxBytes: MAX_UPLOAD_BYTES }) : null;
  const safeInputPath = confined ?? '';
  if (!confined || !safeInputPath.startsWith(videosDir + path.sep)) {
    throw new Error('Uploaded file was not found on the server. Upload it again.');
  }
  const size = fs.statSync(safeInputPath).size;
  if (size === 0) { fs.rmSync(safeInputPath, { force: true }); throw new Error(`"${safeDisplayFilename(params.filename)}" looks empty (0 MB). Pick the original file and try again.`); }
  if (size > MAX_UPLOAD_BYTES) {
    fs.rmSync(safeInputPath, { force: true });
    throw new Error(`This file is ${formatUploadMb(size)} — the limit is 3 GB. Trim it or export a smaller copy, then upload again.`);
  }
  const clipId = `reframe-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const { ext, isImage } = detectExtension(params.mimeType, params.filename);
  return processReframedMedia(params, videosDir, clipId, safeInputPath, ext, isImage);
}

async function processReframedMedia(
  params: ReframeParams,
  videosDir: string,
  clipId: string,
  safeInputPath: string,
  ext: string,
  isImage: boolean
): Promise<ReframedClipRecord> {
  const { creatorId, filename } = params;
  try {
    let probed: Awaited<ReturnType<typeof probeMedia>>;
    try {
      probed = await probeMedia(safeInputPath);
    } catch {
      throw new Error(
        `ProofCut could not read "${safeDisplayFilename(filename)}". The file may be damaged, or use a codec FFmpeg cannot decode. Export it as MP4 (H.264) or JPG and upload again.`
      );
    }
    const trimStart =
      !isImage && params.trimStartSec != null && Number.isFinite(params.trimStartSec)
      && params.trimStartSec > 0 && params.trimStartSec <= 86_400
        ? params.trimStartSec
        : 0;
    const trimLen =
      !isImage &&
      params.trimEndSec != null &&
      Number.isFinite(params.trimEndSec) &&
      params.trimEndSec > trimStart && params.trimEndSec <= 86_400 + 30
        ? Math.min(params.trimEndSec - trimStart, 30)
        : 30;
    if (!isImage && probed.durationSec != null && trimStart >= probed.durationSec) {
      throw new Error(
        `Segment starts at ${trimStart}s but the supplied file is only ${probed.durationSec}s long.`
      );
    }
    const outputDurationSec = isImage
      ? params.animateStill
        ? Math.min(Math.max(
            Number.isFinite(params.stillDurationSec) ? (params.stillDurationSec as number) : 24, 4), 30)
        : undefined
      : Math.round(
          Math.min(trimLen, Math.max(0.5, (probed.durationSec ?? trimLen) - trimStart)) * 10
        ) / 10;

    // Independent analysis passes in parallel (each is its own ffmpeg
    // decode; none depends on another). Shot cuts and silence starts are
    // kept separate — silence is not a shot cut and must not be labelled
    // as one downstream.
    const focalMode = params.focalMode ?? 'auto';
    const [estimate, detectedCuts, silenceStarts, measured, beats] = await Promise.all([
      estimateSubjectFocal(safeInputPath, isImage, trimStart, trimLen),
      isImage ? Promise.resolve<number[]>([]) : detectShotCuts(safeInputPath, trimStart, trimLen),
      !isImage && probed.hasAudio
        ? detectSilenceStarts(safeInputPath, trimStart, trimLen)
        : Promise.resolve<number[]>([]),
      !isImage && probed.hasAudio
        ? measureLoudness(safeInputPath, trimStart, trimLen)
        : Promise.resolve<LoudnormMeasurement | null>(null),
      !isImage && probed.hasAudio
        ? detectBeats(safeInputPath, trimStart, trimLen)
        : Promise.resolve({ beatTimestampsSec: [] as number[], bpm: null as number | null }),
    ]);
    let cx = Math.max(0, Math.min(1, Number.isFinite(params.subjectXNorm) ? params.subjectXNorm : 0.5));
    let cy = Math.max(0, Math.min(1, Number.isFinite(params.subjectYNorm) ? params.subjectYNorm : 0.5));
    let trackingMode: ReframedClipRecord['trackingMode'] = 'manual_focal_point_ffmpeg';
    if (focalMode === 'auto' && estimate && estimate.confidence >= 0.08) {
      cx = estimate.xNorm;
      cy = estimate.yNorm;
      trackingMode = 'auto_focal_estimate_ffmpeg';
    }
    const crop = computeReframeCropBox(probed.width, probed.height, cx, cy);
    const retained = estimate
      ? framingRetainedPct(estimate.frames, crop, probed.width, probed.height)
      : null;

    const animateStill = isImage && Boolean(params.animateStill);
    const outputExt = isImage && !animateStill ? '.png' : '.mp4';
    const outputFilename = `${clipId}-9x16${outputExt}`;
    const safeOutputPath = path.resolve(videosDir, outputFilename);
    if (!safeOutputPath.startsWith(videosDir + path.sep)) {
      throw new Error('Output path confinement check failed.');
    }

    if (![crop.width, crop.height, crop.x, crop.y]
      .every((v) => Number.isInteger(v) && v >= 0 && v <= 16384)
      || crop.width === 0 || crop.height === 0) {
      throw new Error('Reframe crop geometry is corrupt (withheld).');
    }
    const cropScale = `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y},scale=${EXPORT_WIDTH}:${EXPORT_HEIGHT}:flags=lanczos`;
    let loudnessNote: string;
    if (isImage && !animateStill) {
      await runFfmpegEncode(['-y', '-i', safeInputPath, '-vf', cropScale, '-frames:v', '1', safeOutputPath], 30_000);
      loudnessNote = 'Still image export; no audio track.';
    } else if (animateStill) {
      const dur = outputDurationSec ?? 24;
      const frames = Math.round(dur * 24);
      // Slow push-in zoompan over the reframed still (free/local).
      const vf = `${cropScale},zoompan=z='min(1+0.0012*on,1.18)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${EXPORT_WIDTH}x${EXPORT_HEIGHT}:fps=24,format=yuv420p`;
      await runFfmpegEncode(
        ['-y', '-loop', '1', '-i', safeInputPath, '-vf', vf, '-t', String(dur),
         '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
         '-an', '-movflags', '+faststart', safeOutputPath],
        90_000);
      loudnessNote = 'Animated still (slow zoom); no audio track added, no music licence claimed.';
    } else {
      // Two-pass measured loudnorm (measured in the parallel pass above);
      // single-pass (labelled) only as fallback.
      // Pin audio to the actual clip length, not the 30s trim cap —
      // apad to the cap would pad a 10s clip with 20s of silence.
      const audioLenSec = outputDurationSec ?? trimLen;
      const audioFilter = measured
        ? buildTwoPassLoudnormFilter(measured, audioLenSec)
        : buildSinglePassLoudnormFilter(audioLenSec);
      const audioArgs = probed.hasAudio
        ? ['-af', audioFilter, '-c:a', 'aac', '-b:a', '160k', '-ar', '48000']
        : ['-an'];
      try {
        await runFfmpegEncode(
          ['-y',
           ...(trimStart > 0 ? ['-ss', String(trimStart)] : []),
           '-i', safeInputPath,
           '-t', String(trimLen),
           '-vf', cropScale,
           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
           '-pix_fmt', 'yuv420p',
           ...audioArgs,
           '-movflags', '+faststart', safeOutputPath],
          90_000);
        loudnessNote = !probed.hasAudio
          ? 'Source had no audio track; export is silent, no music added.'
          : measured
            ? `Audio measured at ${measured.inputI.toFixed(1)} LUFS / ${measured.inputTp.toFixed(1)} dBTP, two-pass loudnorm to -14 LUFS / -1 dBTP at 48 kHz.`
            : 'Audio loudness-normalised toward -14 LUFS, true peak -1 dBTP (ffmpeg loudnorm, single pass — source was not measurable, e.g. near-silence).';
      } catch (err) {
        // Fall back to unlevelled audio ONLY for a loudnorm-specific
        // failure (missing filter / init error). Crop/codec/timeout
        // errors must surface, not be masked by a second full encode.
        if (!isLoudnormFailure(err)) {
          throw new Error(
            `ProofCut could not render "${safeDisplayFilename(filename)}". The file may use a codec FFmpeg cannot decode. Export it as MP4 (H.264) and upload again.`
          );
        }
        await runFfmpegEncode(
          ['-y',
           ...(trimStart > 0 ? ['-ss', String(trimStart)] : []),
           '-i', safeInputPath,
           '-t', String(trimLen),
           '-vf', cropScale,
           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
           '-pix_fmt', 'yuv420p',
           ...(probed.hasAudio ? ['-c:a', 'aac', '-b:a', '160k', '-ar', '48000'] : ['-an']),
           '-movflags', '+faststart', safeOutputPath],
          90_000);
        loudnessNote = 'loudnorm unavailable in this FFmpeg build; original audio kept unlevelled.';
      }
    }

    let exportQaNote: string | undefined;
    // Measured export QA: probe what was actually written instead of
    // trusting the filtergraph. A wrong-size or truncated export fails
    // loudly here rather than reaching approval/download.
    {
      let out: Awaited<ReturnType<typeof probeMedia>>;
      try {
        out = await probeMedia(safeOutputPath);
      } catch {
        throw new Error('Export QA failed: the rendered file could not be read back. Try again; if it repeats, export the source as MP4 (H.264) first.');
      }
      if (out.width !== EXPORT_WIDTH || out.height !== EXPORT_HEIGHT) {
        throw new Error(`Export QA failed: rendered ${out.width}x${out.height}, expected ${EXPORT_WIDTH}x${EXPORT_HEIGHT}.`);
      }
      if (!isImage || animateStill) {
        const expected = outputDurationSec ?? trimLen;
        if (out.durationSec == null || Math.abs(out.durationSec - expected) > 0.6) {
          throw new Error(`Export QA failed: rendered duration ${out.durationSec ?? 'unknown'}s, expected about ${expected}s.`);
        }
        if (!isImage && probed.hasAudio && !out.hasAudio) {
          throw new Error('Export QA failed: source audio was lost in the render.');
        }
        if (!isImage && probed.hasAudio && out.hasAudio) {
          const outLoud = await measureLoudness(safeOutputPath, 0, Math.min(trimLen, 30));
          if (outLoud) {
            loudnessNote += ` Export measured at ${outLoud.inputI.toFixed(1)} LUFS / ${outLoud.inputTp.toFixed(1)} dBTP.`;
          }
        }
        // Black/freeze QA (warnings, not hard failures — both can be
        // intentional). One decode pass, both detectors chained.
        const bfOut = await runFfmpeg(
          [
            '-hide_banner', '-i', safeOutputPath,
            '-vf', 'blackdetect=d=0.5:pix_th=0.10,freezedetect=n=-60dB:d=2',
            '-an', '-f', 'null', '-',
          ],
          60_000
        );
        const bf = assessBlackFreeze({
          black: parseBlackDetectOutput(bfOut),
          freeze: parseFreezeDetectOutput(bfOut),
          totalDurationSec: expected,
          expectFreeze: animateStill,
        });
        if (bf.warnings.length > 0) exportQaNote = bf.warnings.join(' ');
      }
    }

    fs.rmSync(safeInputPath, { force: true });
    const safeDisplayName = safeDisplayFilename(filename, ext);
    const focalNote =
      trackingMode === 'auto_focal_estimate_ffmpeg'
        ? `subject centre auto-estimated from motion/detail (${Math.round(cx * 100)}% X, ${Math.round(cy * 100)}% Y, confidence ${estimate?.confidence ?? 0}) — heuristic, not ML face tracking; adjust sliders and rebuild if wrong`
        : `manual focal point (${Math.round(cx * 100)}% X, ${Math.round(cy * 100)}% Y)`;

    return {
      id: clipId,
      sourceFilename: safeDisplayName,
      outputFilename,
      mediaUrl: `/api/creators/${creatorId}/videos/${outputFilename}`,
      mimeType: isImage && !animateStill ? 'image/png' : 'video/mp4',
      sourceWidth: probed.width,
      sourceHeight: probed.height,
      outputWidth: EXPORT_WIDTH,
      outputHeight: EXPORT_HEIGHT,
      subjectXNorm: Number(cx.toFixed(3)),
      subjectYNorm: Number(cy.toFixed(3)),
      trackingMode,
      trackingHonestNote: `FFmpeg 9:16 crop (${crop.width}x${crop.height} at x=${crop.x}, y=${crop.y} -> ${EXPORT_WIDTH}x${EXPORT_HEIGHT}) centred on ${focalNote}.`,
      durationSec: outputDurationSec,
      sourceDurationSec: probed.durationSec,
      sourceTrimNote:
        !isImage && probed.durationSec != null && probed.durationSec > (outputDurationSec ?? 0) + 0.2
          ? `Your video is ${probed.durationSec}s; this reel uses ${trimStart > 0 ? `the part from ${trimStart}s, ` : 'the first '}${outputDurationSec}s (reels are capped at 30s here). Pick a different start time to use another part.`
          : undefined,
      detectedCutsSec: detectedCuts,
      silenceStartsSec: silenceStarts,
      beatTimestampsSec: beats.beatTimestampsSec,
      detectedBpm: beats.bpm ?? undefined,
      exportQaNote,
      sceneDetectMode: isImage
        ? 'still_image'
        : detectedCuts.length > 0
          ? 'ffmpeg_scene_detect'
          : 'pacing_grid_fallback',
      focalConfidence: estimate?.confidence,
      framingRetainedPct: retained ?? undefined,
      loudnessNote,
      captionsBurned: false,
      captionBurnNote: 'Captions not burned yet at reframe stage.',
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    fs.rmSync(safeInputPath, { force: true });
    throw err;
  }
}

/**
 * Burn scene captions into the exported MP4 with
 * the ffmpeg ASS renderer (libass). Mutates the clip record's burn
 * flags; failure is honest (captionsBurned stays false with a note),
 * never fatal to the draft.
 */
export async function burnCaptionsIntoClip(
  creatorId: string,
  clip: ReframedClipRecord,
  scenes: AssSceneCaption[]
): Promise<ReframedClipRecord> {
  let clipIdRaw: unknown; let clipMime: unknown; let clipOut: unknown; let clipDur: unknown;
  try {
    const c = clip as unknown as Record<string, unknown>;
    clipIdRaw = c?.id; clipMime = c?.mimeType;
    clipOut = c?.outputFilename; clipDur = c?.durationSec;
  } catch {
    try {
      clip.captionsBurned = false;
      clip.captionBurnNote = 'Caption burn-in refused: clip record is corrupt (withheld); captions remain preview overlay.';
    } catch { /* corrupt record: return as-is, nothing burned */ }
    return clip;
  }
  if (clipMime !== 'video/mp4') {
    clip.captionsBurned = false;
    clip.captionBurnNote = 'Still-image export; captions remain preview overlay.';
    return clip;
  }
  const videosDir = ensureSafeVideosDir(creatorId);
  // Batch 82: clip id joins file names AND the ass= filtergraph —
  // slug shape only, every derived path confined to videosDir.
  if (typeof clipIdRaw !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(clipIdRaw)
    || !Array.isArray(scenes) || scenes.length > 200
    || (clipDur !== undefined
      && (typeof clipDur !== 'number' || !Number.isFinite(clipDur) || clipDur <= 0 || clipDur > 3600))) {
    clip.captionsBurned = false;
    clip.captionBurnNote = 'Caption burn-in refused: clip record is corrupt (withheld); captions remain preview overlay.';
    return clip;
  }
  const inputPath = path.resolve(videosDir, typeof clipOut === 'string' ? clipOut : '');
  if (!inputPath.startsWith(videosDir + path.sep) || !fs.existsSync(inputPath)) {
    clip.captionsBurned = false;
    clip.captionBurnNote = 'Export file not found for caption burn-in.';
    return clip;
  }
  const cleanName = `${clipIdRaw}-clean.mp4`;
  const cleanPath = path.resolve(videosDir, cleanName);
  if (!cleanPath.startsWith(videosDir + path.sep)) {
    clip.captionsBurned = false;
    clip.captionBurnNote = 'Caption burn-in refused: path confinement check failed.';
    return clip;
  }
  if (!fs.existsSync(cleanPath)) fs.copyFileSync(inputPath, cleanPath);
  const assName = `${clipIdRaw}-captions.ass`;
  const assPath = path.resolve(videosDir, assName);
  const tmpOut = path.resolve(videosDir, `${clipIdRaw}-burned.mp4`);
  try {
    const total = (clipDur as number | undefined) ?? scenes[scenes.length - 1]?.endSec ?? 30;
    fs.writeFileSync(
      assPath,
      buildAssCaptions({ scenes, totalDurationSec: total })
    );
    // Run with cwd=videosDir so the ass filter path needs no escaping.
    await runFfmpegEncode(
      ['-y', '-i', cleanName,
       '-vf', `ass=${assName}`,
       '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
       '-c:a', 'copy', '-movflags', '+faststart', path.basename(tmpOut)],
      90_000,
      videosDir
    );
    // QA the burned file before it replaces the clean export.
    const burned = await probeMedia(tmpOut);
    if (burned.width !== EXPORT_WIDTH || burned.height !== EXPORT_HEIGHT) {
      throw new Error(`burned export is ${burned.width}x${burned.height}`);
    }
    fs.renameSync(tmpOut, inputPath);
    clip.captionsBurned = true;
    clip.captionBurnNote =
      'Captions burned into the exported file (ASS render, safe-zone margins).';
  } catch {
    fs.rmSync(tmpOut, { force: true });
    clip.captionsBurned = false;
    clip.captionBurnNote =
      'Caption burn-in unavailable in this FFmpeg build (ASS renderer failed); captions remain preview overlay.';
  } finally {
    fs.rmSync(assPath, { force: true });
  }
  return clip;
}
