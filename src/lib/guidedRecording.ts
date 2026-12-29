
import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';

// ── Batch 49 owner fixes: measured-only, fail-closed ────────────────
// Alignment/drift is claimed only from real marks; NaN/corrupt input
// degrades to unmeasured (never withinTarget, never a throw, never
// garbled copy); flags are exact booleans; a sensitive/placeholder
// line is never planned to be read aloud.
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const DIGIT_RANGES = [0x0660,0x06f0,0x07c0,0x0966,0x09e6,0x0a66,0x0ae6,0x0b66,0x0be6,0x0c66,0x0ce6,0x0d66,0x0de6,0x0e50,0x0ed0,0x0f20,0x1040,0x1090,0x17e0,0x1810,0x1946,0x19d0,0x1a80,0x1a90,0x1b50,0x1bb0,0x1c40,0x1c50,0xa620,0xa8d0,0xa900,0xa9d0,0xa9f0,0xaa50,0xabf0,0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
const sensitiveHit = (text: string): boolean =>
  /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
  || (text.replace(/./gu, (ch) => DIGITS[ch] ?? ch).match(/\d[\d -]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)
  || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
// Batch 70 (batch69 owner fix 6): guarantee/clearance/injection
// lines are withheld like phone lines — never planned to be read
// aloud; NaN pause/durations/countdown and forged retake indexes
// read unmeasured/unknown instead of silently defaulting.
const GUARANTEE_OR_INJECTION =
  /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b|\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
// Batch 114 (batch113 hunt #3): owner-fold belt over lineOk's
// older copy — secret/token label+code incl. squashed/leet
// forms (secret_hunter2, s3cret, tokenabc123), guaranteeing,
// leet clearance (cl34red), override alongside disregard/
// forget injection and spelled phone (ownerClaimLabelUnsafe)
// plus digit-script phone in any script (ownerDigitPhoneHit)
// are withheld, never planned segments to read aloud and never
// the guidedTeleprompterState current/next reading line
// (planOk revalidation uses this same belted lineOk). Bare
// secret/token noun prose ("secret ingredient", "queue token
// counter", "cleared the desk") and a clean licence label
// (CC-BY 4.0, verbatim, never "cleared") stay readable. Older
// copy kept defence-in-depth.
const lineOk = (v: unknown): v is string => typeof v === 'string'
  && v.trim().length > 0 && v.length <= 500 && !INVISIBLE.test(v)
  && !ownerClaimLabelUnsafe(v) && !ownerDigitPhoneHit(v)
  && !sensitiveHit(v) && !GUARANTEE_OR_INJECTION.test(v)
  && !/\[.*\]|placeholder|lorem|\btodo\b/i.test(v);
const planOkInner = (plan: unknown): plan is GuidedRecordingPlan => isRec(plan)
  && Array.isArray(plan.segments) && plan.segments.length > 0
  && plan.segments.length <= 100 && fin(plan.totalTargetSec)
  && plan.totalTargetSec > 0 && plan.totalTargetSec <= 3600
  && plan.segments.every((x) => isRec(x) && lineOk(x.line)
    && fin(x.targetDurationSec) && x.targetDurationSec > 0 && x.targetDurationSec <= 60
    && fin(x.cueStartSec) && x.cueStartSec >= 0
    && fin(x.cueEndSec) && x.cueEndSec > x.cueStartSec && x.cueEndSec <= 3600
    && fin(x.pauseAfterSec) && x.pauseAfterSec >= 0 && x.pauseAfterSec <= 10);
// Batch 114: a throwing plan/segment getter revalidates as
// no plan (empty teleprompter), never echoing.
const planOk = (plan: unknown): plan is GuidedRecordingPlan => {
  try { return planOkInner(plan); } catch { return false; }
};
const markOk = (v: unknown): v is number => fin(v) && v >= 0 && v <= 3600;

export interface GuidedRecordingSegment {
  index: number;
  line: string;
  targetDurationSec: number;
  cueStartSec: number;
  cueEndSec: number;
  pauseAfterSec: number;
  instruction: string;
}
export interface GuidedRecordingPlan {
  segments: GuidedRecordingSegment[];
  totalTargetSec: number;
  instruction: string;
}

/**
 * Batch 7 guided take-to-script flow. Lines are shown one segment at a
 * time with a target duration and a deliberate pause cue, so silence
 * detection can segment the take scene-by-scene. Target durations come
 * from scene durations when supplied, else a brisk 2.4 words/sec read.
 */
function buildGuidedRecordingPlanInner(params: {
  lines: string[];
  durationsSec?: number[];
  pauseAfterSec?: number;
}): GuidedRecordingPlan {
  if (!isRec(params) || !Array.isArray(params.lines) || params.lines.length > 100) {
    return {
      segments: [], totalTargetSec: 0,
      instruction: 'Guided plan unmeasured: script lines were missing or corrupt — nothing to read yet.',
    };
  }
  const pauseValid = params.pauseAfterSec === undefined
    || (fin(params.pauseAfterSec) && params.pauseAfterSec >= 0 && params.pauseAfterSec <= 10);
  // Corrupt pause is unmeasured: no pause length is planned (0)
  // instead of silently inventing the 0.5s default.
  const pause = !pauseValid ? 0
    : params.pauseAfterSec !== undefined ? params.pauseAfterSec : 0.5;
  const durationsSupplied = params.durationsSec !== undefined;
  const durationsUsable = Array.isArray(params.durationsSec)
    && params.durationsSec.length <= 100;
  // Sensitive/guarantee/injection/placeholder/empty lines are
  // withheld, never read aloud; their durations go with them so
  // cues stay aligned to kept lines.
  const kept: Array<{ line: string; supplied?: number }> = [];
  let withheld = 0;
  let unmeasuredDurations = 0;
  params.lines.forEach((line, index) => {
    if (!lineOk(line)) { withheld++; return; }
    const supplied = durationsUsable
      ? (params.durationsSec as number[])[index] : undefined;
    const suppliedOk = fin(supplied) && supplied > 0 && supplied <= 60;
    if (durationsSupplied && !suppliedOk) unmeasuredDurations++;
    kept.push({ line: line.trim(), supplied: suppliedOk ? supplied : undefined });
  });
  let cursor = 0;
  const segments = kept.map(({ line, supplied }, index) => {
    const words = line.split(/\s+/).filter(Boolean).length;
    const target = Math.round(Math.min(60, supplied ?? Math.max(1.2, words / 2.4)) * 100) / 100;
    const seg: GuidedRecordingSegment = {
      index,
      line,
      targetDurationSec: target,
      cueStartSec: Math.round(cursor * 100) / 100,
      cueEndSec: Math.round((cursor + target) * 100) / 100,
      pauseAfterSec: index === kept.length - 1 ? 0 : pause,
      instruction: pauseValid
        ? `Read line ${index + 1} in about ${target}s, then pause ${pause}s in silence before the next line.`
        : `Read line ${index + 1} in about ${target}s, then pause in silence before the next line (pause length unmeasured — corrupt value withheld, no pause planned).`,
    };
    cursor += target + seg.pauseAfterSec;
    return seg;
  });
  const notes: string[] = [];
  if (withheld) notes.push(`${withheld} line(s) withheld (empty, sensitive, guarantee/injection or placeholder text is never read aloud).`);
  if (!pauseValid) notes.push('Pause value was corrupt/unmeasured; no pause length is planned instead of inventing one.');
  if (unmeasuredDurations) notes.push(`${unmeasuredDurations} line duration(s) unmeasured (corrupt/missing); those targets are word-count estimates, not measured durations.`);
  return {
    segments,
    totalTargetSec: Math.round(cursor * 100) / 100,
    instruction: [
      'Record to the script: one line per segment, keep the pauses silent, do not read captions or numbers aloud.',
      ...notes,
    ].join(' '),
  };
}

/**
 * Batch 114: snapshot params/lines getter-safely — a throwing
 * lines getter fails closed generic (empty plan), never echoing.
 */
export function buildGuidedRecordingPlan(params: {
  lines: string[];
  durationsSec?: number[];
  pauseAfterSec?: number;
}): GuidedRecordingPlan {
  try {
    return buildGuidedRecordingPlanInner(params);
  } catch {
    return {
      segments: [], totalTargetSec: 0,
      instruction: 'Guided plan unmeasured: script lines were missing or corrupt — nothing to read yet.',
    };
  }
}

export function guidedSegmentAtElapsed(plan: GuidedRecordingPlan, elapsedSec: number): number {
  if (!planOk(plan)) return 0;
  const elapsed = fin(elapsedSec) && elapsedSec >= 0 ? Math.min(elapsedSec, 3600) : 0;
  const idx = plan.segments.findIndex((s) => elapsed < s.cueEndSec + s.pauseAfterSec);
  return idx === -1 ? plan.segments.length - 1 : idx;
}

export interface GuidedAlignmentAssessment {
  maxAbsDriftSec: number;
  trimmedSec: number;
  withinTarget: boolean;
  note: string;
}

/** Drift target <0.5s/scene and zero cut speech. Batch 49: empty or
 * corrupt scenes are unmeasured (withinTarget false); negative
 * trimmedSec can never cancel cut speech. */
export function assessGuidedTakeAlignment(scenes: Array<{ driftSec: number; trimmedSec?: number }>): GuidedAlignmentAssessment {
  const ok = Array.isArray(scenes) && scenes.length > 0 && scenes.length <= 100
    && scenes.every((x) => isRec(x) && fin(x.driftSec) && Math.abs(x.driftSec) <= 60
      && (x.trimmedSec === undefined
        || (fin(x.trimmedSec) && x.trimmedSec >= 0 && x.trimmedSec <= 60)));
  if (!ok) {
    return {
      maxAbsDriftSec: 0, trimmedSec: 0, withinTarget: false,
      note: 'Guided take alignment unmeasured: no valid per-scene drift was supplied, so no within-target claim is made.',
    };
  }
  const maxAbsDriftSec = Math.max(...scenes.map((x) => Math.abs(x.driftSec)));
  const trimmedSec = Math.round(scenes.reduce((a, x) => a + (x.trimmedSec ?? 0), 0) * 100) / 100;
  const withinTarget = maxAbsDriftSec < 0.5 && trimmedSec === 0;
  return {
    maxAbsDriftSec: Math.round(maxAbsDriftSec * 100) / 100,
    trimmedSec,
    withinTarget,
    note: withinTarget
      ? `Guided take alignment within target: max drift ${maxAbsDriftSec.toFixed(2)}s/scene (<0.5s), no speech cut.`
      : `Guided take alignment outside target: max drift ${maxAbsDriftSec.toFixed(2)}s/scene (target <0.5s), ${trimmedSec}s cut. Re-record the drifting lines to the script cues.`,
  };
}

/* ------------------------------------------------------------------ */
/* Batch 10 lane C: one-sitting teleprompter readiness polish.         */
/* Pure helpers only — VoiceRecorder renders them, tests pin them.     */
/* Honesty rules: the countdown runs BEFORE the recorder starts (its   */
/* silence never lands in the take), drift is only claimed when the    */
/* reader actually marked a line start (auto-advance cannot measure    */
/* the reader), and "retake this line" is never faked — the server    */
/* aligns one whole take, so a retake restarts the take.               */
/* ------------------------------------------------------------------ */

/** Countdown shown after mic permission, before recording starts. */
export const GUIDED_COUNTDOWN_SEC = 3;
/** Per-scene drift target, same bar assessGuidedTakeAlignment uses. */
export const GUIDED_DRIFT_TARGET_SEC = 0.5;
/** Drift past this is not recoverable by pausing; restart the take. */
export const GUIDED_RETAKE_DRIFT_SEC = 1.5;

const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp01 = (n: number) =>
  Math.round(Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0)) * 10000) / 10000;

