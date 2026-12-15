/**
 * TTS rendered-audio ears pairing + direction verification harness
 * (batch 16 lane C — dry spec + code, local only).
 *
 * Why this exists: batch 15 directs TTS beats (hook pause, verdict
 * emphasis, list cadence, punchline, step pauses, per-niche profiles
 * in voiceDirection.ts) and audits the PLAN with a deterministic
 * proxy. Nothing verified the RENDERED audio: did the provider
 * actually pause, stress the verdict word, keep cadence, and say the
 * script words? The pipeline's STT ears transcript
 * (eyesAndEars TranscriptEvidenceLine[]) feeds the critique prompt
 * and a timing-source label, but is never diffed against the script
 * or the direction plan. This harness is that missing pairing:
 *
 *   rendered TTS artefact (path/metadata only — no provider call,
 *   no file read)  +  VoiceDirectionPlan  +  ears/STT transcript
 *   (mockable interface, dry fixtures in tests)
 *     -> spoken-words-vs-script alignment (WER, per line)
 *     -> pause beats landed / short / long / UNKNOWN
 *     -> emphasis beats landed / flat / UNKNOWN
 *     -> cadence per line vs directed paceWpm
 *     -> drift per scene (observed start - planned start)
 *
 * Honesty rules (never weakened):
 * - Unknown stays unknown. No word/segment marks -> pause, cadence
 *   and drift are 'unknown', never estimated from word share.
 *   Emphasis is NEVER inferred from STT capitalisation/punctuation;
 *   it needs acoustic evidence (per-word energy or an overlapping
 *   emphasis/burst segment), else 'unknown'.
 * - The score is a deterministic PROXY over measured components
 *   only, renormalised over what was actually measured, with
 *   coverage disclosed. It is NOT a judge/critique score, NOT a
 *   human-likeness claim, and is null (not 0, not invented) when
 *   nothing was measured. n=1 labelling throughout.
 * - TTS disclosure is preserved verbatim from the artefact; if the
 *   artefact carries none (or one that never says synthetic/TTS/AI),
 *   the canonical disclosure is attached and the gap flagged —
 *   disclosure is never dropped by verification.
 * - Pairing is verified by plan fingerprint when the artefact was
 *   stamped at render time; without a stamp the pairing is only
 *   'asserted', and a fingerprint mismatch refuses beat verdicts
 *   (the audio may not be this plan's render).
 * - Human takes and text-led runs are refused: this harness verifies
 *   synthetic TTS renders only, and must never be used to imply a
 *   human take was machine-checked or vice versa.
 * - Auto-publish stays OFF; nothing here publishes, approves, or
 *   weakens a judge/gate. A failed verification is a disclosed
 *   repair signal for a human, not an auto-reject override.
 *
 * Quota-lane accounting is DATA (EARS_QUOTA_LANE_SPEC +
 * planEarsQuotaSpend), aligned with server/quotaBudget.ts: STT ears
 * are a capped lane (default 2/day of the shared ~20), the reserve
 * is protected-lane-only (generation/critique) and ears must never
 * borrow it, spend is counted BEFORE the call, one ears call per
 * verification, and a 429 is never retried blindly — the run
 * reports ears-unavailable and every beat unknown. This module
 * makes no provider call itself; runTtsEarsVerification takes an
 * injected provider so tests (and dry runs) stay keyless.
 *
 * Pure functions only: no Date, no randomness, no I/O, no fs.
 */
import type { VoiceDirectionPlan } from './voiceDirection';
import { hasUnsafeClaimText, redactUnsafeClaimText } from './proofCard';

// Batch 61 (batch60 hunt #2): quota state validated (negative
// spentToday / 1e9 cap allowed quota burn; null threw), spec /
// tolerances / quota-lane objects frozen, diff/fingerprint null
// errors cleanly, sensitive/guarantee/clearance disclosure, quota
// prose and word marks withheld instead of echoed verbatim.
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const unsafeText = (v: unknown): boolean =>
  typeof v === 'string' && v.length > 0 && hasUnsafeClaimText(v);

// ---------------------------------------------------------------------------
// Spec (data — the contract coordinator wiring must honour)
// ---------------------------------------------------------------------------

export const TTS_EARS_TOLERANCES = Object.freeze({
  /** Pause landed if observed >= planned - max(this, ratio*planned). */
  pauseShortAbsSec: 0.18,
  pauseShortRatio: 0.4,
  /** Pause landed if observed <= planned + max(this, ratio*planned). */
  pauseLongAbsSec: 0.35,
  pauseLongRatio: 0.8,
  /** Cadence landed if |observedWpm - plannedWpm| <= max(this, ratio*planned). */
  cadenceAbsWpm: 25,
  cadenceRatio: 0.18,
  /** Emphasis landed if word RMS >= line median RMS + this many dB. */
  emphasisLiftDb: 2,
  /** Word-match failure threshold: WER above this = script mismatch. */
  maxWordErrorRate: 0.25,
} as const);

export const CANONICAL_TTS_DISCLOSURE =
  'Voice is synthetic TTS (prebuilt voice, no cloning); a recorded human take remains the authenticity upgrade. Nothing publishes automatically — human approval required.';

export const TTS_EARS_PROXY_LABEL =
  'Deterministic rendered-audio ears proxy (script word match, pause/emphasis beats, cadence) over measured components only. ' +
  'It is NOT a judge score, NOT a critique score, and NOT a claim that TTS sounds human. n=1 per artefact.';

export interface EarsQuotaLaneSpec {
  lane: 'stt';
  /** Default daily cap, mirroring server/quotaBudget DEFAULT_LANE_CAPS.stt. */
  defaultDailyCap: number;
  /** Shared pool the cap is drawn from (planning number, not a guarantee). */
  sharedDailyTotal: number;
  /** Reserve is protected-lane-only; ears never borrow it. */
  reserveDrawableByEars: false;
  callsPerVerification: 1;
  /** Counted before the provider call; a 429 may still burn quota. */
  spendCountedBeforeCall: true;
  /** 429: no blind retry, no same-run retry at all. */
  retryOn429: false;
  retryOnAnyError: false;
  onQuotaDenied: string;
  on429: string;
}

export const EARS_QUOTA_LANE_SPEC: EarsQuotaLaneSpec = Object.freeze({
  lane: 'stt',
  defaultDailyCap: 2,
  sharedDailyTotal: 20,
  reserveDrawableByEars: false,
  callsPerVerification: 1,
  spendCountedBeforeCall: true,
  retryOn429: false,
  retryOnAnyError: false,
  onQuotaDenied:
    'Skip ears, disclose ears-unavailable (quota), report every beat/drift unknown and proxy score null. Never borrow the generation/critique reserve, never present the plan proxy as rendered-audio verification.',
  on429:
    'Stop. The spend already counted. Report ears-unavailable (429), beats unknown, score null; requeue only in a later quota window at human/coordinator direction. Never retry blindly in the same run.',
});

export const TTS_EARS_HARNESS_SPEC = Object.freeze({
  version: 'tts-ears-harness-v1',
  pairing:
    'Artefact must be a TTS render (gemini_tts | elevenlabs_paid | edge_tts) stamped with fingerprintVoiceDirectionPlan(plan) at render time for verified pairing; unstamped = asserted only; mismatch = beat verdicts refused.',
  scriptSource: 'plan.lines[].spokenLine (digit-spelled), never directedText punctuation or captions.',
  marks:
    'Word marks (start/end per word) give precise pause/cadence/drift. Segment marks (TranscriptEvidenceLine-shaped) give segment-level pause/cadence/drift, labelled as such. No marks = unknown, never word-share estimated.',
  emphasis:
    'Acoustic evidence only: per-word RMS lift over the line median, or an emphasis/burst segment overlapping the word window. STT casing/punctuation is not evidence.',
  tempo:
    'If a pitch-preserved tempo correction was applied post-render (voiceChain planVoiceTempo), artefact.tempoFactor scales planned pauses down and planned cadence up before comparison; undeclared tempo is assumed 1 and disclosed.',
  disclosure: 'Artefact TTS disclosure preserved verbatim; missing/non-synthetic disclosure is flagged and the canonical disclosure attached.',
  proxy: TTS_EARS_PROXY_LABEL,
  quota: EARS_QUOTA_LANE_SPEC,
  autoPublish: false,
  humanApprovalRequired: true,
} as const);

// ---------------------------------------------------------------------------
// Inputs: artefact, transcript (ears interface), quota state
// ---------------------------------------------------------------------------

export type TtsVoicePath = 'gemini_tts' | 'elevenlabs_paid' | 'edge_tts';

export interface RenderedTtsArtefact {
  artefactId: string;
  /** Path or media URL of the rendered audio. Metadata only; never read here. */
  path?: string;
  voicePath: TtsVoicePath | 'human_take' | 'text_led' | string;
  voiceName?: string;
  providerModel?: string;
  durationSec?: number;
  sampleRateHz?: number;
  /** fingerprintVoiceDirectionPlan(plan) stamped at render time. */
  planFingerprint?: string;
  /** Pitch-preserved tempo applied post-render (1 = none/undeclared). */
  tempoFactor?: number;
  /** TTS disclosure carried with the artefact; preserved verbatim. */
  disclosure?: string;
}

export interface EarsWordMark {
  word: string;
  startSec: number;
  endSec: number;
  /** Per-word RMS energy if the ears lane measured it (emphasis evidence). */
  rmsDb?: number;
  peakDb?: number;
}

/**
 * Batch 18A word-mark persistence: marks are stored on the run
 * (eyesAndEars.wordMarks) and must survive a save/load round-trip
 * unchanged, and a corrupt stored value must never become timing
 * evidence. This is the one sanitizer every read/write path uses:
 * non-finite/negative/inverted/empty marks are dropped (never
 * repaired into invented timing), times round to ms, order is
 * chronological, count is capped so a corrupt record cannot bloat
 * the workspace file. Returns undefined when nothing valid remains
 * so "no marks" stays absent, not an empty claim.
 */
export const EARS_WORD_MARK_CAP = 4000;

