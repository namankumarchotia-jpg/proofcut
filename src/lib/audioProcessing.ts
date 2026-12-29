import type { AudioLoudnessReport, ReelScene } from '../types/studio';
import { captionHasSensitivePattern } from './captionRules';

export interface GeminiTtsVoiceOption {
  name: string;
  label: string;
  description: string;
}

// Batch 70 (batch69 owner fix 5): voice table deep-frozen; the name
// set is a read-only wrapper (Object.freeze on a Set does not block
// .add), preserving the .has/.size API. Forged voices read withheld
// (''), never a silent Charon; corrupt WAV/scene input fails closed
// without throwing, and scene lines are screened before alignment.
const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
};
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;
// Batch 124 (batch123 hunt #1, worst): the local screen missed
// secret/token label+code (incl. leet/concatenated), guaranteeing,
// cl34red, override injection and spelled/digit-script phones, so
// 10 of 12 screened lines were kept verbatim beat-synced. Belt the
// shared caption screen (same fold timeline/autoTheme use); bare
// secret/token noun prose and clean CC-BY 4.0 stay verbatim, never
// cleared.
const unsafeLine = (text: string): boolean =>
  captionHasSensitivePattern(text)
  || INVISIBLE.test(text)
  || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
  || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)
  || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
  || /\bguarantee[ds]?\b/i.test(text)
  || /\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b/i.test(text)
  || /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(text);

export const GEMINI_TTS_VOICES: GeminiTtsVoiceOption[] = deepFreeze([
  { name: 'Charon', label: 'Charon (Default · Calm Low)', description: 'Calm, grounded 11 PM friend tone' },
  { name: 'Kore', label: 'Kore (Clear Neutral)', description: 'Crisp, clear conversational delivery' },
  { name: 'Puck', label: 'Puck (Conversational)', description: 'Slightly lighter, natural everyday cadence' },
  { name: 'Fenrir', label: 'Fenrir (Direct Deep)', description: 'Firmer, direct spoken-word pacing' },
  { name: 'Aoede', label: 'Aoede (Warm Natural)', description: 'Warm, relaxed storytelling cadence' },
  { name: 'Zephyr', label: 'Zephyr (Soft Even)', description: 'Gentle, low-glare late-night narration' },
]);

const VOICE_NAME_SET = new Set(GEMINI_TTS_VOICES.map((v) => v.name));
export const VALID_GEMINI_TTS_VOICE_NAMES: ReadonlySet<string> = Object.freeze({
  has: (value: string): boolean => VOICE_NAME_SET.has(value),
  get size(): number { return VOICE_NAME_SET.size; },
  forEach: (cb: (value: string, value2: string, set: ReadonlySet<string>) => void, thisArg?: unknown): void => {
    VOICE_NAME_SET.forEach((v) => cb.call(thisArg, v, v, VALID_GEMINI_TTS_VOICE_NAMES));
  },
  entries: (): IterableIterator<[string, string]> => VOICE_NAME_SET.entries(),
  keys: (): IterableIterator<string> => VOICE_NAME_SET.keys(),
  values: (): IterableIterator<string> => VOICE_NAME_SET.values(),
  [Symbol.iterator]: (): IterableIterator<string> => VOICE_NAME_SET[Symbol.iterator](),
});

/**
 * Valid voice passes through. No choice at all (undefined/null/'')
 * keeps the documented Charon default. An explicit forged/corrupt
 * name returns '' (withheld) — never a silent Charon substitution;
 * callers must treat '' as no voice chosen and disclose/fall back.
 */
