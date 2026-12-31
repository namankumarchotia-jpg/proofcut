import type { BrandKit, CaptionAnimationStyleId } from '../types/studio';
import {
  computeKaraokeWordTimings,
  computeWordTimings,
  type KaraokeStyleSpec,
  type TimedKaraokeWord,
} from './desktopFeatures';
import { transformTextForAnimation } from './editingEffects';
import { sanitizeEarsWordMarks, type EarsWordMark } from './ttsEarsHarness';
import { hasUnsafeClaimText } from './proofCard';
import {
  CAPTION_CENTER_Y_FRAC,
  TEXT_MARGIN_L_EXTRA_PX,
  TEXT_MARGIN_L_PX,
  TEXT_MARGIN_R_PX,
  coverSafeTextBox, requireLayoutBox,
} from './layoutSafeZones';

export const CANVAS_W = 540;
export const CANVAS_H = 960;

/**
 * Batch 47 owner fix (batch46 hunt item 6): wrap/fit/arc inputs are
 * validated at source and measure functions are probed finite
 * before trust — maxWidth 0 used to shred text to single letters,
 * a NaN measure passed text unwrapped, a NaN base font "fitted" at
 * NaN, and arc maxChars NaN dropped ALL text ([]). Corrupt input
 * now throws a named error instead of silently rendering garbage;
 * karaoke timings must be sorted, non-overlapping and
 * positive-span (unsorted/inverted used to highlight nothing
 * silently, zero-span duplicates read usable), and a garbage
 * safe-zone preset is named, never silently the default column.
 * Batch 61 (batch60 hunt #4): sensitive/guarantee/clearance
 * caption text is withheld (wrap/fit/arc throw generic, usable
 * timings read null) instead of returning it for render; preset
 * errors never echo the rejected value; karaoke NaN/Infinity/
 * negative time throws unmeasured instead of silently reading
 * as no-highlight.
 */
const MAX_CANVAS_WIDTH = 7680;
const MAX_KARAOKE_TIMINGS = 5000;
const MAX_CAPTION_CHARS = 1000;

/** Batch 61: claim/sensitive caption text never reaches render. */
function requireCleanCaptionText(text: unknown, what: string): string {
  if (typeof text !== 'string') {
    throw new Error(`${what}: text corrupt — caption unmeasured, refusing to render`);
  }
  if (text.length > MAX_CAPTION_CHARS || hasUnsafeClaimText(text)) {
    throw new Error(
      `${what}: caption carries sensitive/guarantee/clearance/injection text or is oversize — withheld, never rendered or echoed`);
  }
  return text;
}

function probeMeasure(
  measure: unknown, what: string,
): (s: string) => number {
  if (typeof measure !== 'function') {
    throw new Error(`${what}: measure function missing/corrupt — text width unmeasured, refusing to wrap on trust`);
  }
  const fn = measure as (s: string) => unknown;
  let probe: unknown;
  try {
    probe = fn('stall');
  } catch {
    throw new Error(`${what}: measure function threw on probe — text width unmeasured, refusing to wrap on trust`);
  }
  if (typeof probe !== 'number' || !Number.isFinite(probe) || probe <= 0) {
    throw new Error(`${what}: measure probe returned ${String(probe)} — text width unmeasured (NaN measure used to pass text unwrapped), refusing to wrap on trust`);
  }
  return (s: string) => {
    const w = fn(s);
    if (typeof w !== 'number' || !Number.isFinite(w) || w < 0) {
      throw new Error(`${what}: measure returned corrupt width ${String(w)} — wrap unmeasured, refusing to render`);
    }
    return w;
  };
}

function requireMaxWidth(maxWidth: unknown, what: string): number {
  if (
    typeof maxWidth !== 'number' || !Number.isFinite(maxWidth)
    || maxWidth <= 0 || maxWidth > MAX_CANVAS_WIDTH
  ) {
    throw new Error(`${what}: maxWidth ${String(maxWidth)} corrupt/outside 0..${MAX_CANVAS_WIDTH} — wrap unmeasured (maxWidth 0 used to shred text to single letters)`);
  }
  return maxWidth;
}

/** Sorted, non-overlapping, positive-span timing check (item 6). */
function timingsProblem(
  timings: Array<{ startSec: number; endSec: number }>,
): string | null {
  if (!Array.isArray(timings)) return 'timings are not an array';
  if (timings.length > MAX_KARAOKE_TIMINGS) {
    return `timings list over ${MAX_KARAOKE_TIMINGS} — karaoke timing bounded`;
  }
  for (let i = 0; i < timings.length; i++) {
    const t = timings[i];
    if (
      !t || !Number.isFinite(t.startSec) || !Number.isFinite(t.endSec)
      || t.startSec < 0 || t.endSec <= t.startSec || t.endSec > 3600
    ) {
      return `timing ${i + 1} corrupt/inverted/zero-span (${String(t?.startSec)}..${String(t?.endSec)})`;
    }
    if (i > 0 && t.startSec < timings[i - 1].endSec) {
      return `timings unsorted/overlapping at ${i + 1} (starts ${t.startSec} before previous ends ${timings[i - 1].endSec})`;
    }
  }
  return null;
}

