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
import { captionHasSensitivePattern, stripCaptionInvisible } from './captionRules';

// Batch 68 owner fix (batch67 hunt #3): a phone source label was
// quoted into the analysis prompt, forged learned styles threw in
// the prompt block and guarantee pattern text would quote,
// LEARNED_PATTERN_KEYS was mutable, and parse was unbounded. Text
// is screened on an NFKC / invisible-stripped / separator-
// normalised fold and withheld with no echo; forged styles fail
// closed. Source licence stays unknown, never cleared.
const INVISIBLE_B68 = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLAIM_B68 = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b|\bcc by (nc|nd)\b|\bnon commercial\b|\bpersonal use only\b/i;
const INJECTION_B68 = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
const isRecB68 = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function foldedB68(v: string): string {
  const folded = stripCaptionInvisible(v.normalize('NFKC')).replace(/[-_/]+/g, ' ');
  return folded.replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
}
function unsafeTextB68(v: unknown, max: number): boolean {
  if (typeof v !== 'string' || v.length > max
    || INVISIBLE_B68.test(v.replace(/[\t\n\r]/g, ''))) return true;
  const folded = foldedB68(v);
  return captionHasSensitivePattern(v) || CLAIM_B68.test(folded)
    || INJECTION_B68.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}
const cleanTextB68 = (v: unknown, max: number): string =>
  typeof v === 'string' && v.trim() && !unsafeTextB68(v, max) ? v.trim() : '';
