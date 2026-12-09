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
 */
import type { CaptionAnimationStyleId, KaraokeCaptionStyleId } from '../types/studio';
import { planLearnedPacing, type PacingPlan } from './generationQuality';
import { BANNED_HOOK_OPENERS, HOOK_MAX_WORDS } from './hookGuard';
import type { LearnedEditingStyle } from './videoLearning';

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

const productRule = (source: string): TechniqueEvidence => ({
  source,
  n: null,
  label: 'product rule, not a measured metric',
});

/** Pacing techniques from an enforced pacing plan. `evidence` carries the
 * learned style's source + sample size when the caller knows it; a plan
 * from an explicit target pacing is labelled as such, never as learned. */
export function pacingTechniques(
  plan: PacingPlan,
  evidence: TechniqueEvidence
): EditTechnique[] {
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
      evidence,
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

/** Caption techniques: chosen animation/karaoke style + the separation rule. */
export function captionTechniques(params: {
  captionAnimation?: CaptionAnimationStyleId | null;
  karaokeStyle?: KaraokeCaptionStyleId | null;
  evidence?: TechniqueEvidence;
}): EditTechnique[] {
  const out: EditTechnique[] = [];
  if (params.captionAnimation) {
    out.push({
      id: 'caption.animation',
      category: 'caption',
      parameters: { animation: params.captionAnimation },
      evidence: params.evidence ?? productRule('recipe/human caption-animation choice'),
    });
  }
  if (params.karaokeStyle) {
    out.push({
      id: 'caption.karaoke_style',
      category: 'caption',
      parameters: { karaokeStyle: params.karaokeStyle },
      evidence: params.evidence ?? productRule('recipe/human karaoke-style choice'),
    });
  }
  out.push({
    id: 'caption.voice_separation',
    category: 'caption',
    parameters: { captionCopiesVoiceover: false, digitsInVoiceover: false },
    evidence: productRule('hard rule: voiceover and on-screen text are different texts'),
  });
  return out;
}

/**
 * Full declarative recipe for one generation: pacing (when a learned style
 * or explicit target drives it), hook, and caption techniques.
 * `styleSampleSize` is the measured n behind the style when known
 * (e.g. per-niche aggregation); omit it and the label says n unknown —
 * it is never guessed.
 */
export function buildEditRecipeTechniques(params: {
  learnedStyle?: LearnedEditingStyle | null;
  targetPacingSec?: number | null;
  styleSampleSize?: number | null;
  captionAnimation?: CaptionAnimationStyleId | null;
  karaokeStyle?: KaraokeCaptionStyleId | null;
}): EditTechnique[] {
  const techniques: EditTechnique[] = [];
  const plan = planLearnedPacing(
    params.learnedStyle?.patterns.avgShotLengthSec ?? params.targetPacingSec
  );
  if (plan) {
    const n =
      typeof params.styleSampleSize === 'number' && params.styleSampleSize > 0
        ? params.styleSampleSize
        : null;
    const evidence: TechniqueEvidence = params.learnedStyle
      ? {
          source: `learned style "${params.learnedStyle.sourceLabel}" (Gemini-measured avgShotLengthSec)`,
          n,
          label: n != null ? `n=${n} measured video(s)` : 'sample size not recorded for this style',
        }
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
      captionAnimation: params.captionAnimation,
      karaokeStyle: params.karaokeStyle,
    })
  );
  return techniques;
}

/** Stable id list for taxonomy/DSL reference; order is declaration order. */
export const EDIT_TECHNIQUE_IDS: readonly EditTechniqueId[] = [
  'pacing.learned_shot_length',
  'pacing.voice_word_budget',
  'hook.max_words',
  'hook.banned_openers',
  'hook.fresh_for_topic',
  'caption.animation',
  'caption.karaoke_style',
  'caption.voice_separation',
] as const;

import type { ReelScene } from '../types/studio';
import type { EditPlan, TechniqueNode } from './editPlan';
import { getTransitionDurationSec } from './editingEffects';

const KINETIC_CAPTION_STYLES = new Set([
  'word_stagger', 'typewriter', 'mask_rise', 'marker_highlight', 'split_flap',
]);

/**
 * Emit W7 edit-plan recipe nodes for a generated run's scenes: one timed
 * EditScene per reel scene (pacing-band target, transition into it,
 * kinetic captions when the animation is in the taxonomy enum, hook node
 * on scene 1) plus global loudness/export/approval-gate nodes. Only
 * taxonomy ids/params that validate are emitted; anything unmapped is
 * omitted, never invented.
 */
export function buildSceneEditPlan(params: {
  title: string;
  scenes: ReelScene[];
  perSceneSec: number;
  creditEnabled?: boolean;
}): EditPlan {
  let cursor = 0;
  const scenes = params.scenes.map((sc, i) => {
    const startSec = Math.round(cursor * 100) / 100;
    cursor += sc.durationSec;
    const techniques: TechniqueNode[] = [
      { techniqueId: 'pacing-band', params: { targetShotSec: params.perSceneSec } },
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
      durationSec: sc.durationSec,
      role: i === 0 ? 'hook' : i === params.scenes.length - 1 ? 'payoff' : 'setup',
      techniques,
    };
  });
  const globalTechniques: TechniqueNode[] = [
    { techniqueId: 'loudness-normalise', params: { targetLufs: -14 } },
    { techniqueId: 'export-vertical-master', params: { width: 1080, height: 1920 } },
    { techniqueId: 'export-approval-gate', params: {} },
  ];
  if (params.creditEnabled) {
    globalTechniques.push({ techniqueId: 'credit-line', params: { enabled: true } });
  }
  return {
    version: 1,
    formatId: 'reels-shorts',
    title: params.title,
    scenes,
    globalTechniques,
  };
}
