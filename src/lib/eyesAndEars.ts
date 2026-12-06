import type {
  AudioActivitySegment,
  AudioLoudnessReport,
  ClipEyesAndEarsReport,
  TraceableScoreCitation,
  TranscriptEvidenceLine,
  VisionFrameObservation,
} from '../types/studio';

export interface NonSpeechAudioAnalysis {
  segments: AudioActivitySegment[];
  silenceRatioPct: number;
  speechRatioPct: number;
  musicOrTonalRatioPct: number;
  emphasisPeaksCount: number;
  summary: string;
}

/**
 * Real deterministic PCM-16 audio activity & non-speech sound detector.
 * Measures 0.5-second windows of RMS energy, zero-crossing rate (ZCR), and peak-to-average
 * crest factor to classify silence, speech, music/sustained bed, and emphasis/percussive bursts.
 */
export function analyzeAudioSegmentsFromPcm16(
  samples: Int16Array,
  sampleRate: number
): NonSpeechAudioAnalysis {
  if (samples.length === 0 || sampleRate <= 0) {
    return {
      segments: [],
      silenceRatioPct: 100,
      speechRatioPct: 0,
      musicOrTonalRatioPct: 0,
      emphasisPeaksCount: 0,
      summary: 'No PCM audio samples available (sound-off / text-led).',
    };
  }

  const windowSamples = Math.max(1, Math.floor(sampleRate * 0.5));
  const rawWindows: Array<{
    startSec: number;
    endSec: number;
    rmsDb: number;
    peakDb: number;
    zcr: number;
  }> = [];

  for (let offset = 0; offset < samples.length; offset += windowSamples) {
    const end = Math.min(samples.length, offset + windowSamples);
    const len = end - offset;
    if (len < Math.floor(sampleRate * 0.1)) break;

    let sumSq = 0;
    let peak = 0;
    let crossings = 0;
    let prev = samples[offset];
    for (let i = offset; i < end; i++) {
      const s = samples[i];
      const norm = s / 32768;
      sumSq += norm * norm;
      const abs = Math.abs(norm);
      if (abs > peak) peak = abs;
      if ((s >= 0 && prev < 0) || (s < 0 && prev >= 0)) crossings++;
      prev = s;
    }

    const rms = Math.sqrt(sumSq / len);
    const rmsDb = rms > 1e-6 ? Number((20 * Math.log10(rms)).toFixed(1)) : -60;
    const peakDb = peak > 1e-6 ? Number((20 * Math.log10(peak)).toFixed(1)) : -60;
    const zcr = crossings / len;
    rawWindows.push({
      startSec: Number((offset / sampleRate).toFixed(2)),
      endSec: Number((end / sampleRate).toFixed(2)),
      rmsDb,
      peakDb,
      zcr,
    });
  }

  if (rawWindows.length === 0) {
    return {
      segments: [],
      silenceRatioPct: 100,
      speechRatioPct: 0,
      musicOrTonalRatioPct: 0,
      emphasisPeaksCount: 0,
      summary: 'Audio shorter than 0.1s — unable to classify segments.',
    };
  }

  const activeDb = rawWindows.filter((w) => w.rmsDb > -42).map((w) => w.rmsDb);
  const medianActiveDb =
    activeDb.length > 0
      ? activeDb.sort((a, b) => a - b)[Math.floor(activeDb.length / 2)]
      : -24;

  let silenceWindows = 0;
  let speechWindows = 0;
  let musicWindows = 0;
  let emphasisPeaksCount = 0;

  const classified: AudioActivitySegment[] = rawWindows.map((w) => {
    const crestDb = w.peakDb - w.rmsDb;
    if (w.rmsDb <= -42) {
      silenceWindows++;
      return {
        startSec: w.startSec,
        endSec: w.endSec,
        kind: 'silence',
        rmsDb: w.rmsDb,
        note: `Quiet/pause (${w.rmsDb} dBFS)`,
      };
    }
    if (w.rmsDb >= medianActiveDb + 4.5 && w.peakDb >= -6) {
      emphasisPeaksCount++;
      return {
        startSec: w.startSec,
        endSec: w.endSec,
        kind: 'emphasis_or_burst',
        rmsDb: w.rmsDb,
        note: `High-energy peak / emphasis or burst (${w.rmsDb} dBFS, peak ${w.peakDb} dBFS)`,
      };
    }
    // Speech typically has moderate-to-high ZCR and dynamic crest factor (> 8.5 dB);
    // sustained music/beats often have denser sustained RMS with lower crest or steady rhythm.
    if (w.zcr >= 0.045 && w.zcr <= 0.28 && crestDb >= 8.0) {
      speechWindows++;
      return {
        startSec: w.startSec,
        endSec: w.endSec,
        kind: 'speech',
        rmsDb: w.rmsDb,
        note: `Vocal/speech cadence (${w.rmsDb} dBFS, crest ${crestDb.toFixed(1)} dB)`,
      };
    }
    musicWindows++;
    return {
      startSec: w.startSec,
      endSec: w.endSec,
      kind: 'music_or_ambient',
      rmsDb: w.rmsDb,
      note: `Music/rhythmic or ambient bed (${w.rmsDb} dBFS)`,
    };
  });

  // Merge adjacent identical kinds so timeline stays readable
  const merged: AudioActivitySegment[] = [];
  for (const seg of classified) {
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === seg.kind) {
      prev.endSec = seg.endSec;
      prev.rmsDb = Number(((prev.rmsDb + seg.rmsDb) / 2).toFixed(1));
    } else {
      merged.push({ ...seg });
    }
  }

  const total = rawWindows.length;
  const silenceRatioPct = Math.round((silenceWindows / total) * 100);
  const speechRatioPct = Math.round((speechWindows / total) * 100);
  const musicOrTonalRatioPct = Math.round(((musicWindows + emphasisPeaksCount) / total) * 100);

  return {
    segments: merged.slice(0, 16),
    silenceRatioPct,
    speechRatioPct,
    musicOrTonalRatioPct,
    emphasisPeaksCount,
    summary: `Measured across ${total} windows: ${speechRatioPct}% speech, ${musicOrTonalRatioPct}% music/beats, ${silenceRatioPct}% silence, ${emphasisPeaksCount} emphasis/burst peak(s).`,
  };
}