function safeSourceUrlB68(v: unknown): string | undefined {
  if (typeof v !== 'string' || !v.trim() || v.length > 500
    || INVISIBLE_B68.test(v)) return undefined;
  try {
    const url = new URL(v.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
    if (url.username || url.password) return undefined;
    for (const key of url.searchParams.keys()) {
      if (/token|key|secret|password|auth|session/i.test(key)) return undefined;
    }
    if (unsafeTextB68(`${url.hostname}${url.pathname}`, 500)) return undefined;
    return v.trim();
  } catch { return undefined; }
}
const ISO_B68 = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
import type { ReelRecipe } from './reelRecipe';
import type {
  CaptionAnimationStyleId,
  KaraokeCaptionStyleId,
  SceneTransitionType,
} from '../types/studio';

export const LEARNED_STYLES_STORAGE_KEY = 'proofcut.learned-styles';

/** Closed allow-list for effects a recipe may carry (see reelRecipe.ts). */
const RECIPE_EFFECT_ALLOW_LIST = Object.freeze(['ken_burns', 'zoom_punch_in', 'caption_animation', 'beat_snap'] as const);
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
export const LEARNED_PATTERN_KEYS: ReadonlyArray<keyof LearnedEditingPatterns> = Object.freeze([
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
]);

/**
 * Prompt sent to Gemini with the reference video. Asks for concrete,
 * measurable observations only — shot lengths, cut counts, transition names,
 * caption wording style — and for ONLY a JSON object back (no markdown, no
 * extra text). The server also enforces JSON with a response schema, so this
 * text is the instruction and the schema is the guarantee.
 */
export function buildVideoAnalysisPrompt(sourceLabel: string): string {
  // Sensitive/claim/injection label withheld behind the generic
  // name — never quoted into the prompt.
  const label = cleanTextB68(sourceLabel, 200) || 'Reference video';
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
  if (!isLearnedEditingStyle(style)) {
    return 'LEARNED STYLE withheld — the supplied style is corrupt or carries sensitive/claim text; '
      + 'no pattern text is quoted. Source licence unknown, never cleared; approval gate stays on.';
  }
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

/** Field-level problems found in a patterns object; empty means
 *  valid. Exact key set, bounded numbers/lists/strings, and every
 *  pattern string screened — guarantee/sensitive pattern text is a
 *  problem named by field only, never echoed. */
function findPatternProblems(value: unknown): string[] {
  if (!isRecB68(value)) return ['patterns must be an object'];
  const p = value;
  const problems: string[] = [];
  const keys = Object.keys(p);
  if (keys.length !== LEARNED_PATTERN_KEYS.length
    || keys.some((k) => !(LEARNED_PATTERN_KEYS as readonly string[]).includes(k))) {
    problems.push('patterns must carry exactly the 13 measured fields');
  }
  const textOk = (v: unknown): boolean =>
    typeof v === 'string' && !unsafeTextB68(v, 500);
  const listOk = (v: unknown): boolean =>
    Array.isArray(v) && v.length <= 50 && v.every((x) => textOk(x));
  if (typeof p.avgShotLengthSec !== 'number' || !Number.isFinite(p.avgShotLengthSec)
    || p.avgShotLengthSec < 0.01 || p.avgShotLengthSec > 3600) {
    problems.push('avgShotLengthSec must be a bounded number above 0');
  }
  if (typeof p.cutsPerMinute !== 'number' || !Number.isFinite(p.cutsPerMinute)
    || p.cutsPerMinute < 0 || p.cutsPerMinute > 10000) {
    problems.push('cutsPerMinute must be a bounded number of 0 or above');
  }
  if (p.pacing !== 'slow' && p.pacing !== 'medium' && p.pacing !== 'fast') {
    problems.push('pacing must be "slow", "medium" or "fast"');
  }
  if (!listOk(p.transitions)) problems.push('transitions must be a bounded list of screened strings');
  // Empty caption text is a valid measurement (caption-less video).
  if (!textOk(p.captionStyle)) problems.push('captionStyle must be a screened string');
  if (!textOk(p.captionAnimation)) problems.push('captionAnimation must be a screened string');
  if (!listOk(p.effects)) problems.push('effects must be a bounded list of screened strings');
  if (p.musicSync !== 'on-beat' && p.musicSync !== 'off-beat') {
    problems.push('musicSync must be "on-beat" or "off-beat"');
  }
  if (!textOk(p.colorLook)) problems.push('colorLook must be a screened string');
  if (!textOk(p.hookStyle)) problems.push('hookStyle must be a screened string');
  if (!listOk(p.structure)) problems.push('structure must be a bounded list of screened strings');
  if (!listOk(p.strengths)) problems.push('strengths must be a bounded list of screened strings');
  if (!listOk(p.replicate)) problems.push('replicate must be a bounded list of screened strings');
  return problems;
}

function isValidPatterns(value: unknown): value is LearnedEditingPatterns {
  return findPatternProblems(value).length === 0;
}

const STYLE_KEYS_B68 = ['id', 'sourceLabel', 'sourceUrl', 'analyzedAt', 'model', 'patterns'];

/** Runtime check for a complete LearnedEditingStyle (used by the
 *  server and the store). Exact shape, screened/bounded text, safe
 *  source URL — forged or claim-carrying styles are not styles. */
export function isLearnedEditingStyle(value: unknown): value is LearnedEditingStyle {
  if (!isRecB68(value)) return false;
  const s = value;
  if (Object.keys(s).some((k) => !STYLE_KEYS_B68.includes(k))) return false;
  if (typeof s.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(s.id)) return false;
  if (!cleanTextB68(s.sourceLabel, 200)) return false;
  if (typeof s.analyzedAt !== 'string' || !ISO_B68.test(s.analyzedAt)
    || !Number.isFinite(Date.parse(s.analyzedAt))) return false;
  if (!cleanTextB68(s.model, 120)) return false;
  if (s.sourceUrl !== undefined && safeSourceUrlB68(s.sourceUrl) === undefined) return false;
  return isValidPatterns(s.patterns);
}

function copyPatternsB68(p: LearnedEditingPatterns): LearnedEditingPatterns {
  return {
    avgShotLengthSec: p.avgShotLengthSec,
    cutsPerMinute: p.cutsPerMinute,
    pacing: p.pacing,
    transitions: [...p.transitions],
    captionStyle: p.captionStyle,
    captionAnimation: p.captionAnimation,
    effects: [...p.effects],
    musicSync: p.musicSync,
    colorLook: p.colorLook,
    hookStyle: p.hookStyle,
    structure: [...p.structure],
    strengths: [...p.strengths],
    replicate: [...p.replicate],
  };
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
  if (text.length > 50_000 || INVISIBLE_B68.test(text.replace(/[\t\n\r]/g, ''))) {
    throw new Error('Video analysis response is oversize or withheld; no style was minted.');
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
      throw new Error('Video analysis style is missing or has withheld id, sourceLabel, analyzedAt or model.');
    }
    // Sanitised copy: known fields only, lists copied.
    return {
      id: obj.id,
      sourceLabel: obj.sourceLabel,
      sourceUrl: safeSourceUrlB68(obj.sourceUrl),
      analyzedAt: obj.analyzedAt,
      model: obj.model,
      patterns: copyPatternsB68(obj.patterns),
    };
  }
  // Patterns-only object: validate, then wrap into a style.
  const problems = findPatternProblems(obj);
  if (problems.length > 0) {
    throw new Error(`Video analysis is missing or has invalid pattern fields: ${problems.join('; ')}.`);
  }
  const safeMeta = isRecB68(meta) ? meta : {};
  return {
    id: makeStyleId(),
    // Withheld meta falls back to generic names, never echoed.
    sourceLabel: cleanTextB68(safeMeta.sourceLabel, 200) || 'Reference video',
    sourceUrl: safeSourceUrlB68(safeMeta.sourceUrl),
    analyzedAt: new Date().toISOString(),
    model: cleanTextB68(safeMeta.model, 120) || 'gemini',
    patterns: copyPatternsB68(obj as unknown as LearnedEditingPatterns),
  };
}

/**
 * True for a YouTube video URL Gemini can read as fileData: watch, Shorts,
 * embed, live, and youtu.be short links. Lives here (not server/) so the
 * Studio and tests can use it without server imports; server/videoLearning
 * re-exports it.
 */
export function isYouTubeUrl(value: string): boolean {
  if (typeof value !== 'string' || value.length > 500
    || INVISIBLE_B68.test(value)) return false;
  const url = value.trim();
  if (!/^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?|shorts\/|embed\/|live\/)|youtu\.be\/)/i.test(url)) {
    return false;
  }
  try {
    const parsed = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    if (parsed.username || parsed.password) return false;
    for (const key of parsed.searchParams.keys()) {
      if (/token|key|secret|password|auth|session/i.test(key)) return false;
    }
    return true;
  } catch { return false; }
}

