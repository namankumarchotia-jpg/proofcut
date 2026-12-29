import type {
  BrandKit,
  CaptionAnimationStyleId,
  KaraokeCaptionStyleId,
  ReelRun,
} from '../types/studio';
import {
  KARAOKE_STYLES,
  computeKaraokeWordTimings,
  createDefaultBrandKit,
  sanitizeBrandKit,
} from './desktopFeatures';
import {
  diffScriptAgainstHeard,
  sanitizeEarsWordMarks,
  type EarsTranscript,
  type EarsWordMark,
} from './ttsEarsHarness';
import { hookCardLayout, type HookCardPlan } from './hookVisualMatch';
import {
  CAPTION_ANIMATION_IDS,
  getDefaultCaptionAnimationForTheme,
  transformTextForAnimation,
} from './editingEffects';
import {
  CAPTION_CENTER_Y_FRAC,
  SUBTITLE_CENTER_Y_FRAC,
  TEXT_MARGIN_L_EXTRA_PX,
  TEXT_MARGIN_L_PX,
  TEXT_MARGIN_R_PX,
  auditLayoutOverlaps,
  layoutRectsOverlap,
  planCardSceneSequencing,
  subtractTimeWindows,
  transientCaptionClipBox,
  type LayoutOverlap,
  type LayoutRect,
} from './layoutSafeZones';
import { hasUnsafeClaimText, proofCardLayout, type ProofCardPlan } from './proofCard';
import { ownerClaimLabelUnsafe } from './ownerTextFold';
import { creatorPlaceholderPreviewState } from './sceneCardPreview';
import { isTextCardScene, textCardLayout } from './textCardTreatment';
import {
  RAPID_LIST_MIN_END_CARD_FONT_PX,
  fitRapidListEndCardText,
  fitRapidListTitle,
  rapidListLayout,
} from './rapidListFormat';
import { captionTruncatesSpokenMeaning } from './captionGrammar';

// The end-card text fit lives in rapidListFormat so layout geometry and
// rendering share it; re-exported here for existing importers.
export { fitRapidListEndCardText } from './rapidListFormat';
export type { RapidListEndCardTextFit } from './rapidListFormat';

// Full export resolution (1080x1920). Geometry below is authored in
// 540x960 design units and scaled by scale so caption size, safe-zone
// margins and animation offsets stay proportionally identical.
export const ASS_PLAY_RES_X = 1080;
export const ASS_PLAY_RES_Y = 1920;
const ASS_SCALE = ASS_PLAY_RES_X / 540;

// Batch 47A (batch46 hunt #1): geometry is bounded, scenes and
// word marks are bounded, garbage karaokeStyle/null degrade
// instead of throwing, unknown captionAnimation is named in an
// ASS comment and never rendered, and sensitive caption/voice/
// title text BLOCKS before any ASS is emitted — a phone caption
// was burned verbatim and count-up morphed it through invented
// phone-like numbers.
export const MAX_ASS_SCENES = 30;
export const MAX_ASS_WORD_MARKS = 2000;
export const MAX_ASS_PLAY_RES = 7680;
const KARAOKE_STYLE_IDS: readonly string[] = [
  'quiet_11pm', 'minimal', 'hinglish', 'bold_pop',
];
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const ASS_BLOCKED = Symbol('assBlocked');
function assBlockedError(message: string): Error {
  const err = new Error(message) as Error & { [ASS_BLOCKED]?: boolean };
  err[ASS_BLOCKED] = true;
  return err;
}
const isAssBlockedError = (err: unknown): boolean =>
  err instanceof Error
  && (err as Error & { [ASS_BLOCKED]?: boolean })[ASS_BLOCKED] === true;
// Batch 100 (batch99 hunt #1, worst): the proofCard screen missed
// bare secret/token labels, guaranteeing, cl34red clearance,
// disregard/forget/override injection and spelled-out phone, so
// such caption/voice/title text burned verbatim into the ASS
// file. The owner-fold delta (ownerClaimLabelUnsafe) belts every
// ASS text seam; plain prose ("cleared the desk") still passes.
const assTextUnsafe = (value: unknown): boolean =>
  typeof value === 'string' && value.length > 0
  && (hasUnsafeClaimText(value) || ownerClaimLabelUnsafe(value));
function assertNoSensitiveAssText(run: ReelRun, caller = 'buildAssSubtitleForRun'): void {
  const check = (label: string, value: unknown) => {
    // Batch 58 (batch57 hunt #5): escaping is not screening —
    // guarantee/injection/clearance text blocks ASS emission too,
    // not only sensitive identifiers.
    if (assTextUnsafe(value)) {
      throw assBlockedError(
        `${caller}: ${label} carries a sensitive identifier or guarantee/injection/clearance pattern — ` +
          'ASS emission blocked before any event is built; redact it first. ' +
          'The value is never echoed here.'
      );
    }
  };
  check('run title', run.title);
  run.scenes.forEach((sc, i) => {
    check(`scene ${i + 1} caption`, sc?.onScreenCaption);
    check(`scene ${i + 1} voiceover line`, sc?.voiceoverLine);
  });
  if (run.rapidList) {
    check('rapid-list title', run.rapidList.titleHook);
    check('rapid-list handle', run.rapidList.handle);
    run.rapidList.points?.forEach((pt, i) => {
      check(`rapid-list point ${i + 1} label`, pt?.label);
    });
  }
}


/** First valid karaoke style id in the chain, else the brand default. */
function resolveKaraokeStyle(
  candidates: unknown[],
  fallback: KaraokeCaptionStyleId,
): { style: KaraokeCaptionStyleId; notes: string[] } {
  const notes: string[] = [];
  for (const c of candidates) {
    if (c === undefined || c === null) continue;
    if (typeof c === 'string' && KARAOKE_STYLE_IDS.includes(c)) {
      return { style: c as KaraokeCaptionStyleId, notes };
    }
    notes.push(
      assTextUnsafe(c)
        ? 'karaokeStyle (withheld) unknown — degraded to the next valid style, not thrown'
        : `karaokeStyle "${String(c).replace(/[^\w -]/g, '?').slice(0, 40)}" unknown — degraded to the next valid style, named not thrown`,
    );
  }
  return { style: fallback, notes };
}

// ── Caption reflow per export frame (v4) ─────────────────────────────
// Captions are authored for 9:16, but square/landscape exports must not
// just centre-crop them: font size, safe-zone margins, vertical placement
// and line wrap are recomputed for the actual frame. Vertical geometry is
// unchanged from the original 540x960 design units.
export type CaptionFrameAspect = 'vertical' | 'square' | 'landscape';

export interface CaptionLayout {
  aspect: CaptionFrameAspect;
  /** Multiplier on the 540-wide design units (font, outline, offsets). */
  scale: number;
  marginL: number;
  marginR: number;
  /** Caption block centre Y (alignment 4 = middle-left at \pos). */
  captionY: number;
  subtitleY: number;
  fontSizePx: number;
  spokenFontSizePx: number;
  safeWidthPx: number;
  maxCharsPerLine: number;
  /** Caption backing band as frame fractions (server drawbox). */
  backing: { xFrac: number; yFrac: number; wFrac: number; hFrac: number };
}

export function captionLayoutForFrame(params: {
  playResX: number;
  playResY: number;
  baseFontSizePx: number;
  uppercase?: boolean;
  extraMargin?: boolean;
  /**
   * 'rapid_list': the per-scene MainCap headline is replaced by the
   * accumulating numbered list; the only caption text is the spoken
   * subtitle in the reserved subtitle zone (centre y=1194 on
   * 1080x1920, zone bottom at the safe-zone edge 1248 — batch 19;
   * the old 88% centre sat inside the bottom platform UI). The
   * backing band must sit behind THAT text — the standard
   * mid-frame band floated empty in the 12 Dec 2026 live render while
   * captions rendered at the bottom.
   */
  captionMode?: 'standard' | 'rapid_list';
  /**
   * The caption text the backing band sits behind (rapid-list: the
   * longest spoken subtitle line). When given, the band is sized from
   * the estimated text extent instead of spanning the whole text
   * column, so a short caption no longer floats in an oversized band.
   * Callers that cannot supply text keep the previous full-column band.
   */
  captionText?: string;
}): CaptionLayout {
  // Batch 27: corrupt frame/font inputs must fail loudly. Previously
  // NaN propagated into maxCharsPerLine (Math.max(12, NaN) is NaN) and
  // wrapCaptionLines(text, NaN) silently returned "" — the caption
  // vanished from the render with no error anywhere.
  if (!isRec(params)) {
    throw assBlockedError('captionLayoutForFrame: params corrupt — layout unmeasured, refusing corrupt geometry.');
  }
  for (const [name, value] of [
    ['playResX', params.playResX],
    ['playResY', params.playResY],
    ['baseFontSizePx', params.baseFontSizePx],
  ] as const) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw assBlockedError(
        `captionLayoutForFrame: ${name} must be a finite positive number, got ${String(value)}. ` +
          'Refusing to lay out captions from corrupt geometry (the caption would be lost silently).'
      );
    }
  }
  // Bounded geometry: a 1e9x1e9 frame laid out fontSizePx 1.5e12.
  for (const [name, value] of [
    ['playResX', params.playResX],
    ['playResY', params.playResY],
  ] as const) {
    if (!Number.isInteger(value) || value < 16 || value > MAX_ASS_PLAY_RES) {
      throw assBlockedError(
        `captionLayoutForFrame: ${name} must be an integer in 16..${MAX_ASS_PLAY_RES}, got ${String(value)}. ` +
          'Refusing unbounded frame geometry.'
      );
    }
  }
  if (params.baseFontSizePx < 8 || params.baseFontSizePx > 200) {
    throw assBlockedError(
      `captionLayoutForFrame: baseFontSizePx must be in 8..200, got ${String(params.baseFontSizePx)}. ` +
        'Refusing unbounded font geometry.'
    );
  }
  if (
    params.captionMode !== undefined &&
    params.captionMode !== 'standard' &&
    params.captionMode !== 'rapid_list'
  ) {
    throw assBlockedError(
      `captionLayoutForFrame: captionMode "${String(params.captionMode)}" unknown — ` +
        'refusing to silently lay out as standard.'
    );
  }
  // Exact booleans: "false" the string never uppercases/widens.
  const uppercase = params.uppercase === true;
  const extraMargin = params.extraMargin === true;
  const W = Math.max(320, params.playResX);
  const H = Math.max(320, params.playResY);
  const ratio = W / H;
  const aspect: CaptionFrameAspect = ratio < 0.8 ? 'vertical' : ratio > 1.25 ? 'landscape' : 'square';
  const extra = extraMargin ? 1.25 : 1;
  let scale: number;
  let marginL: number;
  let marginR: number;
  let captionY: number;
  let subtitleY: number;
  let backing: CaptionLayout['backing'];
  if (aspect === 'vertical') {
    // Batch 19 safe-zone redesign: margins/centres come from
    // layoutSafeZones (the audit bands: x 120..888, cover rows
    // 480..1640, safe bottom 1248 on 1080x1920). The old column
    // (marginL 76, marginR 128, subtitle centre 67%) measured
    // outside the all-platform safe zone in batch 18. Caption
    // centre 1020 leaves the card zone (480..880) clear above it
    // for hook/proof paper and the placeholder; the spoken
    // subtitle sits in the reserved zone under the caption.
    scale = W / 540;
    const marginScale = W / 1080;
    marginL = (extraMargin ? TEXT_MARGIN_L_EXTRA_PX : TEXT_MARGIN_L_PX) * marginScale;
    marginR = TEXT_MARGIN_R_PX * marginScale; // clear of the button column
    captionY = Math.round(H * CAPTION_CENTER_Y_FRAC);
    subtitleY = Math.round(H * SUBTITLE_CENTER_Y_FRAC);
    backing = {
      xFrac: marginL / W,
      yFrac: (captionY - 128 * (H / 1920)) / H,
      wFrac: (W - marginL - marginR) / W,
      hFrac: 256 / 1920,
    };
  } else if (aspect === 'square') {
    // Same width as vertical but far less height: slightly smaller type,
    // caption sits in the lower-middle, clear of the bottom 12% safe zone.
    scale = W / 640;
    marginL = Math.round(W * 0.07 * extra);
    marginR = Math.round(W * 0.07 * extra);
    captionY = Math.round(H * 0.60);
    subtitleY = Math.round(H * 0.80);
    backing = { xFrac: 0.04, yFrac: 0.47, wFrac: 0.92, hFrac: 0.26 };
  } else {
    // Landscape: type sized off height so it does not dominate the frame,
    // caption in the lower third above the bottom safe zone, wide wrap.
    scale = H / 720;
    marginL = Math.round(W * 0.06 * extra);
    marginR = Math.round(W * 0.06 * extra);
    captionY = Math.round(H * 0.68);
    subtitleY = Math.round(H * 0.85);
    backing = { xFrac: 0.04, yFrac: 0.57, wFrac: 0.92, hFrac: 0.22 };
  }
  const fontSizePx = Math.round(params.baseFontSizePx * scale * 10) / 10;
  const safeWidthPx = Math.max(160, W - marginL - marginR);
  // Average glyph advance ~0.55em (0.60em uppercase bold) — conservative
  // so wrapped lines stay inside the safe width.
  const charWidth = fontSizePx * (uppercase ? 0.6 : 0.55);
  const maxCharsPerLine = Math.max(12, Math.min(44, Math.floor(safeWidthPx / charWidth)));
  const spokenFontSizePx = Math.round(20 * scale * 10) / 10;
  if (params.captionMode === 'rapid_list') {
    // Spoken subtitle centre in the reserved subtitle zone (batch
    // 19: centre y=1194/1920, zone bottom = safe edge 1248, below
    // the list/end-card stack); the backing band is centred on it,
    // sized for two spoken lines plus padding, and spans exactly
    // the text column (marginL..safeWidth) so it can never float
    // empty mid-frame or into the platform UI.
    subtitleY = Math.round(H * SUBTITLE_CENTER_Y_FRAC);
    captionY = subtitleY;
    if (typeof params.captionText === 'string') {
      // Size the band from the estimated caption text extent: wrap at
      // the spoken font's chars-per-line, measure the longest line,
      // add padding, clamp to [min band, text column] wide and
      // [1 line, 3 lines] tall. The band is centred on the text
      // extent — the subtitle itself is left-anchored at marginL
      // (\an4), so frame-centring the band would detach it from the
      // words it backs.
      const spokenCharWidth = spokenFontSizePx * 0.55;
      const spokenCharsPerLine = Math.max(8, Math.floor(safeWidthPx / spokenCharWidth));
      const wrapped = wrapCaptionLinesUnchecked(params.captionText, spokenCharsPerLine);
      const lines = wrapped ? wrapped.split('\n') : [''];
      const longestLineChars = Math.max(...lines.map((line) => line.length));
      const padXPx = 18 * scale;
      const minBandWPx = Math.min(safeWidthPx, 160 * scale);
      const bandWPx = Math.min(
        safeWidthPx,
        Math.max(minBandWPx, longestLineChars * spokenCharWidth + padXPx * 2),
      );
      // Cap at the reserved caption zone (2 spoken lines): a taller band
      // would reach into the end-card zone above it (batch-3 geometry).
      const lineCount = Math.min(2, Math.max(1, lines.length));
      const bandHPx = spokenFontSizePx * lineCount * 1.15 + 8 * scale;
      const textCentreXPx = marginL + (longestLineChars * spokenCharWidth) / 2;
      // Band stays inside the safe text column (batch 19): padding
      // may not push it into the left inset or button column.
      const bandXPx = Math.min(
        Math.max(marginL, textCentreXPx - bandWPx / 2),
        Math.max(marginL, W - marginR - bandWPx),
      );
      backing = {
        xFrac: bandXPx / W,
        yFrac: (subtitleY - bandHPx / 2) / H,
        wFrac: bandWPx / W,
        hFrac: bandHPx / H,
      };
    } else {
      const bandHPx = spokenFontSizePx * 2 * 1.15 + 8 * scale;
      backing = {
        xFrac: Math.round(marginL) / W,
        yFrac: (subtitleY - bandHPx / 2) / H,
        wFrac: Math.round(safeWidthPx) / W,
        hFrac: bandHPx / H,
      };
    }
  }
  return {
    aspect,
    scale,
    marginL: Math.round(marginL),
    marginR: Math.round(marginR),
    captionY,
    subtitleY,
    fontSizePx,
    spokenFontSizePx,
    safeWidthPx: Math.round(safeWidthPx),
    maxCharsPerLine,
    backing,
  };
}

