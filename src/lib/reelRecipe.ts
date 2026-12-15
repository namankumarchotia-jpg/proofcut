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
 *
 * Batch 60 owner fix (batch59 hunt #4): validateRecipe rejects
 * forged recipes (licenceRequired not exactly true, NaN/out-of-range
 * bpm/beats/pacing, effects outside the closed allow-list, unknown
 * caption/karaoke/transition/ken-burns values, sensitive/guarantee
 * reason or onscreen rule) instead of reading them valid;
 * createRecipe/suggestRecipePreset/overrideRecipe withhold
 * sensitive reason/theme text without echo and never throw on
 * unknown preset / null input (unknown preset yields an explicitly
 * invalid sentinel recipe validateRecipe rejects — never a silent
 * substitution of a real preset); mood tables, preset ids/labels
 * and created recipes are deep-frozen.
 */
import { hasUnsafeClaimText, stripInvisibleControls } from './proofCard';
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

/** Tables and created recipes are immutable once published. */
const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
};
const isRec = (v: unknown): v is Record<string, unknown> => {
  // Batch 122: a revoked/throwing proxy reads corrupt, not a throw.
  try {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
  } catch { return false; }
};
/** Sensitive/guarantee/injection/clearance or invisible-split text. */
const unsafeText = (v: unknown): boolean =>
  typeof v === 'string' && v.length > 0 &&
  (hasUnsafeClaimText(v) || stripInvisibleControls(v) !== v);
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !unsafeText(v);
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/**
 * Batch 122 owner fix 4 (batch121 hunt #4): chosenAt must be a
 * real bounded ISO date, not merely clean text — forged
 * 2999-01-01 / 2999-13-45 / not-a-date / 1999-01-01 previously
 * read valid:true on an otherwise clean recipe. Calendar
 * components are validated directly (month/day incl. leap
 * years, time and offset ranges) because Date.parse alone
 * normalises some overflow dates; the year window is sane
 * (2020–2100). Date-only and full ISO datetime forms (the
 * createRecipe toISOString form included) both count. The
 * value itself is never echoed in issues.
 */
const chosenAtOk = (v: unknown): v is string => {
  if (!cleanText(v, 60)) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})?)?$/
    .exec(v);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 2020 || year > 2100 || month < 1 || month > 12) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30,
    31, 31, 30, 31, 30, 31][month - 1];
  if (day < 1 || day > daysInMonth) return false;
  if (m[4] !== undefined
    && (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6]) > 59)) {
    return false;
  }
  if (m[7] && m[7] !== 'Z') {
    const offH = Number(m[7].slice(1, 3));
    const offM = Number(m[7].slice(4, 6));
    if (offH > 14 || offM > 59 || (offH === 14 && offM !== 0)) return false;
  }
  return Number.isFinite(Date.parse(v));
};
/**
 * Batch 122: getter-safe field/list snapshots for
 * validateRecipe/suggestRecipePreset — a throwing getter
 * previously threw echoing its error text (phone included)
 * instead of reading invalid/no-signal. A corrupt field
 * snapshots as the THREW sentinel and fails its own check;
 * other fields still judge on their snapshotted values.
 */
const THREW = Symbol('threw');
const snapField = (obj: unknown, key: string): unknown => {
  try {
    return obj && typeof obj === 'object'
      ? (obj as Record<string, unknown>)[key] : THREW;
  } catch { return THREW; }
};
const snapList = (
  v: unknown, cap: number,
): { items: unknown[]; length: number } | null => {
  try {
    if (!Array.isArray(v)) return null;
    const length: unknown = v.length;
    if (!Number.isInteger(length) || (length as number) < 0) return null;
    const items: unknown[] = [];
    for (let i = 0; i < Math.min(length as number, cap); i += 1) {
      items.push(v[i]);
    }
    return { items, length: length as number };
  } catch { return null; }
};

/**
 * Which moods each caption animation fits. A style may be tagged for several moods.
 * Source: the 18 Knowledge Book text animations (@bendoescareer reel DgoQJnxt4pA).
 */
export const CAPTION_STYLE_MOODS: Record<CaptionAnimationStyleId, ReelMood[]> = deepFreeze({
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
});

