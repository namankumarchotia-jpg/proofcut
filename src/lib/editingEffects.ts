import type {
  CaptionAnimationStyleId,
  KaraokeCaptionStyleId,
  KenBurnsPreset,
  ReelScene,
  SceneTransitionType,
} from '../types/studio';
import type { ReelRecipe } from './reelRecipe';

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
    description: 'Numeric stats roll up briskly to lock onto the exact figure.',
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

export const CAPTION_ANIMATION_IDS: ReadonlyArray<CaptionAnimationStyleId> =
  CAPTION_ANIMATION_SPECS.map((s) => s.id);

export const CAPTION_ANIMATION_MAP: Record<CaptionAnimationStyleId, CaptionAnimationSpec> =
  Object.fromEntries(CAPTION_ANIMATION_SPECS.map((s) => [s.id, s])) as Record<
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

export const KEN_BURNS_PRESETS: ReadonlyArray<KenBurnsPreset> = [
  'zoom_in_center',
  'pan_left_to_right',
  'zoom_out_center',
  'pan_right_to_left',
  'zoom_in_top',
  'zoom_in_bottom',
];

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
  const text = (params.sceneCaption || '').trim();
  const idx = params.sceneIndex ?? 0;

  if (/\b\d{1,2}:\d{2}\b/.test(text)) {
    return 'split_flap';
  }
  if (/\d+%|\$|₹|\b\d{2,}\b/.test(text) && idx === 0) {
    return 'number_count_up';
  }

  switch (params.karaokeStyle) {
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
  const t = Math.max(0, Math.min(1, params.sceneProgress));
  // Smooth cosine ease in-out
  const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);

  let scale = 1.08;
  let offsetXFrac = 0;
  let offsetYFrac = 0;

  switch (params.preset ?? 'zoom_in_center') {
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
  if (typeof params.punchInAtSec === 'number' && Number.isFinite(params.punchInAtSec)) {
    const dt = params.sceneElapsedSec - params.punchInAtSec;
    if (dt >= 0 && dt <= 0.42) {
      const attack = Math.min(1, dt / 0.07);
      const settle = 1 - Math.min(1, Math.max(0, (dt - 0.07) / 0.35));
      scale += 0.11 * attack * settle;
    }
  }

  return {
    scale: Math.round(scale * 10000) / 10000,
    offsetXFrac: Math.round(offsetXFrac * 10000) / 10000,
    offsetYFrac: Math.round(offsetYFrac * 10000) / 10000,
  };
}

export interface TransitionFrameState {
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
  const spec = SCENE_TRANSITIONS.find((s) => s.id === type);
  return spec?.durationSec ?? 0.32;
}

/**
 * Computes dual-scene blend geometry for crossfade, whip pan, and zoom cut.
 */
export function computeTransitionState(
  type: SceneTransitionType,
  sceneElapsedSec: number
): TransitionFrameState {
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
} {
  const { animation, text, sceneProgress } = params;
  const p = Math.max(0, Math.min(1, sceneProgress));

  if (animation === 'typewriter') {
    const reveal = Math.min(1, p / 0.68);
    const chars = Math.max(1, Math.ceil(text.length * reveal));
    const cursor = p < 0.92 && Math.floor(p * 10) % 2 === 0 ? '|' : '';
    return { displayText: text.slice(0, chars) + cursor, revealRatio: reveal };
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
    return { displayText: out, revealRatio: reveal };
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
    return { displayText: out, revealRatio: reveal };
  }

  if (animation === 'number_count_up') {
    const roll = Math.min(1, p / 0.52);
    const displayText = text.replace(/\d+(?:\.\d+)?/g, (numStr) => {
      const target = Number(numStr);
      if (!Number.isFinite(target)) return numStr;
      const hasDot = numStr.includes('.');
      const cur = target * (0.15 + 0.85 * roll);
      return hasDot ? cur.toFixed(1) : String(Math.round(cur));
    });
    return { displayText, revealRatio: roll };
  }

  if (animation === 'rotating_word') {
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 3 && p < 0.72) {
      const alts = ['WAIT', 'PAUSE', 'LOOK', words[words.length - 1]];
      const slot = Math.min(alts.length - 1, Math.floor((p / 0.72) * alts.length));
      const copy = [...words];
      copy[copy.length - 1] = alts[slot];
      return { displayText: copy.join(' '), revealRatio: p };
    }
    return { displayText: text, revealRatio: 1 };
  }

  if (animation === 'strike_and_replace') {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const struckWord = words[0];
    return { displayText: text, revealRatio: Math.min(1, p / 0.45), struckWord };
  }

  return { displayText: text, revealRatio: Math.min(1, p / 0.45) };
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
}): ReelScene[] {
  const { scenes, karaokeStyle, captionAnimationOverride, preferredTransition, themeId, recipe } = params;
  const transitionCycle: readonly SceneTransitionType[] =
    recipe?.edit.transitionSet ??
    (karaokeStyle === 'quiet_11pm' || karaokeStyle === 'minimal'
      ? ['crossfade', 'crossfade', 'zoom_cut']
      : ['whip_pan', 'zoom_cut', 'crossfade']);
  const kenBurnsCycle: readonly KenBurnsPreset[] = recipe?.edit.kenBurns ?? KEN_BURNS_PRESETS;

  return scenes.map((sc, idx) => {
    const captionAnimation =
      captionAnimationOverride ??
      sc.captionAnimation ??
      recipe?.caption.style ??
      getDefaultCaptionAnimationForTheme({
        karaokeStyle,
        themeId,
        sceneCaption: sc.onScreenCaption,
        sceneIndex: idx,
      });

    const transitionIn: SceneTransitionType | undefined =
      idx === 0
        ? undefined
        : sc.transitionIn ?? preferredTransition ?? transitionCycle[(idx - 1) % transitionCycle.length];

    const kenBurnsPreset =
      sc.kenBurnsPreset ?? kenBurnsCycle[idx % kenBurnsCycle.length];

    // Add zoom punch-in on hook (scene 1) or key emphasis scenes (numbers, questions, reveals)
    // — only when the recipe allows punch-ins (a calm recipe never gets them).
    const hasKeyPunchSignal =
      idx === 0 ||
      /\d|%|\?|!|stop|never|why|actually|truth|secret/i.test(sc.onScreenCaption);
    const punchInAtSec =
      typeof sc.punchInAtSec === 'number'
        ? sc.punchInAtSec
        : hasKeyPunchSignal && (recipe ? recipe.edit.punchIns : true)
        ? Math.round(Math.min(Math.max(0.35, sc.durationSec * 0.38), sc.durationSec - 0.5) * 100) / 100
        : null;

    return {
      ...sc,
      captionAnimation,
      transitionIn,
      kenBurnsPreset,
      punchInAtSec,
    };
  });
}
