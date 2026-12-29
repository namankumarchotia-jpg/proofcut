/**
 * Declarative edit-recipe techniques (pure mapping, no LLM, no metrics
 * invented).
 *
 * Generation must be able to *express* learned techniques declaratively so
 * a taxonomy/DSL (Worker 7's) can reference them by stable id, instead of
 * techniques existing only as prompt prose. Each technique is:
 *   { id, category, parameters, evidence: { source, n, label } }
 * `n` is the measured sample size behind the rule where known, else null
 * with the label saying so — a technique never claims evidence it lacks.
 * Parameters are the exact values generation already enforces (pacing
 * plan, hook cap, caption animation), so the declaration cannot drift
 * from behaviour without a test noticing.
 *
 * Batch 74 owner fix (batch73 hunt #4): caller-supplied evidence is
 * validated before it is recorded — source/label are screened
 * (guarantee/clearance claims, digit-folded/dotted/spelled phone,
 * email/credential, injection, invisible chars), `n` must be a bounded
 * integer and any `n=<digits>` in the label must agree with it, and
 * caption/karaoke ids must be real taxonomy ids. Forged evidence is
 * withheld (n=null, source not echoed), never recorded verbatim.
 * EDIT_TECHNIQUE_IDS is runtime-frozen. Scene plans are bounded
 * (scenes/durations/title/scene numbers); a corrupt plan emits no
 * scenes rather than a partial/NaN-timed plan. Throwing getters fail
 * closed to the deterministic product-rule techniques only.
 */
import type { CaptionAnimationStyleId, KaraokeCaptionStyleId } from '../types/studio';
import { planLearnedPacing, type PacingPlan } from './generationQuality';
import { BANNED_HOOK_OPENERS, HOOK_MAX_WORDS } from './hookGuard';
import type { LearnedEditingStyle } from './videoLearning';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

export type EditTechniqueCategory = 'pacing' | 'hook' | 'caption';

export type EditTechniqueId =
  | 'pacing.learned_shot_length'
  | 'pacing.voice_word_budget'
  | 'hook.max_words'
  | 'hook.banned_openers'
  | 'hook.fresh_for_topic'
  | 'caption.animation'
  | 'caption.karaoke_style'
  | 'caption.voice_separation';

export interface TechniqueEvidence {
  /** Where the rule/parameter came from (measured style, product rule, …). */
  source: string;
  /** Measured sample size behind it; null when not a measured rule. */
  n: number | null;
  /** Plain label, e.g. "n=1 — single measured video" / "product rule, not measured". */
  label: string;
}

export interface EditTechnique {
  id: EditTechniqueId;
  category: EditTechniqueCategory;
  parameters: Record<string, string | number | boolean | string[]>;
  evidence: TechniqueEvidence;
}

/** Batch 74 bounds: evidence n, pacing seconds, scene plan shape. */
export const EDIT_EVIDENCE_MAX_N = 10_000;
export const EDIT_EVIDENCE_MAX_SOURCE_CHARS = 4_000;
export const EDIT_EVIDENCE_MAX_LABEL_CHARS = 500;
export const EDIT_PACING_MIN_SEC = 0.1;
export const EDIT_PACING_MAX_SEC = 60;
export const EDIT_SCENE_PLAN_MAX_SCENES = 30;
export const EDIT_SCENE_PLAN_MAX_TITLE_CHARS = 200;
export const EDIT_SCENE_PLAN_MAX_SCENE_NUMBER = 1_000;
export const EDIT_SCENE_PLAN_MAX_DURATION_SEC = 600;

