/**
 * Batch 26A — persisted audio-hook evidence on the run record.
 *
 * Batch 24A built the dry audio-hook audit (batch24aAudits) and
 * batch 25 wired it into approval, but no measured audio evidence
 * was ever persisted on a run, so the audit always read
 * `unmeasured` at approval time. This module is the persistence
 * half: it measures what can honestly be measured from artefacts
 * the run already carries (the voice WAV PCM16 stem, validated STT
 * word marks / transcript lines, the existing loudness report) and
 * stores the raw measurements — never a verdict — on
 * `ReelRun.audioHookEvidence`. Approval recomputes the audit from
 * those persisted measurements (same discipline as
 * scriptAuditGate's figure provenance: the persisted summary is
 * evidence, the recompute is the authority), so editing a stored
 * verdict cannot unblock a reel; there is no stored verdict.
 *
 * Honesty rules:
 *   - absent measurement = null + named in `unmeasured`, never a
 *     fabricated number and never read as passing;
 *   - the voice WAV is a STEM, not the rendered mix. Onset/energy
 *     measured on it are labelled `voice_stem`; when BGM is present
 *     a late voice onset does not prove mix dead air (the bed may
 *     fill t=0), so that sub-check degrades to unmeasured instead
 *     of failing — the first-word check still stands on its own;
 *   - BGM/voice masking needs separate stem levels in the
 *     first-word window. Batch 27C: when the pipeline supplies the
 *     BGM stem PCM (arranged WAV when arrangement ran, else the raw
 *     track looped exactly as render loops it) plus the render gain
 *     that will be applied to it, the BGM stem level, the in-mix
 *     BGM level (stem x render gain) and the premix onset/peak/RMS
 *     (voice x voice gain + BGM x render gain, before amix
 *     normalisation / loudnorm, which scale both stems equally and
 *     so cannot change the masking margin) are measured and
 *     persisted. Without the stem or the gain, `bgmLevelDbfs` and
 *     the mix fields stay null (masking/mix unmeasured, disclosed)
 *     unless a caller supplies a real measured level;
 *   - loudness is copied only from a real measurement shape
 *     (server/loudnessMeasure ffmpeg loudnorm, or the existing
 *     PCM RMS report labelled estimated) — never invented;
 *   - `audioFingerprint` binds the evidence to the exact voice WAV
 *     it was measured from. If the voice is replaced (guided take)
 *     without re-measuring, approval treats the evidence as stale
 *     (unmeasured, disclosed) rather than trusting old numbers.
 *   - old runs without this field degrade to unmeasured-warn,
 *     disclosed. They are never backfilled from today's artefacts
 *     on load and absence is never a pass.
 *
 * Analysis only: nothing here clears music/voice rights, and every
 * output feeds the human approval gate. Auto-publish stays OFF.
 */
import {
  AUDIO_HOOK_THRESHOLDS,
  auditAudioHook,
  type AudioHookAudit,
  type AudioHookInput,
  type AuditVerdict,
  type Subcheck,
} from './batch24aAudits';
import { parseWavPcm16 } from './audioProcessing';
import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';

export const AUDIO_HOOK_EVIDENCE_VERSION = 'audio-hook-evidence-v1-2026-12-14-batch26';

/** Where the onset/energy numbers were measured. */
export type AudioEvidenceSource = 'voice_stem' | 'mix' | 'caller_measured' | 'none';

export interface AudioHookLoudnessEvidence {
  /** Integrated loudness from ffmpeg loudnorm, if really measured. */
  integratedLufs: number | null;
  /** True peak (dBTP) from loudnorm, if really measured. */
  truePeakDb: number | null;
  /** PCM RMS of the voice stem (dBFS), if measured. */
  rmsDbfs: number | null;
  /** PCM peak of the voice stem (dBFS), if measured. */
  peakDbfs: number | null;
  /**
   * RMS-derived LUFS estimate from the existing loudness report.
   * Labelled estimated in `method`; never presented as loudnorm.
   */
  estimatedLufs: number | null;
  method: string;
  source: string;
}

export interface AudioHookEvidence {
  version: typeof AUDIO_HOOK_EVIDENCE_VERSION;
  /** ISO time the measurements were taken. */
  measuredAt: string;
  source: AudioEvidenceSource;
  /** Plain-language method + window definitions. */
  method: string;
  /**
   * Detected onset times (sec from t=0) in the first 2s, or null
   * when no audio was measured. An empty array is a MEASURED
   * result: audio was present and no onset crossed the silence
   * floor in the window (measured silence, not unmeasured).
   */
  onsetTimesSec: number[] | null;
  /** Start of the first spoken word (sec), or null = unmeasured. */
  firstWordStartSec: number | null;
  firstWordSource: 'ears_word_marks' | 'ears_transcript_line' | 'caller_measured' | null;
  /** Explicit BGM presence; null = unknown. */
  hasBgm: boolean | null;
  /**
   * BGM RMS level (dBFS) in the first-word window AS IT SITS IN THE
   * MIX (stem level x render gain); null = unmeasured. This is the
   * level the masking audit compares against `voiceLevelDbfs`.
   */
  bgmLevelDbfs: number | null;
  /** Batch 27C: BGM stem RMS (dBFS, pre-gain) in the first-word window. */
  bgmStemLevelDbfs?: number | null;
  /** Batch 27C: render gain applied to the BGM stem in the mix. */
  bgmGainApplied?: number | null;
  /** Batch 27C: premix onset times (sec, first 2s); null = mix unmeasured. */
  mixOnsetTimesSec?: number[] | null;
  /** Batch 27C: premix peak / RMS in 0..0.5s (dBFS); null = unmeasured. */
  mixHookPeakDbfs?: number | null;
  mixHookRmsDbfs?: number | null;
  /** Batch 27C: seconds of premix measured; null = mix unmeasured. */
  mixCoverageSec?: number | null;
  /** Batch 27C: fingerprint of the BGM stem PCM measured; null when none. */
  bgmFingerprint?: string | null;
  /** Voice RMS level (dBFS) in the first-word window; null = unmeasured. */
  voiceLevelDbfs: number | null;
  /** Peak / RMS of the measured stem/mix in 0..0.5s (dBFS). */
  hookPeakDbfs: number | null;
  hookRmsDbfs: number | null;
  /** Seconds of audio the measurement covered; null = unmeasured. */
  coverageSec: number | null;
  loudness: AudioHookLoudnessEvidence | null;
  /** Fingerprint of the voice WAV measured; null when none was. */
  audioFingerprint: string | null;
  /** Names of fields that are null because they were not measured. */
  unmeasured: string[];
  disclosure: string;
}

const round = (n: number, dp = 3): number => {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
};
const isFiniteNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const ampToDbfs = (amp: number): number =>
  amp <= 0 ? -96 : round(20 * Math.log10(amp), 1);