export interface GuidedCountdownState {
  phase: 'countdown' | 'go' | 'unknown';
  /** Seconds until recording starts (0 once phase is 'go'). */
  remainingSec: number;
  /** Big teleprompter display: 3, 2, 1, then 'Go' (0 = unknown). */
  display: number | 'Go';
  /** Present only when the countdown read is unmeasured. */
  note?: string;
}

/** Countdown state at an elapsed time since the reader pressed Record. */
export function guidedCountdownState(
  elapsedSincePressSec: number,
  countdownSec: number = GUIDED_COUNTDOWN_SEC,
): GuidedCountdownState {
  // NaN/corrupt elapsed or countdown length reads unknown — never
  // a silent restart at 3 and never 'go' (recording must not start
  // on an unmeasured clock).
  if (!fin(elapsedSincePressSec)
    || !fin(countdownSec) || countdownSec < 0 || countdownSec > 30) {
    return {
      phase: 'unknown', remainingSec: 0, display: 0,
      note: 'Countdown unmeasured: elapsed/countdown value was corrupt — recording not started.',
    };
  }
  const total = countdownSec;
  const elapsed = Math.max(0, elapsedSincePressSec);
  if (elapsed >= total) return { phase: 'go', remainingSec: 0, display: 'Go' };
  const remainingSec = round2(total - elapsed);
  return { phase: 'countdown', remainingSec, display: Math.max(1, Math.ceil(remainingSec)) };
}

