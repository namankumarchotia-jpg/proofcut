/**
 * Batch 14 lane C: failure-mode floors + first-3-seconds system audit.
 *
 * Why: the target is an AVERAGE of 8–9/10, and an average dies on
 * catastrophic runs, not on mediocre ones. Trajectory so far
 * (IMPLEMENTATION_RAPID_LIST.md, n=1 per run): 3.7 -> ... -> 5.8
 * (B9/B10) -> 6.2 (B11/B12 live) -> B13 no live score (quota). The
 * known catastrophic shapes are mechanical, not creative:
 * - no BGM: B11/B12-live shipped voice-only (two BGM downloads timed
 *   out inside the 45s cap), judge sound 7 -> 6, fundamentals 7 -> 4.
 * - download timeouts: two B11 attempts JOB_TIMEOUT 600s, no draft,
 *   no score at all — the worst possible "run" for an average.
 * - no premise credit: weak premise clip (relevance 0.6 presenter)
 *   accepted scene 1, hook stayed 3; batch 13 raised the partial
 *   floor to 0.65 so that shape now rejects to the next candidate.
 * - creator 0/6 every live run; originality 2 (B9/B10) -> 4 only
 *   when proof/premise evidence landed (B11/B12).
 * - stance 3/5 live twice (floor 80% missed, disclosed).
 * - quota exhausted: B13 built with no live score; repairs compete
 *   for the generation cap.
 * - hook 3 across B9–B12 despite stake machinery — masked channels.
 *
 * This module is the floor layer under all of that. It does not
 * judge quality and never changes a judge score, a gate, or the
 * human approval requirement (auto-publish stays OFF). It answers
 * three deterministic questions from a run record:
 * 1. auditFailureFloor — does this run meet the minimum viable reel
 *    guarantees, and for each failure what is the EXACT fallback?
 * 2. FAILURE_FALLBACK_LADDER — for each known failure mode, what is
 *    the designed honest fallback, what sub-score floor does the
 *    n=1 trajectory suggest it holds (labelled estimate), and what
 *    disclosure text ships with it?
 * 3. auditFirstThreeSeconds — a 0–10 AUDIT PROXY (not a judge score,
 *    not a retention prediction) for the opening system: triple
 *    stake, pattern interrupt by 3s, cover-grid safety, sound-off
 *    legibility, motion in scene 1. Additive binary checks, so
 *    fixing a check can never lower the proxy (monotonic by
 *    construction, pinned by test).
 *
 * Alignment, not duplication (imports are cycle-free: none of these
 * modules import this one):
 * - Scene-1 stake is judged by firstSecondStake.auditFirstSecondStake
 *   (batch 12/13) — the same strict per-channel read, hook card
 *   passing only when the card itself carries stake.
 * - BGM presence/ducking evidence reuses soundPlanAudit.auditSoundPlan
 *   (batch 13C); this floor adds the disclosed-silence-by-design path
 *   and a severity + fallback action per failure.
 * - Cover-grid safety reuses brainRules.coverGridCropViolations
 *   (band rows 480–1640 on 1080x1920) and sound-off geometry reuses
 *   brainRules.safeZoneViolations; caption reading rate mirrors
 *   brainRules.captionReadabilityAudit (~0.3s/word, <=12 words).
 * - Loudness band mirrors serverRender: export -14..-16 LUFS ±0.5.
 * - Stance floor 80% mirrors the live stance gate (3/5 missed it).
 *
 * Honesty rules, same as the rest of the engine: absent evidence is
 * reported as absent (an unmeasured loudness or missing cover
 * geometry FAILS its check with a "measure/supply it" fix — it is
 * never assumed good); no fallback invents a figure, a clip, a
 * licence, a creator take, or a score; every sub-score number in
 * the ladder is labelled an n=1 estimate from the trajectory, not
 * a promise.
 */
import { auditFirstSecondStake } from './firstSecondStake';
import { auditSoundPlan } from './soundPlanAudit';
import { coverGridCropViolations, safeZoneViolations } from './brainRules';
import {
  detectNicheStake,
  getNicheProfile,
  resolveNicheId,
  type NicheId,
} from './nicheGenerality';
import { buildHookCardPlan, hookStakeFigure, type HookCardPlan } from './hookVisualMatch';

import { CLEARANCE_CLAIM_SOURCE } from './proofCard';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

// Batch 54 owner fix (batch53 hunt #4): floor bands/ladder/weights
// were runtime-mutable and audit/enforce threw on forged run/audit
// shapes (a forged {floorMet:true} audit could read as met).
// Bands, ladder and weights are deep-frozen; every entry point is
// null-safe and fail-closed — forged/incomplete/inconsistent input
// reads floor-not-met / approval-blocked, never met, and unsafe
// text is withheld instead of echoed in evidence. Judge and the
// human approval gate are untouched.
// Batch 90 (batch89 hunt #1): control chars, leet guarantee,
// spelled-out and every-script digit phones join the screen.
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\u{E0000}-\u{E007F}]/u;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b|gu[a4]r[a4]ntee[ds]?\b/i;
const SPELLED_PHONE = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
// Batch 61: unified onto proofCard CLEARANCE_CLAIM_SOURCE (single source).
const CLEARANCE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
const DIGIT_RANGES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136, 0x111d0, 0x112f0,
  0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730, 0x118e0, 0x11950, 0x11c50,
  0x11d50, 0x11da0, 0x11f50, 0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
const normalizeDigits = (s: string) =>
  s.normalize('NFKC').replace(/./gu, (ch) => DIGITS[ch] ?? ch);
function sensitiveHit(text: string): boolean {
  const folded = normalizeDigits(text)
    .replace(/\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/g, ' ');
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED_PHONE.test(text)
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(folded);
}
/** Plausible measurement bands (mirror exportManifest loudness). */
const plausibleLufs = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= -70 && v <= 0;
const plausibleTruePeak = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= -70 && v <= 3;
/** Sane clock: not before 2020, not beyond a 5-minute skew. */
const saneClockMs = (ms: number): boolean =>
  Number.isFinite(ms) && ms >= Date.UTC(2020, 0, 1)
  && ms <= Date.now() + 5 * 60_000;
// Batch 118 owner fix (batch117 hunt #3): hook screen
// belted with the ownerTextFold/proofCard screen —
// secret/token label+code incl. squashed/leet forms
// without needing a colon/equals (secret_hunter2, s3cret,
// tokenabc123), guaranteeing, leet clearance (cl34red),
// disregard/forget/override injection, spelled phone and
// digit-script phone — so such hook text withholds generic
// in auditFailureFloor/auditHookScene1Binding instead of
// being carried verbatim as the fallback hook-card
// hookText. Bare secret/token noun prose passes; floorMet
// and the approval gate are untouched.
const unsafeText = (text: string): boolean =>
  INVISIBLE.test(text) || INJECTION.test(text) || GUARANTEE.test(text)
  || CLEARANCE.test(text) || sensitiveHit(text)
  || ownerSecretTokenLabelHit(text) || ownerSpelledPhoneHit(text)
  || ownerDigitPhoneHit(text) || ownerGuaranteeClaimHit(text)
  || ownerInjectionClaimHit(text) || ownerClearanceClaimHit(text);

