/**
 * Batch 22C — multi-reference style blend (spec'd in
 * docs/batch21-clipfinder-stock-package.md "Multi-reference style
 * blend" and docs/batch21-reference-mode.md; built dry, local only).
 *
 * Blend the STRUCTURE of 2–3 reference reels — weighted rhythm,
 * caption grammar, hook shape and beat/tempo profile — into one
 * blended profile plus a synthetic ReferenceStructure that the
 * existing planRecreation() can plan the buyer's own material onto.
 *
 * Non-negotiable rules (inherited, never weakened):
 * - Copy structure, NEVER content. No reference words, captions,
 *   footage ids/URLs or music identity enter the blended profile or
 *   the synthetic structure (its auditOnly is empty by design). The
 *   per-source material-edit audit runs against each ORIGINAL
 *   structure, so copying from any one source still rejects.
 * - References are analysis input only: labelled
 *   third_party_reference / licence unknown. A blend grants no
 *   licence and no reference media is ever rendered into output.
 * - Every conflict between sources (caption position, hook shape,
 *   tempo spread, pacing spread…) is resolved by a disclosed rule
 *   (weighted vote / weighted mean / weighted resample) and listed
 *   in `conflicts` with the per-source values and the margin.
 * - A blended BPM is a weighted average of reference tempos, NOT a
 *   measured track. No beat map is fabricated from other tracks:
 *   beatTimesSec is empty and cut-on-beat is null (unmeasured) for
 *   the buyer's eventual track; the references' own cut-on-beat
 *   average is reported separately, labelled as such.
 * - Missing signals stay missing: a dimension no source measured
 *   blends to "unknown"/null and is disclosed, never guessed.
 * - Pure/deterministic: no I/O, no network, no quota, no Date.now.
 *   Every output is pending_creator_approval, autoPublish false.
 */
import {
  auditRecreation,
  planRecreation,
  type BuyerRecreationInput,
  type CaptionAnimationClass,
  type CaptionPosition,
  type CaptionSizeClass,
  type HookShapePattern,
  type RecreationAudit,
  type RecreationPlan,
  type ReferenceSceneStructure,
  type ReferenceStructure,
  type SceneRole,
  type TextZone,
} from './referenceReel';
import { hasUnsafeClaimText, CLEARANCE_CLAIM_SOURCE } from './proofCard';

export const MULTI_REFERENCE_BLEND_VERSION =
  'multi-reference-blend-v1-2026-12-14-batch22';
export const MIN_BLEND_SOURCES = 2;
export const MAX_BLEND_SOURCES = 3;

export type BlendDimension = 'rhythm' | 'caption' | 'hook' | 'beat';
// Batch 60: frozen — a mutated dimension table used to rewire
// which dimensions blend (and their weight normalisation).
export const BLEND_DIMENSIONS: readonly BlendDimension[] = Object.freeze([
  'rhythm',
  'caption',
  'hook',
  'beat',
]);

export interface BlendSourceInput {
  /** Caller-stable id for provenance/conflict reports. */
  id: string;
  label?: string;
  structure: ReferenceStructure;
  /** Overall weight (default 1). Normalised per dimension. */
  weight?: number;
  /**
   * Per-dimension override weights, e.g. pacing from A, captions
   * from B: A { rhythm: 3 }, B { caption: 3 }. A 0 excludes the
   * source from that dimension (disclosed in provenance).
   */
  dimensionWeights?: Partial<Record<BlendDimension, number>>;
}

export interface BlendOptions {
  /** Buyer-chosen total; default is the weighted reference total. */
  targetDurationSec?: number;
  /** Buyer-chosen scene count; default weighted reference count. */
  targetSceneCount?: number;
}

export interface BlendConflict {
  dimension: BlendDimension;
  field: string;
  /** Per-source values, keyed by source id, as supplied/measured. */
  values: Record<string, string>;
  resolution:
    | 'weighted_vote'
    | 'weighted_mean'
    | 'weighted_resample'
    | 'excluded_unknown';
  chosen: string;
  /** Winner share minus runner-up share (votes), or spread (means). */
  margin: number;
  disclosure: string;
}

export interface BlendSourceProvenance {
  id: string;
  label: string | null;
  sourceUrl: string | null;
  creatorHandle: string | null;
  /** References never transfer rights. Always this label. */
  licenceState: 'third_party_reference_licence_unknown';
  sceneCount: number;
  totalDurationSec: number;
  missingSignals: string[];
  /** Normalised weight actually used, per dimension (sums to 1). */
  normalisedWeights: Record<BlendDimension, number>;
}

export interface BlendedProfile {
  rhythm: {
    totalDurationSec: number;
    sceneCount: number;
    /** Blended per-scene durations (weighted resample), sums to total. */
    sceneDurationsSec: number[];
    medianShotSec: number;
    meanShotSec: number;
    minShotSec: number;
    maxShotSec: number;
    cutsPerMin: number;
    hookHoldSec: number;
  };
  caption: {
    position: CaptionPosition;
    sizeClass: CaptionSizeClass;
    animationClass: CaptionAnimationClass;
    medianCaptionWords: number;
    captionsPerScene: number;
  };
  hook: {
    pattern: HookShapePattern;
    first3SecSceneCount: number;
    hookHoldSec: number;
    firstCaptionWordCount: number;
    evidence: string;
  };
  beat: {
    /** Weighted reference tempo; null when no source measured one. */
    bpm: number | null;
    bpmBasis:
      | 'weighted_blend_of_measured'
      | 'weighted_blend_including_derived'
      | 'missing';
    bpmContributors: string[];
    /** References' own cut-on-beat average — NOT a prediction. */
    referenceCutOnBeatRatio: number | null;
    note: string;
  };
  textZones: { zone: TextZone; sceneShare: number }[];
}

export interface MultiReferenceBlend {
  version: string;
  ok: boolean;
  errors: string[];
  sources: BlendSourceProvenance[];
  profile: BlendedProfile | null;
  /**
   * Synthetic structure for planRecreation(). auditOnly is EMPTY:
   * reference content is never carried into a blend. Audit a plan
   * with auditBlendPlan() against each original source instead.
   */
  blendedStructure: ReferenceStructure | null;
  conflicts: BlendConflict[];
  disclosures: string[];
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

function cleanId(value: unknown): string {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120)
    : '';
}

function usableWeight(value: unknown): number | null {
  // Batch 60: weights are bounded [0, 100]; a forged 1e9 weight
  // repairs (disclosed) instead of silently owning the blend.
  return typeof value === 'number' && Number.isFinite(value) &&
      value >= 0 && value <= 100
    ? value
    : null;
}

