/**
 * Deterministic sound-plan quality floor (batch 13C, 14 Dec 2026).
 *
 * Live evidence: B10 judge sound 7 with a licence-recorded piano bed
 * (94 BPM, ducked 0.08 under voice); B11-live judge sound 6 with NO
 * BGM at all — the 45s sourcing cap was exhausted by two timed-out
 * downloads and the reel shipped voice-only (judge: "no music to
 * anchor the mood"). Internal fundamentals sound fell 7 -> 4 for the
 * same reason. That is a real regression with a mechanical cause,
 * not judge variance; bgmSourcing now bounds per-attempt downloads
 * and the pipeline reuses an already-licensed workspace track before
 * accepting silence.
 *
 * This audit is the floor that makes the next regression visible in
 * the run record instead of only in the judge score: BGM presence,
 * measured BPM against the mood band (half/double-time equivalence,
 * ±10 BPM tolerance — the same read bgmSourcing's mood fit uses),
 * ducking gain under voice, and a sound cue on every scene. It is
 * disclosure only: it never changes the judge, the fundamentals
 * score, or any gate, and it never invents a BPM/SFX claim — absent
 * evidence is reported as absent. Rendered SFX do not exist in the
 * pipeline today (sfxArc is plan text), so SFX presence is reported
 * honestly as plan-only, never credited as heard audio.
 *
 * Batch 45 owner fix (batch44 item 3): restrictive licence notes
 * read through licenceRules (+do-not-sell) fail agency and
 * unspecified use, garbage mood fails, exact booleans, null
 * degrades, counts/windows bounded, mood bands frozen.
 *
 * Batch 29 source fix (batch28 defect 3): corrupt inputs fail
 * closed. NaN/non-integer scene/cue/SFX counts, cues exceeding
 * scenes, NaN/out-of-range BPM, gains outside (0,1] (a renderGain
 * of 2 stacked under a small envelope previously passed while
 * clipping outside voice windows), voice windows outside the reel,
 * and NaN/out-of-range ramp all fail — never pass, never print
 * "ramp NaNms", never inflate coverage past the reel.
 */
import {
  MUSIC_EFFECTIVE_DUCK_GAIN_RANGE,
  MUSIC_EFFECTIVE_DUCK_TARGET_GAIN,
} from './mediaSourcing';
import { classifyLicenceNote } from './licenceRules';
import { hasClearanceClaim, hasGuaranteeClaim, hasInjectionText } from './proofCard';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