/**
 * Word-wrap caption text to the frame's line length (\n joins; ASS \N).
 * Batch 27: a non-finite/non-positive width throws instead of the old
 * silent caption loss (Math.max(8, NaN) is NaN, so the chunk loop
 * never ran and wrapCaptionLines('hello world', NaN) returned "").
 * A finite width below the 8-char floor still floors to 8, and a
 * fractional width floors to whole chars. Empty text still returns
 * "" — that is an explicit no-caption, not a wrap accident.
 */
function wrapCaptionLinesUnchecked(text: string, maxCharsPerLine: number): string {
  if (
    typeof maxCharsPerLine !== 'number' ||
    !Number.isFinite(maxCharsPerLine) ||
    maxCharsPerLine <= 0
  ) {
    throw assBlockedError(
      `wrapCaptionLines: maxCharsPerLine must be a finite positive number, got ${String(maxCharsPerLine)}. ` +
        'Refusing to wrap — a corrupt width previously dropped the whole caption silently.'
    );
  }
  const max = Math.max(8, Math.floor(maxCharsPerLine));
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length === 0) return '';
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    // Batch 14: a single word longer than the line (hashtag, compound,
    // URL) hard-breaks across lines instead of overflowing the safe
    // zone. Every character is preserved — wrapping, not truncation.
    const chunks: string[] = [];
    for (let i = 0; i < word.length; i += max) chunks.push(word.slice(i, i + max));
    for (const chunk of chunks) {
      if (!line) {
        line = chunk;
      } else if (line.length + 1 + chunk.length <= max) {
        line = `${line} ${chunk}`;
      } else {
        lines.push(line);
        line = chunk;
      }
    }
  }
  if (line) lines.push(line);
  return lines.join('\n');
}

/**
 * Batch 58: the public wrap seam screens content — wrapping is
 * not screening, and phone/guarantee/injection text previously
 * wrapped verbatim toward the ASS file. Geometry measurement
 * (captionLayoutForFrame / measureRenderGeometry) uses the
 * unchecked wrap so a flagged caption can still be measured;
 * emission is blocked by assertNoSensitiveAssText + this seam.
 */
export function wrapCaptionLines(text: string, maxCharsPerLine: number): string {
  if (text !== null && text !== undefined
    && typeof text !== 'string' && typeof text !== 'number'
    && typeof text !== 'boolean') {
    throw assBlockedError(
      'wrapCaptionLines: text is not plain text — refusing to wrap corrupt input toward ASS emission; the value is never echoed here.',
    );
  }
  if (assTextUnsafe(text)) {
    throw assBlockedError(
      'wrapCaptionLines: text carries a sensitive identifier or guarantee/injection/clearance pattern — ' +
        'refusing to wrap it toward ASS emission; redact it first. The value is never echoed here.',
    );
  }
  return wrapCaptionLinesUnchecked(text, maxCharsPerLine);
}

/** Sound-off reading ceiling enforced in the render path itself. */
export const CAPTION_MAX_CPS = 20;
/** Reserve-band line budget: captions never burn past 2 lines. */
export const CAPTION_MAX_LINES = 2;

export interface PlannedCaptionCue {
  /** Wrapped cue text (\n joins, <= CAPTION_MAX_LINES lines). */
  text: string;
  startOffsetSec: number;
  endOffsetSec: number;
  cps: number;
}

export type CaptionCuePlan =
  | { ok: true; cues: PlannedCaptionCue[]; split: boolean; maxCps: number }
  | { ok: false; reason: string; cps: number };

/**
 * Render-path caption enforcement (20 Dec 2026 panel: truncated
 * fitness captions, sound-off 3; CPS/line checks existed only as
 * pre-checks while the burner shrank type past the band and
 * burned >2-line, >20 CPS text). Plans sequential cues inside
 * the scene window: every cue wraps to <=2 lines at the burned
 * chars/line inside the safe insets, every word of the complete
 * text is carried (split across cues disclosed by the caller,
 * never truncated), and each cue's chars/sec stays <=20 with
 * time allocated proportional to cue length. When the complete
 * text cannot be read at <=20 CPS inside the window the plan
 * refuses with the measured CPS — the render blocks disclosed
 * instead of burning unreadable or cut text.
 */
export function planCaptionCues(params: {
  text: string;
  windowSec: number;
  maxCharsPerLine: number;
  maxCps?: number;
  maxLines?: number;
}): CaptionCuePlan {
  const text = typeof params?.text === 'string'
    ? params.text.replace(/\s+/g, ' ').trim() : '';
  const windowSec = params?.windowSec;
  const maxCps = typeof params?.maxCps === 'number'
    && Number.isFinite(params.maxCps) && params.maxCps > 0
    ? params.maxCps : CAPTION_MAX_CPS;
  const maxLines = Number.isInteger(params?.maxLines)
    && (params.maxLines as number) >= 1 && (params.maxLines as number) <= 4
    ? params.maxLines as number : CAPTION_MAX_LINES;
  if (!text) return { ok: false, reason: 'caption text empty — nothing to burn, never a blank cue passed as captioned', cps: 0 };
  if (typeof windowSec !== 'number' || !Number.isFinite(windowSec) || windowSec <= 0) {
    return { ok: false, reason: 'caption window corrupt/non-positive — CPS unmeasured, render blocked disclosed', cps: 0 };
  }
  const cps = text.length / windowSec;
  if (cps > maxCps) {
    return {
      ok: false,
      cps: Math.round(cps * 10) / 10,
      reason: `complete caption runs ${cps.toFixed(1)} chars/sec in its ${windowSec.toFixed(2)}s window, above the ${maxCps} CPS readable ceiling — shorten the line or hold the scene longer; the render blocks instead of burning unreadable or truncated text`,
    };
  }
  // Greedy word chunks, each wrapping to <= maxLines. A single
  // over-long word hard-wraps inside its cue (characters kept).
  const words = text.split(' ');
  const chunks: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current
      && wrapCaptionLinesUnchecked(candidate, params.maxCharsPerLine).split('\n').length > maxLines) {
      chunks.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  // A lone word wrapping past the band cannot split at a word
  // boundary; refuse rather than shrink below the x-height floor.
  for (const chunk of chunks) {
    const lines = wrapCaptionLinesUnchecked(chunk, params.maxCharsPerLine).split('\n').length;
    if (lines > maxLines) {
      return {
        ok: false,
        cps: Math.round(cps * 10) / 10,
        reason: `a single caption word wraps to ${lines} lines at ${Math.floor(params.maxCharsPerLine)} chars/line, past the ${maxLines}-line reserve band — shorten it; type is never shrunk below the readable floor to fit`,
      };
    }
  }
  const totalChars = chunks.reduce((a, c) => a + c.length, 0) || 1;
  let cursor = 0;
  const cues = chunks.map((chunk, i) => {
    const dur = i === chunks.length - 1
      ? windowSec - cursor
      : windowSec * (chunk.length / totalChars);
    const cue: PlannedCaptionCue = {
      text: wrapCaptionLinesUnchecked(chunk, params.maxCharsPerLine),
      startOffsetSec: Math.round(cursor * 1000) / 1000,
      endOffsetSec: Math.round((cursor + dur) * 1000) / 1000,
      cps: dur > 0 ? Math.round((chunk.length / dur) * 10) / 10 : 0,
    };
    cursor += dur;
    return cue;
  });
  return {
    ok: true,
    cues,
    split: cues.length > 1,
    maxCps: Math.max(...cues.map((c) => c.cps)),
  };
}

