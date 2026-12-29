/**
 * Batch 9 text-card designed treatment (shared server render + Studio
 * preview, so the two cannot drift).
 *
 * B7 defect: stock demotion without creator material produced two
 * ~4s scenes of pure-black field + accumulated list; the judge called
 * the static card boring and night comfort fell 9 -> 7. The treatment
 * is plain and type-led (no gradients, no neon, no template chrome):
 * a warm charcoal matte (not pure black), a slightly lighter inset
 * panel the list sits on, a muted brass rule that draws itself along
 * the panel top and spine in steps, and ruled hairlines that appear
 * at beat times — the accumulation echoing down the page. A slow
 * 1.0 -> 1.025 scale on the matte/panel layer (server) gives
 * continuous motion under the static ASS type.
 *
 * Batch 19 geometry: the panel sits inside the cover∩safe box
 * (x 120..888, y 480..1248 on 1080x1920), inset so the slow
 * centre-anchored scale (1.025) and the settle travel still keep
 * it inside the box at full scale. The old panel (x~49, y~77,
 * 91% x 79.5% of frame) measured outside every audit band.
 * Hairlines run behind the type (ASS / canvas text draws after),
 * so they never reduce readability.
 *
 * Motion note: ffmpeg drawbox x/y/w/h expressions are evaluated once
 * at filter configure time (verified synthetically, batch 9), so the
 * server render cannot animate a drawbox width with `t`. The rule
 * therefore reveals in fixed steps via timeline `enable` windows;
 * the preview draws the same stepped fill, not a smoother version,
 * so preview parity is honest.
 */

import { coverSafeTextBox, requireLayoutBox } from './layoutSafeZones';

export const TEXT_CARD_MATTE_HEX = '#171410';
export const TEXT_CARD_PANEL_HEX = '#221E19';
export const TEXT_CARD_RULE_HEX = '#C8A165';
export const TEXT_CARD_HAIRLINE_HEX = '#4A4036';

/** Strict '#rrggbb' — the only form allowed into an ffmpeg filter string. */
export const CSS_HEX_RE = /^#[0-9a-fA-F]{6}$/;

/**
 * '#171410' -> '0x171410' for ffmpeg lavfi/drawbox colours.
 * Batch 33 (batch32 strictFfmpegColor deduped here): anything that is
 * not exactly #rrggbb throws. Previously the value was spliced
 * verbatim into filter strings, so '#fff;drawtext=text=pwned' was a
 * filter-injection vector for any caller passing untrusted colour.
 */
export function ffmpegColor(cssHex: string): string {
  if (typeof cssHex !== 'string' || !CSS_HEX_RE.test(cssHex)) {
    // Batch 61: never echo the rejected value (a phone-shaped
    // colour string leaked verbatim into the error before).
    throw new Error(
      'ffmpegColor: colour is not #rrggbb — refusing to splice it into an ffmpeg filter string',
    );
  }
  return `0x${cssHex.slice(1)}`; // case preserved: filter strings are compared verbatim downstream
}

/** Planning bound: a text-card scene longer than this is corrupt timing,
 *  not a beat plan to allocate (1e9s previously allocated ~6e8 beats). */
export const TEXT_CARD_MAX_DURATION_SEC = 600;
/** Longest a text card may sit without a visible beat (seconds). */
export const TEXT_CARD_MAX_STATIC_GAP_SEC = 1.6;
/** Stepped rule-reveal segments across one scene. */
export const TEXT_CARD_RULE_SEGMENTS = 12;
/** Panel settle-in duration (seconds) and travel (frame-height fraction). */
export const TEXT_CARD_SETTLE_SEC = 0.45;
export const TEXT_CARD_SETTLE_TRAVEL_FRAC = 0.005;
/** Slow scale applied to the matte/panel layer over the scene. */
export const TEXT_CARD_SCALE_TO = 1.025;

export interface TextCardBeatPlan {
  durationSec: number;
  /** Number of beat segments the scene is split into (>= 1). */
  segmentCount: number;
  /** Beat start times inside the scene, including 0. */
  beatTimesSec: number[];
  /** Longest gap between beats; <= TEXT_CARD_MAX_STATIC_GAP_SEC. */
  maxStaticGapSec: number;
}

/**
 * Beat plan for a text-card scene: over-long scenes are split into
 * visual beats (hairline reveals + rule steps) so no stretch longer
 * than 1.6s is static. Speech is never cut and the scene itself is
 * not split — ASS timing, pacing and scene count are untouched.
 */