function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    for (const child of Object.values(v as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(v);
  }
  return v;
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const safeFloorText = (v: unknown): string =>
  typeof v === 'string' && v.length <= 8000 && !unsafeText(v) ? v : '';

// ---------------------------------------------------------------------------
// Shared vocabulary
// ---------------------------------------------------------------------------

export type FloorSeverity = 'catastrophic' | 'major' | 'minor';

export type FailureModeId =
  | 'no_bgm'
  | 'no_premise'
  | 'no_creator'
  | 'no_quota'
  | 'download_timeout'
  | 'no_buyer_detail';

export type FloorVisualKind =
  | 'creator'
  | 'premise'
  | 'proof'
  | 'stock'
  | 'text_card'
  | 'hook_card'
  | 'placeholder'
  | 'pure_black'
  | 'unknown';

export interface FloorScene {
  durationSec: number;
  visualKind: FloorVisualKind;
  /** Burned-in caption text for this scene; null/empty = none. */
  caption?: string | null;
  hasMotion?: boolean;
  /** Measured mean luminance 0..1; null/undefined = unmeasured. */
  meanLuminance?: number | null;
}

export interface FloorScene1 {
  voiceoverLine: string;
  onScreenCaption: string;
  visualDescription: string;
  visualKind?: FloorVisualKind;
  /** Buyer-verbatim stake line on the hook card, when scene 1 is one. */
  hookCardText?: string;
}

// ---------------------------------------------------------------------------
// 1. Minimum viable reel guarantee audit
// ---------------------------------------------------------------------------

export type FloorGuaranteeId =
  | 'audible_bed_or_disclosed_silence'
  | 'scene1_stake_visual_or_hook_card'
  | 'captions_present'
  | 'no_pure_black_long_scenes'
  | 'stance_disclosed'
  | 'duration_band'
  | 'loudness_band';

export interface FloorRunRecord {
  /** Format shape id, e.g. 'verdict_5', 'tight_words', 'classic_terse'. */
  shape?: string;
  /** Niche id/label for the hook binding stake grammar (batch 15C). */
  niche?: string | null;
  topic?: string | null;
  buyerDetail?: string | null;
  hook: string;
  scene1: FloorScene1;
  scenes: FloorScene[];
  bgm: {
    present: boolean;
    /** Silence was a deliberate design choice for this reel. */
    silenceByDesign?: boolean;
    /** That silence-by-design was disclosed in the run record. */
    silenceDisclosed?: boolean;
    bpm?: number | null;
    mood?: string;
    /** Music gain under voice (soundPlanAudit window 0.05–0.10). */
    duckGain?: number;
    hasVoice?: boolean;
  };
  /** Stance read: verdict lines out of total content lines. */
  stance: {
    verdictLines: number;
    totalLines: number;
    /** Below-floor stance was disclosed in the run record. */
    disclosed?: boolean;
  };
  durationSec: number;
  /** Integrated loudness value; null/undefined = unmeasured. */
  loudnessLufs?: number | null;
  /**
   * Batch 17: provenance of loudnessLufs. Only 'measured' can pass
   * the loudness guarantee — an estimate (audioLoudness.estimatedLufs)
   * or an unlabelled number is not a measurement and fails honestly
   * instead of masquerading as one (the pipeline passed the estimate
   * as measured before).
   */
  loudnessSource?: 'measured' | 'estimated' | 'unknown';
  /**
   * Batch 18A: measured true peak (dBTP) from the same export
   * measurement as loudnessLufs. Known TP above the -1 dBTP ceiling
   * fails the loudness guarantee even when LUFS is in band; absent
   * TP is disclosed in evidence, never assumed under the ceiling.
   */
  measuredTruePeakDb?: number | null;
  /** Scenes carrying a sound cue, when the run record tracks it. */
  soundCueCount?: number;
}

export interface FloorGuaranteeRead {
  id: FloorGuaranteeId;
  pass: boolean;
  /** Severity IF this guarantee fails; 'none' when it passes. */
  severity: FloorSeverity | 'none';
  evidence: string;
  /** Exact fallback action when failing; empty when passing. */
  fallbackAction: string;
  /** Ladder entry that owns this failure, when one does. */
  failureModeId: FailureModeId | null;
}

export interface FailureFloorAudit {
  /** True only when every guarantee passes. */
  floorMet: boolean;
  guarantees: FloorGuaranteeRead[];
  failing: FloorGuaranteeId[];
  catastrophic: FloorGuaranteeId[];
  /**
   * Advisory only — human approval remains the gate either way.
   * 'apply_fallback_before_approval' when any catastrophic guarantee
   * fails; 'disclose_and_fallback_recommended' for lesser failures.
   */
  recommendation:
    | 'floor_met'
    | 'disclose_and_fallback_recommended'
    | 'apply_fallback_before_approval';
  /** Hook scene-1 binding audit (batch 15C). */
  binding: HookBindingAudit;
  /** One-line disclosure for the run record / generationRepairs. */
  note: string;
  label: string;
}

const FLOOR_LABEL =
  'Deterministic minimum-viable-reel floor audit (batch 14C) — guarantees and fallbacks only; not a quality judge, not a retention prediction. Human approval remains the gate, auto-publish OFF.';

/** Stance floor from the live gate: 3/5 = 0.6 missed it twice. */
export const FLOOR_STANCE_RATIO = 0.8;
/** A pure-black (or near-black) scene longer than this is a hole. */
export const FLOOR_PURE_BLACK_MAX_SEC = 1.5;
export const FLOOR_NEAR_BLACK_LUMINANCE = 0.02;
/** Export loudness band: -14..-16 LUFS ±0.5 (serverRender). */
export const FLOOR_LOUDNESS_BAND_LUFS: readonly [number, number] = Object.freeze([-16.5, -13.5] as const);
/** True-peak ceiling for the export mix (serverRender QA). */
export const FLOOR_TRUE_PEAK_CEILING_DBTP = -1;

/**
 * Working duration bands per shape (seconds). Live tight_words /
 * verdict_5 runs landed 17–18s; bands are deliberately wide — this
 * floor catches runaway/truncated renders, it does not pace the
 * edit (cadence audits own that). Callers may override per run.
 */
export const FLOOR_DURATION_BANDS_SEC: Record<string, readonly [number, number]> = deepFreeze({
  verdict_5: [10, 30],
  tight_words: [10, 30],
  long_scenes: [12, 35],
  classic_terse: [10, 35],
  two_tier: [10, 35],
  explainer: [15, 60],
  story: [15, 60],
  default: [10, 45],
});

const FLOOR_VISUAL_KINDS = new Set([
  'creator', 'premise', 'proof', 'stock', 'text_card', 'hook_card',
  'placeholder', 'pure_black', 'unknown',
]);

/**
 * Batch 54: coerce a forged/partial run record into a shape the audit
 * can read without throwing. Every default is the failing one
 * (no BGM, no scenes, invalid stance/duration, unsafe text withheld),
 * so corrupt input can only fail the floor, never meet it.
 */
function sanitizeFloorRun(raw: unknown): FloorRunRecord {
  try {
    return sanitizeFloorRunInner(raw);
  } catch {
    // Throwing getters: empty failing run, never a met floor.
    return sanitizeFloorRunInner(null);
  }
}
function sanitizeFloorRunInner(raw: unknown): FloorRunRecord {
  const r = isRec(raw) ? raw : {};
  const scene1 = isRec(r.scene1) ? r.scene1 : {};
  const bgm = isRec(r.bgm) ? r.bgm : {};
  const stance = isRec(r.stance) ? r.stance : {};
  const num = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : Number.NaN;
  return {
    shape: typeof r.shape === 'string' && r.shape in FLOOR_DURATION_BANDS_SEC
      ? r.shape : undefined,
    niche: safeFloorText(r.niche) || null,
    topic: safeFloorText(r.topic) || null,
    buyerDetail: safeFloorText(r.buyerDetail) || null,
    hook: safeFloorText(r.hook),
    scene1: {
      voiceoverLine: safeFloorText(scene1.voiceoverLine),
      onScreenCaption: safeFloorText(scene1.onScreenCaption),
      visualDescription: safeFloorText(scene1.visualDescription),
      visualKind: FLOOR_VISUAL_KINDS.has(scene1.visualKind as string)
        ? (scene1.visualKind as FloorVisualKind) : 'unknown',
      hookCardText: safeFloorText(scene1.hookCardText) || undefined,
    },
    scenes: (Array.isArray(r.scenes) ? r.scenes.slice(0, 200) : []).map((entry) => {
      const sc = isRec(entry) ? entry : {};
      try {
      return {
        durationSec: num(sc.durationSec),
        visualKind: FLOOR_VISUAL_KINDS.has(sc.visualKind as string)
          ? (sc.visualKind as FloorVisualKind) : 'unknown',
        caption: safeFloorText(sc.caption) || null,
        hasMotion: sc.hasMotion === true,
        meanLuminance: typeof sc.meanLuminance === 'number'
          && Number.isFinite(sc.meanLuminance) ? sc.meanLuminance : null,
      };
      } catch {
        return {
          durationSec: Number.NaN, visualKind: 'unknown' as FloorVisualKind,
          caption: null, hasMotion: false, meanLuminance: null,
        };
      }
    }),
    bgm: {
      present: bgm.present === true,
      silenceByDesign: bgm.silenceByDesign === true,
      silenceDisclosed: bgm.silenceDisclosed === true,
      bpm: typeof bgm.bpm === 'number' && Number.isFinite(bgm.bpm) ? bgm.bpm : null,
      mood: safeFloorText(bgm.mood) || undefined,
      duckGain: typeof bgm.duckGain === 'number' && Number.isFinite(bgm.duckGain)
        ? bgm.duckGain : undefined,
      hasVoice: typeof bgm.hasVoice === 'boolean' ? bgm.hasVoice : undefined,
    },
    stance: {
      verdictLines: num(stance.verdictLines),
      totalLines: num(stance.totalLines),
      disclosed: stance.disclosed === true,
    },
    durationSec: num(r.durationSec),
    loudnessLufs: typeof r.loudnessLufs === 'number' ? r.loudnessLufs : null,
    loudnessSource: r.loudnessSource === 'measured' || r.loudnessSource === 'estimated'
      ? r.loudnessSource : 'unknown',
    measuredTruePeakDb: typeof r.measuredTruePeakDb === 'number'
      ? r.measuredTruePeakDb : null,
    soundCueCount: typeof r.soundCueCount === 'number'
      && Number.isFinite(r.soundCueCount) && r.soundCueCount >= 0
      ? r.soundCueCount : undefined,
  };
}

export function auditFailureFloor(
  rawRun: FloorRunRecord,
  options?: { durationBandSec?: readonly [number, number] }
): FailureFloorAudit {
  const run = sanitizeFloorRun(rawRun);
  const guarantees: FloorGuaranteeRead[] = [];
  const read = (
    id: FloorGuaranteeId,
    pass: boolean,
    severityOnFail: FloorSeverity,
    evidence: string,
    fallbackAction: string,
    failureModeId: FailureModeId | null
  ) =>
    guarantees.push({
      id,
      pass,
      severity: pass ? 'none' : severityOnFail,
      evidence,
      fallbackAction: pass ? '' : fallbackAction,
      failureModeId: pass ? null : failureModeId,
    });

  // -- Audible bed or disclosed silence-by-design -------------------------
  // B11/B12-live: no BGM at all, sound 7 -> 6. Silence is only a
  // floor pass when it was chosen AND disclosed; accidental silence
  // (sourcing failure) is the catastrophic shape.
  const soundNote = auditSoundPlan({
    hasBgm: run.bgm.present,
    bpm: run.bgm.bpm,
    mood: run.bgm.mood,
    // Batch 17: unknown voice presence is passed as unknown to the
    // sound audit's boolean by the caller contract below — the
    // guarantee itself fails on unknown, never assumes voice.
    hasVoice: run.bgm.hasVoice === true,
    duckGain: run.bgm.duckGain,
    // Batch 34: real scene count always (0 scenes now fails the
    // sound floor as an empty reel); untracked cue coverage is
    // passed as unmeasured, never assumed complete or faked as 0.
    sceneCount: run.scenes.length,
    soundCueCount: run.soundCueCount ?? 0,
    soundCueCoverageMeasured: run.soundCueCount !== undefined,
  }).note;
  // Batch 17 real-input rule: with a bed attached, ducking can only
  // pass on real inputs — voice presence known, and (when voice is
  // present) a measured duck gain inside the window. Unknown
  // hasVoice / missing duckGain used to pass by assumption.
  const duckUnknown =
    run.bgm.present &&
    (run.bgm.hasVoice === undefined ||
      (run.bgm.hasVoice === true && run.bgm.duckGain === undefined));
  const duckOk =
    !run.bgm.present ||
    run.bgm.hasVoice === false ||
    (run.bgm.hasVoice === true &&
      run.bgm.duckGain !== undefined &&
      run.bgm.duckGain >= 0.05 &&
      run.bgm.duckGain <= 0.1);
  if (run.bgm.present && duckUnknown) {
    read(
      'audible_bed_or_disclosed_silence',
      false,
      'major',
      `BGM attached but ${run.bgm.hasVoice === undefined ? 'voice presence is unknown in the run record' : 'ducking gain was not recorded'} — audibility under voice cannot be assumed. ${soundNote}`,
      'Record the real voice presence and measured duck gain in the run record and re-audit; do not pass the bed guarantee on assumed inputs.',
      'no_bgm'
    );
  } else if (run.bgm.present && duckOk) {
    read(
      'audible_bed_or_disclosed_silence',
      true,
      'catastrophic',
      `BGM bed attached and audible under voice. ${soundNote}`,
      '',
      null
    );
  } else if (run.bgm.present && !duckOk) {
    read(
      'audible_bed_or_disclosed_silence',
      false,
      'major',
      `BGM attached but ducking gain ${typeof run.bgm.duckGain === 'number' && Number.isFinite(run.bgm.duckGain) && Math.abs(run.bgm.duckGain) <= 10 ? run.bgm.duckGain : 'withheld'} is outside 0.05–0.10 under voice — bed may bury or vanish under speech. ${soundNote}`,
      'Re-duck the bed into the 0.05–0.10 gain window under voice and re-render; do not ship a bed that buries the voiceover.',
      'no_bgm'
    );
  } else if (run.bgm.silenceByDesign && run.bgm.silenceDisclosed) {
    read(
      'audible_bed_or_disclosed_silence',
      true,
      'catastrophic',
      'No BGM, but silence is by design and disclosed in the run record — passes as disclosed silence, never credited as a music bed.',
      '',
      null
    );
  } else {
    read(
      'audible_bed_or_disclosed_silence',
      false,
      'catastrophic',
      `No BGM attached and silence is ${run.bgm.silenceByDesign ? 'by design but NOT disclosed' : 'not a disclosed design choice'} — the B11/B12-live voice-only shape (judge sound 7 -> 6). ${soundNote}`,
      'Reuse the best already-licensed workspace track (NC/unknown never reused, reuse disclosed) before accepting silence; if no licensed track exists, ship only as disclosed silence-by-design with the no_bgm disclosure text. Never present accidental silence as a design choice.',
      'no_bgm'
    );
  }

  // -- Scene-1 stake visual or hook card ----------------------------------
  // Same strict read as batch 12/13: a hook card passes only when
  // the card itself carries stake; generic footage under a stakeful
  // title is the masked-channel failure behind hook 3.
  const triple = auditFirstSecondStake({
    hook: run.hook,
    scene: run.scene1,
    visualKind: run.scene1.visualKind === 'hook_card' ? 'hook_card' : 'footage',
    hookCardText: run.scene1.hookCardText,
    buyerDetail: run.buyerDetail,
  });
  const visual = triple.channels.find((c) => c.channel === 'visual')!;
  const binding = auditHookScene1Binding({
    hook: run.hook,
    scene1: run.scene1,
    niche: run.niche,
    topic: run.topic,
    buyerDetail: run.buyerDetail,
  });
  const bindingVisual = binding.channels.find((c) => c.channel === 'visual')!;
  read(
    'scene1_stake_visual_or_hook_card',
    visual.pass && bindingVisual.bound,
    'catastrophic',
    `${visual.evidence} Binding: ${bindingVisual.evidence}`,
    'Enforce the designed hook card carrying the buyer-verbatim stake line/figure (batch 13 fallback), superseded only by creator/proof/premise-verified material; with no buyer stake to draw on, keep the channel failing and disclosed — never invent a figure or claim a clip exists.',
    'no_premise'
  );

  // -- Captions present ----------------------------------------------------
  const uncaptioned = run.scenes
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => !(s.caption ?? '').trim());
  read(
    'captions_present',
    run.scenes.length > 0 && uncaptioned.length === 0,
    'catastrophic',
    run.scenes.length === 0
      ? 'Run record carries no scenes — captions cannot be present.'
      : uncaptioned.length === 0
        ? `Burned-in captions on all ${run.scenes.length} scenes (sound-off viewers can follow).`
        : `Captions missing on scene(s) ${uncaptioned.map(({ i }) => i + 1).join(', ')} of ${run.scenes.length} — muted viewers lose those beats entirely.`,
    'Burn the script caption for every uncaptioned scene from the approved script text before approval; a scene with no script caption gets its spoken line as the caption. Never ship a partially captioned reel as finished.',
    null
  );

  // -- No pure-black long scenes -------------------------------------------
  const blackHoles = run.scenes
    .map((s, i) => ({ s, i }))
    .filter(
      ({ s }) =>
        s.durationSec > FLOOR_PURE_BLACK_MAX_SEC &&
        (s.visualKind === 'pure_black' ||
          (typeof s.meanLuminance === 'number' &&
            s.meanLuminance < FLOOR_NEAR_BLACK_LUMINANCE))
    );
  read(
    'no_pure_black_long_scenes',
    blackHoles.length === 0,
    'catastrophic',
    blackHoles.length === 0
      ? `No pure-black/near-black scene longer than ${FLOOR_PURE_BLACK_MAX_SEC}s.`
      : `Pure-black/near-black hole(s): ${blackHoles
          .map(({ s, i }) => `scene ${i + 1} (${Number.isFinite(s.durationSec) && s.durationSec <= 3600 ? s.durationSec : 'withheld'}s, ${s.visualKind})`)
          .join(', ')} — a viewer reads this as a broken render.`,
    'Replace each black hole with the designed text/hook card for that scene (caption + stake line on the card) or shorten it to a <=1.5s intentional beat cut; never leave a long black scene in an approval candidate.',
    'download_timeout'
  );

  // -- Stance disclosed ------------------------------------------------------
  // The guarantee is disclosure, not the ratio itself: 3/5 disclosed
  // meets the floor honestly; 3/5 silent does not. The ratio is
  // always in the evidence either way.
  // Batch 17: an invalid stance read (0 total lines, verdicts over
  // total, negatives) is not a pass even when "disclosed" — there
  // is no ratio to disclose. Disclosure must be a real record
  // state supplied by the caller, never hardcoded true.
  const stanceValid =
    Number.isFinite(run.stance.verdictLines) &&
    Number.isFinite(run.stance.totalLines) &&
    run.stance.totalLines > 0 &&
    run.stance.verdictLines >= 0 &&
    run.stance.verdictLines <= run.stance.totalLines;
  const ratio = stanceValid ? run.stance.verdictLines / run.stance.totalLines : 0;
  const stanceOk =
    stanceValid && (ratio >= FLOOR_STANCE_RATIO || run.stance.disclosed === true);
  read(
    'stance_disclosed',
    stanceOk,
    'major',
    stanceValid
      ? `Stance ${run.stance.verdictLines}/${run.stance.totalLines} verdict lines (ratio ${ratio.toFixed(2)}, floor ${FLOOR_STANCE_RATIO})${ratio >= FLOOR_STANCE_RATIO ? ' — floor met.' : run.stance.disclosed ? ' — below floor but disclosed in the run record.' : ' — below floor and NOT disclosed (the 3/5 live shape).'}`
      : 'Stance read is invalid (values withheld) — no ratio exists to meet or disclose; the stance audit did not produce a real read for this run.',
    stanceValid
      ? 'Disclose the below-floor stance ratio in the run record and approval block reason, and spend stance repair first under the batch-13 allocation (stance > first-second > originality) when quota exists; with no quota, deterministic verdict-caption enforcement or disclosed failure — never relabel 3/5 as meeting the floor.'
      : 'Run the real stance audit on the final scenes and record verdict/total lines; an absent or invalid read stays failing and disclosed, never assumed.',
    'no_quota'
  );

  // -- Duration band ---------------------------------------------------------
  // Batch 54: a forged override band ([0, 99999]) cannot widen the
  // floor; only a sane finite band inside 0..3600s is honoured.
  let override: readonly [number, number] | undefined;
  try { override = options?.durationBandSec; } catch { override = undefined; }
  const band =
    Array.isArray(override) && override.length === 2
      && override.every((v) => typeof v === 'number' && Number.isFinite(v))
      && override[0] >= 0 && override[1] > override[0] && override[1] <= 3600
      ? override
      : FLOOR_DURATION_BANDS_SEC[run.shape ?? 'default'] ??
        FLOOR_DURATION_BANDS_SEC.default;
  const durationValid = Number.isFinite(run.durationSec) && run.durationSec > 0;
  read(
    'duration_band',
    durationValid && run.durationSec >= band[0] && run.durationSec <= band[1],
    'major',
    durationValid
      ? `Duration ${run.durationSec <= 3600 ? run.durationSec : 'withheld'}s against ${run.shape ?? 'default'} band ${band[0]}–${band[1]}s.`
      : 'Duration is not a real measured duration (value withheld) — the render length is unknown, not assumed inside the band.',
    !durationValid
      ? 'Record the real summed scene duration from the final scenes and re-audit; an unknown duration stays failing and disclosed.'
      : run.durationSec < band[0]
      ? 'Re-render at the shape cadence (scenes were truncated or dropped); if material genuinely cannot fill the band, disclose the short duration and the dropped beats before approval.'
      : 'Trim to the shape band (tighten scene durations / drop the weakest beat) or disclose the over-length and why before approval; never ship a runaway render silently.',
    null
  );

  // -- Loudness band ---------------------------------------------------------
  // Batch 17: only a measured LUFS can pass. An estimate or an
  // unlabelled number fails with its provenance named — the
  // pipeline previously passed estimatedLufs as if measured.
  const [lufsLo, lufsHi] = FLOOR_LOUDNESS_BAND_LUFS;
  const lufs = run.loudnessLufs;
  // Batch 18A: a non-finite "measured" value is not a measurement.
  // Batch 90: implausible measurements (-999 dBTP, phone-shaped
  // LUFS) are corrupt, never a pass and never echoed.
  const lufsMeasured = plausibleLufs(lufs) && run.loudnessSource === 'measured';
  const tp = run.measuredTruePeakDb;
  const tpKnown = plausibleTruePeak(tp);
  const tpInvalid = tp !== undefined && tp !== null && !tpKnown;
  const tpOk = !tpKnown || (tp as number) <= FLOOR_TRUE_PEAK_CEILING_DBTP;
  read(
    'loudness_band',
    lufsMeasured && (lufs as number) >= lufsLo && (lufs as number) <= lufsHi && tpOk && !tpInvalid,
    'major',
    lufsMeasured
      ? `Measured ${lufs} LUFS against export band ${lufsLo}..${lufsHi} LUFS; true peak ${tpKnown ? `${tp} dBTP against the ${FLOOR_TRUE_PEAK_CEILING_DBTP} dBTP ceiling` : tpInvalid ? 'value withheld is not a plausible measurement' : 'unmeasured (not assumed under the ceiling)'}.`
      : plausibleLufs(lufs)
        ? `Loudness ${lufs} LUFS is ${run.loudnessSource === 'estimated' ? 'an estimate, not a measurement' : 'unlabelled (source unknown)'} — it cannot pass the measured loudness band.`
        : 'Loudness unmeasured — no LUFS claimed (absent evidence is not a pass).',
    lufsMeasured && tpKnown && !tpOk
      ? `Re-export with the limiter/true-peak ceiling at ${FLOOR_TRUE_PEAK_CEILING_DBTP} dBTP and re-measure LUFS + true peak before approval; an in-band LUFS with peaks over the ceiling still fails.`
      : lufsMeasured
        ? 'Re-export through two-pass loudnorm to the -14..-16 LUFS band and re-measure before approval.'
        : 'Measure integrated loudness (loudnorm analysis, e.g. at export) and record it as measured; re-export through loudnorm if outside the band. Never present an estimate as a measurement.',
    null
  );

  const failing = guarantees.filter((g) => !g.pass).map((g) => g.id);
  const catastrophic = guarantees
    .filter((g) => !g.pass && g.severity === 'catastrophic')
    .map((g) => g.id);
  const floorMet = failing.length === 0;
  return {
    floorMet,
    guarantees,
    failing,
    catastrophic,
    recommendation: floorMet
      ? 'floor_met'
      : catastrophic.length > 0
        ? 'apply_fallback_before_approval'
        : 'disclose_and_fallback_recommended',
    binding,
    note: floorMet
      ? `Failure floor PASS: all ${guarantees.length} minimum-viable-reel guarantees met (${guarantees.map((g) => g.id).join(', ')}). Hook binding: ${binding.bound ? 'bound across spoken/caption/visual' : `unbound on ${binding.unbound.join(', ')} — ${binding.fallback.note}`}`
      : `Failure floor FAIL: ${failing.join(', ')}${catastrophic.length ? ` (catastrophic: ${catastrophic.join(', ')})` : ''}. Fallbacks: ${guarantees
          .filter((g) => !g.pass)
          .map((g) => `${g.id} -> ${g.fallbackAction}`)
          .join(' | ')} Hook binding: ${binding.bound ? 'bound' : `unbound on ${binding.unbound.join(', ')} — ${binding.fallback.note}`}`,
    label: FLOOR_LABEL,
  };
}

