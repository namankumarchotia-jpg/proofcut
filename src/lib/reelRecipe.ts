/**
 * Reel Recipe — one coherent strategy combination per reel (Round 12, DIAGNOSIS_R12.md §2.3).
 *
 * Before this module, five strategies were picked independently: caption animation
 * ("Text Animation Default"), transitions (Auto Scene Mix), pacing (Auto Theme run
 * settings), music (Openverse search by BPM) and footage (Pixabay keyword search).
 * Nothing guaranteed they agreed on mood, so a calm piano bed could sit under snappy
 * zoom punch-ins and a high-energy caption style. A reel now gets exactly ONE recipe,
 * chosen once, before any asset is fetched, and logged with the reason. Every later
 * stage reads the recipe; no stage may choose its own caption style, transition set,
 * pacing, effect set or music on its own.
 *
 * All values come from the existing Knowledge Book / theme system so nothing is
 * invented: caption styles are the 18 Knowledge Book text animations, transitions are
 * the 3 existing SceneTransitionType values, Ken Burns presets are the 6 existing
 * ones, karaoke styles are the 4 existing ones. Numeric parameters (beats per cut,
 * BPM ranges, snap tolerance, line pause) are PLACEHOLDERS until a golden-set baseline
 * exists (D4; Sprint rule: every threshold is a placeholder).
 */
import type {
  CaptionAnimationStyleId,
  KaraokeCaptionStyleId,
  KenBurnsPreset,
  SceneTransitionType,
} from '../types/studio';

export type ReelMood = 'calm' | 'punchy' | 'serious' | 'playful';

export type ReelRecipePresetId = 'calm_night' | 'punchy_hook' | 'serious_explainer' | 'playful_hook';

export type ReelVisualIntent = 'literal' | 'metaphor' | 'textCard';

export interface ReelRecipe {
  id: string;
  presetId: ReelRecipePresetId;
  chosenAt: string;
  chosenBy: 'auto' | 'human';
  reason: string;
  mood: ReelMood;
  /** Optional pacing learned from a reference video (average seconds per shot). Set by applyLearnedStyleToRecipe; the Studio passes it as targetPacingSec when a learned style is picked. */
  pacingSecondsPerScene?: number;
  caption: {
    style: CaptionAnimationStyleId;
    karaokeStyle: KaraokeCaptionStyleId;
    /** Authored short text (max 11 words), never a copy of the voiceover line. */
    onscreenTextRule: string;
  };
  edit: {
    /** Placeholder until a baseline exists. */
    beatsPerCut: number;
    transitionSet: SceneTransitionType[];
    kenBurns: KenBurnsPreset[];
    punchIns: boolean;
  };
  effects: {
    /** Closed allow-list. Values: 'ken_burns' | 'zoom_punch_in' | 'caption_animation' | 'beat_snap'. */
    set: string[];
  };
  music: {
    energy: 'low' | 'medium' | 'high';
    /** Placeholder BPM range until a baseline exists. */
    bpmRange: [number, number];
    licenceRequired: true;
  };
  visual: {
    defaultIntent: ReelVisualIntent;
    searchStyle: 'concrete_nouns' | 'mood_keywords';
    textCardAllowed: boolean;
  };
}

/**
 * Which moods each caption animation fits. A style may be tagged for several moods.
 * Source: the 18 Knowledge Book text animations (@bendoescareer reel DgoQJnxt4pA).
 */
export const CAPTION_STYLE_MOODS: Record<CaptionAnimationStyleId, ReelMood[]> = {
  split_flap: ['serious'],
  typewriter: ['calm', 'serious'],
  scramble_decode: ['punchy'],
  mask_rise: ['calm', 'serious'],
  gradient_flow: ['playful'],
  word_stagger: ['calm', 'serious'],
  variable_weight: ['calm', 'serious'],
  marker_highlight: ['calm', 'serious'],
  number_count_up: ['punchy', 'serious'],
  rotating_word: ['playful', 'punchy'],
  scroll_reveal: ['calm'],
  outline_to_fill: ['serious'],
  rgb_glitch: ['punchy'],
  text_on_a_path: ['playful'],
  squiggle_underline: ['playful'],
  '3d_extrude': ['punchy', 'playful'],
  text_mask: ['playful'],
  strike_and_replace: ['punchy'],
};

/** Which moods each transition fits. */
export const TRANSITION_MOODS: Record<SceneTransitionType, ReelMood[]> = {
  crossfade: ['calm', 'serious'],
  whip_pan: ['punchy', 'playful'],
  zoom_cut: ['punchy', 'serious', 'playful'],
};

