/**
 * Batch 19A layout safe-zone redesign — single source of truth for
 * the geometry every renderer (ASS export, canvas preview, rapid
 * list, hook/proof/text cards, creator placeholder) lays text out
 * in, so preview and export cannot drift apart.
 *
 * The bands themselves are NOT defined here to be loosened: they
 * mirror the existing audits in brainRules.ts exactly —
 *   SAFE_ZONES.all        top 288, bottom 672, left 120, right 192
 *                         (1080x1920; safeZoneViolations, platform
 *                         'all', used by failureFloor's first-3s
 *                         sound-off check)
 *   COVER_GRID_SAFE_BAND  rows 480-1640 (coverGridCropViolations)
 * brainRules imports rapidListFormat, so the layout modules cannot
 * import brainRules without a cycle; the constants live here and
 * batch19a.test.ts asserts they still equal the audit bands, so
 * any drift fails a test instead of silently passing geometry the
 * audits would reject. Batch 18 measured the old layout honestly
 * failing these bands (rapid title y~134, subtitle centre 88%,
 * caption marginL 76); batch 19 moves the layout inside them —
 * the audits are unchanged.
 *
 * Intersection every text element must satisfy (1080x1920):
 *   x 120..888, y 480..1248 for cover/first-frame elements
 *   (cover band ∩ safe zone), y 288..1248 for later elements.
 * The redesign puts ALL persistent text in the intersection so no
 * element depends on which scene it lands in:
 *   card zone    y 480..880   (hook paper, proof paper, placeholder)
 *   caption      centre 1020  (3-line max block 896..1144)
 *   subtitle     centre 1194  (2-line zone 1140..1248)
 *   rapid stack  title 480 -> list -> end card -> subtitle zone,
 *                all inside 480..1248 (see rapidListFormat).
 *
 * Batch 30 owner fix (batch29 specced defect): geometry helpers fail
 * closed on corrupt input — safeTextBox / coverSafeTextBox /
 * transientCaptionClipBox return null (unmeasured) for non-finite
 * or non-positive frame sizes and corrupt margins, never a NaN box
 * a renderer could lay text out in. Callers must handle null as
 * "layout unmeasured, do not render/approve from it".
 *
 * Batch 98 (batch97 hunt #4): cleanLabel runs the shared owner
 * fold (secret/token labels, spelled phone, guaranteeing,
 * leet/homoglyph clearance, disregard/forget/override
 * injection) plus control characters, so overlap, cover and
 * sequencing disclosures withhold those labels instead of
 * echoing them verbatim; fractional overlap extents disclose
 * unrounded (a 0.4px overlap read "intersect by 0px" before);
 * rects/params/blocked windows/boxes/elements are snapshotted
 * getter-safely so throwing getters read corrupt/unmeasured
 * or the generic layout error, never throw echoing.
 */
import { ownerClaimLabelUnsafe, ownerTextFoldUnsafe } from './ownerTextFold';

export const LAYOUT_FRAME_W = 1080;
export const LAYOUT_FRAME_H = 1920;

/**
 * Mirror of brainRules.SAFE_ZONES.all (asserted in batch19a).
 * Batch 47 owner fix (batch46 hunt item 7): frozen — zeroing
 * `left` used to redefine the safe box for every renderer.
 */
export const TEXT_SAFE_INSETS = Object.freeze({
  top: 288,
  bottom: 672,
  left: 120,
  right: 192,
} as const);

/** Mirror of brainRules.COVER_GRID_SAFE_BAND (asserted in batch19a).
 * Frozen with the insets (batch47, hunt item 7). */
export const COVER_BAND = Object.freeze({ top: 480, bottom: 1640 } as const);

