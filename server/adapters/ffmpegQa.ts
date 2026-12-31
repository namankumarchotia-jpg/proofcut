/**
 * Phase 4 (a) — FFmpeg export preset + QA gate.
 *
 * Pure command builders and output parsers: nothing here runs ffmpeg
 * except `probeFfmpegAvailability`, and even that only when the
 * feature flag is on and the caller asks. Builders return argument
 * arrays for execFile (no shell, no string interpolation of paths),
 * so unit tests need no ffmpeg binary and CI without ffmpeg still
 * passes. The one integration test skips cleanly when ffmpeg/ffprobe
 * are absent — the ffmpeg-in-CI lesson.
 *
 * Preset: 1080x1920, H.264, CFR 30, AAC 48 kHz, faststart.
 * Loudness: two-pass loudnorm to -14 LUFS (measure, then apply with
 * the measured values). QA: ffprobe checks plus black / freeze /
 * silence detectors and a contact sheet for human review.
 *
 * Auto-publish stays off: a QA pass is information for the human
 * approval gate, never a publish decision.
 */
import { execFileSync } from 'child_process';
import {
  disabledStatus,
  isAdapterEnabled,
  type AdapterStatus,
} from './adapterFlags';

export const EXPORT_PRESET = {
  width: 1080,
  height: 1920,
  fps: 30,
  videoCodec: 'libx264',
  crf: 18,
  audioCodec: 'aac',
  audioBitrate: '192k',
  audioSampleRateHz: 48000,
  loudnessTargetLufs: -14,
  truePeakDb: -1.5,
  loudnessRangeLu: 11,
} as const;

/** Reject empty / option-shaped paths before they reach an arg array. */
function requirePath(value: string, label: string): string {
  if (typeof value !== 'string' || value.trim() === '' || value.startsWith('-')) {
    throw new Error(`${label} must be a non-empty local path that does not start with "-"`);
  }
  return value;
}

function requireFiniteInRange(value: number, min: number, max: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${label} must be a finite number between ${min} and ${max}`);
  }
  return value;
}

const fmt = (value: number): string => String(Math.round(value * 100) / 100);

/** Measured values from a loudnorm first pass. */
export interface LoudnormMeasured {
  inputI: number;
  inputTp: number;
  inputLra: number;
  inputThresh: number;
  targetOffset: number;
}

/**
 * Second-pass loudnorm filter string. Numbers are validated and
 * formatted here, never templated from raw text, so a corrupt
 * measurement cannot inject filtergraph syntax.
 */
export function buildLoudnormApplyFilter(
  measured: LoudnormMeasured,
  targetLufs: number = EXPORT_PRESET.loudnessTargetLufs,
): string {
  const i = requireFiniteInRange(measured.inputI, -99, 0, 'measured input_i');
  const tp = requireFiniteInRange(measured.inputTp, -99, 10, 'measured input_tp');
  const lra = requireFiniteInRange(measured.inputLra, 0, 50, 'measured input_lra');
  const thresh = requireFiniteInRange(measured.inputThresh, -99, 0, 'measured input_thresh');
  const offset = requireFiniteInRange(measured.targetOffset, -50, 50, 'measured target_offset');
  const target = requireFiniteInRange(targetLufs, -70, 0, 'loudness target');
  return [
    `loudnorm=I=${fmt(target)}`,
    `TP=${fmt(EXPORT_PRESET.truePeakDb)}`,
    `LRA=${fmt(EXPORT_PRESET.loudnessRangeLu)}`,
    `measured_I=${fmt(i)}`,
    `measured_TP=${fmt(tp)}`,
    `measured_LRA=${fmt(lra)}`,
    `measured_thresh=${fmt(thresh)}`,
    `offset=${fmt(offset)}`,
    'linear=true',
  ].join(':');
}

/** First pass: measure loudness, print JSON to stderr, discard output. */
export function buildLoudnormMeasureArgs(inputPath: string): string[] {
  const input = requirePath(inputPath, 'inputPath');
  const filter =
    `loudnorm=I=${fmt(EXPORT_PRESET.loudnessTargetLufs)}` +
    `:TP=${fmt(EXPORT_PRESET.truePeakDb)}:LRA=${fmt(EXPORT_PRESET.loudnessRangeLu)}` +
    ':print_format=json';
  return ['-hide_banner', '-i', input, '-vn', '-af', filter, '-f', 'null', '-'];
}

/**
 * Parse the loudnorm JSON block ffmpeg prints to stderr. Returns
 * null when no complete, in-range block is present — a loudness
 * number is never invented from partial output.
 */
export function parseLoudnormJson(stderrText: string): LoudnormMeasured | null {
  if (typeof stderrText !== 'string') return null;
  const blocks = stderrText.match(/\{[^{}]*"input_i"[^{}]*\}/g);
  if (!blocks || blocks.length === 0) return null;
  try {
    const raw = JSON.parse(blocks[blocks.length - 1]) as Record<string, unknown>;
    const num = (key: string): number => Number(raw[key]);
    const measured: LoudnormMeasured = {
      inputI: num('input_i'),
      inputTp: num('input_tp'),
      inputLra: num('input_lra'),
      inputThresh: num('input_thresh'),
      targetOffset: num('target_offset'),
    };
    // Reuse the apply-filter validation; out-of-range reads as null.
    buildLoudnormApplyFilter(measured);
    return measured;
  } catch {
    return null;
  }
}

export interface ExportArgsOptions {
  inputPath: string;
  outputPath: string;
  /** When present, audio is loudnorm-normalised (second pass). */
  loudnormMeasured?: LoudnormMeasured;
  crf?: number;
}

/** Master export: 1080x1920 H.264 CFR 30, AAC 48 kHz, faststart. */
export function buildExportArgs(options: ExportArgsOptions): string[] {
  const input = requirePath(options.inputPath, 'inputPath');
  const output = requirePath(options.outputPath, 'outputPath');
  const crf = options.crf ?? EXPORT_PRESET.crf;
  requireFiniteInRange(crf, 0, 51, 'crf');
  const { width, height, fps } = EXPORT_PRESET;
  const videoFilter = [
    `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
    `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2`,
    `fps=${fps}`,
    'format=yuv420p',
  ].join(',');
  const args = [
    '-hide_banner', '-y',
    '-i', input,
    '-vf', videoFilter,
    '-r', String(fps),
    '-fps_mode', 'cfr',
    '-c:v', EXPORT_PRESET.videoCodec,
    '-profile:v', 'high',
    '-preset', 'medium',
    '-crf', String(crf),
  ];
  if (options.loudnormMeasured) {
    args.push('-af', buildLoudnormApplyFilter(options.loudnormMeasured));
  }
  args.push(
    '-c:a', EXPORT_PRESET.audioCodec,
    '-b:a', EXPORT_PRESET.audioBitrate,
    '-ar', String(EXPORT_PRESET.audioSampleRateHz),
    '-ac', '2',
    '-movflags', '+faststart',
    output,
  );
  return args;
}

