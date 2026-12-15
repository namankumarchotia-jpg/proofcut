/**
 * FFmpeg loudnorm measurement path (v4).
 *
 * Measures integrated loudness of an audio-bearing file (voice WAV,
 * music file, or a rendered MP4) with loudnorm analysis. Honest nulls:
 * no file, no audio stream, near-silence, or ffmpeg failure all return
 * null with a reason — a LUFS number is never invented or estimated
 * from RMS here.
 */
import { spawn, spawnSync } from 'child_process';
import { parseLoudnormJson } from '../src/lib/qualityPipeline';
import { groundingTextSensitive } from '../src/lib/groundingPolicy';
import { confinedStagedPath } from './ffprobeVerify';

/** Batch 82: label/target/path guards — a label is screened and
 * bounded before echo, targetLufs must be finite in loudnorm's
 * range (was templated verbatim into the filtergraph: NaN/string
 * injection), and the input must be a safe local path (an https
 * path would make ffmpeg fetch the network). */
function safeLabel(label: unknown): string {
  return typeof label === 'string' && label.trim() === label
    && label.length > 0 && label.length <= 64
    && !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/u.test(label)
    && !groundingTextSensitive(label) ? label : 'audio (label withheld)';
}
function guardLoudnessInput(
  filePath: string | null | undefined, label: string, targetLufs: number,
): { label: string; target: number; confined: string | null } | { error: LoudnessResult } {
  const safe = safeLabel(label);
  if (typeof targetLufs !== 'number' || !Number.isFinite(targetLufs)
    || targetLufs < -70 || targetLufs > 0) {
    return { error: { measurement: null, note: `${safe} loudness target is corrupt (withheld) — no LUFS claimed.` } };
  }
  // Batch 86 owner fix (batch85 hunt #4): realpath confinement,
  // not shape alone — any local path (/etc/hostname) was measured
  // and symlink targets outside staging were followed before.
  // Roots: staged creator storage (data/, ~/workspace/user/files)
  // plus os.tmpdir(), where serverRender stages its voice/premix
  // temp files; a symlink escaping every root is refused and the
  // refused path is never echoed.
  const confined = filePath
    ? confinedStagedPath(filePath, { allowTmpStaging: true }) : null;
  if (filePath && !confined) {
    return { error: { measurement: null, note: `${safe} path is not a safe local path (withheld) — no LUFS claimed.` } };
  }
  return { label: safe, target: Math.round(targetLufs * 100) / 100, confined };
}
function boundedThreshOffset(m: { inputThresh?: number; targetOffset?: number }):
  { inputThresh?: number; targetOffset?: number } {
  return {
    inputThresh: typeof m.inputThresh === 'number' && Number.isFinite(m.inputThresh)
      && m.inputThresh >= -100 && m.inputThresh <= 0 ? m.inputThresh : undefined,
    targetOffset: typeof m.targetOffset === 'number' && Number.isFinite(m.targetOffset)
      && m.targetOffset >= -50 && m.targetOffset <= 50 ? m.targetOffset : undefined,
  };
}
function measurementInRange(m: { inputI: number; inputTp: number; inputLra: number }): boolean {
  return Number.isFinite(m.inputI) && m.inputI >= -99 && m.inputI <= 10
    && Number.isFinite(m.inputTp) && m.inputTp >= -99 && m.inputTp <= 20
    && Number.isFinite(m.inputLra) && m.inputLra >= 0 && m.inputLra <= 50;
}

export interface LoudnessMeasurement {
  /** Integrated loudness, LUFS (loudnorm input_i). */
  integratedLufs: number;
  /** True peak, dBTP (loudnorm input_tp). */
  truePeakDb: number;
  loudnessRangeLu: number;
  inputThresh?: number;
  targetOffset?: number;
  method: 'ffmpeg loudnorm analysis (print_format=json)';
}

export interface LoudnessResult {
  measurement: LoudnessMeasurement | null;
  /** Why measurement is null, or what was measured. Plain language. */
  note: string;
}

export const LOUDNESS_TARGET_LUFS = -14;

/**
 * Measure one file. `label` names the source in the note
 * (e.g. 'voiceover', 'music', 'rendered mix').
 */