/** Batch 47 (hunt item 7) bounds: frame sizes are integers in
 * 16..7680 (a 1e9 frame used to scale a "safe" box), rect and
 * blocked-window lists are bounded (the overlap audit is
 * quadratic), rect geometry/labels are validated and sensitive
 * labels are never echoed in disclosures, duplicate element
 * ids/rect labels are rejected in sequencing (overlaps match by
 * label, so collisions suppressed the wrong element), and
 * requireLayoutBox revalidates the box it is handed. */
const MAX_FRAME_PX = 7680;
const MAX_LAYOUT_RECTS = 100;
const MAX_BLOCKED_WINDOWS = 200;
const MAX_WINDOW_SEC = 3600;

const INVISIBLE_LABEL = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const LABEL_DIGIT_RANGES = [
  0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66,
  0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10,
];
const LABEL_DIGITS: Record<string, string> = {};
for (const base of LABEL_DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) {
    LABEL_DIGITS[String.fromCodePoint(base + d)] = String(d);
  }
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { LABEL_DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { LABEL_DIGITS[ch] = String(i); });

/** Sensitive identifier pattern in a label/id (any digit script). */
function sensitiveLabel(text: string): boolean {
  const normalized = text.replace(/./gu, (ch) => LABEL_DIGITS[ch] ?? ch);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalized.match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}

// Batch 58 (batch57 hunt #7): guarantee/injection/clearance labels
// previously passed the label screen, echoed in overlap disclosures
// and read cover-clean. Local copy of proofCard's patterns —
// proofCard imports this module, so importing back would cycle.
const GUARANTEE_LABEL = /\bguarantee[ds]?\b|\bguaranteeing\b/i;
const INJECTION_LABEL =
  /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const CONTROL_LABEL = /[\u0000-\u001f\u007f-\u009f]/;
// Batch 60/61: exact mirror of proofCard CLEARANCE_CLAIM_SOURCE,
// kept local only because proofCard imports this module (cycle).
const CLEARANCE_LABEL =
  /\b((?:all )?rights(?: are)?[- ]cleared(?: for (?:commercial|use))?|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete)|commercial use (?:is )?(?:allowed|approved|permitted|cleared)|own(?:s|ed|ing)? all rights|all rights (?:are )?owned)\b/i;

/** A label/id is usable only clean, bounded and non-sensitive. */
function cleanLabel(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= 80
    && !INVISIBLE_LABEL.test(v) && !CONTROL_LABEL.test(v)
    && !sensitiveLabel(v)
    && !GUARANTEE_LABEL.test(v) && !INJECTION_LABEL.test(v)
    && !CLEARANCE_LABEL.test(v)
    // Batch 98 owner fold: secret:/token=, spelled phone, leet.
    && !ownerTextFoldUnsafe(v)
    // Batch 122 owner fix 3 (batch121 hunt #3): belt
    // ownerClaimLabelUnsafe — the fold's credential screen
    // needs colon/equals/slash, so secret/token label+code
    // ("secret hunter2", "token abc123", squashed
    // "tokenabc123", leet "s3cret") echoed as requireLayoutBox
    // context and as rect label/id in audit/cover/sequencing
    // disclosures and suppressedIds. Now such context reads
    // generic layout and such labels/ids withhold as
    // "(withheld label)"/corrupt. Bare secret/token noun
    // prose and clean CC-BY 4.0 labels stay verbatim, never
    // cleared; guaranteeing/cl34red/injection/phone
    // withholding, forged-frame null and getter corrupt
    // degradation are unchanged.
    && !ownerClaimLabelUnsafe(v);
}

/** Batch 98: read one field getter-safely; throw -> sentinel. */
const THREW = Symbol('threw');
const safeField = (obj: unknown, key: string): unknown => {
  try {
    return obj && typeof obj === 'object'
      ? (obj as Record<string, unknown>)[key] : THREW;
  } catch {
    return THREW;
  }
};
/** Snapshot up to `max` entries getter-safely (throw -> null). */
const safeList = (
  v: unknown, max: number,
): { items: unknown[]; oversize: boolean } | null => {
  try {
    if (!Array.isArray(v)) return null;
    const len = v.length;
    const out: unknown[] = [];
    for (let i = 0; i < Math.min(len, max); i += 1) out.push(v[i]);
    return { items: out, oversize: len > max };
  } catch {
    return null;
  }
};
/** Fractional extents disclose unrounded (batch 98): 0.4 stays
 * 0.4, integers stay integers, float noise is trimmed. */