/**
 * Canvas/ASS geometry parity: caption column mirrors
 * assBuilder.captionLayoutForFrame vertical at half scale, from
 * the shared layoutSafeZones constants (batch 19: marginL
 * 120/144, marginR 192, safeWidth 768/744 on 1080 wide — the
 * audit safe box; batch 18A had mirrored the old 76/128 column
 * that measured outside it).
 */
export function canvasCaptionColumn(safeZonePreset: BrandKit['safeZonePreset']): {
  leftPad: number;
  safeMaxW: number;
} {
  if (
    safeZonePreset !== 'instagram_reels_standard'
    && safeZonePreset !== 'extra_margin_night'
  ) {
    throw new Error(
      'canvasCaptionColumn: unknown safe-zone preset — ' +
      'garbage preset rejected, never silently the default column (rejected value withheld)',
    );
  }
  const marginL =
    safeZonePreset === 'extra_margin_night' ? TEXT_MARGIN_L_EXTRA_PX : TEXT_MARGIN_L_PX;
  return {
    leftPad: marginL / 2,
    safeMaxW: (1080 - marginL - TEXT_MARGIN_R_PX) / 2,
  };
}

/**
 * Word-boundary wrap for canvas text (batch 15C). Parity with the ASS
 * render (assBuilder.wrapCaptionLines): every word is preserved, a
 * single word wider than the safe width hard-breaks across lines
 * (characters preserved, never truncated mid-word-and-dropped), and
 * no line exceeds maxWidth by measure. Empty text wraps to no lines.
 */
