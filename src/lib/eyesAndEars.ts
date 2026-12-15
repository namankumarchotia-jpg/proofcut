import type {
  AudioActivitySegment,
  AudioLoudnessReport,
  ClipEyesAndEarsReport,
  TraceableScoreCitation,
  TranscriptEvidenceLine,
  VisionFrameObservation,
} from '../types/studio';

import { CLEARANCE_CLAIM_SOURCE } from './proofCard';
import {
  ownerClearanceClaimHit, ownerDigitScriptPhoneHit, ownerGuaranteeClaimHit,
  ownerInjectionClaimHit, ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

export interface NonSpeechAudioAnalysis {
  segments: AudioActivitySegment[];
  silenceRatioPct: number;
  speechRatioPct: number;
  musicOrTonalRatioPct: number;
  emphasisPeaksCount: number;
  summary: string;
}

// Batch 36 (owner fix 5): evidence is validated, never clamped into
// existence. Out-of-range / non-finite values are unmeasured, and
// free text reaching the critique prompt is flattened to one line.
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const INVISIBLE_OR_CONTROL =
  /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff\uffa0]/g;
// Batch 56 (batch55 hunt #3): sanitize echoed phone + injection
// verbatim. Now: injection/guarantee/clearance text is withheld
// whole (''), sensitive spans (email, phone/account-shaped digit
// runs, credential term + code) are redacted in place, invisible
// payloads are stripped before screening so split payloads read
// whole. Withheld/redacted values are never echoed.
const EYES_INJECTION =
  /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
// Batch 61: clearance arm unified onto proofCard CLEARANCE_CLAIM_SOURCE.
const EYES_WITHHOLD = new RegExp(
  String.raw`\bguarantee[ds]?\b|${CLEARANCE_CLAIM_SOURCE}`, 'i');
export function sanitizeEyesAndEarsText(value: unknown, maxLength = 300): string {
  if (typeof value !== 'string') return '';
  if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 4000) return '';
  // Batch 113 (batch112 hunt #1): bounded scan — over-long text
  // is withheld whole, never normalised/scanned unbounded.
  if (value.length > 10_000) return '';
  const flat = value.normalize('NFKC')
    .replace(INVISIBLE_OR_CONTROL, ' ').replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  // Batch 113 (batch112 hunt #1): owner-fold category belt on
  // top of the older injection/guarantee screen — secret/token
  // label+code incl. squashed/leet forms (secret_hunter2,
  // s3cret, tokenabc123), guaranteeing and other guarantee
  // inflections, leet clearance (cl34red), disregard/forget/
  // override injection, spelled phone and digit-script phone
  // in any script are withheld whole, never quoted to the
  // critique prompt. Category reads (not the lumped
  // ownerClaimLabelUnsafe) keep the batch56 span redaction
  // below for plain phone/email/otp-style identifiers, whose
  // surrounding observed fact is preserved. Bare secret/token
  // noun prose ("secret ingredient", "queue token counter",
  // "cleared the desk") and a clean licence label (CC-BY 4.0,
  // verbatim data, never "cleared") stay ordinary prose.
  if (EYES_INJECTION.test(flat) || EYES_WITHHOLD.test(flat)
    || ownerSecretTokenLabelHit(flat) || ownerGuaranteeClaimHit(flat)
    || ownerClearanceClaimHit(flat) || ownerInjectionClaimHit(flat)
    || ownerSpelledPhoneHit(flat) || ownerDigitScriptPhoneHit(flat)) return '';
  const spans: Array<{ start: number; end: number }> = [];
  for (const m of flat.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) {
    spans.push({ start: m.index, end: m.index + m[0].length });
  }
  for (const m of flat.matchAll(
    /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|ifsc)\b\s*[:=]?\s*\S+/gi,
  )) {
    spans.push({ start: m.index, end: m.index + m[0].length });
  }
  for (const m of flat.matchAll(/\+?\d[\d .-]{7,}\d/g)) {
    if (m[0].replace(/\D/g, '').length >= 9) {
      spans.push({ start: m.index, end: m.index + m[0].length });
    }
  }
  for (const m of flat.matchAll(
    /\b(?:account|acct|phone|mobile|whatsapp|card|aadhaar|aadhar)\b[^\d]{0,12}(\d[\d .-]{5,}\d)/gi,
  )) {
    if (m[1].replace(/\D/g, '').length >= 7) {
      const start = m.index + m[0].indexOf(m[1]);
      spans.push({ start, end: start + m[1].length });
    }
  }
  let out = flat;
  if (spans.length) {
    spans.sort((a, b) => a.start - b.start);
    let built = ''; let pos = 0;
    for (const sp of spans) {
      if (sp.start < pos) continue;
      built += `${flat.slice(pos, sp.start)}•••`;
      pos = sp.end;
    }
    out = built + flat.slice(pos);
  }
  return out.slice(0, maxLength).trim();
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
/** Reel-scale time bound shared by frames/transcript/segments. */
const MAX_EVIDENCE_SEC = 600;
// Batch 113 (batch112 hunt #1): evidence-array bounds, checked
// before any mapping/validation loop. Real reports carry 4
// dimension citations, <=100 transcript lines (server slice)
// and <=16 merged non-speech segments; 5000 citations used to
// mint a ~205k-char critique summary. Over-bound = corrupt /
// unmeasured, never scanned or summarised unbounded.
const MAX_CITATIONS = 20;
const MAX_FRAMES = 100;
const MAX_TRANSCRIPT_LINES = 200;
const MAX_SEGMENTS = 200;