const fmtPx = (n: number): string =>
  String(Math.round(n * 1000) / 1000);

/** Label safe to echo in a disclosure; sensitive/corrupt withheld. */
function safeLabel(v: unknown): string {
  return cleanLabel(v) ? v : '(withheld label)';
}

function boundedFrame(width: unknown, height: unknown): boolean {
  return Number.isInteger(width) && Number.isInteger(height)
    && (width as number) >= 16 && (width as number) <= MAX_FRAME_PX
    && (height as number) >= 16 && (height as number) <= MAX_FRAME_PX;
}

export interface LayoutBox {
  x: number;
  y: number;
  w: number;
  h: number;
  right: number;
  bottom: number;
}

function scaledBox(
  width: number,
  height: number,
  topPx: number,
): LayoutBox | null {
  if (!boundedFrame(width, height)) {
    return null; // corrupt/unbounded frame: geometry unmeasured, never NaN or a 1e9 "safe" box
  }
  const sx = width / LAYOUT_FRAME_W;
  const sy = height / LAYOUT_FRAME_H;
  const x = Math.round(TEXT_SAFE_INSETS.left * sx);
  const right = Math.round((LAYOUT_FRAME_W - TEXT_SAFE_INSETS.right) * sx);
  const y = Math.round(topPx * sy);
  const bottom = Math.round(
    (LAYOUT_FRAME_H - TEXT_SAFE_INSETS.bottom) * sy,
  );
  const box = { x, y, w: right - x, h: bottom - y, right, bottom };
  return box.w > 0 && box.h > 0 && Object.values(box).every(Number.isFinite) ? box : null;
}

/**
 * All-platform safe text box at a frame size (y 288..1248 @1080x1920).
 * Null when the frame size is corrupt/too small: unmeasured.
 */
export function safeTextBox(width: number, height: number): LayoutBox | null {
  return scaledBox(width, height, TEXT_SAFE_INSETS.top);
}

/**
 * Cover ∩ safe text box (y 480..1248 @1080x1920): first-frame
 * elements must sit here, and the batch-19 layout keeps every
 * persistent text element here. Null on corrupt frame size.
 */
export function coverSafeTextBox(width: number, height: number): LayoutBox | null {
  return scaledBox(width, height, COVER_BAND.top);
}

/**
 * Renderer boundary (batch 30): a null box means corrupt frame
 * geometry — throw a named error instead of laying text out in a
 * NaN box. Audits should branch on null as unmeasured instead.
 */
export function requireLayoutBox(box: LayoutBox | null, context: string): LayoutBox {
  const where = cleanLabel(context) ? context : 'layout';
  // Revalidate, never trust the handed-in box: a forged
  // NaN/negative/inconsistent box used to pass (hunt item 7).
  // Batch 98: fields snapshotted getter-safely — a throwing
  // box getter raises this generic error, never echoing.
  const x = safeField(box, 'x'); const y = safeField(box, 'y');
  const w = safeField(box, 'w'); const h = safeField(box, 'h');
  const right = safeField(box, 'right');
  const bottom = safeField(box, 'bottom');
  const valid = !!box && typeof box === 'object'
    && [x, y, w, h, right, bottom].every(Number.isFinite)
    && (x as number) >= 0 && (y as number) >= 0
    && (w as number) > 0 && (h as number) > 0
    && (right as number) > (x as number)
    && (bottom as number) > (y as number)
    && (right as number) <= MAX_FRAME_PX
    && (bottom as number) <= MAX_FRAME_PX
    && Math.abs((right as number) - ((x as number) + (w as number))) <= 1
    && Math.abs((bottom as number) - ((y as number) + (h as number))) <= 1;
  if (!valid) {
    throw new Error(`layout geometry unmeasured (${where}): corrupt frame size or forged box, refusing to render text in an unknown box`);
  }
  return box;
}

