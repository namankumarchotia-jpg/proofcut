/**
 * BGM audio analysis (batch 5, workstream C): real BPM/beat + energy
 * read of the downloaded track, replacing the metadata-only ceiling.
 *
 * Method: ffmpeg decodes the track to mono 16-bit PCM at 22050 Hz
 * (first MAX_ANALYZE_SEC seconds), then the existing TypeScript
 * onset-flux autocorrelation detector (audioProcessing
 * .detectBpmFromPcm16 — no new dependency, paid or otherwise) finds
 * tempo + beat timestamps. Energy features (RMS level, crest factor,
 * onset density, zero-crossing brightness) are computed in code here.
 *
 * Honesty: when no rhythmic pulse is detectable (ambient pad, drone,
 * near-silence) bpm stays null with the detector's reason — never an
 * invented tempo. Mood fit then rests on energy + metadata and says so.
 */
import { execFile } from 'child_process';
import { promisify } from 'util';
import {
  BEAT_DETECTOR_METHOD_LABEL,
  detectBpmFromPcm16,
} from '../src/lib/audioProcessing';
import type { ReelMood } from '../src/lib/reelRecipe';
import { confinedStagedPath } from './ffprobeVerify';
import { safeScreenedText } from './ffmpegAnalysis';

const execFileAsync = promisify(execFile);

export const BGM_ANALYSIS_SAMPLE_RATE = 22050;
export const BGM_ANALYSIS_MAX_SEC = 45;

export interface BgmAudioAnalysis {
  bpm: number | null;
  bpmConfidence: number;
  beatIntervalSec: number | null;
  /** Beat timestamps from track start (seconds); [] when undetected. */
  beatTimestampsSec: number[];
  /** Overall RMS level, dBFS (null when silent/unmeasurable). */
  rmsDb: number | null;
  /** Peak-to-RMS crest factor in dB; high = sparse/transient, low = dense/loud. */
  crestDb: number | null;
  /** Normalised energy 0..1 from RMS (approx -36 dBFS -> 0, -6 dBFS -> 1). */
  energy01: number;
  /** Onset peaks per second (rhythmic density proxy). */
  onsetDensityPerSec: number;
  /** Zero-crossing rate 0..1 (brightness proxy; higher = brighter/noisier). */
  brightnessZcr: number;
  analyzedSec: number;
  method: string;
  note: string;
}

/**
 * Pure PCM analysis (unit-testable on synthetic click tracks).
 * samples are mono 16-bit PCM.
 */