/** Which moods each transition fits. */
export const TRANSITION_MOODS: Record<SceneTransitionType, ReelMood[]> = deepFreeze({
  crossfade: ['calm', 'serious'],
  whip_pan: ['punchy', 'playful'],
  zoom_cut: ['punchy', 'serious', 'playful'],
});

/** Which moods each Ken Burns preset fits. */
export const KEN_BURNS_MOODS: Record<KenBurnsPreset, ReelMood[]> = deepFreeze({
  zoom_in_center: ['calm', 'serious'],
  zoom_out_center: ['calm', 'serious'],
  pan_left_to_right: ['serious', 'playful', 'punchy'],
  pan_right_to_left: ['serious', 'playful', 'punchy'],
  zoom_in_top: ['punchy', 'playful'],
  zoom_in_bottom: ['punchy', 'playful'],
});

/** Mood words an asset's mood tag must match for the coherence lint (L3). */
export const MOOD_TAG_WORDS: Record<ReelMood, string[]> = deepFreeze({
  calm: ['calm', 'cinematic', 'ambient', 'slow', 'night', 'quiet', 'peaceful', 'soft'],
  punchy: ['punchy', 'energetic', 'fast', 'bold', 'intense', 'dynamic', 'action'],
  serious: ['serious', 'finance', 'education', 'news', 'documentary', 'business', 'professional'],
  playful: ['playful', 'fun', 'comedy', 'light', 'happy', 'cheerful', 'colorful'],
});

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
> = deepFreeze({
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
});

export const RECIPE_PRESET_IDS: ReelRecipePresetId[] = deepFreeze([
  'calm_night',
  'punchy_hook',
  'serious_explainer',
  'playful_hook',
]);

export const RECIPE_PRESET_LABELS: Record<ReelRecipePresetId, string> = deepFreeze({
  calm_night: 'Calm Night — slow, quiet, late-night',
  punchy_hook: 'Punchy Hook — fast cuts, high energy',
  serious_explainer: 'Serious Explainer — measured, clear',
  playful_hook: 'Playful Hook — light, fun, fast',
});

/** Closed effect allow-list (see ReelRecipe.effects). */
const EFFECT_ALLOWLIST: readonly string[] = deepFreeze([
  'ken_burns', 'zoom_punch_in', 'caption_animation', 'beat_snap',
]);
const KARAOKE_STYLES: readonly string[] = deepFreeze([
  'quiet_11pm', 'bold_pop', 'minimal', 'hinglish',
]);
const MOODS: readonly string[] = deepFreeze(['calm', 'punchy', 'serious', 'playful']);
const MUSIC_ENERGIES: readonly string[] = deepFreeze(['low', 'medium', 'high']);
const VISUAL_INTENTS: readonly string[] = deepFreeze(['literal', 'metaphor', 'textCard']);
const SEARCH_STYLES: readonly string[] = deepFreeze(['concrete_nouns', 'mood_keywords']);

/** Clean short label safe to name in an issue; otherwise withheld. */
const named = (v: unknown): string => (cleanText(v, 64) ? `"${v}"` : '(withheld)');
/** Own-property preset lookup: '__proto__'/'constructor' are unknown. */
const presetDef = (presetId: unknown) =>
  typeof presetId === 'string' &&
  Object.prototype.hasOwnProperty.call(PRESET_DEFS, presetId)
    ? PRESET_DEFS[presetId as ReelRecipePresetId] : undefined;

/**
 * Compatibility rule: a slot value may only appear in a recipe whose mood it is
 * tagged for. A recipe is valid only when every value fits its mood — and,
 * batch 60, only when the record itself is well-formed: licenceRequired
 * exactly true (a forged false never validates), finite bounded
 * bpm/beats/pacing (NaN never validates), effects inside the closed
 * allow-list, known caption/karaoke/transition/ken-burns values, and no
 * sensitive/guarantee text in reason/onscreen rule. Null/corrupt input
 * reads invalid, never throws, and issues never echo withheld text.
 */
