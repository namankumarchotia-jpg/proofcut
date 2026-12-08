import fs from 'fs';
import path from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { computeReframeCropBox } from '../src/lib/desktopFeatures';
import {
  buildAssCaptions,
  estimateFocalFromGrayFrames,
  parseSceneDetectOutput,
  type AssSceneCaption,
} from '../src/lib/qualityPipeline';
import type { ReframedClipRecord } from '../src/types/studio';

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB local preview cap
export const EXPORT_WIDTH = 1080;
export const EXPORT_HEIGHT = 1920;

function ensureSafeVideosDir(creatorId: string): string {
  const dir = path.resolve(DATA_ROOT, creatorId, 'videos');
  if (!dir.startsWith(DATA_ROOT + path.sep)) {
    throw new Error('Invalid creator directory path.');
  }
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function probeMedia(filePath: string): {
  width: number;
  height: number;
  durationSec?: number;
  hasAudio: boolean;
} {
  const raw = execFileSync(
    'ffprobe',
    [
      '-v', 'error',
      '-show_entries', 'stream=codec_type,width,height:format=duration',
      '-of', 'json',
      filePath,
    ],
    { encoding: 'utf8', timeout: 10_000, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  const parsed = JSON.parse(raw) as {
    streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
    format?: { duration?: string };
  };
  const video = parsed.streams?.find((s) => s.codec_type === 'video') ?? parsed.streams?.[0];
  const width = Number(video?.width || 0);
  const height = Number(video?.height || 0);
  const dur = Number(parsed.format?.duration || 0);
  if (width < 16 || height < 16) {
    throw new Error('Could not read valid video/image dimensions via ffprobe.');
  }
  return {
    width,
    height,
    durationSec: Number.isFinite(dur) && dur > 0 ? Math.round(dur * 10) / 10 : undefined,
    hasAudio: Boolean(parsed.streams?.some((s) => s.codec_type === 'audio')),
  };
}

function detectExtension(mimeType: string, filename: string): { ext: string; isImage: boolean } {
  const mt = mimeType.toLowerCase();
  const fn = filename.toLowerCase();
  if (mt.includes('png') || fn.endsWith('.png')) return { ext: '.png', isImage: true };
  if (mt.includes('jpeg') || mt.includes('jpg') || fn.endsWith('.jpg') || fn.endsWith('.jpeg')) {
    return { ext: '.jpg', isImage: true };
  }
  if (mt.includes('webp') || fn.endsWith('.webp')) return { ext: '.webp', isImage: true };
  if (mt.includes('webm') || fn.endsWith('.webm')) return { ext: '.webm', isImage: false };
  if (mt.includes('quicktime') || fn.endsWith('.mov')) return { ext: '.mov', isImage: false };
  return { ext: '.mp4', isImage: false };
}

function runFfmpeg(args: string[], timeoutMs: number): string {
  // Analysis passes write findings to stderr even on success.
  const res = spawnSync('ffmpeg', args, {
    timeout: timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
  });
  return `${res.stdout?.toString() ?? ''}\n${res.stderr?.toString() ?? ''}`;
}

/**
 * Detect shot cuts + silence starts in the (trimmed) source with free
 * local ffmpeg. Returns cut times relative to the trimmed output.
 * Failure is non-fatal: empty list -> pacing-grid fallback, labelled.
 */
export function detectShotCuts(
  filePath: string,
  trimStartSec: number,
  trimLenSec: number
): number[] {
  const out = runFfmpeg(
    [
      '-hide_banner',
      ...(trimStartSec > 0 ? ['-ss', String(trimStartSec)] : []),
      '-i', filePath,
      '-t', String(trimLenSec),
      '-vf', "select='gt(scene,0.3)',showinfo",
      '-an', '-f', 'null', '-',
    ],
    60_000
  );
  return parseSceneDetectOutput(out).filter((t) => t < trimLenSec - 0.2);
}

export function detectSilenceStarts(
  filePath: string,
  trimStartSec: number,
  trimLenSec: number
): number[] {
  const out = runFfmpeg(
    [
      '-hide_banner',
      ...(trimStartSec > 0 ? ['-ss', String(trimStartSec)] : []),
      '-i', filePath,
      '-t', String(trimLenSec),
      '-af', 'silencedetect=noise=-35dB:d=0.35',
      '-vn', '-f', 'null', '-',
    ],
    60_000
  );
  const starts: number[] = [];
  const re = /silence_start:\s*([0-9.]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(out)) !== null) {
    const t = Number(m[1]);
    if (Number.isFinite(t) && t > 0.2 && t < trimLenSec - 0.2) {
      starts.push(Math.round(t * 100) / 100);
    }
  }
  return starts;
}

const FOCAL_W = 64;
const FOCAL_H = 36;

/** Extract tiny grayscale frames and estimate subject centre + framing. */
export function estimateSubjectFocal(
  filePath: string,
  isImage: boolean,
  trimStartSec: number,
  trimLenSec: number
): { xNorm: number; yNorm: number; confidence: number; frames: Uint8Array[] } | null {
  try {
    const args = isImage
      ? ['-hide_banner', '-i', filePath, '-vf', `scale=${FOCAL_W}:${FOCAL_H},format=gray`,
         '-frames:v', '1', '-f', 'rawvideo', '-']
      : ['-hide_banner',
         ...(trimStartSec > 0 ? ['-ss', String(trimStartSec)] : []),
         '-i', filePath, '-t', String(Math.min(trimLenSec, 30)),
         '-vf', `fps=2,scale=${FOCAL_W}:${FOCAL_H},format=gray`,
         '-f', 'rawvideo', '-'];
    const buf = execFileSync('ffmpeg', args, {
      timeout: 45_000,
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 16 * 1024 * 1024,
    });
    const size = FOCAL_W * FOCAL_H;
    const frames: Uint8Array[] = [];
    for (let off = 0; off + size <= buf.length; off += size) {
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
  if (frames.length === 0) return null;
  const size = FOCAL_W * FOCAL_H;
  const x0 = (crop.x / srcW) * FOCAL_W;
  const x1 = ((crop.x + crop.width) / srcW) * FOCAL_W;
  const y0 = (crop.y / srcH) * FOCAL_H;
  const y1 = ((crop.y + crop.height) / srcH) * FOCAL_H;
  let total = 0;
  let inside = 0;
  for (let f = 0; f < frames.length; f++) {
    const frame = frames[f];
    if (frame.length < size) continue;
    const prev = f > 0 && frames[f - 1].length >= size ? frames[f - 1] : null;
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
  return Math.round((inside / total) * 1000) / 10;
}

/**
 * Reframes uploaded media to 9:16 1080x1920 with local FFmpeg:
 * scene/silence detection for cut snapping, auto focal estimate
 * (manual override kept), loudnorm audio toward -14 LUFS / TP -1,
 * still images animated with a slow zoompan when requested.
 * Honest labels throughout — no ML face tracking is claimed.
 */
export function reframeUploadedMediaTo916(params: {
  creatorId: string;
  filename: string;
  mimeType: string;
  base64Data: string;
  subjectXNorm: number;
  subjectYNorm: number;
  /** 'auto' (default) estimates subject centre; 'manual' uses sliders. */
  focalMode?: 'auto' | 'manual';
  trimStartSec?: number;
  trimEndSec?: number;
  /** Still image -> slow-zoom video instead of a static PNG. */
  animateStill?: boolean;
  stillDurationSec?: number;
}): ReframedClipRecord {
  const { creatorId, filename, mimeType, base64Data } = params;
  const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length === 0) throw new Error('Uploaded file is empty.');
  if (buf.length > MAX_UPLOAD_BYTES) {
    throw new Error(`File is too large (${(buf.length / (1024 * 1024)).toFixed(1)} MB). Max local preview upload is 12 MB.`);
  }

  const videosDir = ensureSafeVideosDir(creatorId);
  const clipId = `reframe-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const { ext, isImage } = detectExtension(mimeType, filename);
  const safeInputPath = path.resolve(videosDir, `${clipId}-src${ext}`);
  if (!safeInputPath.startsWith(videosDir + path.sep)) {
    throw new Error('Path confinement check failed.');
  }
  fs.writeFileSync(safeInputPath, buf);

  try {
    const probed = probeMedia(safeInputPath);
    const trimStart =
      !isImage && params.trimStartSec != null && Number.isFinite(params.trimStartSec) && params.trimStartSec > 0
        ? params.trimStartSec
        : 0;
    const trimLen =
      !isImage &&
      params.trimEndSec != null &&
      Number.isFinite(params.trimEndSec) &&
      params.trimEndSec > trimStart
        ? Math.min(params.trimEndSec - trimStart, 30)
        : 30;
    if (!isImage && probed.durationSec != null && trimStart >= probed.durationSec) {
      throw new Error(
        `Segment starts at ${trimStart}s but the supplied file is only ${probed.durationSec}s long.`
      );
    }
    const outputDurationSec = isImage
      ? params.animateStill
        ? Math.min(Math.max(params.stillDurationSec ?? 24, 4), 30)
        : undefined
      : Math.round(
          Math.min(trimLen, Math.max(0.5, (probed.durationSec ?? trimLen) - trimStart)) * 10
        ) / 10;

    // Auto focal estimate (motion/detail centroid) unless manual.
    const focalMode = params.focalMode ?? 'auto';
    const estimate = estimateSubjectFocal(safeInputPath, isImage, trimStart, trimLen);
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

    // Shot + silence detection for cut snapping (video only).
    let detectedCuts: number[] = [];
    if (!isImage) {
      const shots = detectShotCuts(safeInputPath, trimStart, trimLen);
      const silences = probed.hasAudio ? detectSilenceStarts(safeInputPath, trimStart, trimLen) : [];
      detectedCuts = [...new Set([...shots, ...silences])].sort((a, b) => a - b);
    }

    const animateStill = isImage && Boolean(params.animateStill);
    const outputExt = isImage && !animateStill ? '.png' : '.mp4';
    const outputFilename = `${clipId}-9x16${outputExt}`;
    const safeOutputPath = path.resolve(videosDir, outputFilename);
    if (!safeOutputPath.startsWith(videosDir + path.sep)) {
      throw new Error('Output path confinement check failed.');
    }

    const cropScale = `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y},scale=${EXPORT_WIDTH}:${EXPORT_HEIGHT}:flags=lanczos`;
    let loudnessNote: string;
    if (isImage && !animateStill) {
      execFileSync('ffmpeg', ['-y', '-i', safeInputPath, '-vf', cropScale, '-frames:v', '1', safeOutputPath],
        { timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] });
      loudnessNote = 'Still image export; no audio track.';
    } else if (animateStill) {
      const dur = outputDurationSec ?? 24;
      const frames = Math.round(dur * 24);
      // Slow push-in zoompan over the reframed still (free/local).
      const vf = `${cropScale},zoompan=z='min(1+0.0012*on,1.18)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${EXPORT_WIDTH}x${EXPORT_HEIGHT}:fps=24,format=yuv420p`;
      execFileSync('ffmpeg',
        ['-y', '-loop', '1', '-i', safeInputPath, '-vf', vf, '-t', String(dur),
         '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
         '-an', '-movflags', '+faststart', safeOutputPath],
        { timeout: 90_000, stdio: ['ignore', 'pipe', 'pipe'] });
      loudnessNote = 'Animated still (slow zoom); no audio track added, no music licence claimed.';
    } else {
      const audioArgs = probed.hasAudio
        ? ['-af', 'loudnorm=I=-14:TP=-1:LRA=11', '-c:a', 'aac', '-b:a', '160k']
        : ['-an'];
      try {
        execFileSync('ffmpeg',
          ['-y',
           ...(trimStart > 0 ? ['-ss', String(trimStart)] : []),
           '-i', safeInputPath,
           '-t', String(trimLen),
           '-vf', cropScale,
           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
           '-pix_fmt', 'yuv420p',
           ...audioArgs,
           '-movflags', '+faststart', safeOutputPath],
          { timeout: 90_000, stdio: ['ignore', 'pipe', 'pipe'] });
        loudnessNote = probed.hasAudio
          ? 'Audio loudness-normalised toward -14 LUFS, true peak -1 dBTP (ffmpeg loudnorm, single pass).'
          : 'Source had no audio track; export is silent, no music added.';
      } catch {
        // loudnorm unavailable on this ffmpeg build: keep original audio.
        execFileSync('ffmpeg',
          ['-y',
           ...(trimStart > 0 ? ['-ss', String(trimStart)] : []),
           '-i', safeInputPath,
           '-t', String(trimLen),
           '-vf', cropScale,
           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
           '-pix_fmt', 'yuv420p',
           ...(probed.hasAudio ? ['-c:a', 'aac', '-b:a', '160k'] : ['-an']),
           '-movflags', '+faststart', safeOutputPath],
          { timeout: 90_000, stdio: ['ignore', 'pipe', 'pipe'] });
        loudnessNote = 'loudnorm unavailable in this FFmpeg build; original audio kept unlevelled.';
      }
    }

    fs.rmSync(safeInputPath, { force: true });
    const safeDisplayName = path.basename(filename || `upload${ext}`).slice(0, 80);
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
      detectedCutsSec: detectedCuts,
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
 * Burn scene captions + small-font credit into the exported MP4 with
 * the ffmpeg ASS renderer (libass). Mutates the clip record's burn
 * flags; failure is honest (captionsBurned stays false with a note),
 * never fatal to the draft.
 */
export function burnCaptionsIntoClip(
  creatorId: string,
  clip: ReframedClipRecord,
  scenes: AssSceneCaption[],
  creditOverlayText?: string | null
): ReframedClipRecord {
  if (clip.mimeType !== 'video/mp4') {
    clip.captionsBurned = false;
    clip.captionBurnNote = 'Still-image export; captions remain preview overlay.';
    return clip;
  }
  const videosDir = ensureSafeVideosDir(creatorId);
  const inputPath = path.resolve(videosDir, clip.outputFilename);
  if (!inputPath.startsWith(videosDir + path.sep) || !fs.existsSync(inputPath)) {
    clip.captionsBurned = false;
    clip.captionBurnNote = 'Export file not found for caption burn-in.';
    return clip;
  }
  const cleanName = `${clip.id}-clean.mp4`;
  const cleanPath = path.resolve(videosDir, cleanName);
  if (!fs.existsSync(cleanPath)) fs.copyFileSync(inputPath, cleanPath);
  const assName = `${clip.id}-captions.ass`;
  const assPath = path.resolve(videosDir, assName);
  const tmpOut = path.resolve(videosDir, `${clip.id}-burned.mp4`);
  try {
    const total = clip.durationSec ?? scenes[scenes.length - 1]?.endSec ?? 30;
    fs.writeFileSync(
      assPath,
      buildAssCaptions({ scenes, creditOverlayText, totalDurationSec: total })
    );
    // Run with cwd=videosDir so the ass filter path needs no escaping.
    execFileSync(
      'ffmpeg',
      ['-y', '-i', cleanName,
       '-vf', `ass=${assName}`,
       '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
       '-c:a', 'copy', '-movflags', '+faststart', path.basename(tmpOut)],
      { cwd: videosDir, timeout: 90_000, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    fs.renameSync(tmpOut, inputPath);
    clip.captionsBurned = true;
    clip.captionBurnNote =
      'Captions and credit burned into the exported file (ASS render, safe-zone margins).';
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