export function analyzeBgmPcm16(
  samples: Int16Array,
  sampleRate = BGM_ANALYSIS_SAMPLE_RATE
): BgmAudioAnalysis {
  // Batch 86 owner fix (batch85 hunt #2): sampleRate 0/NaN/negative
  // returned analyzedSec Infinity/NaN/-1 and a forged samples
  // object could throw echo. Validate, bound the sample count to
  // 120s (disclosed via analyzedSec), fail closed generic.
  if (!(samples instanceof Int16Array)
    || !Number.isInteger(sampleRate) || sampleRate < 8_000 || sampleRate > 192_000) {
    throw new Error('BGM PCM analysis input is corrupt (withheld).');
  }
  if (samples.length > sampleRate * 120) {
    samples = samples.subarray(0, sampleRate * 120);
  }
  const analyzedSec = Math.round((samples.length / sampleRate) * 10) / 10;
  const bpmResult = detectBpmFromPcm16(samples, sampleRate);

  let sumSq = 0;
  let peak = 0;
  let crossings = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] / 32768;
    sumSq += v * v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
    if (i > 0 && (samples[i] >= 0) !== (samples[i - 1] >= 0)) crossings += 1;
  }
  const rms = samples.length > 0 ? Math.sqrt(sumSq / samples.length) : 0;
  const rmsDb = rms > 1e-6 ? Math.round(20 * Math.log10(rms) * 10) / 10 : null;
  const crestDb =
    rms > 1e-6 && peak > 0 ? Math.round(20 * Math.log10(peak / rms) * 10) / 10 : null;
  const energy01 =
    rmsDb === null ? 0 : Math.min(1, Math.max(0, (rmsDb + 36) / 30));

  // Onset density: half-wave rectified RMS-envelope flux peaks with a
  // 120 ms refractory — same envelope idea as the BPM detector, kept
  // independent so density is reported even when tempo is not.
  const win = 1024;
  const hop = 256;
  const frames = Math.floor((samples.length - win) / hop);
  let onsets = 0;
  if (frames > 8) {
    const env = new Float64Array(frames);
    for (let f = 0; f < frames; f++) {
      let s = 0;
      const base = f * hop;
      for (let i = 0; i < win; i++) {
        const v = samples[base + i] / 32768;
        s += v * v;
      }
      env[f] = Math.sqrt(s / win);
    }
    const mean = env.reduce((a, b) => a + b, 0) / frames;
    const refractory = Math.max(2, Math.round((0.12 * sampleRate) / hop));
    let lastOnset = -refractory;
    for (let f = 1; f < frames - 1; f++) {
      const flux = env[f] - env[f - 1];
      const nextFlux = env[f + 1] - env[f];
      if (
        flux > Math.max(0.01, mean * 0.35) &&
        flux >= nextFlux &&
        f - lastOnset >= refractory
      ) {
        onsets += 1;
        lastOnset = f;
      }
    }
  }
  const onsetDensityPerSec =
    analyzedSec > 0 ? Math.round((onsets / analyzedSec) * 100) / 100 : 0;

  const bpmOk = typeof bpmResult.bpm === 'number' && Number.isFinite(bpmResult.bpm)
    && bpmResult.bpm >= 30 && bpmResult.bpm <= 240;
  return {
    bpm: bpmOk ? bpmResult.bpm : null,
    bpmConfidence: Number.isFinite(bpmResult.confidence)
      ? Math.min(1, Math.max(0, bpmResult.confidence)) : 0,
    beatIntervalSec: bpmOk && Number.isFinite(bpmResult.beatIntervalSec)
      ? bpmResult.beatIntervalSec : null,
    beatTimestampsSec: (Array.isArray(bpmResult.beatTimestampsSec)
      ? bpmResult.beatTimestampsSec : [])
      .filter((t) => Number.isFinite(t) && t >= 0 && t <= analyzedSec + 1)
      .slice(0, 5000),
    rmsDb,
    crestDb,
    energy01: Math.round(energy01 * 1000) / 1000,
    onsetDensityPerSec,
    brightnessZcr:
      samples.length > 1 ? Math.round((crossings / (samples.length - 1)) * 1000) / 1000 : 0,
    analyzedSec,
    method: BEAT_DETECTOR_METHOD_LABEL,
    note: safeScreenedText(bpmResult.note, 300, 'tempo note withheld'),
  };
}

/**
 * Decodes a track file with ffmpeg and analyses it. Throws a plain
 * reason when ffmpeg is missing or the file does not decode; callers
 * disclose and keep the metadata-only read.
 */
