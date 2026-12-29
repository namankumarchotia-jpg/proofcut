import type {
  CaptionAnimationStyleId,
  KaraokeCaptionStyleId,
  KenBurnsPreset,
  ReelScene,
  SceneTransitionType,
} from '../types/studio';
import type { ReelRecipe } from './reelRecipe';
import { captionHasSensitivePattern, stripCaptionInvisible } from './captionRules';

// Batch 47A (batch46 hunt #2): corrupt inputs degrade with the
// problem NAMED in a disclosure, never silently defaulted and
// never NaN geometry; catalogue tables are frozen so a mutated
// entry cannot re-time/redefine craft for every later caller.
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
// Batch 69 owner fix (batch68 hunt #4): phone/guarantee caption
// and spoken lines passed verbatim, forged animation/preset/
// transition ids echoed in disclosures (and the transition throw),
// and a phone caption triggered number_count_up. Text is screened
// on an NFKC / invisible-stripped / separator-normalised fold and
// withheld; disclosures name the problem class, never the value.
const INVISIBLE_B69 = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLAIM_B69 = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b/i;
const INJECTION_B69 = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
function unsafeTextB69(v: unknown, max: number): boolean {
  if (typeof v !== 'string' || v.length > max
    || INVISIBLE_B69.test(v.replace(/[\t\n\r]/g, ''))) return true;
  const folded = stripCaptionInvisible(v.normalize('NFKC'))
    .replace(/[-_/]+/g, ' ')
    .replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
  return captionHasSensitivePattern(v) || CLAIM_B69.test(folded)
    || INJECTION_B69.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}
const cleanLineB69 = (v: unknown, max = 2000): string =>
  typeof v === 'string' && !unsafeTextB69(v, max) ? v : '';
// 18 Dec panel defect: visualAssetId is an opaque registry key, not
// screen text, but it was run through the prose screen above. Every
// sourced asset id embeds a 13-digit epoch-ms timestamp
// (mat-stock-<ts>-xxxx, asset-<ts>-xxxx, mat-creator-<ts>-xxxx),
// whose digit run reads as a phone number to unsafeTextB69 — so
// craft assignment silently stripped the id from every sourced
// scene while keeping visualSourceType 'licensed_stock'. The run
// then recorded licence unknown (no asset to join) and render
// refused 422 (no verified file bound), although the download had
// persisted and verified. Ids are therefore validated as ids: the
// same slug shape providerOutputRepair requires of a claimed id,
// plus claim/injection words and a whole-id phone shape (an id that
// IS a mobile number is still withheld, matching stockLicenceRecord
// cleanAssetId). A timestamp segment inside a slug is not a phone.
const ASSET_ID_SHAPE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;
const WHOLE_ID_PHONE = /^(?:[6-9]\d{9}|91[6-9]\d{9})$/;
export function isWellFormedVisualAssetId(v: unknown): v is string {
  if (typeof v !== 'string' || !ASSET_ID_SHAPE.test(v)
    || WHOLE_ID_PHONE.test(v)) return false;
  const folded = stripCaptionInvisible(v.normalize('NFKC'))
    .replace(/[-_/]+/g, ' ');
  return !CLAIM_B69.test(folded) && !INJECTION_B69.test(folded);
}
/** Finite progress clamped to 0..1; NaN/corrupt degrades to 0. */
const clampProgress = (v: unknown): number =>
  fin(v) ? Math.max(0, Math.min(1, v)) : 0;
export const MAX_EDITING_SCENES = 30;

export interface CaptionAnimationSpec {
  id: CaptionAnimationStyleId;
  label: string;
  kbId: string;
  description: string;
  bestFor: string;
}

/**
 * Exact 18 text/caption animations catalogued in the Knowledge Book
 * (@bendoescareer, reel DgoQJnxt4pA), all genuinely implemented in both
 * ReelCanvasPlayer and the server FFmpeg/libass WebM renderer.
 */