// Batch 73 owner fix 2: plausibility bounds + text screen at source.
// Caller values were stored verbatim (future measuredAt, 1e9
// onset/first-word/peak); sanitize kept a year-9999 record with a
// phone method/disclosure. Implausible = unmeasured (null), never
// stored, never a pass. Digit scripts fold before the phone screen.
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const unsafeEvidenceText = (text: string): boolean => {
  const folded = foldDigits(text);
  // Batch 113 (batch112 hunt #3): owner-fold belt replacing
  // the gaps in this older copy — secret/token label+code
  // incl. squashed/leet forms (secret_hunter2, s3cret,
  // tokenabc123), guaranteeing, leet clearance (cl34red),
  // disregard/forget/override injection and spelled phone
  // (ownerClaimLabelUnsafe) plus digit-script phone in any
  // script (ownerDigitPhoneHit; already folded below) are
  // unsafe, so such method/disclosure/loudness method+source
  // and transcript-line text is withheld generic in
  // measureAudioHookEvidence/sanitizeAudioHookEvidence
  // instead of stored verbatim in persisted evidence. Bare
  // secret/token noun prose ("secret ingredient", "queue
  // token counter", "cleared the desk") and a clean licence
  // label (CC-BY 4.0, verbatim data, never "cleared") pass.
  // The existing 2999 measuredAt drop and getter-safe drop
  // are unchanged.
  return ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)
    || INVISIBLE.test(text)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    || /\b(bearer\s+\S+|sk-[A-Za-z0-9]{8,})/i.test(text)
    || /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(text)
    || /\bguarantee[ds]?\b|guar[a4]nteed/i.test(text)
    || /\b(all rights cleared|rights[- ]clear(ed)?|clearance( granted)?|fully cleared|licen[cs]e cleared)\b/i.test(text);
};
const MAX_BASE64 = 8_000_000;
const boundedBase64 = (v: unknown): string | null =>
  typeof v === 'string' && v.length > 0 && v.length <= MAX_BASE64
  && /^[A-Za-z0-9+/=\s]+$/.test(v) ? v : null;
const plausibleDb = (v: unknown): v is number =>
  isFiniteNum(v) && v >= -120 && v <= 10;
const plausibleLufs = (v: unknown): v is number =>
  isFiniteNum(v) && v >= -80 && v <= 0;
/** Valid, not-future measuredAt (5-min clock skew), else null. */
const plausibleMeasuredAt = (v: unknown): string | null =>
  typeof v === 'string' && v.length <= 40
  && Number.isFinite(Date.parse(v))
  && Date.parse(v) <= Date.now() + 5 * 60_000 ? v : null;
// Batch 113: forged-evidence labels echoed by audit/describe
// are enum/plausibility-checked, never quoted verbatim.
const safeSourceLabel = (v: unknown): string =>
  v === 'voice_stem' || v === 'mix' || v === 'caller_measured' || v === 'none'
    ? v : 'source unrecorded';
const safeUnmeasuredLabel = (v: unknown): string =>
  (Array.isArray(v) ? v.slice(0, 32) : [])
    .filter((x): x is string => typeof x === 'string' && x.length <= 60
      && /^[a-zA-Z][a-zA-Z0-9]*$/.test(x) && !unsafeEvidenceText(x))
    .join(', ');

/**
 * Cheap stable fingerprint of a base64 audio payload (length +
 * FNV-1a over the string). Binds evidence to the exact voice WAV;
 * not a security hash — approval integrity has its own.
 */