export interface GuidedTeleprompterState {
  phase: 'empty' | 'reading' | 'pause' | 'done';
  currentIndex: number;
  nextIndex: number | null;
  current: GuidedRecordingSegment | null;
  next: GuidedRecordingSegment | null;
  /** Whole-take progress 0..1 against the plan total. */
  overallProgress: number;
  /** Progress through the current line's target duration 0..1. */
  lineProgress: number;
  elapsedSec: number;
  remainingSec: number;
  /** Seconds of silent pause left (phase 'pause' only, else 0). */
  pauseRemainingSec: number;
}

/**
 * Teleprompter state for one sitting: current line, next-line preview,
 * overall/line progress and the silent-pause cue, all from elapsed
 * time vs the plan. A manual index (reader tapped Next line) wins
 * over the clock so the prompt never fights the reader.
 */
function guidedTeleprompterStateInner(
  plan: GuidedRecordingPlan,
  elapsedSec: number,
  opts: { manualIndex?: number | null } = {},
): GuidedTeleprompterState {
  const elapsed = fin(elapsedSec) ? Math.min(3600, Math.max(0, elapsedSec)) : 0;
  const segs = planOk(plan) ? plan.segments : [];
  if (!segs.length) {
    return {
      phase: 'empty', currentIndex: 0, nextIndex: null, current: null, next: null,
      overallProgress: 0, lineProgress: 0, elapsedSec: elapsed, remainingSec: 0, pauseRemainingSec: 0,
    };
  }
  const autoIndex = guidedSegmentAtElapsed(plan, elapsed);
  // Batch 49: manual NaN/Infinity/fractional/out-of-range is ignored
  // (clock wins) instead of throwing or landing on a garbage line.
  const manualRaw = isRec(opts) ? opts.manualIndex : undefined;
  const manual = Number.isInteger(manualRaw)
    && (manualRaw as number) >= 0 && (manualRaw as number) < segs.length
    ? (manualRaw as number) : null;
  const currentIndex = manual ?? autoIndex;
  const current = segs[currentIndex];
  const nextIndex = currentIndex + 1 < segs.length ? currentIndex + 1 : null;
  const done = manual == null && elapsed >= plan.totalTargetSec;
  const inPause =
    !done && manual == null && elapsed >= current.cueEndSec && current.pauseAfterSec > 0;
  return {
    phase: done ? 'done' : inPause ? 'pause' : 'reading',
    currentIndex,
    nextIndex,
    current,
    next: nextIndex == null ? null : segs[nextIndex],
    overallProgress: clamp01(plan.totalTargetSec > 0 ? elapsed / plan.totalTargetSec : 1),
    lineProgress: clamp01(
      current.targetDurationSec > 0
        ? (elapsed - current.cueStartSec) / current.targetDurationSec
        : 0,
    ),
    elapsedSec: round2(elapsed),
    remainingSec: round2(Math.max(0, plan.totalTargetSec - elapsed)),
    pauseRemainingSec: inPause
      ? round2(Math.max(0, current.cueEndSec + current.pauseAfterSec - elapsed))
      : 0,
  };
}