export const CAPTION_ANIMATION_SPECS: ReadonlyArray<CaptionAnimationSpec> = [
  {
    id: 'split_flap',
    label: 'Split Flap',
    kbId: 'kb-anim-split-flap',
    description: 'Mechanical split-card character flip locking into place.',
    bestFor: 'Timestamps (12:30 AM), countdowns, schedules',
  },
  {
    id: 'typewriter',
    label: 'Typewriter',
    kbId: 'kb-anim-typewriter',
    description: 'Sequential character reveal with subtle blinking cursor.',
    bestFor: 'Quiet 11 PM notes, devlogs, intimate confessions',
  },
  {
    id: 'scramble_decode',
    label: 'Scramble Decode',
    kbId: 'kb-anim-scramble-decode',
    description: 'Deterministic cipher glyph cycling resolving left-to-right.',
    bestFor: 'Tech breakdowns, secret stats, counter-intuitive hooks',
  },
  {
    id: 'mask_rise',
    label: 'Mask Rise',
    kbId: 'kb-anim-mask-rise',
    description: 'Crisp upward slide emerging from a horizontal clip mask.',
    bestFor: 'Editorial hooks, clean minimal lower-thirds',
  },
  {
    id: 'gradient_flow',
    label: 'Gradient Flow',
    kbId: 'kb-anim-gradient-flow',
    description: 'Continuous warm-gold/white shimmer sweeping across display text.',
    bestFor: 'Payoff lines and hero highlight statements',
  },
  {
    id: 'word_stagger',
    label: 'Word Stagger',
    kbId: 'kb-anim-word-stagger',
    description: 'Words pop and ease in sequentially on spoken beats.',
    bestFor: 'Hormozi-style narration hooks and punchy pacing',
  },
  {
    id: 'variable_weight',
    label: 'Variable Weight',
    kbId: 'kb-anim-variable-weight',
    description: 'Operative stress words swell smoothly from regular to black weight.',
    bestFor: 'Deadpan sentences where one word carries the shock',
  },
  {
    id: 'marker_highlight',
    label: 'Marker Highlight',
    kbId: 'kb-anim-marker-highlight',
    description: 'Highlighter swatch sweeps horizontally behind key claims.',
    bestFor: 'Receipts, money numbers, save-worthy takeaways',
  },
  {
    id: 'number_count_up',
    label: 'Number Count-Up',
    kbId: 'kb-anim-number-count-up',
    description: 'Supplied figure shown verbatim and held; no invented intermediate figures are ever displayed.',
    bestFor: 'Percentages, rupees/dollars, view counts',
  },
  {
    id: 'rotating_word',
    label: 'Rotating Word',
    kbId: 'kb-anim-rotating-word',
    description: 'Cycles emphasis slot vertically across key contrast words.',
    bestFor: 'First-3-second audience/option comparisons',
  },
  {
    id: 'scroll_reveal',
    label: 'Scroll Reveal',
    kbId: 'kb-anim-scroll-reveal',
    description: 'Multi-line stack progressively unveils upward like a feed.',
    bestFor: 'Mini-essays, threads, DM/comment teardowns',
  },
  {
    id: 'outline_to_fill',
    label: 'Outline to Fill',
    kbId: 'kb-anim-outline-to-fill',
    description: 'Hollow stroke letters snap into solid fill on word hit.',
    bestFor: 'Chorus turns, "until this happened" beat drops',
  },
  {
    id: 'rgb_glitch',
    label: 'RGB Glitch',
    kbId: 'kb-anim-rgb-glitch',
    description: 'Brief red/cyan chromatic channel split with crisp jitter.',
    bestFor: 'Warning twists, myth busts, tension shifts',
  },
  {
    id: 'text_on_a_path',
    label: 'Text on a Path',
    kbId: 'kb-anim-text-on-a-path',
    description: 'Flows characters smoothly along a gentle arc crest.',
    bestFor: 'Playful pop edits and badge callouts',
  },
  {
    id: 'squiggle_underline',
    label: 'Squiggle Underline',
    kbId: 'kb-anim-squiggle-underline',
    description: 'Draws a hand-drawn wavy accent line under key words.',
    bestFor: 'Conversational Hinglish storytelling emphasis',
  },
  {
    id: '3d_extrude',
    label: '3D Extrude',
    kbId: 'kb-anim-3d-extrude',
    description: 'Layered depth extrusion + slight perspective pop on key beats.',
    bestFor: 'Bold punchy hooks & mobile-legible cover lines',
  },
  {
    id: 'text_mask',
    label: 'Text Mask',
    kbId: 'kb-anim-text-mask',
    description: 'Knockout/windowed display banner showing textured motion depth.',
    bestFor: 'Dramatic 2-second intro title cards',
  },
  {
    id: 'strike_and_replace',
    label: 'Strike and Replace',
    kbId: 'kb-anim-strike-and-replace',
    description: 'Slashes through the opening myth word before popping truth.',
    bestFor: 'Contrarian myth-busting hooks',
  },
];
for (const spec of CAPTION_ANIMATION_SPECS) Object.freeze(spec);
Object.freeze(CAPTION_ANIMATION_SPECS);