export function sanitizeEarsWordMarks(
  input: unknown,
): EarsWordMark[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const out: EarsWordMark[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const m = raw as Partial<EarsWordMark>;
    const word = typeof m.word === 'string' ? m.word.trim() : '';
    // Batch 61: sensitive/guarantee/clearance marks dropped, never
    // persisted as timing evidence or echoed.
    if (!word || word.length > 100 || unsafeText(word)) continue;
    if (
      typeof m.startSec !== 'number' || !Number.isFinite(m.startSec) || m.startSec < 0 ||
      typeof m.endSec !== 'number' || !Number.isFinite(m.endSec) || m.endSec <= m.startSec
      || m.endSec > 3600
    ) continue;
    const mark: EarsWordMark = {
      word,
      startSec: Math.round(m.startSec * 1000) / 1000,
      endSec: Math.round(m.endSec * 1000) / 1000,
    };
    if (mark.endSec <= mark.startSec) mark.endSec = Math.round((mark.startSec + 0.01) * 1000) / 1000;
    if (typeof m.rmsDb === 'number' && Number.isFinite(m.rmsDb)
      && m.rmsDb >= -200 && m.rmsDb <= 200) mark.rmsDb = m.rmsDb;
    if (typeof m.peakDb === 'number' && Number.isFinite(m.peakDb)
      && m.peakDb >= -200 && m.peakDb <= 200) mark.peakDb = m.peakDb;
    out.push(mark);
    if (out.length >= EARS_WORD_MARK_CAP) break;
  }
  if (!out.length) return undefined;
  out.sort((a, b) => a.startSec - b.startSec || a.endSec - b.endSec);
  return out;
}

export interface EarsSegment {
  startSec: number;
  endSec: number;
  text: string;
  sttEngine?: string;
}

export interface EarsAcousticSegment {
  startSec: number;
  endSec: number;
  kind: 'silence' | 'speech' | 'music_or_ambient' | 'emphasis_or_burst' | string;
  rmsDb?: number;
}

export interface EarsTranscript {
  engine: string;
  /** Plain transcript text (no marks): word match only, beats unknown. */
  text?: string;
  /** Word-level marks: precise beats. Preferred when available. */
  words?: EarsWordMark[];
  /** Line/segment-level marks (eyesAndEars TranscriptEvidenceLine shape). */
  segments?: EarsSegment[];
  /** Non-speech activity segments (eyesAndEars shape) for emphasis overlap. */
  acousticSegments?: EarsAcousticSegment[];
}

/** Mockable ears/STT provider. Injected; this module never calls a provider itself. */
export type EarsTranscriptProvider = (artefact: RenderedTtsArtefact) => Promise<EarsTranscript>;

export interface EarsQuotaState {
  /** STT-lane calls already spent today (counted before each call). */
  spentToday: number;
  /** Lane cap for today; defaults to the spec cap. */
  dailyCap?: number;
  /** True if a 429 already burned this lane today: no further attempts. */
  blockedBy429?: boolean;
}

export interface EarsQuotaDecision {
  allowed: boolean;
  callsReserved: 0 | 1;
  retryAllowed: false;
  disclosure: string;
}

/** Quota accounting as data: decide before any call, reserve exactly one. */
export function planEarsQuotaSpend(state: EarsQuotaState): EarsQuotaDecision {
  // Batch 61: corrupt quota state never allows a spend (negative
  // spentToday and a 1e9 cap allowed quota burn; null threw).
  if (!isRec(state)
    || !Number.isInteger(state.spentToday)
    || (state.spentToday as number) < 0 || (state.spentToday as number) > 1000
    || (state.dailyCap !== undefined
      && (!Number.isInteger(state.dailyCap)
        || (state.dailyCap as number) < 1 || (state.dailyCap as number) > 100))
    || (state.blockedBy429 !== undefined
      && typeof state.blockedBy429 !== 'boolean')) {
    return {
      allowed: false,
      callsReserved: 0,
      retryAllowed: false,
      disclosure: 'Ears quota: quota state corrupt (negative/fractional/huge counts or non-boolean 429 flag) — no STT call reserved, ears unavailable, beats unknown. Quota is never borrowed or burned on corrupt state.',
    };
  }
  const cap = state.dailyCap ?? EARS_QUOTA_LANE_SPEC.defaultDailyCap;
  if (state.blockedBy429) {
    return {
      allowed: false,
      callsReserved: 0,
      retryAllowed: false,
      disclosure: `Ears quota: STT lane blocked by an earlier 429 today; no retry attempted. ${EARS_QUOTA_LANE_SPEC.on429}`,
    };
  }
  if (!Number.isFinite(state.spentToday) || state.spentToday >= cap) {
    return {
      allowed: false,
      callsReserved: 0,
      retryAllowed: false,
      disclosure: `Ears quota: STT lane cap reached (${state.spentToday}/${cap} today, shared pool ~${EARS_QUOTA_LANE_SPEC.sharedDailyTotal}/day, reserve protected-lane-only and never borrowed by ears). ${EARS_QUOTA_LANE_SPEC.onQuotaDenied}`,
    };
  }
  return {
    allowed: true,
    callsReserved: 1,
    retryAllowed: false,
    disclosure: `Ears quota: 1 STT call reserved before the call (${state.spentToday + 1}/${cap} today); a 429 still burns it and is never retried in-run.`,
  };
}

// ---------------------------------------------------------------------------
// Pairing fingerprint + planned timings
// ---------------------------------------------------------------------------

/** Structural plan check shared by fingerprint/verify (batch 61). */
function planProblem(plan: unknown): string | null {
  if (!isRec(plan)) return 'plan missing/corrupt';
  if (typeof plan.directedText !== 'string' || plan.directedText.length > 5000
    || typeof plan.styleDirection !== 'string' || plan.styleDirection.length > 1000) {
    return 'plan directed text/style corrupt or oversize';
  }
  if (!Array.isArray(plan.lines) || plan.lines.length === 0
    || plan.lines.length > 100) return 'plan lines corrupt/oversize';
  for (const l of plan.lines as unknown[]) {
    if (!isRec(l) || typeof l.spokenLine !== 'string'
      || l.spokenLine.length > 1000
      || typeof l.paceWpm !== 'number' || !Number.isFinite(l.paceWpm)
      || l.paceWpm < 30 || l.paceWpm > 400
      || typeof l.pauseBeforeSec !== 'number'
      || !Number.isFinite(l.pauseBeforeSec)
      || l.pauseBeforeSec < 0 || l.pauseBeforeSec > 10
      || typeof l.pauseAfterSec !== 'number'
      || !Number.isFinite(l.pauseAfterSec)
      || l.pauseAfterSec < 0 || l.pauseAfterSec > 10
      || !Array.isArray(l.emphasis)) return 'plan line corrupt';
    for (const e of l.emphasis as unknown[]) {
      if (!isRec(e) || typeof e.word !== 'string' || e.word.length > 100) {
        return 'plan emphasis corrupt';
      }
    }
  }
  return null;
}