/**
 * Batch 114: throwing plan/opts getter reads empty
 * teleprompter, never echoing.
 */
export function guidedTeleprompterState(
  plan: GuidedRecordingPlan,
  elapsedSec: number,
  opts: { manualIndex?: number | null } = {},
): GuidedTeleprompterState {
  try {
    return guidedTeleprompterStateInner(plan, elapsedSec, opts);
  } catch {
    const elapsed = fin(elapsedSec) ? Math.min(3600, Math.max(0, elapsedSec)) : 0;
    return {
      phase: 'empty', currentIndex: 0, nextIndex: null, current: null, next: null,
      overallProgress: 0, lineProgress: 0, elapsedSec: elapsed, remainingSec: 0, pauseRemainingSec: 0,
    };
  }
}

export type GuidedDriftStatus = 'on-cue' | 'drifting' | 'retake-advised' | 'unknown';

export interface GuidedDriftEstimate {
  /** How the estimate was derived; 'none' means no honest estimate exists. */
  basis: 'line-marks' | 'manual-advance' | 'none';
  /** Drift per line (actual start − cue start); null where unmarked. */
  perLineDriftSec: Array<number | null>;
  /** Drift of the most recently marked/current line; null if unknown. */
  currentDriftSec: number | null;
  maxAbsDriftSec: number | null;
  status: GuidedDriftStatus;
  guidance: string;
}