export const CAPTION_ANIMATION_IDS: ReadonlyArray<CaptionAnimationStyleId> =
  Object.freeze(CAPTION_ANIMATION_SPECS.map((s) => s.id));

export const CAPTION_ANIMATION_MAP: Record<CaptionAnimationStyleId, CaptionAnimationSpec> =
  Object.freeze(Object.fromEntries(CAPTION_ANIMATION_SPECS.map((s) => [s.id, s]))) as Record<
    CaptionAnimationStyleId,
    CaptionAnimationSpec
  >;

export const SCENE_TRANSITIONS: ReadonlyArray<{
  id: SceneTransitionType;
  label: string;
  durationSec: number;
  ffmpegXfade: 'fade' | 'slideleft' | 'smoothleft';
}> = [
  { id: 'crossfade', label: 'Crossfade', durationSec: 0.36, ffmpegXfade: 'fade' },
  { id: 'whip_pan', label: 'Whip Pan', durationSec: 0.28, ffmpegXfade: 'slideleft' },
  { id: 'zoom_cut', label: 'Zoom Cut', durationSec: 0.26, ffmpegXfade: 'smoothleft' },
];
for (const spec of SCENE_TRANSITIONS) Object.freeze(spec);
Object.freeze(SCENE_TRANSITIONS);

export const KEN_BURNS_PRESETS: ReadonlyArray<KenBurnsPreset> = Object.freeze([
  'zoom_in_center',
  'pan_left_to_right',
  'zoom_out_center',
  'pan_right_to_left',
  'zoom_in_top',
  'zoom_in_bottom',
]);

/**
 * Picks a sensible default animation from the 18 Knowledge Book styles
 * driven by ThemePack / Karaoke style + scene content (numbers, time, contrast).
 */
export function getDefaultCaptionAnimationForTheme(params: {
  karaokeStyle?: KaraokeCaptionStyleId;
  themeId?: string;
  sceneCaption?: string;
  sceneIndex?: number;
}): CaptionAnimationStyleId {
  const raw: Record<string, unknown> = isRec(params) ? params : {};
  // Sensitive/guarantee captions give no signal (a phone caption
  // must not trigger number_count_up / split_flap).
  const text = cleanLineB69(raw.sceneCaption, 2000).trim();
  const idx = fin(raw.sceneIndex) && raw.sceneIndex >= 0 && raw.sceneIndex <= 200
    ? Math.floor(raw.sceneIndex) : 0;

  if (/\b\d{1,2}:\d{2}\b/.test(text)) {
    return 'split_flap';
  }
  if (/\d+%|\$|₹|\b\d{2,}\b/.test(text) && idx === 0) {
    return 'number_count_up';
  }

  switch (raw.karaokeStyle) {
    case 'quiet_11pm':
      return idx === 0 ? 'typewriter' : idx % 2 === 1 ? 'mask_rise' : 'scroll_reveal';
    case 'minimal':
      return idx === 0 ? 'mask_rise' : 'variable_weight';
    case 'hinglish':
      return idx === 0 ? 'squiggle_underline' : idx % 2 === 1 ? 'marker_highlight' : 'word_stagger';
    case 'bold_pop':
    default:
      return idx === 0 ? 'word_stagger' : idx === 1 ? 'marker_highlight' : idx === 2 ? 'outline_to_fill' : '3d_extrude';
  }
}