export interface RenderGeometryMeasurement {
  /** First-frame text elements for the profile-grid crop band. */
  coverBoxes: Array<{ label: string; y: number; height: number }>;
  /** Scene-1 caption block on the export frame; null = no caption text. */
  captionBox: { x: number; y: number; width: number; height: number } | null;
  source: 'ass_layout';
  /**
   * Batch 20B layout overlap audit: every pair of simultaneously
   * rendered text rects that intersect (proof-lower/hook paper vs
   * the rapid stack; card paper vs caption/subtitle on standard
   * runs). Empty = no measured overlap. This catches the overlap;
   * overlapResolutions says how the renderer sequences around it.
   */
  overlaps: LayoutOverlap[];
  /**
   * Batch 29: the exact simultaneously-rendered text rects the
   * overlap audit ran on (export-frame px), exposed so the pipeline
   * can persist them as raw visual evidence (lib/visualEvidence)
   * and approval can recompute the audit. Layout geometry, not
   * rendered pixels.
   */
  layoutRects: LayoutRect[];
  /** How each overlap is avoided at render time (sequencing). */
  overlapResolutions: string[];
  /** Honest provenance: what is exact and what is estimated. */
  note: string;
}

/** One rapid-run card scene and the stack elements it sequences. */
export interface RapidCardScenePlan {
  sceneIndex: number;
  kind: 'proof_card' | 'hook_card' | 'creator_placeholder';
  paper: LayoutRect;
  suppressTitle: boolean;
  suppressEndCard: boolean;
  suppressSubtitle: boolean;
  overlaps: LayoutOverlap[];
  disclosures: string[];
}

/**
 * Batch 20B: proof-lower / hook-card scenes in a rapid run.
 * Detection mirrors serverRender's resolved scenes (proof marker +
 * plan wins; hook plan only when no proof plan — a scene carrying
 * both plans renders ONE card, never both texts). Paper geometry
 * is the shared proofCardLayout('lower') / hookCardLayout at the
 * layout frame; sequencing suppresses exactly the rapid-stack
 * elements the paper overlaps, for that scene's window only.
 */
export function planRapidCardScenes(params: {
  scenes: ReelRun['scenes'];
  layout: ReturnType<typeof rapidListLayout>;
  frameW: number;
  frameH: number;
}): RapidCardScenePlan[] {
  const { scenes, layout, frameW, frameH } = params;
  const plans: RapidCardScenePlan[] = [];
  scenes.forEach((sc, sceneIndex) => {
    const proofPlan =
      (sc.visualSourceType === 'proof_card' || sc.fallbackRung === 'proof_card') &&
      sc.proofCard?.lines?.length
        ? sc.proofCard
        : undefined;
    const hookPlan = !proofPlan && sc.hookCard?.lines?.length ? sc.hookCard : undefined;
    // Batch 95 (B13 live frame defect): creator-placeholder text on
    // text-card scenes rendered OVER the rapid-list labels (scene 3
    // frame: NEEDS YOUR CLIP text interleaved with labels 1-3).
    // Placeholder scenes now sequence like card scenes: stack
    // elements overlapping the placeholder block hide for that
    // scene's window only. Geometry = shared preview state (same
    // box serverRender's ASS event anchors \an2 at bottomY).
    let placeholderBox: { x: number; y: number; w: number; h: number } | undefined;
    if (!proofPlan && !hookPlan && sc.creatorPlaceholder?.onFrameText) {
      try {
        const ph = creatorPlaceholderPreviewState({
          text: sc.creatorPlaceholder.onFrameText, width: frameW, height: frameH,
        });
        placeholderBox = {
          x: Math.round(ph.centreX - ph.estimatedTextWidthPx / 2),
          y: ph.bottomY - ph.blockHeightPx,
          w: ph.estimatedTextWidthPx, h: ph.blockHeightPx,
        };
      } catch { placeholderBox = undefined; /* withheld/overflow text: no box invented */ }
    }
    if (!proofPlan && !hookPlan && !placeholderBox) return;
    const kind = proofPlan ? ('proof_card' as const)
      : hookPlan ? ('hook_card' as const) : ('creator_placeholder' as const);
    const paperBox = proofPlan
      ? proofCardLayout(frameW, frameH, proofPlan.lines, 'lower').paper
      : hookPlan ? hookCardLayout(frameW, frameH, hookPlan).paper : placeholderBox!;
    const cardLabel =
      kind === 'proof_card'
        ? `scene ${sceneIndex + 1} proof card (lower)`
        : kind === 'hook_card'
          ? `scene ${sceneIndex + 1} hook card`
          : `scene ${sceneIndex + 1} creator placeholder`;
    const paper: LayoutRect = { label: cardLabel, ...paperBox };
    const elements: Array<{ id: string; rect: LayoutRect }> = [
      { id: 'title', rect: { label: 'rapid-list title', x: layout.title.x, y: layout.title.y, w: layout.title.w, h: layout.title.h } },
      { id: 'list', rect: { label: 'rapid-list labels', x: layout.list.x, y: layout.list.y, w: layout.list.w, h: layout.list.h ?? Math.max(0, layout.endCard.y - layout.list.y) } },
      { id: 'endCard', rect: { label: 'rapid-list end card', x: layout.endCard.x, y: layout.endCard.y, w: layout.endCard.w, h: layout.endCard.h } },
    ];
    if (layout.captionZone) {
      elements.push({
        id: 'subtitle',
        rect: { label: 'spoken subtitle zone', x: layout.captionZone.x, y: layout.captionZone.y, w: layout.captionZone.w, h: layout.captionZone.h },
      });
    }
    const seq = planCardSceneSequencing({ cardLabel, cardRect: paper, elements });
    plans.push({
      sceneIndex,
      kind,
      paper,
      suppressTitle: seq.suppressedIds.includes('title'),
      suppressEndCard: seq.suppressedIds.includes('endCard'),
      suppressSubtitle: seq.suppressedIds.includes('subtitle'),
      overlaps: seq.overlaps,
      disclosures: seq.disclosures,
    });
  });
  return plans;
}

/**
 * Batch 18A geometry measurement: cover/caption boxes derived from
 * the SAME layout numbers buildAssSubtitleForRun hands libass
 * (captionLayoutForFrame margins/anchors/font sizes, the MainCap
 * shrink-to-3-lines fit, rapidListLayout zones, hookCardLayout
 * paper) instead of the pipeline's previous "geometry not measured"
 * honest fail. Positions, wrap and font sizes are exact renderer
 * inputs; horizontal text extent uses the layout's own char-width
 * factor (0.55em / 0.60em uppercase) — this is layout geometry, NOT
 * a rendered-pixel measurement, and the note says so wherever the
 * boxes are consumed. Empty caption text yields captionBox null
 * (unknown), never an invented box.
 */
export function measureRenderGeometry(params: {
  run: Pick<ReelRun, 'scenes' | 'rapidList' | 'brandKitSnapshot' | 'karaokeStyle'>;
  brandKit?: BrandKit;
  karaokeStyle?: KaraokeCaptionStyleId;
  playResX?: number;
  playResY?: number;
}): RenderGeometryMeasurement {
  if (!isRec(params) || !isRec(params.run) || !Array.isArray(params.run.scenes)) {
    throw assBlockedError('measureRenderGeometry: run/scenes corrupt — geometry unmeasured, refusing to invent boxes.');
  }
  const playResX = params.playResX ?? ASS_PLAY_RES_X;
  const playResY = params.playResY ?? ASS_PLAY_RES_Y;
  const run = {
    ...params.run,
    scenes: params.run.scenes.map((sc) => ({
      ...sc,
      onScreenCaption: typeof sc?.onScreenCaption === 'string' ? sc.onScreenCaption : '',
      voiceoverLine: typeof sc?.voiceoverLine === 'string' ? sc.voiceoverLine : '',
    })),
  };
  const brandKit = sanitizeBrandKit(
    params.brandKit ?? run.brandKitSnapshot,
    createDefaultBrandKit()
  );
  const spec = KARAOKE_STYLES[
    resolveKaraokeStyle(
      [params.karaokeStyle, run.karaokeStyle],
      brandKit.defaultCaptionStyle
    ).style
  ];
  const layout = captionLayoutForFrame({
    playResX,
    playResY,
    baseFontSizePx: spec.fontSizePx,
    uppercase: spec.uppercase,
    extraMargin: brandKit.safeZonePreset === 'extra_margin_night',
    captionMode: run.rapidList ? 'rapid_list' : 'standard',
  });
  const note =
    'Layout geometry from the exact ASS renderer inputs (margins, anchors, font sizes, wrap, shrink fit); text width via the layout char-width factor — not a rendered-pixel measurement.';
  const coverBoxes: RenderGeometryMeasurement['coverBoxes'] = [];
  const first = run.scenes[0];

  if (run.rapidList) {
    const rl = rapidListLayout({
      config: run.rapidList.config,
      titleText: run.rapidList.titleHook,
      labels: run.rapidList.points.map((p) => p.label),
      handle: run.rapidList.handle,
      endCardCtaText: run.rapidList.points[run.rapidList.points.length - 1]?.label,
      frameW: playResX,
      frameH: playResY,
    });
    coverBoxes.push({ label: 'rapid-list title', y: rl.title.y, height: rl.title.h });
    const firstRow = rl.list.rows[0];
    if (firstRow) {
      coverBoxes.push({ label: 'rapid-list first label', y: firstRow.y, height: firstRow.h });
    }
    const captionZone = rl.captionZone;
    if (captionZone) {
      coverBoxes.push({ label: 'spoken subtitle zone', y: captionZone.y, height: captionZone.h });
    }
    // Batch 20B: card scenes (proof-lower / hook) were invisible to
    // this audit on rapid runs — the early return measured title +
    // first label + subtitle only, so paper-over-stack overlap
    // passed unmeasured. Measure every card paper, audit it against
    // the stack, and record the sequencing resolution the ASS /
    // canvas renderers apply.
    const cardPlans = planRapidCardScenes({
      scenes: run.scenes,
      layout: rl,
      frameW: playResX,
      frameH: playResY,
    });
    for (const plan of cardPlans) {
      if (plan.sceneIndex === 0) {
        coverBoxes.push({ label: plan.paper.label, y: plan.paper.y, height: plan.paper.h });
      }
    }
    return {
      coverBoxes,
      captionBox: captionZone
        ? { x: captionZone.x, y: captionZone.y, width: captionZone.w, height: captionZone.h }
        : null,
      source: 'ass_layout',
      layoutRects: [
        { label: 'rapid-list title', ...rl.title },
        ...(firstRow ? [{ label: 'rapid-list first label', ...firstRow }] : []),
        ...(captionZone ? [{ label: 'spoken subtitle zone', ...captionZone }] : []),
        ...cardPlans
          .filter((plan) => plan.sceneIndex === 0)
          .map((plan) => ({ ...plan.paper })),
      ],
      overlaps: cardPlans.flatMap((plan) => plan.overlaps),
      overlapResolutions: cardPlans.flatMap((plan) => plan.disclosures),
      note,
    };
  }

  // Standard: replicate buildAssSubtitleForRun's MainCap shrink fit
  // so the measured block is the block that renders.
  const charFactor = spec.uppercase ? 0.6 : 0.55;
  const longestLines = () =>
    Math.max(
      0,
      ...run.scenes.map(
        (sc) =>
          wrapCaptionLinesUnchecked((sc.onScreenCaption ?? '').trim(), layout.maxCharsPerLine).split('\n')
            .length,
      ),
    );
  const floorPx = Math.round(layout.fontSizePx * 0.55 * 10) / 10;
  while (longestLines() > CAPTION_MAX_LINES && layout.fontSizePx > floorPx) {
    layout.fontSizePx = Math.max(floorPx, Math.round(layout.fontSizePx * 0.9 * 10) / 10);
    layout.maxCharsPerLine = Math.max(
      12,
      Math.min(44, Math.floor(layout.safeWidthPx / (layout.fontSizePx * charFactor))),
    );
  }

  let captionBox: RenderGeometryMeasurement['captionBox'] = null;
  const captionText = (spec.uppercase
    ? (first?.onScreenCaption ?? '').toUpperCase()
    : first?.onScreenCaption ?? ''
  ).trim();
  if (captionText) {
    const wrapped = wrapCaptionLinesUnchecked(captionText, layout.maxCharsPerLine).split('\n');
    const charWidth = layout.fontSizePx * charFactor;
    const width = Math.min(
      layout.safeWidthPx,
      Math.max(...wrapped.map((line) => line.length)) * charWidth,
    );
    // \an4 anchor: block is vertically centred on captionY; ASS line
    // height ~1.15em matches the backing-band sizing in this module.
    const height = wrapped.length * layout.fontSizePx * 1.15;
    captionBox = {
      x: layout.marginL,
      y: Math.round(layout.captionY - height / 2),
      width: Math.round(width),
      height: Math.round(height),
    };
    coverBoxes.push({ label: 'scene-1 caption', y: captionBox.y, height: captionBox.height });
  }
  if (spec.showSpokenSubtitle && first?.voiceoverLine?.trim()) {
    const subWrapped = wrapCaptionLinesUnchecked(
      first.voiceoverLine.trim(),
      Math.round(layout.maxCharsPerLine * 1.5),
    ).split('\n');
    const subLines = Math.min(3, Math.max(1, subWrapped.length));
    const subHeight = subLines * layout.spokenFontSizePx * 1.15;
    coverBoxes.push({
      label: 'scene-1 spoken subtitle',
      y: Math.round(layout.subtitleY - subHeight / 2),
      height: Math.round(subHeight),
    });
  }
  const hookPlan = (first as { hookCard?: HookCardPlan } | undefined)?.hookCard;
  if (hookPlan) {
    const paper = hookCardLayout(playResX, playResY, hookPlan).paper;
    coverBoxes.push({ label: 'hook card paper', y: paper.y, height: paper.h });
  }
  // Batch 19: first-frame proof paper / creator placeholder /
  // text-card panel are cover elements too — measure them with the
  // same shared layout the renderers use instead of leaving them
  // out of the audit. (Rapid runs return above; their first frame
  // is title + first label + subtitle zone.)
  const proofPlan = (first as { proofCard?: ProofCardPlan } | undefined)?.proofCard;
  if (proofPlan?.lines?.length) {
    const paper = proofCardLayout(playResX, playResY, proofPlan.lines, 'upper').paper;
    coverBoxes.push({ label: 'proof card paper', y: paper.y, height: paper.h });
  }
  const placeholderText = (
    first as { creatorPlaceholder?: { onFrameText?: string } } | undefined
  )?.creatorPlaceholder?.onFrameText;
  if (placeholderText?.trim() && !hookPlan && !proofPlan) {
    const ph = creatorPlaceholderPreviewState({
      text: placeholderText,
      width: playResX,
      height: playResY,
    });
    const blockH = ph.lines.length * ph.lineHeightPx;
    coverBoxes.push({
      label: 'creator placeholder text',
      y: ph.bottomY - blockH,
      height: blockH,
    });
  }
  if (first && isTextCardScene(first)) {
    const panel = textCardLayout(playResX, playResY).panel;
    coverBoxes.push({ label: 'text card panel', y: panel.y, height: panel.h });
  }
  // Batch 20B standard-run overlap audit: first-frame card paper
  // vs caption / spoken subtitle rects (same layout numbers as
  // above). A scene carrying BOTH proof and hook plans renders
  // only the proof card (serverRender precedence), so the hook
  // paper is audited only when it would actually render.
  const auditRects: LayoutRect[] = [];
  if (captionBox) {
    auditRects.push({ label: 'scene-1 caption', x: captionBox.x, y: captionBox.y, w: captionBox.width, h: captionBox.height });
  }
  const subBox = coverBoxes.find((b) => b.label === 'scene-1 spoken subtitle');
  if (subBox) {
    auditRects.push({ label: 'scene-1 spoken subtitle', x: layout.marginL, y: subBox.y, w: layout.safeWidthPx, h: subBox.height });
  }
  if (proofPlan?.lines?.length) {
    const paper = proofCardLayout(playResX, playResY, proofPlan.lines, 'upper').paper;
    auditRects.push({ label: 'proof card paper', ...paper });
  } else if (hookPlan) {
    const paper = hookCardLayout(playResX, playResY, hookPlan).paper;
    auditRects.push({ label: 'hook card paper', ...paper });
  }
  const overlaps = auditLayoutOverlaps(auditRects);
  return {
    coverBoxes,
    captionBox,
    source: 'ass_layout',
    layoutRects: auditRects,
    overlaps,
    overlapResolutions: overlaps.map(
      (o) =>
        `${o.disclosure} No sequencing resolution exists on a standard run yet — ` +
        'this is a measured layout defect to fix, not a pass.',
    ),
    note,
  };
}

