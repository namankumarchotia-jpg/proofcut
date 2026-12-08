/**
 * Learn from Video — learn editing by watching reference videos (Round 16).
 *
 * ProofCut asks Gemini (multimodal video understanding) to watch a reference
 * video and measure how it is edited: cut speed, transitions, captions,
 * effects, music sync, colour look, hook style and structure. The result is a
 * LearnedEditingStyle: concrete, measurable patterns — never vague praise —
 * saved in the browser (localStorage) and reusable on the next reel.
 *
 * No custom model is trained and no paid dependency is added: the analysis
 * runs on the already-registered Gemini key, through the server endpoint
 * POST /api/video-learning/analyze (see server/videoLearning.ts).
 *
 * Storage key: 'proofcut.learned-styles' (JSON array of LearnedEditingStyle).
 */
import { CAPTION_ANIMATION_IDS } from './editingEffects';
import type { ReelRecipe } from './reelRecipe';
import type {
  CaptionAnimationStyleId,
  KaraokeCaptionStyleId,
  SceneTransitionType,
} from '../types/studio';

export const LEARNED_STYLES_STORAGE_KEY = 'proofcut.learned-styles';

/** Closed allow-list for effects a recipe may carry (see reelRecipe.ts). */
const RECIPE_EFFECT_ALLOW_LIST = ['ken_burns', 'zoom_punch_in', 'caption_animation', 'beat_snap'] as const;
type RecipeEffect = (typeof RECIPE_EFFECT_ALLOW_LIST)[number];

/**
 * The measurable editing patterns Gemini reports for a reference video.
 * Every field is a measurement, not an opinion: shot lengths in seconds,
 * cut counts, transition names, caption wording style.
 */
export interface LearnedEditingPatterns {
  /** Average seconds per shot, measured by counting cuts over the video length. */
  avgShotLengthSec: number;
  /** Total cuts divided by video length in minutes. */
  cutsPerMinute: number;
  /** Slow = average shot over 4s; fast = average shot under 2s. */
  pacing: 'slow' | 'medium' | 'fast';
  /** Transition names actually seen (e.g. "hard cut", "crossfade", "whip pan"). */
  transitions: string[];
  /** How on-screen text looks (e.g. "bold white all-caps, 3 words per screen, centred"). */
  captionStyle: string;
  /** How the text moves (e.g. "words pop in one at a time", "typewriter"). */
  captionAnimation: string;
  /** Visual effects actually seen (e.g. "ken burns slow zoom", "zoom punch-in"). */
  effects: string[];
  /** Do cuts and effects land on the music beat? */
  musicSync: 'on-beat' | 'off-beat';
  /** The colour/grade (e.g. "warm, high contrast, slightly desaturated"). */
  colorLook: string;
  /** How the first 2 seconds grab attention. */
  hookStyle: string;
  /** The beats of the video in order (e.g. "hook", "problem", "proof", "payoff"). */
  structure: string[];
  /** Concrete things this edit does well. */
  strengths: string[];
  /** Concrete things to copy in a new edit. */
  replicate: string[];
}

export interface LearnedEditingStyle {
  id: string;
  sourceLabel: string;
  sourceUrl?: string;
  analyzedAt: string;
  /** Gemini model that produced the analysis. */
  model: string;
  patterns: LearnedEditingPatterns;
}

/** The 13 pattern fields, in the order the analysis prompt asks for them. */
export const LEARNED_PATTERN_KEYS: ReadonlyArray<keyof LearnedEditingPatterns> = [
  'avgShotLengthSec',
  'cutsPerMinute',
  'pacing',
  'transitions',
  'captionStyle',
  'captionAnimation',
  'effects',
  'musicSync',
  'colorLook',
  'hookStyle',
  'structure',
  'strengths',
  'replicate',
];

/**
 * Prompt sent to Gemini with the reference video. Asks for concrete,
 * measurable observations only — shot lengths, cut counts, transition names,
 * caption wording style — and for ONLY a JSON object back (no markdown, no
 * extra text). The server also enforces JSON with a response schema, so this
 * text is the instruction and the schema is the guarantee.
 */