export interface KenBurnsTransform {
  /** Set when input was corrupt/unknown: what degraded, named. */
  disclosure?: string;
  scale: number;
  offsetXFrac: number; // -0.08..0.08 of frame width
  offsetYFrac: number; // -0.08..0.08 of frame height
}

/**
 * Computes deterministic Ken Burns pan/zoom + optional zoom punch-in impulse.
 */
export function computeKenBurnsTransform(params: {
  preset?: KenBurnsPreset;
  sceneProgress: number; // 0..1
  sceneElapsedSec: number;
  punchInAtSec?: number | null;
}): KenBurnsTransform {
  const raw: Record<string, unknown> = isRec(params) ? params : {};
  const notes: string[] = [];
  if (!isRec(params)) notes.push('params corrupt — default zoom_in_center at progress 0');
  if (!fin(raw.sceneProgress)) notes.push('sceneProgress corrupt — degraded to 0, never NaN scale');
  const presetKnown = raw.preset === undefined
    || (KEN_BURNS_PRESETS as readonly unknown[]).includes(raw.preset);
  if (!presetKnown) {
    notes.push('preset unknown (withheld) — degraded to zoom_in_center, named not silently defaulted');
  }
  const t = clampProgress(raw.sceneProgress);
  // Smooth cosine ease in-out
  const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);

  let scale = 1.08;
  let offsetXFrac = 0;
  let offsetYFrac = 0;

  switch (presetKnown ? (raw.preset as KenBurnsPreset | undefined) ?? 'zoom_in_center' : 'zoom_in_center') {
    case 'zoom_in_center':
      scale = 1.04 + eased * 0.14; // 1.04 -> 1.18
      break;
    case 'zoom_out_center':
      scale = 1.18 - eased * 0.12; // 1.18 -> 1.06
      break;
    case 'pan_left_to_right':
      scale = 1.14;
      offsetXFrac = -0.045 + eased * 0.09;
      break;
    case 'pan_right_to_left':
      scale = 1.14;
      offsetXFrac = 0.045 - eased * 0.09;
      break;
    case 'zoom_in_top':
      scale = 1.06 + eased * 0.12;
      offsetYFrac = -0.03 * (1 - eased);
      break;
    case 'zoom_in_bottom':
      scale = 1.06 + eased * 0.12;
      offsetYFrac = 0.03 * (1 - eased);
      break;
  }

  // Zoom punch-in: rapid +0.10 pop at key line / beat drop that settles smoothly over 0.35s
  if (fin(raw.punchInAtSec) && raw.punchInAtSec >= 0 && fin(raw.sceneElapsedSec)) {
    const dt = (raw.sceneElapsedSec as number) - raw.punchInAtSec;
    if (dt >= 0 && dt <= 0.42) {
      const attack = Math.min(1, dt / 0.07);
      const settle = 1 - Math.min(1, Math.max(0, (dt - 0.07) / 0.35));
      scale += 0.11 * attack * settle;
    }
  }

  return {
    ...(notes.length ? { disclosure: notes.join('; ') } : {}),
    scale: Math.round(scale * 10000) / 10000,
    offsetXFrac: Math.round(offsetXFrac * 10000) / 10000,
    offsetYFrac: Math.round(offsetYFrac * 10000) / 10000,
  };
}

export interface TransitionFrameState {
  /** Set when type/elapsed was corrupt/unknown: named, not crossfaded. */
  disclosure?: string;
  active: boolean;
  type: SceneTransitionType;
  progress: number; // 0 (outgoing) -> 1 (incoming)
  outgoingAlpha: number;
  incomingAlpha: number;
  outgoingOffsetXFrac: number;
  incomingOffsetXFrac: number;
  outgoingScaleBoost: number;
  incomingScaleBoost: number;
}