// Batch 45 owner fix (batch44 item 3): restrictive licence notes
// are read through licenceRules (plus do-not-sell), never a local
// regex that missed expired/all-rights-reserved/personal-only/ND;
// unspecified licence use never defaults a restrictive note to a
// pass; garbage mood fails; exact booleans; null/corrupt degrades;
// counts/windows bounded; mood-band table frozen. The licence
// note is carried verbatim and licenceCleared stays false.
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const DIGIT_RANGES = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0e50, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
function sensitiveHit(text: string): boolean {
  const normalized = text.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalized.match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    // Batch 117 owner fix (batch116 hunt #3): belt with the
    // ownerTextFold/proofCard screen — secret/token label+code
    // incl. squashed/leet forms (no colon/equals needed) and
    // spelled phone, which previously rode verbatim as the BGM
    // licence note; guaranteeing/cl34red/injection/digit-script
    // phone belted again as defence in depth over the proofCard
    // claim screen and the digit fold above. Bare secret/token
    // noun prose and clean licence labels (CC-BY 4.0) pass and
    // stay verbatim, never cleared.
    || ownerSecretTokenLabelHit(text) || ownerSpelledPhoneHit(text)
    || ownerDigitPhoneHit(text) || ownerGuaranteeClaimHit(text)
    || ownerInjectionClaimHit(text) || ownerClearanceClaimHit(text);
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const DO_NOT_SELL =
  /\b(do not sell|not for sale|no sale|do not resell|not for resale)\b/i;

export interface SoundPlanAuditInput {
  hasBgm: boolean;
  /** Measured BPM of the attached track; null/undefined = unmeasured. */
  bpm?: number | null;
  /** Recipe mood the bed was sourced for (calm/punchy/serious/playful). */
  mood?: string;
  hasVoice: boolean;
  /** Music gain relative to voice (computeMusicDuckingGain). */
  duckGain?: number;
  /**
   * Batch 22B: arrange envelope factor inside voice windows. When
   * supplied, ducking is judged on the STACKED effective gain
   * (envelope x duckGain), not volumeRatio alone. Absent = legacy
   * read (disclosed in the note as envelope-unknown).
   */
  arrangeEnvelopeGain?: number | null;
  voiceWindows?: ReadonlyArray<{ startSec: number; endSec: number }> | null;
  reelDurationSec?: number | null;
  sceneCount: number;
  /** Scenes carrying a non-empty soundCue. */
  soundCueCount: number;
  /**
   * Batch 34: false = cue coverage unmeasured (soundCueCount is a
   * placeholder and is ignored; coverage disclosed as unmeasured,
   * never assumed complete and never faked as 0 scenes).
   */
  soundCueCoverageMeasured?: boolean;
  /** Planned sound beats (brainPlan.soundPlan.sfxArc length). */
  sfxArcCount?: number;
  /**
   * Batch 34 licence honesty: the BGM licence note exactly as
   * recorded for the attached track. Carried verbatim into the
   * audit result; this audit NEVER clears rights — a PASS here is
   * a sound-plan floor read, not a licence clearance. Absent =
   * rights unknown, disclosed as not cleared.
   */
  bgmLicenceNote?: string | null;
  /**
   * Intended use the licence is read against. Restrictive/unknown
   * notes fail the floor for 'agency' use; for 'personal' (or
   * unspecified) use they are disclosed as not cleared.
   */
  bgmLicenceUse?: 'agency' | 'personal';
}

/** Mood tempo bands — mirror server/bgmAnalysis MOOD_TEMPO_BANDS. */
export const SOUND_PLAN_MOOD_BPM_BANDS: Readonly<
  Record<string, readonly [number, number]>> = Object.freeze({
  calm: Object.freeze([50, 90] as const),
  punchy: Object.freeze([100, 140] as const),
  serious: Object.freeze([70, 110] as const),
  playful: Object.freeze([90, 130] as const),
});

/** BPM within this distance of the mood band still counts as matched. */
export const SOUND_PLAN_BPM_TOLERANCE = 10;
/** Ducked bed under voice must sit in this gain window (~5–10%). */
export const SOUND_PLAN_DUCK_GAIN_RANGE: readonly [number, number] =
  Object.freeze([...MUSIC_EFFECTIVE_DUCK_GAIN_RANGE] as [number, number]);
/** Effective-under-voice target the batch-23B envelope derivation aims at.
 * Floor 0.05 / ceiling 0.10 unchanged: the fix derives the envelope to
 * land inside the range, it does not move the goalposts. */
export const SOUND_PLAN_DUCK_TARGET_GAIN = MUSIC_EFFECTIVE_DUCK_TARGET_GAIN;

export interface SoundPlanAudit {
  /** True when every floor check that can be measured passes. */
  pass: boolean;
  issues: string[];
  /** One-line disclosure for generationRepairs / run record. */
  note: string;
  /**
   * BGM licence note carried verbatim from the input (outer
   * whitespace trimmed only), null when none was supplied.
   * Never relabelled, upgraded, or treated as cleared.
   */
  licenceNote: string | null;
  /** Always false: this audit does not clear music rights. */
  licenceCleared: false;
}

/* ------------------------------------------------------------------ */
/* Batch 22B: planned-ducking measurement                              */
/*                                                                    */
/* Gap: the audit read only musicTrack.volumeRatio (render gain      */
/* 0.08) and called ducking "in range", but the arranged bed ALSO    */
/* carries a pre-ducked envelope (pipeline duckGain 0.35 inside      */
/* voice windows, server/bgmArranger). The two stack: effective      */
/* gain under voice = 0.35 x 0.08 = 0.028 (~-31 dB), below the       */
/* 0.05 floor — the bed can vanish under speech while the audit      */
/* reported a pass. This measures the PLANNED stack (depth, timing   */
/* coverage) from the sound plan; it does not hear the mix: actual   */
/* bed-vs-voice loudness/LUFS and sidechain behaviour stay           */
/* unmeasured and are disclosed as such.                             */
/* Batch 23B fix: pipeline derives envelope from render gain        */
/* (0.07 / 0.08 = 0.875, resolveArrangeDuckEnvelopeGain in          */
/* mediaSourcing) so the real stack lands at 0.07 and passes here;  */
/* a forced 0.35 x 0.08 = 0.028 stack still fails. Range unchanged. */
/* ------------------------------------------------------------------ */

export interface DuckingPlanInput {
  hasBgm: boolean;
  hasVoice: boolean;
  /** Render-side flat music gain (musicTrack.volumeRatio). */
  renderGain?: number | null;
  /**
   * Arrange-side envelope factor inside voice windows
   * (bgmArranger duckGain). Undefined/null = envelope unknown
   * (arrange may have failed to raw track, or not recorded) —
   * effective depth is then unmeasured, never assumed 1.
   * Pass 1 explicitly only when no envelope was applied.
   */
  arrangeEnvelopeGain?: number | null;
  /** Voice activity windows the envelope ducks inside. */
  voiceWindows?: ReadonlyArray<{ startSec: number; endSec: number }> | null;
  reelDurationSec?: number | null;
  /** Envelope ramp (bgmArranger: 80ms). */
  rampMs?: number;
}

export interface DuckingPlanAudit {
  measured: boolean;
  /** renderGain x envelope, inside voice windows. Null = unmeasured. */
  effectiveGainUnderVoice: number | null;
  /** renderGain outside voice windows. Null = unmeasured. */
  effectiveGainOutsideVoice: number | null;
  /** Depth under voice in dB relative to unity voice (negative). */
  depthDbUnderVoice: number | null;
  /** Effective-under-voice target (batch 23B derivation aim). */
  targetEffectiveGain: number;
  /** Envelope dip alone (inside vs outside), dB. */
  envelopeDipDb: number | null;
  /** Share of reel duration inside voice windows, 0..1. */
  voiceWindowCoverageShare: number | null;
  verdict: 'pass' | 'fail' | 'unmeasured' | 'not_applicable';
  issues: string[];
  disclosure: string;
}

const gainToDb = (gain: number) => Math.round(20 * Math.log10(gain) * 10) / 10;

/** Disclosed planning ranges (batch28): plausible tempo, envelope ramp. */
export const SOUND_PLAN_BPM_PLAUSIBLE_RANGE: readonly [number, number] =
  Object.freeze([20, 300] as const);
export const DUCKING_RAMP_MAX_MS = 1000;

/** A supplied gain must sit in (0,1]: above unity boosts/clips. */
function gainIssue(value: number | null | undefined, label: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1) {
    return `${label} ${String(value)} outside (0,1] — a gain above unity boosts/clips and stacked-gain arithmetic must not hide it`;
  }
  return null;
}