export function buildVideoAnalysisPrompt(sourceLabel: string): string {
  const label = (sourceLabel || 'Reference video').trim();
  return `You are a video-editing analyst. Watch the reference video "${label}" carefully, all the way through, and measure how it is edited. Do NOT describe the topic, the people, or whether the video is good. Measure only the editing craft.

Return ONLY a JSON object (no markdown, no code fences, no extra text) with exactly these fields:
{
  "avgShotLengthSec": <number: average seconds per shot, measured by counting cuts over the video length>,
  "cutsPerMinute": <number: total cuts divided by video length in minutes>,
  "pacing": <"slow" | "medium" | "fast": slow = average shot over 4s, fast = average shot under 2s>,
  "transitions": [<string: transition names you actually saw, e.g. "hard cut", "crossfade", "whip pan", "zoom cut">],
  "captionStyle": <string: how on-screen text looks, e.g. "bold white all-caps, 3 words per screen, centred">,
  "captionAnimation": <string: how the text moves, e.g. "words pop in one at a time", "typewriter">,
  "effects": [<string: visual effects you actually saw, e.g. "ken burns slow zoom", "zoom punch-in", "beat snap">],
  "musicSync": <"on-beat" | "off-beat": do cuts and effects land on the music beat?>,
  "colorLook": <string: the colour/grade, e.g. "warm, high contrast, slightly desaturated">,
  "hookStyle": <string: how the first 2 seconds grab attention, e.g. "bold claim on screen in the first second">,
  "structure": [<string: the beats of the video in order, e.g. "hook", "problem", "proof", "payoff">],
  "strengths": [<string: concrete things this edit does well, e.g. "cut lands exactly on the beat drop">],
  "replicate": [<string: concrete things to copy in a new edit, e.g. "cut every 1.8 seconds", "put the hook text on screen at 0.0s">]
}

Rules:
- Measure, do not guess. If you cannot see a value (for example there are no captions), use an empty string or an empty list for that field — never invent a number.
- Count cuts by watching for visual changes, not by guessing from the audio.
- Keep every string short and concrete.`;
}

/**
 * Short prompt block the pipeline drops into the Stage 2 prompt when a
 * learned style is picked. It tells the model to copy the reference edit's
 * craft — pacing, transitions, caption style — not its topic or words.
 */
export function buildLearnedStylePromptBlock(style: LearnedEditingStyle): string {
  const p = style.patterns;
  const lines = [
    `LEARNED STYLE (from reference video "${style.sourceLabel}" — copy its EDITING, not its topic or words):`,
    `- Pacing: ~${p.avgShotLengthSec}s per shot, ${p.cutsPerMinute} cuts/min (${p.pacing}).`,
    `- Transitions: ${p.transitions.length > 0 ? p.transitions.join(', ') : 'none noted'}.`,
    `- Captions: ${p.captionStyle || 'not noted'} (${p.captionAnimation || 'not noted'}).`,
    `- Music sync: ${p.musicSync}. Colour look: ${p.colorLook || 'not noted'}.`,
    `- Copy these: ${p.replicate.length > 0 ? p.replicate.join('; ') : '—'}.`,
  ];
  return lines.join('\n');
}

/** Field-level problems found in a patterns object; empty means valid. */
function findPatternProblems(value: unknown): string[] {
  const problems: string[] = [];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return ['patterns must be an object'];
  }
  const p = value as Record<string, unknown>;
  const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
  const isStringArray = (v: unknown): v is string[] =>
    Array.isArray(v) && v.every((x) => typeof x === 'string');
  if (typeof p.avgShotLengthSec !== 'number' || !Number.isFinite(p.avgShotLengthSec) || p.avgShotLengthSec <= 0) {
    problems.push('avgShotLengthSec must be a number above 0');
  }
  if (typeof p.cutsPerMinute !== 'number' || !Number.isFinite(p.cutsPerMinute) || p.cutsPerMinute < 0) {
    problems.push('cutsPerMinute must be a number of 0 or above');
  }
  if (p.pacing !== 'slow' && p.pacing !== 'medium' && p.pacing !== 'fast') {
    problems.push('pacing must be "slow", "medium" or "fast"');
  }
  if (!isStringArray(p.transitions)) problems.push('transitions must be a list of strings');
  // The analysis prompt tells Gemini to use an empty string when a value
  // cannot be seen (e.g. a caption-less video), so empty caption text is a
  // valid measurement, not an invalid style.
  if (typeof p.captionStyle !== 'string') problems.push('captionStyle must be a string');
  if (typeof p.captionAnimation !== 'string') problems.push('captionAnimation must be a string');
  if (!isStringArray(p.effects)) problems.push('effects must be a list of strings');
  if (p.musicSync !== 'on-beat' && p.musicSync !== 'off-beat') {
    problems.push('musicSync must be "on-beat" or "off-beat"');
  }
  if (typeof p.colorLook !== 'string') problems.push('colorLook must be a string');
  if (typeof p.hookStyle !== 'string') problems.push('hookStyle must be a string');
  if (!isStringArray(p.structure)) problems.push('structure must be a list of strings');
  if (!isStringArray(p.strengths)) problems.push('strengths must be a list of strings');
  if (!isStringArray(p.replicate)) problems.push('replicate must be a list of strings');
  return problems;
}