export async function analyzeBgmFile(params: {
  filePath: string;
  /** Ignored since batch 86: binary pinned to system ffmpeg. */
  ffmpegPath?: string;
  maxSec?: number;
  /** Batch 12D: caller budget cap for the ffmpeg decode (default 60s). */
  timeoutMs?: number;
}): Promise<BgmAudioAnalysis> {
  // Batch 86: getter-safe snapshot, realpath confinement to staged
  // creator storage (an https guarantee-phone filePath reached
  // ffmpeg argv before — network fetch with the real binary),
  // binary pinned to system ffmpeg (caller ffmpegPath never read
  // or executed), maxSec/timeoutMs finite-clamped ('-t NaN' and
  // unbounded timeouts before). Throws generic, never echoing.
  let filePath: unknown; let maxSecRaw: unknown; let timeoutRaw: unknown;
  try {
    const rec = params as Record<string, unknown>;
    filePath = rec?.filePath; maxSecRaw = rec?.maxSec; timeoutRaw = rec?.timeoutMs;
  } catch {
    throw new Error('BGM analysis parameters corrupt (withheld).');
  }
  const confined = confinedStagedPath(filePath, { maxBytes: 1024 * 1024 * 1024 });
  if (!confined) {
    throw new Error('BGM file is missing or outside staged creator storage (path withheld).');
  }
  const maxSec = Number.isFinite(maxSecRaw)
    ? Math.min(90, Math.max(5, maxSecRaw as number)) : BGM_ANALYSIS_MAX_SEC;
  const timeoutMs = Number.isFinite(timeoutRaw)
    ? Math.min(60_000, Math.max(1_000, Math.round(timeoutRaw as number))) : 60_000;
  let stdout: Buffer;
  try {
    ({ stdout } = await execFileAsync(
      'ffmpeg',
      [
        '-v', 'error',
        '-t', String(maxSec),
        '-i', confined,
        '-ac', '1',
        '-ar', String(BGM_ANALYSIS_SAMPLE_RATE),
        '-f', 's16le',
        '-',
      ],
      {
        timeout: timeoutMs,
        encoding: 'buffer',
        // 90 s * 22050 Hz * 2 bytes ≈ 4 MB; cap generously above that.
        maxBuffer: 16 * 1024 * 1024,
      }
    ) as unknown as { stdout: Buffer });
  } catch {
    throw new Error('BGM decode failed (withheld); audio features unmeasured.');
  }
  const buf = stdout;
  if (!buf || buf.byteLength < BGM_ANALYSIS_SAMPLE_RATE) {
    throw new Error('BGM decode produced too little PCM to analyse.');
  }
  const samples = new Int16Array(
    buf.buffer,
    buf.byteOffset,
    Math.floor(buf.byteLength / 2)
  );
  // Copy: the view shares the (possibly pooled) Buffer slab.
  return analyzeBgmPcm16(Int16Array.from(samples), BGM_ANALYSIS_SAMPLE_RATE);
}

/* ------------------------------------------------------------------ */
/* Audio mood fit (tempo band + energy target per mood)                */
/* ------------------------------------------------------------------ */

/** Same tempo bands as the metadata mood fit in bgmSourcing.ts.
 * Batch 86: frozen (record + tuples) — mutating calm to
 * [0, 99999] flipped mood scores process-wide before. */
export const MOOD_TEMPO_BANDS: Record<string, [number, number]> = Object.freeze({
  calm: Object.freeze([50, 90]) as [number, number],
  punchy: Object.freeze([100, 140]) as [number, number],
  serious: Object.freeze([70, 110]) as [number, number],
  playful: Object.freeze([90, 130]) as [number, number],
});
/** Target energy01 per mood (measured RMS, not metadata claims). */
const MOOD_ENERGY_TARGET: Record<string, number> = Object.freeze({
  calm: 0.3,
  punchy: 0.75,
  serious: 0.5,
  playful: 0.65,
});

/**
 * Scores measured audio features against the mood. Tempo inside the
 * band +3 / near +1 / far -3 (scaled by detector confidence so a weak
 * read cannot dominate); energy closeness -3..+2. No BPM detected is
 * neutral on tempo (0) and disclosed, never penalised as if slow.
 */