/**
 * Computes a strictly traceable 0–10 Eyes & Ears evidence score.
 * EVERY single point or penalty MUST cite an exact observed frame, transcript line, BPM beat, or loudness reading.
 */
export function computeTraceableClipScore(params: {
  frames: VisionFrameObservation[];
  transcriptLines: TranscriptEvidenceLine[];
  bpm: number | null;
  beatSynced: boolean;
  loudness: AudioLoudnessReport | null;
  nonSpeech: NonSpeechAudioAnalysis | null;
}): {
  overallScore: number;
  recommendedThumbnailFrameIndex: number;
  citations: TraceableScoreCitation[];
} {
  const citations: TraceableScoreCitation[] = [];
  let weightedSum = 0;
  let weightTotal = 0;

  // 1. Visual Hook & Frame Evidence (Eyes)
  if (params.frames.length > 0) {
    const firstFrame = params.frames[0];
    const avgThumbScore =
      params.frames.reduce((s, f) => s + Math.max(0, Math.min(10, f.thumbnailScore)), 0) /
      params.frames.length;
    const sceneChanges = params.frames.filter((f) => f.sceneChangeDetected).length;
    const visualScore = Number(
      Math.min(10, Math.max(1, avgThumbScore * 0.75 + Math.min(2.5, sceneChanges * 0.8 + 0.5))).toFixed(1)
    );
    weightedSum += visualScore * 0.35;
    weightTotal += 0.35;

    citations.push({
      dimension: 'Eyes: Frame 0 Hook & Visual Clarity',
      score: visualScore,
      evidenceSource: `Frame @ ${firstFrame.timestampSec}s (${firstFrame.visionModel})`,
      observedFact: `Action: "${firstFrame.action.slice(0, 110)}" | Faces/Emotion: "${firstFrame.facesAndEmotion.slice(0, 70)}" | Text seen: "${firstFrame.onScreenText.slice(0, 70)}" | ${sceneChanges} scene change(s) across ${params.frames.length} sampled frame(s).`,
    });
  } else {
    weightedSum += 2.0 * 0.35;
    weightTotal += 0.35;
    citations.push({
      dimension: 'Eyes: Frame 0 Hook & Visual Clarity',
      score: 2.0,
      evidenceSource: 'No sampled visual frames available',
      observedFact: '0 local image/video frames were available to sample — visual evidence missing.',
    });
  }

  // 2. Spoken Word & Hook Transcript Evidence (Ears STT)
  if (params.transcriptLines.length > 0) {
    const firstLine = params.transcriptLines[0];
    const wordCount = params.transcriptLines
      .map((l) => l.text.trim())
      .join(' ')
      .split(/\s+/)
      .filter(Boolean).length;
    const sttScore = wordCount >= 12 && wordCount <= 95 ? 8.2 : wordCount >= 6 ? 7.0 : 5.5;
    weightedSum += sttScore * 0.25;
    weightTotal += 0.25;

    citations.push({
      dimension: 'Ears: Spoken Transcript & Hook Delivery',
      score: sttScore,
      evidenceSource: `Transcript @ ${firstLine.startSec}s–${firstLine.endSec}s (${firstLine.sttEngine})`,
      observedFact: `Heard ${params.transcriptLines.length} line(s) (${wordCount} words). Opening heard: "${firstLine.text.slice(0, 120)}"`,
    });
  } else {
    weightedSum += 5.0 * 0.25;
    weightTotal += 0.25;
    citations.push({
      dimension: 'Ears: Spoken Transcript & Hook Delivery',
      score: 5.0,
      evidenceSource: 'No speech track present (text-led / sound-off)',
      observedFact: '0 spoken lines transcribed — clip relies strictly on on-screen captions.',
    });
  }

  // 3. Beat & Tempo Alignment Evidence (Ears BPM)
  if (params.bpm && params.bpm > 0) {
    const beatScore = params.beatSynced ? 8.6 : 6.4;
    weightedSum += beatScore * 0.2;
    weightTotal += 0.2;
    citations.push({
      dimension: 'Ears: Tempo & Beat-Sync Grid',
      score: beatScore,
      evidenceSource: `PCM Onset DSP (${params.bpm} BPM)`,
      observedFact: params.beatSynced
        ? `Measured ${params.bpm} BPM (1 beat = ${(60 / params.bpm).toFixed(3)}s); scene cuts locked to beat grid.`
        : `Measured ${params.bpm} BPM, but scene cuts are not snapped to the beat grid yet.`,
    });
  } else {
    weightedSum += 5.2 * 0.2;
    weightTotal += 0.2;
    citations.push({
      dimension: 'Ears: Tempo & Beat-Sync Grid',
      score: 5.2,
      evidenceSource: 'PCM Onset DSP (no music track)',
      observedFact: 'No licensed music track attached; timed visual cuts only.',
    });
  }

  // 4. Loudness Gate & Non-Speech Audio Balance (Ears Loudness + Activity)
  if (params.loudness) {
    const cleanClipping = params.loudness.clippedSamples === 0;
    const comfortableRms = params.loudness.rmsDb >= -24 && params.loudness.rmsDb <= -14;
    const silencePenalty =
      params.nonSpeech && params.nonSpeech.silenceRatioPct > 45 ? 1.5 : 0;
    const loudScore = Number(
      Math.max(
        1,
        Math.min(
          10,
          (cleanClipping ? 8.5 : 4.5) + (comfortableRms ? 0.5 : -1.0) - silencePenalty
        )
      ).toFixed(1)
    );
    weightedSum += loudScore * 0.2;
    weightTotal += 0.2;
    citations.push({
      dimension: 'Ears: Loudness Gate & Sound Texture',
      score: loudScore,
      evidenceSource: `Loudness DSP (${params.loudness.durationSec}s audio)`,
      observedFact: `RMS ${params.loudness.rmsDb} dBFS (~${params.loudness.estimatedLufs} LUFS), Peak ${params.loudness.peakDb} dBFS, ${params.loudness.clippedSamples} clipped sample(s). ${params.nonSpeech?.summary ?? ''}`.trim(),
    });
  } else if (params.nonSpeech && params.nonSpeech.segments.length > 0) {
    const score = params.nonSpeech.silenceRatioPct > 55 ? 4.8 : 7.0;
    weightedSum += score * 0.2;
    weightTotal += 0.2;
    citations.push({
      dimension: 'Ears: Sound Texture & Silence Ratio',
      score,
      evidenceSource: 'PCM Non-Speech Classifier',
      observedFact: params.nonSpeech.summary,
    });
  } else {
    weightedSum += 4.5 * 0.2;
    weightTotal += 0.2;
    citations.push({
      dimension: 'Ears: Loudness Gate & Sound Texture',
      score: 4.5,
      evidenceSource: 'No audio waveform measured',
      observedFact: 'No voiceover or music waveform present to measure loudness.',
    });
  }

  // Pick thumbnail frame with highest vision thumbnailScore
  let bestIdx = 0;
  let bestThumb = -1;
  params.frames.forEach((f, i) => {
    if (f.thumbnailScore > bestThumb) {
      bestThumb = f.thumbnailScore;
      bestIdx = i;
    }
  });

  const overallScore =
    weightTotal > 0 ? Number((weightedSum / weightTotal).toFixed(1)) : 0;

  return {
    overallScore,
    recommendedThumbnailFrameIndex: bestIdx,
    citations,
  };
}

export function hasRealEyesAndEarsEvidence(report?: ClipEyesAndEarsReport | null): boolean {
  if (!report) return false;
  return (
    report.frames.length > 0 &&
    report.scoreCitations.length > 0 &&
    Boolean(report.analyzedAt)
  );
}