/**
 * Converts #RRGGBB hex color into ASS &HAABBGGRR& format.
 * Batch 27: invalid colour/alpha throws instead of silent
 * substitution — hexToAssColor('red') used to become white
 * (&H00FFFFFF&, a possible white-on-white caption) and alpha 'ZZ'
 * passed through into invalid ASS (&HZZFFFFFF&). Brand-kit colours
 * reaching here are already sanitized (sanitizeBrandKit), so a throw
 * means a caller bypassed sanitization and must fix its input.
 */
export function hexToAssColor(hex: string, alphaHex = '00'): string {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    throw assBlockedError(
      'hexToAssColor: colour must be #RRGGBB — refusing to substitute white silently. ' +
        'The value is never echoed here.'
    );
  }
  if (typeof alphaHex !== 'string' || !/^[0-9a-fA-F]{2}$/.test(alphaHex)) {
    throw assBlockedError(
      'hexToAssColor: alpha must be two hex digits — refusing to emit invalid ASS. ' +
        'The value is never echoed here.'
    );
  }
  const clean = hex.trim().slice(1);
  const r = clean.slice(0, 2).toUpperCase();
  const g = clean.slice(2, 4).toUpperCase();
  const b = clean.slice(4, 6).toUpperCase();
  return `&H${alphaHex.toUpperCase()}${b}${g}${r}&`;
}

/** Sane cue ceiling: no reel cue sits beyond 24h (batch 39). */
export const MAX_ASS_TIMESTAMP_SEC = 24 * 3600;

export function formatAssTimestamp(seconds: number): string {
  // Batch 14: never emit "NaN:NaN" timestamps; round once to
  // centiseconds so 59.9996 carries to 1:00.00.
  // Batch 27: NaN/Infinity/negative now throw instead of silently
  // becoming 0:00:00.00 (a cue teleported to t=0 is a render defect
  // discovered after posting). Internal event builders already pass
  // saneDuration/captionWindow-clamped values, so a throw here means
  // corrupt timing reached the renderer and must surface, not hide.
  // Batch 39: absurd finite values throw too — 1e12 previously
  // emitted a 277,777,777-hour cue into the ASS file.
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0
    || seconds > MAX_ASS_TIMESTAMP_SEC) {
    throw assBlockedError(
      `formatAssTimestamp: seconds must be a finite number in [0, ${MAX_ASS_TIMESTAMP_SEC}], got ${String(seconds)}. ` +
        'Refusing to emit a corrupt cue timestamp.'
    );
  }
  const totalCs = Math.round(seconds * 100);
  const hrs = Math.floor(totalCs / 360000);
  const mins = Math.floor((totalCs % 360000) / 6000);
  const secs = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