// ---------------------------------------------------------------------------
// 1b. Enforcement (batch 17: audit-only floor -> honest block)
// ---------------------------------------------------------------------------
//
// Before batch 17 the floor audit was advisory: its note went into
// generationRepairs and a run with catastrophic failures (no BGM,
// generic scene 1, missing captions, black holes) could still
// derive pending_creator_approval if critique/lint/pacing passed.
// Enforcement: catastrophic guarantee failures BLOCK approval until
// the designed fallback is applied and the re-audit passes; major
// failures disclose with their fallback actions and do not block
// (stance/loudness/duration already have their own gates/reads).
// This only strengthens gates; human approval remains required
// either way and auto-publish stays OFF.

export interface FailureFloorEnforcement {
  action: 'proceed' | 'disclose_major_failures' | 'block_approval';
  approvalBlocked: boolean;
  blockingGuarantees: FloorGuaranteeId[];
  /** Designed fallback action per failing guarantee, in audit order. */
  fallbackActions: Array<{ id: FloorGuaranteeId; severity: FloorSeverity; action: string }>;
  disclosure: string;
}

const FLOOR_GUARANTEE_IDS: readonly FloorGuaranteeId[] = Object.freeze([
  'audible_bed_or_disclosed_silence',
  'scene1_stake_visual_or_hook_card',
  'captions_present',
  'no_pure_black_long_scenes',
  'stance_disclosed',
  'duration_band',
  'loudness_band',
]);
const FLOOR_CATASTROPHIC_IDS = new Set<FloorGuaranteeId>([
  'audible_bed_or_disclosed_silence',
  'scene1_stake_visual_or_hook_card',
  'captions_present',
  'no_pure_black_long_scenes',
]);
/**
 * Batch 90 (batch89 hunt #1): canonical severity per guarantee.
 * Caller severity is never trusted — a failing guarantee whose
 * severity is outside its canonical set invalidates the audit
 * (captions_present relabelled major previously unblocked
 * approval). audible_bed legitimately fails major for ducking
 * faults and catastrophic for absent/undisclosed silence, so its
 * canonical set carries both; every other id has exactly one.
 */