export function validateRecipe(recipe: ReelRecipe): { valid: boolean; issues: string[] } {
  if (!isRec(recipe)) {
    return { valid: false, issues: ['Recipe record is missing or corrupt — withheld, never valid.'] };
  }
  // Batch 122: snapshot every field getter-safely first; a
  // throwing getter reads corrupt/invalid for its field,
  // never throws echoing.
  const presetId = snapField(recipe, 'presetId');
  const recipeId = snapField(recipe, 'id');
  const chosenAt = snapField(recipe, 'chosenAt');
  const chosenBy = snapField(recipe, 'chosenBy');
  const reason = snapField(recipe, 'reason');
  const mood = snapField(recipe, 'mood');
  const pacing = snapField(recipe, 'pacingSecondsPerScene');
  const captionRaw = snapField(recipe, 'caption');
  const editRaw = snapField(recipe, 'edit');
  const effectsRaw = snapField(recipe, 'effects');
  const musicRaw = snapField(recipe, 'music');
  const visualRaw = snapField(recipe, 'visual');
  const issues: string[] = [];
  const def = presetDef(presetId);
  if (!def) {
    issues.push(`Unknown recipe preset ${named(presetId)}.`);
  }
  if (!cleanText(recipeId, 200)) issues.push('Recipe id is missing, overlong or withheld text.');
  if (!chosenAtOk(chosenAt)) {
    issues.push('Recipe chosenAt is missing, overlong, withheld text or not a real bounded ISO date — withheld without echo.');
  }
  if (chosenBy !== 'auto' && chosenBy !== 'human') {
    issues.push('Recipe chosenBy is not auto/human (corrupt record).');
  }
  if (!cleanText(reason, 300)) {
    issues.push('Recipe reason is missing, overlong or carries sensitive/guarantee text — withheld without echo.');
  }
  const moodOk = typeof mood === 'string' && MOODS.includes(mood);
  if (!moodOk) issues.push(`Recipe mood ${named(mood)} is not a known mood.`);
  if (def && moodOk && mood !== def.mood) {
    issues.push(`Recipe mood "${mood}" does not match preset "${presetId as string}" (mood "${def.mood}").`);
  }
  if (pacing != null && !finiteIn(pacing, 0.1, 60)) {
    issues.push('Recipe pacingSecondsPerScene is not finite/bounded (corrupt record; value withheld).');
  }
  const caption = isRec(captionRaw) ? captionRaw : null;
  if (!caption) {
    issues.push('Recipe caption block is missing or corrupt.');
  } else {
    const style = snapField(caption, 'style');
    const karaokeStyle = snapField(caption, 'karaokeStyle');
    const onscreenTextRule = snapField(caption, 'onscreenTextRule');
    if (typeof style !== 'string' ||
        !Object.prototype.hasOwnProperty.call(CAPTION_STYLE_MOODS, style)) {
      issues.push(`Caption style ${named(style)} is not a known style.`);
    } else if (moodOk &&
        !CAPTION_STYLE_MOODS[style as CaptionAnimationStyleId]
          .includes(mood as ReelMood)) {
      issues.push(`Caption style "${style}" is not tagged for mood "${mood as string}".`);
    }
    if (typeof karaokeStyle !== 'string' ||
        !KARAOKE_STYLES.includes(karaokeStyle)) {
      issues.push(`Karaoke style ${named(karaokeStyle)} is not a known style.`);
    }
    if (!cleanText(onscreenTextRule, 300)) {
      issues.push('Caption onscreenTextRule is missing, overlong or carries sensitive/guarantee text — withheld without echo.');
    }
  }
  const edit = isRec(editRaw) ? editRaw : null;
  if (!edit) {
    issues.push('Recipe edit block is missing or corrupt.');
  } else {
    const beatsPerCut = snapField(edit, 'beatsPerCut');
    const transitionSet = snapList(snapField(edit, 'transitionSet'), 8);
    const kenBurns = snapList(snapField(edit, 'kenBurns'), 8);
    const punchIns = snapField(edit, 'punchIns');
    if (!finiteIn(beatsPerCut, 0.5, 16)) {
      issues.push('Recipe beatsPerCut is not finite/bounded (corrupt record; value withheld).');
    }
    if (!transitionSet || transitionSet.length === 0 ||
        transitionSet.length > 8) {
      issues.push('Recipe transitionSet is missing, empty or overlong.');
    } else {
      for (const t of transitionSet.items) {
        if (typeof t !== 'string' ||
            !Object.prototype.hasOwnProperty.call(TRANSITION_MOODS, t)) {
          issues.push(`Transition ${named(t)} is not a known transition.`);
        } else if (moodOk &&
            !TRANSITION_MOODS[t as SceneTransitionType].includes(mood as ReelMood)) {
          issues.push(`Transition "${t}" is not tagged for mood "${mood as string}".`);
        }
      }
    }
    if (!kenBurns || kenBurns.length === 0 || kenBurns.length > 8) {
      issues.push('Recipe kenBurns set is missing, empty or overlong.');
    } else {
      for (const k of kenBurns.items) {
        if (typeof k !== 'string' ||
            !Object.prototype.hasOwnProperty.call(KEN_BURNS_MOODS, k)) {
          issues.push(`Ken Burns preset ${named(k)} is not a known preset.`);
        } else if (moodOk &&
            !KEN_BURNS_MOODS[k as KenBurnsPreset].includes(mood as ReelMood)) {
          issues.push(`Ken Burns preset "${k}" is not tagged for mood "${mood as string}".`);
        }
      }
    }
    if (typeof punchIns !== 'boolean') {
      issues.push('Recipe punchIns is not a boolean (corrupt record).');
    } else if (punchIns && mood === 'calm') {
      issues.push('Zoom punch-ins are not allowed in a calm recipe.');
    }
  }
  const effects = isRec(effectsRaw) ? effectsRaw : null;
  const effectSet = effects
    ? snapList(snapField(effects, 'set'), EFFECT_ALLOWLIST.length) : null;
  if (!effectSet || effectSet.length === 0 ||
      effectSet.length > EFFECT_ALLOWLIST.length) {
    issues.push('Recipe effects set is missing, empty or overlong.');
  } else {
    for (const e of effectSet.items) {
      if (typeof e !== 'string' || !EFFECT_ALLOWLIST.includes(e)) {
        issues.push(`Effect ${named(e)} is outside the closed allow-list.`);
      }
    }
    if (new Set(effectSet.items).size !== effectSet.length) {
      issues.push('Recipe effects set carries duplicates (corrupt record).');
    }
  }
  const music = isRec(musicRaw) ? musicRaw : null;
  if (!music) {
    issues.push('Recipe music block is missing or corrupt.');
  } else {
    const energy = snapField(music, 'energy');
    const bpmRange = snapList(snapField(music, 'bpmRange'), 2);
    const licenceRequired = snapField(music, 'licenceRequired');
    if (typeof energy !== 'string' || !MUSIC_ENERGIES.includes(energy)) {
      issues.push(`Music energy ${named(energy)} is not low/medium/high.`);
    }
    if (!bpmRange || bpmRange.length !== 2 ||
        !finiteIn(bpmRange.items[0], 30, 240) ||
        !finiteIn(bpmRange.items[1], 30, 240)) {
      issues.push('Music BPM range is not a finite bounded [min, max] pair (corrupt record; values withheld).');
    } else if ((bpmRange.items[0] as number) > (bpmRange.items[1] as number)) {
      issues.push('Music BPM range is inverted (min is above max).');
    }
    if (licenceRequired !== true) {
      issues.push('Music licenceRequired is not exactly true — a recipe never waives the music licence.');
    }
  }
  const visual = isRec(visualRaw) ? visualRaw : null;
  if (!visual) {
    issues.push('Recipe visual block is missing or corrupt.');
  } else {
    const defaultIntent = snapField(visual, 'defaultIntent');
    const searchStyle = snapField(visual, 'searchStyle');
    const textCardAllowed = snapField(visual, 'textCardAllowed');
    if (typeof defaultIntent !== 'string' ||
        !VISUAL_INTENTS.includes(defaultIntent)) {
      issues.push(`Visual defaultIntent ${named(defaultIntent)} is not a known intent.`);
    }
    if (typeof searchStyle !== 'string' ||
        !SEARCH_STYLES.includes(searchStyle)) {
      issues.push(`Visual searchStyle ${named(searchStyle)} is not a known style.`);
    }
    if (typeof textCardAllowed !== 'boolean') {
      issues.push('Visual textCardAllowed is not a boolean (corrupt record).');
    }
  }
  return { valid: issues.length === 0, issues };
}