/** ffprobe invocation that emits stream/format JSON on stdout. */
export function buildFfprobeArgs(inputPath: string): string[] {
  const input = requirePath(inputPath, 'inputPath');
  return [
    '-hide_banner', '-v', 'error',
    '-show_format', '-show_streams',
    '-of', 'json',
    input,
  ];
}

export interface ProbeSummary {
  durationSec: number | null;
  formatName: string | null;
  video: { codec: string; width: number; height: number; fps: number | null } | null;
  audio: { codec: string; sampleRateHz: number | null; channels: number | null } | null;
}

function parseFrameRate(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const [num, den] = value.split('/').map(Number);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
  const fps = num / den;
  return fps > 0 && fps <= 240 ? Math.round(fps * 1000) / 1000 : null;
}

/** Parse ffprobe JSON (text or already-parsed object). Null on garbage. */
export function parseFfprobeJson(input: string | unknown): ProbeSummary | null {
  let raw: unknown = input;
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input);
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== 'object') return null;
  const doc = raw as { streams?: unknown; format?: unknown };
  if (!Array.isArray(doc.streams)) return null;
  const format = (doc.format ?? {}) as Record<string, unknown>;
  const duration = Number(format.duration);

  let video: ProbeSummary['video'] = null;
  let audio: ProbeSummary['audio'] = null;
  for (const entry of doc.streams) {
    if (!entry || typeof entry !== 'object') continue;
    const stream = entry as Record<string, unknown>;
    if (stream.codec_type === 'video' && !video) {
      video = {
        codec: String(stream.codec_name ?? ''),
        width: Number(stream.width) || 0,
        height: Number(stream.height) || 0,
        fps: parseFrameRate(stream.avg_frame_rate) ?? parseFrameRate(stream.r_frame_rate),
      };
    } else if (stream.codec_type === 'audio' && !audio) {
      const sampleRate = Number(stream.sample_rate);
      const channels = Number(stream.channels);
      audio = {
        codec: String(stream.codec_name ?? ''),
        sampleRateHz: Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : null,
        channels: Number.isFinite(channels) && channels > 0 ? channels : null,
      };
    }
  }
  return {
    durationSec: Number.isFinite(duration) && duration > 0 ? duration : null,
    formatName: typeof format.format_name === 'string' ? format.format_name : null,
    video,
    audio,
  };
}

export interface QaCheck {
  name: string;
  pass: boolean;
  detail: string;
}