/** Deterministic FNV-1a fingerprint of the directed plan; stamp on the artefact at render. */
export function fingerprintVoiceDirectionPlan(plan: VoiceDirectionPlan): string {
  // Batch 61: null/corrupt plan errors cleanly (RangeError, no echo).
  const problem = planProblem(plan);
  if (problem) {
    throw new RangeError(`fingerprintVoiceDirectionPlan: ${problem} — fingerprint unmeasured`);
  }
  const material = [
    plan.directedText,
    plan.styleDirection,
    plan.beatProfile ?? '',
    ...plan.lines.map(
      (l) => `${l.role}|${l.spokenLine}|${l.paceWpm}|${l.pauseBeforeSec}|${l.pauseAfterSec}|${l.emphasis.map((e) => e.word).join(',')}`
    ),
  ].join('\n');
  let hash = 0x811c9dc5;
  for (let i = 0; i < material.length; i++) {
    hash ^= material.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `vdp-${hash.toString(16).padStart(8, '0')}`;
}

export interface ExpectedSceneTiming {
  lineIndex: number;
  role: string;
  beatKind: string | null;
  wordCount: number;
  plannedPaceWpm: number;
  /** Pause planned before this line (max of pauseBefore / previous pauseAfter), tempo-scaled. */
  plannedPauseBeforeSec: number;
  plannedStartSec: number;
  plannedSpeechSec: number;
  plannedEndSec: number;
}

/**
 * Planned per-scene timings from the direction plan alone (words /
 * directed pace + planned pauses), tempo-scaled. This is the plan's
 * expectation to diff drift against — not a measurement.
 */
export function buildExpectedSceneTimings(
  plan: VoiceDirectionPlan,
  tempoFactor = 1
): ExpectedSceneTiming[] {
  const problem = planProblem(plan);
  if (problem) {
    throw new RangeError(`buildExpectedSceneTimings: ${problem} — timings unmeasured`);
  }
  const tempo = Number.isFinite(tempoFactor) && tempoFactor >= 0.25
    && tempoFactor <= 4 ? tempoFactor : 1;
  const out: ExpectedSceneTiming[] = [];
  let cursor = 0;
  plan.lines.forEach((line, i) => {
    const wordCount = tokenizeWords(line.spokenLine).length;
    const pause =
      i === 0
        ? 0
        : Math.max(line.pauseBeforeSec, plan.lines[i - 1].pauseAfterSec) / tempo;
    const start = cursor + pause;
    const speech = wordCount > 0 && line.paceWpm > 0 ? (wordCount / (line.paceWpm * tempo)) * 60 : 0;
    out.push({
      lineIndex: i,
      role: line.role,
      beatKind: line.beat?.kind ?? null,
      wordCount,
      plannedPaceWpm: Math.round(line.paceWpm * tempo),
      plannedPauseBeforeSec: round2(pause),
      plannedStartSec: round2(start),
      plannedSpeechSec: round2(speech),
      plannedEndSec: round2(start + speech),
    });
    cursor = start + speech;
  });
  return out;
}

// ---------------------------------------------------------------------------
// Word normalisation + alignment (script vs heard)
// ---------------------------------------------------------------------------

const ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function intToWords(n: number): string[] {
  if (n < 20) return [ONES[n]];
  if (n < 100) return [TENS[Math.floor(n / 10)], ...(n % 10 ? [ONES[n % 10]] : [])];
  if (n < 1000) return [ONES[Math.floor(n / 100)], 'hundred', ...(n % 100 ? intToWords(n % 100) : [])];
  if (n < 100000) return [...intToWords(Math.floor(n / 1000)), 'thousand', ...(n % 1000 ? intToWords(n % 1000) : [])];
  if (n < 10000000) return [...intToWords(Math.floor(n / 100000)), 'lakh', ...(n % 100000 ? intToWords(n % 100000) : [])];
  if (n < 1000000000) return [...intToWords(Math.floor(n / 10000000)), 'crore', ...(n % 10000000 ? intToWords(n % 10000000) : [])];
  return [String(n)]; // beyond crore: leave as-is, mismatch stays visible
}

/**
 * Normalise one raw token to comparable word(s). STT often returns
 * numerals ("40,000", "3.5%") where the script is digit-spelled
 * ("forty thousand"); expanding numerals keeps that formatting
 * difference from masquerading as a spoken-word mismatch. Anything
 * unexpandable stays literal so real mismatches remain visible.
 */
export function normalizeToken(raw: string): string[] {
  const t = raw
    .normalize('NFKD')
    .replace(/[‘’]/g, "'")
    .replace(/^[₹$€£]+/, '')
    .toLowerCase()
    .replace(/,/g, '');
  const pct = t.endsWith('%');
  const core = (pct ? t.slice(0, -1) : t).replace(/[^a-z0-9'.]/g, '').replace(/^\.+|\.+$/g, '');
  if (!core) return [];
  let words: string[];
  if (/^\d+$/.test(core)) {
    words = intToWords(Number(core));
  } else if (/^\d+\.\d+$/.test(core)) {
    const [whole, frac] = core.split('.');
    words = [...intToWords(Number(whole)), 'point', ...frac.split('').map((d) => ONES[Number(d)])];
  } else {
    words = [core.replace(/'/g, '')];
  }
  return pct ? [...words, 'percent'] : words;
}

export function tokenizeWords(text: string): string[] {
  return (typeof text === 'string' ? text : '')
    .split(/[\s\-—–/]+/)
    .flatMap((raw) => normalizeToken(raw))
    .filter(Boolean);
}

interface ScriptWord { word: string; lineIndex: number; indexInLine: number }
interface HeardWord {
  word: string;
  startSec?: number;
  endSec?: number;
  rmsDb?: number;
  segmentIndex?: number;
}

interface Alignment {
  /** scriptIndex -> heardIndex for matched/substituted pairs. */
  pairByScript: Map<number, number>;
  substitutions: Array<{ script: string; heard: string; lineIndex: number }>;
  deletions: Array<{ script: string; lineIndex: number }>;
  insertions: string[];
  matches: number;
}

/** Word-level Levenshtein alignment with backtrack (reel scripts are small). */
function alignWords(script: ScriptWord[], heard: HeardWord[]): Alignment {
  const n = script.length;
  const m = heard.length;
  const dp: number[][] = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = script[i - 1].word === heard[j - 1].word ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j - 1] + cost, dp[i - 1][j] + 1, dp[i][j - 1] + 1);
    }
  }
  const pairByScript = new Map<number, number>();
  const substitutions: Alignment['substitutions'] = [];
  const deletions: Alignment['deletions'] = [];
  const insertions: string[] = [];
  let matches = 0;
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const cost = script[i - 1].word === heard[j - 1].word ? 0 : 1;
      if (dp[i][j] === dp[i - 1][j - 1] + cost) {
        pairByScript.set(i - 1, j - 1);
        if (cost === 0) matches++;
        else substitutions.push({ script: script[i - 1].word, heard: heard[j - 1].word, lineIndex: script[i - 1].lineIndex });
        i--; j--;
        continue;
      }
    }
    if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      deletions.push({ script: script[i - 1].word, lineIndex: script[i - 1].lineIndex });
      i--;
      continue;
    }
    insertions.push(heard[j - 1].word);
    j--;
  }
  substitutions.reverse();
  deletions.reverse();
  insertions.reverse();
  return { pairByScript, substitutions, deletions, insertions, matches };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

// ---------------------------------------------------------------------------
// Verification result
// ---------------------------------------------------------------------------

export type PairingState =
  | 'verified_fingerprint'
  | 'asserted_no_fingerprint'
  | 'fingerprint_mismatch'
  | 'refused_not_tts';

export type BeatVerdict = 'landed' | 'short' | 'long' | 'flat' | 'unknown';
export type MarksLevel = 'word' | 'segment' | 'none';

export interface PauseBeatResult {
  /** Pause before this line index (line 0 has no preceding pause). */
  beforeLineIndex: number;
  beatKind: string | null;
  plannedSec: number;
  observedSec: number | null;
  verdict: BeatVerdict;
  reason: string;
}

export interface EmphasisBeatResult {
  lineIndex: number;
  word: string;
  verdict: 'landed' | 'flat' | 'unknown';
  evidence: string;
}

export interface SceneDriftResult {
  lineIndex: number;
  role: string;
  plannedStartSec: number;
  observedStartSec: number | null;
  /** observed - planned; null = unknown without marks. Never estimated. */
  driftSec: number | null;
  plannedPaceWpm: number;
  observedPaceWpm: number | null;
  cadenceVerdict: 'landed' | 'fast' | 'slow' | 'unknown';
}

export interface LineWordMatch {
  lineIndex: number;
  scriptWords: number;
  matchedWords: number;
  substitutions: Array<{ script: string; heard: string }>;
  deletions: string[];
}

export type TtsEarsStatus =
  | 'verified_within_tolerance'
  | 'beats_missed'
  | 'partially_verified'
  | 'script_mismatch'
  | 'ears_unavailable'
  | 'unpaired';

export interface TtsEarsVerification {
  status: TtsEarsStatus;
  pairing: PairingState;
  artefactId: string;
  voicePath: string;
  nicheProfile: string | null;
  marksLevel: MarksLevel;
  earsEngine: string | null;
  wordMatch: {
    scriptWordCount: number;
    heardWordCount: number;
    matchedWords: number;
    wordErrorRate: number | null;
    substitutions: Array<{ script: string; heard: string; lineIndex: number }>;
    deletions: Array<{ script: string; lineIndex: number }>;
    insertions: string[];
    perLine: LineWordMatch[];
  };
  pauseBeats: PauseBeatResult[];
  emphasisBeats: EmphasisBeatResult[];
  scenes: SceneDriftResult[];
  duration: { plannedSec: number; artefactSec: number | null; deltaSec: number | null };
  /** 0..100 over measured components only; null when nothing measured. NOT a judge score. */
  proxyScore: number | null;
  proxyCoverage: string[];
  proxyLabel: string;
  /** Preserved verbatim from the artefact, or canonical if missing/flagged. */
  ttsDisclosure: string;
  disclosurePreserved: boolean;
  quotaDisclosure: string | null;
  issues: string[];
  disclosure: string;
}

/**
 * Batch 61: a transcript carrying sensitive/guarantee/clearance
 * text (or corrupt/oversize shapes) is withheld whole — diffing it
 * would echo the words back as substitutions/insertions.
 */
function transcriptProblem(transcript: unknown): string | null {
  if (transcript === null || transcript === undefined) return null;
  if (!isRec(transcript)) return 'transcript corrupt';
  if (unsafeText(transcript.engine)) return 'transcript engine withheld';
  if (transcript.text !== undefined
    && (typeof transcript.text !== 'string'
      || transcript.text.length > 20000 || unsafeText(transcript.text))) {
    return 'transcript text corrupt/oversize/withheld';
  }
  if (transcript.words !== undefined) {
    if (!Array.isArray(transcript.words) || transcript.words.length > 4000) {
      return 'transcript word marks corrupt/oversize';
    }
    for (const w of transcript.words as unknown[]) {
      if (!isRec(w) || typeof w.word !== 'string' || w.word.length > 100
        || unsafeText(w.word)
        || typeof w.startSec !== 'number' || !Number.isFinite(w.startSec)
        || w.startSec < 0
        || typeof w.endSec !== 'number' || !Number.isFinite(w.endSec)
        || w.endSec <= w.startSec || w.endSec > 3600) {
        return 'transcript word mark corrupt/withheld';
      }
    }
  }
  if (transcript.segments !== undefined) {
    if (!Array.isArray(transcript.segments)
      || transcript.segments.length > 1000) {
      return 'transcript segments corrupt/oversize';
    }
    for (const s of transcript.segments as unknown[]) {
      if (!isRec(s) || typeof s.text !== 'string' || s.text.length > 2000
        || unsafeText(s.text)
        || typeof s.startSec !== 'number' || !Number.isFinite(s.startSec)
        || s.startSec < 0
        || typeof s.endSec !== 'number' || !Number.isFinite(s.endSec)
        || s.endSec <= s.startSec || s.endSec > 3600) {
        return 'transcript segment corrupt/withheld';
      }
    }
  }
  return null;
}

function heardWordsFrom(transcript: EarsTranscript | null): { heard: HeardWord[]; marks: MarksLevel } {
  if (!transcript || transcriptProblem(transcript)) {
    return { heard: [], marks: 'none' };
  }
  if (transcript.words?.length) {
    const heard: HeardWord[] = [];
    for (const w of transcript.words) {
      for (const word of normalizeToken(w.word)) {
        heard.push({ word, startSec: w.startSec, endSec: w.endSec, rmsDb: w.rmsDb });
      }
    }
    return { heard: heard.slice(0, 4000), marks: 'word' };
  }
  if (transcript.segments?.length) {
    const heard: HeardWord[] = [];
    transcript.segments.forEach((seg, segmentIndex) => {
      for (const word of tokenizeWords(seg.text)) heard.push({ word, segmentIndex });
    });
    return { heard: heard.slice(0, 4000), marks: 'segment' };
  }
  if (transcript.text?.trim()) {
    return {
      heard: tokenizeWords(transcript.text).slice(0, 4000)
        .map((word) => ({ word })),
      marks: 'none',
    };
  }
  return { heard: [], marks: 'none' };
}

/**
 * Verify one rendered TTS artefact against its direction plan using
 * an already-obtained ears transcript (dry: pass a fixture; live:
 * pass runRealEyesAndEarsOnRun's transcriptLines as segments, plus
 * word marks if/when the STT lane provides them). No provider call.
 */
