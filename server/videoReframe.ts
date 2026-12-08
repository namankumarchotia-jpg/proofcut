import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { computeReframeCropBox } from '../src/lib/desktopFeatures';
import type { ReframedClipRecord } from '../src/types/studio';

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'creators');
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB local preview cap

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

function probeMediaDimensions(filePath: string): {
  width: number;
  height: number;
  durationSec?: number;
} {
  const raw = execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height:format=duration',
      '-of',
      'json',
      filePath,
    ],
    { encoding: 'utf8', timeout: 10_000, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  const parsed = JSON.parse(raw) as {
    streams?: Array<{ width?: number; height?: number }>;
    format?: { duration?: string };
  };
  const stream = parsed.streams?.[0];
  const width = Number(stream?.width || 0);
  const height = Number(stream?.height || 0);
  const dur = Number(parsed.format?.duration || 0);
  if (width < 16 || height < 16) {
    throw new Error('Could not read valid video/image dimensions via ffprobe.');
  }
  return {
    width,
    height,
    durationSec: Number.isFinite(dur) && dur > 0 ? Math.round(dur * 10) / 10 : undefined,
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

/**
 * Reframes a creator-uploaded horizontal/square video or image to 9:16 (540x960)
 * using local FFmpeg 4.4.2 with a creator-controlled focal point (subjectXNorm, subjectYNorm).
 * Honestly reports manual focal-point tracking — never claims ML face detection that did not run.
 */
export function reframeUploadedMediaTo916(params: {
  creatorId: string;
  filename: string;
  mimeType: string;
  base64Data: string;
  subjectXNorm: number;
  subjectYNorm: number;
  /** Optional segment trim (agency clip picker): cut this moment out
   * of the supplied file before reframing. Video only. */
  trimStartSec?: number;
  trimEndSec?: number;
}): ReframedClipRecord {
  const { creatorId, filename, mimeType, base64Data, subjectXNorm, subjectYNorm } = params;
  const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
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
    const probed = probeMediaDimensions(safeInputPath);
    const cx = Math.max(0, Math.min(1, Number.isFinite(subjectXNorm) ? subjectXNorm : 0.5));
    const cy = Math.max(0, Math.min(1, Number.isFinite(subjectYNorm) ? subjectYNorm : 0.5));
    const crop = computeReframeCropBox(probed.width, probed.height, cx, cy);

    const outputExt = isImage ? '.png' : '.mp4';
    const outputFilename = `${clipId}-9x16${outputExt}`;
    const safeOutputPath = path.resolve(videosDir, outputFilename);
    if (!safeOutputPath.startsWith(videosDir + path.sep)) {
      throw new Error('Output path confinement check failed.');
    }

    const vfExpr = `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y},scale=540:960:flags=lanczos`;

    if (isImage) {
      execFileSync(
        'ffmpeg',
        ['-y', '-i', safeInputPath, '-vf', vfExpr, '-frames:v', '1', safeOutputPath],
        { timeout: 20_000, stdio: ['ignore', 'pipe', 'pipe'] }
      );
    } else {
      const trimStart =
        params.trimStartSec != null && Number.isFinite(params.trimStartSec) && params.trimStartSec > 0
          ? params.trimStartSec
          : 0;
      const trimLen =
        params.trimEndSec != null &&
        Number.isFinite(params.trimEndSec) &&
        params.trimEndSec > trimStart
          ? Math.min(params.trimEndSec - trimStart, 30)
          : 30;
      if (probed.durationSec != null && trimStart >= probed.durationSec) {
        throw new Error(
          `Segment starts at ${trimStart}s but the supplied file is only ${probed.durationSec}s long.`
        );
      }
      execFileSync(
        'ffmpeg',
        [
          '-y',
          ...(trimStart > 0 ? ['-ss', String(trimStart)] : []),
          '-i',
          safeInputPath,
          '-t',
          String(trimLen),
          '-vf',
          vfExpr,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '24',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-movflags',
          '+faststart',
          safeOutputPath,
        ],
        { timeout: 45_000, stdio: ['ignore', 'pipe', 'pipe'] }
      );
    }

    // Remove temporary raw input to keep local disk clean
    fs.rmSync(safeInputPath, { force: true });

    const safeDisplayName = path.basename(filename || `upload${ext}`).slice(0, 80);

    return {
      id: clipId,
      sourceFilename: safeDisplayName,
      outputFilename,
      mediaUrl: `/api/creators/${creatorId}/videos/${outputFilename}`,
      mimeType: isImage ? 'image/png' : 'video/mp4',
      sourceWidth: probed.width,
      sourceHeight: probed.height,
      outputWidth: 540,
      outputHeight: 960,
      subjectXNorm: Number(cx.toFixed(3)),
      subjectYNorm: Number(cy.toFixed(3)),
      trackingMode: 'manual_focal_point_ffmpeg',
      trackingHonestNote: `FFmpeg 9:16 crop (${crop.width}x${crop.height} at x=${crop.x}, y=${crop.y} -> 540x960) centered on your manual focal point (${Math.round(cx * 100)}% X, ${Math.round(cy * 100)}% Y). Automated ML face detection is not installed in this preview — subject position is creator-controlled.`,
      durationSec:
        !isImage &&
        params.trimEndSec != null &&
        Number.isFinite(params.trimEndSec) &&
        params.trimEndSec > (params.trimStartSec ?? 0)
          ? Math.round(
              Math.min(
                params.trimEndSec - (params.trimStartSec ?? 0),
                probed.durationSec ?? params.trimEndSec - (params.trimStartSec ?? 0),
                30
              ) * 10
            ) / 10
          : probed.durationSec,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    fs.rmSync(safeInputPath, { force: true });
    throw err;
  }
}