/**
 * Voice windows must be finite, ordered, and inside the reel.
 * Windows without a usable reel duration cannot be verified inside
 * anything, so they fail rather than inflating coverage.
 */
function voiceWindowIssues(
  windows: ReadonlyArray<{ startSec: number; endSec: number }> | null | undefined,
  reelDurationSec: number | null | undefined,
): string[] {
  const issues: string[] = [];
  const reelValid = typeof reelDurationSec === 'number'
    && Number.isFinite(reelDurationSec) && reelDurationSec > 0;
  if (reelDurationSec !== undefined && reelDurationSec !== null && !reelValid) {
    issues.push(`reelDurationSec ${String(reelDurationSec)} is not finite positive`);
  }
  if (windows === undefined || windows === null) return issues;
  if (!Array.isArray(windows)) {
    issues.push('voiceWindows is not an array');
    return issues;
  }
  if (windows.length > 500) {
    issues.push('voiceWindows is over the 500-window bound — coverage unmeasured, never unbounded');
    return issues;
  }
  windows.forEach((w, i) => {
    if (!w || !Number.isFinite(w.startSec) || !Number.isFinite(w.endSec)
      || w.startSec < 0 || w.endSec <= w.startSec) {
      issues.push(`voice window ${i + 1} (${String(w?.startSec)}–${String(w?.endSec)}s) is not a finite ordered window inside the reel`);
    } else if (reelValid && w.endSec > (reelDurationSec as number)) {
      issues.push(`voice window ${w.startSec}–${w.endSec}s ends past the ${reelDurationSec}s reel — coverage share would be inflated`);
    }
  });
  if (windows.length > 0 && !reelValid && reelDurationSec == null) {
    issues.push('voice windows supplied without a reel duration — cannot verify they sit inside the reel');
  }
  return issues;
}