export function measureLoudnessWithFfmpeg(
  filePath: string | null | undefined,
  label = 'audio',
  // Analysis target for loudnorm's measured_thresh/target_offset.
  // Callers feeding a two-pass apply pass their apply target so the
  // offset describes that pass (batch 8 premix measures at -15).
  targetLufs: number = LOUDNESS_TARGET_LUFS,
): LoudnessResult {
  const guard = guardLoudnessInput(filePath, label, targetLufs);
  if ('error' in guard) return guard.error;
  label = guard.label; targetLufs = guard.target;
  if (!filePath || !guard.confined) {
    return { measurement: null, note: `No ${label} present — no loudness claimed.` };
  }
  const res = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-i', guard.confined,
      '-vn',
      '-af', `loudnorm=I=${targetLufs}:TP=-1:LRA=11:print_format=json`,
      '-f', 'null', '-',
    ],
    { timeout: 60_000, maxBuffer: 16 * 1024 * 1024 },
  );
  const output = `${res.stdout?.toString() ?? ''}\n${res.stderr?.toString() ?? ''}`;
  if (/does not contain any stream|Output file does not contain/i.test(output)) {
    return { measurement: null, note: `No audio stream in the ${label} — no loudness claimed.` };
  }
  const m = parseLoudnormJson(output);
  if (!m || !measurementInRange(m) || m.inputI <= -60) {
    return {
      measurement: null,
      note: `${label} present but loudness unmeasurable (near-silence or analysis failed) — no LUFS claimed.`,
    };
  }
  return {
    measurement: {
      integratedLufs: Math.round(m.inputI * 10) / 10,
      truePeakDb: Math.round(m.inputTp * 10) / 10,
      loudnessRangeLu: Math.round(m.inputLra * 10) / 10,
      ...boundedThreshOffset(m),
      method: 'ffmpeg loudnorm analysis (print_format=json)',
    },
    note: `${label} measured at ${Math.round(m.inputI * 10) / 10} LUFS integrated, true peak ${Math.round(m.inputTp * 10) / 10} dBTP.`,
  };
}


/** Async variant: same measurement, never blocks the event loop. */
export async function measureLoudnessWithFfmpegAsync(
  filePath: string | null | undefined, label = 'audio',
  targetLufs: number = LOUDNESS_TARGET_LUFS,
): Promise<LoudnessResult> {
  const guard = guardLoudnessInput(filePath, label, targetLufs);
  if ('error' in guard) return guard.error;
  label = guard.label; targetLufs = guard.target;
  if (!filePath || !guard.confined) return { measurement: null, note: `No ${label} present — no loudness claimed.` };
  const confined = guard.confined;
  const output = await new Promise<string>((resolve) => {
    const child = spawn('ffmpeg', ['-hide_banner','-i',confined,'-vn','-af',`loudnorm=I=${targetLufs}:TP=-1:LRA=11:print_format=json`,'-f','null','-']);
    let buf = ''; let capped = false;
    const timer = setTimeout(() => child.kill('SIGKILL'), 60_000);
    const onData = (d: Buffer) => {
      // Batch 86: after the 1MB cap, drop data instead of
      // appending until close.
      if (capped) return;
      if (buf.length > 1_000_000) { capped = true; child.kill('SIGKILL'); return; }
      buf += d;
    };
    child.stdout.on('data', onData); child.stderr.on('data', onData);
    child.on('error', () => { clearTimeout(timer); resolve(buf); });
    child.on('close', () => { clearTimeout(timer); resolve(buf); });
  });
  if (/does not contain any stream|Output file does not contain/i.test(output)) {
    return { measurement: null, note: `No audio stream in the ${label} — no loudness claimed.` };
  }
  const m = parseLoudnormJson(output);
  if (!m || !measurementInRange(m) || m.inputI <= -60) return { measurement: null, note: `${label} present but loudness unmeasurable (near-silence or analysis failed) — no LUFS claimed.` };
  return {
    measurement: { integratedLufs: Math.round(m.inputI*10)/10, truePeakDb: Math.round(m.inputTp*10)/10, loudnessRangeLu: Math.round(m.inputLra*10)/10, ...boundedThreshOffset(m), method: 'ffmpeg loudnorm analysis (print_format=json)' },
    note: `${label} measured at ${Math.round(m.inputI*10)/10} LUFS integrated, true peak ${Math.round(m.inputTp*10)/10} dBTP.`,
  };
}