export function bgmAudioMoodFit(
  analysis: BgmAudioAnalysis,
  opts: { mood?: ReelMood | string }
): { score: number; reasons: string[] } {
  // Batch 86: getter-safe snapshot + range validation. Forged
  // 99999 BPM / 999% confidence / NaN energy echoed and scored
  // NaN before; corrupt fields are now withheld and unscored,
  // disclosed, and the score is always finite.
  let moodRaw: unknown; let bpmRaw: unknown; let confRaw: unknown;
  let energyRaw: unknown; let rmsRaw: unknown; let onsetRaw: unknown;
  try {
    moodRaw = (opts as Record<string, unknown>)?.mood;
    const a = analysis as unknown as Record<string, unknown>;
    bpmRaw = a?.bpm; confRaw = a?.bpmConfidence; energyRaw = a?.energy01;
    rmsRaw = a?.rmsDb; onsetRaw = a?.onsetDensityPerSec;
  } catch {
    return { score: 0, reasons: ['audio analysis corrupt (withheld); mood fit not scored'] };
  }
  const mood = typeof moodRaw === 'string' ? moodRaw : '';
  const band = Object.hasOwn(MOOD_TEMPO_BANDS, mood) ? MOOD_TEMPO_BANDS[mood] : undefined;
  const reasons: string[] = [];
  let score = 0;
  if (!band) {
    return { score: 0, reasons: ['no mood target; audio features recorded only'] };
  }
  const bpm = typeof bpmRaw === 'number' && Number.isFinite(bpmRaw)
    && bpmRaw >= 30 && bpmRaw <= 240 ? bpmRaw : null;
  const confidence = typeof confRaw === 'number' && Number.isFinite(confRaw)
    ? Math.min(1, Math.max(0, confRaw)) : 0;
  if (bpm !== null) {
    // Half/double-time equivalence: a 70 BPM read of a punchy track is
    // often the half-time grid of 140. Credit the closer reading.
    const candidates = [bpm, bpm * 2, bpm / 2];
    const best = candidates.reduce((a, b) =>
      Math.abs(b - (band[0] + band[1]) / 2) < Math.abs(a - (band[0] + band[1]) / 2) ? b : a
    );
    const weight = 0.5 + 0.5 * confidence;
    let tempoScore: number;
    // Half/double-time equivalence is weaker evidence than a direct
    // in-band read (a driving 120 BPM track is not calm just because
    // its half-time grid is 60), so it caps at +1.
    if (best >= band[0] && best <= band[1]) tempoScore = best === bpm ? 3 : 1;
    else if (best >= band[0] * 0.85 && best <= band[1] * 1.15) tempoScore = 1;
    else tempoScore = -3;
    score += Math.round(tempoScore * weight * 10) / 10;
    reasons.push(
      `measured ${bpm} BPM${best !== bpm ? ` (${Math.round(best)} at half/double-time)` : ''} ` +
        `${tempoScore > 0 ? 'inside/near' : 'outside'} ${mood} band ${band[0]}–${band[1]} ` +
        `(confidence ${Math.round(confidence * 100)}%)`
    );
  } else {
    reasons.push(bpmRaw === null || bpmRaw === undefined
      ? 'no tempo detected in audio; tempo not scored'
      : 'tempo read corrupt (withheld); tempo not scored');
  }
  const target = MOOD_ENERGY_TARGET[mood];
  const rmsDb = typeof rmsRaw === 'number' && Number.isFinite(rmsRaw)
    && rmsRaw >= -60 && rmsRaw <= 0 ? rmsRaw : null;
  const onset = typeof onsetRaw === 'number' && Number.isFinite(onsetRaw)
    && onsetRaw >= 0 && onsetRaw <= 20 ? onsetRaw : null;
  if (typeof energyRaw === 'number' && Number.isFinite(energyRaw)
    && energyRaw >= 0 && energyRaw <= 1) {
    const energyDelta = Math.abs(energyRaw - target);
    const energyScore = energyDelta <= 0.15 ? 2 : energyDelta <= 0.3 ? 0 : energyDelta <= 0.45 ? -2 : -3;
    score += energyScore;
    reasons.push(
      `measured energy ${energyRaw.toFixed(2)} vs ${mood} target ${target} ` +
        `(RMS ${rmsDb ?? 'unmeasurable'} dBFS, onset density ${onset ?? 'withheld'}/s)`
    );
  } else {
    reasons.push('measured energy corrupt (withheld); energy not scored');
  }
  const bounded = Math.min(5, Math.max(-6, Math.round(score * 10) / 10));
  return { score: Number.isFinite(bounded) ? bounded : 0, reasons };
}
