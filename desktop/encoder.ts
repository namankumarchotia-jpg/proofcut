/**
 * GPU/CPU H.264 encoder selection for the desktop app (pure logic).
 * Hardware encoders are preferred for export speed; libx264 is the
 * always-available fallback. Presence in `ffmpeg -encoders` does not
 * guarantee the GPU/driver works, so callers must retry with libx264
 * if a hardware encode fails (see main.ts extractSegment).
 *
 * Batch 88 owner fixes (batch87 hunt item 4): parsing requires the
 * video flag (audio/subtitle lines no longer count), a final line
 * without a trailing description is accepted, output/names are
 * bounded and screened (guarantee/phone names refused), platform
 * must exact-match linux/darwin/win32 (DARWIN/unknown no longer
 * fall through to the Linux order), `available` must be a Set/array
 * of strings, the empty state reports selected=null instead of
 * claiming libx264, encoderArgs refuses unknown encoders instead
 * of silently returning libx264 args, HARDWARE_ENCODERS is frozen,
 * and throwing getters fail closed with no input echo.
 */
export type VideoEncoder =
  | 'h264_nvenc'
  | 'h264_qsv'
  | 'h264_videotoolbox'
  | 'h264_mf'
  | 'libx264';

export const HARDWARE_ENCODERS: readonly VideoEncoder[] = Object.freeze([
  'h264_nvenc',
  'h264_qsv',
  'h264_videotoolbox',
  'h264_mf',
]);

const KNOWN_ENCODERS: readonly VideoEncoder[] = Object.freeze([
  ...HARDWARE_ENCODERS,
  'libx264',
]);

/** Bounds for `ffmpeg -encoders` output: real output is ~1k lines. */
export const MAX_ENCODER_OUTPUT_CHARS = 1_000_000;
export const MAX_ENCODER_LINES = 5_000;
export const MAX_ENCODER_NAMES = 1_000;

const ENCODER_NAME = /^[a-z0-9_]{1,40}$/;

function screenedEncoderName(name: string): boolean {
  return ENCODER_NAME.test(name)
    && !/guarantee|guar[a4]ntee/i.test(name)
    && name.replace(/\D/g, '').length < 9;
}

/** Parse `ffmpeg -hide_banner -encoders` output into video encoder names. */
export function parseFfmpegEncoders(output: string): Set<string> {
  const names = new Set<string>();
  try {
    if (typeof output !== 'string' || output.length > MAX_ENCODER_OUTPUT_CHARS) {
      return names;
    }
    const lines = output.split('\n', MAX_ENCODER_LINES + 1);
    if (lines.length > MAX_ENCODER_LINES) return new Set<string>();
    for (const line of lines) {
      // Video flag only (V, not A/S); description is optional so a
      // final line without one still counts.
      const m = line.match(/^\s*V[A-Z.]{5}\s+(\S+)(?:\s|$)/);
      if (m && screenedEncoderName(m[1])) {
        names.add(m[1]);
        if (names.size > MAX_ENCODER_NAMES) return new Set<string>();
      }
    }
    return names;
  } catch {
    return new Set<string>();
  }
}

export interface EncoderStatus {
  available: VideoEncoder[];
  /** Null in the honest empty state — never a claimed libx264. */
  selected: VideoEncoder | null;
  hardware: boolean;
  label: string;
}

const LABELS: Record<VideoEncoder, string> = {
  h264_nvenc: 'NVIDIA NVENC (GPU)',
  h264_qsv: 'Intel Quick Sync (GPU)',
  h264_videotoolbox: 'Apple VideoToolbox (GPU)',
  h264_mf: 'Windows Media Foundation (GPU/driver)',
  libx264: 'libx264 (CPU)',
};

const EMPTY_LABEL =
  'No H.264 encoder found \u2014 install FFmpeg or bundle it with the app';

function emptyStatus(): EncoderStatus {
  return { available: [], selected: null, hardware: false, label: EMPTY_LABEL };
}

/**
 * Pick the best encoder for this platform from those FFmpeg lists.
 * macOS prefers VideoToolbox; Windows/Linux prefer NVENC then QSV.
 * Unknown platforms and corrupt `available` values fail closed to
 * the empty state rather than guessing an order or an encoder.
 */
export function selectEncoder(
  platform: string,
  available: ReadonlySet<string> | readonly string[],
): EncoderStatus {
  try {
    // Windows: NVENC > QSV > Media Foundation. h264_mf is the only
    // hardware path on Windows-on-ARM (Snapdragon) and AMD/ARM GPUs
    // without NVENC/QSV; it is driver-backed, quality varies by device,
    // and the libx264 retry in main covers drivers that fail at runtime.
    // It is never offered off Windows, where FFmpeg builds do not ship it.
    const order: VideoEncoder[] | null =
      platform === 'darwin'
        ? ['h264_videotoolbox', 'h264_nvenc', 'h264_qsv', 'libx264']
        : platform === 'win32'
          ? ['h264_nvenc', 'h264_qsv', 'h264_mf', 'libx264']
          : platform === 'linux'
            ? ['h264_nvenc', 'h264_qsv', 'h264_videotoolbox', 'libx264']
            : null;
    if (!order) return emptyStatus();
    if (!(available instanceof Set) && !Array.isArray(available)) {
      return emptyStatus();
    }
    if (available instanceof Set && available.size > MAX_ENCODER_NAMES) {
      return emptyStatus();
    }
    if (Array.isArray(available) && available.length > MAX_ENCODER_NAMES) {
      return emptyStatus();
    }
    const set = new Set<string>();
    for (const entry of available) {
      if (typeof entry !== 'string' || !screenedEncoderName(entry)) {
        return emptyStatus();
      }
      set.add(entry);
    }
    const found = order.filter((e) => set.has(e));
    if (!found.length) return emptyStatus();
    const selected = found[0];
    return {
      available: found,
      selected,
      hardware: selected !== 'libx264',
      label: LABELS[selected],
    };
  } catch {
    // Throwing getters / proxies: fail closed, echo nothing.
    return emptyStatus();
  }
}

/** FFmpeg quality args per encoder, roughly matched visual quality. */
export function encoderArgs(encoder: VideoEncoder): string[] {
  switch (encoder) {
    case 'h264_nvenc':
      return ['-c:v', encoder, '-preset', 'p5', '-cq', '23', '-pix_fmt', 'yuv420p'];
    case 'h264_qsv':
      return ['-c:v', encoder, '-preset', 'medium', '-global_quality', '23', '-pix_fmt', 'yuv420p'];
    case 'h264_videotoolbox':
      return ['-c:v', encoder, '-q:v', '65', '-pix_fmt', 'yuv420p'];
    case 'h264_mf':
      // Media Foundation has no CRF equivalent; bitrate-targeted.
      // 12 Mb/s at 1080x1920 keeps reel quality without huge files.
      return ['-c:v', encoder, '-b:v', '12M', '-pix_fmt', 'yuv420p'];
    case 'libx264':
      return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p'];
    default:
      // Explicit refusal: an unknown encoder is a caller bug, never
      // a silent libx264 substitution. The value is not echoed.
      throw new Error('Unknown video encoder (withheld); pick one from encoderStatus.');
  }
}

export function isKnownEncoder(value: unknown): value is VideoEncoder {
  return typeof value === 'string'
    && (KNOWN_ENCODERS as readonly string[]).includes(value);
}
