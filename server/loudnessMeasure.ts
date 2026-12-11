/**
 * FFmpeg loudnorm measurement path (v4).
 *
 * Measures integrated loudness of an audio-bearing file (voice WAV,
 * music file, or a rendered MP4) with loudnorm analysis. Honest nulls:
 * no file, no audio stream, near-silence, or ffmpeg failure all return
 * null with a reason — a LUFS number is never invented or estimated
 * from RMS here.
 */
import fs from 'fs';
import { spawn, spawnSync } from 'child_process';
import { parseLoudnormJson } from '../src/lib/qualityPipeline';

export interface LoudnessMeasurement {
  /** Integrated loudness, LUFS (loudnorm input_i). */
  integratedLufs: number;
  /** True peak, dBTP (loudnorm input_tp). */
  truePeakDb: number;
  loudnessRangeLu: number;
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
): LoudnessResult {
  if (!filePath) {
    return { measurement: null, note: `No ${label} present — no loudness claimed.` };
  }
  if (!fs.existsSync(filePath)) {
    return { measurement: null, note: `${label} file missing on disk — no loudness claimed.` };
  }
  const res = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-i', filePath,
      '-vn',
      '-af', `loudnorm=I=${LOUDNESS_TARGET_LUFS}:TP=-1:LRA=11:print_format=json`,
      '-f', 'null', '-',
    ],
    { timeout: 60_000, maxBuffer: 16 * 1024 * 1024 },
  );
  const output = `${res.stdout?.toString() ?? ''}\n${res.stderr?.toString() ?? ''}`;
  if (/does not contain any stream|Output file does not contain/i.test(output)) {
    return { measurement: null, note: `No audio stream in the ${label} — no loudness claimed.` };
  }
  const m = parseLoudnormJson(output);
  if (!m || m.inputI <= -60) {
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
      method: 'ffmpeg loudnorm analysis (print_format=json)',
    },
    note: `${label} measured at ${Math.round(m.inputI * 10) / 10} LUFS integrated, true peak ${Math.round(m.inputTp * 10) / 10} dBTP.`,
  };
}


/** Async variant: same measurement, never blocks the event loop. */
export async function measureLoudnessWithFfmpegAsync(
  filePath: string | null | undefined, label = 'audio',
): Promise<LoudnessResult> {
  if (!filePath) return { measurement: null, note: `No ${label} present — no loudness claimed.` };
  if (!fs.existsSync(filePath)) return { measurement: null, note: `${label} file missing on disk — no loudness claimed.` };
  const output = await new Promise<string>((resolve) => {
    const child = spawn('ffmpeg', ['-hide_banner','-i',filePath,'-vn','-af',`loudnorm=I=${LOUDNESS_TARGET_LUFS}:TP=-1:LRA=11:print_format=json`,'-f','null','-']);
    let buf = ''; const timer = setTimeout(() => child.kill('SIGKILL'), 60_000);
    child.stdout.on('data', (d) => { buf += d; }); child.stderr.on('data', (d) => { buf += d; });
    child.on('error', () => { clearTimeout(timer); resolve(buf); });
    child.on('close', () => { clearTimeout(timer); resolve(buf); });
  });
  if (/does not contain any stream|Output file does not contain/i.test(output)) {
    return { measurement: null, note: `No audio stream in the ${label} — no loudness claimed.` };
  }
  const m = parseLoudnormJson(output);
  if (!m || m.inputI <= -60) return { measurement: null, note: `${label} present but loudness unmeasurable (near-silence or analysis failed) — no LUFS claimed.` };
  return {
    measurement: { integratedLufs: Math.round(m.inputI*10)/10, truePeakDb: Math.round(m.inputTp*10)/10, loudnessRangeLu: Math.round(m.inputLra*10)/10, method: 'ffmpeg loudnorm analysis (print_format=json)' },
    note: `${label} measured at ${Math.round(m.inputI*10)/10} LUFS integrated, true peak ${Math.round(m.inputTp*10)/10} dBTP.`,
  };
}