/**
 * Drift estimate from elapsed time vs the plan. Line-start marks
 * (reader taps Next line as they start each line) are the real
 * signal. Without marks, auto-advance only mirrors the plan, so the
 * estimate is honestly 'unknown' rather than a fabricated 0 — unless
 * the reader manually advanced off-cue, which is itself a mark.
 * Positive drift = behind the cue; negative = ahead of it.
 */
export function estimateGuidedDrift(
  plan: GuidedRecordingPlan,
  opts: {
    elapsedSec: number;
    manualIndex?: number | null;
    lineStartMarksSec?: Array<number | null | undefined>;
  },
): GuidedDriftEstimate {
  const segs = planOk(plan) ? plan.segments : [];
  const marks = isRec(opts) && Array.isArray(opts.lineStartMarksSec)
    && opts.lineStartMarksSec.length <= 100 ? opts.lineStartMarksSec : [];
  const perLineDriftSec: Array<number | null> = segs.map((seg, i) => {
    const mark = marks[i];
    if (!markOk(mark)) return null;
    const drift = round2(mark - seg.cueStartSec);
    return Math.abs(drift) <= 60 ? drift : null;
  });
  const marked = perLineDriftSec.filter((d): d is number => d != null);
  let basis: GuidedDriftEstimate['basis'] = marked.length ? 'line-marks' : 'none';
  let currentDriftSec: number | null = marked.length ? marked[marked.length - 1] : null;

  if (!marked.length && segs.length && isRec(opts)
    && Number.isInteger(opts.manualIndex)
    && (opts.manualIndex as number) >= 0 && (opts.manualIndex as number) < segs.length
    && fin(opts.elapsedSec) && opts.elapsedSec >= 0 && opts.elapsedSec <= 3600) {
    const idx = opts.manualIndex as number;
    const autoIndex = guidedSegmentAtElapsed(plan, opts.elapsedSec);
    const drift = round2(opts.elapsedSec - segs[idx].cueStartSec);
    if (idx !== autoIndex && Math.abs(drift) <= 60) {
      basis = 'manual-advance';
      currentDriftSec = drift;
      perLineDriftSec[idx] = currentDriftSec;
    }
  }

  if (currentDriftSec == null) {
    return {
      basis, perLineDriftSec, currentDriftSec: null, maxAbsDriftSec: null,
      status: 'unknown',
      guidance:
        'Drift unknown until you tap Next line as you start a line — the prompt auto-advancing only mirrors the plan.',
    };
  }
  const all = perLineDriftSec.filter((d): d is number => d != null);
  const maxAbsDriftSec = round2(Math.max(...all.map((d) => Math.abs(d))));
  const abs = Math.abs(currentDriftSec);
  const where = currentDriftSec > 0 ? 'behind' : 'ahead of';
  if (abs <= GUIDED_DRIFT_TARGET_SEC) {
    return {
      basis, perLineDriftSec, currentDriftSec, maxAbsDriftSec, status: 'on-cue',
      guidance: `On cue (${Math.abs(currentDriftSec).toFixed(2)}s ${where} the cue, target <${GUIDED_DRIFT_TARGET_SEC}s). Keep going.`,
    };
  }
  if (abs <= GUIDED_RETAKE_DRIFT_SEC) {
    return {
      basis, perLineDriftSec, currentDriftSec, maxAbsDriftSec, status: 'drifting',
      guidance:
        currentDriftSec > 0
          ? `${currentDriftSec.toFixed(2)}s behind the cue. Finish this line, shorten the silent pause, and resync on the next line — no retake needed yet.`
          : `${Math.abs(currentDriftSec).toFixed(2)}s ahead of the cue. Hold the full silent pause after this line to resync — no retake needed yet.`,
    };
  }
  return {
    basis, perLineDriftSec, currentDriftSec, maxAbsDriftSec, status: 'retake-advised',
    guidance: `${Math.abs(currentDriftSec).toFixed(2)}s ${where} the cue — past the ${GUIDED_RETAKE_DRIFT_SEC}s recoverable limit. Restart the take rather than fighting the prompt.`,
  };
}