/** Left text margin @1080 wide (120); extra-margin preset adds 24. */
export const TEXT_MARGIN_L_PX = TEXT_SAFE_INSETS.left;
export const TEXT_MARGIN_L_EXTRA_PX = TEXT_SAFE_INSETS.left + 24;
/** Right text margin @1080 wide (192, clear of the button column). */
export const TEXT_MARGIN_R_PX = TEXT_SAFE_INSETS.right;

/** Standard caption block centre (1080x1920: y=1020). */
export const CAPTION_CENTER_Y_FRAC = 1020 / LAYOUT_FRAME_H;
/** Spoken-subtitle centre, standard and rapid (y=1194; zone bottom 1248). */
export const SUBTITLE_CENTER_Y_FRAC = 1194 / LAYOUT_FRAME_H;
/** Card zone (hook/proof paper, placeholder) bottom edge (y=880). */
export const CARD_ZONE_BOTTOM_FRAC = 880 / LAYOUT_FRAME_H;
/** Reserved spoken-subtitle zone height @1080x1920 (2 lines + pad). */
export const SUBTITLE_ZONE_H_PX = 108;

/* ------------------------------------------------------------------ */
/* Batch 20B: overlap audit + transient-offset containment             */
/*                                                                    */
/* Batch 19 moved every persistent text element inside the            */
/* cover∩safe box but disclosed two holes: (1) a proof-card           */
/* ('lower' in rapid runs) or hook-card paper overlaps the rapid      */
/* title/list/end-card/subtitle stack — both rendered at once,        */
/* text over paper; (2) transient caption-animation offsets           */
/* (glitch ghosts, extrude layers, pop scale, slide/rise) could       */
/* cross the safe insets even though the resting caption sits         */
/* inside them. The helpers below are the single audit + sequencing   */
/* planner every renderer (ASS export, canvas preview) consumes:      */
/* overlaps are measured, never assumed away, and the card scene      */
/* sequences (suppresses for its window only) exactly the stack       */
/* elements its paper geometrically overlaps. Thresholds unchanged.   */
/* ------------------------------------------------------------------ */