export function wrapCanvasText(
  ctx: Pick<CanvasRenderingContext2D, 'measureText'>,
  text: string,
  maxWidth: number
): string[] {
  requireMaxWidth(maxWidth, 'wrapCanvasText');
  requireCleanCaptionText(text, 'wrapCanvasText');
  const measure = probeMeasure(
    ctx && typeof ctx.measureText === 'function'
      ? (s: string) => ctx.measureText(s)?.width
      : undefined,
    'wrapCanvasText',
  );
  // A column narrower than one glyph can only shred text into
  // single letters that still overflow — name it, never shred.
  if (maxWidth < measure('W')) {
    throw new Error(
      `wrapCanvasText: maxWidth ${maxWidth} is narrower than one glyph (${measure('W')}px) — ` +
      'wrap unmeasured, refusing to shred text to single letters',
    );
  }
  const measureText = (s: string) => ({ width: measure(s) });
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  const pushCurrent = () => {
    if (current) lines.push(current);
    current = '';
  };
  for (const word of words) {
    // Hard-break an over-wide word into measured chunks (ASS parity).
    const chunks: string[] = [];
    if (measureText(word).width <= maxWidth) {
      chunks.push(word);
    } else {
      let chunk = '';
      for (const ch of word) {
        if (chunk && measureText(chunk + ch).width > maxWidth) {
          chunks.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      if (chunk) chunks.push(chunk);
    }
    for (const chunk of chunks) {
      const testLine = current ? `${current} ${chunk}` : chunk;
      if (current && measureText(testLine).width > maxWidth) {
        pushCurrent();
        current = chunk;
      } else {
        current = testLine;
      }
    }
  }
  pushCurrent();
  return lines;
}

/**
 * Fit a caption block to a line budget by shrinking type, never by
 * dropping lines (batch 15C; mirrors assBuilder's MainCap fit: shrink
 * in 10% steps to a 55% floor until the wrapped line count fits).
 * `measureAt(fontPx)` returns a measure function for that size, so the
 * fit is testable without a real canvas. All words survive at the
 * floor even if the budget still cannot be met — disclosed by
 * `fitsBudget: false`, never silently sliced.
 */
export function fitCanvasCaptionLines(params: {
  text: string;
  maxWidth: number;
  baseFontPx: number;
  maxLines: number;
  measureAt: (fontPx: number) => (s: string) => number;
}): { lines: string[]; fontPx: number; fitsBudget: boolean } {
  if (!params || typeof params !== 'object') {
    throw new Error('fitCanvasCaptionLines: params corrupt — caption fit unmeasured, never a NaN font');
  }
  requireCleanCaptionText(params.text, 'fitCanvasCaptionLines');
  requireMaxWidth(params.maxWidth, 'fitCanvasCaptionLines');
  if (
    !Number.isFinite(params.baseFontPx)
    || params.baseFontPx < 8 || params.baseFontPx > 400
  ) {
    throw new Error(`fitCanvasCaptionLines: baseFontPx ${String(params.baseFontPx)} corrupt/outside 8..400 — caption fit unmeasured, never a NaN font`);
  }
  if (
    !Number.isInteger(params.maxLines)
    || params.maxLines < 1 || params.maxLines > 12
  ) {
    throw new Error(`fitCanvasCaptionLines: maxLines ${String(params.maxLines)} corrupt/outside integer 1..12 — line budget unmeasured`);
  }
  if (typeof params.measureAt !== 'function') {
    throw new Error('fitCanvasCaptionLines: measureAt missing/corrupt — caption fit unmeasured');
  }
  // Probe the measure at the base size before trusting any wrap.
  probeMeasure(params.measureAt(params.baseFontPx), 'fitCanvasCaptionLines');
  const floorPx = Math.max(8, Math.round(params.baseFontPx * 0.55 * 10) / 10);
  let fontPx = params.baseFontPx;
  const wrapAt = (px: number) => {
    const measure = probeMeasure(params.measureAt(px), 'fitCanvasCaptionLines');
    return wrapCanvasText({ measureText: (s: string) => ({ width: measure(s) }) as TextMetrics }, params.text, params.maxWidth);
  };
  let lines = wrapAt(fontPx);
  while (lines.length > params.maxLines && fontPx > floorPx) {
    fontPx = Math.max(floorPx, Math.round(fontPx * 0.9 * 10) / 10);
    lines = wrapAt(fontPx);
  }
  return { lines, fontPx, fitsBudget: lines.length <= params.maxLines };
}

/**
 * Split text into word-boundary chunks of at most maxChars for the
 * arc layout (batch 15C). Replaces the old 38-char slice, which cut
 * captions mid-word and dropped the rest of the sentence. A single
 * word longer than maxChars hard-breaks (all characters preserved).
 */
export function arcCaptionChunks(text: string, maxChars = 38): string[] {
  requireCleanCaptionText(text, 'arcCaptionChunks');
  if (!Number.isInteger(maxChars) || maxChars < 8 || maxChars > 2000) {
    throw new Error(
      `arcCaptionChunks: maxChars ${String(maxChars)} corrupt/outside integer 8..2000 — ` +
      'arc layout unmeasured (maxChars NaN used to drop all text)',
    );
  }
  const max = maxChars;
  const words = text.trim().split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';
  for (const word of words) {
    const pieces: string[] = [];
    for (let i = 0; i < word.length; i += max) pieces.push(word.slice(i, i + max));
    for (const piece of pieces) {
      if (!current) current = piece;
      else if (current.length + 1 + piece.length <= max) current = `${current} ${piece}`;
      else {
        chunks.push(current);
        current = piece;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function drawCoverMediaWithTransform(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  natW: number,
  natH: number,
  params: {
    scale: number;
    offsetXFrac?: number;
    offsetYFrac?: number;
    alpha?: number;
  }
): void {
  const mediaAspect = natW / Math.max(1, natH);
  const canvasAspect = CANVAS_W / CANVAS_H;
  let drawW = CANVAS_W * params.scale;
  let drawH = CANVAS_H * params.scale;
  if (mediaAspect > canvasAspect) {
    drawW = drawH * mediaAspect;
  } else {
    drawH = drawW / mediaAspect;
  }
  const dx = (CANVAS_W - drawW) / 2 + (params.offsetXFrac ?? 0) * CANVAS_W;
  const dy = (CANVAS_H - drawH) / 2 + (params.offsetYFrac ?? 0) * CANVAS_H;
  ctx.save();
  if (typeof params.alpha === 'number') {
    ctx.globalAlpha = Math.max(0, Math.min(1, params.alpha));
  }
  ctx.drawImage(source, dx, dy, drawW, drawH);
  ctx.restore();
}

export interface KaraokeHighlightState {
  /** Word currently highlighted; -1 before the first word starts (lead-in). */
  currentIdx: number;
  /** True when time sits in a directed pause between words. */
  inPauseGap: boolean;
  /** 0..1 progress through the current word (1 in a pause gap). */
  wordProgress: number;
}

/**
 * Batch 18A canvas/ASS karaoke parity: ASS \kf fill runs until the
 * NEXT word starts, so during a directed pause the previous word
 * stays highlighted and the highlight never jumps back. The canvas
 * previously reset currentWordIdx to 0 whenever time fell between
 * word windows — every directed pause flashed the highlight back to
 * word 1 and un-spoke the line. Before the first word (lead-in
 * pause) nothing is current, matching the ASS empty \k delay.
 */
export function karaokeHighlightState(
  timings: Array<{ startSec: number; endSec: number }>,
  timeSec: number
): KaraokeHighlightState {
  const problem = timingsProblem(timings);
  if (problem) {
    throw new Error(
      `karaokeHighlightState: ${problem} — highlight unmeasured ` +
      '(unsorted/inverted timings used to highlight nothing silently)',
    );
  }
  if (typeof timeSec !== 'number' || !Number.isFinite(timeSec)
    || timeSec < 0 || timeSec > 3600) {
    throw new Error(
      'karaokeHighlightState: time corrupt/NaN/Infinity — highlight unmeasured, never silently no-highlight');
  }
  if (!timings.length) {
    return { currentIdx: -1, inPauseGap: false, wordProgress: 0 };
  }
  let currentIdx = -1;
  for (let i = 0; i < timings.length; i++) {
    if (timeSec >= timings[i].startSec) currentIdx = i;
    else break;
  }
  if (currentIdx < 0) return { currentIdx: -1, inPauseGap: false, wordProgress: 0 };
  const cur = timings[currentIdx];
  const inPauseGap = timeSec > cur.endSec && currentIdx < timings.length - 1;
  const span = Math.max(0.01, cur.endSec - cur.startSec);
  return {
    currentIdx,
    inPauseGap,
    wordProgress: Math.max(0, Math.min(1, (timeSec - cur.startSec) / span)),
  };
}

/**
 * Aligned timings are only usable when they describe THIS caption:
 * same word count, same words (case-insensitive), finite monotonic
 * windows. Anything else falls back to the estimated spread and the
 * caller discloses the estimate — misaligned marks never pose as
 * sync (batch 18A; previously only the count was checked).
 */
export function usableAlignedTimings(
  aligned: TimedKaraokeWord[] | undefined,
  captionText: string
): TimedKaraokeWord[] | null {
  if (!Array.isArray(aligned) || !aligned.length) return null;
  if (typeof captionText !== 'string' || captionText.length > MAX_CAPTION_CHARS
    || hasUnsafeClaimText(captionText)) return null;
  // Batch 61: phone/guarantee/clearance word marks never read as
  // usable sync for render.
  if (aligned.some((w) => !w || typeof w.word !== 'string'
    || w.word.length > 100 || hasUnsafeClaimText(w.word))) return null;
  // Sorted, non-overlapping, positive-span only: zero-span
  // duplicates used to read usable (batch46 hunt item 6). Null is
  // the disclosed estimated-spread fallback, never fake sync.
  if (timingsProblem(aligned)) return null;
  const words = captionText.trim().split(/\s+/).filter(Boolean);
  if (aligned.length !== words.length) return null;
  for (let i = 0; i < aligned.length; i++) {
    const t = aligned[i];
    if (
      typeof t.word !== 'string' ||
      t.word.toLowerCase() !== words[i].toLowerCase()
    ) return null;
  }
  return aligned;
}

/**
 * Batch 18A: alignment-anchored caption timings for one scene, the
 * canvas counterpart of assBuilder's sceneEarsTranscript +
 * computeKaraokeWordTimings. Word marks (persisted, sanitized) and
 * segment lines are restricted to the scene window so a caption can
 * never align to another scene's speech. Returns timings only when
 * alignment actually earned them; otherwise null + the disclosed
 * estimated-spread reason for UI copy.
 */
export function alignedCaptionTimingsForScene(params: {
  captionText: string;
  sceneStartSec: number;
  sceneDurationSec: number;
  transcriptLines?: Array<{ startSec: number; endSec: number; text: string }>;
  wordMarks?: EarsWordMark[] | unknown;
  sttEngine?: string;
}): {
  timings: TimedKaraokeWord[] | null;
  source: 'word_alignment' | 'segment_window' | 'estimated_spread';
  reason: string;
} {
  if (!params || typeof params !== 'object'
    || typeof params.captionText !== 'string'
    || params.captionText.length > MAX_CAPTION_CHARS
    || hasUnsafeClaimText(params.captionText)
    || !Number.isFinite(params.sceneStartSec)
    || params.sceneStartSec < 0 || params.sceneStartSec > 3600
    || !Number.isFinite(params.sceneDurationSec)
    || params.sceneDurationSec <= 0 || params.sceneDurationSec > 600) {
    return {
      timings: null,
      source: 'estimated_spread',
      reason: 'Caption timing withheld: caption/window corrupt or carrying sensitive/guarantee/clearance text; estimated spread only, never fake sync.',
    };
  }
  const sceneEndSec = params.sceneStartSec + Math.max(0, params.sceneDurationSec);
  const inWindow = (startSec: number, endSec: number) =>
    endSec > params.sceneStartSec - 0.05 && startSec < sceneEndSec + 0.05;
  const marks = (sanitizeEarsWordMarks(params.wordMarks) ?? []).filter((m) =>
    inWindow(m.startSec, m.endSec)
  );
  const segments = (Array.isArray(params.transcriptLines)
    ? params.transcriptLines : []).filter((l) =>
    !!l && typeof l.text === 'string' && !hasUnsafeClaimText(l.text)
    && Number.isFinite(l.startSec) && Number.isFinite(l.endSec)
    && inWindow(l.startSec, l.endSec)
  );
  if (!marks.length && !segments.length) {
    return {
      timings: null,
      source: 'estimated_spread',
      reason: 'No speech marks in this scene; caption highlight timing is estimated.',
    };
  }
  const result = computeKaraokeWordTimings({
    text: params.captionText,
    windowStartSec: params.sceneStartSec,
    windowDurationSec: params.sceneDurationSec,
    transcript: {
      engine: params.sttEngine ?? 'ears transcript',
      ...(marks.length ? { words: marks } : {}),
      ...(segments.length ? { segments } : {}),
    },
  });
  if (result.source === 'estimated_spread') {
    return { timings: null, source: result.source, reason: result.reason };
  }
  return { timings: result.timings, source: result.source, reason: result.reason };
}

export function drawAnimatedCaption(params: {
  ctx: CanvasRenderingContext2D;
  animation: CaptionAnimationStyleId;
  rawText: string;
  brandKit: BrandKit;
  styleSpec: KaraokeStyleSpec;
  sceneStartSec: number;
  sceneDurationSec: number;
  timeSec: number;
  /**
   * Batch 17B alignment-anchored karaoke timings (absolute seconds,
   * from computeKaraokeWordTimings). When supplied and word-count
   * matches, preview highlight follows heard speech incl. directed
   * pauses; absent = estimated spread fallback.
   */
  alignedWordTimings?: TimedKaraokeWord[];
}): {
  blockEndY: number;
  /**
   * Batch 18A disclosed karaoke provenance: 'aligned' only when
   * validated alignment timings drove the highlight;
   * 'estimated_spread' is the labelled fallback, never sync.
   */
  karaokeSource: 'aligned' | 'estimated_spread';
  karaoke: KaraokeHighlightState;
} {
  const {
    ctx,
    animation,
    rawText,
    brandKit,
    styleSpec,
    sceneStartSec,
    sceneDurationSec,
    timeSec,
  } = params;

  const sceneElapsed = Math.max(0, timeSec - sceneStartSec);
  const sceneProgress = Math.max(0, Math.min(1, sceneElapsed / Math.max(0.3, sceneDurationSec)));

  const { leftPad, safeMaxW } = canvasCaptionColumn(brandKit.safeZonePreset);
  const baseText = styleSpec.uppercase ? rawText.toUpperCase() : rawText;

  const transformed = transformTextForAnimation({
    animation,
    text: baseText,
    sceneProgress,
  });
  const displayCaptionText = transformed.displayText;

  const baseFontSize =
    animation === 'text_mask' || animation === '3d_extrude'
      ? Math.min(40, styleSpec.fontSizePx + 4)
      : styleSpec.fontSizePx;
  const baseLineHeight = animation === 'text_mask' || animation === '3d_extrude'
    ? styleSpec.lineHeightPx + 4
    : styleSpec.lineHeightPx;

  ctx.textAlign = 'left';

  // Batch 15C ASS parity: shrink type (55% floor, as assBuilder) so a
  // long caption fits the 3-line safe-zone budget instead of growing
  // out of the zone; lines are never dropped to fit.
  const fitted = fitCanvasCaptionLines({
    text: displayCaptionText,
    maxWidth: safeMaxW,
    baseFontPx: baseFontSize,
    maxLines: 3,
    measureAt: (px) => {
      ctx.font = `${styleSpec.fontWeight} ${px}px "${brandKit.fontFamily}", sans-serif`;
      return (s: string) => ctx.measureText(s).width;
    },
  });
  const fontSize = fitted.fontPx;
  const lineHeight = Math.round(baseLineHeight * (fontSize / Math.max(1, baseFontSize)) * 10) / 10;
  const baseFont = `${styleSpec.fontWeight} ${fontSize}px "${brandKit.fontFamily}", sans-serif`;
  ctx.font = baseFont;

  const lines = fitted.lines;
  const blockHeight = lines.length * lineHeight;
  const startY = CANVAS_H * CAPTION_CENTER_Y_FRAC - blockHeight / 2;

  // Batch 20B transient containment (preview parity with the ASS
  // \clip): glitch jitter (+-4.5px), extrude layers (+8px),
  // marker/highlight boxes (-5px/+10px), split-flap cells,
  // scroll/mask slide offsets and variable-weight pop all crossed
  // the safe insets (x 60..444, y 240..624 on this 540x960 canvas)
  // at some frame even though the resting caption sits inside
  // them. The whole animated caption draws inside a safe-box clip;
  // resting geometry is unchanged. Restored before every return.
  const safeBox = requireLayoutBox(coverSafeTextBox(CANVAS_W, CANVAS_H), 'caption clip');
  ctx.save();
  ctx.beginPath();
  ctx.rect(leftPad, safeBox.y, safeMaxW, safeBox.h);
  ctx.clip();

  const spreadWords = computeWordTimings(baseText, sceneDurationSec, sceneStartSec);
  const aligned = usableAlignedTimings(params.alignedWordTimings, baseText);
  const timedWords = aligned ?? spreadWords;
  const karaokeSource = aligned ? ('aligned' as const) : ('estimated_spread' as const);
  // Batch 18A ASS parity: pause gaps keep the previous word current;
  // lead-in has no current word. (Was: reset to word 0 in any gap.)
  const karaoke = karaokeHighlightState(timedWords, timeSec);
  const currentWordIdx = karaoke.currentIdx;

  const accent = brandKit.accentHex || '#4F46E5';
  const textColor = brandKit.textHex || '#FFFFFF';

  // Special full-arc layout: text_on_a_path. Batch 15C: the old
  // 38-char slice cut the caption mid-word and dropped the rest.
  // Now the full caption splits into word-boundary arc rows
  // (<=38 chars each, stacked), so every word renders.
  if (animation === 'text_on_a_path') {
    const rows = arcCaptionChunks(displayCaptionText, 38);
    const centerX = CANVAS_W / 2;
    const rowH = Math.max(30, fontSize + 6);
    // Batch 20B: many arc rows stacked from centre crossed the
    // cover-band top / safe bottom; clamp the stack into the safe
    // box (the clip above is the hard bound, this keeps the first
    // rows readable instead of centred off-box).
    const baseY = Math.max(
      safeBox.y + fontSize,
      Math.min(
        safeBox.bottom - fontSize,
        CANVAS_H * CAPTION_CENTER_Y_FRAC - ((rows.length - 1) * rowH) / 2,
      ),
    );
    const arcRadius = 290;
    const totalChars = Math.max(1, displayCaptionText.length);
    let charCursor = 0;
    ctx.save();
    ctx.font = `700 ${Math.max(22, fontSize - 4)}px "${brandKit.fontFamily}", sans-serif`;
    ctx.textAlign = 'center';
    rows.forEach((row, rowIdx) => {
      const chars = row.split('');
      const maxSpanRad = Math.min(1.2, Math.max(1, chars.length) * 0.048);
      chars.forEach((ch, idx) => {
        const frac = chars.length === 1 ? 0 : idx / (chars.length - 1) - 0.5;
        const phaseShift = Math.sin(sceneProgress * Math.PI * 2) * 0.03;
        const angle = frac * maxSpanRad + phaseShift;
        const px = centerX + Math.sin(angle) * arcRadius;
        const py = baseY + rowIdx * rowH + (1 - Math.cos(angle)) * arcRadius - 22;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle * 0.85);
        ctx.fillStyle = (charCursor + idx) / totalChars <= sceneProgress + 0.2 ? accent : textColor;
        ctx.fillText(ch, 0, 0);
        ctx.restore();
      });
      charCursor += row.length + 1;
    });
    ctx.restore();
    ctx.restore();
    return { blockEndY: baseY + (rows.length - 1) * rowH + 52, karaokeSource, karaoke };
  }

  // Special knockout texture mask layout: text_mask
  if (animation === 'text_mask') {
    ctx.save();
    const grad = ctx.createLinearGradient(
      leftPad + ((sceneProgress * 220) % 180),
      startY - fontSize,
      leftPad + safeMaxW,
      startY + blockHeight
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.42, accent);
    grad.addColorStop(0.68, '#fde68a');
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = 'rgba(10,10,12,0.52)';
    // Batch 20B: backdrop was leftPad-12 / safeMaxW+24 — 12px into
    // both insets. It now spans exactly the safe text column.
    ctx.fillRect(leftPad, startY - fontSize, safeMaxW, blockHeight + 16);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(leftPad, startY - fontSize, safeMaxW, blockHeight + 16);
    ctx.fillStyle = grad;
    ctx.font = `800 ${fontSize}px "${brandKit.fontFamily}", sans-serif`;
    lines.forEach((line, lIdx) => {
      ctx.fillText(line, leftPad, startY + lIdx * lineHeight);
    });
    ctx.restore();
    ctx.restore();
    return { blockEndY: startY + blockHeight, karaokeSource, karaoke };
  }

  // Line/word rendering for remaining 16 styles
  // Subtle dark translucent backing strip behind the caption block inside safe margins
  // so upcoming and spoken words stay readable even over bright green/white footage.
  if (lines.length > 0) {
    const padX = 12;
    const padY = 10;
    const maxLineW = Math.min(
      safeMaxW,
      Math.max(...lines.map((l) => ctx.measureText(l).width), 40)
    );
    ctx.save();
    ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
    ctx.fillRect(
      leftPad - padX,
      startY - fontSize - padY * 0.4,
      Math.min(safeMaxW + padX * 2, maxLineW + padX * 2),
      blockHeight + padY
    );
    ctx.restore();
  }

  let wordCursor = 0;
  lines.forEach((line, lineIdx) => {
    const lineWords = line.split(/\s+/).filter(Boolean);
    const baseLineY = startY + lineIdx * lineHeight;

    // scroll_reveal hides lower lines until progress reaches them and slides upward smoothly
    if (animation === 'scroll_reveal') {
      const lineRevealThreshold = lineIdx / Math.max(1, lines.length);
      const localLineP = Math.max(0, Math.min(1, (sceneProgress - lineRevealThreshold * 0.65) / 0.35));
      if (localLineP <= 0.02) {
        wordCursor += lineWords.length;
        return;
      }
      ctx.save();
      ctx.globalAlpha = localLineP;
      const slideY = baseLineY + (1 - localLineP) * 26;
      ctx.font = baseFont;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, leftPad, slideY);
      ctx.fillStyle = textColor;
      ctx.fillText(line, leftPad, slideY);
      ctx.restore();
      wordCursor += lineWords.length;
      return;
    }

    // mask_rise clips each line horizontally and rises into slot
    let riseOffsetY = 0;
    if (animation === 'mask_rise') {
      const localP = Math.max(0, Math.min(1, (sceneProgress - lineIdx * 0.08) / 0.28));
      const easeOut = 1 - Math.pow(1 - localP, 3);
      riseOffsetY = (1 - easeOut) * lineHeight;
      ctx.save();
      ctx.beginPath();
      ctx.rect(leftPad, baseLineY - fontSize, safeMaxW, lineHeight + 6);
      ctx.clip();
    }

    let x = leftPad;
    const y = baseLineY + riseOffsetY;

    for (const word of lineWords) {
      const isCurrentWord = wordCursor === currentWordIdx;
      const isSpoken = wordCursor <= currentWordIdx;
      const wordTiming = timedWords[wordCursor];
      const wordStartFrac = wordTiming
        ? Math.max(0, Math.min(1, (timeSec - wordTiming.startSec) / Math.max(0.12, wordTiming.endSec - wordTiming.startSec)))
        : 1;

      const isOperativeWord =
        isCurrentWord || /\d|%|\$|₹|never|stop|why|truth|secret/i.test(word);

      // variable_weight adjusts active/operative word font & scale
      const wordFont =
        animation === 'variable_weight'
          ? `${isOperativeWord ? 900 : 400} ${isOperativeWord ? fontSize + 3 : fontSize}px "${brandKit.fontFamily}", sans-serif`
          : baseFont;
      ctx.font = wordFont;

      const wordW = ctx.measureText(word).width;
      const spaceW = ctx.measureText(' ').width;

      // 1. split_flap mechanical card backdrop per character
      if (animation === 'split_flap') {
        let cx = x;
        for (const ch of word) {
          const cw = ctx.measureText(ch).width;
          ctx.fillStyle = 'rgba(18, 18, 24, 0.92)';
          ctx.fillRect(cx - 1, y - fontSize + 4, cw + 2, fontSize + 4);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.fillRect(cx - 1, y - fontSize / 2 + 4, cw + 2, 1.5);
          ctx.fillStyle = isCurrentWord ? accent : textColor;
          ctx.fillText(ch, cx, y);
          cx += cw;
        }
        x += wordW + spaceW;
        wordCursor += 1;
        continue;
      }

      // 2. marker_highlight sweeps yellow/accent highlighter swatch behind active & key words
      if (animation === 'marker_highlight' && (isCurrentWord || (isSpoken && isOperativeWord))) {
        const sweep = isCurrentWord ? Math.min(1, Math.max(0.25, wordStartFrac * 1.4)) : 1;
        ctx.save();
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(x - 4, y - fontSize + 5, (wordW + 8) * sweep, fontSize + 3);
        ctx.restore();
      }

      // 3. word_stagger vertical pop & fade per word (upcoming words stay clearly legible)
      let yWordOffset = 0;
      let wordAlpha = isSpoken ? 1 : Math.max(0.75, styleSpec.inactiveAlpha);
      if (animation === 'word_stagger') {
        if (!isSpoken) {
          wordAlpha = Math.max(0.75, styleSpec.inactiveAlpha);
        } else if (isCurrentWord) {
          yWordOffset = Math.max(0, 1 - wordStartFrac * 2.2) * 10;
          wordAlpha = Math.min(1, 0.82 + wordStartFrac * 0.25);
        }
      }

      // 4. gradient_flow linear color shimmer
      let fillStyleToUse: string | CanvasGradient =
        isCurrentWord || animation === 'number_count_up' && /\d/.test(word)
          ? accent
          : textColor;
      if (animation === 'marker_highlight' && (isCurrentWord || (isSpoken && isOperativeWord))) {
        fillStyleToUse = '#0a0a0b';
      } else if (animation === 'gradient_flow') {
        const shift = ((sceneProgress * 2.2) % 1) * safeMaxW;
        const grad = ctx.createLinearGradient(leftPad + shift - 120, y, leftPad + shift + 160, y);
        grad.addColorStop(0, textColor);
        grad.addColorStop(0.5, accent);
        grad.addColorStop(1, '#fde68a');
        fillStyleToUse = grad;
      }

      // 5. 3d_extrude layered perspective depth shadow
      if (animation === '3d_extrude') {
        ctx.save();
        for (let depth = 5; depth >= 1; depth--) {
          ctx.fillStyle = depth === 5 ? '#000000' : accent;
          ctx.globalAlpha = depth === 5 ? 0.8 : 0.28;
          ctx.fillText(word, x + depth * 1.6, y + yWordOffset + depth * 1.6);
        }
        ctx.restore();
      }

      // 6. rgb_glitch split red/cyan ghost offsets
      if (animation === 'rgb_glitch') {
        const jitter = isCurrentWord || sceneProgress < 0.25 ? Math.sin(sceneProgress * 75) * 4.5 : 1.5;
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = '#ff2a55';
        ctx.fillText(word, x - jitter, y + yWordOffset - 1);
        ctx.fillStyle = '#00e5ff';
        ctx.fillText(word, x + jitter, y + yWordOffset + 1);
        ctx.restore();
      }

      // 7. outline_to_fill hollow before word hit, solid after
      if (animation === 'outline_to_fill') {
        ctx.save();
        if (!isSpoken) {
          ctx.strokeStyle = textColor;
          ctx.lineWidth = 1.6;
          ctx.strokeText(word, x, y + yWordOffset);
        } else {
          ctx.fillStyle = isCurrentWord ? accent : textColor;
          ctx.fillText(word, x, y + yWordOffset);
        }
        ctx.restore();
      } else if (styleSpec.useHighlightBox && isCurrentWord && animation !== 'marker_highlight') {
        ctx.fillStyle = accent;
        ctx.fillRect(x - 5, y - fontSize + 4, wordW + 10, fontSize + 6);
        ctx.fillStyle = '#000000';
        ctx.fillText(word, x, y + yWordOffset);
      } else {
        ctx.save();
        ctx.globalAlpha = wordAlpha;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
        ctx.lineWidth = 3.2;
        ctx.lineJoin = 'round';
        ctx.strokeText(word, x, y + yWordOffset);
        ctx.fillStyle = fillStyleToUse;
        ctx.fillText(word, x, y + yWordOffset);
        ctx.restore();
      }

      // 8. squiggle_underline animated wavy line under operative/current words
      if (animation === 'squiggle_underline' && isSpoken && isOperativeWord) {
        const waveEnd = isCurrentWord ? Math.min(1, wordStartFrac * 1.5) : 1;
        const drawSpan = wordW * waveEnd;
        ctx.save();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        const wy = y + 7;
        for (let sx = 0; sx <= drawSpan; sx += 4) {
          const py = wy + Math.sin((sx + sceneProgress * 40) * 0.45) * 3;
          if (sx === 0) ctx.moveTo(x + sx, py);
          else ctx.lineTo(x + sx, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 9. strike_and_replace slashes out opening myth word cleanly
      if (
        animation === 'strike_and_replace' &&
        wordCursor === 0 &&
        transformed.struckWord
      ) {
        const slashProgress = Math.min(1, sceneProgress * 2.6);
        ctx.save();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(x - 3, y - fontSize * 0.35);
        ctx.lineTo(x - 3 + (wordW + 6) * slashProgress, y - fontSize * 0.35);
        ctx.stroke();
        ctx.restore();
      }

      x += wordW + spaceW;
      wordCursor += 1;
    }

    if (animation === 'mask_rise') {
      ctx.restore();
    }
  });

  ctx.restore();
  return { blockEndY: startY + blockHeight, karaokeSource, karaoke };
}