const FLOOR_CANONICAL_SEVERITY: Record<FloorGuaranteeId, readonly FloorSeverity[]> = {
  audible_bed_or_disclosed_silence: ['catastrophic', 'major'],
  scene1_stake_visual_or_hook_card: ['catastrophic'],
  captions_present: ['catastrophic'],
  no_pure_black_long_scenes: ['catastrophic'],
  stance_disclosed: ['major'],
  duration_band: ['major'],
  loudness_band: ['major'],
};
const FLOOR_FAILURE_MODES = new Set([
  'no_bgm', 'no_premise', 'no_creator', 'no_quota',
  'download_timeout', 'no_buyer_detail',
]);

interface ValidatedFloorAudit {
  valid: boolean;
  guarantees: FloorGuaranteeRead[];
  failing: FloorGuaranteeId[];
  catastrophic: FloorGuaranteeId[];
}

/**
 * Batch 54: recompute failing/catastrophic from the guarantee reads
 * themselves. A forged, incomplete or internally inconsistent audit
 * (floorMet:true with no guarantees, arrays that disagree with the
 * reads, pass/severity mismatches) is invalid and blocks approval —
 * the summary fields are never trusted on their own.
 */
function validateFloorAudit(audit: unknown): ValidatedFloorAudit {
  try {
    return validateFloorAuditInner(audit);
  } catch {
    // Throwing getters fail closed: forged/corrupt, never met.
    return {
      valid: false, guarantees: [], failing: [...FLOOR_GUARANTEE_IDS],
      catastrophic: [...FLOOR_CATASTROPHIC_IDS],
    };
  }
}
function validateFloorAuditInner(audit: unknown): ValidatedFloorAudit {
  const invalid: ValidatedFloorAudit = {
    valid: false, guarantees: [], failing: [...FLOOR_GUARANTEE_IDS],
    catastrophic: [...FLOOR_CATASTROPHIC_IDS],
  };
  if (!isRec(audit) || !Array.isArray(audit.guarantees)) return invalid;
  const guarantees: FloorGuaranteeRead[] = [];
  const seen = new Set<string>();
  for (const entry of audit.guarantees) {
    if (!isRec(entry)
      || !FLOOR_GUARANTEE_IDS.includes(entry.id as FloorGuaranteeId)
      || seen.has(entry.id as string)
      || typeof entry.pass !== 'boolean'
      || !['catastrophic', 'major', 'minor', 'none'].includes(entry.severity as string)
      || (entry.pass && entry.severity !== 'none')
      || (!entry.pass && !FLOOR_CANONICAL_SEVERITY[entry.id as FloorGuaranteeId]
        .includes(entry.severity as FloorSeverity))) {
      return invalid;
    }
    seen.add(entry.id as string);
    guarantees.push({
      id: entry.id as FloorGuaranteeId,
      pass: entry.pass,
      severity: entry.severity as FloorGuaranteeRead['severity'],
      evidence: safeFloorText(entry.evidence),
      fallbackAction: entry.pass ? '' : safeFloorText(entry.fallbackAction)
        || 'Apply the designed fallback for this guarantee and re-audit before approval.',
      failureModeId: !entry.pass
        && FLOOR_FAILURE_MODES.has(entry.failureModeId as string)
        ? (entry.failureModeId as FailureModeId) : null,
    });
  }
  if (seen.size !== FLOOR_GUARANTEE_IDS.length) return invalid;
  const failing = guarantees.filter((g) => !g.pass).map((g) => g.id);
  const catastrophic = guarantees
    .filter((g) => !g.pass && g.severity === 'catastrophic').map((g) => g.id);
  const sameIds = (v: unknown, ids: FloorGuaranteeId[]): boolean =>
    Array.isArray(v) && v.length === ids.length
    && ids.every((id) => v.includes(id));
  if (audit.floorMet !== (failing.length === 0)
    || !sameIds(audit.failing, failing)
    || !sameIds(audit.catastrophic, catastrophic)) {
    return { valid: false, guarantees, failing, catastrophic };
  }
  return { valid: true, guarantees, failing, catastrophic };
}

export function enforceFailureFloor(audit: FailureFloorAudit): FailureFloorEnforcement {
  const validated = validateFloorAudit(audit);
  const fallbackActions = validated.guarantees
    .filter((g) => !g.pass)
    .map((g) => ({
      id: g.id,
      severity: g.severity as FloorSeverity,
      action: g.fallbackAction,
    }));
  if (!validated.valid) {
    const blocking = validated.catastrophic.length
      ? validated.catastrophic : [...FLOOR_GUARANTEE_IDS];
    return {
      action: 'block_approval',
      approvalBlocked: true,
      blockingGuarantees: blocking,
      fallbackActions: fallbackActions.length ? fallbackActions : blocking.map((id) => ({
        id,
        severity: 'catastrophic' as FloorSeverity,
        action: 'Re-run the failure-floor audit on the real run record; a forged/incomplete audit never meets the floor.',
      })),
      disclosure:
        'Failure floor ENFORCED: approval blocked — the floor audit is forged, incomplete or internally inconsistent, so the floor is not met. ' +
        'Re-audit from the real run record and apply the designed fallbacks before approval. ' +
        'The reel is shown as blocked, never as ready; auto-publish OFF.',
    };
  }
  if (validated.catastrophic.length > 0) {
    return {
      action: 'block_approval',
      approvalBlocked: true,
      blockingGuarantees: [...validated.catastrophic],
      fallbackActions,
      disclosure:
        `Failure floor ENFORCED: approval blocked — catastrophic guarantee(s) failing: ${validated.catastrophic.join(', ')}. ` +
        `Apply the designed fallback and re-audit before approval: ${fallbackActions
          .filter((f) => validated.catastrophic.includes(f.id))
          .map((f) => `${f.id} -> ${f.action}`)
          .join(' | ')} ` +
        'The reel is shown as blocked, never as ready; auto-publish OFF.',
    };
  }
  if (validated.failing.length > 0) {
    return {
      action: 'disclose_major_failures',
      approvalBlocked: false,
      blockingGuarantees: [],
      fallbackActions,
      disclosure:
        `Failure floor: no catastrophic failure; major guarantee(s) failing and disclosed: ${validated.failing.join(', ')}. ` +
        `Designed fallbacks: ${fallbackActions.map((f) => `${f.id} -> ${f.action}`).join(' | ')}`,
    };
  }
  return {
    action: 'proceed',
    approvalBlocked: false,
    blockingGuarantees: [],
    fallbackActions: [],
    disclosure: 'Failure floor met: every minimum-viable-reel guarantee passes on real recorded inputs.',
  };
}

/** Run-record shape stored on ReelRun (see types/studio.ts). */
export interface FailureFloorRecord {
  floorMet: boolean;
  failing: FloorGuaranteeId[];
  catastrophic: FloorGuaranteeId[];
  approvalBlocked: boolean;
  note: string;
  enforcementDisclosure: string;
  /**
   * Batch 18A export feedback: loudness measured on the rendered
   * file (loudnorm analysis at export QA), fed back into this
   * record so the generation-time honest "unmeasured" loudness
   * failure is replaced by the real measured verdict. Absent until
   * an export actually measures it — never estimated into existence.
   */
  exportLoudness?: {
    measuredLufs: number | null;
    measuredTruePeakDb: number | null;
    source: 'export_measured' | 'export_unmeasured';
    renderedAt?: string;
    loudnessPass: boolean;
    note: string;
  };
}

/**
 * Map a stored lastExport measurement onto floor-audit loudness
 * inputs. Only a finite measuredLufs from export QA counts as
 * measured; anything else stays unknown (fail-closed).
 */
export function floorLoudnessFromExport(
  lastExport:
    | { measuredLufs?: number | null; measuredTruePeakDb?: number | null }
    | null
    | undefined,
): Pick<FloorRunRecord, 'loudnessLufs' | 'loudnessSource' | 'measuredTruePeakDb'> {
  try {
    const lufs = lastExport?.measuredLufs;
    // Batch 90: implausible LUFS is not a measurement.
    if (!plausibleLufs(lufs)) {
      return { loudnessLufs: null, loudnessSource: 'unknown', measuredTruePeakDb: null };
    }
    const tp = lastExport?.measuredTruePeakDb;
    return {
      loudnessLufs: lufs,
      loudnessSource: 'measured',
      measuredTruePeakDb: plausibleTruePeak(tp) ? tp : null,
    };
  } catch {
    return { loudnessLufs: null, loudnessSource: 'unknown', measuredTruePeakDb: null };
  }
}

const malformedFloorRecord = (): FailureFloorRecord => ({
  floorMet: false,
  failing: [...FLOOR_GUARANTEE_IDS],
  catastrophic: [...FLOOR_CATASTROPHIC_IDS],
  approvalBlocked: true,
  note: 'Failure-floor record was malformed/forged — floor not met; re-audit from the real run record before approval.',
  enforcementDisclosure: 'Failure floor ENFORCED: approval blocked — malformed floor record, floor not met. Auto-publish OFF.',
});

/**
 * Feed export-measured LUFS/TP back into a stored floor record
 * (batch 18A). Only the loudness_band guarantee is re-judged, from
 * the measurement itself; every other guarantee keeps its
 * generation-time verdict (an export cannot retroactively fix a
 * missing caption). A null measurement records the honest
 * unmeasured state and keeps loudness failing. Returns null when
 * there is no floor record — absence stays unknown, other
 * guarantees are never invented to fill a record.
 *
 * Batch 90 (batch89 hunt #1): the record is rebuilt field-by-field
 * (spreading it carried guarantee/phone disclosure and extra
 * fields verbatim), renderedAt must sit in a sane clock window
 * (2999 previously flipped floorMet) and true peak in the
 * plausible band (-999 dBTP previously passed). A present but
 * insane renderedAt / implausible true peak corrupts the
 * measurement provenance, so loudness stays failing.
 */