// ── Browser store (localStorage) ────────────────────────────────────────────

function readRawStyles(): unknown {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(LEARNED_STYLES_STORAGE_KEY);
    if (!raw || raw.length > 1_000_000) return [];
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
  const seen = new Set<string>();
  return raw.slice(0, 200).filter((x): x is LearnedEditingStyle => {
    if (!isLearnedEditingStyle(x) || seen.has(x.id)) return false;
    seen.add(x.id);
    return true;
  });
}

/** Saves (or replaces, by id) a learned style. Returns false when storage is unavailable or the style is invalid. */
export function saveLearnedStyle(style: LearnedEditingStyle): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  if (!isLearnedEditingStyle(style)) return false;
  try {
    const next = listLearnedStyles().filter((s) => s.id !== style.id);
    next.unshift({
      ...style,
      sourceUrl: safeSourceUrlB68(style.sourceUrl),
      patterns: copyPatternsB68(style.patterns),
    });
    next.splice(200);
    window.localStorage.setItem(LEARNED_STYLES_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/** One saved style by id, or null. */
export function getLearnedStyle(id: string): LearnedEditingStyle | null {
  if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(id)) return null;
  return listLearnedStyles().find((s) => s.id === id) ?? null;
}

/** Deletes a saved style. Returns true when something was removed. */
export function deleteLearnedStyle(id: string): boolean {
  if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(id)) return false;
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
  // Forged style or recipe: recipe returned unchanged, no throw.
  if (!isRecB68(recipe) || !isRecB68(recipe.caption)
    || !isRecB68(recipe.edit) || !isRecB68(recipe.effects)
    || !isLearnedEditingStyle(style)) return recipe;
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