function isValidPatterns(value: unknown): value is LearnedEditingPatterns {
  return findPatternProblems(value).length === 0;
}

/** Runtime check for a complete LearnedEditingStyle (used by the server and the store). */
export function isLearnedEditingStyle(value: unknown): value is LearnedEditingStyle {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const s = value as Record<string, unknown>;
  const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
  if (!isNonEmptyString(s.id)) return false;
  if (!isNonEmptyString(s.sourceLabel)) return false;
  if (!isNonEmptyString(s.analyzedAt)) return false;
  if (!isNonEmptyString(s.model)) return false;
  if (s.sourceUrl !== undefined && typeof s.sourceUrl !== 'string') return false;
  return isValidPatterns(s.patterns);
}

function makeStyleId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `learned-${Date.now().toString(36)}-${rand}`;
}

/**
 * Parses Gemini's video-analysis output into a LearnedEditingStyle.
 * Accepts either the full style object or just the patterns object (what the
 * response schema returns); patterns-only input is wrapped with the given
 * meta (source label/url/model) or generated defaults. Throws a clear error
 * on invalid JSON or missing/invalid required fields — never returns a
 * half-filled style.
 */
export function parseVideoAnalysis(
  text: string,
  meta?: { sourceLabel?: string; sourceUrl?: string; model?: string }
): LearnedEditingStyle {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Video analysis returned an empty response.');
  }
  let cleaned = text.trim();
  // Defensive: strip markdown code fences if the model added them anyway.
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('Video analysis did not return valid JSON.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Video analysis did not return a JSON object.');
  }
  const obj = parsed as Record<string, unknown>;
  // Full style object: validate it as-is.
  if (obj.patterns !== undefined) {
    const problems = findPatternProblems(obj.patterns);
    if (problems.length > 0) {
      throw new Error(`Video analysis is missing or has invalid pattern fields: ${problems.join('; ')}.`);
    }
    if (!isLearnedEditingStyle(obj)) {
      throw new Error('Video analysis style is missing id, sourceLabel, analyzedAt or model.');
    }
    return obj as unknown as LearnedEditingStyle;
  }
  // Patterns-only object: validate, then wrap into a style.
  const problems = findPatternProblems(obj);
  if (problems.length > 0) {
    throw new Error(`Video analysis is missing or has invalid pattern fields: ${problems.join('; ')}.`);
  }
  return {
    id: makeStyleId(),
    sourceLabel: meta?.sourceLabel?.trim() || 'Reference video',
    sourceUrl: meta?.sourceUrl?.trim() || undefined,
    analyzedAt: new Date().toISOString(),
    model: meta?.model?.trim() || 'gemini',
    patterns: obj as unknown as LearnedEditingPatterns,
  };
}

/**
 * True for a YouTube video URL Gemini can read as fileData: watch, Shorts,
 * embed, live, and youtu.be short links. Lives here (not server/) so the
 * Studio and tests can use it without server imports; server/videoLearning
 * re-exports it.
 */
export function isYouTubeUrl(value: string): boolean {
  const url = value.trim();
  return /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?|shorts\/|embed\/|live\/)|youtu\.be\/)/i.test(url);
}

// ── Browser store (localStorage) ────────────────────────────────────────────

function readRawStyles(): unknown {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(LEARNED_STYLES_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    // Corrupted storage: never crash the Studio, just start empty.
    return [];
  }
}

/** All saved learned styles, newest first. Corrupted storage returns []. */
export function listLearnedStyles(): LearnedEditingStyle[] {
  const raw = readRawStyles();
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is LearnedEditingStyle => isLearnedEditingStyle(x));
}