export function sanitizeGeminiVoiceName(voiceName?: string): string {
  if (voiceName === undefined || voiceName === null || voiceName === '') {
    return 'Charon';
  }
  if (typeof voiceName === 'string' && VALID_GEMINI_TTS_VOICE_NAMES.has(voiceName)) {
    return voiceName;
  }
  return '';
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export interface ParsedWavPcm16 {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  samples: Int16Array;
  dataByteLength: number;
}

/**
 * Safely parses a RIFF/WAVE PCM16 buffer by scanning chunks (`fmt ` and `data`)
 * instead of assuming a fixed 44-byte offset.
 */
export function parseWavPcm16(bytes: Uint8Array): ParsedWavPcm16 | null {
  if (!(bytes instanceof Uint8Array) || bytes.length < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff !== 'RIFF' || wave !== 'WAVE') return null;

  // fmt must precede data and describe it: format values are never
  // invented (batch29, defect 5 — data-before-fmt/no-fmt previously
  // parsed as assumed 24000Hz mono PCM16).
  let sampleRate = 0;
  let channels = 0;
  let bitsPerSample = 0;
  let audioFormat = 0;
  let seenFmt = false;
  let dataOffset = -1;
  let dataSize = 0;

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkDataStart = offset + 8;

    if (chunkId === 'data') {
      if (!seenFmt) return null;
      // Truncated data block: declared bytes must actually be present,
      // never silently shortened.
      // ffmpeg pipe output writes 0xffffffff placeholder sizes; the
      // actual bytes present are the data (streamed WAV). Any other
      // declared size exceeding present bytes is truncation.
      if (chunkSize === 0xffffffff) {
        dataOffset = chunkDataStart;
        dataSize = bytes.length - chunkDataStart;
      } else if (chunkSize > bytes.length - chunkDataStart) return null;
      else { dataOffset = chunkDataStart; dataSize = chunkSize; }
      break;
    }
    if (chunkSize > bytes.length - chunkDataStart) return null;
    if (chunkId === 'fmt ') {
      if (chunkSize < 16) return null;
      audioFormat = view.getUint16(chunkDataStart, true);
      channels = view.getUint16(chunkDataStart + 2, true);
      sampleRate = view.getUint32(chunkDataStart + 4, true);
      bitsPerSample = view.getUint16(chunkDataStart + 14, true);
      seenFmt = true;
    }

    // Chunks are word-aligned (even byte boundary)
    const advance = 8 + chunkSize + (chunkSize % 2);
    if (advance <= 8) break;
    offset += advance;
  }

  if (
    !seenFmt ||
    dataOffset < 0 ||
    dataSize < 2 ||
    audioFormat !== 1 ||
    bitsPerSample !== 16 ||
    channels < 1 ||
    channels > 2 ||
    sampleRate < 8000 ||
    sampleRate > 192000
  ) {
    return null;
  }

  const sampleCount = Math.floor(dataSize / 2);
  const samples = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = view.getInt16(dataOffset + i * 2, true);
  }

  return {
    sampleRate,
    channels,
    bitsPerSample,
    samples,
    dataByteLength: sampleCount * 2,
  };
}

export function encodeWavPcm16(
  samples: Int16Array,
  sampleRate: number,
  channels = 1
): Uint8Array {
  // Corrupt input refuses to write a header: empty bytes, no throw
  // (a NaN sample rate previously produced a plausible-looking WAV).
  if (!(samples instanceof Int16Array)
    || !Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000
    || !Number.isInteger(channels) || channels < 1 || channels > 2) {
    return new Uint8Array(0);
  }
  const bitsPerSample = 16;
  const dataByteLength = samples.length * 2;
  const out = new Uint8Array(44 + dataByteLength);
  const view = new DataView(out.buffer);

  const writeAscii = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) out[pos + i] = str.charCodeAt(i);
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, (sampleRate * channels * bitsPerSample) / 8, true);
  view.setUint16(32, (channels * bitsPerSample) / 8, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  for (let i = 0; i < samples.length; i++) {
    view.setInt16(44 + i * 2, samples[i], true);
  }

  return out;
}

export interface PcmLoudnessMetrics {
  hasAudio: boolean;
  durationSec: number;
  rmsDb: number;
  /** Approximate integrated speech LUFS (~RMS + 3.0 dB for mono voiceover). */
  estimatedLufs: number;
  peakDb: number;
  clippedSamples: number;
  sampleRate: number;
  channels: number;
}

/**
 * Full-scan deterministic loudness & clipping measurement across every sample
 * (never skips peaks or clips).
 */
export function measurePcm16Loudness(
  samples: Int16Array,
  sampleRate: number,
  channels = 1
): PcmLoudnessMetrics {
  // Unmeasured, never invented: a non-finite/out-of-range sample rate
  // or channel count cannot yield a duration (NaN rate previously
  // reported hasAudio:true with durationSec:NaN).
  // Batch 124: null/non-Int16 samples and a forged/fractional
  // sampleRate read unmeasured, never throw or invent a duration.
  if (
    !(samples instanceof Int16Array) ||
    !Number.isInteger(sampleRate) ||
    sampleRate < 8000 ||
    sampleRate > 192000 ||
    !Number.isInteger(channels) ||
    channels < 1 ||
    channels > 2 ||
    samples.length === 0
  ) {
    return {
      hasAudio: false,
      durationSec: 0,
      rmsDb: -96,
      estimatedLufs: -96,
      peakDb: -96,
      clippedSamples: 0,
      sampleRate,
      channels,
    };
  }

  let sumSquares = 0;
  let peak = 0;
  let clippedSamples = 0;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i] / 32768;
    const abs = Math.abs(s);
    sumSquares += s * s;
    if (abs > peak) peak = abs;
    if (abs >= 0.995) clippedSamples += 1;
  }

  const rms = Math.sqrt(sumSquares / samples.length);
  const rmsDb = rms > 1e-6 ? Math.round(20 * Math.log10(rms) * 10) / 10 : -96;
  const peakDb = peak > 1e-6 ? Math.round(20 * Math.log10(peak) * 10) / 10 : -96;
  const estimatedLufs = rms > 1e-6 ? Math.round((rmsDb + 3.0) * 10) / 10 : -96;
  // 2dp: 1dp rounded a 0.04s take to durationSec 0 with
  // hasAudio:true (batch34 hunt) — duration is measured, not erased.
  const durationSec = Math.round((samples.length / (sampleRate * channels)) * 100) / 100;

  return {
    // Pure silence is measured duration with no audio, not hasAudio.
    hasAudio: peak > 0,
    durationSec,
    rmsDb,
    estimatedLufs,
    peakDb,
    clippedSamples,
    sampleRate,
    channels,
  };
}