export function planTextCardBeats(durationSec: number): TextCardBeatPlan {
  // Fail closed (batch 33): NaN/negative/huge durations previously
  // substituted 0.1s or allocated one beat object per 1.6s unbounded.
  if (!Number.isFinite(durationSec) || durationSec <= 0 || durationSec > TEXT_CARD_MAX_DURATION_SEC) {
    throw new RangeError(
      `planTextCardBeats: duration ${String(durationSec)}s is not finite positive within the ${TEXT_CARD_MAX_DURATION_SEC}s planning bound — scene timing is corrupt, no beat plan invented`,
    );
  }
  const dur = durationSec;
  const segmentCount = Math.max(1, Math.ceil(dur / TEXT_CARD_MAX_STATIC_GAP_SEC));
  const beatTimesSec = Array.from({ length: segmentCount }, (_, i) =>
    Math.round(((i * dur) / segmentCount) * 1000) / 1000,
  );
  return {
    durationSec: dur,
    segmentCount,
    beatTimesSec,
    maxStaticGapSec: Math.round((dur / segmentCount) * 1000) / 1000,
  };
}

/**
 * Rule segments filled at a scene progress fraction (0..1).
 * Batch 61 (batch60 hunt #6): NaN/non-finite progress THROWS
 * RangeError — returning NaN let NaN geometry reach renderers
 * that compared it false and drew anyway. Finite progress
 * outside 0..1 still clamps to the ends, disclosed by saturation
 * (99 reads full 12, -1 reads 0).
 */
export function textCardRuleFilledSegments(progress: number): number {
  if (typeof progress !== 'number' || !Number.isFinite(progress)) {
    throw new RangeError('textCardRuleFilledSegments: progress is not finite — rule fill unmeasured, no NaN geometry');
  }
  const p = Math.max(0, Math.min(1, progress));
  return Math.min(
    TEXT_CARD_RULE_SEGMENTS,
    Math.max(p > 0 ? 1 : 0, Math.ceil(p * TEXT_CARD_RULE_SEGMENTS)),
  );
}

/** Hairlines visible at an elapsed time inside the scene. */
export function textCardHairlinesVisible(durationSec: number, elapsedSec: number): number {
  const plan = planTextCardBeats(durationSec);
  if (!Number.isFinite(elapsedSec)) {
    throw new RangeError(`textCardHairlinesVisible: elapsed ${String(elapsedSec)}s is not finite`);
  }
  const elapsed = Math.max(0, elapsedSec);
  return Math.min(
    TEXT_CARD_HAIRLINE_Y_FRACS.length,
    plan.beatTimesSec.filter((t) => elapsed >= t).length,
  );
}

/** Panel settle offset (frame-height fraction) at an elapsed time. */
export function textCardSettleOffsetFrac(elapsedSec: number): number {
  // NaN elapsed is unmeasured (NaN), never the full travel offset.
  if (typeof elapsedSec !== 'number' || !Number.isFinite(elapsedSec)) return NaN;
  if (elapsedSec >= TEXT_CARD_SETTLE_SEC) return 0;
  if (elapsedSec >= TEXT_CARD_SETTLE_SEC / 2) return TEXT_CARD_SETTLE_TRAVEL_FRAC / 2;
  return TEXT_CARD_SETTLE_TRAVEL_FRAC;
}

/** Ruled hairline positions (panel-height fractions), revealed per beat.
 *  Frozen at runtime (batch 48A): mutating the fracs used to re-lay
 *  every card; `as const` alone only froze the type. */
export const TEXT_CARD_HAIRLINE_Y_FRACS = Object.freeze([0.18, 0.42, 0.66, 0.88] as const);

export interface TextCardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextCardLayout {
  panel: TextCardRect;
  /** Rule thickness in px at this frame size. */
  rulePx: number;
  hairline: { x: number; w: number; ys: number[]; thicknessPx: number };
}