/** Saves (or replaces, by id) a learned style. Returns false when storage is unavailable or the style is invalid. */
export function saveLearnedStyle(style: LearnedEditingStyle): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  if (!isLearnedEditingStyle(style)) return false;
  try {
    const next = listLearnedStyles().filter((s) => s.id !== style.id);
    next.unshift(style);
    window.localStorage.setItem(LEARNED_STYLES_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/** One saved style by id, or null. */
export function getLearnedStyle(id: string): LearnedEditingStyle | null {
  return listLearnedStyles().find((s) => s.id === id) ?? null;
}

/** Deletes a saved style. Returns true when something was removed. */
export function deleteLearnedStyle(id: string): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const before = listLearnedStyles();
    const next = before.filter((s) => s.id !== id);
    if (next.length === before.length) return false;
    window.localStorage.setItem(LEARNED_STYLES_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

// ── Applying a learned style to a recipe ────────────────────────────────────

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[\s_-]+/g, ' ').trim();
}

function mapTransitionName(name: string): SceneTransitionType | null {
  const n = normalizeName(name);
  if (!n) return null;
  if (n.includes('crossfade') || n.includes('dissolve') || n.includes('fade')) return 'crossfade';
  if (n.includes('whip') || n.includes('pan')) return 'whip_pan';
  if (n.includes('zoom') || n.includes('cut') || n.includes('hard')) return 'zoom_cut';
  return null;
}

function mapCaptionAnimation(name: string): CaptionAnimationStyleId | null {
  const n = normalizeName(name);
  if (!n) return null;
  // Exact id match first (handles "typewriter", "split_flap", ...).
  const asId = n.replace(/ /g, '_') as CaptionAnimationStyleId;
  if ((CAPTION_ANIMATION_IDS as ReadonlyArray<string>).includes(asId)) return asId;
  if (n.includes('typewriter')) return 'typewriter';
  if (n.includes('scramble') || n.includes('decode')) return 'scramble_decode';
  if (n.includes('split') || n.includes('flap')) return 'split_flap';
  if (n.includes('glitch')) return 'rgb_glitch';
  if (n.includes('stagger') || n.includes('word by word')) return 'word_stagger';
  if (n.includes('rotat')) return 'rotating_word';
  if (n.includes('highlight') || n.includes('marker')) return 'marker_highlight';
  if (n.includes('count')) return 'number_count_up';
  if (n.includes('mask')) return 'mask_rise';
  if (n.includes('reveal') || n.includes('scroll')) return 'scroll_reveal';
  return null;
}

function mapKaraokeStyle(captionStyle: string): KaraokeCaptionStyleId | null {
  const n = normalizeName(captionStyle);
  if (!n) return null;
  if (n.includes('hinglish') || n.includes('hindi')) return 'hinglish';
  if (n.includes('bold') || n.includes('pop') || n.includes('punchy') || n.includes('all caps')) return 'bold_pop';
  if (n.includes('quiet') || n.includes('11pm') || n.includes('11 pm') || n.includes('calm')) return 'quiet_11pm';
  if (n.includes('minimal') || n.includes('clean') || n.includes('simple')) return 'minimal';
  return null;
}

function mapEffectName(name: string): RecipeEffect | null {
  const n = normalizeName(name);
  if (!n) return null;
  if (n.includes('ken burns') || n.includes('slow zoom') || n.includes('kenburns')) return 'ken_burns';
  if (n.includes('punch')) return 'zoom_punch_in';
  if (n.includes('beat') || n.includes('snap') || n.includes('sync') || n.includes('on beat')) return 'beat_snap';
  if (n.includes('caption') || n.includes('text') || n.includes('kinetic')) return 'caption_animation';
  return null;
}

/**
 * Returns a NEW recipe with the learned style's craft applied, leaving every
 * other field unchanged. Pacing comes from avgShotLengthSec (clamped to the
 * pipeline's 1.5–8.5s/scene range); transitions, caption animation and
 * effects are mapped onto the recipe's closed value lists, and unmapped
 * values are dropped (the recipe keeps its own value for that slot).
 */
export function applyLearnedStyleToRecipe(recipe: ReelRecipe, style: LearnedEditingStyle): ReelRecipe {
  const p = style.patterns;
  const mappedTransitions = [...new Set(p.transitions.map(mapTransitionName).filter((t): t is SceneTransitionType => t !== null))];
  const mappedCaptionAnimation = mapCaptionAnimation(p.captionAnimation);
  const mappedKaraoke = mapKaraokeStyle(p.captionStyle);
  const mappedEffects = [...new Set(p.effects.map(mapEffectName).filter((e): e is RecipeEffect => e !== null))];
  const pacingSecondsPerScene = Math.min(8.5, Math.max(1.5, p.avgShotLengthSec));
  return {
    ...recipe,
    pacingSecondsPerScene,
    caption: {
      ...recipe.caption,
      style: mappedCaptionAnimation ?? recipe.caption.style,
      karaokeStyle: mappedKaraoke ?? recipe.caption.karaokeStyle,
    },
    edit: {
      ...recipe.edit,
      transitionSet: mappedTransitions.length > 0 ? mappedTransitions : recipe.edit.transitionSet,
    },
    effects: {
      ...recipe.effects,
      set: mappedEffects.length > 0 ? [...mappedEffects] : recipe.effects.set,
    },
  };
}