export interface QaGateResult {
  pass: boolean;
  checks: QaCheck[];
}

/**
 * Check a probe summary against the export preset. A missing stream
 * or unmeasured value fails its check by name — never a silent pass.
 */
export function evaluateExportQa(probe: ProbeSummary | null): QaGateResult {
  const checks: QaCheck[] = [];
  const add = (name: string, pass: boolean, detail: string) => checks.push({ name, pass, detail });

  if (!probe) {
    add('probe', false, 'ffprobe output missing or unparseable — export is unmeasured, not passed.');
    return { pass: false, checks };
  }
  const v = probe.video;
  add('video-stream', v !== null, v ? `video stream present (${v.codec})` : 'no video stream found');
  if (v) {
    add('dimensions', v.width === EXPORT_PRESET.width && v.height === EXPORT_PRESET.height,
      `expected ${EXPORT_PRESET.width}x${EXPORT_PRESET.height}, got ${v.width}x${v.height}`);
    add('video-codec', v.codec === 'h264', `expected h264, got ${v.codec || 'unknown'}`);
    add('frame-rate',
      v.fps !== null && Math.abs(v.fps - EXPORT_PRESET.fps) < 0.5,
      v.fps === null ? 'frame rate unmeasured' : `expected ${EXPORT_PRESET.fps} fps CFR, got ${v.fps}`);
  }
  const a = probe.audio;
  add('audio-stream', a !== null, a ? `audio stream present (${a.codec})` : 'no audio stream found');
  if (a) {
    add('audio-codec', a.codec === 'aac', `expected aac, got ${a.codec || 'unknown'}`);
    add('audio-sample-rate', a.sampleRateHz === EXPORT_PRESET.audioSampleRateHz,
      `expected ${EXPORT_PRESET.audioSampleRateHz} Hz, got ${a.sampleRateHz ?? 'unmeasured'}`);
  }
  add('duration', probe.durationSec !== null,
    probe.durationSec === null ? 'duration unmeasured' : `duration ${probe.durationSec}s`);
  return { pass: checks.every((check) => check.pass), checks };
}

export interface TimedSegment {
  startSec: number;
  endSec: number;
  durationSec: number;
}

/** blackdetect: near-black runs (default: 0.5s at 98% black pixels). */
export function buildBlackDetectArgs(inputPath: string, minDurationSec = 0.5): string[] {
  const input = requirePath(inputPath, 'inputPath');
  requireFiniteInRange(minDurationSec, 0, 60, 'minDurationSec');
  return ['-hide_banner', '-i', input, '-vf', `blackdetect=d=${fmt(minDurationSec)}:pix_th=0.10`,
    '-an', '-f', 'null', '-'];
}

export function parseBlackDetect(stderrText: string): TimedSegment[] {
  const segments: TimedSegment[] = [];
  const pattern = /black_start:([\d.]+)\s+black_end:([\d.]+)\s+black_duration:([\d.]+)/g;
  for (const match of stderrText.matchAll(pattern)) {
    segments.push({
      startSec: Number(match[1]),
      endSec: Number(match[2]),
      durationSec: Number(match[3]),
    });
  }
  return segments;
}

/** freezedetect: frozen-frame runs (default noise floor -60 dB, 2s). */
export function buildFreezeDetectArgs(inputPath: string, minDurationSec = 2): string[] {
  const input = requirePath(inputPath, 'inputPath');
  requireFiniteInRange(minDurationSec, 0, 60, 'minDurationSec');
  return ['-hide_banner', '-i', input, '-vf', `freezedetect=n=-60dB:d=${fmt(minDurationSec)}`,
    '-an', '-f', 'null', '-'];
}

export function parseFreezeDetect(stderrText: string, durationSec?: number): TimedSegment[] {
  const segments: TimedSegment[] = [];
  let start: number | null = null;
  let duration: number | null = null;
  for (const line of stderrText.split(/\r?\n/)) {
    const startMatch = /freeze_start:\s*([\d.]+)/.exec(line);
    const durationMatch = /freeze_duration:\s*([\d.]+)/.exec(line);
    const endMatch = /freeze_end:\s*([\d.]+)/.exec(line);
    if (startMatch) {
      start = Number(startMatch[1]);
      duration = null;
    } else if (durationMatch) {
      duration = Number(durationMatch[1]);
    } else if (endMatch && start !== null) {
      const end = Number(endMatch[1]);
      segments.push({
        startSec: start,
        endSec: end,
        durationSec: duration ?? Math.round((end - start) * 1000) / 1000,
      });
      start = null;
      duration = null;
    }
  }
  // Verified on real ffmpeg output (31 Dec 2026): a freeze running to
  // EOF emits freeze_start/duration but no freeze_end. Close it at the
  // probed duration when the caller supplies one; never guess an end.
  if (start !== null && typeof durationSec === 'number' &&
      Number.isFinite(durationSec) && durationSec > start) {
    segments.push({
      startSec: start,
      endSec: durationSec,
      durationSec: duration ?? Math.round((durationSec - start) * 1000) / 1000,
    });
  }
  return segments;
}