export function verifyTtsRenderAgainstPlan(input: {
  artefact: RenderedTtsArtefact;
  plan: VoiceDirectionPlan;
  transcript: EarsTranscript | null;
  earsUnavailableReason?: string;
  quotaDisclosure?: string;
}): TtsEarsVerification {
  // Batch 61: corrupt input/artefact/plan refuses cleanly instead
  // of throwing TypeError or echoing forged fields.
  if (!isRec(input) || !isRec(input.artefact) || planProblem(input.plan)) {
    return {
      status: 'unpaired',
      pairing: 'refused_not_tts',
      artefactId: 'withheld',
      voicePath: 'withheld',
      nicheProfile: null,
      marksLevel: 'none',
      earsEngine: null,
      wordMatch: {
        scriptWordCount: 0, heardWordCount: 0, matchedWords: 0,
        wordErrorRate: null, substitutions: [], deletions: [],
        insertions: [], perLine: [],
      },
      pauseBeats: [], emphasisBeats: [], scenes: [],
      duration: { plannedSec: 0, artefactSec: null, deltaSec: null },
      proxyScore: null, proxyCoverage: [],
      proxyLabel: TTS_EARS_PROXY_LABEL,
      ttsDisclosure: CANONICAL_TTS_DISCLOSURE,
      disclosurePreserved: false,
      quotaDisclosure: null,
      issues: ['TTS ears verification input corrupt — artefact/plan withheld, no beat, drift, or score claimed.'],
      disclosure: `TTS ears verification refused (corrupt input withheld); no beat, drift, or score claimed. ${CANONICAL_TTS_DISCLOSURE} ${TTS_EARS_PROXY_LABEL}`,
    };
  }
  const { artefact, plan } = input;
  const issues: string[] = [];
  const tempoValid = typeof artefact.tempoFactor === 'number'
    && Number.isFinite(artefact.tempoFactor)
    && artefact.tempoFactor >= 0.25 && artefact.tempoFactor <= 4;
  const tempo = tempoValid ? (artefact.tempoFactor as number) : 1;
  if (artefact.tempoFactor === undefined) {
    issues.push('tempoFactor undeclared on artefact; assumed 1 (no post-render tempo correction). If voiceChain applied tempo, declare it or pause/cadence verdicts will read short/fast.');
  } else if (!tempoValid) {
    issues.push('tempoFactor corrupt/outside 0.25..4; assumed 1 and disclosed — pause/cadence verdicts may read short/fast.');
  }
  const artefactId = typeof artefact.artefactId === 'string'
    && artefact.artefactId.length <= 100 && !unsafeText(artefact.artefactId)
    ? artefact.artefactId : 'withheld';
  const voicePath = typeof artefact.voicePath === 'string'
    && artefact.voicePath.length <= 100 && !unsafeText(artefact.voicePath)
    ? artefact.voicePath : 'withheld';
  const quotaDisclosure = typeof input.quotaDisclosure === 'string'
    && input.quotaDisclosure.length <= 1000
    && !unsafeText(input.quotaDisclosure)
    ? input.quotaDisclosure : null;
  if (input.quotaDisclosure !== undefined && quotaDisclosure === null) {
    issues.push('Quota disclosure carried sensitive/guarantee/clearance text or was corrupt — withheld, never echoed.');
  }
  const earsUnavailableReason = typeof input.earsUnavailableReason === 'string'
    && input.earsUnavailableReason.length <= 1000
    && !unsafeText(input.earsUnavailableReason)
    ? input.earsUnavailableReason : undefined;
  const planUnsafe = unsafeText(plan.directedText)
    || unsafeText(plan.styleDirection)
    || plan.lines.some((l) => unsafeText(l.spokenLine)
      || l.emphasis.some((e) => unsafeText(e.word)));
  if (planUnsafe) {
    issues.push('Direction plan carries sensitive/guarantee/clearance text — withheld; beat verdicts refused, nothing echoed.');
  }
  const tProblem = transcriptProblem(input.transcript);
  if (tProblem) {
    issues.push('Ears transcript corrupt or carrying sensitive/guarantee/clearance text — withheld whole, beats unknown, nothing echoed.');
  }

  // Disclosure: preserved verbatim when clean; missing/non-synthetic
  // flagged, never dropped. Batch 61: an unsafe disclosure is
  // withheld (canonical only) instead of echoed verbatim.
  const rawDisclosure = typeof artefact.disclosure === 'string'
    ? artefact.disclosure.trim() : '';
  const disclosureUnsafe = rawDisclosure.length > 1000
    || unsafeText(rawDisclosure);
  const cleanDisclosure = disclosureUnsafe ? '' : rawDisclosure;
  const disclosurePreserved = Boolean(cleanDisclosure) && /synthetic|tts|text[- ]to[- ]speech|ai[- ]generated/i.test(cleanDisclosure);
  if (disclosureUnsafe) issues.push('Artefact disclosure carried sensitive/guarantee/clearance text or was oversize — withheld, canonical disclosure attached.');
  else if (!rawDisclosure) issues.push('Artefact carried no TTS disclosure; canonical disclosure attached. Stamp disclosure at render time.');
  else if (!disclosurePreserved) issues.push('Artefact disclosure never says synthetic/TTS/AI-generated; canonical disclosure attached alongside the original.');
  const ttsDisclosure = disclosurePreserved
    ? cleanDisclosure
    : cleanDisclosure
      ? `${cleanDisclosure} ${CANONICAL_TTS_DISCLOSURE}`
      : CANONICAL_TTS_DISCLOSURE;

  // Pairing.
  const isTts = artefact.voicePath === 'gemini_tts' || artefact.voicePath === 'elevenlabs_paid' || artefact.voicePath === 'edge_tts';
  let pairing: PairingState;
  if (planUnsafe) {
    pairing = 'refused_not_tts';
  } else if (!isTts) {
    pairing = 'refused_not_tts';
    issues.push(`Artefact voicePath "${voicePath}" is not a TTS render; harness refuses (human takes/text-led are never machine-verified as TTS).`);
  } else if (!artefact.planFingerprint) {
    pairing = 'asserted_no_fingerprint';
    issues.push('Artefact has no plan fingerprint; pairing asserted by caller, not verified. Stamp fingerprintVoiceDirectionPlan(plan) at render time.');
  } else if (artefact.planFingerprint === fingerprintVoiceDirectionPlan(plan)) {
    pairing = 'verified_fingerprint';
  } else {
    pairing = 'fingerprint_mismatch';
    issues.push('Artefact plan fingerprint does not match this direction plan; beat verdicts refused — the audio may be another plan\u2019s render.');
  }

  const expected = buildExpectedSceneTimings(plan, tempo);
  const plannedSec = expected.length ? expected[expected.length - 1].plannedEndSec : 0;
  const script: ScriptWord[] = [];
  plan.lines.forEach((line, lineIndex) => {
    tokenizeWords(line.spokenLine).forEach((word, indexInLine) => script.push({ word, lineIndex, indexInLine }));
  });

  const artefactSec = typeof artefact.durationSec === 'number'
    && Number.isFinite(artefact.durationSec)
    && artefact.durationSec >= 0 && artefact.durationSec <= 3600
    ? artefact.durationSec : null;
  const base = {
    pairing,
    artefactId,
    voicePath,
    nicheProfile: typeof plan.beatProfile === 'string'
      && plan.beatProfile.length <= 100 && !unsafeText(plan.beatProfile)
      ? plan.beatProfile : null,
    proxyLabel: TTS_EARS_PROXY_LABEL,
    ttsDisclosure,
    disclosurePreserved,
    quotaDisclosure,
    duration: {
      plannedSec,
      artefactSec,
      deltaSec: artefactSec !== null ? round2(artefactSec - plannedSec) : null,
    },
  };
  const earsEngine = input.transcript && !tProblem
    && typeof input.transcript.engine === 'string'
    && input.transcript.engine.length <= 100
    ? input.transcript.engine : null;

  const unknownScenes = (): SceneDriftResult[] =>
    expected.map((e) => ({
      lineIndex: e.lineIndex,
      role: e.role,
      plannedStartSec: e.plannedStartSec,
      observedStartSec: null,
      driftSec: null,
      plannedPaceWpm: e.plannedPaceWpm,
      observedPaceWpm: null,
      cadenceVerdict: 'unknown' as const,
    }));
  const unknownPauses = (reason: string): PauseBeatResult[] =>
    expected.slice(1).map((e) => ({
      beforeLineIndex: e.lineIndex,
      beatKind: e.beatKind,
      plannedSec: e.plannedPauseBeforeSec,
      observedSec: null,
      verdict: 'unknown' as const,
      reason,
    }));
  const unknownEmphasis = (reason: string): EmphasisBeatResult[] =>
    plan.lines.flatMap((line, lineIndex) =>
      line.emphasis.map((e) => ({ lineIndex, word: e.word, verdict: 'unknown' as const, evidence: reason }))
    );
  const emptyWordMatch = {
    scriptWordCount: script.length,
    heardWordCount: 0,
    matchedWords: 0,
    wordErrorRate: null,
    substitutions: [],
    deletions: [],
    insertions: [],
    perLine: plan.lines.map((_, lineIndex) => ({
      lineIndex,
      scriptWords: script.filter((s) => s.lineIndex === lineIndex).length,
      matchedWords: 0,
      substitutions: [],
      deletions: [],
    })),
  };

  if (pairing === 'refused_not_tts' || pairing === 'fingerprint_mismatch') {
    return {
      ...base,
      status: 'unpaired',
      marksLevel: 'none',
      earsEngine,
      wordMatch: emptyWordMatch,
      pauseBeats: unknownPauses('Pairing not verified; beat verdicts refused.'),
      emphasisBeats: unknownEmphasis('Pairing not verified; emphasis verdicts refused.'),
      scenes: unknownScenes(),
      proxyScore: null,
      proxyCoverage: [],
      issues,
      disclosure: `TTS ears verification refused (${pairing}) for artefact ${artefactId}; no beat, drift, or score claimed. ${ttsDisclosure} ${TTS_EARS_PROXY_LABEL}`,
    };
  }

  const { heard, marks } = heardWordsFrom(input.transcript);
  if (!input.transcript || heard.length === 0) {
    const reason = earsUnavailableReason ?? 'No ears transcript supplied.';
    issues.push(`Ears unavailable: ${reason} Word match, beats, cadence and drift are unknown — the plan proxy must not be presented as rendered-audio verification.`);
    return {
      ...base,
      status: 'ears_unavailable',
      marksLevel: 'none',
      earsEngine,
      wordMatch: emptyWordMatch,
      pauseBeats: unknownPauses('No ears transcript; pause unknown.'),
      emphasisBeats: unknownEmphasis('No ears transcript; emphasis unknown.'),
      scenes: unknownScenes(),
      proxyScore: null,
      proxyCoverage: [],
      issues,
      disclosure: `TTS ears verification unavailable for artefact ${artefactId} (${reason}); every beat/drift unknown, proxy score null. ${ttsDisclosure} ${TTS_EARS_PROXY_LABEL}`,
    };
  }

  // Word alignment.
  const alignment = alignWords(script, heard);
  const errors = alignment.substitutions.length + alignment.deletions.length + alignment.insertions.length;
  const wer = script.length ? Math.round((errors / script.length) * 1000) / 1000 : null;
  const perLine: LineWordMatch[] = plan.lines.map((_, lineIndex) => ({
    lineIndex,
    scriptWords: script.filter((s) => s.lineIndex === lineIndex).length,
    matchedWords: script.filter(
      (s, idx) => s.lineIndex === lineIndex && alignment.pairByScript.has(idx) &&
        heard[alignment.pairByScript.get(idx)!].word === s.word
    ).length,
    substitutions: alignment.substitutions.filter((s) => s.lineIndex === lineIndex).map(({ script: a, heard: b }) => ({ script: a, heard: b })),
    deletions: alignment.deletions.filter((d) => d.lineIndex === lineIndex).map((d) => d.script),
  }));
  if (wer !== null && wer > TTS_EARS_TOLERANCES.maxWordErrorRate) {
    issues.push(`Spoken words diverge from script: WER ${wer} over ${script.length} script words (threshold ${TTS_EARS_TOLERANCES.maxWordErrorRate}). Captions derived from the script may not match what is heard.`);
  }

  // Observed line windows from marks. Word marks: aligned words of the
  // line. Segment marks: the segment holding the line's first aligned
  // word (segment-level, labelled). No marks: unknown.
  const lineWindow = (lineIndex: number): { startSec: number; endSec: number } | null => {
    const aligned = script
      .map((s, idx) => ({ s, heardIdx: alignment.pairByScript.get(idx) }))
      .filter((x) => x.s.lineIndex === lineIndex && x.heardIdx !== undefined)
      .map((x) => heard[x.heardIdx!]);
    if (!aligned.length) return null;
    if (marks === 'word') {
      const starts = aligned.map((h) => h.startSec).filter((v): v is number => v !== undefined);
      const ends = aligned.map((h) => h.endSec).filter((v): v is number => v !== undefined);
      if (!starts.length || !ends.length) return null;
      return { startSec: Math.min(...starts), endSec: Math.max(...ends) };
    }
    if (marks === 'segment' && input.transcript?.segments) {
      const segIdx = aligned.find((h) => h.segmentIndex !== undefined)?.segmentIndex;
      if (segIdx === undefined) return null;
      const seg = input.transcript.segments[segIdx];
      return { startSec: seg.startSec, endSec: seg.endSec };
    }
    return null;
  };
  const windows = plan.lines.map((_, i) => lineWindow(i));

  // Pause beats.
  const tol = TTS_EARS_TOLERANCES;
  const pauseBeats: PauseBeatResult[] = expected.slice(1).map((e) => {
    const prev = windows[e.lineIndex - 1];
    const cur = windows[e.lineIndex];
    if (!prev || !cur) {
      return {
        beforeLineIndex: e.lineIndex,
        beatKind: e.beatKind,
        plannedSec: e.plannedPauseBeforeSec,
        observedSec: null,
        verdict: 'unknown' as const,
        reason: marks === 'none'
          ? 'Transcript has no time marks; pause unknown (never word-share estimated).'
          : 'Line words did not align to marks; pause unknown.',
      };
    }
    const observed = round2(Math.max(0, cur.startSec - prev.endSec));
    const shortFloor = e.plannedPauseBeforeSec - Math.max(tol.pauseShortAbsSec, tol.pauseShortRatio * e.plannedPauseBeforeSec);
    const longCeil = e.plannedPauseBeforeSec + Math.max(tol.pauseLongAbsSec, tol.pauseLongRatio * e.plannedPauseBeforeSec);
    const verdict: BeatVerdict = observed < shortFloor ? 'short' : observed > longCeil ? 'long' : 'landed';
    return {
      beforeLineIndex: e.lineIndex,
      beatKind: e.beatKind,
      plannedSec: e.plannedPauseBeforeSec,
      observedSec: observed,
      verdict,
      reason: `${marks}-level marks: planned ${e.plannedPauseBeforeSec}s, observed gap ${observed}s (landed band ${round2(Math.max(0, shortFloor))}–${round2(longCeil)}s).`,
    };
  });

  // Emphasis beats: acoustic evidence only.
  const emphasisBeats: EmphasisBeatResult[] = plan.lines.flatMap((line, lineIndex) =>
    line.emphasis.map((emph) => {
      const scriptIdx = script.findIndex((s) => s.lineIndex === lineIndex && s.indexInLine === emph.wordIndex);
      const heardIdx = scriptIdx >= 0 ? alignment.pairByScript.get(scriptIdx) : undefined;
      const heardWord = heardIdx !== undefined ? heard[heardIdx] : undefined;
      if (!heardWord || heardWord.word !== emph.word) {
        return { lineIndex, word: emph.word, verdict: 'unknown' as const, evidence: 'Emphasis word not heard as scripted (missing/substituted); emphasis unknown.' };
      }
      // Burst-segment overlap (word marks required to attribute it).
      if (marks === 'word' && heardWord.startSec !== undefined && heardWord.endSec !== undefined && input.transcript?.acousticSegments?.length) {
        const burst = input.transcript.acousticSegments.find(
          (seg) => seg.kind === 'emphasis_or_burst' && seg.startSec < heardWord.endSec! && seg.endSec > heardWord.startSec!
        );
        if (burst) {
          return { lineIndex, word: emph.word, verdict: 'landed' as const, evidence: `Emphasis/burst segment ${burst.startSec}–${burst.endSec}s overlaps the word window ${heardWord.startSec}–${heardWord.endSec}s.` };
        }
      }
      if (heardWord.rmsDb !== undefined) {
        const lineRms = script
          .map((s, idx) => ({ s, h: alignment.pairByScript.get(idx) }))
          .filter((x) => x.s.lineIndex === lineIndex && x.h !== undefined)
          .map((x) => heard[x.h!].rmsDb)
          .filter((v): v is number => v !== undefined);
        const med = median(lineRms);
        if (med !== null && lineRms.length >= 3) {
          const lift = round2(heardWord.rmsDb - med);
          return {
            lineIndex,
            word: emph.word,
            verdict: lift >= tol.emphasisLiftDb ? ('landed' as const) : ('flat' as const),
            evidence: `Word RMS ${heardWord.rmsDb}dB vs line median ${med}dB (lift ${lift}dB, landed >= ${tol.emphasisLiftDb}dB).`,
          };
        }
        return { lineIndex, word: emph.word, verdict: 'unknown' as const, evidence: 'Word energy present but fewer than 3 measured words in line; no baseline, emphasis unknown.' };
      }
      return {
        lineIndex,
        word: emph.word,
        verdict: 'unknown' as const,
        evidence: 'No acoustic evidence (per-word energy or burst segment); STT casing/punctuation is not emphasis evidence.',
      };
    })
  );

  // Drift + cadence per scene.
  const scenes: SceneDriftResult[] = expected.map((e) => {
    const win = windows[e.lineIndex];
    if (!win) {
      return {
        lineIndex: e.lineIndex, role: e.role, plannedStartSec: e.plannedStartSec,
        observedStartSec: null, driftSec: null, plannedPaceWpm: e.plannedPaceWpm,
        observedPaceWpm: null, cadenceVerdict: 'unknown' as const,
      };
    }
    const span = win.endSec - win.startSec;
    const observedWpm = span > 0 && e.wordCount > 0 ? Math.round((e.wordCount / span) * 60) : null;
    const band = Math.max(tol.cadenceAbsWpm, tol.cadenceRatio * e.plannedPaceWpm);
    const cadenceVerdict: SceneDriftResult['cadenceVerdict'] =
      observedWpm === null ? 'unknown'
      : observedWpm > e.plannedPaceWpm + band ? 'fast'
      : observedWpm < e.plannedPaceWpm - band ? 'slow'
      : 'landed';
    return {
      lineIndex: e.lineIndex, role: e.role, plannedStartSec: e.plannedStartSec,
      observedStartSec: round2(win.startSec),
      driftSec: round2(win.startSec - e.plannedStartSec),
      plannedPaceWpm: e.plannedPaceWpm,
      observedPaceWpm: observedWpm,
      cadenceVerdict,
    };
  });

  // Proxy over measured components only, renormalised, coverage disclosed.
  const components: Array<{ id: string; weight: number; value: number }> = [];
  if (wer !== null) components.push({ id: 'word_match', weight: 0.4, value: Math.max(0, 1 - wer) });
  const measuredPauses = pauseBeats.filter((p) => p.verdict !== 'unknown');
  if (measuredPauses.length) {
    components.push({ id: 'pause_beats', weight: 0.25, value: measuredPauses.filter((p) => p.verdict === 'landed').length / measuredPauses.length });
  }
  const measuredEmphasis = emphasisBeats.filter((e) => e.verdict !== 'unknown');
  if (measuredEmphasis.length) {
    components.push({ id: 'emphasis_beats', weight: 0.2, value: measuredEmphasis.filter((e) => e.verdict === 'landed').length / measuredEmphasis.length });
  }
  const measuredCadence = scenes.filter((s) => s.cadenceVerdict !== 'unknown');
  if (measuredCadence.length) {
    components.push({ id: 'cadence', weight: 0.15, value: measuredCadence.filter((s) => s.cadenceVerdict === 'landed').length / measuredCadence.length });
  }
  const weightTotal = components.reduce((a, c) => a + c.weight, 0);
  const proxyScore = components.length
    ? Math.round((components.reduce((a, c) => a + c.weight * c.value, 0) / weightTotal) * 100)
    : null;

  const anyUnknown =
    pauseBeats.some((p) => p.verdict === 'unknown') ||
    emphasisBeats.some((e) => e.verdict === 'unknown') ||
    scenes.some((s) => s.driftSec === null);
  const anyMissed =
    pauseBeats.some((p) => p.verdict === 'short' || p.verdict === 'long') ||
    emphasisBeats.some((e) => e.verdict === 'flat') ||
    scenes.some((s) => s.cadenceVerdict === 'fast' || s.cadenceVerdict === 'slow');
  const status: TtsEarsStatus =
    wer !== null && wer > tol.maxWordErrorRate ? 'script_mismatch'
    : anyMissed ? 'beats_missed'
    : anyUnknown ? 'partially_verified'
    : 'verified_within_tolerance';

  const landedPauses = measuredPauses.filter((p) => p.verdict === 'landed').length;
  const landedEmphasis = measuredEmphasis.filter((e) => e.verdict === 'landed').length;
  const maxDrift = scenes.reduce<number | null>(
    (acc, s) => (s.driftSec === null ? acc : acc === null ? Math.abs(s.driftSec) : Math.max(acc, Math.abs(s.driftSec))),
    null
  );
  return {
    ...base,
    status,
    marksLevel: marks,
    earsEngine,
    wordMatch: {
      scriptWordCount: script.length,
      heardWordCount: heard.length,
      matchedWords: alignment.matches,
      wordErrorRate: wer,
      substitutions: alignment.substitutions,
      deletions: alignment.deletions,
      insertions: alignment.insertions,
      perLine,
    },
    pauseBeats,
    emphasisBeats,
    scenes,
    proxyScore,
    proxyCoverage: components.map((c) => c.id),
    issues,
    disclosure:
      `TTS ears verification (${status}, pairing ${pairing}, ${marks}-level marks via ${earsEngine ?? 'withheld'}, n=1): ` +
      `words ${alignment.matches}/${script.length} matched (WER ${wer ?? 'unknown'}); ` +
      `pause beats landed ${landedPauses}/${measuredPauses.length} measured (${pauseBeats.length - measuredPauses.length} unknown); ` +
      `emphasis landed ${landedEmphasis}/${measuredEmphasis.length} measured (${emphasisBeats.length - measuredEmphasis.length} unknown); ` +
      `max scene drift ${maxDrift === null ? 'unknown (no marks)' : `${round2(maxDrift)}s`}; ` +
      `proxy ${proxyScore === null ? 'null (nothing measured)' : `${proxyScore}/100 over ${components.map((c) => c.id).join('+')}`}. ` +
      `${ttsDisclosure} ${TTS_EARS_PROXY_LABEL}`,
  };
}