/** Which moods each Ken Burns preset fits. */
export const KEN_BURNS_MOODS: Record<KenBurnsPreset, ReelMood[]> = {
  zoom_in_center: ['calm', 'serious'],
  zoom_out_center: ['calm', 'serious'],
  pan_left_to_right: ['serious', 'playful', 'punchy'],
  pan_right_to_left: ['serious', 'playful', 'punchy'],
  zoom_in_top: ['punchy', 'playful'],
  zoom_in_bottom: ['punchy', 'playful'],
};

/** Mood words an asset's mood tag must match for the coherence lint (L3). */
export const MOOD_TAG_WORDS: Record<ReelMood, string[]> = {
  calm: ['calm', 'cinematic', 'ambient', 'slow', 'night', 'quiet', 'peaceful', 'soft'],
  punchy: ['punchy', 'energetic', 'fast', 'bold', 'intense', 'dynamic', 'action'],
  serious: ['serious', 'finance', 'education', 'news', 'documentary', 'business', 'professional'],
  playful: ['playful', 'fun', 'comedy', 'light', 'happy', 'cheerful', 'colorful'],
};

export const RECIPE_BEAT_SNAP_TOLERANCE_SEC = 0.15;
export const RECIPE_LINE_PAUSE_SEC = 0.3;
export const RECIPE_MIN_SCENE_SEC = 2.0;
export const RECIPE_MAX_SCENE_SEC = 8.5;

const PRESET_DEFS: Record<
  ReelRecipePresetId,
  {
    mood: ReelMood;
    captionStyle: CaptionAnimationStyleId;
    karaokeStyle: KaraokeCaptionStyleId;
    beatsPerCut: number;
    transitionSet: SceneTransitionType[];
    kenBurns: KenBurnsPreset[];
    punchIns: boolean;
    effects: string[];
    musicEnergy: 'low' | 'medium' | 'high';
    bpmRange: [number, number];
    defaultIntent: ReelVisualIntent;
  }
> = {
  calm_night: {
    mood: 'calm',
    captionStyle: 'typewriter',
    karaokeStyle: 'quiet_11pm',
    beatsPerCut: 4,
    transitionSet: ['crossfade'],
    kenBurns: ['zoom_in_center', 'zoom_out_center'],
    punchIns: false,
    effects: ['ken_burns', 'caption_animation'],
    musicEnergy: 'low',
    bpmRange: [60, 90],
    defaultIntent: 'literal',
  },
  punchy_hook: {
    mood: 'punchy',
    captionStyle: 'scramble_decode',
    karaokeStyle: 'bold_pop',
    beatsPerCut: 2,
    transitionSet: ['whip_pan', 'zoom_cut'],
    kenBurns: ['zoom_in_top', 'zoom_in_bottom'],
    punchIns: true,
    effects: ['ken_burns', 'zoom_punch_in', 'caption_animation', 'beat_snap'],
    musicEnergy: 'high',
    bpmRange: [110, 150],
    defaultIntent: 'metaphor',
  },
  serious_explainer: {
    mood: 'serious',
    captionStyle: 'split_flap',
    karaokeStyle: 'minimal',
    beatsPerCut: 4,
    transitionSet: ['crossfade', 'zoom_cut'],
    kenBurns: ['pan_left_to_right', 'zoom_in_center'],
    punchIns: false,
    effects: ['ken_burns', 'caption_animation'],
    musicEnergy: 'medium',
    bpmRange: [85, 115],
    defaultIntent: 'literal',
  },
  playful_hook: {
    mood: 'playful',
    captionStyle: 'rotating_word',
    karaokeStyle: 'hinglish',
    beatsPerCut: 2,
    transitionSet: ['zoom_cut', 'whip_pan'],
    kenBurns: ['zoom_in_top', 'pan_left_to_right'],
    punchIns: true,
    effects: ['ken_burns', 'zoom_punch_in', 'caption_animation'],
    musicEnergy: 'medium',
    bpmRange: [100, 135],
    defaultIntent: 'metaphor',
  },
};

export const RECIPE_PRESET_IDS: ReelRecipePresetId[] = [
  'calm_night',
  'punchy_hook',
  'serious_explainer',
  'playful_hook',
];

export const RECIPE_PRESET_LABELS: Record<ReelRecipePresetId, string> = {
  calm_night: 'Calm Night — slow, quiet, late-night',
  punchy_hook: 'Punchy Hook — fast cuts, high energy',
  serious_explainer: 'Serious Explainer — measured, clear',
  playful_hook: 'Playful Hook — light, fun, fast',
};

/**
 * Compatibility rule: a slot value may only appear in a recipe whose mood it is
 * tagged for. A recipe is valid only when every value fits its mood.
 */