export function applyExportLoudnessToFloorRecord(
  record: FailureFloorRecord | null | undefined,
  measured: {
    measuredLufs: number | null;
    measuredTruePeakDb?: number | null;
    renderedAt?: string;
  },
): FailureFloorRecord | null {
  if (!record) return null;
  try {
    return applyExportLoudnessInner(record, measured);
  } catch {
    return malformedFloorRecord();
  }
}
function applyExportLoudnessInner(
  record: FailureFloorRecord,
  measured: {
    measuredLufs: number | null;
    measuredTruePeakDb?: number | null;
    renderedAt?: string;
  },
): FailureFloorRecord {
  // Batch 54/90: a malformed stored record cannot be laundered
  // into a met floor by a loudness measurement — it stays
  // blocking. Summary fields must agree with each other.
  if (!isRec(record) || !Array.isArray(record.failing)
    || !Array.isArray(record.catastrophic)
    || record.failing.length > FLOOR_GUARANTEE_IDS.length
    || record.catastrophic.length > FLOOR_GUARANTEE_IDS.length
    || record.failing.some((id) => !FLOOR_GUARANTEE_IDS.includes(id))
    || record.catastrophic.some((id) => !FLOOR_GUARANTEE_IDS.includes(id))
    || new Set(record.failing).size !== record.failing.length
    || new Set(record.catastrophic).size !== record.catastrophic.length
    || record.catastrophic.some((id) => !record.failing.includes(id))
    || record.floorMet !== (record.failing.length === 0)
    || typeof record.approvalBlocked !== 'boolean') {
    return malformedFloorRecord();
  }
  const m = isRec(measured) ? measured : null;
  const renderedAtRaw = m?.renderedAt;
  const renderedAtOk = typeof renderedAtRaw === 'string'
    && !unsafeText(renderedAtRaw) && saneClockMs(Date.parse(renderedAtRaw));
  const renderedAtCorrupt = renderedAtRaw !== undefined && renderedAtRaw !== null
    && !renderedAtOk;
  const tpRaw = m?.measuredTruePeakDb;
  const tpCorrupt = tpRaw !== undefined && tpRaw !== null
    && !plausibleTruePeak(tpRaw);
  const inputs = floorLoudnessFromExport(m);
  const [lo, hi] = FLOOR_LOUDNESS_BAND_LUFS;
  const tp = inputs.measuredTruePeakDb;
  const provenanceOk = !renderedAtCorrupt && !tpCorrupt;
  const loudnessPass = provenanceOk &&
    inputs.loudnessSource === 'measured' &&
    (inputs.loudnessLufs as number) >= lo &&
    (inputs.loudnessLufs as number) <= hi &&
    (tp === null || tp === undefined || tp <= FLOOR_TRUE_PEAK_CEILING_DBTP);
  const failing = loudnessPass
    ? record.failing.filter((id) => id !== 'loudness_band')
    : [...new Set<FloorGuaranteeId>([...record.failing, 'loudness_band'])];
  const catastrophic = [...new Set([
    ...record.catastrophic.filter((id) => id !== 'loudness_band'),
    ...failing.filter((id) => FLOOR_CATASTROPHIC_IDS.has(id)),
  ])];
  const note = !provenanceOk
    ? 'Export loudness provenance is corrupt (renderedAt outside a sane clock window or implausible true peak, values withheld) — loudness_band stays failing, never passed on a forged measurement.'
    : inputs.loudnessSource === 'measured'
      ? `Export-measured loudness ${inputs.loudnessLufs} LUFS${tp !== null && tp !== undefined ? `, true peak ${tp} dBTP` : ', true peak unmeasured'} — loudness_band ${loudnessPass ? 'now PASSES on measurement' : `still FAILS (band ${lo}..${hi} LUFS, TP ceiling ${FLOOR_TRUE_PEAK_CEILING_DBTP} dBTP)`}.`
      : 'Export produced no loudness measurement (no audio or unmeasurable) — loudness_band stays failing/unmeasured, never estimated.';
  const priorNote = safeFloorText(record.note);
  const priorDisclosure = safeFloorText(record.enforcementDisclosure);
  return {
    floorMet: failing.length === 0,
    failing,
    catastrophic,
    // A prior approval block is never cleared by loudness alone.
    approvalBlocked: catastrophic.length > 0 || record.approvalBlocked,
    note: `${priorNote} ${note}`.trim(),
    enforcementDisclosure: priorDisclosure
      || (catastrophic.length > 0
        ? 'Failure floor ENFORCED: approval blocked — catastrophic guarantee(s) failing. Auto-publish OFF.'
        : 'Failure floor disclosure withheld (unsafe stored text); loudness re-judged on export measurement only.'),
    exportLoudness: {
      measuredLufs: provenanceOk ? (inputs.loudnessLufs ?? null) : null,
      measuredTruePeakDb: provenanceOk ? (tp ?? null) : null,
      source: provenanceOk && inputs.loudnessSource === 'measured'
        ? 'export_measured' : 'export_unmeasured',
      ...(renderedAtOk ? { renderedAt: renderedAtRaw as string } : {}),
      loudnessPass,
      note,
    },
  };
}

export function failureFloorRecord(audit: FailureFloorAudit): FailureFloorRecord {
  const enforcement = enforceFailureFloor(audit);
  const validated = validateFloorAudit(audit);
  return {
    // Batch 54: derived from the validated reads, never the summary.
    floorMet: validated.valid && validated.failing.length === 0,
    failing: [...validated.failing],
    catastrophic: [...validated.catastrophic],
    approvalBlocked: enforcement.approvalBlocked,
    note: (() => {
      try {
        return validated.valid && isRec(audit)
          ? safeFloorText(audit.note) || enforcement.disclosure
          : enforcement.disclosure;
      } catch { return enforcement.disclosure; }
    })(),
    enforcementDisclosure: enforcement.disclosure,
  };
}

/** Approval block reason from a stored record, or null. */
export function failureFloorBlockReason(
  record: (Pick<FailureFloorRecord, 'catastrophic' | 'enforcementDisclosure'>
    & Partial<FailureFloorRecord>) | null | undefined,
): string | null {
  if (!record) return null;
  try {
    return failureFloorBlockReasonInner(record);
  } catch {
    return 'Failure floor ENFORCED: approval blocked — catastrophic guarantee(s) failing or floor record malformed. Apply the designed fallback and re-audit before approval; auto-publish OFF.';
  }
}
function failureFloorBlockReasonInner(
  record: Pick<FailureFloorRecord, 'catastrophic' | 'enforcementDisclosure'>
    & Partial<FailureFloorRecord>,
): string | null {
  // Batch 54: a present-but-malformed/forged record blocks; only a
  // well-formed record with no catastrophic failure reads as no block.
  const generic = 'Failure floor ENFORCED: approval blocked — catastrophic guarantee(s) failing or floor record malformed. Apply the designed fallback and re-audit before approval; auto-publish OFF.';
  if (!isRec(record) || !Array.isArray(record.catastrophic)
    || record.catastrophic.some((id) => !FLOOR_GUARANTEE_IDS.includes(id as FloorGuaranteeId))
    || (record.failing !== undefined
      && (!Array.isArray(record.failing)
        || record.failing.some((id) => !FLOOR_GUARANTEE_IDS.includes(id as FloorGuaranteeId))))) {
    return generic;
  }
  const catastrophic = [...new Set([
    ...record.catastrophic,
    ...(record.failing ?? []).filter((id) => FLOOR_CATASTROPHIC_IDS.has(id)),
  ])];
  if (catastrophic.length === 0 && record.approvalBlocked !== true) return null;
  const disclosure = safeFloorText(record.enforcementDisclosure);
  return disclosure || generic;
}

// ---------------------------------------------------------------------------
// 2. Fallback ladder spec as data
// ---------------------------------------------------------------------------

export interface SubScoreFloorImpact {
  /** Judge sub-score the estimate refers to. */
  subScore: 'overall' | 'hook' | 'voice' | 'originality' | 'sound' | 'sound_off';
  /**
   * Estimated floor WITH the designed fallback applied. Null when
   * the trajectory holds no honest number — never invented.
   */
  estimatedFloorWithFallback: number | null;
  /** What the trajectory actually observed without/with the failure. */
  observedBasis: string;
  /** Always the n=1 estimate label; pinned by test. */
  label: string;
}

export interface FailureFallbackEntry {
  id: FailureModeId;
  trigger: string;
  /** Designed honest fallback, in execution order. */
  designedFallback: string[];
  disclosureText: string;
  subScoreFloorImpact: SubScoreFloorImpact[];
  /** The dishonest shortcut this fallback exists to prevent. */
  neverDo: string;
}

const ESTIMATE_LABEL =
  'Estimate only, n=1 basis from the IMPLEMENTATION_RAPID_LIST.md trajectory (script variance confounds every run) — a floor-planning number, not a score prediction or promise.';