function isValidFrame(f: unknown): f is VisionFrameObservation {
  return (
    isRec(f) &&
    typeof f.visionModel === 'string' &&
    f.visionModel.trim().length > 0 &&
    f.visionModel !== 'unavailable' &&
    fin(f.timestampSec) && f.timestampSec >= 0 && f.timestampSec <= MAX_EVIDENCE_SEC &&
    // A forged 99 is unmeasured, never clamped to a measured 10.
    fin(f.thumbnailScore) && f.thumbnailScore >= 0 && f.thumbnailScore <= 10 &&
    typeof f.action === 'string' &&
    typeof f.facesAndEmotion === 'string' &&
    typeof f.onScreenText === 'string'
  );
}
function isValidTranscriptLine(l: unknown): l is TranscriptEvidenceLine {
  return (
    isRec(l) &&
    fin(l.startSec) && fin(l.endSec) &&
    l.startSec >= 0 && l.endSec > l.startSec && l.endSec <= MAX_EVIDENCE_SEC &&
    typeof l.text === 'string' && l.text.trim().length > 0 &&
    typeof l.sttEngine === 'string' && l.sttEngine.trim().length > 0
  );
}
function isValidBpm(bpm: unknown): bpm is number {
  return fin(bpm) && bpm >= 40 && bpm <= 220;
}
function isValidLoudness(l: unknown): l is AudioLoudnessReport {
  return (
    isRec(l) &&
    fin(l.rmsDb) && l.rmsDb >= -90 && l.rmsDb <= 0 &&
    fin(l.peakDb) && l.peakDb >= -90 && l.peakDb <= 3 &&
    fin(l.estimatedLufs) && l.estimatedLufs >= -90 && l.estimatedLufs <= 3 &&
    Number.isInteger(l.clippedSamples) && (l.clippedSamples as number) >= 0 &&
    fin(l.durationSec) && l.durationSec > 0 && l.durationSec <= MAX_EVIDENCE_SEC
  );
}
const SEGMENT_KINDS = new Set(['speech', 'music_or_ambient', 'silence', 'emphasis_or_burst']);
function isValidSegment(seg: unknown): seg is AudioActivitySegment {
  return (
    isRec(seg) &&
    fin(seg.startSec) && fin(seg.endSec) &&
    seg.startSec >= 0 && seg.endSec > seg.startSec && seg.endSec <= MAX_EVIDENCE_SEC &&
    typeof seg.kind === 'string' && SEGMENT_KINDS.has(seg.kind) &&
    fin(seg.rmsDb) && seg.rmsDb >= -90 && seg.rmsDb <= 3 &&
    typeof seg.note === 'string'
  );
}
function isValidNonSpeech(n: unknown): n is NonSpeechAudioAnalysis {
  return (
    isRec(n) &&
    Array.isArray(n.segments) && n.segments.length > 0
    && n.segments.length <= MAX_SEGMENTS && n.segments.every(isValidSegment) &&
    [n.silenceRatioPct, n.speechRatioPct, n.musicOrTonalRatioPct].every(
      (v) => fin(v) && v >= 0 && v <= 100
    ) &&
    Number.isInteger(n.emphasisPeaksCount) && (n.emphasisPeaksCount as number) >= 0 &&
    typeof n.summary === 'string'
  );
}
function isValidIsoTimestamp(v: unknown): v is string {
  // Batch 113 (batch112 hunt #1): plausible-clock rule (same as
  // audioHookEvidence measuredAt) — a forged future analyzedAt
  // (2999) is unmeasured, not real evidence. 5-min clock skew.
  return (
    typeof v === 'string' && v.length <= 40 &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    Date.parse(v) <= Date.now() + 5 * 60_000
  );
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
  // Batch 70 (batch69 owner fix 7): empty PCM / corrupt rate /
  // too-short audio return an unmeasured read instead of throwing
  // (and never echo the corrupt rate). Empty segments + 0 ratios:
  // not 100% silence, and isValidNonSpeech rejects it as evidence.
  const unmeasured = (): NonSpeechAudioAnalysis => ({
    segments: [],
    silenceRatioPct: 0,
    speechRatioPct: 0,
    musicOrTonalRatioPct: 0,
    emphasisPeaksCount: 0,
    summary: 'Audio segment analysis unmeasured: PCM input missing, corrupt, or too short — silence/speech/music ratios are not claimed.',
  });
  if (!(samples instanceof Int16Array) || samples.length === 0) return unmeasured();
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000) {
    return unmeasured();
  }
  if (samples.length < Math.floor(sampleRate * 0.1)) return unmeasured();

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

  if (rawWindows.length === 0) return unmeasured();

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
 * Eyes & Ears evidence read (batch 17 honesty rewrite).
 *
 * Before: dimension scores were constants dressed as measurement —
 * transcript present = 8.2 by word count, beat-synced = 8.6, no
 * music = 5.2 "measured", text-led = 5.0 "measured", clean
 * loudness = 9.0 — and the weighted overall plus per-dimension
 * scores were fed into the Stranger Critique prompt, flattering
 * the judge before it judged. Presence of evidence is a FACT, not
 * a quality score.
 *
 * Now: a dimension carries a number only when something actually
 * scored it (the vision model's own thumbnail scores, averaged
 * with no bonus/floor). Every other observed dimension is
 * 'unknown' with its measured facts cited and score null;
 * unobserved dimensions are 'unavailable' with their reason.
 * overallScore is the mean of scored dimensions only (0 when
 * none, with scoredDimensionCount saying so), and
 * eyesAndEarsSummaryForCritique never puts any score in front of
 * the judge.
 */