// ---------------------------------------------------------------------------
// Batch 60 (batch59 hunt #2): source validation at the owner.
// auditBlendPlan([]) used to verdict 'pass' with nothing audited;
// phone id/label/sourceUrl/creatorHandle blended ok:true verbatim;
// a forged minimal structure threw; targetDurationSec 1e9 was
// ok:true. Every input is now validated bounded and claim-free
// (proofCard hasUnsafeClaimText + the broader clearance set, as in
// referenceReel) before any blend/audit math runs, errors are
// generic per-source-index wording, and offending text is withheld,
// never echoed. Extracted structures (extractReferenceStructure)
// and this module's own synthetic blended structure both satisfy
// the validator, so legitimate blends are unchanged.
// ---------------------------------------------------------------------------

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
// Batch 61: unified onto proofCard CLEARANCE_CLAIM_SOURCE (single source).
const BLEND_CLEARANCE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
const BLEND_INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const blendUnsafeText = (v: unknown): boolean =>
  typeof v === 'string' && v.length > 0 &&
  (BLEND_INVISIBLE.test(v) || hasUnsafeClaimText(v) ||
    BLEND_CLEARANCE.test(v.replace(new RegExp(BLEND_INVISIBLE, 'gu'), '')));
/** Bounded, non-empty, claim-free text — the only text echoed. */
const safeBlendText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max &&
  !/[\u0000-\u001f\u007f]/.test(v) && !blendUnsafeText(v);
const optionalBlendText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || safeBlendText(v, max);
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const safeTextList = (v: unknown, maxItems: number, maxChars: number): boolean =>
  Array.isArray(v) && v.length <= maxItems &&
  v.every((t) => typeof t === 'string' && t.length <= maxChars &&
    !blendUnsafeText(t));
const oneOf = (v: unknown, allowed: readonly string[]): boolean =>
  typeof v === 'string' && allowed.includes(v);

const CAPTION_POSITIONS = ['top', 'center', 'lower_third', 'bottom', 'unknown'] as const;
const CAPTION_SIZES = ['small', 'medium', 'large', 'unknown'] as const;
const CAPTION_ANIMATIONS = [
  'static', 'pop', 'word_stagger', 'karaoke', 'typewriter', 'mask_rise', 'unknown',
] as const;
const TEXT_ZONES = [
  'top_left', 'top_center', 'top_right', 'center',
  'lower_left', 'lower_center', 'lower_right', 'bottom_center', 'unknown',
] as const;
const HOOK_PATTERNS = [
  'single_hold', 'rapid_montage', 'question_hook', 'number_hook',
  'caption_first', 'unknown',
] as const;
const SCENE_ROLES = [
  'hook', 'setup', 'point', 'proof', 'demo', 'payoff', 'cta', 'hook_payoff',
] as const;