export function getTransitionDurationSec(type: SceneTransitionType): number {
  // Absent type = the documented crossfade default (callers pass
  // scene.transitionIn which may be unset); a PRESENT unknown type
  // is named in a throw, never silently re-timed as 0.32s.
  if (type === undefined || type === null) {
    return SCENE_TRANSITIONS.find((s) => s.id === 'crossfade')!.durationSec;
  }
  const spec = SCENE_TRANSITIONS.find((s) => s.id === type);
  if (!spec) {
    throw new Error(
      'getTransitionDurationSec: transition unknown (withheld) — ' +
        'refusing to silently substitute a crossfade duration.'
    );
  }
  return spec.durationSec;
}

/**
 * Computes dual-scene blend geometry for crossfade, whip pan, and zoom cut.
 */
export function computeTransitionState(
  type: SceneTransitionType,
  sceneElapsedSec: number
): TransitionFrameState {
  const known = SCENE_TRANSITIONS.some((s) => s.id === type);
  if (!known || !fin(sceneElapsedSec)) {
    // Unknown type / NaN elapsed: inactive, finite alphas, the
    // problem named — never a silent crossfade, never NaN blend.
    return {
      disclosure: !known
        ? 'transition unknown (withheld) — no blend rendered, named not silently crossfaded'
        : 'sceneElapsedSec corrupt — no blend rendered, never NaN alphas',
      active: false,
      // Forged type withheld: inactive crossfade placeholder,
      // disclosure above is the honest read.
      type: known ? type : 'crossfade',
      progress: 0,
      outgoingAlpha: 1,
      incomingAlpha: 0,
      outgoingOffsetXFrac: 0,
      incomingOffsetXFrac: 0,
      outgoingScaleBoost: 1,
      incomingScaleBoost: 1,
    };
  }
  const dur = getTransitionDurationSec(type);
  if (sceneElapsedSec < 0 || sceneElapsedSec >= dur) {
    return {
      active: false,
      type,
      progress: 1,
      outgoingAlpha: 0,
      incomingAlpha: 1,
      outgoingOffsetXFrac: 0,
      incomingOffsetXFrac: 0,
      outgoingScaleBoost: 1,
      incomingScaleBoost: 1,
    };
  }

  const p = Math.max(0, Math.min(1, sceneElapsedSec / dur));
  const easeOut = 1 - Math.pow(1 - p, 3);

  if (type === 'whip_pan') {
    return {
      active: true,
      type,
      progress: p,
      outgoingAlpha: 1 - easeOut * 0.25,
      incomingAlpha: 1,
      outgoingOffsetXFrac: -easeOut * 1.0,
      incomingOffsetXFrac: (1 - easeOut) * 1.0,
      outgoingScaleBoost: 1.02,
      incomingScaleBoost: 1.04 - easeOut * 0.04,
    };
  }

  if (type === 'zoom_cut') {
    return {
      active: true,
      type,
      progress: p,
      outgoingAlpha: 1 - easeOut,
      incomingAlpha: easeOut,
      outgoingOffsetXFrac: 0,
      incomingOffsetXFrac: 0,
      outgoingScaleBoost: 1 + easeOut * 0.24,
      incomingScaleBoost: 1.18 - easeOut * 0.18,
    };
  }

  // crossfade
  return {
    active: true,
    type: 'crossfade',
    progress: p,
    outgoingAlpha: 1 - easeOut,
    incomingAlpha: easeOut,
    outgoingOffsetXFrac: 0,
    incomingOffsetXFrac: 0,
    outgoingScaleBoost: 1,
    incomingScaleBoost: 1,
  };
}

/**
 * Deterministic scramble/split-flap/count-up text transformer for kinetic caption modes.
 */