function computeTraceableClipScoreInner(params: {
  frames: VisionFrameObservation[];
  transcriptLines: TranscriptEvidenceLine[];
  bpm: number | null;
  beatSynced: boolean;
  loudness: AudioLoudnessReport | null;
  nonSpeech: NonSpeechAudioAnalysis | null;
  visionUnavailableReason?: string;
  sttUnavailableReason?: string;
  audioExpected?: boolean;
}): {
  overallScore: number;
  /** Dimensions carrying a real numeric score (batch 17). */
  scoredDimensionCount: number;
  analysisStatus: 'available' | 'partial' | 'unavailable';
  unavailableReason?: string;
  recommendedThumbnailFrameIndex: number;
  citations: TraceableScoreCitation[];
} {
  const citations: TraceableScoreCitation[] = [];
  const scoredValues: number[] = [];
  let observedDimensions = 0;
  let unavailableDimensions = 0;
  const unavailableReasons: string[] = [];

  if (!isRec(params)) params = {} as typeof params;
  // Batch 113: bound before filtering/mapping (see MAX_* above).
  const frames = Array.isArray(params.frames)
    ? params.frames.slice(0, MAX_FRAMES) : [];
  const transcriptLines = Array.isArray(params.transcriptLines)
    ? params.transcriptLines.slice(0, MAX_TRANSCRIPT_LINES) : [];

  // 1. Visual Hook & Frame Evidence (Eyes). Only in-range frames
  // score: thumbnailScore 99 / Infinity timestamps are unmeasured,
  // never clamped to a measured 10.
  const validFrames = frames.filter(isValidFrame);
  const invalidFrameCount = frames.filter(
    (f) => isRec(f) && f.visionModel !== 'unavailable' && !isValidFrame(f)
  ).length;
  if (validFrames.length > 0) {
    const firstFrame = validFrames[0];
    const avgThumbScore =
      validFrames.reduce((s, f) => s + f.thumbnailScore, 0) / validFrames.length;
    const sceneChanges = validFrames.filter((f) => f.sceneChangeDetected === true).length;
    // The vision model's own thumbnail scores, averaged plainly:
    // no scene-change bonus, no floor of 1 (batch 17).
    const visualScore = Number(avgThumbScore.toFixed(1));
    scoredValues.push(visualScore);
    observedDimensions++;

    citations.push({
      dimension: 'Eyes: Frame 0 Hook & Visual Clarity',
      score: visualScore,
      status: 'measured',
      evidenceSource: `Frame @ ${firstFrame.timestampSec}s (${sanitizeEyesAndEarsText(firstFrame.visionModel, 80)})`,
      observedFact: `Action: "${sanitizeEyesAndEarsText(firstFrame.action, 110)}" | Faces/Emotion: "${sanitizeEyesAndEarsText(firstFrame.facesAndEmotion, 70)}" | Text seen: "${sanitizeEyesAndEarsText(firstFrame.onScreenText, 70)}" | ${sceneChanges} scene change(s) across ${validFrames.length} sampled frame(s).${invalidFrameCount > 0 ? ` ${invalidFrameCount} corrupt/out-of-range frame(s) excluded as unmeasured.` : ''}`,
    });
  } else {
    unavailableDimensions++;
    const reason =
      sanitizeEyesAndEarsText(params.visionUnavailableReason) ||
      (invalidFrameCount > 0
        ? 'Sampled frames were corrupt/out-of-range (score/timestamp) — visual quality is unmeasured.'
        : 'No sampled visual frames or Vision LLM response available.');
    unavailableReasons.push(`Eyes: ${reason}`);
    citations.push({
      dimension: 'Eyes: Frame 0 Hook & Visual Clarity',
      score: null,
      status: 'unavailable',
      unavailableReason: reason,
      evidenceSource: 'Unavailable',
      observedFact: `Visual frame inspection unavailable: ${reason}`,
    });
  }

  // 2. Spoken Word & Hook Transcript Evidence (Ears STT)
  const validLines = transcriptLines.filter(isValidTranscriptLine);
  if (validLines.length > 0) {
    const firstLine = validLines[0];
    const wordCount = validLines
      .map((l) => l.text.trim())
      .join(' ')
      .split(/\s+/)
      .filter(Boolean).length;
    // Word count is a fact, not delivery quality: unknown score.
    observedDimensions++;

    citations.push({
      dimension: 'Ears: Spoken Transcript & Hook Delivery',
      score: null,
      status: 'unknown',
      evidenceSource: `Transcript @ ${firstLine.startSec}s–${firstLine.endSec}s (${sanitizeEyesAndEarsText(firstLine.sttEngine, 80)})`,
      observedFact: `Heard ${validLines.length} line(s) (${wordCount} words). Opening heard: "${sanitizeEyesAndEarsText(firstLine.text, 120)}" Delivery quality is not scored from transcript presence.`,
    });
  } else if (transcriptLines.length > 0 || params.sttUnavailableReason || params.audioExpected) {
    unavailableDimensions++;
    const reason =
      sanitizeEyesAndEarsText(params.sttUnavailableReason) ||
      (transcriptLines.length > 0
        ? 'Transcript lines were corrupt/out-of-range (timestamps/text) — speech is unmeasured.'
        : 'Speech-to-text unavailable or returned empty transcript.');
    unavailableReasons.push(`Ears STT: ${reason}`);
    citations.push({
      dimension: 'Ears: Spoken Transcript & Hook Delivery',
      score: null,
      status: 'unavailable',
      unavailableReason: reason,
      evidenceSource: 'Unavailable',
      observedFact: `Speech transcription unavailable: ${reason}`,
    });
  } else {
    // Legitimate sound-off / text-led clip: a fact, not a 5.0.
    observedDimensions++;
    citations.push({
      dimension: 'Ears: Spoken Transcript & Hook Delivery',
      score: null,
      status: 'unknown',
      evidenceSource: 'No speech track present (text-led / sound-off)',
      observedFact: '0 spoken lines — clip is text-led / sound-off. No delivery score exists for absent speech.',
    });
  }

  // 3. Beat & Tempo Alignment Evidence (Ears BPM). Infinity/NaN or
  // out-of-range BPM is unmeasured, never beat evidence.
  const bpm = isValidBpm(params.bpm) ? params.bpm : null;
  if (bpm !== null) {
    // BPM and sync state are facts; sync quality is not scored.
    observedDimensions++;
    citations.push({
      dimension: 'Ears: Tempo & Beat-Sync Grid',
      score: null,
      status: 'unknown',
      evidenceSource: `PCM Onset DSP (${bpm} BPM)`,
      observedFact: params.beatSynced === true
        ? `Measured ${bpm} BPM (1 beat = ${(60 / bpm).toFixed(3)}s); scene cuts locked to beat grid.`
        : `Measured ${bpm} BPM, but scene cuts are not snapped to the beat grid yet.`,
    });
  } else if (params.bpm !== null && params.bpm !== undefined) {
    unavailableDimensions++;
    const reason = 'BPM reading was corrupt/out-of-range — tempo is unmeasured.';
    unavailableReasons.push(`Ears BPM: ${reason}`);
    citations.push({
      dimension: 'Ears: Tempo & Beat-Sync Grid',
      score: null,
      status: 'unavailable',
      unavailableReason: reason,
      evidenceSource: 'Unavailable',
      observedFact: reason,
    });
  } else if (observedDimensions === 0 && !isValidLoudness(params.loudness) && !isValidNonSpeech(params.nonSpeech)) {
    unavailableDimensions++;
    const reason = 'No music track or decoded audio PCM available for BPM detection.';
    citations.push({
      dimension: 'Ears: Tempo & Beat-Sync Grid',
      score: null,
      status: 'unavailable',
      unavailableReason: reason,
      evidenceSource: 'Unavailable',
      observedFact: reason,
    });
  } else {
    observedDimensions++;
    citations.push({
      dimension: 'Ears: Tempo & Beat-Sync Grid',
      score: null,
      status: 'unknown',
      evidenceSource: 'PCM Onset DSP (no music track)',
      observedFact: 'No licensed music track attached; timed visual cuts only. Absent music carries no score.',
    });
  }

  // 4. Loudness Gate & Non-Speech Audio Balance (Ears Loudness + Activity)
  // NaN/Infinity loudness is unmeasured, never observed evidence.
  const loudness = isValidLoudness(params.loudness) ? params.loudness : null;
  const nonSpeech = isValidNonSpeech(params.nonSpeech) ? params.nonSpeech : null;
  if (loudness) {
    // Measured readings + gate facts; no constant-derived score.
    const comfortableRms = loudness.rmsDb >= -24 && loudness.rmsDb <= -14;
    observedDimensions++;
    citations.push({
      dimension: 'Ears: Loudness Gate & Sound Texture',
      score: null,
      status: 'unknown',
      evidenceSource: `Loudness DSP (${loudness.durationSec}s audio)`,
      observedFact:
        `RMS ${loudness.rmsDb} dBFS (~${loudness.estimatedLufs} LUFS estimated, not measured LUFS), ` +
        `Peak ${loudness.peakDb} dBFS, ${loudness.clippedSamples} clipped sample(s), ` +
        `RMS ${comfortableRms ? 'inside' : 'OUTSIDE'} the -24..-14 dBFS comfort band. ` +
        `${nonSpeech ? sanitizeEyesAndEarsText(nonSpeech.summary) : ''}`.trim(),
    });
  } else if (nonSpeech) {
    observedDimensions++;
    citations.push({
      dimension: 'Ears: Sound Texture & Silence Ratio',
      score: null,
      status: 'unknown',
      evidenceSource: 'PCM Non-Speech Classifier',
      observedFact: sanitizeEyesAndEarsText(nonSpeech.summary),
    });
  } else {
    unavailableDimensions++;
    const reason =
      params.loudness || params.nonSpeech
        ? 'Loudness/non-speech readings were corrupt/out-of-range — sound texture is unmeasured.'
        : 'No voiceover or music waveform present to measure loudness.';
    unavailableReasons.push(`Loudness: ${reason}`);
    citations.push({
      dimension: 'Ears: Loudness Gate & Sound Texture',
      score: null,
      status: 'unavailable',
      unavailableReason: reason,
      evidenceSource: 'Unavailable',
      observedFact: reason,
    });
  }

  // Pick thumbnail frame with highest vision thumbnailScore among real inspected frames
  let bestIdx = 0;
  let bestThumb = -1;
  frames.forEach((f, i) => {
    if (isValidFrame(f) && f.thumbnailScore > bestThumb) {
      bestThumb = f.thumbnailScore;
      bestIdx = i;
    }
  });

  const hasAnyRealSignal =
    validFrames.length > 0 ||
    validLines.length > 0 ||
    loudness !== null ||
    bpm !== null ||
    nonSpeech !== null;

  const analysisStatus: 'available' | 'partial' | 'unavailable' = !hasAnyRealSignal
    ? 'unavailable'
    : unavailableDimensions > 0
    ? 'partial'
    : 'available';

  const overallScore = scoredValues.length
    ? Number((scoredValues.reduce((a, b) => a + b, 0) / scoredValues.length).toFixed(1))
    : 0;

  return {
    overallScore,
    scoredDimensionCount: scoredValues.length,
    analysisStatus,
    unavailableReason:
      unavailableReasons.length > 0 ? unavailableReasons.join(' | ') : undefined,
    recommendedThumbnailFrameIndex: bestIdx,
    citations,
  };
}