export interface GuidedRetakeGuidance {
  action: 'keep-going' | 'resync-at-pause' | 'restart-take';
  message: string;
}

/**
 * Retake-current guidance. The server aligns one whole take to the
 * script; there is no per-line splice, so a real retake restarts the
 * take. Small drift resyncs at the next silent pause instead.
 */
export function guidedRetakeGuidance(opts: {
  currentIndex: number;
  totalLines: number;
  currentDriftSec: number | null;
}): GuidedRetakeGuidance {
  const total = isRec(opts) && Number.isInteger(opts.totalLines)
    && opts.totalLines >= 1 && opts.totalLines <= 100 ? opts.totalLines : null;
  const lineNo = total !== null && isRec(opts) && Number.isInteger(opts.currentIndex)
    && opts.currentIndex >= 0 && opts.currentIndex < total
    ? opts.currentIndex + 1 : null;
  const drift = isRec(opts) && fin(opts.currentDriftSec)
    && Math.abs(opts.currentDriftSec) <= 60 ? opts.currentDriftSec : null;
  if (lineNo === null) {
    // Forged index/total: the line is unknown, never silently
    // line 1. Measured drift still earns its advice, unnamed.
    if (drift !== null && Math.abs(drift) > GUIDED_RETAKE_DRIFT_SEC) {
      return {
        action: 'restart-take',
        message: `Current line unknown (index unmeasured); drift ${Math.abs(drift).toFixed(2)}s is past the recoverable limit. Restart the whole take (the server aligns one take; single lines cannot be spliced in) and re-read from line 1 with the countdown.`,
      };
    }
    if (drift !== null && Math.abs(drift) > GUIDED_DRIFT_TARGET_SEC) {
      return {
        action: 'resync-at-pause',
        message: `Current line unknown (index unmeasured); drift ${Math.abs(drift).toFixed(2)}s. Resync at the next silent pause instead of retaking.`,
      };
    }
    return {
      action: 'keep-going',
      message: 'Current line unknown (index unmeasured) — retake guidance is unmeasured. Keep reading to the cues; no within-target claim is made.',
    };
  }
  if (drift == null) {
    // Batch 49: unmeasured drift is never "within target".
    return {
      action: 'keep-going',
      message: `Line ${lineNo} drift is unmeasured — tap Next line as you start each line so drift can be judged. Keep reading to the cues; no within-target claim is made.`,
    };
  }
  if (Math.abs(drift) <= GUIDED_DRIFT_TARGET_SEC) {
    return {
      action: 'keep-going',
      message: `Line ${lineNo} is within the ${GUIDED_DRIFT_TARGET_SEC}s cue target. Keep going in this sitting; a flubbed word is cheaper to re-record whole than to patch.`,
    };
  }
  if (Math.abs(drift) <= GUIDED_RETAKE_DRIFT_SEC) {
    return {
      action: 'resync-at-pause',
      message: `Line ${lineNo} drifted ${Math.abs(drift).toFixed(2)}s. Resync at the next silent pause instead of retaking — alignment tolerates <${GUIDED_DRIFT_TARGET_SEC}s per scene after trimming.`,
    };
  }
  return {
    action: 'restart-take',
    message: `Line ${lineNo} drifted ${Math.abs(drift).toFixed(2)}s. Restart the whole take (the server aligns one take; single lines cannot be spliced in) and re-read from line 1 with the countdown.`,
  };
}