export function measureWavBase64Loudness(audioWavBase64?: string): PcmLoudnessMetrics {
  if (!audioWavBase64 || audioWavBase64.length < 80) {
    return {
      hasAudio: false,
      durationSec: 0,
      rmsDb: -96,
      estimatedLufs: -96,
      peakDb: -96,
      clippedSamples: 0,
      sampleRate: 24000,
      channels: 1,
    };
  }
  try {
    const parsed = parseWavPcm16(base64ToBytes(audioWavBase64));
    if (!parsed) {
      return {
        hasAudio: false,
        durationSec: 0,
        rmsDb: -96,
        estimatedLufs: -96,
        peakDb: -96,
        clippedSamples: 0,
        sampleRate: 24000,
        channels: 1,
      };
    }
    return measurePcm16Loudness(parsed.samples, parsed.sampleRate, parsed.channels);
  } catch {
    return {
      hasAudio: false,
      durationSec: 0,
      rmsDb: -96,
      estimatedLufs: -96,
      peakDb: -96,
      clippedSamples: 0,
      sampleRate: 24000,
      channels: 1,
    };
  }
}

/**
 * Normalizes a 16-bit PCM WAV voiceover to ~-19 dBFS RMS (~-16 LUFS speech)
 * with a smooth soft-knee peak limiter capped at -1.5 dBFS so peak <= -1.5 dBFS
 * and clippedSamples === 0 are guaranteed.
 */
export function normalizeWavBase64(
  wavBase64: string,
  options: { targetRmsDb?: number; peakCeilingDb?: number } = {}
): {
  normalizedBase64: string;
  report: AudioLoudnessReport;
} {
  // Batch 124: throwing opts getters read unmeasured (input
  // untouched, normalized:false), never throw echoing.
  try {
    return normalizeWavBase64Inner(wavBase64, options);
  } catch {
    return {
      normalizedBase64: typeof wavBase64 === 'string' ? wavBase64 : '',
      report: {
        preRmsDb: -96, prePeakDb: -96, preClipped: 0, rmsDb: -96,
        estimatedLufs: -96, peakDb: -96, clippedSamples: 0,
        normalized: false, durationSec: 0,
      },
    };
  }
}