export function transformTextForAnimation(params: {
  animation: CaptionAnimationStyleId;
  text: string;
  sceneProgress: number;
}): {
  displayText: string;
  revealRatio: number;
  struckWord?: string;
  /** Set when animation/progress was corrupt/unknown: named. */
  disclosure?: string;
} {
  const raw: Record<string, unknown> = isRec(params) ? params : {};
  const animation = raw.animation as CaptionAnimationStyleId;
  const text = typeof raw.text === 'string' ? raw.text : '';
  const p = clampProgress(raw.sceneProgress);
  if (unsafeTextB69(text, 2000)) {
    return {
      displayText: '',
      revealRatio: 0,
      disclosure: 'caption text sensitive/guarantee/corrupt — withheld, never rendered or echoed',
    };
  }
  if (!(CAPTION_ANIMATION_IDS as readonly unknown[]).includes(animation)) {
    // Garbage animation is named as a class (value withheld) and
    // clean supplied text shown verbatim — never silently
    // rendered as a plain/default style.
    return {
      displayText: text,
      revealRatio: 1,
      disclosure: 'caption animation unknown (withheld) — supplied text shown verbatim, garbage not rendered',
    };
  }
  const progressNote = fin(raw.sceneProgress)
    ? undefined
    : 'sceneProgress corrupt — degraded to 0, never NaN reveal';
  const withNote = <T extends object>(r: T): T =>
    progressNote ? { ...r, disclosure: progressNote } : r;

  if (animation === 'typewriter') {
    const reveal = Math.min(1, p / 0.68);
    const chars = Math.max(1, Math.ceil(text.length * reveal));
    const cursor = p < 0.92 && Math.floor(p * 10) % 2 === 0 ? '|' : '';
    return withNote({ displayText: text.slice(0, chars) + cursor, revealRatio: reveal });
  }

  if (animation === 'scramble_decode') {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%';
    const reveal = Math.min(1, p / 0.65);
    const lockedCount = Math.floor(text.length * reveal);
    const tick = Math.floor(p * 24);
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === ' ' || i < lockedCount) {
        out += ch;
      } else {
        out += alphabet[(i * 7 + tick) % alphabet.length];
      }
    }
    return withNote({ displayText: out, revealRatio: reveal });
  }

  if (animation === 'split_flap') {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:';
    const reveal = Math.min(1, p / 0.55);
    const locked = Math.floor(text.length * reveal);
    const step = Math.floor(p * 18);
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === ' ' || i < locked) {
        out += ch;
      } else {
        out += alphabet[(ch.charCodeAt(0) + step + i) % alphabet.length];
      }
    }
    return withNote({ displayText: out, revealRatio: reveal });
  }

  if (animation === 'number_count_up') {
    // Batch 47A figure honesty: the old roll displayed invented
    // intermediate figures (rent 5000 read 750 at progress 0; a
    // phone-shaped caption morphed through fake numbers). The
    // supplied figure is shown verbatim at every progress; the
    // reveal ratio still drives emphasis/hold timing only.
    const roll = Math.min(1, p / 0.52);
    return withNote({ displayText: text, revealRatio: roll });
  }

  if (animation === 'rotating_word') {
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 3 && p < 0.72) {
      const alts = ['WAIT', 'PAUSE', 'LOOK', words[words.length - 1]];
      const slot = Math.min(alts.length - 1, Math.floor((p / 0.72) * alts.length));
      const copy = [...words];
      copy[copy.length - 1] = alts[slot];
      return withNote({ displayText: copy.join(' '), revealRatio: p });
    }
    return withNote({ displayText: text, revealRatio: 1 });
  }

  if (animation === 'strike_and_replace') {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const struckWord = words[0];
    return withNote({ displayText: text, revealRatio: Math.min(1, p / 0.45), struckWord });
  }

  return withNote({ displayText: text, revealRatio: Math.min(1, p / 0.45) });
}

/**
 * Enriches scenes with cohesive Ken Burns motion, beat/line Zoom Punch-Ins,
 * transitions (crossfade, whip_pan, zoom_cut), and theme-matched 18-style animations.
 *
 * When a Reel Recipe is passed, the recipe governs: its caption style, its
 * transition set, its Ken Burns set, and whether punch-ins are allowed at all.
 * Nothing here picks a style independently — that is what the recipe is for
 * (Round 12 §2.3). Without a recipe the old theme-based defaults apply.
 */