export const FAILURE_FALLBACK_LADDER: readonly FailureFallbackEntry[] = deepFreeze([
  {
    id: 'no_bgm',
    trigger:
      'BGM sourcing returns no usable track inside its budget (B11/B12-live: first query 0 usable, two downloads timed out eating the 45s cap).',
    designedFallback: [
      'Bound each download to a share of the BGM cap (4–15s, batch 13) so one hang cannot eat the whole budget; try the next candidate.',
      'Reuse the best already-licensed workspace track when fresh sourcing fails (NC/unknown-licence tracks are never reused; reuse is disclosed).',
      'If no licensed track exists, ship only as disclosed silence-by-design: voice + captions carry the reel, silence named in the run record and approval reason.',
    ],
    disclosureText:
      'No music bed could be sourced inside budget for this run; {reused a previously licensed workspace track / this reel ships voice-and-captions only by disclosed design}. No track, licence, or rendered SFX is claimed beyond what is attached.',
    subScoreFloorImpact: [
      {
        subScore: 'sound',
        estimatedFloorWithFallback: 6,
        observedBasis:
          'B10 sound 7 with a licence-recorded piano bed; B11/B12-live sound 6 with no BGM at all (fundamentals sound 7 -> 4). Reuse aims to restore the ~7 shape; disclosed silence holds the observed 6 rather than risking worse.',
        label: ESTIMATE_LABEL,
      },
    ],
    neverDo:
      'Never attach an unlicensed/NC track to fill the silence, and never present accidental voice-only output as a music design.',
  },
  {
    id: 'no_premise',
    trigger:
      'No premise clip clears the vision floor (partial-match floor 0.65 since batch 13; B11 accepted a 0.6 presenter clip and hook stayed 3).',
    designedFallback: [
      'Reject below-floor premise to the next candidate; presenter/slide/disclaimer frames are capped at partial <=0.5 in the vision read.',
      'Scene 1 becomes the enforced hook card carrying the buyer-verbatim stake line/figure (batch 13), superseded only by creator/proof/premise-verified material.',
      'Remaining scenes use the stock floor / proof card / text card shares; premise share is reported as 0, not rounded up.',
    ],
    disclosureText:
      'No premise footage cleared the relevance floor for this run; scene 1 is a designed hook card carrying the supplied stake line. No clip is claimed to show the premise, and no footage licence is claimed for the card.',
    subScoreFloorImpact: [
      {
        subScore: 'hook',
        estimatedFloorWithFallback: 3,
        observedBasis:
          'Hook scored 3 on every live run B9–B12, including B11/B12 with a weak premise clip in scene 1. The hook-card fallback holds that observed floor honestly; it does not by itself lift hook above 3 — creator material is the observed lever.',
        label: ESTIMATE_LABEL,
      },
      {
        subScore: 'originality',
        estimatedFloorWithFallback: 4,
        observedBasis:
          'Originality 2 (B9/B10, text/stock shares) -> 4 (B11/B12) when proof card + premise evidence landed; proof-card credit is the part of that lift available without premise.',
        label: ESTIMATE_LABEL,
      },
    ],
    neverDo:
      'Never lower the premise floor to accept a presenter/disclaimer frame as premise evidence, and never describe a hook card or stock clip as the buyer\'s own footage.',
  },
  {
    id: 'no_creator',
    trigger:
      'Buyer supplies no on-camera/screen-recorded material (creator share 0/6 on every live run to date).',
    designedFallback: [
      'Issue the creator shot list (2 takes / 10 seconds for the finance shape) as the designed ask, with guided re-record to script.',
      'Build the reel from proof card + premise-verified clip + stock floor + text cards; placeholder scenes state plainly what clip is needed.',
      'Report creator share as 0/6 in the run record; originality credit comes only from proof/premise evidence actually present.',
    ],
    disclosureText:
      'No creator footage was supplied for this run (creator share 0/6); scenes are proof/premise/stock/text as labelled, and the shot list for the missing takes is attached. Nothing is presented as the creator\'s own material.',
    subScoreFloorImpact: [
      {
        subScore: 'originality',
        estimatedFloorWithFallback: 4,
        observedBasis:
          'Originality ceiling observed without creator material: 2 (B9/B10) rising to 4 (B11/B12) with proof + premise evidence. Code alone has not beaten 4; the next jump needs supplied takes.',
        label: ESTIMATE_LABEL,
      },
      {
        subScore: 'hook',
        estimatedFloorWithFallback: 3,
        observedBasis:
          'Hook 3 across B9–B12 with creator 0/6 throughout — the binding ceiling the shot list exists to break.',
        label: ESTIMATE_LABEL,
      },
    ],
    neverDo:
      'Never synthesise or stock-substitute a "creator" appearance, and never credit originality for material that was not supplied.',
  },
  {
    id: 'no_quota',
    trigger:
      'Provider quota exhausted or repair budget denied (B13 built with no live score; stance/first-second/originality repairs compete for the generation cap).',
    designedFallback: [
      'Spend by the batch-13 allocation: stance > first-second > originality, caps 2/1/1, protected critique reserve never drawn for repairs.',
      'Run the deterministic no-quota fallbacks: buyer-verbatim triple-stake enforcement (spoken spelled figures, on-screen stake line, enforced hook card).',
      'Whatever still fails stays failing and disclosed (stance ratio, hook channels named in the approval block reason); schedule the live re-proof on a fresh quota day before sweep/ML spend.',
    ],
    disclosureText:
      'Provider quota was exhausted for this run; deterministic fallbacks were applied where buyer-verbatim material allowed, and remaining audit failures are disclosed unchanged. No score is claimed for an unscored run.',
    subScoreFloorImpact: [
      {
        subScore: 'overall',
        estimatedFloorWithFallback: null,
        observedBasis:
          'B13 has no live score (quota) and B11/B12 best remains 6.2; the trajectory holds no honest number for a quota-starved run, so none is estimated. The floor this fallback protects is existence + disclosure, not a score.',
        label: ESTIMATE_LABEL,
      },
    ],
    neverDo:
      'Never draw the protected critique reserve to fund repairs, never retry-loop a provider call, and never report a previous run\'s score as this run\'s.',
  },
  {
    id: 'download_timeout',
    trigger:
      'A sourcing/BGM download hangs or times out (two B11 attempts JOB_TIMEOUT 600s: no draft, no score; BGM downloads ate the 45s cap).',
    designedFallback: [
      'Whole-job deadline budgeting (batch 12D): BGM <=45s, sourcing <=240s clamped by remaining-minus-reserve, per-scene and per-download bounded shares, hang circuit breaker per host class.',
      'On timeout, fall to the next candidate, then to reuse of an already-licensed workspace track (BGM) or stock floor / hook card / text card (scenes) — never wait out the watchdog.',
      'A timed-out stage is disclosed with its budget; the run still produces an approval candidate or an explicit failure, never a silent hang.',
    ],
    disclosureText:
      'A download timed out inside its stage budget for this run; the designed fallback (next candidate / licensed reuse / card) was applied and the timed-out source is named. No footage or track from the timed-out source is claimed.',
    subScoreFloorImpact: [
      {
        subScore: 'overall',
        estimatedFloorWithFallback: 5.8,
        observedBasis:
          'Without the fallback the observed outcome was no reel and no score (two JOB_TIMEOUT attempts) — the true catastrophic floor for an average. With deadline budgeting the B11/B12 run completed at 6.2; 5.8 (the B9/B10 completed-run level) is the conservative completed-reel floor.',
        label: ESTIMATE_LABEL,
      },
    ],
    neverDo:
      'Never let one download consume a stage or job budget, and never ship a partial render with black holes where timed-out scenes belonged.',
  },
  {
    id: 'no_buyer_detail',
    trigger:
      'Buyer supplies no specific detail (figure, position, named cost) for stake/originality to draw on.',
    designedFallback: [
      'Ask for exactly one concrete detail plus the shot-list takes; name what a usable detail looks like (amount kept idle, cost paid, position held).',
      'Until supplied, anchor on a concrete observable situation instead of a personal claim; deterministic stake enforcement stays off — there is nothing verbatim to enforce.',
      'Disclose the missing detail as the binding constraint on hook/originality in the run record.',
    ],
    disclosureText:
      'No buyer-supplied detail was available for this run, so no personal figure, result, or story is claimed; lines anchor on observable situations only, and the one detail that would unlock stake is requested.',
    subScoreFloorImpact: [
      {
        subScore: 'originality',
        estimatedFloorWithFallback: 2,
        observedBasis:
          'Originality 2 on B9/B10 before enriched detail + proof/premise evidence lifted it to 4 on B11/B12; without supplied detail the observed floor is the 2 shape.',
        label: ESTIMATE_LABEL,
      },
      {
        subScore: 'hook',
        estimatedFloorWithFallback: 3,
        observedBasis:
          'Hook 3 across B9–B12; generic numbered form without a concrete amount is discounted by the stake read, so no-detail hooks sit at the observed ceiling/floor of 3.',
        label: ESTIMATE_LABEL,
      },
    ],
    neverDo:
      'Never invent a buyer figure, result, testimonial, or personal story to fill the stake channel.',
  },
]);

export function fallbackForFailureMode(
  id: FailureModeId
): FailureFallbackEntry {
  const entry = FAILURE_FALLBACK_LADDER.find((e) => e.id === id);
  if (!entry) throw new Error('unknown failure mode (id withheld)');
  return entry;
}

// ---------------------------------------------------------------------------
// 3. First-3-seconds system audit (audit proxy, not a judge score)
// ---------------------------------------------------------------------------

export type FirstThreeCheckId =
  | 'triple_stake_spoken'
  | 'triple_stake_on_screen'
  | 'triple_stake_visual'
  | 'pattern_interrupt_by_3s'
  | 'cover_grid_safe'
  | 'sound_off_legibility'
  | 'motion_first_scene';

/** Weights sum to 10; additive binary checks => monotonic proxy. */
export const FIRST_THREE_WEIGHTS: Record<FirstThreeCheckId, number> = Object.freeze({
  triple_stake_spoken: 1.5,
  triple_stake_on_screen: 1.5,
  triple_stake_visual: 1.5,
  pattern_interrupt_by_3s: 1.5,
  cover_grid_safe: 1.0,
  sound_off_legibility: 1.5,
  motion_first_scene: 1.5,
});

export interface FirstThreeInput {
  /** Format shape id; expectations noted per shape, weights fixed. */
  shape?: string;
  niche?: string | null;
  topic?: string | null;
  buyerDetail?: string | null;
  hook: string;
  scene1: FloorScene1;
  /** Opening scenes in order (at least scene 1; scene 2 times the interrupt). */
  scenes: FloorScene[];
  /**
   * Explicit pattern-interrupt time (mid-scene interrupt, e.g.
   * verdict_5 long_scenes 2.8–3.2s scenes with mid-point interrupts).
   * Null/undefined = derive from the first scene boundary.
   */
  patternInterruptAtSec?: number | null;
  /** Cover elements to check against the grid-crop safe band. */
  coverBoxes?: Array<{ label: string; y: number; height: number }>;
  /** Scene-1 caption geometry on 1080x1920, for safe-zone legibility. */
  captionBox?: { x: number; y: number; width: number; height: number };
  /**
   * Batch 18A provenance of coverBoxes/captionBox, e.g.
   * 'ass_layout' from assBuilder.measureRenderGeometry (exact
   * renderer layout inputs; text extent via the layout char-width
   * factor — not a rendered-pixel measurement). Named in evidence
   * so a layout-derived box is never read as pixel-measured.
   */
  geometrySource?: string;
}

export interface FirstThreeCheck {
  id: FirstThreeCheckId;
  pass: boolean;
  weight: number;
  evidence: string;
  /** Concrete fix when failing; empty when passing. */
  fix: string;
}

export interface FirstThreeAudit {
  /** 0–10 audit proxy. NOT a judge score. */
  proxyScore: number;
  checks: FirstThreeCheck[];
  /** Failing checks ranked by impact (weight desc, stable order). */
  rankedFixes: Array<{ id: FirstThreeCheckId; impact: number; fix: string }>;
  /** Hook scene-1 binding audit (batch 15C); proxy weights unchanged. */
  binding: HookBindingAudit;
  shapeNote: string;
  label: string;
}

const FIRST_THREE_LABEL =
  'First-3-seconds AUDIT PROXY (batch 14C, deterministic checklist) — not a judge score, not a retention prediction. Judge hook has scored 3/10 live while checklist items passed; treat this as a floor-raising checklist, never as evidence the hook works.';

const MOTION_WORDS =
  /\b(push|zoom|pan|tilt|walk|run|pour|open|close|tear|cut|spin|type|typing|scroll|swipe|lift|drop|shake|wave|point|raise|lower|slide|flip|count|write|draw|stir|chop|fold|unfold|enter|exit|approach|reveal|flash|move|moving|motion|flipping|counting|scrolling|tapping|pressing)\b/i;

const SHAPE_NOTES: Record<string, string> = {
  verdict_5:
    'verdict_5: five verdict lines; tight_words cadence gives a scene boundary ~2.4s, long_scenes (2.8–3.2s) needs the documented mid-point interrupt to land by 3s.',
  tight_words:
    'tight_words: 2.2–2.6s cadence — the scene-1 boundary itself is the pattern interrupt if scene 2 exists.',
  long_scenes:
    'long_scenes: 2.8–3.2s scenes — a boundary alone may miss 3s; the mid-point interrupt must be explicit.',
  two_tier:
    'two_tier: captions carry the complete verdict phrase — sound-off legibility is the load-bearing check for this shape.',
  classic_terse:
    'classic_terse: terse points, one visual swap per point — motion + boundary interrupt carry the opening.',
};