/** Finite positive duration or 0 — corrupt timing cannot invert events. */
function saneDuration(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Caption window inside a scene, sanitised (batch 14): offset/duration
 * clamped to the scene, NaN/negative treated as absent/zero, end never
 * before start. Shared by ASS events and captionBandWindows so the
 * backing band and the text can never disagree.
 */
function captionWindow(
  sc: { durationSec: number; captionOffsetSec?: number; captionDurationSec?: number },
  sceneStartSec: number,
): { sceneDur: number; startSec: number; endSec: number } {
  const sceneDur = saneDuration(sc.durationSec);
  const rawOffset = sc.captionOffsetSec;
  const offset = typeof rawOffset === 'number' && Number.isFinite(rawOffset)
    ? Math.min(Math.max(0, rawOffset), sceneDur)
    : 0;
  const rawDur = sc.captionDurationSec;
  const capDur = typeof rawDur === 'number' && Number.isFinite(rawDur)
    ? Math.min(Math.max(0, rawDur), sceneDur - offset)
    : sceneDur - offset;
  const startSec = sceneStartSec + offset;
  return { sceneDur, startSec, endSec: startSec + capDur };
}


/**
 * Batch 17B: measured speech windows per scene, earned only by
 * script-vs-heard alignment (never line-count equality). Null entries
 * = timing unknown; captions keep the scene window as a labelled
 * estimate rather than pretending sync.
 */
function measuredSpeechWindows(
  run: Pick<ReelRun, 'scenes' | 'eyesAndEars'>
): Array<{ startSec: number; endSec: number } | null> {
  const lines = run.eyesAndEars?.transcriptLines ?? [];
  if (!lines.length) return run.scenes.map(() => null);
  const diff = diffScriptAgainstHeard({
    scriptLines: run.scenes.map((sc) => sc.voiceoverLine ?? ''),
    transcript: {
      engine: run.eyesAndEars?.sttEngineUsed ?? 'ears transcript',
      segments: lines.map((l) => ({ startSec: l.startSec, endSec: l.endSec, text: l.text })),
    },
  });
  if (!diff.measuredTimings) return run.scenes.map(() => null);
  return diff.measuredTimings.map((t) => ({ startSec: t.startSec, endSec: t.endSec }));
}

/**
 * Caption window anchored to measured speech: a directed pause before
 * the line delays the caption cue to when speech actually starts
 * (clamped inside the scene; straddling speech is L1's failure to
 * report, not something render hides by crossing the cut). Explicit
 * timeline-editor caption timing always wins over anchoring.
 */
function anchoredCaptionWindow(
  sc: { durationSec: number; captionOffsetSec?: number; captionDurationSec?: number },
  sceneStartSec: number,
  speech: { startSec: number; endSec: number } | null
): { sceneDur: number; startSec: number; endSec: number } {
  const base = captionWindow(sc, sceneStartSec);
  if (
    !speech ||
    !Number.isFinite(speech.startSec) ||
    !Number.isFinite(speech.endSec) ||
    sc.captionOffsetSec !== undefined ||
    sc.captionDurationSec !== undefined
  ) {
    // Corrupt speech timing falls back to the scene window (batch 27:
    // NaN speech previously produced a NaN window that
    // formatAssTimestamp silently rendered at 0:00:00.00).
    return base;
  }
  const sceneEndSec = sceneStartSec + base.sceneDur;
  const startSec = Math.min(Math.max(sceneStartSec, speech.startSec), sceneEndSec);
  const endSec = Math.max(startSec, Math.min(sceneEndSec, speech.endSec));
  // Speech entirely outside the scene: keep the scene window (L1
  // reports the straddle); an empty caption event helps nobody.
  if (endSec <= startSec) return base;
  return { sceneDur: base.sceneDur, startSec, endSec };
}

/**
 * Ears transcript restricted to the scene's measured speech window.
 * Batch 18A: word marks are filtered to the scene/speech window —
 * whole-run marks handed to every scene let a caption align to the
 * same words spoken in a LATER scene, producing karaoke cues
 * outside the caption event. Persisted marks
 * (run.eyesAndEars.wordMarks, sanitized) are the fallback when the
 * caller passes none, so a re-render after save/load keeps word
 * alignment. Marks outside the window are excluded, never clamped
 * into the scene (a straddle is L1's failure to report).
 */
function sceneEarsTranscript(
  run: Pick<ReelRun, 'eyesAndEars'>,
  speech: { startSec: number; endSec: number } | null,
  wordMarks?: EarsWordMark[],
  sceneWindow?: { startSec: number; endSec: number }
): EarsTranscript | null {
  const marks = sanitizeEarsWordMarks(wordMarks ?? run.eyesAndEars?.wordMarks);
  const window = speech ?? sceneWindow ?? null;
  if (marks?.length && window) {
    const inWindow = marks.filter(
      (m) => m.endSec > window.startSec - 0.05 && m.startSec < window.endSec + 0.05
    );
    if (inWindow.length) return { engine: 'word marks', words: inWindow };
    // No marks in this scene: fall through to segment marks rather
    // than aligning to another scene's words.
  } else if (marks?.length && !window) {
    return { engine: 'word marks', words: marks };
  }
  if (!speech) return null;
  const segments = (run.eyesAndEars?.transcriptLines ?? [])
    .filter((l) => l.endSec > speech.startSec - 0.05 && l.startSec < speech.endSec + 0.05)
    .map((l) => ({ startSec: l.startSec, endSec: l.endSec, text: l.text }));
  return segments.length
    ? { engine: run.eyesAndEars?.sttEngineUsed ?? 'ears transcript', segments }
    : null;
}


/**
 * ASS karaoke durations from aligned word timings (batch 17B): each
 * word's \k span runs until the NEXT word starts, so a directed
 * pause between words is a real highlight gap instead of collapsing
 * (contiguous estimated spread is unchanged). Lead-in before the
 * first aligned word becomes an empty \k delay syllable.
 */
function karaokeSpans(
  timed: Array<{ startSec: number; endSec: number }>,
  eventStartSec: number,
  kScale: number
): { leadTag: string; durationsCs: number[] } {
  const leadCs = timed.length
    ? Math.max(0, Math.round((timed[0].startSec - eventStartSec) * 100 * kScale))
    : 0;
  return {
    leadTag: leadCs > 0 ? `{\\k${leadCs}}` : '',
    durationsCs: timed.map((tw, i) => {
      const until = i + 1 < timed.length ? timed[i + 1].startSec : tw.endSec;
      return Math.max(1, Math.round(Math.max(0.01, until - tw.startSec) * 100 * kScale));
    }),
  };
}

export function escapeAssText(text: string): string {
  // Batch 39: bidi-override/isolate, invisible-format and control
  // characters are stripped before they reach an ASS dialogue line
  // (U+202E could visually reorder/spoof burned captions; raw
  // controls corrupt the file). ZWNJ/ZWJ (U+200C/U+200D) are kept:
  // Indic/Arabic caption shaping legitimately needs them. Tab and
  // line/paragraph separators become space / ASS line break.
  if (typeof text !== 'string') {
    throw assBlockedError(`escapeAssText: text must be a string, got ${typeof text}.`);
  }
  if (assTextUnsafe(text)) {
    throw assBlockedError(
      'escapeAssText: text carries a sensitive identifier or guarantee/injection/clearance pattern — ' +
        'escaping is not screening; redact it first. The value is never echoed here.',
    );
  }
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '')
    .replace(/[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/gu, '')
    .replace(/\t/g, ' ')
    .replace(/[\u2028\u2029]/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\r?\n/g, '\\N');
}

function mapFontForAssContainer(fontFamily: BrandKit['fontFamily']): string {
  switch (fontFamily) {
    case 'JetBrains Mono':
      return 'JetBrains Mono';
    case 'Georgia':
      return 'Liberation Serif';
    case 'Space Grotesk':
    case 'Inter':
    default:
      return 'DejaVu Sans';
  }
}


export interface CaptionBandWindow { startSec: number; endSec: number; sceneNumber: number; text: string }

/**
 * Batch 7 caption-band timing: exact windows where caption text the band
 * backs is on screen. Mirrors buildAssSubtitleForRun event timing
 * (captionOffsetSec/captionDurationSec inside cumulative scene windows).
 * Rapid list: spoken subtitle only. Standard: MainCap caption.
 * Empty text produces no window, so the band can never float empty.
 */
function captionBandWindowsInner(params: {
  run: Pick<ReelRun, 'rapidList' | 'scenes' | 'karaokeStyle' | 'brandKitSnapshot' | 'eyesAndEars'>;
  karaokeStyle?: KaraokeCaptionStyleId;
  brandKit?: BrandKit;
}): CaptionBandWindow[] {
  if (!isRec(params) || !isRec(params.run) || !Array.isArray(params.run.scenes)) return [];
  assertNoSensitiveAssText(params.run as ReelRun, 'captionBandWindows');
  const brandKit = sanitizeBrandKit(params.brandKit ?? params.run.brandKitSnapshot, createDefaultBrandKit());
  const spec = KARAOKE_STYLES[
    resolveKaraokeStyle(
      [params.karaokeStyle, params.run.karaokeStyle],
      brandKit.defaultCaptionStyle
    ).style
  ];
  const windows: CaptionBandWindow[] = [];
  const speechWindows = measuredSpeechWindows(params.run);
  // Batch 20B: on a rapid proof-lower scene the spoken subtitle is
  // sequenced out (its zone sits on the proof paper), so the band
  // that backs it must not float over the paper either.
  const suppressedSubtitleScenes = new Set<number>();
  if (params.run.rapidList && Array.isArray(params.run.rapidList.points) && params.run.rapidList.points.length > 0) {
    const rl = params.run.rapidList;
    const geo = rapidListLayout({
      config: rl.config,
      titleText: rl.titleHook,
      labels: rl.points.map((pt) => pt.label),
      handle: rl.handle,
      endCardCtaText: rl.points[rl.points.length - 1]?.label,
    });
    for (const plan of planRapidCardScenes({
      scenes: params.run.scenes,
      layout: geo,
      frameW: geo.frameW,
      frameH: geo.frameH,
    })) {
      if (plan.suppressSubtitle) suppressedSubtitleScenes.add(plan.sceneIndex);
    }
  }
  let cursor = 0;
  params.run.scenes.forEach((sc, idx) => {
    const sceneStart = cursor;
    const { sceneDur, startSec, endSec } = anchoredCaptionWindow(sc, sceneStart, speechWindows[idx]);
    cursor += sceneDur;
    const text = params.run.rapidList
      ? (spec.showSpokenSubtitle && typeof sc.voiceoverLine === 'string'
          ? sc.voiceoverLine.trim()
          : '')
      : typeof sc.onScreenCaption === 'string'
        ? sc.onScreenCaption.trim()
        : '';
    if (!text || suppressedSubtitleScenes.has(idx)) return;
    if (endSec > startSec) windows.push({ startSec: Math.round(startSec*1000)/1000, endSec: Math.round(endSec*1000)/1000, sceneNumber: sc.sceneNumber ?? idx+1, text });
  });
  return windows;
}

/**
 * Batch 100: getter-safe seam — a throwing getter on the run
 * degrades to no band windows (corrupt input, like null params),
 * never a throw echoing the getter's message. This module's own
 * sensitive-text block still throws generic, never echoed.
 */
export function captionBandWindows(
  params: Parameters<typeof captionBandWindowsInner>[0],
): CaptionBandWindow[] {
  try {
    return captionBandWindowsInner(params);
  } catch (err) {
    if (isAssBlockedError(err)) throw err;
    return [];
  }
}

/**
 * Builds a complete ASS subtitle script that renders all 18 Knowledge Book
 * caption animations natively via libass during server FFmpeg .webm export.
 */
function buildAssSubtitleForRunInner(params: {
  run: ReelRun;
  karaokeStyle?: KaraokeCaptionStyleId;
  captionAnimationOverride?: CaptionAnimationStyleId;
  brandKit?: BrandKit;
  totalDurationSec?: number;
  /** Word-level ears marks when available; karaoke follows them exactly (batch 17B). */
  wordMarks?: EarsWordMark[];
  /** Export frame size (preset). Default 1080x1920. */
  playResX?: number;
  playResY?: number;
}): string {
  // Null/corrupt params degrade to no ASS at all (never a throw,
  // never a partial file); sensitive text and unbounded scenes
  // block by named throw before any event is built.
  if (!isRec(params) || !isRec(params.run) || !Array.isArray(params.run.scenes)) {
    return '';
  }
  if (params.run.scenes.length > MAX_ASS_SCENES) {
    throw assBlockedError(
      `buildAssSubtitleForRun: ${params.run.scenes.length} scenes over the ${MAX_ASS_SCENES}-scene bound — ASS emission blocked, captions never silently truncated.`
    );
  }
  params.run.scenes.forEach((sc, i) => {
    if (!isRec(sc)) {
      throw assBlockedError(
        `buildAssSubtitleForRun: scene ${i + 1} is not an object — ASS emission blocked, never invented.`
      );
    }
  });
  assertNoSensitiveAssText(params.run);
  const playResX = params.playResX ?? ASS_PLAY_RES_X;
  const playResY = params.playResY ?? ASS_PLAY_RES_Y;
  const run: ReelRun = {
    ...params.run,
    title: typeof params.run.title === 'string' ? params.run.title : '',
    scenes: params.run.scenes.map((sc) => ({
      ...sc,
      onScreenCaption: typeof sc.onScreenCaption === 'string' ? sc.onScreenCaption : '',
      voiceoverLine: typeof sc.voiceoverLine === 'string' ? sc.voiceoverLine : '',
    })),
  };
  const wordMarks = Array.isArray(params.wordMarks)
    ? params.wordMarks.slice(0, MAX_ASS_WORD_MARKS)
    : undefined;
  const brandKit = sanitizeBrandKit(
    params.brandKit ?? run.brandKitSnapshot,
    createDefaultBrandKit()
  );
  const karaoke = resolveKaraokeStyle(
    [params.karaokeStyle, run.karaokeStyle],
    brandKit.defaultCaptionStyle
  );
  const effectiveKaraoke = karaoke.style;
  const assNotes: string[] = [...karaoke.notes];
  const spec = KARAOKE_STYLES[effectiveKaraoke];
  const fontName = mapFontForAssContainer(brandKit.fontFamily);

  const layout = captionLayoutForFrame({
    playResX,
    playResY,
    baseFontSizePx: spec.fontSizePx,
    uppercase: spec.uppercase,
    extraMargin: brandKit.safeZonePreset === 'extra_margin_night',
    captionMode: run.rapidList ? 'rapid_list' : 'standard',
  });
  // Recompute the rapid-list layout at render time from the stored
  // config/title/labels/handle: records stored before the batch-3
  // geometry fix carry an end card clamped over the last labels, and
  // re-deriving renders them with disjoint reserved zones without
  // mutating the stored run (same precedent as the title re-fit).
  // For current records the recompute is deterministic and identical
  // to the stored layout.
  const rlCtaPoint = run.rapidList?.points[run.rapidList.points.length - 1];
  const rlLayout = run.rapidList
    ? rapidListLayout({
        config: run.rapidList.config,
        titleText: run.rapidList.titleHook,
        labels: run.rapidList.points.map((p) => p.label),
        handle: run.rapidList.handle,
        endCardCtaText: rlCtaPoint?.label,
      })
    : null;
  // Batch 20B card-scene sequencing (proof-lower / hook paper vs
  // rapid stack): computed once from the same recomputed layout;
  // subtitle/title/label/end events below subtract card windows
  // for exactly the elements the paper overlaps.
  const rlCardPlans = rlLayout
    ? planRapidCardScenes({
        scenes: run.scenes,
        layout: rlLayout,
        frameW: rlLayout.frameW,
        frameH: rlLayout.frameH,
      })
    : [];
  const rlCardPlanByScene = new Map(rlCardPlans.map((plan) => [plan.sceneIndex, plan]));
  const rlTitleFit = rlLayout
    ? fitRapidListTitle({
        text: rlLayout.title.text ?? run.rapidList!.titleHook,
        widthPx: rlLayout.title.w,
        preferredFontPx: rlLayout.title.fontPx,
      })
    : null;
  const rlEndHeadFit = run.rapidList && rlLayout
    ? fitRapidListEndCardText({
        text: run.rapidList.handle,
        widthPx: rlLayout.endCard.w,
        preferredFontPx: rlLayout.endCard.headingFontPx,
        // Floor matches the layout's reservation; the old 48px default
        // would bump a layout-fitted 44px heading back up into the list.
        minFontPx: Math.min(RAPID_LIST_MIN_END_CARD_FONT_PX, rlLayout.endCard.headingFontPx),
      })
    : null;
  const rlEndCtaFit = run.rapidList && rlLayout && rlCtaPoint?.kind === 'cta'
    ? fitRapidListEndCardText({
        text: rlCtaPoint.label,
        widthPx: rlLayout.endCard.w,
        preferredFontPx: rlLayout.endCard.ctaFontPx,
        minFontPx: Math.min(RAPID_LIST_MIN_END_CARD_FONT_PX, rlLayout.endCard.ctaFontPx),
      })
    : null;
  // Batch 14 safe-zone fit, tightened 20 Dec panel: a long caption
  // wraps past the 2-line reserve band at the style size and grows
  // out of the caption zone. Shrink the MainCap type (and widen
  // chars/line to match) until the longest caption fits the
  // 2-line band, floor 55% of the style size; a caption still past
  // the band at the floor blocks below disclosed. Rapid-list has
  // no MainCap.
  if (!run.rapidList) {
    const charFactor = spec.uppercase ? 0.6 : 0.55;
    const longestLines = () =>
      Math.max(
        0,
        ...run.scenes.map(
          (sc) =>
            wrapCaptionLines(
              (spec.uppercase ? sc.onScreenCaption : sc.onScreenCaption).trim(),
              layout.maxCharsPerLine,
            ).split('\n').length,
        ),
      );
    const floorPx = Math.round(layout.fontSizePx * 0.55 * 10) / 10;
    while (longestLines() > CAPTION_MAX_LINES && layout.fontSizePx > floorPx) {
      layout.fontSizePx = Math.max(floorPx, Math.round(layout.fontSizePx * 0.9 * 10) / 10);
      layout.maxCharsPerLine = Math.max(
        12,
        Math.min(44, Math.floor(layout.safeWidthPx / (layout.fontSizePx * charFactor))),
      );
    }
  }
  const scale = layout.scale;
  const marginX = layout.marginL;
  const primaryCol = hexToAssColor(brandKit.textHex || '#FFFFFF', '00');
  const accentCol = hexToAssColor(brandKit.accentHex || '#4F46E5', '00');
  const darkBgCol = hexToAssColor(brandKit.backgroundHex || '#0D0D0D', '44');
  const outlineCol = '&H00000000&';
  const backShadowCol = '&H90000000&';

  const headerLines = [
    '[Script Info]',
    `Title: ${escapeAssText(run.title || 'ProofCut Export')}`,
    'ScriptType: v4.00+',
    `PlayResX: ${playResX}`,
    `PlayResY: ${playResY}`,
    'WrapStyle: 1',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: MainCap,${fontName},${layout.fontSizePx},${primaryCol},${accentCol},${outlineCol},${backShadowCol},-1,0,0,0,100,100,0,0,1,${2.2 * scale},${1.2 * scale},4,${marginX},${layout.marginR},0,1`,
    `Style: AccentBox,${fontName},${layout.fontSizePx},${primaryCol},${accentCol},${darkBgCol},${darkBgCol},-1,0,0,0,100,100,0,0,3,${8 * scale},0,4,${marginX},${layout.marginR},0,1`,
    `Style: SpokenSub,${fontName},${layout.spokenFontSizePx},&H00E5E5E5&,&H00E5E5E5&,&H00000000&,&H80000000&,0,0,0,0,100,100,0,0,1,${1.6 * scale},${1.0 * scale},4,${marginX},${layout.marginR},0,1`,
    `Style: VectorLayer,DejaVu Sans,${layout.spokenFontSizePx},${accentCol},${accentCol},${accentCol},&HFF000000&,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1`,
    // Rapid Numbered List text layer: sizes from the run's type scale
    // (base × ratio^level, stored on the record at generation time),
    // scaled from the 1080-wide layout canvas to this export frame.
    ...(run.rapidList
      ? (() => {
          const rl = rlLayout ?? run.rapidList.layout;
          const k = playResX / rl.frameW;
          const px = (n: number) => Math.round(n * k * 10) / 10;
          return [
            `Style: RLTitle,${fontName},${px(rlTitleFit?.fontPx ?? rl.title.fontPx)},${primaryCol},${accentCol},${outlineCol},${backShadowCol},-1,0,0,0,100,100,0,0,1,${2.2 * scale},${1.2 * scale},7,0,0,0,1`,
            `Style: RLLabel,${fontName},${px(rl.list.labelFontPx)},${primaryCol},${accentCol},${outlineCol},${backShadowCol},-1,0,0,0,100,100,0,0,1,${2 * scale},${1 * scale},7,0,0,0,1`,
            `Style: RLEndHead,${fontName},${px(rlEndHeadFit?.fontPx ?? rl.endCard.headingFontPx)},${primaryCol},${accentCol},${outlineCol},${backShadowCol},-1,0,0,0,100,100,0,0,1,${2.2 * scale},${1.2 * scale},5,0,0,0,1`,
            `Style: RLEndCta,${fontName},${px(rlEndCtaFit?.fontPx ?? rl.endCard.ctaFontPx)},${accentCol},${accentCol},${outlineCol},${backShadowCol},-1,0,0,0,100,100,0,0,1,${2 * scale},${1 * scale},5,0,0,0,1`,
          ];
        })()
      : []),
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events: string[] = [];
  const speechWindows = measuredSpeechWindows(run);
  let cursor = 0;

  // 20 Dec panel render-path enforcement: the spoken subtitle is
  // planned as sequential cues at the BURNED font's chars/line
  // (safe insets via layout margins), each <=2 lines in the
  // reserve band and <=20 CPS, carrying the complete spoken text
  // split across cues disclosed in an ASS comment. A line that
  // cannot be read in its window blocks the render disclosed —
  // type is never shrunk past the band and text never truncated.
  const spokenCharsPerLine = Math.max(
    8,
    Math.min(44, Math.floor(layout.safeWidthPx / (layout.spokenFontSizePx * 0.55))),
  );
  const emitSpokenSubtitle = (
    sceneIdx: number,
    text: string,
    startSec: number,
    endSec: number,
    x: number,
  ): void => {
    const plan = planCaptionCues({
      text,
      windowSec: endSec - startSec,
      maxCharsPerLine: spokenCharsPerLine,
    });
    if (!plan.ok) {
      throw assBlockedError(
        `buildAssSubtitleForRun: scene ${sceneIdx + 1} spoken caption blocked — ${plan.reason}.`,
      );
    }
    if (plan.split) {
      assNotes.push(
        `scene ${sceneIdx + 1} spoken caption split across ${plan.cues.length} cues disclosed (complete text carried, each <=${CAPTION_MAX_LINES} lines in the reserve band, max ${plan.maxCps} CPS <= ${CAPTION_MAX_CPS})`,
      );
    }
    for (const cue of plan.cues) {
      events.push(
        `Dialogue: 3,${formatAssTimestamp(startSec + cue.startOffsetSec)},${formatAssTimestamp(startSec + cue.endOffsetSec)},SpokenSub,,0,0,0,,{\\an4\\pos(${x},${layout.subtitleY})\\fad(90,90)}${escapeAssText(cue.text)}`
      );
    }
  };

  for (let sIdx = 0; sIdx < run.scenes.length; sIdx++) {
    const sc = run.scenes[sIdx];
    const sceneStartSec = cursor;
    // Timeline-editor caption timing: caption may start late / end early
    // inside its scene. Absent timing = whole scene. Sanitised so corrupt
    // offset/duration can never invert or NaN an event (batch 14).
    const { sceneDur, startSec, endSec } = anchoredCaptionWindow(sc, sceneStartSec, speechWindows[sIdx]);
    cursor = sceneStartSec + sceneDur;
    const captionWindowSec = Math.max(0, endSec - startSec);

    // Rapid Numbered List: the accumulating numbered labels (emitted after
    // the loop) replace the per-scene caption headline. The spoken
    // subtitle, when the karaoke style shows one, still renders.
    if (run.rapidList) {
      if (
        spec.showSpokenSubtitle && sc.voiceoverLine?.trim() && endSec > startSec &&
        !rlCardPlanByScene.get(sIdx)?.suppressSubtitle
      ) {
        // Below the list/end-card zone so it never overlaps a label
        // row; layout.subtitleY is the batch-19 subtitle-zone
        // position the backing band centres on. Cue planning
        // enforces the 2-line band + CPS ceiling (above).
        emitSpokenSubtitle(sIdx, sc.voiceoverLine.trim(), startSec, endSec, marginX);
      }
      continue;
    }

    // Unknown animation (override/scene/default) is named in an
    // ASS comment and never rendered; the theme default renders.
    const animCandidates: Array<[string, unknown]> = [
      ['captionAnimationOverride', params.captionAnimationOverride],
      [`scene ${sIdx + 1} captionAnimation`, sc.captionAnimation],
      ['captionAnimationDefault', run.captionAnimationDefault],
    ];
    let anim: CaptionAnimationStyleId | undefined;
    for (const [label, candidate] of animCandidates) {
      if (candidate === undefined || candidate === null) continue;
      if ((CAPTION_ANIMATION_IDS as readonly unknown[]).includes(candidate)) {
        anim = candidate as CaptionAnimationStyleId;
        break;
      }
      assNotes.push(
        assTextUnsafe(candidate)
          ? `${label} (withheld) unknown — garbage not rendered, theme default used`
          : `${label} "${String(candidate).replace(/[^\w -]/g, '?').slice(0, 40)}" unknown — garbage not rendered, theme default used`
      );
    }
    anim ??= getDefaultCaptionAnimationForTheme({
      karaokeStyle: effectiveKaraoke,
      sceneCaption: sc.onScreenCaption,
      sceneIndex: sIdx,
    });

    let rawText = (spec.uppercase ? sc.onScreenCaption.toUpperCase() : sc.onScreenCaption).trim();
    // 20 Dec panel: a headline truncating its spoken line
    // ("Stop the knee" / cave) never burns as-is. The render
    // repairs it to the complete spoken phrase, disclosed in an
    // ASS comment — complete caption, not a cut phrase.
    if (rawText && sc.voiceoverLine?.trim()
      && captionTruncatesSpokenMeaning(sc.onScreenCaption, sc.voiceoverLine)) {
      const complete = sc.voiceoverLine.trim().replace(/[.!?]+$/, '');
      assNotes.push(
        `scene ${sIdx + 1} headline truncated its spoken line; repaired in render to the complete spoken phrase disclosed (no cut caption burned)`,
      );
      rawText = spec.uppercase ? complete.toUpperCase() : complete;
    }
    if (!rawText || endSec <= startSec) {
      // No empty/inverted MainCap dialogue (batch 14); the spoken
      // subtitle below still renders when the window is valid.
      if (spec.showSpokenSubtitle && sc.voiceoverLine?.trim() && endSec > startSec) {
        emitSpokenSubtitle(sIdx, sc.voiceoverLine.trim(), startSec, endSec, marginX);
      }
      continue;
    }
    // Render-path CPS/line enforcement for the headline itself:
    // complete text at <=20 CPS inside the caption window, <=2
    // lines in the reserve band. A headline needing more room
    // splits across sequential MainCap cues disclosed (animation
    // yields to readability); one that cannot be read in its
    // window blocks the render disclosed, never truncated.
    const headlinePlan = planCaptionCues({
      text: rawText,
      windowSec: captionWindowSec,
      maxCharsPerLine: layout.maxCharsPerLine,
    });
    if (!headlinePlan.ok) {
      throw assBlockedError(
        `buildAssSubtitleForRun: scene ${sIdx + 1} headline caption blocked — ${headlinePlan.reason}.`,
      );
    }
    if (headlinePlan.split) {
      assNotes.push(
        `scene ${sIdx + 1} headline split across ${headlinePlan.cues.length} cues disclosed (complete text carried, each <=${CAPTION_MAX_LINES} lines in the reserve band, max ${headlinePlan.maxCps} CPS <= ${CAPTION_MAX_CPS}; caption animation yields to the split)`,
      );
      for (const cue of headlinePlan.cues) {
        events.push(
          `Dialogue: 2,${formatAssTimestamp(startSec + cue.startOffsetSec)},${formatAssTimestamp(startSec + cue.endOffsetSec)},MainCap,,0,0,0,,{\\an4\\pos(${marginX},${layout.captionY})}${escapeAssText(cue.text)}`
        );
      }
      if (spec.showSpokenSubtitle && sc.voiceoverLine?.trim()) {
        emitSpokenSubtitle(sIdx, sc.voiceoverLine.trim(), startSec, endSec, marginX);
      }
      continue;
    }
    // Reflow: wrap to this frame's safe width (ASS \N via escapeAssText).
    const displayText = wrapCaptionLines(rawText, layout.maxCharsPerLine);
    const joinTokensWrapped = (tokens: string[], plainWords: string[]): string => {
      let out = '';
      let lineLen = 0;
      tokens.forEach((token, i) => {
        const plain = plainWords[i] ?? '';
        // Over-long word token: break it across lines inside the token
        // (tags stay on the first chunk) instead of overflowing.
        if (plain.length > layout.maxCharsPerLine) {
          const chunked = plain
            .match(new RegExp(`.{1,${layout.maxCharsPerLine}}`, 'g'))!
            .join('\\N');
          const broken = token.includes(plain) ? token.replace(plain, chunked) : chunked;
          if (lineLen > 0) out += '\\N';
          out += broken;
          lineLen = plain.length % layout.maxCharsPerLine || layout.maxCharsPerLine;
          return;
        }
        const wlen = plain.length;
        if (lineLen > 0 && lineLen + 1 + wlen > layout.maxCharsPerLine) {
          out += '\\N';
          lineLen = 0;
        } else if (lineLen > 0) {
          out += ' ';
          lineLen += 1;
        }
        out += token;
        lineLen += wlen;
      });
      return out;
    };
    const cx = marginX;
    const cy = layout.captionY;
    // Batch 20B transient containment: animation offsets (glitch
    // ghosts at cx-8, extrude layers at cx+10, 103-112% pop scale,
    // text_mask 105%, rise/slide, arc rotation, outline/box
    // borders) crossed the safe insets even though the resting
    // caption sits inside them. Every offset/scaled event carries
    // an absolute \clip to the safe box (x 120..888, y 480..1248
    // vertical) so no frame of the animation renders outside it;
    // the resting text is untouched.
    const tClipBox = transientCaptionClipBox({
      frameW: playResX,
      frameH: playResY,
      marginL: layout.marginL,
      marginR: layout.marginR,
      vertical: layout.aspect === 'vertical',
    });
    if (!tClipBox) throw assBlockedError('caption clip geometry unmeasured: corrupt frame/margins, refusing to emit ASS with an unknown clip box');
    const tClip = `\\clip(${tClipBox.x1},${tClipBox.y1},${tClipBox.x2},${tClipBox.y2})`;
    const tStart = formatAssTimestamp(startSec);
    const tEnd = formatAssTimestamp(endSec);

    if (anim === 'typewriter' || anim === 'scramble_decode' || anim === 'split_flap' || anim === 'number_count_up' || anim === 'rotating_word') {
      // number_count_up shows the supplied figure verbatim (batch
      // 47A): one held event, no invented intermediate figures.
      const steps = anim === 'number_count_up' ? 1 : anim === 'rotating_word' ? 4 : Math.min(12, Math.max(5, rawText.length));
      // Steps span the CAPTION window: basing them on scene duration
      // left short-window captions stuck mid-reveal ("MANAGEM") when
      // the window closed before the final full-text step (batch 14).
      const stepDur = Math.max(0.02, (captionWindowSec * 0.72) / steps);
      for (let k = 0; k < steps; k++) {
        const subStart = startSec + k * stepDur;
        const subEnd = k === steps - 1 ? endSec : startSec + (k + 1) * stepDur;
        if (subStart >= endSec) break;
        const ratio = k === steps - 1 ? 1 : (k + 1) / steps;
        const tr = transformTextForAnimation({
          animation: anim,
          text: rawText,
          sceneProgress: ratio,
        });
        const monoTag = anim === 'split_flap' || anim === 'scramble_decode' ? '\\fnJetBrains Mono' : '';
        const boxStyle = anim === 'split_flap' ? 'AccentBox' : 'MainCap';
        events.push(
          `Dialogue: 2,${formatAssTimestamp(subStart)},${formatAssTimestamp(Math.min(endSec, subEnd))},${boxStyle},,0,0,0,,{\\an4\\pos(${cx},${cy})${anim === 'split_flap' ? tClip : ''}${monoTag}}${escapeAssText(wrapCaptionLines(tr.displayText, layout.maxCharsPerLine))}`
        );
      }
    } else if (anim === 'rgb_glitch') {
      const glitchEnd = Math.min(endSec, startSec + Math.min(0.32, captionWindowSec * 0.3));
      const gEndStr = formatAssTimestamp(glitchEnd);
      events.push(
        `Dialogue: 1,${tStart},${gEndStr},MainCap,,0,0,0,,{\\an4\\pos(${cx - 4 * scale},${cy - 2 * scale})${tClip}\\c&H003333FF&\\1a&H33&}${escapeAssText(displayText)}`
      );
      events.push(
        `Dialogue: 1,${tStart},${gEndStr},MainCap,,0,0,0,,{\\an4\\pos(${cx + 4 * scale},${cy + 2 * scale})${tClip}\\c&H00FFFF33&\\1a&H33&}${escapeAssText(displayText)}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})${tClip}\\t(0,140,\\fscx103\\fscy103)\\t(140,260,\\fscx100\\fscy100)}${escapeAssText(displayText)}`
      );
    } else if (anim === '3d_extrude') {
      events.push(
        `Dialogue: 1,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx + 5 * scale},${cy + 5 * scale})${tClip}\\c${accentCol}\\3c${accentCol}}${escapeAssText(displayText)}`
      );
      events.push(
        `Dialogue: 1,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx + 2 * scale},${cy + 2 * scale})${tClip}\\c&H00181818&}${escapeAssText(displayText)}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})${tClip}\\t(0,180,\\fscx106\\fscy106)\\t(180,320,\\fscx100\\fscy100)}${escapeAssText(displayText)}`
      );
    } else if (anim === 'outline_to_fill') {
      const fillMs = Math.round(Math.min(600, captionWindowSec * 360));
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})${tClip}\\bord3\\3c${accentCol}\\1a&HEE&\\t(80,${fillMs},\\1a&H00&\\3c&H000000&\\bord2)}${escapeAssText(displayText)}`
      );
    } else if (anim === 'mask_rise' || anim === 'scroll_reveal') {
      const clipTop = Math.max(cy - 90 * scale, tClipBox.y1);
      const clipBot = Math.min(cy + 90 * scale, tClipBox.y2);
      const durMs = Math.round(Math.min(380, captionWindowSec * 280));
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\move(${cx},${cy + 28 * scale},${cx},${cy},0,${durMs})\\clip(${tClipBox.x1},${clipTop},${tClipBox.x2},${clipBot})\\fad(120,0)}${escapeAssText(displayText)}`
      );
    } else if (anim === 'marker_highlight') {
      const barW = Math.min(layout.safeWidthPx, Math.min(390, Math.max(160, rawText.length * 14)) * scale);
      const barH = Math.round(spec.lineHeightPx * scale * 1.15);
      const yTop = cy - Math.round(barH / 2);
      const barEndX = cx + barW;
      events.push(
        `Dialogue: 1,${tStart},${tEnd},VectorLayer,,0,0,0,,{\\pos(0,0)\\c${accentCol}\\1a&H28&\\clip(${cx},${yTop},${barEndX},${yTop + barH})\\p1}m ${cx} ${yTop} l ${barEndX} ${yTop} ${barEndX} ${yTop + barH} ${cx} ${yTop + barH}{\\p0}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\c&H00101010&\\bord0\\shad0}${escapeAssText(displayText)}`
      );
    } else if (anim === 'squiggle_underline') {
      const lineW = Math.min(layout.safeWidthPx, Math.min(380, Math.max(120, rawText.length * 13)) * scale);
      const baseY = cy + Math.round(spec.lineHeightPx * scale * 0.62);
      const segs: string[] = [`m ${cx} ${baseY}`];
      for (let x = cx + 10 * scale; x <= cx + lineW; x += 10 * scale) {
        const dy = ((x - cx) / (10 * scale)) % 2 === 1 ? -4 * scale : 4 * scale;
        segs.push(`l ${x} ${baseY + dy}`);
      }
      events.push(
        `Dialogue: 1,${tStart},${tEnd},VectorLayer,,0,0,0,,{\\pos(0,0)\\bord2.4\\3c${accentCol}\\1a&HFF&\\p1}${segs.join(' ')}{\\p0}`
      );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})}${escapeAssText(displayText)}`
      );
    } else if (anim === 'text_on_a_path') {
      const words = rawText.split(/\s+/).filter(Boolean);
      const charPx = layout.fontSizePx * (spec.uppercase ? 0.6 : 0.55);
      const lastWordPx = (words[words.length - 1]?.length ?? 0) * charPx;
      const stepX = words.length > 1
        ? Math.max(0, Math.min(92 * scale, Math.floor((layout.safeWidthPx - lastWordPx) / (words.length - 1))))
        : 0;
      words.forEach((w, wIdx) => {
        const frac = words.length > 1 ? wIdx / (words.length - 1) - 0.5 : 0;
        const wx = cx + wIdx * stepX;
        const wy = cy + Math.round((frac * frac * 65 - 16) * scale);
        const angle = Math.round(-frac * 18);
        events.push(
          `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${wx},${wy})${tClip}\\frz${angle}}${escapeAssText(w)}`
        );
      });
    } else if (anim === 'text_mask') {
      events.push(
        `Dialogue: 2,${tStart},${tEnd},AccentBox,,0,0,0,,{\\an4\\pos(${cx},${cy})${tClip}\\c${accentCol}\\fscx105\\fscy105}${escapeAssText(displayText)}`
      );
    } else if (anim === 'strike_and_replace') {
      const words = rawText.split(/\s+/).filter(Boolean);
      if (words.length >= 2) {
        // Wrap the WHOLE caption first so line 1 (struck word + rest)
        // cannot overflow the safe width, then strike the first word.
        const wrappedWhole = escapeAssText(wrapCaptionLines(rawText, layout.maxCharsPerLine));
        const formatted = wrappedWhole.replace(
          escapeAssText(words[0]),
          `{\\s1\\c&H00888888&}${escapeAssText(words[0])}{\\s0\\c${accentCol}}`,
        );
        events.push(
          `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})}${formatted}`
        );
      } else {
        events.push(
          `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})}${escapeAssText(displayText)}`
        );
      }
    } else if (anim === 'gradient_flow') {
      const timed = computeKaraokeWordTimings({
        text: rawText,
        windowStartSec: startSec,
        windowDurationSec: captionWindowSec,
        transcript: sceneEarsTranscript(run, speechWindows[sIdx], wordMarks, { startSec: sceneStartSec, endSec: sceneStartSec + sceneDur }),
      }).timings;
      const kScale = captionWindowSec > 0 && captionWindowSec < 0.5 ? captionWindowSec / 0.5 : 1;
      const spans = karaokeSpans(timed, startSec, kScale);
      const kText =
        spans.leadTag +
        joinTokensWrapped(
          timed.map((tw, i) => `{\\k${spans.durationsCs[i]}}${escapeAssText(tw.word)}`),
          timed.map((tw) => tw.word),
        );
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})\\c${accentCol}\\2c${primaryCol}}${kText}`
      );
    } else {
      // word_stagger & variable_weight: timed emphasis on each spoken word using ASS karaoke + scale pop
      const timed = computeKaraokeWordTimings({
        text: rawText,
        windowStartSec: startSec,
        windowDurationSec: captionWindowSec,
        transcript: sceneEarsTranscript(run, speechWindows[sIdx], wordMarks, { startSec: sceneStartSec, endSec: sceneStartSec + sceneDur }),
      }).timings;
      const kScale = captionWindowSec > 0 && captionWindowSec < 0.5 ? captionWindowSec / 0.5 : 1;
      const renderedWords = timed
        .map((tw, wIdx) => {
          const offsetMs = Math.min(
            Math.round(captionWindowSec * 1000),
            Math.max(0, Math.round((tw.startSec - startSec) * 1000 * kScale)),
          );
          const popMs = offsetMs + 130;
          const isStress = anim === 'variable_weight' && (wIdx === 0 || /\d|\?/.test(tw.word));
          if (isStress) {
            return `{\\c${accentCol}\\t(${offsetMs},${popMs},\\fscx112\\fscy112)\\t(${popMs},${popMs + 120},\\fscx100\\fscy100)}${escapeAssText(tw.word)}{\\c${primaryCol}}`;
          }
          return escapeAssText(tw.word);
        });
      const renderedWrapped = joinTokensWrapped(renderedWords, timed.map((tw) => tw.word));
      const spans = karaokeSpans(timed, startSec, kScale);
      const kLead =
        spans.leadTag +
        joinTokensWrapped(
          timed.map((tw, i) => `{\\kf${spans.durationsCs[i]}}${escapeAssText(tw.word)}`),
          timed.map((tw) => tw.word),
        );
      const lineBody = anim === 'variable_weight' ? renderedWrapped : kLead;
      events.push(
        `Dialogue: 2,${tStart},${tEnd},MainCap,,0,0,0,,{\\an4\\pos(${cx},${cy})${anim === 'variable_weight' ? tClip : ''}\\c${accentCol}\\2c${primaryCol}}${lineBody}`
      );
    }

    if (spec.showSpokenSubtitle && sc.voiceoverLine?.trim() && endSec > startSec) {
      emitSpokenSubtitle(sIdx, sc.voiceoverLine.trim(), startSec, endSec, cx);
    }
  }

  // Rapid Numbered List layer: persistent title hook, numbered labels
  // accumulating down the left (active point in accent, then settled),
  // end card (handle + CTA) on the final point.
  if (run.rapidList) {
    const rl = run.rapidList;
    const geo = rlLayout ?? rl.layout;
    const k = playResX / geo.frameW;
    const X = (n: number) => Math.round(n * k);
    const Y = (n: number) => Math.round(n * (playResY / geo.frameH));
    const totalSec = saneDuration(params.totalDurationSec) || cursor;
    const windows: { start: number; end: number }[] = [];
    let wCursor = 0;
    for (const sc of run.scenes) {
      const dur = saneDuration(sc.durationSec);
      windows.push({ start: wCursor, end: wCursor + dur });
      wCursor += dur;
    }
    const titleText = rlTitleFit?.text ?? rl.titleHook;
    const titleChars = rlTitleFit?.charsPerLine ?? Math.max(
      8,
      Math.floor(geo.title.w / (geo.title.fontPx * 0.62))
    );
    // Batch 20B: title is sequenced around card scenes whose paper
    // overlaps it (hook paper top = title top; proof-lower with
    // enough lines reaches it) instead of rendering over paper.
    const titleBlocked = rlCardPlans
      .filter((plan) => plan.suppressTitle && windows[plan.sceneIndex])
      .map((plan) => ({
        startSec: windows[plan.sceneIndex].start,
        endSec: windows[plan.sceneIndex].end,
      }));
    for (const seg of subtractTimeWindows(0, totalSec, titleBlocked)) {
      events.push(
        `Dialogue: 4,${formatAssTimestamp(seg.startSec)},${formatAssTimestamp(seg.endSec)},RLTitle,,0,0,0,,{\\an7\\pos(${X(geo.title.x)},${Y(geo.title.y)})}${escapeAssText(wrapCaptionLines(titleText, titleChars))}`
      );
    }
    // Accumulating labels with a visible-row cap: when the full list
    // cannot fit the reserved list zone at readable size, the oldest
    // labels fade out as new points land and the window slides up
    // (layout.visibleRowCap) instead of running into the end card.
    // Each label gets one segment per window position it occupies.
    const visibleCap = Math.max(
      1,
      Math.min(rl.points.length, geo.list.visibleRowCap ?? rl.points.length)
    );
    const rowHeights = geo.list.rows.map((r) => r.h);
    // Batch 20B: a label segment is sequenced around any card
    // scene whose paper overlaps THIS label's rect at its segment
    // y (rows above a proof-lower paper keep rendering; rows under
    // a hook paper hide for that scene only).
    const emitLabel = (
      segStartSec: number,
      segEndSec: number,
      rowX: number,
      segYPos: number,
      rowH: number,
      extraTags: string,
      text: string,
    ) => {
      const blocked = rlCardPlans
        .filter(
          (plan) =>
            windows[plan.sceneIndex] &&
            layoutRectsOverlap(plan.paper, {
              label: 'rapid-list label',
              x: rowX,
              y: segYPos,
              w: geo.list.w,
              h: rowH,
            }),
        )
        .map((plan) => ({
          startSec: windows[plan.sceneIndex].start,
          endSec: windows[plan.sceneIndex].end,
        }));
      for (const seg of subtractTimeWindows(segStartSec, Math.min(segEndSec, totalSec), blocked)) {
        events.push(
          `Dialogue: 4,${formatAssTimestamp(seg.startSec)},${formatAssTimestamp(seg.endSec)},RLLabel,,0,0,0,,{\\an7\\pos(${X(rowX)},${Y(segYPos)})${extraTags}}${text}`
        );
      }
    };
    rl.points.forEach((point, i) => {
      const win = windows[i];
      const row = geo.list.rows[i];
      if (!win || !row) return;
      const labelChars = Math.max(
        8,
        Math.floor(geo.list.w / (geo.list.labelFontPx * 0.62))
      );
      // 20 Dec panel: a rapid label truncating its scene's spoken
      // line ("Stop the knee" / cave) repairs in render to the
      // complete spoken phrase, disclosed — the accumulating
      // list never burns a cut phrase sound-off.
      let labelText = point.label;
      const sceneVoice = run.scenes[i]?.voiceoverLine ?? '';
      if (sceneVoice.trim()
        && captionTruncatesSpokenMeaning(point.label, sceneVoice)) {
        labelText = sceneVoice.trim().replace(/[.!?]+$/, '');
        assNotes.push(
          `rapid-list point ${point.index} label truncated its spoken line; repaired in render to the complete spoken phrase disclosed`,
        );
      }
      const text = escapeAssText(
        wrapCaptionLines(`${point.index}. ${labelText}`, labelChars)
      );
      const lastPhase = Math.min(rl.points.length - 1, i + visibleCap - 1);
      // Merge consecutive settled phases at the same y into one segment.
      let segStart = win.end;
      let segY: number | null = null;
      const flushSettled = (segEnd: number, fadeOut: boolean) => {
        if (segY == null || segEnd <= segStart) return;
        emitLabel(segStart, segEnd, row.x, segY, row.h, fadeOut ? '\\fad(0,120)' : '', text);
      };
      for (let phase = i; phase <= lastPhase; phase++) {
        const phaseWin = windows[phase];
        if (!phaseWin) break;
        const windowStart = Math.max(0, phase - visibleCap + 1);
        const y =
          geo.list.y +
          rowHeights.slice(windowStart, i).reduce((a, b) => a + b, 0);
        if (phase === i) {
          // Active window in accent — the accumulation is the format's
          // visual signature.
          emitLabel(win.start, win.end, row.x, y, row.h, `\\c${accentCol}\\fad(60,0)`, text);
          segStart = win.end;
          segY = null;
        } else if (segY == null) {
          segStart = phaseWin.start;
          segY = y;
        } else if (y !== segY) {
          flushSettled(phaseWin.start, false);
          segStart = phaseWin.start;
          segY = y;
        }
        if (phase === lastPhase) {
          const scrolledOff = lastPhase < rl.points.length - 1;
          const segEnd = scrolledOff
            ? (windows[lastPhase + 1]?.start ?? totalSec)
            : totalSec;
          if (segY == null && !scrolledOff && win.end < totalSec) {
            // Final point itself: settled segment after its active window.
            segStart = win.end;
            segY = y;
          }
          flushSettled(segEnd, scrolledOff);
        }
      }
    });
    const lastWin = windows[windows.length - 1];
    const ctaPoint = rl.points[rl.points.length - 1];
    if (
      lastWin && ctaPoint?.kind === 'cta' &&
      !rlCardPlanByScene.get(windows.length - 1)?.suppressEndCard
    ) {
      // Batch 20B: when the final scene is a proof-lower card, the
      // end card zone sits on its paper; the end card is sequenced
      // out for that scene (disclosed in measureRenderGeometry
      // overlapResolutions) rather than rendered over the receipt.
      const cx = X(geo.endCard.x + geo.endCard.w / 2);
      // Position by fitted block heights: a wrapped two-line CTA centred
      // at the old fixed 68% point overlapped the handle in the re-test.
      const headBlockH = (rlEndHeadFit?.lines ?? 1) * (rlEndHeadFit?.fontPx ?? geo.endCard.headingFontPx) * 1.15;
      const ctaBlockH = (rlEndCtaFit?.lines ?? 1) * (rlEndCtaFit?.fontPx ?? geo.endCard.ctaFontPx) * 1.15;
      const endGap = 24;
      const endBlockH = headBlockH + endGap + ctaBlockH;
      const endStartY = geo.endCard.y + Math.max(0, (geo.endCard.h - endBlockH) / 2);
      const headY = Y(endStartY + headBlockH / 2);
      const ctaY = Y(endStartY + headBlockH + endGap + ctaBlockH / 2);
      events.push(
        `Dialogue: 5,${formatAssTimestamp(lastWin.start)},${formatAssTimestamp(totalSec)},RLEndHead,,0,0,0,,{\\an5\\pos(${cx},${headY})\\fad(120,0)}${escapeAssText(rlEndHeadFit?.text ?? rl.handle)}`
      );
      events.push(
        `Dialogue: 5,${formatAssTimestamp(lastWin.start)},${formatAssTimestamp(totalSec)},RLEndCta,,0,0,0,,{\\an5\\pos(${cx},${ctaY})\\fad(120,0)}${escapeAssText(rlEndCtaFit?.text ?? ctaPoint.label)}`
      );
    }
  }

  // Degrade notes (garbage karaokeStyle / unknown animation) are
  // named as ASS comments right under the title — collected
  // during the scene loop, injected here.
  const noteLines = assNotes.map((n) => `; ${n}`);
  return [
    ...headerLines.slice(0, 2),
    ...noteLines,
    ...headerLines.slice(2),
    ...events,
  ].join('\n') + '\n';
}

/**
 * Batch 100: getter-safe seam — a throwing getter anywhere on
 * the run/params blocks ASS emission with a generic error,
 * never echoing the getter's message and never emitting a
 * partial file. This module's own blocked errors (sensitive
 * text, scene bound, corrupt geometry) pass through unchanged;
 * they are already generic and value-free.
 */
export function buildAssSubtitleForRun(
  params: Parameters<typeof buildAssSubtitleForRunInner>[0],
): string {
  try {
    return buildAssSubtitleForRunInner(params);
  } catch (err) {
    if (isAssBlockedError(err)) throw err;
    throw assBlockedError(
      'buildAssSubtitleForRun: input corrupt (throwing getter or unreadable field) — ASS emission blocked before any event is built; the value is never echoed here.',
    );
  }
}