function normalizeWavBase64Inner(
  wavBase64: string,
  options: { targetRmsDb?: number; peakCeilingDb?: number } = {}
): {
  normalizedBase64: string;
  report: AudioLoudnessReport;
} {
  const opts = isRec(options) ? options : {};
  const targetRmsDb = opts.targetRmsDb ?? -19.0; // ~ -16.0 LUFS for mono voice
  const peakCeilingDb = opts.peakCeilingDb ?? -1.5; // ~ 0.8414 full-scale headroom
  if (typeof wavBase64 !== 'string' || wavBase64.length === 0) {
    return {
      normalizedBase64: '',
      report: {
        preRmsDb: -96, prePeakDb: -96, preClipped: 0, rmsDb: -96,
        estimatedLufs: -96, peakDb: -96, clippedSamples: 0,
        normalized: false, durationSec: 0,
      },
    };
  }

  const rawBytes = base64ToBytes(wavBase64);
  const parsed = parseWavPcm16(rawBytes);
  if (!parsed || parsed.samples.length === 0) {
    return {
      normalizedBase64: wavBase64,
      report: {
        preRmsDb: -96,
        prePeakDb: -96,
        preClipped: 0,
        rmsDb: -96,
        estimatedLufs: -96,
        peakDb: -96,
        clippedSamples: 0,
        normalized: false,
        durationSec: 0,
      },
    };
  }

  const before = measurePcm16Loudness(parsed.samples, parsed.sampleRate, parsed.channels);

  // Corrupt parameters block before any sample is touched: NaN target/
  // ceiling previously silenced the voice (RMS -96) while reporting
  // normalized:true, and a positive ceiling broke the no-clipping
  // guarantee. Ranges match the batch28 normalize-params audit.
  // Silence likewise has nothing to normalize. Either way the input
  // is returned untouched and normalized:false.
  const paramsValid =
    Number.isFinite(targetRmsDb) &&
    targetRmsDb >= -40 &&
    targetRmsDb <= -6 &&
    Number.isFinite(peakCeilingDb) &&
    peakCeilingDb >= -12 &&
    peakCeilingDb <= 0 &&
    targetRmsDb < peakCeilingDb;
  if (!paramsValid || !before.hasAudio) {
    return {
      normalizedBase64: wavBase64,
      report: {
        preRmsDb: before.rmsDb,
        prePeakDb: before.peakDb,
        preClipped: before.clippedSamples,
        rmsDb: before.rmsDb,
        estimatedLufs: before.estimatedLufs,
        peakDb: before.peakDb,
        clippedSamples: before.clippedSamples,
        normalized: false,
        durationSec: before.durationSec,
      },
    };
  }

  // Measure active speech RMS (ignoring silent gaps below -45 dBFS) for consistent dialogue loudness
  let activeSumSq = 0;
  let activeCount = 0;
  for (let i = 0; i < parsed.samples.length; i++) {
    const s = parsed.samples[i] / 32768;
    if (Math.abs(s) >= 0.0056) {
      activeSumSq += s * s;
      activeCount += 1;
    }
  }
  const speechRms =
    activeCount > parsed.samples.length * 0.05
      ? Math.sqrt(activeSumSq / activeCount)
      : Math.pow(10, before.rmsDb / 20);
  const targetRmsLin = Math.pow(10, targetRmsDb / 20);

  // Compute gain, clamped to avoid amplifying pure silence
  const rawGain = speechRms > 1e-4 ? targetRmsLin / speechRms : 1.0;
  const gain = Math.max(0.25, Math.min(6.0, rawGain));

  const ceiling = Math.pow(10, peakCeilingDb / 20); // ~0.8414 at -1.5 dBFS
  const knee = ceiling * 0.72; // soft limiting starts smoothly below ceiling
  const maxInt16 = Math.floor(ceiling * 32767);

  const outSamples = new Int16Array(parsed.samples.length);
  for (let i = 0; i < parsed.samples.length; i++) {
    const x = (parsed.samples[i] / 32768) * gain;
    const absX = Math.abs(x);
    let y: number;
    if (absX <= knee) {
      y = x;
    } else {
      // Smooth tanh saturation from knee up to strict ceiling (zero harsh digital clipping)
      const excess = (absX - knee) / Math.max(1e-6, ceiling - knee);
      const limitedMag = knee + (ceiling - knee) * Math.tanh(excess);
      y = Math.sign(x) * Math.min(ceiling, limitedMag);
    }
    const q = Math.round(y * 32767);
    outSamples[i] = Math.max(-maxInt16, Math.min(maxInt16, q));
  }

  const after = measurePcm16Loudness(outSamples, parsed.sampleRate, parsed.channels);
  // Batch 35 (batch34 hunt): normalized:true was claimed when the
  // gain clamp missed the target by ~15dB (quiet take -> -34.7dB
  // vs -19 target) and when the input was already clipped
  // (limiting hides baked-in distortion, it cannot un-clip it).
  // The processed audio is still returned, but the verdict is
  // honest: normalized only when active-speech RMS lands within
  // 1.5dB of target, peak respects the ceiling, and neither the
  // input nor the output clipped.
  let afterActiveSumSq = 0;
  let afterActiveCount = 0;
  for (let i = 0; i < outSamples.length; i++) {
    const v = outSamples[i] / 32768;
    if (Math.abs(v) >= 0.0056) { afterActiveSumSq += v * v; afterActiveCount += 1; }
  }
  const afterSpeechRmsDb = afterActiveCount > outSamples.length * 0.05
    ? 20 * Math.log10(Math.sqrt(afterActiveSumSq / afterActiveCount))
    : after.rmsDb;
  const normalized = before.clippedSamples === 0
    && after.clippedSamples === 0
    && after.peakDb <= peakCeilingDb + 0.11
    && Math.abs(afterSpeechRmsDb - targetRmsDb) <= 1.5;
  const encoded = encodeWavPcm16(outSamples, parsed.sampleRate, parsed.channels);

  return {
    normalizedBase64: bytesToBase64(encoded),
    report: {
      preRmsDb: before.rmsDb,
      prePeakDb: before.peakDb,
      preClipped: before.clippedSamples,
      rmsDb: after.rmsDb,
      estimatedLufs: after.estimatedLufs,
      peakDb: after.peakDb,
      clippedSamples: after.clippedSamples,
      normalized,
      durationSec: after.durationSec,
    },
  };
}

export interface BpmDetectionResult {
  bpm: number | null;
  confidence: number;
  beatIntervalSec: number | null;
  detected: boolean;
  note: string;
  beatTimestampsSec?: number[];
  detectorMethod?: string;
}

export const BEAT_DETECTOR_METHOD_LABEL =
  'Energy onset-flux & autocorrelation in TypeScript/FFmpeg PCM (fallback — Python librosa not installed)';

/**
 * Extracts concrete beat peak timestamps (in seconds) using half-wave rectified PCM energy onset flux
 * locked near detected BPM periodicity, falling back cleanly when no rhythmic pulse exists.
 */