/**
 * Quota-gated ears run with an injected provider (mockable, dry in
 * tests). Reserves exactly one STT-lane call before calling; quota
 * denial or any provider error (429 included) returns an
 * ears-unavailable verification with beats unknown — never a retry,
 * never a borrowed reserve, never an invented transcript.
 */
export async function runTtsEarsVerification(input: {
  artefact: RenderedTtsArtefact;
  plan: VoiceDirectionPlan;
  provider: EarsTranscriptProvider;
  quota: EarsQuotaState;
}): Promise<TtsEarsVerification> {
  if (!isRec(input) || typeof input.provider !== 'function') {
    return verifyTtsRenderAgainstPlan({
      artefact: null as never, plan: null as never,
      transcript: null,
      earsUnavailableReason: 'Ears provider missing/corrupt — no call attempted.',
    } as never);
  }
  const decision = planEarsQuotaSpend(input.quota);
  if (!decision.allowed) {
    return verifyTtsRenderAgainstPlan({
      artefact: input.artefact,
      plan: input.plan,
      transcript: null,
      earsUnavailableReason: 'STT ears quota lane denied the call before any provider request.',
      quotaDisclosure: decision.disclosure,
    });
  }
  try {
    const transcript = await input.provider(input.artefact);
    return verifyTtsRenderAgainstPlan({
      artefact: input.artefact,
      plan: input.plan,
      transcript,
      quotaDisclosure: decision.disclosure,
    });
  } catch (err) {
    // Batch 61: provider error prose is scrubbed before disclosure.
    const rawMsg = err instanceof Error ? err.message : String(err);
    const msg = redactUnsafeClaimText(rawMsg).slice(0, 140);
    const is429 = /429|RESOURCE_EXHAUSTED|quota/i.test(rawMsg);
    return verifyTtsRenderAgainstPlan({
      artefact: input.artefact,
      plan: input.plan,
      transcript: null,
      earsUnavailableReason: is429
        ? `Ears provider hit HTTP 429/quota (${msg}); spend counted, no retry attempted.`
        : `Ears provider failed (${msg}); no blind retry attempted.`,
      quotaDisclosure: decision.disclosure,
    });
  }
}

