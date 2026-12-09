/**
 * GPU/CPU H.264 encoder selection for the desktop app (pure logic).
 * Hardware encoders are preferred for export speed; libx264 is the
 * always-available fallback. Presence in `ffmpeg -encoders` does not
 * guarantee the GPU/driver works, so callers must retry with libx264
 * if a hardware encode fails (see main.ts extractSegment).
 */
export type VideoEncoder =
  | 'h264_nvenc'
  | 'h264_qsv'
  | 'h264_videotoolbox'
  | 'h264_mf'
  | 'libx264';

export const HARDWARE_ENCODERS: readonly VideoEncoder[] = [
  'h264_nvenc',
  'h264_qsv',
  'h264_videotoolbox',
  'h264_mf',
];

/** Parse `ffmpeg -hide_banner -encoders` output into encoder names. */
export function parseFfmpegEncoders(output: string): Set<string> {
  const names = new Set<string>();
  for (const line of output.split('\n')) {
    const m = line.match(/^\s*[VAS.][A-Z.]{5}\s+(\S+)\s/);
    if (m) names.add(m[1]);
  }
  return names;
}

export interface EncoderStatus {
  available: VideoEncoder[];
  selected: VideoEncoder;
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

/**
 * Pick the best encoder for this platform from those FFmpeg lists.
 * macOS prefers VideoToolbox; Windows/Linux prefer NVENC then QSV.
 */
export function selectEncoder(
  platform: string,
  available: ReadonlySet<string> | readonly string[],
): EncoderStatus {
  const set = available instanceof Set ? available : new Set(available);
  // Windows: NVENC > QSV > Media Foundation. h264_mf is the only
  // hardware path on Windows-on-ARM (Snapdragon) and AMD/ARM GPUs
  // without NVENC/QSV; it is driver-backed, quality varies by device,
  // and the libx264 retry in main covers drivers that fail at runtime.
  // It is never offered off Windows, where FFmpeg builds do not ship it.
  const order: VideoEncoder[] =
    platform === 'darwin'
      ? ['h264_videotoolbox', 'h264_nvenc', 'h264_qsv', 'libx264']
      : platform === 'win32'
        ? ['h264_nvenc', 'h264_qsv', 'h264_mf', 'libx264']
        : ['h264_nvenc', 'h264_qsv', 'h264_videotoolbox', 'libx264'];
  const found = order.filter((e) => set.has(e));
  const selected = found[0] ?? 'libx264';
  if (!found.length) {
    // Honest empty state: FFmpeg is missing or has no H.264 encoder
    // (e.g. a bundled LGPL build without libx264). Never claim a CPU
    // fallback that will only fail at export time. `selected` keeps
    // its type for the bridge; callers must check `available`.
    return {
      available: [],
      selected,
      hardware: false,
      label: 'No H.264 encoder found \u2014 install FFmpeg or bundle it with the app',
    };
  }
  return {
    available: found,
    selected,
    hardware: selected !== 'libx264',
    label: LABELS[selected],
  };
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
    default:
      return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p'];
  }
}