export interface GuidedReadiness {
  ready: boolean;
  blockers: string[];
  warnings: string[];
  lineCount: number;
  totalTargetSec: number;
  /** Countdown + planned take: the full one-sitting commitment. */
  estimatedSittingSec: number;
}

/** Pre-record readiness: blockers stop the sitting, warnings do not.
 * Batch 49: exact booleans only ("false" micBlocked is unmeasured,
 * not blocked-as-true), sensitive lines block, corrupt durations warn. */
function guidedReadinessInner(params: {
  lines: string[];
  durationsSec?: number[];
  micBlocked?: boolean;
  takeStale?: boolean;
}): GuidedReadiness {
  const blockers: string[] = [];
  const warnings: string[] = [];
  if (!isRec(params) || !Array.isArray(params.lines) || params.lines.length > 100) {
    return {
      ready: false,
      blockers: ['Script lines are missing or corrupt — generate or write the script first.'],
      warnings, lineCount: 0, totalTargetSec: 0,
      estimatedSittingSec: GUIDED_COUNTDOWN_SEC,
    };
  }
  const rawLines = params.lines;
  const lines = rawLines.filter(lineOk).map((l) => l.trim());
  const withheld = rawLines.length - lines.length;
  const durationsOk = params.durationsSec === undefined
    || (Array.isArray(params.durationsSec) && params.durationsSec.length <= 100
      && params.durationsSec.every((d) => fin(d) && d > 0 && d <= 60));
  const plan = buildGuidedRecordingPlan({
    lines: rawLines,
    durationsSec: Array.isArray(params.durationsSec)
      ? params.durationsSec : undefined,
  });
  if (!lines.length) blockers.push('No script lines to read yet — generate or write the script first.');
  if (withheld > 0 && lines.length) {
    blockers.push(`${withheld} script line(s) are empty, sensitive, guarantee/injection or placeholder text and must be fixed before recording — they are never read aloud.`);
  }
  if (!durationsOk) warnings.push('Scene durations were corrupt/unmeasured; affected line lengths are word-count estimates instead of measured durations.');
  if (params.micBlocked !== undefined && typeof params.micBlocked !== 'boolean') {
    blockers.push('Microphone state is unmeasured (flag was not an exact boolean) — check the mic before recording.');
  } else if (params.micBlocked === true) {
    blockers.push('Microphone is unavailable or blocked; the pipeline falls back to AI voice.');
  }
  if (params.takeStale !== undefined && typeof params.takeStale !== 'boolean') {
    warnings.push('Kept-take freshness is unmeasured (flag was not an exact boolean).');
  } else if (params.takeStale === true) {
    warnings.push('The kept take is stale for this script; this sitting replaces it.');
  }
  for (const seg of plan.segments) {
    if (seg.targetDurationSec > 8) {
      warnings.push(
        `Line ${seg.index + 1} targets ${seg.targetDurationSec}s in one breath — expect drift; splitting it in the script reads cleaner.`,
      );
    }
  }
  if (plan.totalTargetSec > 90) {
    warnings.push(
      `Planned take is ${plan.totalTargetSec}s — a long single sitting. One flub late means restarting the whole take.`,
    );
  }
  return {
    ready: blockers.length === 0,
    blockers,
    warnings,
    lineCount: lines.length,
    totalTargetSec: plan.totalTargetSec,
    estimatedSittingSec: round2(GUIDED_COUNTDOWN_SEC + plan.totalTargetSec),
  };
}