// ---------------------------------------------------------------------------
// Batch 17B: script-vs-heard diff without a direction plan, measured-STT
// relabel gate, and alignment-anchored karaoke timings.
//
// The pipeline has script lines (scenes[].voiceoverLine) and an ears
// transcript (eyesAndEars.transcriptLines) long before it has a stamped
// artefact/plan pairing. These primitives are what pipeline wiring
// (coordinator lane) calls so that:
//  - rendered TTS is actually diffed against the script (WER + per-line
//    match), instead of the transcript only feeding the critique prompt;
//  - 'measured_stt' is only ever assigned when alignment maps every
//    script line to its own monotonic heard window (real alignment /
//    retiming evidence). Count equality between transcript lines and
//    scenes is NOT evidence: a same-count transcript saying different
//    words, or one segment spanning two script lines, stays honest
//    unknown and must never relabel estimated timings as measured;
//  - karaoke word timings follow alignment marks (word marks exactly,
//    segment marks as the real speech window) instead of an even /
//    character-weighted spread across the whole scene, which drifts
//    whenever a directed pause precedes the line. Without alignment
//    the result is null + 'unknown' — callers may fall back to a
//    labelled estimate, never present the spread as measured.
// ---------------------------------------------------------------------------

export interface MeasuredLineTiming {
  text: string;
  startSec: number;
  endSec: number;
  estimated: false;
}

export interface ScriptLineDiff {
  lineIndex: number;
  scriptWords: number;
  matchedWords: number;
  /** matchedWords / scriptWords (1 when the line has no script words). */
  matchRatio: number;
  substitutions: Array<{ script: string; heard: string }>;
  deletions: string[];
  /** Heard window for this line from marks, or null without marks/alignment. */
  window: { startSec: number; endSec: number } | null;
  windowSource: 'word_marks' | 'segment_marks' | null;
}

export type ScriptHeardDiffStatus = 'matched' | 'script_mismatch' | 'unknown';

export interface ScriptHeardDiff {
  status: ScriptHeardDiffStatus;
  marksLevel: MarksLevel;
  earsEngine: string | null;
  scriptWordCount: number;
  heardWordCount: number;
  matchedWords: number;
  wordErrorRate: number | null;
  substitutions: Array<{ script: string; heard: string; lineIndex: number }>;
  deletions: Array<{ script: string; lineIndex: number }>;
  insertions: string[];
  perLine: ScriptLineDiff[];
  /**
   * Per-line measured timings, ONLY when every script line aligned to
   * its own monotonic, non-overlapping heard window and the words
   * matched within tolerance. Null = timing unknown; the caller must
   * keep its previous (estimated/none) label, never relabel.
   */
  measuredTimings: MeasuredLineTiming[] | null;
  measuredSource: 'measured_stt' | null;
  /** Why measuredTimings is null (or the evidence when it is not). */
  timingReason: string;
  disclosure: string;
}

/** Per-line floor: at least half the script words must be heard as scripted. */
export const SCRIPT_LINE_MIN_MATCH_RATIO = 0.5;

/**
 * Diff rendered-TTS ears transcript against the script lines it was
 * supposed to say. Pure, dry: pass transcriptLines as segments (the
 * existing zero-extra-quota ears output) and/or word marks when the
 * STT lane provides them.
 */