function auditDuckingPlanInner(input: DuckingPlanInput): DuckingPlanAudit {
  if (!isRec(input)) {
    return {
      measured: false,
      effectiveGainUnderVoice: null,
      effectiveGainOutsideVoice: null,
      depthDbUnderVoice: null,
      targetEffectiveGain: SOUND_PLAN_DUCK_TARGET_GAIN,
      envelopeDipDb: null,
      voiceWindowCoverageShare: null,
      verdict: 'fail',
      issues: ['ducking plan input is missing/corrupt — ducking unmeasured, never a throw or a pass'],
      disclosure:
        'planned ducking FAIL: input missing/corrupt. No ducking pass is claimed.',
    };
  }
  const unmeasured = (reason: string): DuckingPlanAudit => ({
    measured: false,
    effectiveGainUnderVoice: null,
    effectiveGainOutsideVoice: null,
    depthDbUnderVoice: null,
    targetEffectiveGain: SOUND_PLAN_DUCK_TARGET_GAIN,
    envelopeDipDb: null,
    voiceWindowCoverageShare: null,
    verdict: 'unmeasured',
    issues: [reason],
    disclosure:
      `planned ducking UNMEASURED: ${reason}. ` +
      'Actual bed-vs-voice loudness/LUFS is not measured dry either; no ducking pass is claimed.',
  });
  // Corrupt supplied values fail closed even when ducking would
  // otherwise be not-applicable; absent values stay unmeasured/NA.
  const corrupt: string[] = [];
  if (typeof input.hasBgm !== 'boolean' || typeof input.hasVoice !== 'boolean') {
    corrupt.push('hasBgm/hasVoice must be booleans — voice/bed presence is not assumed');
  }
  const rampValid = input.rampMs === undefined
    || (Number.isFinite(input.rampMs) && input.rampMs >= 0 && input.rampMs <= DUCKING_RAMP_MAX_MS);
  if (!rampValid) {
    corrupt.push(`rampMs ${String(input.rampMs)} outside 0–${DUCKING_RAMP_MAX_MS}ms (disclosed planning range)`);
  }
  const windowIssues = voiceWindowIssues(input.voiceWindows, input.reelDurationSec);
  corrupt.push(...windowIssues);
  const renderGainIssue = gainIssue(input.renderGain, 'renderGain');
  const envelopeGainIssue = gainIssue(input.arrangeEnvelopeGain, 'arrangeEnvelopeGain');
  // Gains above unity are still measured below so the ceiling breach
  // is named too; non-finite/non-positive gains cannot be measured.
  const unmeasurableGain = [input.renderGain, input.arrangeEnvelopeGain]
    .some((g) => g !== undefined && g !== null
      && (typeof g !== 'number' || !Number.isFinite(g) || g <= 0));
  if (unmeasurableGain) {
    if (renderGainIssue) corrupt.push(renderGainIssue);
    if (envelopeGainIssue) corrupt.push(envelopeGainIssue);
  }
  if (corrupt.length && (unmeasurableGain || !input.hasBgm || !input.hasVoice
    || typeof input.hasBgm !== 'boolean' || typeof input.hasVoice !== 'boolean')) {
    return {
      measured: false,
      effectiveGainUnderVoice: null,
      effectiveGainOutsideVoice: null,
      depthDbUnderVoice: null,
      targetEffectiveGain: SOUND_PLAN_DUCK_TARGET_GAIN,
      envelopeDipDb: null,
      voiceWindowCoverageShare: null,
      verdict: 'fail',
      issues: corrupt,
      disclosure:
        `planned ducking FAIL: corrupt plan values (${corrupt.join('; ')}). ` +
        'No ducking pass is claimed from corrupt gains/windows/ramp.',
    };
  }
  if (!input.hasBgm || !input.hasVoice) {
    return {
      measured: false,
      effectiveGainUnderVoice: null,
      effectiveGainOutsideVoice: null,
      depthDbUnderVoice: null,
      targetEffectiveGain: SOUND_PLAN_DUCK_TARGET_GAIN,
      envelopeDipDb: null,
      voiceWindowCoverageShare: null,
      verdict: 'not_applicable',
      issues: [],
      disclosure: !input.hasBgm
        ? 'no BGM bed — ducking not applicable'
        : 'no voice — bed plays solo, ducking not applicable',
    };
  }
  if (corrupt.length && (typeof input.renderGain !== 'number'
    || typeof input.arrangeEnvelopeGain !== 'number')) {
    // Corrupt windows/ramp fail even when depth itself is unmeasured.
    return {
      measured: false,
      effectiveGainUnderVoice: null,
      effectiveGainOutsideVoice: null,
      depthDbUnderVoice: null,
      targetEffectiveGain: SOUND_PLAN_DUCK_TARGET_GAIN,
      envelopeDipDb: null,
      voiceWindowCoverageShare: null,
      verdict: 'fail',
      issues: corrupt,
      disclosure:
        `planned ducking FAIL: corrupt plan values (${corrupt.join('; ')}); ` +
        'depth also unmeasured. No ducking pass is claimed.',
    };
  }
  const render = input.renderGain;
  if (typeof render !== 'number') {
    return unmeasured('render music gain (volumeRatio) not recorded');
  }
  const envelope = input.arrangeEnvelopeGain;
  if (typeof envelope !== 'number') {
    return unmeasured(
      `render gain ${render} recorded but arrange envelope factor unknown — ` +
        'the two stack (effective = envelope x render), so depth under voice cannot be read from volumeRatio alone'
    );
  }
  const effectiveUnder = Math.round(render * envelope * 10000) / 10000;
  const [lo, hi] = SOUND_PLAN_DUCK_GAIN_RANGE;
  const issues: string[] = [...corrupt];
  if (renderGainIssue) issues.push(renderGainIssue);
  if (envelopeGainIssue) issues.push(envelopeGainIssue);
  if (effectiveUnder < lo) {
    issues.push(
      `effective ducking gain ${effectiveUnder} under voice (envelope ${envelope} x render ${render}, ${gainToDb(effectiveUnder)} dB) below the ${lo} floor — stacked ducking can make the bed vanish under speech`
    );
  } else if (effectiveUnder > hi) {
    issues.push(
      `effective ducking gain ${effectiveUnder} under voice (envelope ${envelope} x render ${render}, ${gainToDb(effectiveUnder)} dB) above the ${hi} ceiling — bed may bury speech`
    );
  }
  // Timing coverage: merged voice windows over reel duration. Only
  // computed from windows verified inside the reel — corrupt windows
  // already failed above and must not inflate the share.
  let coverage: number | null = null;
  const windows = windowIssues.length
    ? []
    : [...(input.voiceWindows ?? [])].sort((a, b) => a.startSec - b.startSec);
  if (windows.length && typeof input.reelDurationSec === 'number' && input.reelDurationSec > 0) {
    let covered = 0;
    let cursor = -Infinity;
    for (const w of windows) {
      const start = Math.max(w.startSec, cursor);
      if (w.endSec > start) covered += w.endSec - start;
      cursor = Math.max(cursor, w.endSec);
    }
    coverage = Math.round(Math.min(1, covered / input.reelDurationSec) * 1000) / 1000;
    if (coverage < 0.5) {
      issues.push(
        `voice windows cover only ${Math.round(coverage * 100)}% of the reel — envelope ducking timing misses most speech (windows are scene-granular, not word-level)`
      );
    }
  }
  const rampMs = rampValid ? (input.rampMs ?? 80) : null;
  return {
    measured: true,
    effectiveGainUnderVoice: effectiveUnder,
    effectiveGainOutsideVoice: render,
    depthDbUnderVoice: gainToDb(effectiveUnder),
    targetEffectiveGain: SOUND_PLAN_DUCK_TARGET_GAIN,
    envelopeDipDb: envelope === 1 ? 0 : gainToDb(envelope),
    voiceWindowCoverageShare: coverage,
    verdict: issues.length ? 'fail' : 'pass',
    issues,
    disclosure:
      `planned ducking measured from sound plan: effective gain ${effectiveUnder} under voice ` +
      `(${gainToDb(effectiveUnder)} dB; envelope ${envelope} x render ${render}, target ${SOUND_PLAN_DUCK_TARGET_GAIN}), ` +
      `${render} outside voice, envelope dip ${envelope === 1 ? 0 : gainToDb(envelope)} dB, ` +
      `ramp ${rampMs === null ? `invalid (${String(input.rampMs)}ms supplied)` : `${rampMs}ms`}, voice-window coverage ${coverage === null ? 'unmeasured (no valid windows/duration recorded)' : `${Math.round(coverage * 100)}% of reel (scene-granular windows)`}. ` +
      'Unmeasured: actual bed-vs-voice loudness/LUFS, sidechain behaviour (none used), perceived balance — plan arithmetic only, not heard audio.',
  };
}