export function auditFirstThreeSeconds(rawInput: FirstThreeInput): FirstThreeAudit {
  // Batch 54: forged/partial input degrades to failing checks, never throws.
  const raw: Record<string, unknown> = isRec(rawInput) ? rawInput : {};
  const base = sanitizeFloorRun(raw);
  const box = (v: unknown): { x: number; y: number; width: number; height: number } | undefined =>
    isRec(v) && [v.x, v.y, v.width, v.height].every(
      (n) => typeof n === 'number' && Number.isFinite(n))
      ? { x: v.x as number, y: v.y as number, width: v.width as number, height: v.height as number }
      : undefined;
  const input: FirstThreeInput = {
    shape: safeFloorText(raw.shape).slice(0, 60) || undefined,
    niche: base.niche,
    topic: base.topic,
    buyerDetail: base.buyerDetail,
    hook: base.hook,
    scene1: base.scene1,
    scenes: base.scenes,
    patternInterruptAtSec: typeof raw.patternInterruptAtSec === 'number'
      && Number.isFinite(raw.patternInterruptAtSec) && raw.patternInterruptAtSec >= 0
      ? raw.patternInterruptAtSec : undefined,
    coverBoxes: Array.isArray(raw.coverBoxes)
      ? raw.coverBoxes.filter((b) => isRec(b)
          && typeof b.y === 'number' && Number.isFinite(b.y)
          && typeof b.height === 'number' && Number.isFinite(b.height))
          .map((b) => ({
            label: safeFloorText((b as Record<string, unknown>).label).slice(0, 60) || 'cover element',
            y: (b as Record<string, unknown>).y as number,
            height: (b as Record<string, unknown>).height as number,
          }))
      : undefined,
    captionBox: box(raw.captionBox),
    geometrySource: safeFloorText(raw.geometrySource).slice(0, 80) || undefined,
  };
  const checks: FirstThreeCheck[] = [];
  const add = (
    id: FirstThreeCheckId,
    pass: boolean,
    evidence: string,
    fix: string
  ) =>
    checks.push({
      id,
      pass,
      weight: FIRST_THREE_WEIGHTS[id],
      evidence,
      fix: pass ? '' : fix,
    });

  const triple = auditFirstSecondStake({
    hook: input.hook,
    scene: input.scene1,
    visualKind: input.scene1.visualKind === 'hook_card' ? 'hook_card' : 'footage',
    hookCardText: input.scene1.hookCardText,
    buyerDetail: input.buyerDetail,
  });
  const channel = (name: 'spoken' | 'onScreen' | 'visual') =>
    triple.channels.find((c) => c.channel === name)!;

  add(
    'triple_stake_spoken',
    channel('spoken').pass,
    channel('spoken').evidence,
    channel('spoken').directive
  );
  add(
    'triple_stake_on_screen',
    channel('onScreen').pass,
    channel('onScreen').evidence,
    channel('onScreen').directive
  );
  add(
    'triple_stake_visual',
    channel('visual').pass,
    channel('visual').evidence,
    channel('visual').directive
  );

  // Pattern interrupt by 3s: explicit mid-scene interrupt wins;
  // otherwise the first scene boundary is the observable proxy
  // (brainRules open-loop read). No scene 2 = no boundary.
  const boundarySec =
    input.scenes.length >= 2 ? input.scenes[0].durationSec : null;
  const interruptSec =
    typeof input.patternInterruptAtSec === 'number'
      ? input.patternInterruptAtSec
      : boundarySec;
  add(
    'pattern_interrupt_by_3s',
    interruptSec !== null && interruptSec <= 3,
    interruptSec === null
      ? 'No pattern interrupt observable: no explicit interrupt time and no second scene to bound scene 1.'
      : `First pattern interrupt at ${interruptSec}s (${typeof input.patternInterruptAtSec === 'number' ? 'explicit mid-scene interrupt' : 'scene-1 boundary'}) against the 3s mark.`,
    'Land a pattern interrupt by 3s: cut to scene 2 inside 3s, or place an explicit mid-scene interrupt (visual swap / punch-in / caption flip) at or before 3s — long_scenes shapes must schedule it, not hope the boundary lands.'
  );

  // Cover-grid safety: absent geometry fails honestly — covers
  // cannot be fixed after upload (brainRules cover read).
  const coverViolations = input.coverBoxes?.length
    ? coverGridCropViolations(input.coverBoxes)
    : null;
  const geometryNote = input.geometrySource
    ? ` Geometry source: ${input.geometrySource} (renderer layout inputs, not rendered pixels).`
    : '';
  add(
    'cover_grid_safe',
    coverViolations !== null && coverViolations.length === 0,
    (coverViolations === null
      ? 'No cover geometry supplied — grid-crop safety unmeasured, not assumed.'
      : coverViolations.length === 0
        ? `All ${input.coverBoxes!.length} cover element(s) inside the profile-grid safe band (rows 480–1640): ${input.coverBoxes!.map((b) => `${b.label} y ${Math.round(b.y)}–${Math.round(b.y + b.height)}`).join(', ')}.`
        : coverViolations.map((v) => v.message).join(' ')) + geometryNote,
    'Move every cover element (hook text, face, stake figure) inside rows 480–1640 of the 1080x1920 canvas and supply the cover boxes to this audit; covers cannot be fixed after upload.'
  );

  // Sound-off legibility: muted viewer must read stake at frame one,
  // caption within reading-rate budget, geometry inside safe zones
  // when supplied. (On-screen stake alone is the triple check above;
  // this adds readability + placement.)
  const caption = (input.scene1.onScreenCaption ?? '').trim();
  const captionWords = caption ? caption.split(/\s+/).filter(Boolean).length : 0;
  const scene1Sec = input.scenes[0]?.durationSec ?? 0;
  const readingOk =
    captionWords > 0 &&
    captionWords <= 12 &&
    (scene1Sec === 0 || scene1Sec / captionWords >= 0.3);
  const zoneViolations = input.captionBox
    ? safeZoneViolations(input.captionBox, 'all')
    : [];
  // Batch 17: absent caption geometry is unchecked placement, not
  // a pass — same honesty rule as cover geometry above. Callers
  // must supply the real rendered caption box, never a hardcoded
  // assumed-safe box.
  const soundOffPass =
    channel('onScreen').pass &&
    readingOk &&
    Boolean(input.captionBox) &&
    zoneViolations.length === 0;
  add(
    'sound_off_legibility',
    soundOffPass,
    [
      channel('onScreen').pass
        ? 'muted viewer sees stake at frame one'
        : 'muted viewer sees no stake at frame one',
      captionWords === 0
        ? 'no scene-1 caption'
        : `caption ${captionWords} word(s)${scene1Sec ? ` over ${scene1Sec}s (${(scene1Sec / captionWords).toFixed(2)}s/word, floor 0.30)` : ''}`,
      input.captionBox
        ? zoneViolations.length
          ? `caption box x=${Math.round(input.captionBox.x)} y=${Math.round(input.captionBox.y)} w=${Math.round(input.captionBox.width)} h=${Math.round(input.captionBox.height)}; safe-zone violations: ${zoneViolations.join('; ')}`
          : `caption box x=${Math.round(input.captionBox.x)} y=${Math.round(input.captionBox.y)} w=${Math.round(input.captionBox.width)} h=${Math.round(input.captionBox.height)} inside all-platform safe zones`
        : 'caption geometry not supplied — placement unmeasured, not assumed safe',
    ].join('; ') + '.' + geometryNote,
    'Make the muted first second legible: stake-bearing hook/caption at frame one, caption <=12 words at >=0.3s/word, placed inside the safe zones (clear of top HUD, bottom UI, and the button column).'
  );

  // Motion in first scene: explicit flag wins; else motion language
  // in the shot description (description read, not a sourced clip).
  const motionPass =
    input.scenes[0]?.hasMotion === true ||
    input.scene1.visualKind === 'creator' ||
    MOTION_WORDS.test(input.scene1.visualDescription ?? '');
  add(
    'motion_first_scene',
    motionPass,
    motionPass
      ? 'Scene 1 carries motion (flag, creator take, or motion in the shot description — description read, sourcing judged downstream).'
      : 'Scene 1 reads static: no motion flag, no creator take, no motion in the shot description (firstSecondChecklist static-open shape).',
    'Open on motion: a creator take, a moving premise/stock shot, or a push-in on the hook card — a static first scene spends the scroll-stop moment standing still.'
  );

  const proxyScore =
    Math.round(
      checks.filter((c) => c.pass).reduce((sum, c) => sum + c.weight, 0) * 10
    ) / 10;
  const rankedFixes = checks
    .filter((c) => !c.pass)
    .map((c, i) => ({ id: c.id, impact: c.weight, fix: c.fix, order: i }))
    .sort((a, b) => b.impact - a.impact || a.order - b.order)
    .map(({ id, impact, fix }) => ({ id, impact, fix }));

  return {
    proxyScore,
    checks,
    rankedFixes,
    binding: auditHookScene1Binding({
      hook: input.hook,
      scene1: input.scene1,
      niche: input.niche,
      topic: input.topic,
      buyerDetail: input.buyerDetail,
    }),
    shapeNote:
      (input.shape && Object.prototype.hasOwnProperty.call(SHAPE_NOTES, input.shape)
        ? SHAPE_NOTES[input.shape] : undefined) ??
      `Shape "${input.shape ?? 'unspecified'}": weights are shape-fixed for comparability; interrupt/motion expectations follow the opening cadence of the shape.`,
    label: FIRST_THREE_LABEL,
  };
}

// ---------------------------------------------------------------------------
// 4. Hook scene-1 binding audit (batch 15C)
// ---------------------------------------------------------------------------
//
// Triple-stake (batch 12/13) judges each channel for stake PRESENCE;
// a channel can carry *a* stake that is not *the hook's* stake —
// hook "₹40,000 idle" over a caption about rent, a spoken line about
// fees, and stock of a desk sharing one premise word. Hook stayed 3
// live under exactly that masking. This audit binds channels to the
// hook itself: the hook's stake figure / niche stake slots (batch 14
// nicheGenerality grammar, per niche shape) must be traceable in the
// scene-1 spoken line, caption, and visual. Deterministic fallback
// when unbound: the designed hook card carrying the hook + stake line
// verbatim (disclosed, passes as a card never as footage); with no
// stake anywhere it stays failing and asks the buyer — never invents.

export interface HookBindingChannel {
  channel: 'spoken' | 'caption' | 'visual';
  bound: boolean;
  evidence: string;
  /** Hook stake elements not traceable in this channel. */
  missing: string[];
}

export interface HookBindingAudit {
  /** True only when spoken, caption and visual all bind to the hook stake. */
  bound: boolean;
  niche: NicheId | null;
  /** Stake elements extracted from the hook (figure + niche slots). */
  stakeElements: string[];
  channels: HookBindingChannel[];
  unbound: Array<'spoken' | 'caption' | 'visual'>;
  fallback:
    | { kind: 'none_needed'; note: string }
    | { kind: 'hook_card'; plan: HookCardPlan; note: string }
    | { kind: 'needs_buyer_stake'; ask: string; note: string };
  label: string;
}

const HOOK_BINDING_LABEL =
  'Deterministic hook scene-1 binding audit (batch 15C, n=1 labelling: hook-3 trajectory) — traceability of the hook stake into spoken/caption/visual, not a judge score and not a retention prediction. Visual binding reads the shot description / visual kind, not a rendered frame.';

const BINDING_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with',
  'your', 'you', 'it', 'is', 'are', 'not', 'no', 'this', 'that', 'why',
  'how', 'what', 'when', 'reasons', 'ways', 'steps', 'things', 'tips',
]);