export function diffScriptAgainstHeard(input: {
  scriptLines: string[];
  transcript: EarsTranscript | null;
}): ScriptHeardDiff {
  // Batch 61: null/corrupt/unsafe input reads unknown cleanly —
  // never a TypeError, never an echoed phone/guarantee word list.
  const scriptLines = isRec(input) && Array.isArray(input.scriptLines)
    && input.scriptLines.length <= 100
    && input.scriptLines.every((l) => typeof l === 'string' && l.length <= 1000)
    ? (input.scriptLines as string[]) : null;
  const tProblem = isRec(input) ? transcriptProblem(input.transcript)
    : 'input corrupt';
  const scriptUnsafe = !!scriptLines
    && scriptLines.some((l) => unsafeText(l));
  const earsEngine = isRec(input) && isRec(input.transcript) && !tProblem
    && typeof input.transcript.engine === 'string'
    && input.transcript.engine.length <= 100
    ? (input.transcript.engine as string) : null;
  if (!scriptLines || scriptUnsafe || tProblem) {
    const reason = !scriptLines
      ? 'Script lines corrupt/oversize — diff unmeasured, withheld.'
      : scriptUnsafe
        ? 'Script lines carry sensitive/guarantee/clearance text — withheld, diff unmeasured, nothing echoed.'
        : 'Ears transcript corrupt or carrying sensitive/guarantee/clearance text — withheld whole, diff unmeasured.';
    return {
      status: 'unknown', marksLevel: 'none', earsEngine,
      scriptWordCount: 0, heardWordCount: 0, matchedWords: 0,
      wordErrorRate: null, substitutions: [], deletions: [],
      insertions: [],
      perLine: (scriptLines ?? []).map((_, lineIndex) => ({
        lineIndex, scriptWords: 0, matchedWords: 0, matchRatio: 0,
        substitutions: [], deletions: [], window: null,
        windowSource: null,
      })),
      measuredTimings: null, measuredSource: null,
      timingReason: `${reason} Timing stays unknown — never relabel estimated timings as measured_stt without alignment.`,
      disclosure: `Script-vs-heard diff unknown (n=1): ${reason}`,
    };
  }
  const script: ScriptWord[] = [];
  scriptLines.forEach((line, lineIndex) => {
    tokenizeWords(line).forEach((word, indexInLine) =>
      script.push({ word, lineIndex, indexInLine })
    );
  });
  const { heard, marks } = heardWordsFrom(input.transcript);
  const emptyPerLine = (): ScriptLineDiff[] =>
    scriptLines.map((_, lineIndex) => {
      const n = script.filter((s) => s.lineIndex === lineIndex).length;
      return {
        lineIndex,
        scriptWords: n,
        matchedWords: 0,
        matchRatio: n === 0 ? 1 : 0,
        substitutions: [],
        deletions: [],
        window: null,
        windowSource: null,
      };
    });

  if (!input.transcript || heard.length === 0 || script.length === 0) {
    const reason =
      script.length === 0
        ? 'No script words to diff against.'
        : 'No ears transcript heard; rendered TTS was not diffed against the script.';
    return {
      status: 'unknown',
      marksLevel: 'none',
      earsEngine,
      scriptWordCount: script.length,
      heardWordCount: heard.length,
      matchedWords: 0,
      wordErrorRate: null,
      substitutions: [],
      deletions: [],
      insertions: [],
      perLine: emptyPerLine(),
      measuredTimings: null,
      measuredSource: null,
      timingReason: `${reason} Timing stays unknown — never relabel estimated timings as measured_stt without alignment.`,
      disclosure: `Script-vs-heard diff unknown (n=1): ${reason}`,
    };
  }

  const alignment = alignWords(script, heard);
  const errors =
    alignment.substitutions.length + alignment.deletions.length + alignment.insertions.length;
  const wer = Math.round((errors / script.length) * 1000) / 1000;

  // Heard window per line from paired (matched or substituted) words:
  // the timing slot is real speech even when a word was substituted;
  // the match ratio separately judges whether the words were right.
  const perLine: ScriptLineDiff[] = scriptLines.map((_, lineIndex) => {
    const lineScript = script
      .map((s, idx) => ({ s, idx }))
      .filter((x) => x.s.lineIndex === lineIndex);
    const matched = lineScript.filter((x) => {
      const h = alignment.pairByScript.get(x.idx);
      return h !== undefined && heard[h].word === x.s.word;
    }).length;
    const paired = lineScript
      .map((x) => alignment.pairByScript.get(x.idx))
      .filter((h): h is number => h !== undefined)
      .map((h) => heard[h]);
    let window: ScriptLineDiff['window'] = null;
    let windowSource: ScriptLineDiff['windowSource'] = null;
    if (marks === 'word' && paired.length) {
      const starts = paired.map((h) => h.startSec).filter((v): v is number => v !== undefined);
      const ends = paired.map((h) => h.endSec).filter((v): v is number => v !== undefined);
      if (starts.length && ends.length) {
        window = { startSec: round2(Math.min(...starts)), endSec: round2(Math.max(...ends)) };
        windowSource = 'word_marks';
      }
    } else if (marks === 'segment' && input.transcript?.segments && paired.length) {
      const segIdx = [
        ...new Set(
          paired.map((h) => h.segmentIndex).filter((v): v is number => v !== undefined)
        ),
      ];
      if (segIdx.length) {
        const segs = segIdx.map((i) => input.transcript!.segments![i]).filter(Boolean);
        if (segs.length) {
          window = {
            startSec: round2(Math.min(...segs.map((s) => s.startSec))),
            endSec: round2(Math.max(...segs.map((s) => s.endSec))),
          };
          windowSource = 'segment_marks';
        }
      }
    }
    return {
      lineIndex,
      scriptWords: lineScript.length,
      matchedWords: matched,
      matchRatio:
        lineScript.length === 0 ? 1 : Math.round((matched / lineScript.length) * 1000) / 1000,
      substitutions: alignment.substitutions
        .filter((s) => s.lineIndex === lineIndex)
        .map(({ script: a, heard: b }) => ({ script: a, heard: b })),
      deletions: alignment.deletions.filter((d) => d.lineIndex === lineIndex).map((d) => d.script),
      window,
      windowSource,
    };
  });

  const weakLines = perLine.filter(
    (l) => l.scriptWords > 0 && l.matchRatio < SCRIPT_LINE_MIN_MATCH_RATIO
  );
  const mismatch = wer > TTS_EARS_TOLERANCES.maxWordErrorRate || weakLines.length > 0;
  const status: ScriptHeardDiffStatus = mismatch ? 'script_mismatch' : 'matched';

  // Measured timings gate: matched words AND a real, own, monotonic
  // window per line. Shared/overlapping segment windows (STT merged
  // two lines into one segment) cannot retime scenes per line.
  let measuredTimings: MeasuredLineTiming[] | null = null;
  let timingReason: string;
  if (mismatch) {
    timingReason =
      `Heard words diverge from script (WER ${wer}, threshold ${TTS_EARS_TOLERANCES.maxWordErrorRate}` +
      `${weakLines.length ? `; line(s) ${weakLines.map((l) => l.lineIndex + 1).join(', ')} below ${SCRIPT_LINE_MIN_MATCH_RATIO} match ratio` : ''}). ` +
      'No measured_stt relabel: the artefact does not say this script.';
  } else if (marks === 'none') {
    timingReason =
      'Words matched but the transcript carries no time marks; per-line timing unknown, never word-share estimated into a measured label.';
  } else if (perLine.some((l) => l.scriptWords > 0 && !l.window)) {
    timingReason =
      'At least one script line did not align to a heard window; per-line timing unknown for the run.';
  } else {
    const windows = perLine.map((l) => l.window);
    const monotonic = windows.every((w, i) => {
      if (!w) return perLine[i].scriptWords === 0;
      if (!(w.endSec > w.startSec)) return false;
      const prev = windows[i - 1];
      return !prev || w.startSec >= prev.endSec - 0.05;
    });
    const shared = windows.some(
      (w, i) =>
        w &&
        windows.some(
          (o, j) => j !== i && o && o.startSec === w.startSec && o.endSec === w.endSec
        )
    );
    if (!monotonic || shared) {
      timingReason = shared
        ? 'Two script lines share one heard segment window (STT merged them); segment marks cannot retime them separately — timing unknown until word marks or a re-segmented transcript exists.'
        : 'Heard line windows overlap or run backwards; not usable as measured per-line timing.';
    } else {
      measuredTimings = perLine.map((l, i) => ({
        text: scriptLines[i],
        // Wordless script line: zero-width at the previous end is not
        // invented speech; such lines keep the neighbour boundary.
        startSec: l.window?.startSec ?? (perLine[i - 1]?.window?.endSec ?? 0),
        endSec: l.window?.endSec ?? (perLine[i - 1]?.window?.endSec ?? 0),
        estimated: false as const,
      }));
      timingReason = `Every script line aligned to its own ${marks}-level heard window with WER ${wer}; measured_stt is earned by alignment, not by line-count equality.`;
    }
  }

  return {
    status,
    marksLevel: marks,
    earsEngine,
    scriptWordCount: script.length,
    heardWordCount: heard.length,
    matchedWords: alignment.matches,
    wordErrorRate: wer,
    substitutions: alignment.substitutions,
    deletions: alignment.deletions,
    insertions: alignment.insertions,
    perLine,
    measuredTimings,
    measuredSource: measuredTimings ? 'measured_stt' : null,
    timingReason,
    disclosure:
      `Script-vs-heard diff (${status}, ${marks}-level marks via ${earsEngine ?? 'withheld'}, n=1): ` +
      `words ${alignment.matches}/${script.length} matched (WER ${wer}); ` +
      (measuredTimings
        ? 'per-line measured timings earned by alignment.'
        : `measured timing unknown — ${timingReason}`),
  };
}

export type VoiceTimingSourceLabel =
  | 'estimated_from_measured_total'
  | 'measured_stt'
  | 'segment_aligned_take'
  | 'none';

/**
 * The measured_stt relabel gate for pipeline wiring. Replaces any
 * unconditional `if (transcriptLines.length === scenes.length)
 * voiceTimingSource = 'measured_stt'`: the label is granted only with
 * alignment-earned measured timings (which the caller then uses to
 * retime scenes), an unverified incoming 'measured_stt' is downgraded
 * to honest 'none', and every other label passes through untouched.
 */
export function resolveMeasuredSttRelabel(input: {
  scriptLines: string[];
  transcript: EarsTranscript | null;
  currentSource: VoiceTimingSourceLabel;
}): {
  voiceTimingSource: VoiceTimingSourceLabel;
  measuredTimings: MeasuredLineTiming[] | null;
  diff: ScriptHeardDiff;
  disclosure: string;
} {
  const currentSource: VoiceTimingSourceLabel = isRec(input)
    && ['estimated_from_measured_total', 'measured_stt',
      'segment_aligned_take', 'none'].includes(input.currentSource as string)
    ? input.currentSource : 'none';
  const diff = diffScriptAgainstHeard({
    scriptLines: isRec(input) ? input.scriptLines : (null as never),
    transcript: isRec(input) ? input.transcript : null,
  });
  if (diff.measuredTimings) {
    return {
      voiceTimingSource: 'measured_stt',
      measuredTimings: diff.measuredTimings,
      diff,
      disclosure: `voiceTimingSource=measured_stt earned by script alignment; retime scenes from these windows before coherence L1. ${diff.disclosure}`,
    };
  }
  if (currentSource === 'measured_stt') {
    return {
      voiceTimingSource: 'none',
      measuredTimings: null,
      diff,
      disclosure: `Incoming measured_stt label not backed by alignment; downgraded to honest unknown (none). ${diff.timingReason}`,
    };
  }
  return {
    voiceTimingSource: currentSource,
    measuredTimings: null,
    diff,
    disclosure: `voiceTimingSource stays ${currentSource}; no measured_stt relabel without alignment/retiming. ${diff.timingReason}`,
  };
}

// ---------------------------------------------------------------------------
// Alignment-anchored karaoke timings
// ---------------------------------------------------------------------------

export interface AlignedKaraokeWord {
  word: string;
  index: number;
  startSec: number;
  endSec: number;
  /** True when this word's own alignment mark set the window. */
  aligned: boolean;
}

export interface AlignedKaraokeResult {
  /** Null when alignment cannot time the words; caller fallback is an estimate and must be labelled as one. */
  timings: AlignedKaraokeWord[] | null;
  source: 'word_alignment' | 'segment_window' | 'unknown';
  matchedWords: number;
  displayWords: number;
  /** Display words timed by interpolation between aligned neighbours. */
  interpolatedWords: number;
  reason: string;
}