export function detectBeatTimestampsFromPcm16(
  samples: Int16Array,
  sampleRate = 22050,
  bpmHint?: number | null
): number[] {
  // Batch 124: null/non-Int16 samples or forged/fractional
  // sampleRate read no beats, never throw/detect.
  if (!(samples instanceof Int16Array)
    || !Number.isInteger(sampleRate)
    || sampleRate < 8000 || sampleRate > 192000) return [];
  const winSize = 1024;
  const hopSize = 256;
  const maxAnalyze = Math.min(samples.length, sampleRate * 45);
  const frameCount = Math.floor((maxAnalyze - winSize) / hopSize);
  if (frameCount < 32) return [];

  const energies = new Float64Array(frameCount);
  let meanEnergy = 0;
  for (let f = 0; f < frameCount; f++) {
    const base = f * hopSize;
    let sumSq = 0;
    for (let i = 0; i < winSize; i++) {
      const v = samples[base + i] / 32768;
      sumSq += v * v;
    }
    energies[f] = Math.sqrt(sumSq / winSize);
    meanEnergy += energies[f];
  }
  meanEnergy /= Math.max(1, frameCount);
  if (meanEnergy < 0.004) return [];

  const onset = new Float64Array(frameCount);
  for (let f = 1; f < frameCount; f++) {
    const diff = energies[f] - energies[f - 1];
    onset[f] = diff > 0 ? diff : 0;
  }

  // Adaptive local threshold + refractory period synced to BPM (or 0.28s floor)
  const minGapSec = bpmHint && bpmHint >= 60 && bpmHint <= 200 ? Math.max(0.24, (60 / bpmHint) * 0.72) : 0.28;
  const minGapFrames = Math.max(4, Math.floor((minGapSec * sampleRate) / hopSize));

  const peaks: number[] = [];
  let lastPeakFrame = -minGapFrames;

  for (let f = 2; f < frameCount - 2; f++) {
    const lo = Math.max(0, f - 10);
    const hi = Math.min(frameCount - 1, f + 10);
    let localSum = 0;
    for (let k = lo; k <= hi; k++) localSum += onset[k];
    const localMean = localSum / (hi - lo + 1);
    const threshold = Math.max(meanEnergy * 0.08, localMean * 1.65);

    if (
      onset[f] > threshold &&
      onset[f] >= onset[f - 1] &&
      onset[f] >= onset[f + 1] &&
      f - lastPeakFrame >= minGapFrames
    ) {
      const sec = Math.round(((f * hopSize) / sampleRate) * 100) / 100;
      peaks.push(sec);
      lastPeakFrame = f;
    }
  }

  // If BPM is known and grid beats fill missing quiet bars smoothly, merge nearest grid anchors
  if (bpmHint && bpmHint >= 60 && bpmHint <= 200) {
    const beatSec = 60 / bpmHint;
    const totalSec = maxAnalyze / sampleRate;
    const firstPhase = peaks.length > 0 ? peaks[0] % beatSec : 0;
    const merged: number[] = [];
    for (let t = firstPhase; t < totalSec; t += beatSec) {
      const nearestObserved = peaks.find((p) => Math.abs(p - t) <= beatSec * 0.28);
      merged.push(Math.round((nearestObserved ?? t) * 100) / 100);
    }
    return merged;
  }

  return peaks;
}

/**
 * Deterministic onset-energy autocorrelation BPM detector on mono 16-bit PCM.
 * Honestly returns `detected: false, bpm: null` when audio is ambient/silent/unmetered.
 */
