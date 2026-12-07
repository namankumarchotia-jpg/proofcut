import type { AudioLoudnessReport, ReelScene } from '../types/studio';

export interface GeminiTtsVoiceOption {
  name: string;
  label: string;
  description: string;
}

export const GEMINI_TTS_VOICES: GeminiTtsVoiceOption[] = [
  { name: 'Charon', label: 'Charon (Default · Calm Low)', description: 'Calm, grounded 11 PM friend tone' },
  { name: 'Kore', label: 'Kore (Clear Neutral)', description: 'Crisp, clear conversational delivery' },
  { name: 'Puck', label: 'Puck (Conversational)', description: 'Slightly lighter, natural everyday cadence' },
  { name: 'Fenrir', label: 'Fenrir (Direct Deep)', description: 'Firmer, direct spoken-word pacing' },
  { name: 'Aoede', label: 'Aoede (Warm Natural)', description: 'Warm, relaxed storytelling cadence' },
  { name: 'Zephyr', label: 'Zephyr (Soft Even)', description: 'Gentle, low-glare late-night narration' },
];

export const VALID_GEMINI_TTS_VOICE_NAMES = new Set(GEMINI_TTS_VOICES.map((v) => v.name));

export function sanitizeGeminiVoiceName(voiceName?: string): string {
  if (voiceName && VALID_GEMINI_TTS_VOICE_NAMES.has(voiceName)) {
    return voiceName;
  }
  return 'Charon';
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
  if (bytes.length < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff !== 'RIFF' || wave !== 'WAVE') return null;

  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;
  let audioFormat = 1;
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

    if (chunkId === 'fmt ' && chunkDataStart + 16 <= bytes.length) {
      audioFormat = view.getUint16(chunkDataStart, true);
      channels = view.getUint16(chunkDataStart + 2, true) || 1;
      sampleRate = view.getUint32(chunkDataStart + 4, true) || 24000;
      bitsPerSample = view.getUint16(chunkDataStart + 14, true) || 16;
    } else if (chunkId === 'data') {
      dataOffset = chunkDataStart;
      dataSize = Math.min(chunkSize, bytes.length - chunkDataStart);
      break;
    }

    // Chunks are word-aligned (even byte boundary)
    const advance = 8 + chunkSize + (chunkSize % 2);
    if (advance <= 8) break;
    offset += advance;
  }

  if (dataOffset < 0 || dataSize < 2 || audioFormat !== 1 || bitsPerSample !== 16) {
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
  if (samples.length === 0) {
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
  const durationSec = Math.round((samples.length / Math.max(1, sampleRate * channels)) * 10) / 10;

  return {
    hasAudio: true,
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
  const targetRmsDb = options.targetRmsDb ?? -19.0; // ~ -16.0 LUFS for mono voice
  const peakCeilingDb = options.peakCeilingDb ?? -1.5; // ~ 0.8414 full-scale headroom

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
      normalized: true,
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
  const targetPacing =
    options?.targetSceneSec && Number.isFinite(options.targetSceneSec)
      ? Math.max(1.8, Math.min(8.5, options.targetSceneSec))
      : null;

  if (!bpm || !Number.isFinite(bpm) || bpm < 60 || bpm > 200 || scenes.length === 0) {
    const timedScenes = scenes.map((s) => ({
      ...s,
      durationSec: targetPacing ? Math.round(targetPacing * 10) / 10 : s.durationSec,
      beatSynced: false,
      beatCount: undefined,
    }));
    return {
      scenes: timedScenes,
      beatSynced: false,
      beatSyncNote: targetPacing
        ? `Timed cuts at ${targetPacing.toFixed(1)}s/scene per Auto Theme pacing (no BPM track detected).`
        : 'BPM not detected — using timed scene cuts.',
    };
  }

  const beatSec = 60 / bpm;
  // Prefer 4-beat bars (standard musical phrase) or 2-beat half-bars for slower tempos (< 82 BPM) or fast pacing (< 3.0s)
  const stepBeats = beatSec * 4 > 3.1 || (targetPacing !== null && targetPacing < 3.0) ? 2 : 4;
  const observedBeats = Array.isArray(options?.beatTimestampsSec) ? options!.beatTimestampsSec! : [];
  let timelineCursor = 0;

  const aligned = scenes.map((sc) => {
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
    beatSyncNote: `Scene cuts snapped to ${bpm} BPM (${stepBeats}-beat bars · 1 beat = ${(60 / bpm).toFixed(2)}s · total ${totalSec}s${
      targetPacing ? ` · pacing target ${targetPacing.toFixed(1)}s/scene` : ''
    }) via ${BEAT_DETECTOR_METHOD_LABEL}.`,
  };
}

/**
 * SSRF guard for downloading real Openverse audio tracks on the server.
 * Only permits public HTTPS URLs with no credentials or private/loopback hostnames.
 */
export function isSafeOpenverseAudioUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return false;
    }
    // Block IPv4 loopback, link-local (cloud metadata 169.254.169.254), RFC1918 private ranges, IPv6 literals
    if (host.includes(':')) return false;
    if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