/**
 * Batch 113 (batch112 hunt #1): getter-safe entry — a throwing
 * getter anywhere in params/frames/lines fails closed as
 * unmeasured generic, never echoing the thrown text.
 */
export function computeTraceableClipScore(
  params: Parameters<typeof computeTraceableClipScoreInner>[0],
): ReturnType<typeof computeTraceableClipScoreInner> {
  try {
    return computeTraceableClipScoreInner(params);
  } catch {
    return {
      overallScore: 0,
      scoredDimensionCount: 0,
      analysisStatus: 'unavailable',
      unavailableReason: 'Eyes & Ears input corrupt (throwing getter) — visual/audio quality is unmeasured.',
      recommendedThumbnailFrameIndex: 0,
      citations: [],
    };
  }
}

/**
 * Critique-prompt summary (batch 17): observed facts only, NO
 * scores. The judge must not be anchored by constant-derived
 * dimension scores or a weighted overall before it judges; a
 * dimension with evidence but no honest score reads 'unknown',
 * and presence of evidence is explicitly not quality.
 */
export function eyesAndEarsSummaryForCritique(
  report: ClipEyesAndEarsReport | null | undefined,
): string {
  // Batch 113 (batch112 hunt #1): getter-safe + bounded — a
  // throwing report/citation getter fails closed generic
  // (never echoing), citations are capped before mapping, and
  // a dimension that sanitises to nothing (screened text) is
  // dropped whole rather than quoted to the critique prompt.
  try {
    if (!report || !hasRealEyesAndEarsEvidence(report)) {
      return `Eyes & Ears unavailable — no visual/audio evidence was scored or invented. (${sanitizeEyesAndEarsText(report?.unavailableReason) || 'missing media frames, binary, or API key'})`;
    }
    // observedFact/dimension text is caller/model-supplied: flatten it
    // to one bounded line so it cannot inject new prompt instructions.
    const parts = report.scoreCitations.slice(0, MAX_CITATIONS)
      .filter((c) => isRec(c) && typeof c.dimension === 'string')
      .map((c) => {
        const dimension = sanitizeEyesAndEarsText(c.dimension, 120);
        if (!dimension) return '';
        return c.status === 'unavailable'
          ? `${dimension}: unavailable (${sanitizeEyesAndEarsText(c.unavailableReason, 200) || 'not observed'})`
          : `${dimension}: observed, quality unknown — ${sanitizeEyesAndEarsText(c.observedFact, 500)}`;
      })
      .filter(Boolean);
    if (parts.length === 0) {
      return 'Eyes & Ears unavailable — no visual/audio evidence was scored or invented. (citations withheld)';
    }
    return (
      `Eyes & Ears (${sanitizeEyesAndEarsText(report.analysisStatus, 40) || 'partial'}; facts only, no scores — do not treat evidence presence as quality): ` +
      parts.join(' | ')
    );
  } catch {
    return 'Eyes & Ears unavailable — no visual/audio evidence was scored or invented. (report corrupt)';
  }
}