/** Reason safe to log: clean text verbatim, anything else withheld. */
const safeReason = (reason: unknown, fallback: string): string =>
  cleanText(reason, 300)
    ? reason
    : typeof reason === 'string' && reason.trim()
      ? 'Reason withheld — sensitive or overlong text, not logged verbatim.'
      : fallback;

export function createRecipe(
  presetId: ReelRecipePresetId,
  chosenBy: 'auto' | 'human',
  reason: string
): ReelRecipe {
  const def = presetDef(presetId);
  const by: 'auto' | 'human' = chosenBy === 'human' ? 'human' : 'auto';
  if (!def) {
    // Fail-closed sentinel: no silent substitution of a real preset.
    // presetId is not a known preset, so validateRecipe rejects it;
    // the unknown value itself is never echoed (it may be sensitive).
    return deepFreeze<ReelRecipe>({
      id: 'recipe-unknown_preset',
      presetId: 'unknown_preset' as ReelRecipePresetId,
      chosenAt: new Date().toISOString(),
      chosenBy: by,
      reason: 'Unknown recipe preset withheld — no preset substituted; recipe is invalid until a known preset is chosen.',
      mood: 'calm',
      caption: {
        style: 'typewriter',
        karaokeStyle: 'quiet_11pm',
        onscreenTextRule: 'Authored short text, max 11 words, never a copy of the voiceover line.',
      },
      edit: { beatsPerCut: 4, transitionSet: ['crossfade'], kenBurns: ['zoom_in_center'], punchIns: false },
      effects: { set: ['caption_animation'] },
      music: { energy: 'low', bpmRange: [60, 90], licenceRequired: true },
      visual: { defaultIntent: 'literal', searchStyle: 'concrete_nouns', textCardAllowed: true },
    });
  }
  return deepFreeze<ReelRecipe>({
    id: `recipe-${presetId}`,
    presetId,
    chosenAt: new Date().toISOString(),
    chosenBy: by,
    reason: safeReason(reason, `Preset "${presetId}" selected.`),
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
  });
}