function safeBlendUrl(v: unknown): boolean {
  if (v === null) return true;
  if (!safeBlendText(v, 2048)) return false;
  try {
    const url = new URL(v);
    return (url.protocol === 'http:' || url.protocol === 'https:') &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Deep structure validation: every field the blend/audit reads. */
function isValidBlendStructure(v: unknown): v is ReferenceStructure {
  if (!isRecord(v) || v.ok !== true) return false;
  if (!safeTextList(v.errors, 100, 2000) || (v.errors as unknown[]).length > 0) {
    return false;
  }
  // The synthetic structure's disclosure carries the version stamp
  // whose date digits trip the phone-shaped scan; strip that exact
  // constant only (same carve-out as the batch59 guard).
  const disclosures = Array.isArray(v.disclosures)
    ? v.disclosures.map((d) => typeof d === 'string'
        ? d.split(MULTI_REFERENCE_BLEND_VERSION).join('blend-version')
        : d)
    : v.disclosures;
  if (!safeTextList(v.missingSignals, 50, 100) ||
      !safeTextList(disclosures, 100, 2000)) return false;
  if (!isRecord(v.source) || !safeBlendUrl(v.source.sourceUrl) ||
      !optionalBlendText(v.source.title, 300) ||
      !optionalBlendText(v.source.creatorHandle, 120)) return false;
  if (!finiteIn(v.totalDurationSec, 0.01, 600) ||
      !intIn(v.sceneCount, 1, 200) ||
      !Array.isArray(v.scenes) || v.scenes.length !== v.sceneCount) {
    return false;
  }
  let lastEnd = 0;
  for (let i = 0; i < v.scenes.length; i++) {
    const sc = v.scenes[i];
    if (!isRecord(sc) || sc.index !== i ||
        !finiteIn(sc.startSec, 0, 600) || !finiteIn(sc.endSec, 0, 600) ||
        !(sc.endSec > sc.startSec) ||
        !finiteIn(sc.durationSec, 0.01, 600) ||
        Math.abs(sc.durationSec - (sc.endSec - sc.startSec)) > 0.011 ||
        !oneOf(sc.role, SCENE_ROLES) ||
        !oneOf(sc.captionPosition, CAPTION_POSITIONS) ||
        !oneOf(sc.captionSizeClass, CAPTION_SIZES) ||
        !oneOf(sc.captionAnimationClass, CAPTION_ANIMATIONS) ||
        !intIn(sc.captionWordCount, 0, 500) ||
        typeof sc.hasCaption !== 'boolean' ||
        !Array.isArray(sc.textZones) || sc.textZones.length > 9 ||
        !sc.textZones.every((z) => oneOf(z, TEXT_ZONES)) ||
        new Set(sc.textZones).size !== sc.textZones.length ||
        !(sc.cutBeatOffsetSec === null || finiteIn(sc.cutBeatOffsetSec, 0, 600)) ||
        !(sc.cutOnBeat === null || typeof sc.cutOnBeat === 'boolean')) {
      return false;
    }
    lastEnd = Math.max(lastEnd, sc.endSec);
  }
  if (v.totalDurationSec + 0.011 < lastEnd) return false;
  const rhythm = v.cutRhythm;
  if (!isRecord(rhythm) ||
      !finiteIn(rhythm.medianShotSec, 0, 600) ||
      !finiteIn(rhythm.meanShotSec, 0, 600) ||
      !finiteIn(rhythm.minShotSec, 0, 600) ||
      !finiteIn(rhythm.maxShotSec, 0, 600) ||
      !finiteIn(rhythm.cutsPerMin, 0, 10000) ||
      !finiteIn(rhythm.hookHoldSec, 0, 600) ||
      !Array.isArray(rhythm.cutTimesSec) ||
      rhythm.cutTimesSec.length > 199 ||
      !rhythm.cutTimesSec.every((t) => finiteIn(t, 0, 600))) return false;
  const caption = v.captionStyle;
  if (!isRecord(caption) ||
      !oneOf(caption.dominantPosition, CAPTION_POSITIONS) ||
      !oneOf(caption.dominantSizeClass, CAPTION_SIZES) ||
      !oneOf(caption.dominantAnimationClass, CAPTION_ANIMATIONS) ||
      !finiteIn(caption.medianCaptionWords, 0, 500) ||
      !finiteIn(caption.captionsPerScene, 0, 20)) return false;
  const hook = v.hookShape;
  if (!isRecord(hook) || !oneOf(hook.pattern, HOOK_PATTERNS) ||
      // Weighted mean in a synthetic blend, integer when extracted.
      !finiteIn(hook.first3SecSceneCount, 0, 200) ||
      !finiteIn(hook.hookHoldSec, 0, 600) ||
      !intIn(hook.firstCaptionWordCount, 0, 500) ||
      !optionalBlendText(hook.evidence, 1000)) return false;
  const bgm = v.bgm;
  if (!isRecord(bgm) || typeof bgm.present !== 'boolean' ||
      !(bgm.bpm === null || finiteIn(bgm.bpm, 40, 220)) ||
      !oneOf(bgm.bpmSource, ['measured', 'derived_from_beats', 'missing']) ||
      (bgm.bpm === null) !== (bgm.bpmSource === 'missing') ||
      !Array.isArray(bgm.beatTimesSec) || bgm.beatTimesSec.length > 20000 ||
      !bgm.beatTimesSec.every((t) => finiteIn(t, 0, 600)) ||
      !(bgm.beatConfidence === null || finiteIn(bgm.beatConfidence, 0, 1)) ||
      !(bgm.cutOnBeatRatio === null || finiteIn(bgm.cutOnBeatRatio, 0, 1)) ||
      !finiteIn(bgm.cutOnBeatToleranceSec, 0, 1) ||
      !optionalBlendText(bgm.note, 1000)) return false;
  if (!Array.isArray(v.textZones) || v.textZones.length > 9 ||
      !v.textZones.every((z) => isRecord(z) && oneOf(z.zone, TEXT_ZONES) &&
        finiteIn(z.sceneShare, 0, 1)) ||
      new Set(v.textZones.map((z) => (z as Record<string, unknown>).zone)).size !==
        v.textZones.length) return false;
  const auditOnly = v.auditOnly;
  if (!isRecord(auditOnly) ||
      !safeTextList(auditOnly.captionTexts, 200, 500) ||
      !safeTextList(auditOnly.spokenTexts, 200, 1000) ||
      !(typeof auditOnly.transcript === 'string' &&
        auditOnly.transcript.length <= 20000 &&
        !blendUnsafeText(auditOnly.transcript)) ||
      !safeTextList(auditOnly.footageAssetIds, 200, 200) ||
      !Array.isArray(auditOnly.footageUrls) ||
      auditOnly.footageUrls.length > 200 ||
      !auditOnly.footageUrls.every((u) => safeBlendUrl(u) && u !== null) ||
      !optionalBlendText(auditOnly.musicAssetId, 200) ||
      !optionalBlendText(auditOnly.musicTitle, 300)) return false;
  return true;
}

interface BlendSourceValidation {
  sources: BlendSourceInput[];
  ids: string[];
  errors: string[];
}

/**
 * Validate the 2–3 blend sources shared by blend/audit/plan.
 * Errors name only the source index — an unsafe id/label/URL is
 * withheld, never echoed into errors, provenance or conflicts.
 */
function validateBlendSources(input: unknown): BlendSourceValidation {
  const errors: string[] = [];
  const list = Array.isArray(input) ? input : null;
  if (list === null || list.length < MIN_BLEND_SOURCES ||
      list.length > MAX_BLEND_SOURCES) {
    errors.push(
      `Blend needs ${MIN_BLEND_SOURCES}–${MAX_BLEND_SOURCES} reference structures; got ${list?.length ?? 0}. Use single-reference mode for one, or pick the ${MAX_BLEND_SOURCES} that matter most.`,
    );
    return { sources: [], ids: [], errors };
  }
  const ids: string[] = [];
  list.forEach((source, i) => {
    if (!isRecord(source) || !safeBlendText(source.id, 120)) {
      errors.push(`Blend source ${i + 1} has no usable id (missing, over-long, or carrying withheld text).`);
      ids.push('');
      return;
    }
    ids.push(source.id.trim());
    if (source.label !== undefined && !safeBlendText(source.label, 200)) {
      errors.push(`Blend source ${i + 1} label is corrupt or carrying withheld text.`);
    }
    if (source.dimensionWeights !== undefined &&
        !isRecord(source.dimensionWeights)) {
      errors.push(`Blend source ${i + 1} dimension weights are corrupt.`);
    }
    // Numeric out-of-range weights repair disclosed (existing
    // behaviour); non-numeric weight values are corrupt input,
    // never silently repaired around claim-carrying text.
    if ((source.weight !== undefined && typeof source.weight !== 'number') ||
        (isRecord(source.dimensionWeights) &&
          Object.values(source.dimensionWeights).some(
            (w) => w !== undefined && typeof w !== 'number'))) {
      errors.push(`Blend source ${i + 1} weights are corrupt (value withheld).`);
    }
    if (!isValidBlendStructure(source.structure)) {
      errors.push(
        `Blend source ${i + 1} structure is not usable (extraction failed, corrupt, oversized, or carrying withheld text); fix its analysis first.`,
      );
    }
  });
  if (ids.every(Boolean) && new Set(ids).size !== ids.length) {
    errors.push('Blend source ids must be distinct; duplicates would misstate provenance.');
  }
  const urls = list
    .map((s) => (isRecord(s) && isRecord(s.structure) &&
      isRecord(s.structure.source) ? s.structure.source.sourceUrl : null))
    .filter((u): u is string => typeof u === 'string' && u.length > 0);
  if (new Set(urls).size !== urls.length) {
    errors.push(
      'Two blend sources are the same reference URL; blending a reel with itself inflates its weight. Supply distinct references.',
    );
  }
  return {
    sources: errors.length === 0 ? (list as BlendSourceInput[]) : [],
    ids,
    errors,
  };
}

function validateBlendOptions(options: unknown): string[] {
  if (options === undefined) return [];
  if (!isRecord(options)) return ['Blend options are corrupt (unmeasured).'];
  const errors: string[] = [];
  if (options.targetDurationSec !== undefined &&
      !finiteIn(options.targetDurationSec, 0.1, 600)) {
    errors.push('targetDurationSec must be a finite number in [0.1, 600] when supplied.');
  }
  if (options.targetSceneCount !== undefined &&
      !intIn(options.targetSceneCount, 1, 60)) {
    errors.push('targetSceneCount must be an integer in [1, 60] when supplied.');
  }
  return errors;
}

/**
 * Normalised per-dimension weights. Invalid/negative weights are
 * repaired to the source's overall weight (or 1) with disclosure;
 * an all-zero dimension falls back to equal weights, disclosed —
 * never silently to a single source.
 */
function normalisedWeights(
  sources: BlendSourceInput[],
  disclosures: string[],
): Record<BlendDimension, number>[] {
  const raw: Record<BlendDimension, number>[] = sources.map((s) => {
    const overall = usableWeight(s.weight) ?? 1;
    const out = {} as Record<BlendDimension, number>;
    for (const dim of BLEND_DIMENSIONS) {
      const override = s.dimensionWeights?.[dim];
      if (override === undefined) {
        out[dim] = overall;
      } else if (usableWeight(override) === null) {
        // Batch 60: the rejected weight value is never echoed
        // (it can be arbitrary claim-carrying text).
        disclosures.push(
          `Source "${cleanId(s.id)}" ${dim} weight is not a usable number in [0, 100] (value withheld); its overall weight ${overall} was used instead.`,
        );
        out[dim] = overall;
      } else {
        out[dim] = override;
      }
    }
    return out;
  });
  for (const dim of BLEND_DIMENSIONS) {
    const sum = raw.reduce((a, r) => a + r[dim], 0);
    if (sum <= 0) {
      disclosures.push(
        `All ${dim} weights were zero; equal ${dim} weights were used so no source silently wins the dimension.`,
      );
      for (const r of raw) r[dim] = 1 / raw.length;
    } else {
      for (const r of raw) r[dim] = round3(r[dim] / sum);
      // Rounding must not break the sum-to-1 provenance claim.
      const drift = round3(1 - raw.reduce((a, r) => a + r[dim], 0));
      if (drift !== 0) {
        const top = raw.reduce((best, r) => (r[dim] > best[dim] ? r : best), raw[0]);
        top[dim] = round3(top[dim] + drift);
      }
    }
    const topWeight = Math.max(...raw.map((r) => r[dim]));
    if (topWeight >= 0.8) {
      const topId = cleanId(sources[raw.findIndex((r) => r[dim] === topWeight)].id);
      disclosures.push(
        `Source "${topId}" carries ${Math.round(topWeight * 100)}% of the ${dim} dimension — the ${dim} blend is effectively single-source. Lower its weight for a genuine blend.`,
      );
    }
  }
  return raw;
}

function weightedMean(values: (number | null)[], weights: number[]): number | null {
  let num = 0;
  let den = 0;
  values.forEach((v, i) => {
    if (v !== null && Number.isFinite(v)) {
      num += v * weights[i];
      den += weights[i];
    }
  });
  return den > 0 ? num / den : null;
}

interface VoteResult<T extends string> {
  winner: T;
  /** Winner weighted share among known values, 0..1. */
  share: number;
  margin: number;
  knownWeight: number;
  shares: Map<T, number>;
}

/** Weighted vote; 'unknown' never votes. Ties: earliest source wins. */
function weightedVote<T extends string>(
  values: T[],
  weights: number[],
  unknownValue: T,
): VoteResult<T> {
  const shares = new Map<T, number>();
  let knownWeight = 0;
  values.forEach((v, i) => {
    if (v === unknownValue || weights[i] <= 0) return;
    shares.set(v, (shares.get(v) ?? 0) + weights[i]);
    knownWeight += weights[i];
  });
  if (knownWeight <= 0) {
    return { winner: unknownValue, share: 0, margin: 0, knownWeight: 0, shares };
  }
  // Deterministic: iterate values in source order, strict > keeps
  // the earliest source's value on an exact tie.
  let winner: T = unknownValue;
  let best = -1;
  for (const v of values) {
    const s = shares.get(v);
    if (s !== undefined && s > best) {
      best = s;
      winner = v;
    }
  }
  const ranked = [...shares.values()].sort((a, b) => b - a);
  const share = best / knownWeight;
  const margin = (best - (ranked[1] ?? 0)) / knownWeight;
  return { winner, share: round3(share), margin: round3(margin), knownWeight, shares };
}

/**
 * Resample a source's scene-duration shares onto `count` blended
 * scenes by normalised position, so a 5-scene and an 8-scene
 * reference both contribute a pacing curve, not raw timings.
 */
function resampledShares(structure: ReferenceStructure, count: number): number[] {
  const total = structure.totalDurationSec;
  if (total <= 0 || structure.scenes.length === 0) {
    return Array.from({ length: count }, () => 1 / count);
  }
  const shares = structure.scenes.map((s) => s.durationSec / total);
  if (shares.length === count) return shares;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const pos = count === 1 ? 0 : (i / (count - 1)) * (shares.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(shares.length - 1, lo + 1);
    out.push(shares[lo] + (shares[hi] - shares[lo]) * (pos - lo));
  }
  const sum = out.reduce((a, b) => a + b, 0);
  return sum > 0 ? out.map((s) => s / sum) : out.map(() => 1 / count);
}

function roleFor(index: number, count: number): SceneRole {
  if (count === 1) return 'hook_payoff';
  if (index === 0) return 'hook';
  if (index === count - 1) return count >= 4 ? 'cta' : 'payoff';
  if (index === count - 2 && count >= 4) return 'payoff';
  if (index === 1 && count >= 5) return 'setup';
  return index % 2 === 0 ? 'proof' : 'point';
}

/** Source scene at the same normalised position as blended scene i. */
function sceneAtPosition(
  structure: ReferenceStructure,
  index: number,
  count: number,
): ReferenceSceneStructure {
  const pos =
    count === 1 || structure.scenes.length === 1
      ? 0
      : Math.round((index / (count - 1)) * (structure.scenes.length - 1));
  return structure.scenes[clamp(pos, 0, structure.scenes.length - 1)];
}

function numericConflict(
  conflicts: BlendConflict[],
  dimension: BlendDimension,
  field: string,
  ids: string[],
  values: (number | null)[],
  chosen: number | null,
  spreadThreshold: (present: number[]) => boolean,
  format: (n: number) => string,
): void {
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2 || chosen === null || !spreadThreshold(present)) return;
  const spread = round3(Math.max(...present) - Math.min(...present));
  conflicts.push({
    dimension,
    field,
    values: Object.fromEntries(
      ids.map((id, i) => [id, values[i] === null ? 'unmeasured' : format(values[i]!)]),
    ),
    resolution: 'weighted_mean',
    chosen: format(chosen),
    margin: spread,
    disclosure: `${field} disagrees across sources (spread ${format(spread)}); resolved by weighted mean to ${format(chosen)}. No source's value was copied outright.`,
  });
}

function voteConflict<T extends string>(
  conflicts: BlendConflict[],
  dimension: BlendDimension,
  field: string,
  ids: string[],
  values: T[],
  vote: VoteResult<T>,
  unknownValue: T,
): void {
  const known = [...new Set(values.filter((v) => v !== unknownValue))];
  if (known.length < 2 && !(known.length === 1 && values.includes(unknownValue))) return;
  const excluded = values.filter((v) => v === unknownValue).length;
  conflicts.push({
    dimension,
    field,
    values: Object.fromEntries(ids.map((id, i) => [id, values[i]])),
    resolution: known.length < 2 ? 'excluded_unknown' : 'weighted_vote',
    chosen: vote.winner,
    margin: vote.margin,
    disclosure:
      known.length < 2
        ? `${field}: only one source measured it (${vote.winner}); ${excluded} source(s) unknown and excluded from the vote rather than guessed.`
        : `${field} disagrees (${known.join(' vs ')}); weighted vote chose "${vote.winner}" with ${Math.round(vote.share * 100)}% of known weight (margin ${vote.margin}${vote.margin === 0 ? ', exact tie broken by earliest source' : ''}).`,
  });
}

/**
 * Blend 2–3 reference structures. Fewer/more sources, duplicate
 * sources, or an unusable structure is an error with no blend —
 * a "blend" of one reference is just reference mode, and silently
 * dropping a source would misstate the weights the buyer chose.
 */
export function blendReferenceStructures(
  sources: BlendSourceInput[],
  options: BlendOptions = {},
): MultiReferenceBlend {
  const disclosures: string[] = [
    'Multi-reference blend copies structure only: no reference words, footage or music enter the profile or any plan built from it. References are third-party analysis input, licence unknown; a blend grants no licence.',
  ];
  // Batch 60: deep validation first — corrupt/forged/claim-
  // carrying sources and unbounded options error generically
  // (no echo, no throw) instead of blending ok:true.
  const validated = validateBlendSources(sources);
  const errors = [...validated.errors, ...validateBlendOptions(options)];
  const list = validated.sources;
  const ids = validated.ids;
  if (errors.length > 0) {
    return {
      version: MULTI_REFERENCE_BLEND_VERSION,
      ok: false,
      errors,
      sources: [],
      profile: null,
      blendedStructure: null,
      conflicts: [],
      disclosures,
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
  }

  const weights = normalisedWeights(list, disclosures);
  const dimWeights = (dim: BlendDimension) => weights.map((w) => w[dim]);
  const structures = list.map((s) => s.structure);
  const conflicts: BlendConflict[] = [];

  // --- rhythm ---------------------------------------------------------------
  const rhythmW = dimWeights('rhythm');
  const weightedTotal =
    weightedMean(structures.map((s) => s.totalDurationSec), rhythmW) ?? 0;
  const totalDurationSec = round3(options.targetDurationSec ?? weightedTotal);
  if (options.targetDurationSec !== undefined) {
    disclosures.push(
      `Total duration ${totalDurationSec}s is the buyer's target, not the weighted reference total ${round3(weightedTotal)}s; scene shares were rescaled to fit.`,
    );
  }
  const weightedScenes =
    weightedMean(structures.map((s) => s.sceneCount), rhythmW) ?? 1;
  const sceneCount = clamp(
    options.targetSceneCount ?? Math.round(weightedScenes),
    1,
    60,
  );
  if (options.targetSceneCount !== undefined) {
    disclosures.push(
      `Scene count ${sceneCount} is the buyer's target, not the weighted reference count ${round3(weightedScenes)}.`,
    );
  }
  const blendedShares = Array.from({ length: sceneCount }, (_, i) =>
    structures.reduce(
      (acc, s, si) => acc + resampledShares(s, sceneCount)[i] * rhythmW[si],
      0,
    ),
  );
  const shareSum = blendedShares.reduce((a, b) => a + b, 0) || 1;
  let sceneDurationsSec = blendedShares.map((s) =>
    round3((s / shareSum) * totalDurationSec),
  );
  // Partition the total exactly: last scene absorbs rounding drift.
  const drift = round3(
    totalDurationSec - sceneDurationsSec.reduce((a, b) => a + b, 0),
  );
  sceneDurationsSec[sceneCount - 1] = round3(
    sceneDurationsSec[sceneCount - 1] + drift,
  );
  if (sceneDurationsSec.some((d) => d < 0.1)) {
    disclosures.push(
      'Blended pacing produces a sub-0.1s scene at this total/scene count; raise the target duration or lower the scene count before rendering.',
    );
  }
  const sortedDurations = [...sceneDurationsSec].sort((a, b) => a - b);
  const medianShotSec = round3(
    sceneCount % 2 === 1
      ? sortedDurations[Math.floor(sceneCount / 2)]
      : (sortedDurations[sceneCount / 2 - 1] + sortedDurations[sceneCount / 2]) / 2,
  );
  const hookHoldSec = round3(
    weightedMean(structures.map((s) => s.cutRhythm.hookHoldSec), rhythmW) ??
      sceneDurationsSec[0],
  );
  numericConflict(
    conflicts, 'rhythm', 'medianShotSec', ids,
    structures.map((s) => s.cutRhythm.medianShotSec),
    weightedMean(structures.map((s) => s.cutRhythm.medianShotSec), rhythmW),
    (p) => Math.max(...p) / Math.max(0.01, Math.min(...p)) > 1.5,
    (n) => `${round3(n)}s`,
  );
  numericConflict(
    conflicts, 'rhythm', 'totalDurationSec', ids,
    structures.map((s) => s.totalDurationSec), weightedTotal,
    (p) => Math.max(...p) / Math.max(0.01, Math.min(...p)) > 1.5,
    (n) => `${round3(n)}s`,
  );
  numericConflict(
    conflicts, 'rhythm', 'hookHoldSec', ids,
    structures.map((s) => s.cutRhythm.hookHoldSec), hookHoldSec,
    (p) => Math.max(...p) - Math.min(...p) > 1.5,
    (n) => `${round3(n)}s`,
  );
  if (new Set(structures.map((s) => s.sceneCount)).size > 1) {
    conflicts.push({
      dimension: 'rhythm',
      field: 'sceneCount',
      values: Object.fromEntries(ids.map((id, i) => [id, String(structures[i].sceneCount)])),
      resolution: 'weighted_resample',
      chosen: String(sceneCount),
      margin: Math.max(...structures.map((s) => s.sceneCount)) -
        Math.min(...structures.map((s) => s.sceneCount)),
      disclosure: `Scene counts differ; each pacing curve was resampled by normalised position onto ${sceneCount} blended scenes (weighted count ${round3(weightedScenes)}), so no source's exact cut times were copied.`,
    });
  }

  // --- caption --------------------------------------------------------------
  const captionW = dimWeights('caption');
  const positionVote = weightedVote<CaptionPosition>(
    structures.map((s) => s.captionStyle.dominantPosition), captionW, 'unknown',
  );
  const sizeVote = weightedVote<CaptionSizeClass>(
    structures.map((s) => s.captionStyle.dominantSizeClass), captionW, 'unknown',
  );
  const animationVote = weightedVote<CaptionAnimationClass>(
    structures.map((s) => s.captionStyle.dominantAnimationClass), captionW, 'unknown',
  );
  voteConflict(conflicts, 'caption', 'captionPosition', ids,
    structures.map((s) => s.captionStyle.dominantPosition), positionVote, 'unknown');
  voteConflict(conflicts, 'caption', 'captionSizeClass', ids,
    structures.map((s) => s.captionStyle.dominantSizeClass), sizeVote, 'unknown');
  voteConflict(conflicts, 'caption', 'captionAnimationClass', ids,
    structures.map((s) => s.captionStyle.dominantAnimationClass), animationVote, 'unknown');
  const medianCaptionWords = Math.round(
    weightedMean(structures.map((s) => s.captionStyle.medianCaptionWords), captionW) ?? 0,
  );
  const captionsPerScene = round3(
    weightedMean(structures.map((s) => s.captionStyle.captionsPerScene), captionW) ?? 0,
  );
  if (positionVote.winner === 'unknown' && animationVote.winner === 'unknown') {
    disclosures.push(
      'No source measured caption position/animation; blended caption grammar is unknown, not defaulted. Analyse captions or choose a grammar at approval.',
    );
  }

  // --- hook -----------------------------------------------------------------
  const hookW = dimWeights('hook');
  const hookVote = weightedVote<HookShapePattern>(
    structures.map((s) => s.hookShape.pattern), hookW, 'unknown',
  );
  voteConflict(conflicts, 'hook', 'hookPattern', ids,
    structures.map((s) => s.hookShape.pattern), hookVote, 'unknown');
  const first3SecSceneCount = round3(
    weightedMean(structures.map((s) => s.hookShape.first3SecSceneCount), hookW) ?? 0,
  );
  const firstCaptionWordCount = Math.round(
    weightedMean(structures.map((s) => s.hookShape.firstCaptionWordCount), hookW) ?? 0,
  );

  // --- beat / tempo -----------------------------------------------------------
  const beatW = dimWeights('beat');
  const bpmValues = structures.map((s) => s.bgm.bpm);
  const bpmRaw = weightedMean(bpmValues, beatW);
  const bpm = bpmRaw === null ? null : round3(bpmRaw);
  const bpmContributors = ids.filter((_, i) => bpmValues[i] !== null);
  const bpmBasis: BlendedProfile['beat']['bpmBasis'] =
    bpm === null
      ? 'missing'
      : structures.some(
            (s, i) => bpmValues[i] !== null && s.bgm.bpmSource !== 'measured',
          )
        ? 'weighted_blend_including_derived'
        : 'weighted_blend_of_measured';
  numericConflict(
    conflicts, 'beat', 'bpm', ids, bpmValues, bpm,
    (p) => Math.max(...p) - Math.min(...p) > 15,
    (n) => `${round3(n)} BPM`,
  );
  if (bpm === null) {
    disclosures.push(
      'No source measured a tempo; blended BPM is missing (null), not assumed. Match sound by mood/pacing or measure a track first.',
    );
  } else if (bpmContributors.length < structures.length) {
    disclosures.push(
      `Blended BPM ${bpm} comes only from ${bpmContributors.join(', ')}; source(s) without a measured tempo were excluded, not treated as 0.`,
    );
  }
  const referenceCutOnBeatRatioRaw = weightedMean(
    structures.map((s) => s.bgm.cutOnBeatRatio), beatW,
  );
  const referenceCutOnBeatRatio =
    referenceCutOnBeatRatioRaw === null ? null : round3(referenceCutOnBeatRatioRaw);

  // --- text zones -------------------------------------------------------------
  const zoneShares = new Map<TextZone, number>();
  structures.forEach((s, si) => {
    for (const z of s.textZones) {
      if (z.zone === 'unknown') continue;
      zoneShares.set(z.zone, (zoneShares.get(z.zone) ?? 0) + z.sceneShare * captionW[si]);
    }
  });
  const textZones = [...zoneShares.entries()]
    .map(([zone, sceneShare]) => ({ zone, sceneShare: round3(sceneShare) }))
    .sort((a, b) => b.sceneShare - a.sceneShare || a.zone.localeCompare(b.zone));

  const profile: BlendedProfile = {
    rhythm: {
      totalDurationSec,
      sceneCount,
      sceneDurationsSec,
      medianShotSec,
      meanShotSec: round3(totalDurationSec / sceneCount),
      minShotSec: round3(Math.min(...sceneDurationsSec)),
      maxShotSec: round3(Math.max(...sceneDurationsSec)),
      cutsPerMin: round3(
        totalDurationSec > 0 ? ((sceneCount - 1) / totalDurationSec) * 60 : 0,
      ),
      hookHoldSec,
    },
    caption: {
      position: positionVote.winner,
      sizeClass: sizeVote.winner,
      animationClass: animationVote.winner,
      medianCaptionWords,
      captionsPerScene,
    },
    hook: {
      pattern: hookVote.winner,
      first3SecSceneCount,
      hookHoldSec,
      firstCaptionWordCount,
      evidence:
        hookVote.winner === 'unknown'
          ? 'No source produced a hook-shape signal; pattern unknown, not guessed.'
          : `Weighted hook vote: "${hookVote.winner}" took ${Math.round(hookVote.share * 100)}% of known hook weight across ${ids.join(', ')} (structure only, no reference words).`,
    },
    beat: {
      bpm,
      bpmBasis,
      bpmContributors,
      referenceCutOnBeatRatio,
      note:
        bpm === null
          ? 'No blended tempo: no source measured BPM.'
          : `Blended tempo ~${Math.round(bpm)} BPM is a weighted average of reference tempos (${bpmBasis.replace(/_/g, ' ')}), not a measured track. No beat map is fabricated from other tracks; the buyer's track needs its own beat detection before cuts can be called on-beat.`,
    },
    textZones,
  };

  // --- synthetic structure for planRecreation --------------------------------
  let cursor = 0;
  const blendedScenes: ReferenceSceneStructure[] = sceneDurationsSec.map(
    (durationSec, index) => {
      const atPosition = structures.map((s) => sceneAtPosition(s, index, sceneCount));
      const pos = weightedVote<CaptionPosition>(
        atPosition.map((s) => s.captionPosition), captionW, 'unknown',
      ).winner;
      const size = weightedVote<CaptionSizeClass>(
        atPosition.map((s) => s.captionSizeClass), captionW, 'unknown',
      ).winner;
      const anim = weightedVote<CaptionAnimationClass>(
        atPosition.map((s) => s.captionAnimationClass), captionW, 'unknown',
      ).winner;
      const wordCount = Math.round(
        weightedMean(atPosition.map((s) => s.captionWordCount), captionW) ?? 0,
      );
      const zoneWeight = new Map<TextZone, number>();
      atPosition.forEach((s, si) => {
        for (const z of s.textZones) {
          if (z !== 'unknown') zoneWeight.set(z, (zoneWeight.get(z) ?? 0) + captionW[si]);
        }
      });
      const zones = [...zoneWeight.entries()]
        .filter(([, w]) => w >= 0.34)
        .sort((a, b) => b[1] - a[1])
        .map(([z]) => z);
      const scene: ReferenceSceneStructure = {
        index,
        startSec: round3(cursor),
        endSec: round3(cursor + durationSec),
        durationSec,
        role: roleFor(index, sceneCount),
        captionPosition: pos === 'unknown' ? profile.caption.position : pos,
        captionSizeClass: size === 'unknown' ? profile.caption.sizeClass : size,
        captionAnimationClass:
          anim === 'unknown' ? profile.caption.animationClass : anim,
        captionWordCount: wordCount,
        hasCaption: captionsPerScene > 0,
        textZones: zones,
        // No buyer track exists yet: unmeasured, never assumed.
        cutBeatOffsetSec: null,
        cutOnBeat: null,
      };
      cursor = round3(cursor + durationSec);
      return scene;
    },
  );

  const missingSignals = [
    ...new Set(structures.flatMap((s) => s.missingSignals)),
  ].sort();
  const blendedStructure: ReferenceStructure = {
    ok: true,
    errors: [],
    missingSignals,
    disclosures: [
      `Synthetic blend of ${ids.join(', ')} (${MULTI_REFERENCE_BLEND_VERSION}). Structure only; auditOnly intentionally empty — audit against each original source.`,
      ...disclosures,
    ],
    source: { sourceUrl: null, title: null, creatorHandle: null },
    totalDurationSec,
    sceneCount,
    scenes: blendedScenes,
    cutRhythm: {
      medianShotSec: profile.rhythm.medianShotSec,
      meanShotSec: profile.rhythm.meanShotSec,
      minShotSec: profile.rhythm.minShotSec,
      maxShotSec: profile.rhythm.maxShotSec,
      cutsPerMin: profile.rhythm.cutsPerMin,
      hookHoldSec,
      cutTimesSec: blendedScenes.slice(1).map((s) => s.startSec),
    },
    captionStyle: {
      dominantPosition: profile.caption.position,
      dominantSizeClass: profile.caption.sizeClass,
      dominantAnimationClass: profile.caption.animationClass,
      medianCaptionWords,
      captionsPerScene,
    },
    hookShape: {
      pattern: profile.hook.pattern,
      first3SecSceneCount,
      hookHoldSec,
      firstCaptionWordCount,
      evidence: profile.hook.evidence,
    },
    bgm: {
      present: bpm !== null,
      bpm,
      // A weighted average is derived, never "measured".
      bpmSource: bpm === null ? 'missing' : 'derived_from_beats',
      beatTimesSec: [],
      beatConfidence: null,
      cutOnBeatRatio: null,
      cutOnBeatToleranceSec: 0.12,
      note: profile.beat.note,
    },
    textZones,
    auditOnly: {
      captionTexts: [],
      spokenTexts: [],
      transcript: '',
      footageAssetIds: [],
      footageUrls: [],
      musicAssetId: null,
      musicTitle: null,
    },
  };

  if (conflicts.length === 0) {
    disclosures.push(
      'Sources agreed on every checked dimension; no conflict resolution was needed.',
    );
  }

  return {
    version: MULTI_REFERENCE_BLEND_VERSION,
    ok: true,
    errors: [],
    sources: list.map((s, i) => ({
      id: ids[i],
      label: s.label?.trim() || null,
      sourceUrl: s.structure.source.sourceUrl,
      creatorHandle: s.structure.source.creatorHandle,
      licenceState: 'third_party_reference_licence_unknown' as const,
      sceneCount: s.structure.sceneCount,
      totalDurationSec: s.structure.totalDurationSec,
      missingSignals: [...s.structure.missingSignals],
      normalisedWeights: weights[i],
    })),
    profile,
    blendedStructure,
    conflicts,
    disclosures,
    approvalStatus: 'pending_creator_approval',
    autoPublish: false,
  };
}

export interface BlendPlanAudit {
  perSource: { sourceId: string; audit: RecreationAudit }[];
  verdict: 'pass' | 'warn' | 'reject';
  /** True when ANY source audit rejects — copying one source blocks. */
  blocked: boolean;
  maxContentSimilarity: number;
  note: string;
  approvalRequired: true;
}

/**
 * Batch 60: plan validation for the audit. auditRecreation can
 * quote a plan's licence / placeholder instruction / figures in
 * its flags, so a corrupt or claim-carrying plan must reject
 * generically here instead of being audited (and echoed). A plan
 * that is not ok, not pending approval, or autoPublish is forged.
 * planRecreation's own output satisfies this validator.
 */
function isValidBlendPlan(v: unknown): v is RecreationPlan {
  if (!isRecord(v) || v.ok !== true ||
      v.approvalStatus !== 'pending_creator_approval' ||
      v.autoPublish !== false ||
      !safeTextList(v.errors, 100, 2000) ||
      (v.errors as unknown[]).length > 0 ||
      !safeBlendText(v.topic, 300) ||
      !finiteIn(v.totalDurationSec, 0.01, 600) ||
      !Array.isArray(v.scenes) || v.scenes.length < 1 ||
      v.scenes.length > 200 ||
      !safeTextList(v.buyerFiguresUsed, 50, 100) ||
      !safeTextList(v.placeholders, 200, 2000) ||
      !safeTextList(v.disclosures, 200, 2000)) return false;
  for (let i = 0; i < v.scenes.length; i++) {
    const sc = v.scenes[i];
    if (!isRecord(sc) || sc.index !== i || !oneOf(sc.role, SCENE_ROLES) ||
        !finiteIn(sc.startSec, 0, 600) ||
        !finiteIn(sc.durationSec, 0.01, 600) ||
        !isRecord(sc.captionGrammar) ||
        !oneOf(sc.captionGrammar.position, CAPTION_POSITIONS) ||
        !oneOf(sc.captionGrammar.sizeClass, CAPTION_SIZES) ||
        !oneOf(sc.captionGrammar.animationClass, CAPTION_ANIMATIONS) ||
        !finiteIn(sc.captionGrammar.targetWords, 0, 500) ||
        !Array.isArray(sc.captionGrammar.textZones) ||
        sc.captionGrammar.textZones.length > 9 ||
        !sc.captionGrammar.textZones.every((z) => oneOf(z, TEXT_ZONES)) ||
        !(typeof sc.captionText === 'string' &&
          sc.captionText.length <= 2000 && !blendUnsafeText(sc.captionText)) ||
        !(typeof sc.spokenLine === 'string' &&
          sc.spokenLine.length <= 2000 && !blendUnsafeText(sc.spokenLine)) ||
        typeof sc.captionIsPlaceholder !== 'boolean' ||
        !isRecord(sc.visual) ||
        !oneOf(sc.visual.rung, ['creator', 'premise', 'proof', 'stock', 'text']) ||
        !optionalBlendText(sc.visual.slotId, 200) ||
        !optionalBlendText(sc.visual.title, 300) ||
        !optionalBlendText(sc.visual.filePath, 1024) ||
        !optionalBlendText(sc.visual.source, 500) ||
        !safeBlendText(sc.visual.licence, 2000) ||
        typeof sc.visual.commercialAllowed !== 'boolean' ||
        typeof sc.visual.isPlaceholder !== 'boolean' ||
        !optionalBlendText(sc.visual.placeholderInstruction, 1000) ||
        !isRecord(sc.beatAlignment) ||
        !(sc.beatAlignment.cutBeatOffsetSec === null ||
          finiteIn(sc.beatAlignment.cutBeatOffsetSec, 0, 600)) ||
        !(sc.beatAlignment.cutOnBeat === null ||
          typeof sc.beatAlignment.cutOnBeat === 'boolean') ||
        !finiteIn(sc.beatAlignment.snappedBySec, -1, 1) ||
        !safeTextList(sc.disclosures, 50, 2000)) return false;
  }
  const music = v.music;
  if (!isRecord(music) ||
      !optionalBlendText(music.assetId, 200) ||
      !optionalBlendText(music.title, 300) ||
      !optionalBlendText(music.filePath, 1024) ||
      !optionalBlendText(music.source, 500) ||
      !safeBlendText(music.licence, 2000) ||
      typeof music.commercialAllowed !== 'boolean' ||
      !(music.bpm === null || finiteIn(music.bpm, 20, 300)) ||
      typeof music.isPlaceholder !== 'boolean' ||
      !optionalBlendText(music.note, 1000)) return false;
  return true;
}

const rejectedBlendAudit = (note: string): BlendPlanAudit => ({
  perSource: [],
  verdict: 'reject',
  blocked: true,
  maxContentSimilarity: 0,
  note,
  approvalRequired: true,
});

/**
 * Material-edit audit of a blended plan against EVERY source.
 * Structure similarity to any single source is expected to be
 * partial (that is the point of a blend) and only warns; content
 * copying from any one source rejects the whole plan.
 *
 * Batch 60: zero/corrupt sources, a forged/corrupt plan, or
 * claim-carrying buyer detail reject blocked — an audit of
 * nothing is never a pass, and withheld text is never echoed.
 */
export function auditBlendPlan(
  sources: BlendSourceInput[],
  plan: RecreationPlan,
  buyerDetail = '',
): BlendPlanAudit {
  const validated = validateBlendSources(sources);
  if (validated.errors.length > 0) {
    return rejectedBlendAudit(
      'REJECTED: blend audit sources are missing, corrupt, or carrying withheld text — nothing was audited, so nothing passes. Supply 2–3 valid reference structures.',
    );
  }
  if (!isValidBlendPlan(plan)) {
    return rejectedBlendAudit(
      'REJECTED: blend plan is corrupt, forged, or carrying withheld text — unmeasured, never pass. Re-plan from the blended structure.',
    );
  }
  if (typeof buyerDetail !== 'string' || buyerDetail.length > 4000 ||
      blendUnsafeText(buyerDetail)) {
    return rejectedBlendAudit(
      'REJECTED: buyer detail is corrupt or carrying sensitive/guarantee/clearance content (withheld, not echoed) — audit blocked until clean detail is supplied.',
    );
  }
  const perSource = validated.sources.map((s, i) => ({
    sourceId: validated.ids[i],
    audit: auditRecreation(s.structure, plan, buyerDetail),
  }));
  const blocked = perSource.some((p) => p.audit.blocked);
  const warned = perSource.some((p) => p.audit.verdict !== 'pass');
  return {
    perSource,
    verdict: blocked ? 'reject' : warned ? 'warn' : 'pass',
    blocked,
    maxContentSimilarity: Math.max(
      ...perSource.map((p) => p.audit.contentSimilarity)),
    note: blocked
      ? 'REJECTED: the plan copies content from at least one reference source (see per-source flags). Rewrite in the buyer\u2019s own words/footage/music before export.'
      : 'No source content copied. Partial structure similarity to each single source is expected in a blend; human approval still required, nothing auto-publishes.',
    approvalRequired: true,
  };
}

export interface BlendedRecreation {
  blend: MultiReferenceBlend;
  plan: RecreationPlan | null;
  audit: BlendPlanAudit | null;
  blocked: boolean;
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

/** Blend → plan the buyer's material → audit against every source. */
export function planBlendedRecreation(
  sources: BlendSourceInput[],
  buyer: BuyerRecreationInput,
  options: BlendOptions = {},
): BlendedRecreation {
  const blend = blendReferenceStructures(sources, options);
  if (!blend.ok || !blend.blendedStructure) {
    return {
      blend,
      plan: null,
      audit: null,
      blocked: true,
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
  }
  // Batch 60: claim-carrying buyer topic/detail/lines block with
  // no plan at all (withheld, never echoed) instead of planning
  // around them into an approvable-looking draft.
  const buyerLinesClean = (v: unknown): boolean =>
    v === undefined || (Array.isArray(v) && v.length <= 200 &&
      v.every((line) => typeof line === 'string' && line.length <= 500 &&
        !blendUnsafeText(line)));
  if (!isRecord(buyer) || !safeBlendText(buyer.topic, 300) ||
      !(buyer.detail === undefined ||
        (typeof buyer.detail === 'string' && buyer.detail.length <= 4000 &&
          !blendUnsafeText(buyer.detail))) ||
      !buyerLinesClean(buyer.scriptLines) ||
      !buyerLinesClean(buyer.captionLines) ||
      !(buyer.footageSlots === undefined ||
        (Array.isArray(buyer.footageSlots) &&
          buyer.footageSlots.length <= 200))) {
    return {
      blend,
      plan: null,
      audit: null,
      blocked: true,
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
  }
  const plan = planRecreation(blend.blendedStructure, buyer);
  const audit = auditBlendPlan(sources, plan, buyer.detail ?? '');
  return {
    blend,
    plan,
    audit,
    blocked: !plan.ok || audit.blocked,
    approvalStatus: 'pending_creator_approval',
    autoPublish: false,
  };
}