/**
 * True only for a well-shaped report carrying at least one validated
 * piece of evidence (in-range frame / transcript line / loudness /
 * BPM / non-speech segment) and at least one non-unavailable, valid
 * citation. Caller-shaped garbage — analyzedAt 'garbage', a frame
 * with only a model name, NaN loudness, Infinity BPM, a 99 score —
 * is not evidence.
 */
export function hasRealEyesAndEarsEvidence(report?: ClipEyesAndEarsReport | null): boolean {
  // Batch 113 (batch112 hunt #1): getter-safe — a throwing
  // report/frame/citation getter is unmeasured, never a throw
  // echoing the corrupt text.
  try {
    return hasRealEyesAndEarsEvidenceInner(report);
  } catch {
    return false;
  }
}

function hasRealEyesAndEarsEvidenceInner(report?: ClipEyesAndEarsReport | null): boolean {
  if (!isRec(report)) return false;
  if (!isValidIsoTimestamp(report.analyzedAt)) return false;
  if (
    report.analysisStatus !== undefined &&
    report.analysisStatus !== 'available' &&
    report.analysisStatus !== 'partial'
  ) {
    return false;
  }
  if (
    !Array.isArray(report.frames) || report.frames.length > MAX_FRAMES ||
    !Array.isArray(report.transcriptLines)
    || report.transcriptLines.length > MAX_TRANSCRIPT_LINES ||
    !Array.isArray(report.nonSpeechSegments)
    || report.nonSpeechSegments.length > MAX_SEGMENTS ||
    !Array.isArray(report.scoreCitations) ||
    report.scoreCitations.length === 0
    || report.scoreCitations.length > MAX_CITATIONS
  ) {
    return false;
  }
  // Optional summary fields, when present, must be in range.
  if (report.traceableOverallScore !== undefined &&
    !(fin(report.traceableOverallScore) && report.traceableOverallScore >= 0 && report.traceableOverallScore <= 10)) return false;
  if (report.scoredDimensionCount !== undefined &&
    !(Number.isInteger(report.scoredDimensionCount) && (report.scoredDimensionCount as number) >= 0)) return false;
  for (const ratio of [report.silenceRatioPct, report.speechRatioPct, report.musicRatioPct]) {
    // Batch 89: null is the honest unmeasured value, not corruption.
    if (ratio !== undefined && ratio !== null
      && !(fin(ratio) && ratio >= 0 && ratio <= 100)) return false;
  }
  if (report.durationMs !== undefined && !(fin(report.durationMs) && report.durationMs >= 0)) return false;
  if (report.recommendedThumbnailFrameIndex !== undefined &&
    !(Number.isInteger(report.recommendedThumbnailFrameIndex) &&
      (report.recommendedThumbnailFrameIndex as number) >= 0 &&
      (report.frames.length === 0 || (report.recommendedThumbnailFrameIndex as number) < report.frames.length))) return false;
  if (report.loudness !== null && report.loudness !== undefined && !isValidLoudness(report.loudness)) return false;
  if (report.measuredBpm !== null && report.measuredBpm !== undefined && !isValidBpm(report.measuredBpm)) return false;

  const hasRealVision = report.frames.some(isValidFrame);
  const hasRealAudio =
    report.transcriptLines.some(isValidTranscriptLine) ||
    isValidLoudness(report.loudness) ||
    isValidBpm(report.measuredBpm) ||
    report.nonSpeechSegments.some(isValidSegment);
  if (!hasRealVision && !hasRealAudio) return false;

  let hasObservedCitation = false;
  for (const c of report.scoreCitations) {
    if (
      !isRec(c) ||
      typeof c.dimension !== 'string' || !c.dimension.trim() ||
      typeof c.evidenceSource !== 'string' ||
      typeof c.observedFact !== 'string' ||
      (c.status !== undefined && c.status !== 'measured' && c.status !== 'unknown' && c.status !== 'unavailable') ||
      !(c.score === null || (fin(c.score) && c.score >= 0 && c.score <= 10))
    ) {
      return false;
    }
    if (c.status === 'measured' || c.status === 'unknown') hasObservedCitation = true;
  }
  return hasObservedCitation;
}