function bindingTokens(text: string): string[] {
  return (text ?? '')
    .toLowerCase()
    .replace(/[₹$£€]/g, ' ')
    .split(/[^a-z0-9%]+/)
    .filter(Boolean);
}

function bindingStem(word: string): string {
  if (/^\d/.test(word)) return word.replace(/,/g, '');
  let w = word;
  if (w.length > 4 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`;
  else if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s')) w = w.slice(0, -1);
  return w;
}

function bindingContentStems(text: string): Set<string> {
  return new Set(
    bindingTokens(text)
      .filter((t) => t.length > 2 && !BINDING_STOPWORDS.has(t))
      .map(bindingStem),
  );
}

/** Numeric values in text, digits or spelled ("forty thousand" -> 40000). */
function bindingNumbers(text: string): Set<number> {
  const values = new Set<number>();
  for (const m of (text ?? '').matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    values.add(Number(m[0].replace(/,/g, '')));
  }
  const words: Record<string, number> = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
    eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14,
    fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
    eighty: 80, ninety: 90,
  };
  const scales: Record<string, number> = {
    hundred: 100, thousand: 1000, lakh: 100000, million: 1000000, crore: 10000000,
  };
  let current: number | null = null;
  let total = 0;
  const flush = () => {
    if (current !== null || total > 0) values.add(total + (current ?? 0));
    current = null;
    total = 0;
  };
  for (const token of bindingTokens(text)) {
    if (token in words) current = (current ?? 0) + words[token];
    else if (token in scales) {
      if (scales[token] === 100) {
        current = (current ?? 1) * 100;
      } else {
        // thousand/lakh/crore close a group; a following hundreds
        // group adds on ("eleven thousand five hundred" = 11500).
        total += (current ?? 1) * scales[token];
        current = null;
      }
    } else if (current !== null || total > 0) flush();
  }
  flush();
  return values;
}

export function auditHookScene1Binding(input: {
  hook: string;
  scene1: FloorScene1;
  /** Niche id or label/topic to resolve the stake grammar from. */
  niche?: string | null;
  topic?: string | null;
  /** Buyer-supplied detail; only its verbatim stake may fill the card. */
  buyerDetail?: string | null;
}): HookBindingAudit {
  // Batch 54: forged/partial input reads unbound, never throws;
  // unsafe text is withheld before it can reach evidence or a card.
  const base = sanitizeFloorRun(isRec(input) ? input : {});
  const safeInput = {
    hook: base.hook, scene1: base.scene1, niche: base.niche,
    topic: base.topic, buyerDetail: base.buyerDetail,
  };
  const hook = safeInput.hook.trim();
  const niche = resolveNicheId(safeInput.niche ?? safeInput.topic ?? hook);
  const hookStake = niche ? detectNicheStake(niche, hook) : null;
  const figure = hookStakeFigure(hook);
  const stakeElements = [
    ...(figure ? [figure] : []),
    ...(hookStake?.slots.map((s) => s.verbatim) ?? []),
  ].filter((v, i, a) => a.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === i);
  const hookNumbers = bindingNumbers(hook);
  // A bare list count ("3 squat mistakes") is the format, not stake:
  // it must not bind a channel that merely repeats the count.
  const listCount = hook.match(
    /^\s*(\d+)\s+(?:reasons|ways|steps|things|tips|mistakes|errors|signs|habits|foods|exercises|rules|lessons|questions)\b/i,
  );
  if (listCount && !(figure ?? '').includes(listCount[1])) {
    hookNumbers.delete(Number(listCount[1]));
  }
  const hookStems = bindingContentStems(hook);
  // A hook with no stake of its own cannot bind: partial niche slots
  // ("cash", "cafe") are topic words, not stake. Channels carrying
  // the buyer stake under a generic hook are still unbound — the
  // fallback card puts that stake into the hook itself.
  const hookHasStake = figure !== null || hookStake?.hasStake === true;

  const channelRead = (
    channel: HookBindingChannel['channel'],
    text: string,
  ): HookBindingChannel => {
    const stems = bindingContentStems(text);
    const numbers = bindingNumbers(text);
    const sharedNumber = [...hookNumbers].some((n) => numbers.has(n));
    const sharedStems = [...hookStems].filter((s) => stems.has(s));
    const slotHits = (hookStake?.slots ?? []).filter((slot) => {
      const slotStems = bindingContentStems(slot.verbatim);
      const slotNumbers = bindingNumbers(slot.verbatim);
      return (
        [...slotNumbers].some((n) => numbers.has(n)) ||
        (slotStems.size > 0 && [...slotStems].every((s) => stems.has(s)))
      );
    });
    const channelStake = niche ? detectNicheStake(niche, text) : null;
    // Bound when the hook's figure is traceable, or every niche slot
    // of the hook is present, or the channel carries the niche stake
    // shape AND shares hook content (same stake, reworded).
    const bound =
      hookHasStake &&
      (sharedNumber ||
      (hookStake !== null && hookStake.slots.length > 0 && slotHits.length === hookStake.slots.length) ||
      (channelStake?.hasStake === true && sharedStems.length > 0));
    const missing = bound
      ? []
      : stakeElements.length
        ? stakeElements
        : ['hook stake (none detected in the hook itself)'];
    return {
      channel,
      bound,
      evidence: bound
        ? `${channel} binds to the hook stake (${sharedNumber ? 'figure traceable' : slotHits.length ? `niche slot(s) ${slotHits.map((s) => s.slot).join(', ')} present` : `${niche} stake shape with shared hook content ${sharedStems.join(', ')}`}).`
        : !hookHasStake
          ? `the hook itself carries no ${niche ?? 'detected'} stake${hookStake ? ` (missing ${hookStake.missing.join(', ')})` : ''}, so ${channel} cannot bind to it — a generic hook over stakeful channels is still a generic hook.`
          : `${channel} does not carry the hook stake${stakeElements.length ? ` (${stakeElements.join(' / ')})` : ''} — shared hook content: ${sharedStems.join(', ') || 'none'}${channelStake ? `; ${niche} stake read: ${channelStake.hasStake ? 'stake present but not the hook\u2019s' : `missing ${channelStake.missing.join(', ')}`}` : ''}.`,
      missing,
    };
  };

  const spoken = channelRead('spoken', safeInput.scene1.voiceoverLine ?? '');
  const caption = channelRead('caption', safeInput.scene1.onScreenCaption ?? '');

  // Visual: creator/proof/premise-rung material is real/designed/
  // premise-judged in sourcing; a hook card binds only when the card
  // text itself carries the stake; stock/text/unknown must name the
  // stake in the shot description (description read, disclosed).
  const kind = safeInput.scene1.visualKind ?? 'unknown';
  let visual: HookBindingChannel;
  if (kind === 'creator' || kind === 'proof' || kind === 'premise') {
    visual = {
      channel: 'visual',
      bound: hookHasStake,
      evidence: hookHasStake
        ? `scene-1 visual is ${kind} material covering the hook stake (real/designed/premise-judged in sourcing; this audit does not re-judge the frame).`
        : `scene-1 visual is ${kind} material but the hook itself carries no detected stake to bind to.`,
      missing: hookHasStake ? [] : ['hook stake (none detected in the hook itself)'],
    };
  } else if (kind === 'hook_card') {
    const cardText = `${hook} ${safeInput.scene1.hookCardText ?? ''}`;
    const card = channelRead('visual', cardText);
    // Batch 13 guarantee: a card carrying a buyer stake line binds
    // the VISUAL channel even under a generic hook (the hook itself
    // stays unbound on spoken/caption until it carries the stake).
    const cardCarriesStake =
      hookStakeFigure(safeInput.scene1.hookCardText ?? '') !== null ||
      (niche !== null &&
        detectNicheStake(niche, safeInput.scene1.hookCardText ?? '').hasStake);
    visual = {
      ...card,
      bound: card.bound || cardCarriesStake,
      missing: card.bound || cardCarriesStake ? [] : card.missing,
      evidence:
        card.bound || cardCarriesStake
          ? `scene-1 is a designed hook card carrying ${hookHasStake ? 'the hook stake' : 'a buyer-verbatim stake line'} verbatim — binds as a card, never as footage.${hookHasStake ? '' : ' The hook text itself remains generic and unbound.'}`
          : `scene-1 hook card does not carry a detected stake. ${card.evidence}`,
    };
  } else {
    visual = channelRead('visual', safeInput.scene1.visualDescription ?? '');
    if (!visual.bound) {
      visual = {
        ...visual,
        evidence: `${visual.evidence} Visual kind "${kind}" is not creator/proof/premise material, so the shot description itself must name the stake.`,
      };
    }
  }

  const channels = [spoken, caption, visual];
  const unbound = channels.filter((c) => !c.bound).map((c) => c.channel);
  const bound = unbound.length === 0;

  let fallback: HookBindingAudit['fallback'];
  if (bound) {
    fallback = { kind: 'none_needed', note: 'Hook stake binds across spoken, caption and visual; no fallback applied.' };
  } else {
    const buyerStake = niche && safeInput.buyerDetail ? detectNicheStake(niche, safeInput.buyerDetail) : null;
    // Buyer-verbatim stake line: niche-detected detail, else the
    // buyer sentence carrying a figure (detectors are thin for
    // comedy/education — batch 14 remaining item 8). Words are the
    // buyer's, word-boundary capped, never authored here.
    const figureSentence = safeInput.buyerDetail
      ? safeInput.buyerDetail
          .split(/(?<=[.!?;])\s+/)
          .map((s) => s.trim())
          .find((s) => hookStakeFigure(s))
      : undefined;
    const rawStakeLine =
      buyerStake?.hasStake && safeInput.buyerDetail
        ? safeInput.buyerDetail.trim()
        : figureSentence ?? null;
    const stakeLine = rawStakeLine
      ? rawStakeLine.length <= 140
        ? rawStakeLine
        : rawStakeLine.slice(0, rawStakeLine.lastIndexOf(' ', 140))
      : null;
    if (hook && (stakeElements.length > 0 || stakeLine)) {
      const plan = buildHookCardPlan(
        hook,
        `hook scene-1 binding failed on ${unbound.join(', ')} (batch 15C)`,
        { stakeLine },
      );
      fallback = {
        kind: 'hook_card',
        plan,
        note: `Deterministic fallback (disclosed): scene 1 becomes the designed hook card carrying the hook${stakeLine ? ' plus the buyer-supplied stake line' : ''} verbatim, superseded only by creator/proof/premise-verified material. Unbound channel(s): ${unbound.join(', ')}. The card binds as a card, never as footage; no figure invented.`,
      };
    } else {
      const ask = niche
        ? getNicheProfile(niche)?.stakeGrammar.askBuyerFor ?? 'Supply the concrete stake (figure, cost, or outcome) in your own words.'
        : 'Supply the concrete stake (figure, cost, or outcome) in your own words.';
      fallback = {
        kind: 'needs_buyer_stake',
        ask,
        note: `No stake detected in the hook${safeInput.buyerDetail ? ' or buyer detail' : ''} to bind or to put on a hook card — channel(s) ${unbound.join(', ')} stay failing and disclosed. Ask: ${ask} Never invent a figure to fill the card.`,
      };
    }
  }

  return { bound, niche, stakeElements, channels, unbound, fallback, label: HOOK_BINDING_LABEL };
}