/**
 * Batch 117: getter-safe entry — a throwing input/window getter
 * (or a value whose stringification throws) fails closed
 * generic, never throws echoing.
 */
export function auditDuckingPlan(input: DuckingPlanInput): DuckingPlanAudit {
  try {
    return auditDuckingPlanInner(input);
  } catch {
    return {
      measured: false,
      effectiveGainUnderVoice: null,
      effectiveGainOutsideVoice: null,
      depthDbUnderVoice: null,
      targetEffectiveGain: SOUND_PLAN_DUCK_TARGET_GAIN,
      envelopeDipDb: null,
      voiceWindowCoverageShare: null,
      verdict: 'fail',
      issues: ['ducking plan input is unreadable/corrupt — ducking unmeasured, never a throw or a pass'],
      disclosure:
        'planned ducking FAIL: input unreadable/corrupt. No ducking pass is claimed.',
    };
  }
}

function auditSoundPlanInner(input: SoundPlanAuditInput): SoundPlanAudit {
  if (!isRec(input)) {
    return {
      pass: false,
      issues: ['sound plan input is missing/corrupt — floor unmeasured, never a throw or a pass'],
      note: 'Sound-plan floor FAIL: input missing/corrupt; music rights unknown, NOT cleared.',
      licenceNote: null,
      licenceCleared: false,
    };
  }
  const issues: string[] = [];
  const facts: string[] = [];

  // Fail closed on corrupt counts/gains/windows (batch28 defect 3):
  // NaN comparisons are false, so validate explicitly before any
  // floor check can pass. When the stacked-ducking audit runs it
  // owns gain/window issues; validating here too would double-report.
  const delegatesDucking = input.hasBgm === true && input.hasVoice === true
    && input.arrangeEnvelopeGain !== undefined;
  if (typeof input.hasBgm !== 'boolean' || typeof input.hasVoice !== 'boolean') {
    issues.push('hasBgm/hasVoice must be booleans — voice/bed presence is not assumed');
  }
  if (input.soundCueCoverageMeasured !== undefined
    && typeof input.soundCueCoverageMeasured !== 'boolean') {
    issues.push('soundCueCoverageMeasured must be an exact boolean — "yes" never measures cue coverage');
  }
  const cueCountSupplied = input.soundCueCoverageMeasured !== false
    && typeof input.soundCueCoverageMeasured !== 'string'
    && input.soundCueCount !== undefined && input.soundCueCount !== null;
  const countsValid = Number.isInteger(input.sceneCount) && input.sceneCount >= 0
    && (!cueCountSupplied
      || (Number.isInteger(input.soundCueCount) && (input.soundCueCount as number) >= 0));
  if (!Number.isInteger(input.sceneCount) || input.sceneCount < 0
    || input.sceneCount > 1000) {
    issues.push('sceneCount is corrupt/oversize — cue coverage cannot be read from corrupt counts');
  } else if (input.sceneCount === 0) {
    // Batch 34 source fix: the floor previously PASSed an empty reel
    // (0 scenes, unmeasured BPM, 999 planned SFX). No scenes = no
    // reel to pass; fail closed instead of passing by vacuity.
    issues.push('sceneCount 0 — empty reel, sound floor unmeasured, not passed');
  }
  if (cueCountSupplied
    && (!Number.isInteger(input.soundCueCount) || (input.soundCueCount as number) < 0)) {
    issues.push('soundCueCount is not a non-negative integer');
  }
  if (countsValid && cueCountSupplied && (input.soundCueCount as number) > input.sceneCount) {
    issues.push(`sound cues ${input.soundCueCount} exceed scenes ${input.sceneCount} — count is corrupt, not extra coverage`);
  }
  const sfxValid = input.sfxArcCount === undefined
    || (Number.isInteger(input.sfxArcCount) && input.sfxArcCount >= 0
      && input.sfxArcCount <= 1000);
  if (!sfxValid) {
    issues.push('sfxArcCount is corrupt/oversize — no SFX credited');
  }
  if (!delegatesDucking) {
    const duckIssue = gainIssue(input.duckGain, 'duckGain');
    if (duckIssue) issues.push(duckIssue);
    const envelopeIssue = gainIssue(input.arrangeEnvelopeGain, 'arrangeEnvelopeGain');
    if (envelopeIssue) issues.push(envelopeIssue);
    issues.push(...voiceWindowIssues(input.voiceWindows, input.reelDurationSec));
  }

  // Garbage mood never passes without a band check; a measured BPM
  // with no mood is an unmeasured tempo match, not a pass.
  const moodKnown = typeof input.mood === 'string'
    && Object.prototype.hasOwnProperty.call(SOUND_PLAN_MOOD_BPM_BANDS, input.mood);
  if (input.mood !== undefined && !moodKnown) {
    issues.push('mood is unknown/corrupt — tempo band unmeasured, never passed without a band');
  } else if (input.mood === undefined && input.hasBgm === true
    && typeof input.bpm === 'number' && Number.isFinite(input.bpm)) {
    facts.push('mood not supplied — tempo band unmeasured, BPM match not claimed');
  }

  // Licence honesty (batch 34 + batch 45): carry the note verbatim
  // (full text in licenceNote, never truncated into clearance),
  // never clear rights. Restrictive/unrecognised notes — read
  // through licenceRules classifyLicenceNote plus do-not-sell —
  // fail agency AND unspecified use; personal use is disclosed
  // with attestation. Sensitive/invisible/oversize notes are
  // refused and withheld, never echoed.
  const rawNote = typeof input.bgmLicenceNote === 'string'
    ? input.bgmLicenceNote.trim() : '';
  const noteCorrupt = input.bgmLicenceNote !== undefined
    && input.bgmLicenceNote !== null
    && (typeof input.bgmLicenceNote !== 'string' || rawNote.length > 2000
      || INVISIBLE.test(rawNote) || sensitiveHit(rawNote));
  // Batch 61 (batch60 hunt #7): a guarantee/clearance/injection
  // licence note is a claim, not licence evidence — it fails the
  // floor for EVERY use (clearance-only notes passed personal use
  // before) and is withheld, never echoed in issues/note/licenceNote.
  const noteClaim = !!rawNote && !noteCorrupt
    && (hasGuaranteeClaim(rawNote) || hasClearanceClaim(rawNote)
      || hasInjectionText(rawNote));
  const licenceNote = rawNote && !noteCorrupt && !noteClaim ? rawNote : null;
  if (noteCorrupt) {
    issues.push('bgmLicenceNote is corrupt/invisible/sensitive/oversize — withheld, licence state untrusted, rights NOT cleared');
  }
  if (noteClaim) {
    issues.push('bgmLicenceNote carries a guarantee/clearance claim — withheld, not licence evidence, floor fails for agency and personal use alike, rights NOT cleared');
  }
  if (input.bgmLicenceUse !== undefined
    && input.bgmLicenceUse !== 'agency' && input.bgmLicenceUse !== 'personal') {
    issues.push('bgmLicenceUse is not agency/personal — licence read is corrupt, rights NOT cleared');
  }
  if (input.hasBgm === true) {
    if (!licenceNote && !noteCorrupt && !noteClaim) {
      if (input.bgmLicenceUse === 'agency') {
        issues.push('no BGM licence note supplied for agency use — music rights unknown, agency floor blocked, NOT cleared');
      } else {
        facts.push('no BGM licence note supplied — music rights unknown, NOT cleared by this audit');
      }
    } else if (licenceNote) {
      const embedded = licenceNote.length <= 160
        ? licenceNote.replace(/[\r\n"]+/g, ' ').replace(/\s+/g, ' ').trim()
        : 'licence note on record verbatim in the licenceNote field';
      const classification = classifyLicenceNote(licenceNote);
      const restrictive = classification.state === 'restrictive'
        || classification.state === 'unrecognised'
        || classification.state === 'missing'
        || DO_NOT_SELL.test(licenceNote);
      if (restrictive && input.bgmLicenceUse !== 'personal') {
        issues.push(
          `BGM licence note "${embedded}" is restrictive/unknown (${classification.reasons.join('; ') || 'do-not-sell restriction'}) — ${input.bgmLicenceUse === 'agency' ? 'agency' : 'unspecified'} use blocked until cleared (note carried verbatim, never relabelled, rights NOT cleared)`
        );
      } else if (restrictive) {
        facts.push(
          `BGM licence note "${embedded}" is restrictive/unknown — rights NOT cleared; personal use only with attestation`
        );
      } else {
        facts.push(
          `BGM licence carried verbatim ("${embedded}") — this audit does not clear rights`
        );
      }
    }
  }

  if (input.hasBgm !== true) {
    issues.push(
      'no BGM attached — reel carries voice/captions only (B11-live sound regression shape); ' +
        'reuse of an already-licensed workspace track should have been tried before silence'
    );
  } else {
    facts.push('BGM attached');
    const band = moodKnown ? SOUND_PLAN_MOOD_BPM_BANDS[input.mood as string] : undefined;
    if (input.bpm !== undefined && input.bpm !== null
      && (typeof input.bpm !== 'number' || !Number.isFinite(input.bpm)
        || input.bpm < SOUND_PLAN_BPM_PLAUSIBLE_RANGE[0]
        || input.bpm > SOUND_PLAN_BPM_PLAUSIBLE_RANGE[1])) {
      issues.push(
        `bpm ${String(input.bpm)} outside the disclosed plausible ${SOUND_PLAN_BPM_PLAUSIBLE_RANGE[0]}–${SOUND_PLAN_BPM_PLAUSIBLE_RANGE[1]} BPM range — corrupt measurement, not unmeasured`
      );
    } else if (typeof input.bpm === 'number') {
      if (band) {
        const matched = [input.bpm, input.bpm / 2, input.bpm * 2].some(
          (v) =>
            v >= band[0] - SOUND_PLAN_BPM_TOLERANCE &&
            v <= band[1] + SOUND_PLAN_BPM_TOLERANCE
        );
        if (matched) {
          facts.push(
            `measured ${input.bpm} BPM inside/near ${input.mood} band ${band[0]}–${band[1]} (±${SOUND_PLAN_BPM_TOLERANCE}, half/double-time counts)`
          );
        } else {
          issues.push(
            `measured ${input.bpm} BPM outside ${input.mood} band ${band[0]}–${band[1]} ` +
              `(±${SOUND_PLAN_BPM_TOLERANCE} tolerance, half/double-time checked) — bed tempo fights the mood`
          );
        }
      } else {
        facts.push(`measured ${input.bpm} BPM (mood band unmeasured — see issues)`);
      }
    } else {
      facts.push('BPM unmeasured — tempo match not claimed');
    }
    if (input.hasVoice === true) {
      const [lo, hi] = SOUND_PLAN_DUCK_GAIN_RANGE;
      if (input.arrangeEnvelopeGain !== undefined) {
        // Batch 22B stacked read: envelope x render gain.
        const ducking = auditDuckingPlan({
          hasBgm: true,
          hasVoice: true,
          renderGain: input.duckGain,
          arrangeEnvelopeGain: input.arrangeEnvelopeGain,
          voiceWindows: input.voiceWindows,
          reelDurationSec: input.reelDurationSec,
        });
        facts.push(ducking.disclosure);
        issues.push(...ducking.issues);
      } else if (gainIssue(input.duckGain, 'duckGain')) {
        // Already reported above; do not also claim a range read.
      } else if (typeof input.duckGain === 'number' && input.duckGain >= lo && input.duckGain <= hi) {
        facts.push(
          `ducked under voice at render gain ${input.duckGain} (arrange envelope unknown — stacked effective depth unmeasured, batch 22B)`
        );
      } else {
        issues.push(
          `ducking gain ${input.duckGain ?? 'unset'} outside ${lo}–${hi} under voice — bed may bury or vanish under speech`
        );
      }
    }
  }

  if (countsValid && input.sceneCount > 0) {
    if (!cueCountSupplied) {
      facts.push('sound-cue coverage unmeasured (no cue count supplied) — not assumed complete');
    } else if ((input.soundCueCount as number) <= input.sceneCount) {
      if ((input.soundCueCount as number) < input.sceneCount) {
        issues.push(
          `sound cues on ${input.soundCueCount}/${input.sceneCount} scenes — every scene must carry its sound cue`
        );
      } else {
        facts.push(`sound cues on ${input.soundCueCount}/${input.sceneCount} scenes`);
      }
    }
  }

  // Honest SFX read: the arc is plan text; no SFX are rendered today.
  facts.push(
    !sfxValid
      ? 'SFX arc count corrupt — no SFX credited'
      : input.sfxArcCount
        ? `SFX arc planned (${input.sfxArcCount} beats, plan text only — no rendered SFX credited)`
        : 'no SFX arc planned (no rendered SFX credited)'
  );

  const pass = issues.length === 0;
  return {
    pass,
    issues,
    note:
      `Sound-plan floor ${pass ? 'PASS' : 'FAIL'}: ${facts.join('; ')}` +
      (issues.length ? `. Issues: ${issues.join('; ')}.` : '.'),
    licenceNote,
    licenceCleared: false,
  };
}

/**
 * Batch 117: getter-safe entry — a throwing input getter (e.g.
 * bgmLicenceNote) fails the floor generic, never throws
 * echoing; licenceCleared stays false.
 */
export function auditSoundPlan(input: SoundPlanAuditInput): SoundPlanAudit {
  try {
    return auditSoundPlanInner(input);
  } catch {
    return {
      pass: false,
      issues: ['sound plan input is unreadable/corrupt — floor unmeasured, never a throw or a pass'],
      note: 'Sound-plan floor FAIL: input unreadable/corrupt; music rights unknown, NOT cleared.',
      licenceNote: null,
      licenceCleared: false,
    };
  }
}