/** Panel/rule geometry at a frame size. Pure; shared by render+preview. */
export function textCardLayout(width: number, height: number): TextCardLayout {
  // Inset from the cover∩safe box so the 1.025 centre-anchored
  // scale + settle travel keep the panel inside the box (batch 19;
  // verified in batch19a at progress 0 and 1).
  const box = requireLayoutBox(coverSafeTextBox(width, height), 'text card');
  const insetX = Math.round(16 * (width / 1080));
  const insetY = Math.round(16 * (height / 1920));
  const panel: TextCardRect = {
    x: box.x + insetX,
    y: box.y + insetY,
    w: box.w - insetX * 2,
    h: box.h - insetY * 2,
  };
  const hairlineInset = Math.round(32 * (width / 1080));
  return {
    panel,
    rulePx: Math.max(2, Math.round(height * 0.0021)),
    hairline: {
      x: panel.x + hairlineInset,
      w: panel.w - hairlineInset * 2,
      ys: TEXT_CARD_HAIRLINE_Y_FRACS.map((f) => Math.round(panel.y + panel.h * f)),
      thicknessPx: Math.max(1, Math.round(height * 0.001)),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Batch 10 lane C: live-use guarantee + preview/server parity.        */
/*                                                                     */
/* Inspection (batch 10): stockMedia/geminiPipeline label a text card  */
/* with all three markers (visualSourceType + fallbackRung +           */
/* visualIntent), and serverRender gates the designed treatment on    */
/* the first two. But a scene can reach a player carrying only         */
/* visualIntent 'textCard' (script-marked before sourcing, older       */
/* persisted runs, provider-repaired drafts), and a labelled text     */
/* card can still carry a stale visualAssetId/mediaUrl. The preview   */
/* previously (a) showed the red NO VISUAL box for intent-only cards   */
/* and (b) drew the stale media instead of the treatment, because      */
/* hasRenderedVisual took precedence. isTextCardScene is the single    */
/* predicate every surface should use; the preview now checks it       */
/* first. serverRender/stockMedia are lane B's to switch over.         */
/* ------------------------------------------------------------------ */

export interface TextCardSceneLike {
  visualSourceType?: string | null;
  fallbackRung?: string | null;
  visualIntent?: string | null;
  visualDescription?: string | null;
}

/**
 * True when a scene IS a text card by any of its three markers.
 * Rendering predicate only: drawing the text treatment for a
 * single-marker scene is safe (it shows text, never fake footage).
 * It is NOT honest-text credit — see isCorroboratedTextCardScene.
 */
export function isTextCardScene(scene: TextCardSceneLike | null | undefined): boolean {
  if (!scene || typeof scene !== 'object') return false;
  return (
    scene.visualSourceType === 'text_card' ||
    scene.fallbackRung === 'text_card' ||
    scene.visualIntent === 'textCard'
  );
}

/** How many of the three pipeline text-card markers a scene carries. */
export function textCardMarkerCount(
  scene: TextCardSceneLike | null | undefined,
): number {
  if (!scene || typeof scene !== 'object') return 0;
  return [
    scene.visualSourceType === 'text_card',
    scene.fallbackRung === 'text_card',
    scene.visualIntent === 'textCard',
  ].filter(Boolean).length;
}

/**
 * Batch 61 (batch60 hunt #6): honest-text CREDIT needs
 * corroboration — a single forged tag alone must not read as an
 * honest-text scene in audits. The real pipeline labels all three
 * markers (stockMedia/geminiPipeline); a pre-sourcing plan scene
 * carries visualIntent plus a description naming the text card.
 * Either corroborates; a bare tag with neither does not.
 */
export function isCorroboratedTextCardScene(
  scene: TextCardSceneLike | null | undefined,
): boolean {
  const markers = textCardMarkerCount(scene);
  if (markers >= 2) return true;
  if (markers === 1 && scene && typeof scene.visualDescription === 'string') {
    return /\b(honest text|text card)\b/i.test(scene.visualDescription);
  }
  return false;
}

/**
 * Rule segments filled at an elapsed time, matching the server
 * filter exactly: segment i is timeline-enabled from
 * t = i*duration/12, so at t=0 one segment is already lit and at
 * half duration 7 of 12 are lit. (textCardRuleFilledSegments above
 * is the older progress-fraction approximation — 0 at t=0, 6 at
 * half — kept for its existing callers/tests; the preview uses this
 * elapsed form so it cannot drift from the render by one segment.)
 */
export function textCardRuleFilledSegmentsAtElapsed(
  durationSec: number,
  elapsedSec: number,
): number {
  const dur = planTextCardBeats(durationSec).durationSec; // validates bound
  if (!Number.isFinite(elapsedSec)) {
    throw new RangeError(`textCardRuleFilledSegmentsAtElapsed: elapsed ${String(elapsedSec)}s is not finite`);
  }
  const elapsed = Math.max(0, elapsedSec);
  if (elapsed >= dur) return TEXT_CARD_RULE_SEGMENTS;
  return Math.min(
    TEXT_CARD_RULE_SEGMENTS,
    Math.floor((elapsed / dur) * TEXT_CARD_RULE_SEGMENTS) + 1,
  );
}

/**
 * Slow matte/panel scale at a scene progress fraction (server zoompan).
 * Batch 61 (batch60 hunt #6): NaN/non-finite progress THROWS
 * RangeError instead of returning a NaN scale that poisoned every
 * downstream coordinate. Finite progress outside 0..1 clamps to
 * the ends, disclosed by saturation (2 reads the full 1.025,
 * -1 reads 1).
 */
export function textCardScaleAt(progress: number): number {
  if (typeof progress !== 'number' || !Number.isFinite(progress)) {
    throw new RangeError('textCardScaleAt: progress is not finite — scale unmeasured, no NaN geometry');
  }
  const p = Math.max(0, Math.min(1, progress));
  return 1 + (TEXT_CARD_SCALE_TO - 1) * p;
}

/**
 * Layout after the centre-anchored slow scale, for preview parity
 * with the server zoompan (which scales matte+panel+rule+hairlines
 * together under the static type). Batch 19: the panel is inset
 * so even at full scale it stays inside the cover∩safe box.
 */
export function textCardScaledLayout(
  width: number,
  height: number,
  progress: number,
): TextCardLayout & { scale: number } {
  const scale = textCardScaleAt(progress); // throws on NaN/Infinity (batch 61)
  const base = textCardLayout(width, height);
  const cx = width / 2;
  const cy = height / 2;
  const sx = (x: number) => Math.round(cx + (x - cx) * scale);
  const sy = (y: number) => Math.round(cy + (y - cy) * scale);
  return {
    scale,
    panel: {
      x: sx(base.panel.x),
      y: sy(base.panel.y),
      w: Math.round(base.panel.w * scale),
      h: Math.round(base.panel.h * scale),
    },
    rulePx: Math.max(2, Math.round(base.rulePx * scale)),
    hairline: {
      x: sx(base.hairline.x),
      w: Math.round(base.hairline.w * scale),
      ys: base.hairline.ys.map(sy),
      thicknessPx: Math.max(1, Math.round(base.hairline.thicknessPx * scale)),
    },
  };
}

export interface TextCardTreatmentState {
  progress: number;
  /** Server-parity rule fill (elapsed form). */
  filledSegments: number;
  hairlinesVisible: number;
  settleOffsetFrac: number;
  scale: number;
  layout: TextCardLayout & { scale: number };
  beatPlan: TextCardBeatPlan;
}

/** One-call treatment state for a text-card scene at an elapsed time. */
export function textCardTreatmentState(params: {
  durationSec: number;
  elapsedSec: number;
  width: number;
  height: number;
}): TextCardTreatmentState {
  if (!params || typeof params !== 'object') {
    throw new RangeError('textCardTreatmentState: params corrupt — treatment state unmeasured');
  }
  const dur = planTextCardBeats(params.durationSec).durationSec; // validates bound
  if (!Number.isFinite(params.elapsedSec)) {
    throw new RangeError(`textCardTreatmentState: elapsed ${String(params.elapsedSec)}s is not finite`);
  }
  const elapsed = Math.max(0, Math.min(dur, params.elapsedSec));
  const progress = elapsed / dur;
  return {
    progress,
    filledSegments: textCardRuleFilledSegmentsAtElapsed(dur, elapsed),
    hairlinesVisible: textCardHairlinesVisible(dur, elapsed),
    settleOffsetFrac: textCardSettleOffsetFrac(elapsed),
    scale: textCardScaleAt(progress),
    layout: textCardScaledLayout(params.width, params.height, progress),
    beatPlan: planTextCardBeats(dur),
  };
}

/** WCAG relative luminance of a '#RRGGBB' colour (0 black .. 1 white). */
export function relativeLuminance(cssHex: string): number {
  if (typeof cssHex !== 'string' || !CSS_HEX_RE.test(cssHex)) {
    throw new Error(
      'relativeLuminance: colour is not #rrggbb — luminance is unmeasured, not NaN',
    );
  }
  const hex = cssHex.slice(1);
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

export interface TextCardNightComfort {
  matteHex: string;
  panelHex: string;
  matteLuminance: number;
  panelLuminance: number;
  /** Contrast of white type on the panel (WCAG ratio). */
  whiteTypeContrastOnPanel: number;
  pureBlack: boolean;
  note: string;
}

/**
 * Night-comfort facts for the treatment, measured from the palette:
 * warm charcoal (never pure black, so no harsh black-field glare
 * edge at 11pm) with white type contrast far above WCAG AA.
 */
export function textCardNightComfort(): TextCardNightComfort {
  const matteLuminance = relativeLuminance(TEXT_CARD_MATTE_HEX);
  const panelLuminance = relativeLuminance(TEXT_CARD_PANEL_HEX);
  const whiteTypeContrastOnPanel = (1 + 0.05) / (panelLuminance + 0.05);
  const pureBlack = matteLuminance === 0 || panelLuminance === 0;
  return {
    matteHex: TEXT_CARD_MATTE_HEX,
    panelHex: TEXT_CARD_PANEL_HEX,
    matteLuminance: Math.round(matteLuminance * 10000) / 10000,
    panelLuminance: Math.round(panelLuminance * 10000) / 10000,
    whiteTypeContrastOnPanel: Math.round(whiteTypeContrastOnPanel * 10) / 10,
    pureBlack,
    note: pureBlack
      ? 'Text-card matte/panel contains pure black — night-comfort regression.'
      : `Warm charcoal matte ${TEXT_CARD_MATTE_HEX} / panel ${TEXT_CARD_PANEL_HEX}, no pure black; white type contrast ${whiteTypeContrastOnPanel.toFixed(1)}:1 on the panel.`,
  };
}