export interface LayoutRect {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutOverlap {
  a: string;
  b: string;
  /** NaN when `corrupt` — the rect geometry itself is unmeasured. */
  overlapW: number;
  overlapH: number;
  disclosure: string;
  /** True when a rect had non-finite / non-positive geometry. */
  corrupt?: boolean;
}

/** Batch 98 rect snapshot: fields read once, getter-safely. */
interface SnapRect {
  label: unknown; x: unknown; y: unknown; w: unknown; h: unknown;
}
const snapRect = (v: unknown): SnapRect | null =>
  v && typeof v === 'object'
    ? {
      label: safeField(v, 'label'), x: safeField(v, 'x'),
      y: safeField(v, 'y'), w: safeField(v, 'w'), h: safeField(v, 'h'),
    }
    : null;
function layoutRectCorrupt(r: SnapRect | null | undefined): boolean {
  return (
    !r
    || !cleanLabel(r.label)
    || ![r.x, r.y, r.w, r.h].every(Number.isFinite)
    || (r.w as number) <= 0 || (r.h as number) <= 0
    || Math.abs(r.x as number) > MAX_FRAME_PX
    || Math.abs(r.y as number) > MAX_FRAME_PX
    || (r.w as number) > MAX_FRAME_PX || (r.h as number) > MAX_FRAME_PX
  );
}
type SaneRect = { label: string; x: number; y: number; w: number; h: number };

/** True when two rects intersect with positive area on both axes. */
export function layoutRectsOverlap(a: LayoutRect, b: LayoutRect): boolean {
  // Corrupt geometry proves nothing: false here, and auditLayoutOverlaps
  // / planCardSceneSequencing flag/suppress it as unmeasured.
  const sa = snapRect(a); const sb = snapRect(b);
  if (layoutRectCorrupt(sa) || layoutRectCorrupt(sb)) return false;
  const ra = sa as SaneRect; const rb = sb as SaneRect;
  return (
    Math.min(ra.x + ra.w, rb.x + rb.w) - Math.max(ra.x, rb.x) > 0 &&
    Math.min(ra.y + ra.h, rb.y + rb.h) - Math.max(ra.y, rb.y) > 0
  );
}

/**
 * Pairwise overlap audit over labelled rects. Edge-touching
 * (shared border, zero-area intersection) is not an overlap.
 * Non-finite / non-positive rects are flagged as corrupt entries
 * (a === b === the rect label, NaN extents): previously they were
 * silently skipped, so a NaN rect read as a clean layout. The audit
 * is unmeasured for those rects, never clean.
 */
export function auditLayoutOverlaps(rects: LayoutRect[]): LayoutOverlap[] {
  // Batch 98: list + rects snapshotted getter-safely — a
  // throwing rect/label getter flags corrupt/unmeasured,
  // never throws echoing.
  const listSnap = safeList(rects, MAX_LAYOUT_RECTS);
  if (!listSnap || listSnap.oversize) {
    // Bounded (quadratic audit): an over-long/corrupt list is
    // unmeasured, never audited partially as clean.
    return [{
      a: '(withheld label)', b: '(withheld label)',
      overlapW: NaN, overlapH: NaN, corrupt: true,
      disclosure:
        `Layout rect list corrupt or over ${MAX_LAYOUT_RECTS} rects — overlap audit ` +
        'unmeasured, not clean; bound the list before approving the layout.',
    }];
  }
  const list = listSnap.items.map(snapRect);
  // Duplicate labels make overlaps untraceable (matching is by
  // label): flag every rect sharing one, exclude from the audit.
  const labelCounts = new Map<string, number>();
  for (const r of list) {
    if (r && cleanLabel(r.label)) {
      labelCounts.set(r.label, (labelCounts.get(r.label) ?? 0) + 1);
    }
  }
  const duplicate = (r: SnapRect | null) =>
    !!r && cleanLabel(r.label) && (labelCounts.get(r.label) ?? 0) > 1;
  const out: LayoutOverlap[] = list
    .filter((r) => layoutRectCorrupt(r) || duplicate(r))
    .map((r) => ({
      a: safeLabel(r?.label),
      b: safeLabel(r?.label),
      overlapW: NaN,
      overlapH: NaN,
      corrupt: true,
      disclosure: duplicate(r) && !layoutRectCorrupt(r)
        ? `Layout rect label "${safeLabel(r?.label)}" is duplicated — overlaps ` +
          'untraceable by label, audit unmeasured for it, not clean; ' +
          'give every rect a unique label before approving the layout.'
        : `Layout rect "${safeLabel(r?.label)}" has corrupt geometry or a ` +
          'corrupt/sensitive label — overlap audit unmeasured for it, not clean; ' +
          'fix the geometry/label before approving the layout.',
    }));
  const sane = list.filter(
    (r): r is SaneRect => !layoutRectCorrupt(r) && !duplicate(r),
  );
  for (let i = 0; i < sane.length; i++) {
    for (let j = i + 1; j < sane.length; j++) {
      const a = sane[i];
      const b = sane[j];
      const overlapW = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapH = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (overlapW > 0 && overlapH > 0) {
        // Batch 98: extents unrounded — 0.4px must not read 0px.
        const extW = Math.round(overlapW * 1000) / 1000;
        const extH = Math.round(overlapH * 1000) / 1000;
        out.push({
          a: a.label,
          b: b.label,
          overlapW: extW,
          overlapH: extH,
          disclosure:
            `Layout overlap: "${a.label}" and "${b.label}" intersect by ` +
            `${fmtPx(extW)}x${fmtPx(extH)}px inside the safe box — ` +
            'they must not render at the same time.',
        });
      }
    }
  }
  return out;
}

/**
 * Violations of the cover∩safe box (x 120..888, y 480..1248 at
 * 1080x1920, scaled) for one rect. Empty = inside. Used for
 * transient animation bounds: the animated box at its worst frame
 * must satisfy the same insets as the resting caption.
 */
export function coverSafeViolations(
  rect: LayoutRect,
  width: number,
  height: number,
): string[] {
  const out: string[] = [];
  const snap = snapRect(rect);
  const label = safeLabel(snap?.label);
  if (!boundedFrame(width, height)) {
    out.push(`frame size corrupt/unbounded — safe-zone check for "${label}" unmeasured, not passed`);
    return out;
  }
  const box = coverSafeTextBox(width, height);
  if (!box) {
    out.push(`frame size ${width}x${height} leaves no positive safe box — safe-zone check for "${label}" unmeasured, not passed`);
    return out;
  }
  if (layoutRectCorrupt(snap)) {
    out.push(`"${label}" has corrupt geometry or a corrupt/sensitive label — safe-zone check unmeasured, not passed`);
    return out;
  }
  const r = snap as SaneRect;
  if (r.x < box.x) out.push(`"${label}" crosses the left safe inset (x=${fmtPx(r.x)} < ${box.x})`);
  if (r.x + r.w > box.right) {
    out.push(`"${label}" crosses the right safe inset (right=${fmtPx(r.x + r.w)} > ${box.right})`);
  }
  if (r.y < box.y) out.push(`"${label}" crosses the cover-band top (y=${fmtPx(r.y)} < ${box.y})`);
  if (r.y + r.h > box.bottom) {
    out.push(`"${label}" crosses the safe-zone bottom (bottom=${fmtPx(r.y + r.h)} > ${box.bottom})`);
  }
  return out;
}

/**
 * Clip box that contains transient caption-animation offsets
 * (glitch ghosts, extrude layers, pop scale, rise/slide) inside
 * the safe insets at every frame. Vertical frames: the cover∩safe
 * box (x 120..888, y 480..1248 @1080x1920). Other aspects have no
 * cover band; their caption column margins are the x insets and
 * the full height is allowed (their resting caption already sits
 * lower than the vertical cover band by design).
 */
export function transientCaptionClipBox(params: {
  frameW: number;
  frameH: number;
  marginL: number;
  marginR: number;
  vertical: boolean;
}): { x1: number; y1: number; x2: number; y2: number } | null {
  // Batch 98: params snapshotted getter-safely — a throwing
  // getter reads corrupt/unmeasured (null), never throws.
  const frameW = safeField(params, 'frameW');
  const frameH = safeField(params, 'frameH');
  const marginL = safeField(params, 'marginL');
  const marginR = safeField(params, 'marginR');
  const vertical = safeField(params, 'vertical');
  if (
    !params || typeof params !== 'object' ||
    !boundedFrame(frameW, frameH) ||
    !Number.isFinite(marginL) || !Number.isFinite(marginR) ||
    (marginL as number) < 0 || (marginR as number) < 0 ||
    (marginL as number) > MAX_FRAME_PX || (marginR as number) > MAX_FRAME_PX ||
    (marginL as number) + (marginR as number) >= (frameW as number) ||
    typeof vertical !== 'boolean'
  ) {
    return null; // corrupt frame/margins: clip geometry unmeasured, never NaN
  }
  if (vertical) {
    const box = coverSafeTextBox(frameW as number, frameH as number);
    if (!box) return null;
    return { x1: box.x, y1: box.y, x2: box.right, y2: box.bottom };
  }
  const clip = {
    x1: Math.round(marginL as number),
    y1: 0,
    x2: Math.round((frameW as number) - (marginR as number)),
    y2: Math.round(frameH as number),
  };
  return clip.x2 > clip.x1 && clip.y2 > clip.y1 ? clip : null;
}

export interface CardSceneSequencing {
  /** Element ids suppressed during the card scene window. */
  suppressedIds: string[];
  overlaps: LayoutOverlap[];
  disclosures: string[];
}

/**
 * Sequencing plan for a card scene (proof-lower / hook paper)
 * sharing the frame with stack elements (rapid title, labels,
 * end card, spoken subtitle): every element whose rect overlaps
 * the paper is suppressed for that scene's window only and
 * returns afterwards — the card owns its scene, no text renders
 * over paper, and nothing is shrunk below its readable floor.
 * Elements that do not overlap (e.g. subtitle under a hook card)
 * keep rendering.
 */
export function planCardSceneSequencing(params: {
  cardLabel: string;
  cardRect: LayoutRect;
  elements: Array<{ id: string; rect: LayoutRect }>;
}): CardSceneSequencing {
  // Batch 98: params/elements/rects snapshotted getter-safely —
  // a throwing getter reads corrupt/rejected, never throws.
  const cardLabel = safeField(params, 'cardLabel');
  const cardRectRaw = safeField(params, 'cardRect');
  const cardSnap = snapRect(cardRectRaw);
  const elementsSnap = safeList(safeField(params, 'elements'), MAX_LAYOUT_RECTS);
  const elements = elementsSnap
    ? elementsSnap.items.map((e) => {
      const rectRaw = safeField(e, 'rect');
      return {
        id: safeField(e, 'id'),
        rectRaw,
        rect: snapRect(rectRaw),
        isObj: !!e && typeof e === 'object',
      };
    })
    : null;
  const cardCorrupt = layoutRectCorrupt(cardSnap);
  // Structural rejection (hunt item 7): duplicate element ids or
  // rect labels (incl. colliding with the card label), corrupt/
  // sensitive ids/labels/card label, or an over-long element list
  // make suppression ambiguous — overlaps match by label, so a
  // collision suppressed the wrong element. Fail closed: every
  // element is suppressed for the card window and disclosed,
  // sensitive text never echoed.
  const structural: string[] = [];
  if (!elements || elementsSnap?.oversize) {
    structural.push(`element list corrupt or over ${MAX_LAYOUT_RECTS} — sequencing unmeasured`);
  }
  if (!cleanLabel(cardLabel)) {
    structural.push('card label corrupt/sensitive (withheld) — sequencing unmeasured');
  }
  const seenIds = new Set<string>();
  const seenLabels = new Set<string>(
    cardSnap && cleanLabel(cardSnap.label) ? [cardSnap.label] : [],
  );
  for (const e of elements ?? []) {
    if (!e.isObj || !cleanLabel(e.id)) {
      structural.push('element id corrupt/sensitive (withheld) — suppression untraceable');
    } else if (seenIds.has(e.id)) {
      structural.push(`duplicate element id "${e.id}" — suppression ambiguous, rejected`);
    } else {
      seenIds.add(e.id);
    }
    const label = e.rect?.label;
    if (cleanLabel(label)) {
      if (seenLabels.has(label)) {
        structural.push(
          `element rect label "${label}" collides with the card/another element — ` +
          'overlaps match by label, so sequencing is ambiguous, rejected',
        );
      } else {
        seenLabels.add(label);
      }
    }
  }
  const list = elements ?? [];
  const overlaps = auditLayoutOverlaps([
    cardRectRaw,
    ...list.map((e) => e.rectRaw),
  ] as LayoutRect[]).filter(
    (o) => o.corrupt || o.a === safeLabel(cardSnap?.label)
      || o.b === safeLabel(cardSnap?.label),
  );
  // Corrupt geometry cannot prove non-overlap: suppress the element
  // for the card window (all elements when the card rect itself is
  // corrupt or the structure is rejected) and disclose, instead of
  // rendering text over paper.
  const rejectAll = structural.length > 0;
  const suppressedIds = [...new Set(list
    .filter(
      (e) =>
        rejectAll || cardCorrupt || layoutRectCorrupt(e.rect) ||
        layoutRectsOverlap(cardRectRaw as LayoutRect, e.rectRaw as LayoutRect),
    )
    .map((e) => e.id)
    .filter((id): id is string => cleanLabel(id)))];
  const disclosures = [
    ...structural.map(
      (reason) =>
        `Card sequencing rejected: ${reason} — every element is hidden during ` +
        'the card scene only; fix the ids/labels before approving.',
    ),
    ...suppressedIds.map((id) => {
      const el = list.find((e) => e.id === id)!;
      const label = safeLabel(el?.rect?.label);
      if (rejectAll || cardCorrupt || layoutRectCorrupt(el?.rect)) {
        return (
          `Corrupt layout geometry (${cardCorrupt ? 'card rect' : `"${label}"`}) — ` +
          `sequenced: "${label}" is hidden during the card scene only because ` +
          'non-overlap cannot be proven from unmeasured geometry; fix the rect before approving.'
        );
      }
      return (
        `${safeLabel(cardLabel)} overlaps the rapid-stack "${label}" — ` +
        `sequenced: "${label}" is hidden during the card scene only ` +
        'so no text renders over the card paper; it returns on the next scene.'
      );
    }),
  ];
  return { suppressedIds, overlaps, disclosures };
}

/**
 * Subtract blocked windows (card scene windows) from a [start,end)
 * event window, returning the remaining sub-windows. Used to
 * sequence persistent rapid title/label events around card scenes
 * instead of emitting one event that renders through them.
 */
export function subtractTimeWindows(
  startSec: number,
  endSec: number,
  blocked: Array<{ startSec: number; endSec: number }>,
): Array<{ startSec: number; endSec: number }> {
  if (
    !Number.isFinite(startSec) || !Number.isFinite(endSec)
    || startSec < 0 || endSec <= startSec || endSec > MAX_WINDOW_SEC
  ) return [];
  // Batch 98: blocked list/windows snapshotted getter-safely —
  // a throwing getter fails closed with no segments.
  const blockedSnap = safeList(blocked, MAX_BLOCKED_WINDOWS);
  if (!blockedSnap || blockedSnap.oversize) return [];
  const windows = blockedSnap.items.map((b) => ({
    isObj: !!b && typeof b === 'object',
    startSec: safeField(b, 'startSec'),
    endSec: safeField(b, 'endSec'),
  }));
  // A corrupt/unbounded blocked window cannot prove any sub-window
  // is clear: fail closed with no segments rather than silently
  // skipping it (a 1e12 window used to return a segment to 1e12).
  if (windows.some((b) => !b.isObj
    || !Number.isFinite(b.startSec) || !Number.isFinite(b.endSec)
    || (b.startSec as number) < 0
    || (b.endSec as number) <= (b.startSec as number)
    || (b.endSec as number) > MAX_WINDOW_SEC)) {
    return [];
  }
  let segments = [{ startSec, endSec }];
  for (const b of windows as Array<{ startSec: number; endSec: number }>) {
    const next: Array<{ startSec: number; endSec: number }> = [];
    for (const seg of segments) {
      if (b.endSec <= seg.startSec || b.startSec >= seg.endSec) {
        next.push(seg);
        continue;
      }
      if (b.startSec > seg.startSec) next.push({ startSec: seg.startSec, endSec: b.startSec });
      if (b.endSec < seg.endSec) next.push({ startSec: b.endSec, endSec: seg.endSec });
    }
    segments = next;
  }
  return segments.filter((seg) => seg.endSec - seg.startSec > 0.001);
}