const karaokeWeight = (word: string): number => {
  const cleanLen = Math.max(2, word.replace(/[^a-zA-Z0-9\u0900-\u097F]/g, '').length);
  const pauseBonus = /[.!?—…]$/.test(word) ? 3.2 : /[,;:]$/.test(word) ? 1.6 : 0;
  return cleanLen + pauseBonus;
};

/**
 * Karaoke timings from alignment, not even spread.
 *
 * - Word marks: each matched display word takes its heard window
 *   exactly (directed pauses show up as real gaps between cues).
 *   Unmatched display words are interpolated between aligned
 *   neighbours and counted as interpolated, never claimed aligned.
 * - Segment marks: cues are spread (character-weighted) only inside
 *   the real heard speech window, so a pause before the line shifts
 *   every cue instead of the caption starting at the scene cut.
 * - No marks / caption barely overlaps the heard speech (e.g. an
 *   object-label caption): null + unknown. Timing an unmatched
 *   caption from speech marks would fake sync; the caption gate
 *   (object labels blocked) stays the authority on the text itself.
 */
export function alignedKaraokeWordTimings(input: {
  /** Caption/spoken text to time, display words preserved. */
  text: string;
  transcript: EarsTranscript | null;
}): AlignedKaraokeResult {
  const display = (isRec(input) && typeof input.text === 'string'
    && input.text.length <= 1000 && !unsafeText(input.text)
    ? input.text : '').trim().split(/\s+/).filter(Boolean);
  const unknown = (reason: string, matchedWords = 0): AlignedKaraokeResult => ({
    timings: null,
    source: 'unknown',
    matchedWords,
    displayWords: display.length,
    interpolatedWords: 0,
    reason,
  });
  if (!display.length) {
    return unknown('No clean caption words to time; karaoke alignment unknown, withheld text never timed.');
  }
  if (!input.transcript || transcriptProblem(input.transcript)) {
    return unknown('No clean ears transcript; karaoke alignment unknown, withheld text never timed.');
  }

  // Script tokens mapped back to display-word indexes (numerals expand).
  const script: ScriptWord[] = [];
  display.forEach((word, displayIndex) => {
    tokenizeWords(word).forEach((token, indexInLine) =>
      script.push({ word: token, lineIndex: displayIndex, indexInLine })
    );
  });
  const { heard, marks } = heardWordsFrom(input.transcript);
  if (!heard.length || marks === 'none') {
    return unknown('Transcript has no time marks; karaoke timing unknown, never even-spread as measured.');
  }
  const alignment = alignWords(script, heard);
  const matchedDisplay = new Set<number>();
  script.forEach((s, idx) => {
    const h = alignment.pairByScript.get(idx);
    if (h !== undefined && heard[h].word === s.word) matchedDisplay.add(s.lineIndex);
  });
  if (matchedDisplay.size < Math.ceil(display.length / 2)) {
    return unknown(
      `Caption aligns to heard speech on only ${matchedDisplay.size}/${display.length} words; refusing to fake karaoke sync from speech marks (caption-from-speech gate owns the text).`,
      matchedDisplay.size
    );
  }

  if (marks === 'segment') {
    const segIdx = [
      ...new Set(
        [...alignment.pairByScript.values()]
          .map((h) => heard[h].segmentIndex)
          .filter((v): v is number => v !== undefined)
      ),
    ];
    const segs = segIdx.map((i) => input.transcript!.segments?.[i]).filter(Boolean) as EarsSegment[];
    if (!segs.length) return unknown('Aligned words carry no segment window.', matchedDisplay.size);
    const winStart = Math.min(...segs.map((s) => s.startSec));
    const winEnd = Math.max(...segs.map((s) => s.endSec));
    if (!(winEnd > winStart)) return unknown('Heard segment window is empty/inverted.', matchedDisplay.size);
    const weights = display.map(karaokeWeight);
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = winStart;
    const timings = display.map((word, index) => {
      const slice = (weights[index] / totalWeight) * (winEnd - winStart);
      const startSec = Math.round(cursor * 1000) / 1000;
      const endSec =
        index === display.length - 1
          ? Math.round(winEnd * 1000) / 1000
          : Math.round((cursor + slice) * 1000) / 1000;
      cursor += slice;
      return { word, index, startSec, endSec, aligned: matchedDisplay.has(index) };
    });
    return {
      timings,
      source: 'segment_window',
      matchedWords: matchedDisplay.size,
      displayWords: display.length,
      interpolatedWords: display.length - matchedDisplay.size,
      reason: `Cues anchored to the heard speech window ${round2(winStart)}–${round2(winEnd)}s (segment marks); spread inside the window is weighted, the window itself is measured.`,
    };
  }

  // Word marks: exact windows for matched words, interpolation between.
  const windows: Array<{ startSec: number; endSec: number } | null> = display.map(() => null);
  script.forEach((s, idx) => {
    const hIdx = alignment.pairByScript.get(idx);
    if (hIdx === undefined) return;
    const h = heard[hIdx];
    if (h.word !== s.word || h.startSec === undefined || h.endSec === undefined) return;
    const cur = windows[s.lineIndex];
    windows[s.lineIndex] = cur
      ? { startSec: Math.min(cur.startSec, h.startSec), endSec: Math.max(cur.endSec, h.endSec) }
      : { startSec: h.startSec, endSec: h.endSec };
  });
  const alignedIdx = windows
    .map((w, i) => (w ? i : -1))
    .filter((i) => i >= 0);
  if (!alignedIdx.length) {
    return unknown('No caption word carries a word mark.', matchedDisplay.size);
  }
  let interpolated = 0;
  const timings: AlignedKaraokeWord[] = display.map((word, index) => {
    const w = windows[index];
    if (w) {
      return {
        word,
        index,
        startSec: Math.round(w.startSec * 1000) / 1000,
        endSec: Math.round(Math.max(w.endSec, w.startSec + 0.01) * 1000) / 1000,
        aligned: true,
      };
    }
    interpolated += 1;
    const prev = [...alignedIdx].reverse().find((i) => i < index);
    const next = alignedIdx.find((i) => i > index);
    const gapStart = prev !== undefined ? windows[prev]!.endSec : windows[next!]!.startSec;
    const gapEnd = next !== undefined ? windows[next]!.startSec : windows[prev!]!.endSec;
    const spanCount = (next ?? display.length) - (prev ?? -1) - 1;
    const slot = index - (prev ?? -1) - 1;
    const usable = Math.max(0, gapEnd - gapStart);
    const startSec = gapStart + (usable * slot) / Math.max(1, spanCount);
    const endSec = gapStart + (usable * (slot + 1)) / Math.max(1, spanCount);
    return {
      word,
      index,
      startSec: Math.round(startSec * 1000) / 1000,
      endSec: Math.round(Math.max(endSec, startSec + 0.01) * 1000) / 1000,
      aligned: false,
    };
  });
  // Monotonic guard: interpolation must never move a cue backwards.
  for (let i = 1; i < timings.length; i++) {
    if (timings[i].startSec < timings[i - 1].startSec) timings[i].startSec = timings[i - 1].startSec;
    if (timings[i].endSec < timings[i].startSec + 0.01) {
      timings[i].endSec = Math.round((timings[i].startSec + 0.01) * 1000) / 1000;
    }
  }
  return {
    timings,
    source: 'word_alignment',
    matchedWords: matchedDisplay.size,
    displayWords: display.length,
    interpolatedWords: interpolated,
    reason: `Karaoke cues follow word alignment marks (${matchedDisplay.size}/${display.length} words aligned, ${interpolated} interpolated between neighbours); directed pauses appear as real cue gaps.`,
  };
}

/**
 * Batch 17 pipeline wiring (zero extra quota): verify from the
 * transcriptLines the eyes/ears stage ALREADY produced — no new STT
 * call, no reserve borrowing. Segment marks only (the STT lane
 * returns line-level timestamps); emphasis stays unknown without
 * acoustic evidence. Pairing: the pipeline passes planFingerprint
 * only when it was stamped at render time; a post-hoc fingerprint
 * computed from the same plan proves nothing and must NOT be passed
 * as verified pairing (unstamped = asserted, disclosed). A
 * fingerprint mismatch refuses verdicts (unpaired, proxy null).
 */
export function verifyTtsFromTranscriptLines(input: {
  artefact: RenderedTtsArtefact;
  plan: VoiceDirectionPlan;
  transcriptLines: readonly EarsSegment[];
  sttEngine: string;
  acousticSegments?: EarsAcousticSegment[];
  /** Why ears are unavailable (quota denial, 429, failure), if so. */
  earsUnavailableReason?: string;
  /** Quota disclosure from the ears lane that produced the lines. */
  quotaDisclosure?: string;
}): TtsEarsVerification {
  if (!isRec(input) || !Array.isArray(input.transcriptLines)) {
    return verifyTtsRenderAgainstPlan({
      artefact: null as never, plan: null as never,
      transcript: null,
      earsUnavailableReason: 'Transcript lines corrupt — ears unavailable, nothing echoed.',
    } as never);
  }
  const lines = input.transcriptLines.filter((l) =>
    !!l && typeof l.text === 'string' && l.text.trim().length > 0
    && !unsafeText(l.text)
    && Number.isFinite(l.startSec) && Number.isFinite(l.endSec));
  const zeroQuotaNote =
    'TTS ears harness: zero extra STT calls — verified from the existing eyes/ears transcriptLines; no reserve borrowed.';
  return verifyTtsRenderAgainstPlan({
    artefact: input.artefact,
    plan: input.plan,
    transcript: lines.length
      ? {
          engine: input.sttEngine,
          segments: lines.map((l) => ({ startSec: l.startSec, endSec: l.endSec, text: l.text, sttEngine: l.sttEngine })),
          acousticSegments: input.acousticSegments,
        }
      : null,
    earsUnavailableReason:
      input.earsUnavailableReason ??
      (lines.length ? undefined : 'Eyes/ears stage produced no transcript lines this run.'),
    quotaDisclosure: input.quotaDisclosure
      ? `${zeroQuotaNote} ${input.quotaDisclosure}`
      : zeroQuotaNote,
  });
}