export function detectBpmFromPcm16(
  samples: Int16Array,
  sampleRate = 22050
): BpmDetectionResult {
  // Batch 124: forged sampleRate (2999) previously detected a
  // bpm; null samples threw. Both read detected:false.
  if (!(samples instanceof Int16Array)
    || !Number.isInteger(sampleRate)
    || sampleRate < 8000 || sampleRate > 192000) {
    return {
      bpm: null, confidence: 0, beatIntervalSec: null,
      detected: false, beatTimestampsSec: [],
      detectorMethod: BEAT_DETECTOR_METHOD_LABEL,
      note: 'Audio samples or sample rate corrupt/unmeasured — BPM not detected; falling back to timed scene cuts.',
    };
  }
  const minSamples = sampleRate * 4; // Need at least 4s of audio for reliable tempo
  if (samples.length < minSamples) {
    return {
      bpm: null,
      confidence: 0,
      beatIntervalSec: null,
      detected: false,
      beatTimestampsSec: [],
      detectorMethod: BEAT_DETECTOR_METHOD_LABEL,
      note: 'Audio too short (<4s) for BPM detection — falling back to timed scene cuts.',
    };
  }

  // Analyze up to 30 seconds from the middle/active portion
  const maxAnalyze = Math.min(samples.length, sampleRate * 30);
  const startOffset = samples.length > maxAnalyze ? Math.floor((samples.length - maxAnalyze) / 3) : 0;
  const winSize = 1024;
  const hopSize = 256;
  const frameCount = Math.floor((maxAnalyze - winSize) / hopSize);
  if (frameCount < 64) {
    return {
      bpm: null,
      confidence: 0,
      beatIntervalSec: null,
      detected: false,
      beatTimestampsSec: [],
      detectorMethod: BEAT_DETECTOR_METHOD_LABEL,
      note: 'Insufficient frames for BPM detection — falling back to timed scene cuts.',
    };
  }

  // Frame RMS energy envelope
  const energies = new Float64Array(frameCount);
  let totalEnergy = 0;
  for (let f = 0; f < frameCount; f++) {
    const base = startOffset + f * hopSize;
    let sumSq = 0;
    for (let i = 0; i < winSize; i++) {
      const v = samples[base + i] / 32768;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / winSize);
    energies[f] = rms;
    totalEnergy += rms;
  }

  const meanEnergy = totalEnergy / frameCount;
  if (meanEnergy < 0.004) {
    return {
      bpm: null,
      confidence: 0,
      beatIntervalSec: null,
      detected: false,
      beatTimestampsSec: [],
      detectorMethod: BEAT_DETECTOR_METHOD_LABEL,
      note: 'Track is near-silent — BPM not detected; falling back to timed scene cuts.',
    };
  }

  let varianceSum = 0;
  for (let f = 0; f < frameCount; f++) {
    const d = energies[f] - meanEnergy;
    varianceSum += d * d;
  }
  const energyCv = Math.sqrt(varianceSum / frameCount) / meanEnergy;
  if (energyCv < 0.06) {
    return {
      bpm: null,
      confidence: 0,
      beatIntervalSec: null,
      detected: false,
      beatTimestampsSec: [],
      detectorMethod: BEAT_DETECTOR_METHOD_LABEL,
      note: 'Steady ambient pad/drone with no rhythmic pulse — BPM not detected; falling back to timed scene cuts.',
    };
  }

  // Half-wave rectified onset strength (positive energy flux)
  const onset = new Float64Array(frameCount);
  for (let f = 1; f < frameCount; f++) {
    const diff = energies[f] - energies[f - 1];
    onset[f] = diff > 0 ? diff : 0;
  }

  // Subtract local moving mean (12-frame window) to emphasize crisp rhythmic transients
  const centered = new Float64Array(frameCount);
  let onsetEnergy = 0;
  for (let f = 0; f < frameCount; f++) {
    const lo = Math.max(0, f - 6);
    const hi = Math.min(frameCount - 1, f + 6);
    let localSum = 0;
    for (let k = lo; k <= hi; k++) localSum += onset[k];
    const localMean = localSum / (hi - lo + 1);
    const v = Math.max(0, onset[f] - localMean);
    centered[f] = v;
    onsetEnergy += v * v;
  }

  if (onsetEnergy < 1e-8) {
    return {
      bpm: null,
      confidence: 0,
      beatIntervalSec: null,
      detected: false,
      beatTimestampsSec: [],
      detectorMethod: BEAT_DETECTOR_METHOD_LABEL,
      note: 'No rhythmic transients detected (ambient drone/pad) — falling back to timed scene cuts.',
    };
  }

  const fps = sampleRate / hopSize;
  const minBpm = 72;
  const maxBpm = 168;
  const minLag = Math.max(4, Math.floor((60 * fps) / maxBpm));
  const maxLag = Math.min(Math.floor(frameCount / 2), Math.ceil((60 * fps) / minBpm));

  if (maxLag <= minLag) {
    return {
      bpm: null,
      confidence: 0,
      beatIntervalSec: null,
      detected: false,
      beatTimestampsSec: [],
      detectorMethod: BEAT_DETECTOR_METHOD_LABEL,
      note: 'Could not compute tempo lag range — falling back to timed scene cuts.',
    };
  }

  const rawCorr = new Float64Array(maxLag + 1);
  let sumCorr = 0;
  let corrCount = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let dot = 0;
    const len = frameCount - lag;
    for (let i = 0; i < len; i++) {
      dot += centered[i] * centered[i + lag];
    }
    const norm = dot / Math.max(1, len);
    rawCorr[lag] = norm;
    sumCorr += norm;
    corrCount += 1;
  }

  const meanCorr = sumCorr / Math.max(1, corrCount);
  if (meanCorr <= 1e-10) {
    return {
      bpm: null,
      confidence: 0,
      beatIntervalSec: null,
      detected: false,
      beatTimestampsSec: [],
      detectorMethod: BEAT_DETECTOR_METHOD_LABEL,
      note: 'No steady rhythmic pulse detected — falling back to timed scene cuts.',
    };
  }

  // Score lags with harmonic support (lag + 2*lag) and gentle preference for 90-148 BPM band
  let bestLag = minLag;
  let bestScore = -1;
  let bestRawPeak = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * fps) / lag;
    const harmonic2 = lag * 2 <= maxLag ? rawCorr[lag * 2] * 0.45 : 0;
    const subHarmonic = Math.round(lag / 2) >= minLag ? rawCorr[Math.round(lag / 2)] * 0.25 : 0;
    // Gentle Gaussian prior centered around 120 BPM (avoids spurious 72/168 edge bias)
    const tempoPrior = 0.85 + 0.15 * Math.exp(-Math.pow((bpm - 120) / 42, 2));
    const score = (rawCorr[lag] + harmonic2 + subHarmonic) * tempoPrior;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
      bestRawPeak = rawCorr[lag];
    }
  }

  const peakToMean = bestRawPeak / Math.max(1e-10, meanCorr);
  const confidence = Math.round(Math.min(1, Math.max(0, (peakToMean - 1.0) / 3.0)) * 100) / 100;

  if (peakToMean < 1.65) {
    return {
      bpm: null,
      confidence,
      beatIntervalSec: null,
      detected: false,
      beatTimestampsSec: [],
      detectorMethod: BEAT_DETECTOR_METHOD_LABEL,
      note: `Weak tempo periodicity (ratio ${peakToMean.toFixed(2)}) — BPM not detected; falling back to timed scene cuts.`,
    };
  }

  const detectedBpm = Math.round((60 * fps) / bestLag);
  const beatIntervalSec = Math.round((60 / detectedBpm) * 1000) / 1000;
  const beatTimestampsSec = detectBeatTimestampsFromPcm16(samples, sampleRate, detectedBpm);

  return {
    bpm: detectedBpm,
    confidence,
    beatIntervalSec,
    detected: true,
    beatTimestampsSec,
    detectorMethod: BEAT_DETECTOR_METHOD_LABEL,
    note: `Detected ${detectedBpm} BPM (confidence ${Math.round(confidence * 100)}%, 1 beat = ${beatIntervalSec}s, ${beatTimestampsSec.length} beat markers) via ${BEAT_DETECTOR_METHOD_LABEL}.`,
  };
}