const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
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
const SPELLED_DIGITS =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(?:[\s,-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const GUARANTEE = /\bgu[a4]r[a4]nt[e3]{1,2}[ds]?\b/i;
const CLEARANCE =
  /\b(all rights cleared|rights cleared|rights-clear(?:ed)?|clearance granted|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const INJECTION =
  /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;

// Batch 119 owner fix (batch118 hunt #4): belt editTextSafe
// with the ownerTextFold/proofCard screen — secret/token
// label+code incl. squashed/leet forms (secret_hunter2,
// s3cret, tokenabc123), guaranteeing, leet clearance
// (cl34red), disregard/forget/override injection, spelled
// phone and digit-script phone — so such title/source-label
// text withholds generic in buildSceneEditPlan and
// buildEditRecipeTechniques evidence, never recorded
// verbatim. Bare secret/token noun prose passes.
const ownerBeltHit = (text: string): boolean =>
  ownerSecretTokenLabelHit(text) || ownerSpelledPhoneHit(text)
  || ownerDigitPhoneHit(text) || ownerGuaranteeClaimHit(text)
  || ownerInjectionClaimHit(text) || ownerClearanceClaimHit(text);

/** True when text is safe to record/echo as evidence or a plan title. */
function editTextSafe(value: unknown, max: number): value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) return false;
  if (INVISIBLE.test(value) || GUARANTEE.test(value) || CLEARANCE.test(value)
    || INJECTION.test(value) || SPELLED_DIGITS.test(value)
    || ownerBeltHit(value)) return false;
  const folded = foldDigits(value);
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)) return false;
  if ((folded.match(/\+?\(?\d[\d ()./_-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)) return false;
  return !/\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i
    .test(folded);
}

const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const validN = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 1 && (v as number) <= EDIT_EVIDENCE_MAX_N;

const productRule = (source: string): TechniqueEvidence => ({
  source,
  n: null,
  label: 'product rule, not a measured metric',
});

const withheldEvidence = (): TechniqueEvidence => ({
  source: 'evidence source withheld — unvalidated provenance is not recorded',
  n: null,
  label: 'evidence unmeasured — source/label failed validation, no sample size claimed',
});

/**
 * Validate caller-supplied evidence before recording it. Unsafe
 * source/label is withheld whole (never echoed); an out-of-bound or
 * label-disagreeing `n` is dropped to null with an honest label.
 */
function safeEvidence(evidence: TechniqueEvidence): TechniqueEvidence {
  const source = evidence?.source;
  const label = evidence?.label;
  if (!editTextSafe(source, EDIT_EVIDENCE_MAX_SOURCE_CHARS)
    || !editTextSafe(label, EDIT_EVIDENCE_MAX_LABEL_CHARS)) {
    return withheldEvidence();
  }
  const n = validN(evidence.n) ? evidence.n : null;
  const claimed = [...label.matchAll(/\bn\s*=\s*(\d[\d,]*)/gi)]
    .map((m) => Number(m[1].replace(/,/g, '')));
  if (claimed.some((c) => c !== n)) {
    return {
      source,
      n: null,
      label: 'sample size not recorded for this style — label claim disagreed with n',
    };
  }
  if (evidence.n !== null && n === null) {
    return { source, n: null, label: 'sample size not recorded for this style' };
  }
  return { source, n, label };
}

const CAPTION_ANIMATION_IDS: ReadonlySet<string> = new Set<CaptionAnimationStyleId>([
  'split_flap', 'typewriter', 'scramble_decode', 'mask_rise', 'gradient_flow',
  'word_stagger', 'variable_weight', 'marker_highlight', 'number_count_up',
  'rotating_word', 'scroll_reveal', 'outline_to_fill', 'rgb_glitch',
  'text_on_a_path', 'squiggle_underline', '3d_extrude', 'text_mask',
  'strike_and_replace',
]);
const KARAOKE_STYLE_IDS: ReadonlySet<string> = new Set<KaraokeCaptionStyleId>([
  'quiet_11pm', 'bold_pop', 'minimal', 'hinglish',
]);

/** Pacing techniques from an enforced pacing plan. `evidence` carries the
 * learned style's source + sample size when the caller knows it; a plan
 * from an explicit target pacing is labelled as such, never as learned.
 * A corrupt plan (non-finite/out-of-bound fields) emits nothing. */
export function pacingTechniques(
  plan: PacingPlan,
  evidence: TechniqueEvidence
): EditTechnique[] {
  try {
    if (!plan || typeof plan !== 'object'
      || !finiteIn(plan.perSceneSec, EDIT_PACING_MIN_SEC, EDIT_PACING_MAX_SEC)
      || !Number.isInteger(plan.targetSceneCount)
      || plan.targetSceneCount < 1 || plan.targetSceneCount > EDIT_SCENE_PLAN_MAX_SCENES
      || !finiteIn(plan.targetTotalSec, 0, EDIT_SCENE_PLAN_MAX_SCENES * EDIT_PACING_MAX_SEC)
      || !finiteIn(plan.sourceAvgShotLengthSec, EDIT_PACING_MIN_SEC, EDIT_PACING_MAX_SEC)
      || !Number.isInteger(plan.maxVoiceWordsPerScene)
      || plan.maxVoiceWordsPerScene < 1 || plan.maxVoiceWordsPerScene > 1_000) {
      return [];
    }
    return [
      {
        id: 'pacing.learned_shot_length',
        category: 'pacing',
        parameters: {
          perSceneSec: plan.perSceneSec,
          targetSceneCount: plan.targetSceneCount,
          targetTotalSec: plan.targetTotalSec,
          sourceAvgShotLengthSec: plan.sourceAvgShotLengthSec,
        },
        evidence: safeEvidence(evidence),
      },
      {
        id: 'pacing.voice_word_budget',
        category: 'pacing',
        parameters: { maxVoiceWordsPerScene: plan.maxVoiceWordsPerScene },
        evidence: productRule(
          'planning budget so spoken lines fit the learned cut (generationQuality VOICE_WORDS_PER_SEC)'
        ),
      },
    ];
  } catch {
    return [];
  }
}

/** Hook techniques generation enforces deterministically (hookGuard). */
export function hookTechniques(): EditTechnique[] {
  return [
    {
      id: 'hook.max_words',
      category: 'hook',
      parameters: { maxWords: HOOK_MAX_WORDS },
      evidence: productRule('Claude review 8 Dec 2026 design: hooks capped at nine words'),
    },
    {
      id: 'hook.banned_openers',
      category: 'hook',
      parameters: { openers: [...BANNED_HOOK_OPENERS] },
      evidence: productRule('generic-opener blocklist incl. the live 8 Dec "Most people…" failure'),
    },
    {
      id: 'hook.fresh_for_topic',
      category: 'hook',
      parameters: { exemplarSimilarityThreshold: 0.5, minSharedWordRun: 6, retries: 1 },
      evidence: productRule('Round 15 canned-hook guard: exemplars are style only, never output'),
    },
  ];
}

const voiceSeparationTechnique = (): EditTechnique => ({
  id: 'caption.voice_separation',
  category: 'caption',
  parameters: { captionCopiesVoiceover: false, digitsInVoiceover: false },
  evidence: productRule('hard rule: voiceover and on-screen text are different texts'),
});

/** Caption techniques: chosen animation/karaoke style + the separation rule.
 * Only real taxonomy ids are recorded; a forged id is omitted, never echoed. */
export function captionTechniques(params: {
  captionAnimation?: CaptionAnimationStyleId | null;
  karaokeStyle?: KaraokeCaptionStyleId | null;
  evidence?: TechniqueEvidence;
}): EditTechnique[] {
  try {
    const out: EditTechnique[] = [];
    const animation = params?.captionAnimation;
    const karaoke = params?.karaokeStyle;
    if (typeof animation === 'string' && CAPTION_ANIMATION_IDS.has(animation)) {
      out.push({
        id: 'caption.animation',
        category: 'caption',
        parameters: { animation },
        evidence: params.evidence
          ? safeEvidence(params.evidence)
          : productRule('recipe/human caption-animation choice'),
      });
    }
    if (typeof karaoke === 'string' && KARAOKE_STYLE_IDS.has(karaoke)) {
      out.push({
        id: 'caption.karaoke_style',
        category: 'caption',
        parameters: { karaokeStyle: karaoke },
        evidence: params.evidence
          ? safeEvidence(params.evidence)
          : productRule('recipe/human karaoke-style choice'),
      });
    }
    out.push(voiceSeparationTechnique());
    return out;
  } catch {
    return [voiceSeparationTechnique()];
  }
}

/**
 * Full declarative recipe for one generation: pacing (when a learned style
 * or explicit target drives it), hook, and caption techniques.
 * `styleSampleSize` is the measured n behind the style when known
 * (e.g. per-niche aggregation); omit it and the label says n unknown —
 * it is never guessed. An out-of-bound/non-integer n, an unsafe source
 * label, or an implausible shot length records no measured claim.
 */
export function buildEditRecipeTechniques(params: {
  learnedStyle?: LearnedEditingStyle | null;
  targetPacingSec?: number | null;
  styleSampleSize?: number | null;
  captionAnimation?: CaptionAnimationStyleId | null;
  karaokeStyle?: KaraokeCaptionStyleId | null;
}): EditTechnique[] {
  try {
    const techniques: EditTechnique[] = [];
    const style = params?.learnedStyle ?? null;
    const target = params?.targetPacingSec ?? null;
    // A present-but-corrupt learned style must not silently fall back
    // to the explicit target and read as a clean measurement.
    const styleAvg = style ? style.patterns?.avgShotLengthSec : undefined;
    const pacingSec = style
      ? (finiteIn(styleAvg, EDIT_PACING_MIN_SEC, EDIT_PACING_MAX_SEC) ? styleAvg : null)
      : (finiteIn(target, EDIT_PACING_MIN_SEC, EDIT_PACING_MAX_SEC) ? target : null);
    const plan = pacingSec !== null ? planLearnedPacing(pacingSec) : null;
    if (plan) {
      const sourceLabel = style?.sourceLabel;
      const labelSafe = style !== null
        && editTextSafe(sourceLabel, EDIT_EVIDENCE_MAX_SOURCE_CHARS);
      const n = labelSafe && validN(params.styleSampleSize)
        ? params.styleSampleSize
        : null;
      const evidence: TechniqueEvidence = style
        ? (labelSafe
          ? {
              source: `learned style "${sourceLabel}" (Gemini-measured avgShotLengthSec)`,
              n,
              label: n != null ? `n=${n} measured video(s)` : 'sample size not recorded for this style',
            }
          : withheldEvidence())
        : {
            source: 'explicit target pacing chosen in Studio',
            n: null,
            label: 'human-chosen target, not a learned measurement',
          };
      techniques.push(...pacingTechniques(plan, evidence));
    }
    techniques.push(...hookTechniques());
    techniques.push(
      ...captionTechniques({
        captionAnimation: params?.captionAnimation,
        karaokeStyle: params?.karaokeStyle,
      })
    );
    return techniques;
  } catch {
    // Throwing getter/proxy: deterministic product rules only, no
    // caller-supplied pacing/caption claim is recorded.
    return [...hookTechniques(), voiceSeparationTechnique()];
  }
}

/** Stable id list for taxonomy/DSL reference; order is declaration order.
 * Runtime-frozen (batch 74): a pushed id must not inject into the DSL. */
export const EDIT_TECHNIQUE_IDS: readonly EditTechniqueId[] = Object.freeze([
  'pacing.learned_shot_length',
  'pacing.voice_word_budget',
  'hook.max_words',
  'hook.banned_openers',
  'hook.fresh_for_topic',
  'caption.animation',
  'caption.karaoke_style',
  'caption.voice_separation',
] as const);

import type { ReelScene } from '../types/studio';
import type { EditPlan, TechniqueNode } from './editPlan';
import { getTransitionDurationSec } from './editingEffects';

const KINETIC_CAPTION_STYLES = new Set([
  'word_stagger', 'typewriter', 'mask_rise', 'marker_highlight', 'split_flap',
]);

const withheldScenePlan = (): EditPlan => ({
  version: 1,
  formatId: 'reels-shorts',
  title: 'Untitled edit plan (title withheld)',
  scenes: [],
  globalTechniques: [
    { techniqueId: 'loudness-normalise', params: { targetLufs: -14 } },
    { techniqueId: 'export-vertical-master', params: { width: 1080, height: 1920 } },
    { techniqueId: 'export-approval-gate', params: {} },
  ],
});

/**
 * Emit W7 edit-plan recipe nodes for a generated run's scenes: one timed
 * EditScene per reel scene (pacing-band target, transition into it,
 * kinetic captions when the animation is in the taxonomy enum, hook node
 * on scene 1) plus global loudness/export/approval-gate nodes. Only
 * taxonomy ids/params that validate are emitted; anything unmapped is
 * omitted, never invented.
 *
 * Batch 74: the plan shape is bounded before emission — at most
 * EDIT_SCENE_PLAN_MAX_SCENES scenes, unique scene numbers within
 * 1..1000 (a phone number is not a scene id), finite positive durations
 * (NaN never reaches startSec arithmetic), a screened bounded title and
 * a plausible per-scene target. Any violation (or a throwing getter)
 * emits an empty-scene plan that validation rejects, never a partial
 * or forged plan.
 */
export function buildSceneEditPlan(params: {
  title: string;
  scenes: ReelScene[];
  perSceneSec: number;
  creditEnabled?: boolean;
}): EditPlan {
  try {
    const title = params?.title;
    const rawScenes = params?.scenes;
    const perSceneSec = params?.perSceneSec;
    if (!editTextSafe(title, EDIT_SCENE_PLAN_MAX_TITLE_CHARS)
      || !Array.isArray(rawScenes)
      || rawScenes.length < 1
      || rawScenes.length > EDIT_SCENE_PLAN_MAX_SCENES
      || !finiteIn(perSceneSec, EDIT_PACING_MIN_SEC, EDIT_PACING_MAX_SEC)) {
      return withheldScenePlan();
    }
    // Snapshot + validate every scene before emitting any of them.
    const snapshot = rawScenes.map((sc) => ({
      sceneNumber: sc?.sceneNumber,
      durationSec: sc?.durationSec,
      transitionIn: sc?.transitionIn,
      captionAnimation: sc?.captionAnimation,
    }));
    const seen = new Set<number>();
    for (const sc of snapshot) {
      if (!Number.isInteger(sc.sceneNumber)
        || (sc.sceneNumber as number) < 1
        || (sc.sceneNumber as number) > EDIT_SCENE_PLAN_MAX_SCENE_NUMBER
        || seen.has(sc.sceneNumber as number)
        || !finiteIn(sc.durationSec, 0.01, EDIT_SCENE_PLAN_MAX_DURATION_SEC)) {
        return withheldScenePlan();
      }
      seen.add(sc.sceneNumber as number);
    }
    let cursor = 0;
    const scenes = snapshot.map((sc, i) => {
      const startSec = Math.round(cursor * 100) / 100;
      cursor += sc.durationSec as number;
      const techniques: TechniqueNode[] = [
        { techniqueId: 'pacing-band', params: { targetShotSec: perSceneSec } },
      ];
      if (i === 0) {
        techniques.push({ techniqueId: 'hook-first-frame', params: { hookMaxSec: 2 } });
      } else if (sc.transitionIn === 'crossfade') {
        techniques.push({
          techniqueId: 'crossfade',
          params: { durationSec: getTransitionDurationSec(sc.transitionIn) },
        });
      } else if (sc.transitionIn === 'whip_pan') {
        techniques.push({
          techniqueId: 'whip-pan',
          params: { durationSec: Math.min(0.8, getTransitionDurationSec(sc.transitionIn)) },
        });
      } else if (sc.transitionIn === 'zoom_cut') {
        techniques.push({
          techniqueId: 'zoom-transition',
          params: { durationSec: Math.min(1, getTransitionDurationSec(sc.transitionIn)) },
        });
      } else {
        techniques.push({ techniqueId: 'hard-cut', params: {} });
      }
      if (sc.captionAnimation && KINETIC_CAPTION_STYLES.has(sc.captionAnimation)) {
        techniques.push({
          techniqueId: 'kinetic-captions',
          params: { style: sc.captionAnimation },
        });
      } else {
        techniques.push({ techniqueId: 'caption-safe-placement', params: {} });
      }
      return {
        id: `scene-${sc.sceneNumber}`,
        startSec,
        durationSec: sc.durationSec as number,
        role: i === 0 ? 'hook' : i === snapshot.length - 1 ? 'payoff' : 'setup',
        techniques,
      };
    });
    const globalTechniques: TechniqueNode[] = [
      { techniqueId: 'loudness-normalise', params: { targetLufs: -14 } },
      { techniqueId: 'export-vertical-master', params: { width: 1080, height: 1920 } },
      { techniqueId: 'export-approval-gate', params: {} },
    ];
    if (params.creditEnabled === true) {
      globalTechniques.push({ techniqueId: 'credit-line', params: { enabled: true } });
    }
    return {
      version: 1,
      formatId: 'reels-shorts',
      title,
      scenes,
      globalTechniques,
    };
  } catch {
    return withheldScenePlan();
  }
}