/**
 * Suggests one preset from the Auto Theme inputs. Auto Theme picks the preset;
 * a human can override it before generation (override is logged as chosenBy 'human').
 * Null/corrupt input reads as no signal (calm default); sensitive theme or
 * music-mood text is ignored as a signal and never echoed in the reason;
 * non-finite pacing never reads as fast pacing.
 */
export function suggestRecipePreset(input: {
  themeId?: string | null;
  emotion?: 'auto' | 'high_arousal' | 'low_arousal';
  pacingSecondsPerScene?: number | null;
  karaokeStyle?: KaraokeCaptionStyleId | null;
  musicMood?: string | null;
}): { presetId: ReelRecipePresetId; reason: string } {
  // Batch 122: snapshot signals getter-safely — a throwing
  // themeId/emotion/etc. getter reads no-signal for that
  // field, never throws echoing.
  const signals = isRec(input) ? input : {};
  const emotion = snapField(signals, 'emotion');
  const themeRaw = snapField(signals, 'themeId');
  const karaokeStyle = snapField(signals, 'karaokeStyle');
  const pacing = snapField(signals, 'pacingSecondsPerScene');
  if (emotion === 'high_arousal') {
    return { presetId: 'punchy_hook', reason: 'High-arousal goal — punchy preset (fast cuts, high-energy music).' };
  }
  if (emotion === 'low_arousal') {
    return { presetId: 'calm_night', reason: 'Low-arousal goal — calm preset (slow cuts, quiet captions).' };
  }
  const themeId = cleanText(themeRaw, 100) ? themeRaw : null;
  const theme = (themeId ?? '').toLowerCase();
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
    return { presetId: 'serious_explainer', reason: `Theme "${themeId}" — serious explainer preset.` };
  }
  if (karaokeStyle === 'bold_pop') {
    return { presetId: 'punchy_hook', reason: 'Bold caption style — punchy preset.' };
  }
  if (finiteIn(pacing, 0.1, 60) && pacing < 3.0) {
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
  const next = createRecipe(
    presetId, 'human',
    typeof reason === 'string' && reason.trim()
      ? reason
      : presetDef(presetId)
        ? `Human override to "${presetId}".`
        : '',
  );
  // Preserve identity only when it is clean text; a forged/sensitive
  // id on the prior recipe is withheld, never carried forward.
  const priorId = isRec(recipe) && cleanText(recipe.id, 200) ? recipe.id : null;
  return priorId && priorId !== next.id
    ? deepFreeze<ReelRecipe>({ ...next, id: priorId })
    : next;
}