/**
 * Snaps scene durations to target Auto Theme / ThemePack pacing and exact musical beat/bar
 * multiples (or real observed beat timestamps) when music exists.
 */
export function alignScenesToBeatGrid(
  scenes: ReelScene[],
  bpm: number | null | undefined,
  options?: { targetSceneSec?: number; beatTimestampsSec?: number[] }
): {
  scenes: ReelScene[];
  beatSynced: boolean;
  beatSyncNote: string;
} {
  // Batch 124: throwing scene/opts getters read dropped/
  // unmeasured (no scenes, not beat-synced), never throw echoing.
  try {
    return alignScenesToBeatGridInner(scenes, bpm, options);
  } catch {
    return {
      scenes: [],
      beatSynced: false,
      beatSyncNote: 'Scene list or alignment options corrupt (unreadable field) — alignment unmeasured, nothing beat-synced.',
    };
  }
}

function alignScenesToBeatGridInner(
  scenes: ReelScene[],
  bpm: number | null | undefined,
  options?: { targetSceneSec?: number; beatTimestampsSec?: number[] }
): {
  scenes: ReelScene[];
  beatSynced: boolean;
  beatSyncNote: string;
} {
  const opts = isRec(options) ? options : {};
  // Getter-safe opts snapshot: unreadable pacing/beats read
  // unmeasured (disclosed below), never throw echoing.
  let optsUnreadable = false;
  const readOpt = (key: string): unknown => {
    try { return (opts as Record<string, unknown>)[key]; } catch { optsUnreadable = true; return undefined; }
  };
  const rawTarget = readOpt('targetSceneSec');
  const rawBeats = readOpt('beatTimestampsSec');
  const targetPacing =
    typeof rawTarget === 'number' && Number.isFinite(rawTarget)
      && rawTarget > 0
      ? Math.max(1.8, Math.min(8.5, rawTarget))
      : null;

  // Screen before aligning: corrupt entries and (without explicit
  // pacing) NaN/corrupt durations are dropped, phone/guarantee/
  // injection lines are withheld — all disclosed in the note,
  // never preserved verbatim and never silently re-timed.
  const rawScenes = Array.isArray(scenes) ? scenes : null;
  let dropped = rawScenes ? Math.max(0, rawScenes.length - 100) : 0;
  let withheldLines = 0;
  const cleanScenes: ReelScene[] = [];
  const sceneLimit = Math.min(rawScenes?.length ?? 0, 100);
  for (let idx = 0; idx < sceneLimit; idx++) {
    // Getter-safe per-scene snapshot: an unreadable scene is
    // dropped (disclosed); readable scenes still align.
    let entry: Record<string, unknown>;
    try {
      const rawEntry: unknown = rawScenes?.[idx];
      if (!isRec(rawEntry)) { dropped++; continue; }
      entry = { ...rawEntry, durationSec: rawEntry.durationSec,
        voiceoverLine: rawEntry.voiceoverLine,
        onScreenCaption: rawEntry.onScreenCaption };
    } catch { dropped++; continue; }
    const durationOk = typeof entry.durationSec === 'number'
      && Number.isFinite(entry.durationSec)
      && entry.durationSec > 0 && entry.durationSec <= 600;
    if (!durationOk && !targetPacing) { dropped++; continue; }
    const scene = { ...entry } as unknown as ReelScene;
    for (const field of ['voiceoverLine', 'onScreenCaption'] as const) {
      const line = entry[field];
      if (typeof line !== 'string' || line.length > 2000 || unsafeLine(line)) {
        if (line !== '' && line !== undefined) withheldLines++;
        scene[field] = '';
      }
    }
    cleanScenes.push(scene);
  }
  const disclosure = [
    dropped ? `${dropped} corrupt scene(s) dropped (entry/duration unmeasured).` : '',
    withheldLines ? `${withheldLines} sensitive/guarantee/injection line(s) withheld.` : '',
    rawScenes === null ? 'Scene list was missing or corrupt — alignment unmeasured.' : '',
    optsUnreadable ? 'Alignment options corrupt (unreadable field) — pacing/beats unmeasured.' : '',
  ].filter(Boolean).join(' ');
  const withDisclosure = (note: string): string =>
    disclosure ? `${note} ${disclosure}` : note;

  if (typeof bpm !== 'number' || !Number.isFinite(bpm) || bpm < 60 || bpm > 200 || cleanScenes.length === 0) {
    const timedScenes = cleanScenes.map((s) => ({
      ...s,
      durationSec: targetPacing ? Math.round(targetPacing * 10) / 10 : s.durationSec,
      beatSynced: false,
      beatCount: undefined,
    }));
    return {
      scenes: timedScenes,
      beatSynced: false,
      beatSyncNote: withDisclosure(targetPacing
        ? `Timed cuts at ${targetPacing.toFixed(1)}s/scene per Auto Theme pacing (no BPM track detected).`
        : 'BPM not detected — using timed scene cuts.'),
    };
  }

  const beatSec = 60 / bpm;
  // Prefer 4-beat bars (standard musical phrase) or 2-beat half-bars for slower tempos (< 82 BPM) or fast pacing (< 3.0s)
  const stepBeats = beatSec * 4 > 3.1 || (targetPacing !== null && targetPacing < 3.0) ? 2 : 4;
  const observedBeats = Array.isArray(rawBeats)
    ? rawBeats.slice(0, 5000).filter(
      (b): b is number => typeof b === 'number' && Number.isFinite(b) && b >= 0 && b <= 3600)
    : [];
  let timelineCursor = 0;

  const aligned = cleanScenes.map((sc) => {
    const baseDur = targetPacing ?? sc.durationSec ?? 5;
    const targetSec = Math.max(2.0, Math.min(8.5, baseDur));
    const rawSteps = Math.max(1, Math.round(targetSec / (beatSec * stepBeats)));
    let beats = rawSteps * stepBeats;
    let snappedSec = beats * beatSec;

    // Keep each scene comfortably readable inside [2.0s, 8.5s]
    const minSceneSec = targetPacing && targetPacing < 2.5 ? 2.0 : 2.5;
    while (snappedSec < minSceneSec) {
      beats += stepBeats;
      snappedSec = beats * beatSec;
    }
    while (snappedSec > 8.5 && beats > stepBeats) {
      beats -= stepBeats;
      snappedSec = beats * beatSec;
    }

    // If actual PCM onset beat timestamps exist, fine-snap cut boundary within ±0.12s of an observed onset
    if (observedBeats.length > 0) {
      const targetEnd = timelineCursor + snappedSec;
      const nearby = observedBeats.find((bt) => Math.abs(bt - targetEnd) <= 0.12);
      if (nearby && nearby - timelineCursor >= 1.8) {
        snappedSec = nearby - timelineCursor;
      }
    }

    const roundedSec = Math.round(snappedSec * 100) / 100;
    timelineCursor += roundedSec;

    return {
      ...sc,
      durationSec: roundedSec,
      beatCount: beats,
      beatSynced: true,
    };
  });

  const totalSec = Math.round(aligned.reduce((s, sc) => s + sc.durationSec, 0) * 100) / 100;
  return {
    scenes: aligned,
    beatSynced: true,
    beatSyncNote: withDisclosure(`Scene cuts snapped to ${bpm} BPM (${stepBeats}-beat bars · 1 beat = ${(60 / bpm).toFixed(2)}s · total ${totalSec}s${
      targetPacing ? ` · pacing target ${targetPacing.toFixed(1)}s/scene` : ''
    }) via ${BEAT_DETECTOR_METHOD_LABEL}.`),
  };
}

/**
 * SSRF guard for downloading remote stock media on the server.
 * Only permits public HTTPS URLs with no credentials or private/loopback hostnames.
 */
export function isSafeRemoteMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    // Trailing dot is the same host to a resolver (localhost. ==
    // localhost); strip it before every check.
    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host === 'local' ||
      host.endsWith('.local') ||
      host === 'internal' ||
      host.endsWith('.internal') ||
      host.endsWith('.home.arpa')
    ) {
      return false;
    }
    // Block IPv6 literals outright (not parsed/validated here).
    if (host.includes(':')) return false;
    // Block non-public IPv4: loopback, link-local (cloud metadata
    // 169.254.169.254), RFC1918, CGNAT shared-address 100.64/10,
    // special-purpose/benchmarking, multicast 224/4 and reserved/
    // broadcast 240/4 (incl. 255.255.255.255). Integer/hex/octal
    // forms are normalised to dotted-quad by URL parsing.
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const [a, b, c, d] = ipv4.slice(1).map(Number);
      if ([a, b, c, d].some((n) => n > 255)) return false;
      if (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        (a === 100 && b >= 64 && b <= 127) ||
        (a === 192 && b === 0) ||
        (a === 198 && (b === 18 || b === 19)) ||
        a >= 224
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}