/** silencedetect: quiet runs (default -50 dB for at least 0.5s). */
export function buildSilenceDetectArgs(
  inputPath: string,
  noiseDb = -50,
  minDurationSec = 0.5,
): string[] {
  const input = requirePath(inputPath, 'inputPath');
  requireFiniteInRange(noiseDb, -100, 0, 'noiseDb');
  requireFiniteInRange(minDurationSec, 0, 60, 'minDurationSec');
  return ['-hide_banner', '-i', input,
    '-af', `silencedetect=noise=${fmt(noiseDb)}dB:d=${fmt(minDurationSec)}`,
    '-vn', '-f', 'null', '-'];
}

export function parseSilenceDetect(stderrText: string, durationSec?: number): TimedSegment[] {
  const segments: TimedSegment[] = [];
  let start: number | null = null;
  for (const line of stderrText.split(/\r?\n/)) {
    const startMatch = /silence_start:\s*(-?[\d.]+)/.exec(line);
    const endMatch = /silence_end:\s*(-?[\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/.exec(line);
    if (startMatch) {
      start = Number(startMatch[1]);
    } else if (endMatch && start !== null) {
      segments.push({
        startSec: start,
        endSec: Number(endMatch[1]),
        durationSec: Number(endMatch[2]),
      });
      start = null;
    }
  }
  // Same EOF guard as freeze: close an open silence at the probed
  // duration when supplied, rather than dropping it.
  if (start !== null && typeof durationSec === 'number' &&
      Number.isFinite(durationSec) && durationSec > start) {
    segments.push({
      startSec: start,
      endSec: durationSec,
      durationSec: Math.round((durationSec - start) * 1000) / 1000,
    });
  }
  return segments;
}

export interface ContactSheetOptions {
  inputPath: string;
  outputPath: string;
  /** Seconds between sampled frames. Default 5. */
  intervalSec?: number;
  columns?: number;
  rows?: number;
  thumbWidth?: number;
}

/** One tiled contact-sheet image for quick human QA review. */
export function buildContactSheetArgs(options: ContactSheetOptions): string[] {
  const input = requirePath(options.inputPath, 'inputPath');
  const output = requirePath(options.outputPath, 'outputPath');
  const interval = options.intervalSec ?? 5;
  const columns = options.columns ?? 4;
  const rows = options.rows ?? 4;
  const thumbWidth = options.thumbWidth ?? 270;
  requireFiniteInRange(interval, 0.1, 3600, 'intervalSec');
  requireFiniteInRange(columns, 1, 12, 'columns');
  requireFiniteInRange(rows, 1, 12, 'rows');
  requireFiniteInRange(thumbWidth, 32, 1080, 'thumbWidth');
  const filter = `fps=1/${fmt(interval)},scale=${Math.round(thumbWidth)}:-1,tile=${Math.round(columns)}x${Math.round(rows)}`;
  return ['-hide_banner', '-y', '-i', input, '-vf', filter, '-frames:v', '1', output];
}

export type BinaryProbe = (binary: string) => string;

function defaultBinaryProbe(binary: string): string {
  const out = execFileSync(binary, ['-version'], {
    encoding: 'utf8',
    timeout: 10_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return out.trim().split(/\r?\n/)[0] ?? '';
}

/**
 * Flag-gated availability. Flag off: reports `disabled` without
 * probing anything. Flag on: probes ffmpeg and ffprobe (injectable
 * for tests) and reports `missing` by name when either is absent.
 */
export function getFfmpegQaStatus(
  env: Record<string, string | undefined> = process.env,
  probe: BinaryProbe = defaultBinaryProbe,
): AdapterStatus {
  if (!isAdapterEnabled('ffmpegQa', env)) return disabledStatus('ffmpegQa');
  const missing: string[] = [];
  const versions: string[] = [];
  for (const binary of ['ffmpeg', 'ffprobe']) {
    try {
      const version = probe(binary);
      if (!version) throw new Error('empty version output');
      versions.push(`${binary}: ${version}`);
    } catch {
      missing.push(binary);
    }
  }
  if (missing.length > 0) {
    return {
      status: 'missing',
      detail: `${missing.join(' and ')} not found on PATH — export QA gate skipped, renders unaffected.`,
    };
  }
  return { status: 'available', detail: versions.join('; ') };
}