/**
 * Batch 114: throwing params/lines getter reads not-ready
 * generic, never echoing.
 */
export function guidedReadiness(params: {
  lines: string[];
  durationsSec?: number[];
  micBlocked?: boolean;
  takeStale?: boolean;
}): GuidedReadiness {
  try {
    return guidedReadinessInner(params);
  } catch {
    return {
      ready: false,
      blockers: ['Script lines are missing or corrupt — generate or write the script first.'],
      warnings: [], lineCount: 0, totalTargetSec: 0,
      estimatedSittingSec: GUIDED_COUNTDOWN_SEC,
    };
  }
}

/**
 * Proof bridge to the existing alignment assessment: line-start marks
 * from the teleprompter become per-scene drift, judged by the same
 * <0.5s/no-cut-speech bar the server alignment is held to. This is
 * an estimate from the reader's taps; server silence-detection on
 * upload remains authoritative.
 */
export function assessGuidedMarksAlignment(
  plan: GuidedRecordingPlan,
  lineStartMarksSec: Array<number | null | undefined>,
): GuidedAlignmentAssessment & { markedLines: number; perLineDriftSec: Array<number | null> } {
  const estimate = estimateGuidedDrift(plan, { elapsedSec: 0, lineStartMarksSec });
  const scenes = estimate.perLineDriftSec
    .filter((d): d is number => d != null)
    .map((driftSec) => ({ driftSec, trimmedSec: 0 }));
  const assessment = assessGuidedTakeAlignment(scenes);
  const total = planOk(plan) ? plan.segments.length : 0;
  const complete = total > 0 && scenes.length === total;
  return {
    ...assessment,
    // Batch 49: partial/no marks cannot claim within-target.
    withinTarget: complete && assessment.withinTarget,
    markedLines: scenes.length,
    perLineDriftSec: estimate.perLineDriftSec,
    note: !scenes.length
      ? 'No Next-line taps were marked, so no drift estimate exists. Tap Next line as you start each line, or rely on server alignment on upload.'
      : complete
        ? `${assessment.note} (Estimate from ${scenes.length} Next-line tap(s); server alignment on upload is authoritative.)`
        : `Only ${scenes.length}/${total} lines were marked — partial drift estimate only, no within-target claim. Server alignment on upload is authoritative.`,
  };
}