export function audioWavFingerprint(audioWavBase64: string | null | undefined): string | null {
  // Batch 73: bound before hashing an unbounded payload.
  const bounded = boundedBase64(audioWavBase64);
  if (!bounded) return null;
  let h = 0x811c9dc5;
  for (let i = 0; i < bounded.length; i++) {
    h ^= bounded.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `wav-${bounded.length}-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

function base64ToBytes(b64: string): Uint8Array | null {
  try {
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export interface MeasureAudioHookEvidenceInput {
  /** Voice WAV (PCM16 base64) — the stem the run carries. */
  audioWavBase64?: string | null;
  /** Ears artefacts already on the run (validated word marks first). */
  eyesAndEars?: {
    wordMarks?: readonly { startSec: number }[] | null;
    transcriptLines?: readonly { startSec: number; text: string }[] | null;
  } | null;
  /** Explicit first-word time from a caller measurement (wins over ears). */
  firstWordStartSec?: number | null;
  hasBgm?: boolean | null;
  /** Caller-measured BGM RMS (dBFS) in the first-word window, in-mix. */
  bgmLevelDbfs?: number | null;
  /**
   * Batch 27C: BGM stem as PCM16 WAV base64 (arranged stem, or raw
   * track looped to cover the hook + first-word window as render
   * loops it). Measured here; never persisted itself.
   */
  bgmWavBase64?: string | null;
  /**
   * Render gain that will be applied to the BGM stem in the mix
   * (musicTrack.volumeRatio). Without it the stem level can be
   * measured but the in-mix level and premix cannot — those stay
   * unmeasured, disclosed, rather than assuming a gain.
   */
  bgmGain?: number | null;
  /** Voice gain in the mix (render uses 1.0). Default 1. */
  voiceGain?: number | null;
  /** Caller-measured voice RMS (dBFS); overrides the WAV measurement. */
  voiceLevelDbfs?: number | null;
  /** Caller-measured onset times (mix); overrides the WAV stem read. */
  onsetTimesSec?: readonly number[] | null;
  hookPeakDbfs?: number | null;
  hookRmsDbfs?: number | null;
  coverageSec?: number | null;
  /** Real loudness measurement (loudnessMeasure shape) if available. */
  loudness?: {
    integratedLufs?: number | null;
    truePeakDb?: number | null;
    method?: string;
    source?: string;
  } | null;
  /** Existing PCM loudness report on the run (estimated LUFS). */
  audioLoudness?: {
    rmsDb: number;
    peakDb: number;
    estimatedLufs: number;
  } | null;
  measuredAt?: string;
}

type ParsedStem = NonNullable<ReturnType<typeof parseWavPcm16>>;

/** RMS (dBFS) of a stem over [startSec, startSec+durSec); null when the
 *  stem does not fully cover the window (no partial-window level claim). */
function stemWindowRmsDbfs(stem: ParsedStem, startSec: number, durSec: number): number | null {
  const channels = Math.max(1, stem.channels);
  const frameCount = Math.floor(stem.samples.length / channels);
  const start = Math.floor(startSec * stem.sampleRate);
  const end = Math.ceil((startSec + durSec) * stem.sampleRate);
  if (start < 0 || end > frameCount || end <= start) return null;
  let sumSq = 0;
  let count = 0;
  for (let f = start; f < end; f++) {
    for (let c = 0; c < channels; c++) {
      const v = stem.samples[f * channels + c] / 32768;
      sumSq += v * v;
      count++;
    }
  }
  return count > 0 ? ampToDbfs(Math.sqrt(sumSq / count)) : null;
}

/** Mono (channel-mean) sample at time t; 0 outside the stem's coverage. */
function stemSampleAt(stem: ParsedStem | null, tSec: number): number {
  if (!stem) return 0;
  const channels = Math.max(1, stem.channels);
  const frame = Math.floor(tSec * stem.sampleRate);
  if (frame < 0 || frame * channels + channels > stem.samples.length) return 0;
  let sum = 0;
  for (let c = 0; c < channels; c++) sum += stem.samples[frame * channels + c] / 32768;
  return sum / channels;
}

/** Onset times (first 2s) of a mono float signal at the silence floor. */
function onsetTimesOfSignal(signal: Float32Array, sampleRate: number): number[] {
  const silenceAmp = 10 ** (AUDIO_HOOK_THRESHOLDS.silenceDbfs / 20);
  const quietGap = Math.ceil(0.1 * sampleRate);
  const onsets: number[] = [];
  let quietRun = quietGap;
  for (let f = 0; f < signal.length && onsets.length < 20; f++) {
    if (Math.abs(signal[f]) >= silenceAmp) {
      if (quietRun >= quietGap) onsets.push(round(f / sampleRate));
      quietRun = 0;
    } else {
      quietRun++;
    }
  }
  return onsets;
}

/**
 * Measure audio-hook evidence from run artefacts. Pure/dry: no
 * provider calls, no decode beyond the PCM16 WAV the run already
 * carries. Anything not measurable stays null and is named in
 * `unmeasured`.
 */
export function measureAudioHookEvidence(
  input: MeasureAudioHookEvidenceInput,
): AudioHookEvidence {
  // Batch 73: getter/proxy input fails closed to unmeasured.
  try {
    return measureAudioHookEvidenceInner(input ?? {});
  } catch {
    const fallback = measureAudioHookEvidenceInner({});
    return {
      ...fallback,
      disclosure:
        'Audio-hook evidence input was corrupt (unreadable) — every field unmeasured, ' +
        'disclosed, never assumed passing. Human approval required, auto-publish OFF.',
    };
  }
}
function measureAudioHookEvidenceInner(
  input: MeasureAudioHookEvidenceInput,
): AudioHookEvidence {
  const T = AUDIO_HOOK_THRESHOLDS;
  // Batch 73: future/garbage measuredAt is rejected, not stored;
  // the measurement time falls back to now and is disclosed below.
  const measuredAtRejected = input.measuredAt !== undefined
    && plausibleMeasuredAt(input.measuredAt) === null;
  const measuredAt = plausibleMeasuredAt(input.measuredAt)
    ?? new Date().toISOString();

  // First word: caller measurement, then validated word marks, then
  // the first transcript line (segment-level, labelled as such).
  let firstWordStartSec: number | null = null;
  let firstWordSource: AudioHookEvidence['firstWordSource'] = null;
  if (isFiniteNum(input.firstWordStartSec)
    && input.firstWordStartSec >= 0 && input.firstWordStartSec <= 60) {
    firstWordStartSec = round(input.firstWordStartSec);
    firstWordSource = 'caller_measured';
  } else {
    // Batch 73: bound before scanning — 200k marks are not scanned;
    // an over-cap list is unmeasured, not silently truncated.
    const rawMarks = input.eyesAndEars?.wordMarks;
    const marks = (Array.isArray(rawMarks) && rawMarks.length <= 500 ? rawMarks : [])
      .filter((m) => isFiniteNum(m?.startSec) && m.startSec >= 0 && m.startSec <= 60)
      .sort((a, b) => a.startSec - b.startSec);
    if (marks.length > 0) {
      firstWordStartSec = round(marks[0].startSec);
      firstWordSource = 'ears_word_marks';
    } else {
      const rawLines = input.eyesAndEars?.transcriptLines;
      const lines = (Array.isArray(rawLines) && rawLines.length <= 500 ? rawLines : [])
        .filter((l) => isFiniteNum(l?.startSec) && l.startSec >= 0 && l.startSec <= 60 && typeof l?.text === 'string' && l.text.length <= 500 && l.text.trim() && !unsafeEvidenceText(l.text))
        .sort((a, b) => a.startSec - b.startSec);
      if (lines.length > 0) {
        firstWordStartSec = round(lines[0].startSec);
        firstWordSource = 'ears_transcript_line';
      }
    }
  }

  // Voice stem measurement from the WAV the run carries.
  let onsetTimesSec: number[] | null = null;
  let hookPeakDbfs: number | null = null;
  let hookRmsDbfs: number | null = null;
  let coverageSec: number | null = null;
  let voiceLevelDbfs: number | null = null;
  let source: AudioEvidenceSource = 'none';
  const voiceBase64 = boundedBase64(input.audioWavBase64);
  const audioFingerprint = audioWavFingerprint(voiceBase64);
  const bytes = voiceBase64 ? base64ToBytes(voiceBase64) : null;
  const parsed = bytes ? parseWavPcm16(bytes) : null;
  if (parsed && parsed.samples.length > 0 && parsed.sampleRate > 0) {
    source = 'voice_stem';
    const { samples, sampleRate, channels } = parsed;
    const frameCount = Math.floor(samples.length / Math.max(1, channels));
    coverageSec = round(frameCount / sampleRate);
    const silenceAmp = 10 ** (T.silenceDbfs / 20);
    const frameAmp = (frame: number): number => {
      let peak = 0;
      for (let c = 0; c < channels; c++) {
        const v = Math.abs(samples[frame * channels + c]) / 32768;
        if (v > peak) peak = v;
      }
      return peak;
    };
    // Onsets in the first 2s: first frame at/above the silence
    // floor, then re-crossings after >=100ms below the floor.
    const onsetWindowFrames = Math.min(frameCount, Math.ceil(2 * sampleRate));
    const quietGapFrames = Math.ceil(0.1 * sampleRate);
    const onsets: number[] = [];
    let quietRun = quietGapFrames; // t=0 counts as preceded by quiet
    for (let f = 0; f < onsetWindowFrames && onsets.length < 20; f++) {
      if (frameAmp(f) >= silenceAmp) {
        if (quietRun >= quietGapFrames) onsets.push(round(f / sampleRate));
        quietRun = 0;
      } else {
        quietRun++;
      }
    }
    onsetTimesSec = onsets;
    // Hook-window peak/RMS (0..0.5s).
    const hookFrames = Math.min(frameCount, Math.ceil(T.windowSec * sampleRate));
    let peak = 0;
    let sumSq = 0;
    let count = 0;
    for (let f = 0; f < hookFrames; f++) {
      for (let c = 0; c < channels; c++) {
        const v = samples[f * channels + c] / 32768;
        if (Math.abs(v) > peak) peak = Math.abs(v);
        sumSq += v * v;
        count++;
      }
    }
    hookPeakDbfs = ampToDbfs(peak);
    hookRmsDbfs = count > 0 ? ampToDbfs(Math.sqrt(sumSq / count)) : null;
    // Voice level across the first-word window [firstWord, +0.5s);
    // without a first-word time the hook window itself is used and
    // the method string says so.
    const winStartSec = firstWordStartSec ?? 0;
    const winStart = Math.min(frameCount, Math.floor(winStartSec * sampleRate));
    const winEnd = Math.min(frameCount, Math.ceil((winStartSec + T.windowSec) * sampleRate));
    if (winEnd > winStart) {
      let vSumSq = 0;
      let vCount = 0;
      for (let f = winStart; f < winEnd; f++) {
        for (let c = 0; c < channels; c++) {
          const v = samples[f * channels + c] / 32768;
          vSumSq += v * v;
          vCount++;
        }
      }
      voiceLevelDbfs = vCount > 0 ? ampToDbfs(Math.sqrt(vSumSq / vCount)) : null;
    }
  }

  // Batch 27C: BGM stem + premix measurement when the pipeline
  // supplies the stem PCM and the render gain. Stem level is
  // measured pre-gain; the in-mix level and premix apply the gain.
  // No stem or no gain = those fields stay null, named unmeasured.
  let bgmStemLevelDbfs: number | null = null;
  let bgmGainApplied: number | null = null;
  let mixOnsetTimesSec: number[] | null = null;
  let mixHookPeakDbfs: number | null = null;
  let mixHookRmsDbfs: number | null = null;
  let mixCoverageSec: number | null = null;
  let computedBgmLevelDbfs: number | null = null;
  const bgmBase64 = boundedBase64(input.bgmWavBase64);
  const bgmFingerprint = audioWavFingerprint(bgmBase64);
  const bgmBytes = bgmBase64 ? base64ToBytes(bgmBase64) : null;
  const bgmStem = bgmBytes ? parseWavPcm16(bgmBytes) : null;
  const bgmStemUsable =
    bgmStem && bgmStem.samples.length > 0 && bgmStem.sampleRate > 0 ? bgmStem : null;
  if (bgmStemUsable) {
    bgmStemLevelDbfs = stemWindowRmsDbfs(bgmStemUsable, firstWordStartSec ?? 0, T.windowSec);
    const gain = input.bgmGain;
    if (bgmStemLevelDbfs !== null && isFiniteNum(gain) && gain > 0 && gain <= 2) {
      bgmGainApplied = round(gain, 4);
      computedBgmLevelDbfs = round(bgmStemLevelDbfs + 20 * Math.log10(gain), 1);
      const voiceGain =
        isFiniteNum(input.voiceGain) && input.voiceGain > 0 && input.voiceGain <= 2
          ? input.voiceGain
          : 1;
      const bgmCoverage =
        Math.floor(bgmStemUsable.samples.length / Math.max(1, bgmStemUsable.channels)) /
        bgmStemUsable.sampleRate;
      const mixRate = Math.min(
        48000,
        Math.max(bgmStemUsable.sampleRate, parsed?.sampleRate ?? 0, 8000),
      );
      const mixDurSec = Math.min(2, bgmCoverage);
      const mixFrames = Math.max(0, Math.floor(mixDurSec * mixRate));
      if (mixFrames > 0) {
        const mix = new Float32Array(mixFrames);
        for (let f = 0; f < mixFrames; f++) {
          const t = f / mixRate;
          mix[f] =
            stemSampleAt(parsed, t) * voiceGain + stemSampleAt(bgmStemUsable, t) * gain;
        }
        mixOnsetTimesSec = onsetTimesOfSignal(mix, mixRate);
        const hookFrames = Math.min(mixFrames, Math.ceil(T.windowSec * mixRate));
        let peak = 0;
        let sumSq = 0;
        for (let f = 0; f < hookFrames; f++) {
          peak = Math.max(peak, Math.abs(mix[f]));
          sumSq += mix[f] * mix[f];
        }
        mixHookPeakDbfs = ampToDbfs(peak);
        mixHookRmsDbfs = hookFrames > 0 ? ampToDbfs(Math.sqrt(sumSq / hookFrames)) : null;
        mixCoverageSec = round(mixDurSec);
        // The premix is the audio the viewer hears first: it becomes
        // the headline onset/energy read (voice-stem values remain
        // recoverable from voiceLevelDbfs/first-word timing).
        onsetTimesSec = mixOnsetTimesSec;
        hookPeakDbfs = mixHookPeakDbfs;
        hookRmsDbfs = mixHookRmsDbfs;
        coverageSec = Math.max(coverageSec ?? 0, mixCoverageSec);
        source = 'mix';
      }
    }
  }

  // Caller-measured mix values override the stem read and relabel
  // the source — a caller who measured the rendered mix knows more
  // than the stem does.
  // Batch 73: implausible caller values (1e9 onset/peak, negative
  // coverage) are rejected — the stem read / null stands instead.
  if (Array.isArray(input.onsetTimesSec) && input.onsetTimesSec.length <= 20
    && input.onsetTimesSec.every((n) => isFiniteNum(n) && n >= 0 && n <= 60)) {
    onsetTimesSec = input.onsetTimesSec.map((n) => round(n)).sort((a, b) => a - b);
    source = 'caller_measured';
  }
  if (plausibleDb(input.hookPeakDbfs)) hookPeakDbfs = round(input.hookPeakDbfs, 1);
  if (plausibleDb(input.hookRmsDbfs)) hookRmsDbfs = round(input.hookRmsDbfs, 1);
  if (isFiniteNum(input.coverageSec) && input.coverageSec >= 0 && input.coverageSec <= 3600) {
    coverageSec = round(input.coverageSec);
  }
  if (plausibleDb(input.voiceLevelDbfs)) voiceLevelDbfs = round(input.voiceLevelDbfs, 1);
  const bgmLevelDbfs = plausibleDb(input.bgmLevelDbfs)
    ? round(input.bgmLevelDbfs, 1)
    : computedBgmLevelDbfs;
  // A supplied BGM stem is itself evidence BGM is present.
  const hasBgm = bgmStemUsable
    ? true
    : typeof input.hasBgm === 'boolean'
      ? input.hasBgm
      : null;

  // Loudness: real loudnorm shape wins; else the existing PCM
  // report, labelled estimated. Neither = null, never invented.
  let loudness: AudioHookLoudnessEvidence | null = null;
  const safeLoudnessText = (v: unknown, max: number, fallback: string): string =>
    typeof v === 'string' && v.trim() && v.length <= max && !unsafeEvidenceText(v)
      ? v : fallback;
  if (input.loudness && (plausibleLufs(input.loudness.integratedLufs) || plausibleDb(input.loudness.truePeakDb))) {
    loudness = {
      integratedLufs: plausibleLufs(input.loudness.integratedLufs) ? round(input.loudness.integratedLufs, 1) : null,
      truePeakDb: plausibleDb(input.loudness.truePeakDb) ? round(input.loudness.truePeakDb, 1) : null,
      rmsDbfs: plausibleDb(input.audioLoudness?.rmsDb) ? round(input.audioLoudness!.rmsDb, 1) : null,
      peakDbfs: plausibleDb(input.audioLoudness?.peakDb) ? round(input.audioLoudness!.peakDb, 1) : null,
      estimatedLufs: null,
      method: safeLoudnessText(input.loudness.method, 600, 'ffmpeg loudnorm analysis (print_format=json)'),
      source: safeLoudnessText(input.loudness.source, 200, 'server/loudnessMeasure'),
    };
  } else if (input.audioLoudness
    && (plausibleDb(input.audioLoudness.rmsDb) || plausibleDb(input.audioLoudness.peakDb)
      || plausibleLufs(input.audioLoudness.estimatedLufs))) {
    loudness = {
      integratedLufs: null,
      truePeakDb: null,
      rmsDbfs: plausibleDb(input.audioLoudness.rmsDb) ? round(input.audioLoudness.rmsDb, 1) : null,
      peakDbfs: plausibleDb(input.audioLoudness.peakDb) ? round(input.audioLoudness.peakDb, 1) : null,
      estimatedLufs: plausibleLufs(input.audioLoudness.estimatedLufs) ? round(input.audioLoudness.estimatedLufs, 1) : null,
      method: 'PCM16 RMS measurement of the voice stem; LUFS is an RMS-derived estimate, not loudnorm',
      source: 'run audioLoudness report',
    };
  }

  const unmeasured: string[] = [];
  if (onsetTimesSec === null) unmeasured.push('onsetTimesSec');
  if (firstWordStartSec === null) unmeasured.push('firstWordStartSec');
  if (hasBgm === null) unmeasured.push('hasBgm');
  if (hasBgm !== false && bgmLevelDbfs === null) unmeasured.push('bgmLevelDbfs');
  if (hasBgm === true && bgmStemLevelDbfs === null) unmeasured.push('bgmStemLevelDbfs');
  if (hasBgm === true && mixOnsetTimesSec === null) unmeasured.push('mixOnsetTimesSec');
  if (voiceLevelDbfs === null) unmeasured.push('voiceLevelDbfs');
  if (hookPeakDbfs === null) unmeasured.push('hookPeakDbfs');
  if (coverageSec === null) unmeasured.push('coverageSec');
  if (loudness === null) unmeasured.push('loudness');

  const method =
    source === 'mix'
      ? `Premix measurement from stems (voice x ${isFiniteNum(input.voiceGain) ? input.voiceGain : 1} + ` +
        `BGM stem x render gain ${bgmGainApplied}; onset = first premix frame at/above ${T.silenceDbfs} dBFS, ` +
        `re-crossings after 100ms quiet, first 2s; hook peak/RMS over 0..${T.windowSec}s; ` +
        `voice and BGM levels RMS over [firstWord, firstWord+${T.windowSec}s)` +
        `${firstWordStartSec === null ? ' — no first-word time, hook window used' : ''}). ` +
        'Premix before amix normalisation/loudnorm, which scale both stems equally and cannot ' +
        'change the voice-over-BGM margin; absolute premix level is not the final mastered level.'
      : source === 'voice_stem'
      ? `PCM16 voice-stem measurement (onset = first frame at/above ${T.silenceDbfs} dBFS, re-crossings after 100ms quiet, first 2s; ` +
        `hook peak/RMS over 0..${T.windowSec}s; voice level RMS over [firstWord, firstWord+${T.windowSec}s)` +
        `${firstWordStartSec === null ? ' — no first-word time, hook window used' : ''}). ` +
        'Stem, not rendered mix: BGM masking/mix onset need the BGM stem + render gain, unmeasured here.'
      : source === 'caller_measured'
        ? 'Caller-supplied measured onset/level values, stored verbatim with provenance.'
        : 'No audio artefact was available to measure; every field is unmeasured, disclosed.';

  return {
    version: AUDIO_HOOK_EVIDENCE_VERSION,
    measuredAt,
    source,
    method,
    onsetTimesSec,
    firstWordStartSec,
    firstWordSource,
    hasBgm,
    bgmLevelDbfs,
    bgmStemLevelDbfs,
    bgmGainApplied,
    mixOnsetTimesSec,
    mixHookPeakDbfs,
    mixHookRmsDbfs,
    mixCoverageSec,
    bgmFingerprint,
    voiceLevelDbfs,
    hookPeakDbfs,
    hookRmsDbfs,
    coverageSec,
    loudness,
    audioFingerprint,
    unmeasured,
    disclosure:
      `Audio-hook evidence (${source}, measured ${measuredAt}): ` +
      `${measuredAtRejected ? 'supplied measuredAt was future/garbage and was rejected, not stored. ' : ''}` +
      `${unmeasured.length ? `unmeasured: ${unmeasured.join(', ')} — disclosed, never assumed passing. ` : 'all fields measured. '}` +
      'Raw measurements only, no stored verdict; approval recomputes the audit from these numbers. ' +
      'Does not clear music/voice rights. Human approval required, auto-publish OFF.',
  };
}

/** Run-shaped convenience: measure from the artefacts a run carries. */
export function measureAudioHookEvidenceForRun(
  run: {
    audioWavBase64?: string | null;
    eyesAndEars?: MeasureAudioHookEvidenceInput['eyesAndEars'];
    musicTrack?: unknown | null;
    licensedMusicAssetId?: string | null;
    audioLoudness?: MeasureAudioHookEvidenceInput['audioLoudness'];
  },
  opts: Omit<MeasureAudioHookEvidenceInput, 'audioWavBase64' | 'eyesAndEars' | 'hasBgm' | 'audioLoudness'> = {},
): AudioHookEvidence {
  try {
    return measureAudioHookEvidenceForRunInner(run, opts);
  } catch {
    return measureAudioHookEvidence({});
  }
}
function measureAudioHookEvidenceForRunInner(
  run: Parameters<typeof measureAudioHookEvidenceForRun>[0],
  opts: Parameters<typeof measureAudioHookEvidenceForRun>[1] = {},
): AudioHookEvidence {
  return measureAudioHookEvidence({
    audioWavBase64: run.audioWavBase64 ?? null,
    eyesAndEars: run.eyesAndEars ?? null,
    hasBgm: Boolean(run.musicTrack || run.licensedMusicAssetId),
    audioLoudness: run.audioLoudness ?? null,
    ...opts,
  });
}

const cleanDb = (v: unknown): number | null =>
  isFiniteNum(v) && v >= -120 && v <= 10 ? round(v, 1) : null;
const cleanSec = (v: unknown): number | null =>
  isFiniteNum(v) && v >= 0 && v <= 3600 ? round(v) : null;
const cleanText = (v: unknown, max = 600): string =>
  // Batch 73: overlong or phone/guarantee/clearance/invisible text
  // is withheld whole, never truncated into a clean-looking label.
  typeof v === 'string' && v.length <= max && !unsafeEvidenceText(v)
    ? v.replace(/\s+/g, ' ').trim() : '';
const cleanFingerprint = (v: unknown): string | null =>
  typeof v === 'string' && /^wav-\d{1,8}-[0-9a-f]{8}$/.test(v) ? v : null;

/**
 * Sanitise evidence read back from storage. Corrupt fields degrade
 * to null (unmeasured, disclosed) rather than being trusted; a
 * record without a valid version/measuredAt/source is dropped
 * entirely (absence = unmeasured, never passed). Old runs without
 * the field stay without it — never backfilled on load.
 */
export function sanitizeAudioHookEvidence(raw: unknown): AudioHookEvidence | undefined {
  // Batch 73: getter/proxy record fails closed (dropped = unmeasured).
  try {
    return sanitizeAudioHookEvidenceInner(raw);
  } catch {
    return undefined;
  }
}
function sanitizeAudioHookEvidenceInner(raw: unknown): AudioHookEvidence | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (r.version !== AUDIO_HOOK_EVIDENCE_VERSION) return undefined;
  // Batch 73: a year-9999/future/garbage measuredAt drops the record.
  const measuredAt = plausibleMeasuredAt(r.measuredAt);
  const source = (['voice_stem', 'mix', 'caller_measured', 'none'] as const).includes(
    r.source as AudioEvidenceSource,
  )
    ? (r.source as AudioEvidenceSource)
    : null;
  if (!measuredAt || !source) return undefined;

  // Batch 73: bound onset lists before scanning; over-cap = null.
  const cleanOnsets = (v: unknown): number[] | null =>
    Array.isArray(v) && v.length <= 20
      ? v.map((n) => (isFiniteNum(n) && n >= 0 && n <= 60 ? round(n) : null))
          .filter((n): n is number => n !== null)
          .sort((a, b) => a - b)
      : null;
  const onsetTimesSec = cleanOnsets(r.onsetTimesSec);
  const firstWordStartSec =
    isFiniteNum(r.firstWordStartSec) && r.firstWordStartSec >= 0 && r.firstWordStartSec <= 60
      ? round(r.firstWordStartSec) : null;
  const firstWordSource =
    firstWordStartSec !== null &&
    (['ears_word_marks', 'ears_transcript_line', 'caller_measured'] as const).includes(
      r.firstWordSource as never,
    )
      ? (r.firstWordSource as AudioHookEvidence['firstWordSource'])
      : null;
  const hasBgm = typeof r.hasBgm === 'boolean' ? r.hasBgm : null;
  const bgmLevelDbfs = cleanDb(r.bgmLevelDbfs);
  // Batch 27C stem/mix fields; absent on pre-27 records -> null,
  // named unmeasured below, never backfilled.
  const bgmStemLevelDbfs = cleanDb(r.bgmStemLevelDbfs);
  const bgmGainApplied =
    isFiniteNum(r.bgmGainApplied) && r.bgmGainApplied > 0 && r.bgmGainApplied <= 2
      ? round(r.bgmGainApplied, 4)
      : null;
  const mixOnsetTimesSec = cleanOnsets(r.mixOnsetTimesSec);
  const mixHookPeakDbfs = cleanDb(r.mixHookPeakDbfs);
  const mixHookRmsDbfs = cleanDb(r.mixHookRmsDbfs);
  const mixCoverageSec = cleanSec(r.mixCoverageSec);
  // A record claiming source 'mix' without mix measurements cannot
  // pass as a mix read: downgrade to what the remaining fields support.
  const effectiveSource: AudioEvidenceSource =
    source === 'mix' && mixOnsetTimesSec === null
      ? onsetTimesSec !== null
        ? 'voice_stem'
        : 'none'
      : source;
  const voiceLevelDbfs = cleanDb(r.voiceLevelDbfs);
  const hookPeakDbfs = cleanDb(r.hookPeakDbfs);
  const hookRmsDbfs = cleanDb(r.hookRmsDbfs);
  const coverageSec = cleanSec(r.coverageSec);

  let loudness: AudioHookLoudnessEvidence | null = null;
  if (r.loudness && typeof r.loudness === 'object') {
    const l = r.loudness as Record<string, unknown>;
    const integratedLufs = isFiniteNum(l.integratedLufs) && l.integratedLufs >= -80 && l.integratedLufs <= 0
      ? round(l.integratedLufs, 1)
      : null;
    const estimatedLufs = isFiniteNum(l.estimatedLufs) && l.estimatedLufs >= -80 && l.estimatedLufs <= 0
      ? round(l.estimatedLufs, 1)
      : null;
    loudness = {
      integratedLufs,
      truePeakDb: cleanDb(l.truePeakDb),
      rmsDbfs: cleanDb(l.rmsDbfs),
      peakDbfs: cleanDb(l.peakDbfs),
      estimatedLufs,
      method: cleanText(l.method) || 'method unrecorded',
      source: cleanText(l.source, 200) || 'source unrecorded',
    };
    if (
      loudness.integratedLufs === null && loudness.truePeakDb === null &&
      loudness.rmsDbfs === null && loudness.peakDbfs === null && loudness.estimatedLufs === null
    ) {
      loudness = null;
    }
  }

  const unmeasured: string[] = [];
  if (onsetTimesSec === null) unmeasured.push('onsetTimesSec');
  if (firstWordStartSec === null) unmeasured.push('firstWordStartSec');
  if (hasBgm === null) unmeasured.push('hasBgm');
  if (hasBgm !== false && bgmLevelDbfs === null) unmeasured.push('bgmLevelDbfs');
  if (hasBgm === true && bgmStemLevelDbfs === null) unmeasured.push('bgmStemLevelDbfs');
  if (hasBgm === true && mixOnsetTimesSec === null) unmeasured.push('mixOnsetTimesSec');
  if (voiceLevelDbfs === null) unmeasured.push('voiceLevelDbfs');
  if (hookPeakDbfs === null) unmeasured.push('hookPeakDbfs');
  if (coverageSec === null) unmeasured.push('coverageSec');
  if (loudness === null) unmeasured.push('loudness');

  return {
    version: AUDIO_HOOK_EVIDENCE_VERSION,
    measuredAt,
    source: effectiveSource,
    method: cleanText(r.method) || 'method unrecorded',
    onsetTimesSec,
    firstWordStartSec,
    firstWordSource,
    hasBgm,
    bgmLevelDbfs,
    bgmStemLevelDbfs,
    bgmGainApplied,
    mixOnsetTimesSec,
    mixHookPeakDbfs,
    mixHookRmsDbfs,
    mixCoverageSec,
    bgmFingerprint: cleanFingerprint(r.bgmFingerprint),
    voiceLevelDbfs,
    hookPeakDbfs,
    hookRmsDbfs,
    coverageSec,
    loudness,
    audioFingerprint: cleanFingerprint(r.audioFingerprint),
    unmeasured,
    disclosure:
      cleanText(r.disclosure) ||
      `Audio-hook evidence (${effectiveSource}, measured ${measuredAt}); unmeasured fields disclosed, never assumed passing.`,
  };
}

/** Map persisted evidence onto the batch-24A audit input shape. */
export function audioHookInputFromEvidence(
  evidence: AudioHookEvidence | null | undefined,
): AudioHookInput | null {
  try {
    return audioHookInputFromEvidenceInner(evidence);
  } catch {
    return null;
  }
}
function audioHookInputFromEvidenceInner(
  evidence: AudioHookEvidence | null | undefined,
): AudioHookInput | null {
  if (!evidence) return null;
  return {
    // Batch 27C: approval recomputes dead air from the premix onset
    // when measured; a caller-measured headline onset wins over it.
    onsetTimesSec:
      evidence.source !== 'caller_measured' && evidence.mixOnsetTimesSec != null
        ? evidence.mixOnsetTimesSec
        : evidence.onsetTimesSec,
    firstWordStartSec: evidence.firstWordStartSec,
    hasBgm: evidence.hasBgm,
    bgmLevelDbfs: evidence.bgmLevelDbfs,
    voiceLevelDbfs: evidence.voiceLevelDbfs,
  };
}

const combineVerdict = (subchecks: Subcheck[]): AuditVerdict => {
  if (subchecks.some((s) => s.status === 'fail')) return 'fail';
  if (subchecks.some((s) => s.status === 'unmeasured')) return 'unmeasured';
  if (subchecks.some((s) => s.status === 'warn')) return 'warn';
  return 'pass';
};

/**
 * Recompute the audio-hook audit from persisted evidence. The
 * batch-24A audit does the core read; this layer adds what only
 * persisted evidence can say:
 *   - measured hook peak/RMS replace the onset-energy sub-check
 *     (onset times alone carry no amplitude, so without this a
 *     persisted record could never pass);
 *   - a measured empty onset list with full coverage is measured
 *     silence (fail), not unmeasured;
 *   - voice-stem dead air with BGM present degrades to unmeasured
 *     (the bed may fill t=0; the mix onset was not measured);
 *   - coverage shorter than the hook window is unmeasured for the
 *     remainder.
 * Absent evidence = unmeasured, disclosed (old-run degrade).
 */
export function auditAudioHookEvidence(
  evidence: AudioHookEvidence | null | undefined,
): AudioHookAudit {
  try {
    return auditAudioHookEvidenceInner(evidence);
  } catch {
    return auditAudioHookEvidenceInner(null);
  }
}
function auditAudioHookEvidenceInner(
  evidence: AudioHookEvidence | null | undefined,
): AudioHookAudit {
  const T = AUDIO_HOOK_THRESHOLDS;
  if (!evidence) {
    const base = auditAudioHook(null);
    return {
      ...base,
      disclosure:
        'No audio-hook evidence recorded on this run (recorded before batch 26, or no audio artefact) — ' +
        'audio hook unmeasured, disclosed, never assumed passing. ' + base.disclosure,
    };
  }
  const base = auditAudioHook(audioHookInputFromEvidence(evidence));
  let subchecks = [...base.subchecks];

  // Measured silence: audio present, full hook-window coverage, no
  // onset crossed the floor. The base audit reads an empty onset
  // list as unmeasured; persisted evidence knows better.
  const effectiveOnsets =
    evidence.source !== 'caller_measured' && evidence.mixOnsetTimesSec != null
      ? evidence.mixOnsetTimesSec
      : evidence.onsetTimesSec;
  const effectiveCoverage =
    evidence.source === 'mix' && evidence.mixCoverageSec != null
      ? evidence.mixCoverageSec
      : evidence.coverageSec;
  const measuredSilence =
    Array.isArray(effectiveOnsets) &&
    effectiveOnsets.length === 0 &&
    effectiveCoverage !== null &&
    effectiveCoverage >= T.windowSec;
  if (measuredSilence) {
    subchecks = subchecks.map((s) =>
      s.name === 'dead_air'
        ? {
            name: 'dead_air',
            status: 'fail' as const,
            detail: `measured silence: no onset at/above ${T.silenceDbfs} dBFS in the first ${T.windowSec}s of the ${evidence.source === 'voice_stem' ? 'voice stem' : evidence.source === 'mix' ? 'premix (voice + BGM at render gains)' : 'measured audio'} — the hook window is silent`,
          }
        : s,
    );
  }

  // Voice stem + BGM: late voice onset does not prove mix dead air.
  if (evidence.source === 'voice_stem' && evidence.hasBgm === true) {
    subchecks = subchecks.map((s) =>
      s.name === 'dead_air' && s.status === 'fail' && !measuredSilence
        ? {
            name: 'dead_air',
            status: 'unmeasured' as const,
            detail:
              'voice stem starts late but BGM is present and the rendered-mix onset was not measured — ' +
              'mix dead air unmeasured (the bed may fill t=0); first-word timing below still stands',
          }
        : s,
    );
    if (measuredSilence) {
      // Silent voice stem with BGM: the spoken hook is absent even
      // if the bed plays — keep the fail, say why precisely.
      subchecks = subchecks.map((s) =>
        s.name === 'dead_air'
          ? {
              ...s,
              detail:
                `measured silence on the voice stem in the first ${T.windowSec}s — no spoken hook at t=0 ` +
                '(BGM presence does not substitute for the voice hook)',
            }
          : s,
      );
    }
  }

  // Onset energy from the measured hook peak (premix peak when the
  // mix was measured and no caller headline overrides it).
  const effectivePeak =
    evidence.source !== 'caller_measured' && evidence.mixHookPeakDbfs != null
      ? evidence.mixHookPeakDbfs
      : evidence.hookPeakDbfs;
  const effectiveRms =
    evidence.source !== 'caller_measured' && evidence.mixHookRmsDbfs != null
      ? evidence.mixHookRmsDbfs
      : evidence.hookRmsDbfs;
  if (effectivePeak !== null) {
    const peak = effectivePeak;
    const energy: Subcheck =
      peak < T.onsetPeakFailDbfs
        ? {
            name: 'onset_energy',
            status: 'fail',
            detail: `measured hook peak ${peak} dBFS in first ${T.windowSec}s below ${T.onsetPeakFailDbfs} dBFS — hook is effectively inaudible`,
          }
        : peak < T.onsetPeakWarnDbfs
          ? {
              name: 'onset_energy',
              status: 'warn',
              detail: `measured hook peak ${peak} dBFS in first ${T.windowSec}s below ${T.onsetPeakWarnDbfs} dBFS — weak opening level`,
            }
          : {
              name: 'onset_energy',
              status: 'pass',
              detail: `measured hook peak ${peak} dBFS${effectiveRms !== null ? `, RMS ${effectiveRms} dBFS` : ''} in first ${T.windowSec}s (${safeSourceLabel(evidence.source)})`,
            };
    subchecks = subchecks.map((s) => (s.name === 'onset_energy' ? energy : s));
    if (peak >= -0.01) {
      subchecks.push({
        name: 'clipping',
        status: 'warn',
        detail: `measured hook peak ${peak} dBFS is at/near full scale — check for clipping/distortion`,
      });
    }
  }

  if (effectiveCoverage !== null && effectiveCoverage < T.windowSec) {
    subchecks.push({
      name: 'coverage',
      status: 'unmeasured',
      detail: `measured audio covers only ${effectiveCoverage}s of the ${T.windowSec}s hook window — remainder unmeasured`,
    });
  }

  const verdict = combineVerdict(subchecks);
  return {
    ...base,
    verdict,
    subchecks,
    issues: subchecks
      .filter((s) => s.status === 'fail' || s.status === 'warn' || s.status === 'unmeasured')
      .map((s) => s.detail),
    peakDbfs: effectivePeak,
    rmsDbfs: effectiveRms,
    coverageSec: effectiveCoverage,
    disclosure:
      `Audio-hook audit recomputed from persisted evidence (${safeSourceLabel(evidence.source)}, measured ${plausibleMeasuredAt(evidence.measuredAt) ?? 'time unrecorded'}` +
      `${safeUnmeasuredLabel(evidence.unmeasured) ? `; unmeasured: ${safeUnmeasuredLabel(evidence.unmeasured)}` : ''}). ` +
      base.disclosure,
  };
}

/**
 * Stale-evidence check: evidence measured from a different voice
 * WAV than the run now carries must not be trusted. Returns the
 * audit to use — the recomputed one, or an unmeasured degrade with
 * the staleness disclosed. When the caller cannot supply the WAV
 * (stripped surface), the evidence is used as recorded; the
 * fingerprint simply cannot be re-verified there.
 */
export function auditAudioHookForRun(run: {
  audioHookEvidence?: AudioHookEvidence | null;
  audioWavBase64?: string | null;
}): AudioHookAudit {
  try {
    return auditAudioHookForRunInner(run);
  } catch {
    return auditAudioHookEvidence(null);
  }
}
function auditAudioHookForRunInner(run: {
  audioHookEvidence?: AudioHookEvidence | null;
  audioWavBase64?: string | null;
}): AudioHookAudit {
  const evidence = run.audioHookEvidence ?? null;
  if (
    evidence &&
    evidence.audioFingerprint &&
    run.audioWavBase64 &&
    audioWavFingerprint(run.audioWavBase64) !== evidence.audioFingerprint
  ) {
    const base = auditAudioHook(null);
    return {
      ...base,
      disclosure:
        'Persisted audio-hook evidence is stale: it was measured from a different voice take than this run ' +
        'now carries, so it is not trusted — audio hook unmeasured until re-measured, disclosed, never assumed passing. ' +
        base.disclosure,
    };
  }
  return auditAudioHookEvidence(evidence);
}

/** Plain one-line summary for Studio/Runs display. No scores. */
export function describeAudioHookEvidence(
  evidence: AudioHookEvidence | null | undefined,
  audit: AudioHookAudit,
): string {
  try {
    return describeAudioHookEvidenceInner(evidence, audit);
  } catch {
    return 'Audio hook: unmeasured — evidence corrupt (disclosed, not a pass).';
  }
}
function describeAudioHookEvidenceInner(
  evidence: AudioHookEvidence | null | undefined,
  audit: AudioHookAudit,
): string {
  if (!evidence) {
    return `Audio hook: unmeasured — no audio evidence recorded on this run (disclosed, not a pass).`;
  }
  const bits: string[] = [`Audio hook: ${audit.verdict}`];
  if (audit.deadAirMs !== null) bits.push(`first onset ${audit.deadAirMs}ms`);
  else if (Array.isArray(evidence.onsetTimesSec) && evidence.onsetTimesSec.length === 0) {
    bits.push('no onset measured in hook window');
  }
  if (evidence.firstWordStartSec !== null) {
    bits.push(`first word ${Math.round(evidence.firstWordStartSec * 1000)}ms (${evidence.firstWordSource === 'ears_word_marks' || evidence.firstWordSource === 'ears_transcript_line' || evidence.firstWordSource === 'caller_measured' ? evidence.firstWordSource : 'source unrecorded'})`);
  }
  if (evidence.hookPeakDbfs !== null) bits.push(`hook peak ${evidence.hookPeakDbfs} dBFS`);
  if (evidence.mixOnsetTimesSec != null) {
    bits.push(
      evidence.mixOnsetTimesSec.length > 0
        ? `mix first onset ${Math.round(evidence.mixOnsetTimesSec[0] * 1000)}ms (premix)`
        : 'mix: no onset measured in hook window (premix)',
    );
  } else if (evidence.hasBgm) {
    bits.push('mix onset unmeasured (no BGM stem + render gain recorded)');
  }
  if (evidence.bgmStemLevelDbfs != null) {
    bits.push(
      `BGM stem ${evidence.bgmStemLevelDbfs} dBFS` +
        (evidence.bgmGainApplied != null ? ` x gain ${evidence.bgmGainApplied}` : '') +
        (evidence.bgmLevelDbfs !== null ? ` = ${evidence.bgmLevelDbfs} dBFS in mix` : ''),
    );
  }
  if (audit.bgmMarginDb !== null) bits.push(`voice-over-BGM margin ${audit.bgmMarginDb} dB`);
  else if (evidence.hasBgm) bits.push('BGM masking unmeasured (no in-mix BGM level recorded)');
  else if (evidence.hasBgm === false) bits.push('no BGM');
  if (evidence.loudness?.integratedLufs != null) {
    bits.push(`loudness ${evidence.loudness.integratedLufs} LUFS (loudnorm)`);
  } else if (evidence.loudness?.estimatedLufs != null) {
    bits.push(`loudness ~${evidence.loudness.estimatedLufs} LUFS (RMS estimate, not loudnorm)`);
  }
  bits.push(`source ${safeSourceLabel(evidence.source)}, measured ${(plausibleMeasuredAt(evidence.measuredAt) ?? 'time unrecorded').slice(0, 10)}`);
  if (safeUnmeasuredLabel(evidence.unmeasured)) bits.push(`unmeasured: ${safeUnmeasuredLabel(evidence.unmeasured)}`);
  return bits.join(' · ') + '.';
}