export function assignEditingCraftToScenes(params: {
  scenes: ReelScene[];
  karaokeStyle: KaraokeCaptionStyleId;
  captionAnimationOverride?: CaptionAnimationStyleId;
  preferredTransition?: SceneTransitionType;
  themeId?: string;
  recipe?: ReelRecipe;
  /** Batch 7 verdict pacing: zoom punch at each long point's midpoint. */
  midPointInterrupts?: boolean;
}): ReelScene[] {
  // Batch 47A validation (batch46 hunt #2): null/corrupt params
  // degrade to no scenes; garbage animation/transition/preset
  // values are dropped, never kept or assigned; empty/garbage
  // recipe cycles fall back to the theme cycles instead of
  // assigning undefined; punch-ins are never negative or outside
  // their scene; midPointInterrupts and recipe punchIns are
  // exact booleans ("false" the string never punches in).
  if (!isRec(params) || !Array.isArray(params.scenes)) return [];
  const scenes = params.scenes as ReelScene[];
  if (scenes.length > MAX_EDITING_SCENES) {
    throw new Error(
      `assignEditingCraftToScenes: ${scenes.length} scenes over the ${MAX_EDITING_SCENES}-scene bound — refusing unbounded craft assignment.`
    );
  }
  const karaokeStyle = (
    ['quiet_11pm', 'minimal', 'hinglish', 'bold_pop'] as readonly unknown[]
  ).includes(params.karaokeStyle)
    ? (params.karaokeStyle as KaraokeCaptionStyleId)
    : 'bold_pop';
  const validAnimation = (v: unknown): CaptionAnimationStyleId | undefined =>
    (CAPTION_ANIMATION_IDS as readonly unknown[]).includes(v)
      ? (v as CaptionAnimationStyleId)
      : undefined;
  const validTransition = (v: unknown): SceneTransitionType | undefined =>
    SCENE_TRANSITIONS.some((t) => t.id === v)
      ? (v as SceneTransitionType)
      : undefined;
  const validPreset = (v: unknown): KenBurnsPreset | undefined =>
    (KEN_BURNS_PRESETS as readonly unknown[]).includes(v)
      ? (v as KenBurnsPreset)
      : undefined;
  const captionAnimationOverride = validAnimation(params.captionAnimationOverride);
  const preferredTransition = validTransition(params.preferredTransition);
  const themeId = typeof params.themeId === 'string'
    && !unsafeTextB69(params.themeId, 80) ? params.themeId : undefined;
  const midPointInterrupts = params.midPointInterrupts === true;
  const recipeRaw = isRec(params.recipe) ? params.recipe : undefined;
  const recipeEdit = recipeRaw && isRec(recipeRaw.edit) ? recipeRaw.edit : undefined;
  const recipeCaption =
    recipeRaw && isRec(recipeRaw.caption) ? recipeRaw.caption : undefined;
  const recipe = recipeEdit && recipeCaption ? (params.recipe as ReelRecipe) : undefined;
  const recipeTransitions = recipeEdit && Array.isArray(recipeEdit.transitionSet)
    ? recipeEdit.transitionSet.slice(0, 50)
        .map(validTransition)
        .filter((t): t is SceneTransitionType => t !== undefined)
    : [];
  const recipeKenBurns = recipeEdit && Array.isArray(recipeEdit.kenBurns)
    ? recipeEdit.kenBurns.slice(0, 50)
        .map(validPreset)
        .filter((k): k is KenBurnsPreset => k !== undefined)
    : [];
  const recipeStyle = recipeCaption ? validAnimation(recipeCaption.style) : undefined;
  const recipePunchIns = recipe ? recipeEdit!.punchIns === true : true;
  const transitionCycle: readonly SceneTransitionType[] =
    recipeTransitions.length
      ? recipeTransitions
      : karaokeStyle === 'quiet_11pm' || karaokeStyle === 'minimal'
        ? ['crossfade', 'crossfade', 'zoom_cut']
        : ['whip_pan', 'zoom_cut', 'crossfade'];
  const kenBurnsCycle: readonly KenBurnsPreset[] =
    recipeKenBurns.length ? recipeKenBurns : KEN_BURNS_PRESETS;

  return scenes.map((rawScene, idx) => {
    if (!isRec(rawScene)) {
      throw new Error(
        `assignEditingCraftToScenes: scene ${idx + 1} is not an object — craft assignment withheld, never invented.`
      );
    }
    const sc = rawScene as ReelScene;
    // Sensitive/guarantee spoken/caption/visual lines withheld
    // (empty), never preserved verbatim into the craft plan.
    const caption = cleanLineB69(sc.onScreenCaption);
    const durationOk = fin(sc.durationSec) && sc.durationSec > 0 && sc.durationSec <= 60;
    const captionAnimation =
      captionAnimationOverride ??
      validAnimation(sc.captionAnimation) ??
      recipeStyle ??
      getDefaultCaptionAnimationForTheme({
        karaokeStyle,
        themeId,
        sceneCaption: caption,
        sceneIndex: idx,
      });

    const transitionIn: SceneTransitionType | undefined =
      idx === 0
        ? undefined
        : validTransition(sc.transitionIn) ??
          preferredTransition ??
          transitionCycle[(idx - 1) % transitionCycle.length];

    const kenBurnsPreset =
      validPreset(sc.kenBurnsPreset) ?? kenBurnsCycle[idx % kenBurnsCycle.length];

    // Add zoom punch-in on hook (scene 1) or key emphasis scenes (numbers, questions, reveals)
    // — only when the recipe allows punch-ins (a calm recipe never gets them).
    // A supplied punch-in is kept only inside its own scene; a
    // negative/NaN/out-of-scene value is dropped, never kept.
    const hasKeyPunchSignal =
      idx === 0 ||
      /\d|%|\?|!|stop|never|why|actually|truth|secret/i.test(caption);
    const punchInAtSec = !durationOk
      ? null
      : fin(sc.punchInAtSec)
        ? sc.punchInAtSec >= 0 && sc.punchInAtSec <= sc.durationSec
          ? sc.punchInAtSec
          : null
        : midPointInterrupts && sc.durationSec >= 2.0 && recipePunchIns
          ? Math.round((sc.durationSec / 2) * 100) / 100
          : hasKeyPunchSignal && recipePunchIns
            ? Math.round(
                Math.max(
                  0,
                  Math.min(
                    Math.max(0.35, sc.durationSec * 0.38),
                    sc.durationSec - 0.5,
                    sc.durationSec
                  )
                ) * 100
              ) / 100
            : null;

    return {
      ...sc,
      onScreenCaption: caption,
      voiceoverLine: cleanLineB69(sc.voiceoverLine),
      visualDescription: cleanLineB69(sc.visualDescription),
      soundCue: cleanLineB69(sc.soundCue),
      safeZoneNote: cleanLineB69(sc.safeZoneNote),
      ...(Array.isArray(sc.concreteNouns)
        ? { concreteNouns: sc.concreteNouns.slice(0, 50)
            .filter((n) => typeof n === 'string' && !unsafeTextB69(n, 120)) }
        : {}),
      // A malformed asset id is withheld (never echoed), and a
      // file-backed scene that loses its only asset binding demotes
      // to a labelled text card in the same step — it must never
      // keep claiming licensed_stock/creator footage it cannot
      // render (that shape is what 422'd both 18 Dec panel cells).
      // Text/proof/hook cards carry no file by design: only the
      // stale id is dropped, the card plan stands.
      ...(sc.visualAssetId !== undefined
        && !isWellFormedVisualAssetId(sc.visualAssetId)
        ? {
            visualAssetId: undefined,
            ...(sc.visualSourceType !== 'text_card'
              && (sc.visualSourceType as string) !== 'proof_card'
              && sc.fallbackRung !== 'text_card'
              && sc.fallbackRung !== 'proof_card'
              && sc.fallbackRung !== 'hook_card'
              && !sc.proofCard?.lines?.length
              && !(sc as { hookCard?: unknown }).hookCard
              ? {
                  visualSourceType: 'text_card' as const,
                  visualIntent: 'textCard' as const,
                  fallbackRung: 'text_card' as const,
                }
              : {}),
          }
        : {}),
      captionAnimation,
      transitionIn,
      kenBurnsPreset,
      punchInAtSec,
    };
  });
}