export function validateRecipe(recipe: ReelRecipe): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  const def = PRESET_DEFS[recipe.presetId];
  if (!def) {
    return { valid: false, issues: [`Unknown recipe preset "${recipe.presetId}".`] };
  }
  if (recipe.mood !== def.mood) {
    issues.push(`Recipe mood "${recipe.mood}" does not match preset "${recipe.presetId}" (mood "${def.mood}").`);
  }
  if (!CAPTION_STYLE_MOODS[recipe.caption.style]?.includes(recipe.mood)) {
    issues.push(`Caption style "${recipe.caption.style}" is not tagged for mood "${recipe.mood}".`);
  }
  for (const t of recipe.edit.transitionSet) {
    if (!TRANSITION_MOODS[t]?.includes(recipe.mood)) {
      issues.push(`Transition "${t}" is not tagged for mood "${recipe.mood}".`);
    }
  }
  for (const k of recipe.edit.kenBurns) {
    if (!KEN_BURNS_MOODS[k]?.includes(recipe.mood)) {
      issues.push(`Ken Burns preset "${k}" is not tagged for mood "${recipe.mood}".`);
    }
  }
  if (recipe.edit.punchIns && recipe.mood === 'calm') {
    issues.push('Zoom punch-ins are not allowed in a calm recipe.');
  }
  if (recipe.music.bpmRange[0] > recipe.music.bpmRange[1]) {
    issues.push('Music BPM range is inverted (min is above max).');
  }
  return { valid: issues.length === 0, issues };
}

export function createRecipe(
  presetId: ReelRecipePresetId,
  chosenBy: 'auto' | 'human',
  reason: string
): ReelRecipe {
  const def = PRESET_DEFS[presetId];
  const recipe: ReelRecipe = {
    id: `recipe-${presetId}`,
    presetId,
    chosenAt: new Date().toISOString(),
    chosenBy,
    reason: reason || `Preset "${presetId}" selected.`,
    mood: def.mood,
    caption: {
      style: def.captionStyle,
      karaokeStyle: def.karaokeStyle,
      onscreenTextRule: 'Authored short text, max 11 words, never a copy of the voiceover line.',
    },
    edit: {
      beatsPerCut: def.beatsPerCut,
      transitionSet: [...def.transitionSet],
      kenBurns: [...def.kenBurns],
      punchIns: def.punchIns,
    },
    effects: { set: [...def.effects] },
    music: { energy: def.musicEnergy, bpmRange: [...def.bpmRange] as [number, number], licenceRequired: true },
    visual: { defaultIntent: def.defaultIntent, searchStyle: 'concrete_nouns', textCardAllowed: true },
  };
  return recipe;
}

/**
 * Suggests one preset from the Auto Theme inputs. Auto Theme picks the preset;
 * a human can override it before generation (override is logged as chosenBy 'human').
 */
export function suggestRecipePreset(input: {
  themeId?: string | null;
  emotion?: 'auto' | 'high_arousal' | 'low_arousal';
  pacingSecondsPerScene?: number | null;
  karaokeStyle?: KaraokeCaptionStyleId | null;
  musicMood?: string | null;
}): { presetId: ReelRecipePresetId; reason: string } {
  if (input.emotion === 'high_arousal') {
    return { presetId: 'punchy_hook', reason: 'High-arousal goal — punchy preset (fast cuts, high-energy music).' };
  }
  if (input.emotion === 'low_arousal') {
    return { presetId: 'calm_night', reason: 'Low-arousal goal — calm preset (slow cuts, quiet captions).' };
  }
  const theme = (input.themeId ?? '').toLowerCase();
  if (theme.includes('comedy')) {
    return { presetId: 'playful_hook', reason: 'Comedy theme — playful preset.' };
  }
  if (
    theme.includes('finance') ||
    theme.includes('education') ||
    theme.includes('tech') ||
    theme.includes('news') ||
    theme.includes('true_crime') ||
    theme.includes('documentary')
  ) {
    return { presetId: 'serious_explainer', reason: `Theme "${input.themeId}" — serious explainer preset.` };
  }
  if (input.karaokeStyle === 'bold_pop') {
    return { presetId: 'punchy_hook', reason: 'Bold caption style — punchy preset.' };
  }
  if (input.pacingSecondsPerScene != null && input.pacingSecondsPerScene < 3.0) {
    return { presetId: 'punchy_hook', reason: 'Fast pacing (under 3s/scene) — punchy preset.' };
  }
  return {
    presetId: 'calm_night',
    reason: 'Default for the late-night audience — calm preset (slow cuts, quiet captions).',
  };
}

/** Human override before generation. The override is logged (chosenBy 'human'). */
export function overrideRecipe(
  recipe: ReelRecipe,
  presetId: ReelRecipePresetId,
  reason: string
): ReelRecipe {
  const next = createRecipe(presetId, 'human', reason || `Human override to "${presetId}".`);
  next.id = recipe.id;
  return next;
}
