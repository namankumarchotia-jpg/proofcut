/**
 * Composition scoring for sourced/stock clips and crop decisions.
 *
 * Paraphrased from the technique backlog entry "Composition overlays
 * (Fibonacci, vanishing point, thirds, frame-in-frame)" (n=1 creator
 * demonstration; the geometry below is standard rule-of-thirds /
 * golden-ratio maths, not a measured engagement claim — no metric is
 * asserted for any score here).
 *
 * Pure functions, no I/O. Subject boxes are frame fractions
 * ({x, y} = top-left, {w, h} = size, each 0..1).
 */

export interface SubjectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type FocalPointKind = 'thirds' | 'spiral' | 'centre' | 'edge' | 'unmeasured';

export interface CompositionScore {
  /**
   * False when the subject box / canvas aspect was corrupt (non-finite,
   * non-positive or >1 size, or clipped by / outside the frame):
   * score/centre are NaN and focalPoint is 'unmeasured' — never a
   * clamped plausible score. Callers must re-measure instead of
   * approving on this.
   */
  measured: boolean;
  /** 0..1 when measured, NaN when not. Heuristic, not a prediction. */
  score: number;
  focalPoint: FocalPointKind;
  /** Subject centre in frame fractions (NaN when unmeasured). */
  centre: { x: number; y: number };
  /** Nearest named focal point the centre was judged against. */
  nearestFocal: { x: number; y: number; kind: Exclude<FocalPointKind, 'edge' | 'unmeasured'> };
  reasons: string[];
}

const PHI = (1 + Math.sqrt(5)) / 2; // 1.618…
const GOLDEN_MINOR = 1 - 1 / PHI; // ≈0.382
const GOLDEN_MAJOR = 1 / PHI; // ≈0.618

export const THIRDS_POINTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 1 / 3, y: 1 / 3 },
  { x: 2 / 3, y: 1 / 3 },
  { x: 1 / 3, y: 2 / 3 },
  { x: 2 / 3, y: 2 / 3 },
];

/**
 * Golden-spiral "eye" positions. A true Fibonacci spiral eye sits at
 * (0.618, 0.382)-style intersections depending on orientation; the four
 * golden-section intersections are the usable focal candidates.
 */
export const SPIRAL_POINTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: GOLDEN_MINOR, y: GOLDEN_MINOR },
  { x: GOLDEN_MAJOR, y: GOLDEN_MINOR },
  { x: GOLDEN_MINOR, y: GOLDEN_MAJOR },
  { x: GOLDEN_MAJOR, y: GOLDEN_MAJOR },
];

// Batch 46 (owner fix 7): focal geometry is frozen — mutating a
// thirds/spiral point must not silently re-score every subject.
for (const point of [...THIRDS_POINTS, ...SPIRAL_POINTS]) Object.freeze(point);
Object.freeze(THIRDS_POINTS);
Object.freeze(SPIRAL_POINTS);

const ASPECT_MIN = 0.1;
const ASPECT_MAX = 10;
const SOURCE_MIN = 16;
const SOURCE_MAX = 7680;
const validAspect = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= ASPECT_MIN && v <= ASPECT_MAX;
const validSourceDim = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= SOURCE_MIN && (v as number) <= SOURCE_MAX;

// Batch 125 (batch124 hunt #4): snapshot params/box/focal fields
// getter-safely — throwing getters read measured:false /
// fits:false / false unmeasured, never throw echoing the
// getter's message, per the never-throw contract.
const CORRUPT_B125 = Symbol('corrupt');
type ReadB125 = unknown | typeof CORRUPT_B125;
const readFieldB125 = (rec: unknown, key: string): ReadB125 => {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return undefined;
  try {
    return (rec as Record<string, unknown>)[key];
  } catch {
    return CORRUPT_B125;
  }
};
const snapshotBoxB125 = (raw: unknown): SubjectBox | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const x = readFieldB125(raw, 'x');
  const y = readFieldB125(raw, 'y');
  const w = readFieldB125(raw, 'w');
  const h = readFieldB125(raw, 'h');
  if ([x, y, w, h].includes(CORRUPT_B125)) return null;
  return { x, y, w, h } as SubjectBox;
};
const snapshotFocalB125 = (raw: unknown): { x: unknown; y: unknown } | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const x = readFieldB125(raw, 'x');
  const y = readFieldB125(raw, 'y');
  if (x === CORRUPT_B125 || y === CORRUPT_B125) return null;
  return { x, y };
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

function normaliseBox(box: SubjectBox): SubjectBox {
  const x = clamp01(box.x);
  const y = clamp01(box.y);
  return {
    x,
    y,
    w: Math.min(clamp01(box.w), 1 - x),
    h: Math.min(clamp01(box.h), 1 - y),
  };
}

/**
 * Aspect-aware distance between two fraction-space points: x is scaled
 * by the canvas aspect so a horizontal offset on a tall 9:16 frame is
 * not over-weighted relative to the same fraction vertically.
 */
function focalDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
  canvasAspect: number,
): number {
  const aspect = canvasAspect > 0 && Number.isFinite(canvasAspect) ? canvasAspect : 9 / 16;
  const dx = (a.x - b.x) * aspect;
  const dy = a.y - b.y;
  const diagonal = Math.sqrt(aspect * aspect + 1);
  return Math.sqrt(dx * dx + dy * dy) / diagonal;
}

/**
 * Corrupt = non-finite, non-positive/>1 size, or not fully in frame.
 * Batch 34: a partially clipped box (x=-0.5, w=1) previously had its
 * origin clamped to 0 while keeping full width, inventing a centre
 * at 0.5 for a visible sliver centred at 0.25 — scored as landing on
 * the centre focal point. The true subject centre is off-frame /
 * unknown, so clipped boxes are unmeasured, never re-centred.
 * (1e-9 epsilon absorbs float dust on boxes that exactly fill frame.)
 */
function subjectBoxCorrupt(raw: SubjectBox | null | undefined): boolean {
  return (
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw) ||
    ![raw.x, raw.y, raw.w, raw.h].every(
      (v) => typeof v === 'number' && Number.isFinite(v),
    ) ||
    raw.w <= 0 || raw.h <= 0 || raw.w > 1 || raw.h > 1 ||
    raw.x < -1e-9 || raw.y < -1e-9 ||
    raw.x + raw.w > 1 + 1e-9 || raw.y + raw.h > 1 + 1e-9
  );
}

export function scoreComposition(params: {
  subjectBox: SubjectBox;
  /** Canvas width / height, e.g. 9/16 ≈ 0.5625 for vertical. */
  canvasAspect: number;
}): CompositionScore {
  // Null/corrupt params degrade to unmeasured, never throw.
  const raw = snapshotBoxB125(readFieldB125(params, 'subjectBox'));
  const canvasAspect = readFieldB125(params, 'canvasAspect');
  const corrupt = subjectBoxCorrupt(raw) || !validAspect(canvasAspect);
  if (corrupt) {
    return {
      measured: false,
      score: NaN,
      focalPoint: 'unmeasured',
      centre: { x: NaN, y: NaN },
      nearestFocal: { x: NaN, y: NaN, kind: 'centre' },
      reasons: [
        'subject box / canvasAspect is corrupt or clipped (non-finite, non-positive or >1 size, not fully in frame, or aspect outside 0.1..10) — ' +
          'composition unmeasured, re-measure before approving; no clamped score or invented centre is reported',
      ],
    };
  }
  const box = normaliseBox(raw as SubjectBox);
  const centre = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const reasons: string[] = [];

  const candidates: Array<{
    x: number;
    y: number;
    kind: Exclude<FocalPointKind, 'edge' | 'unmeasured'>;
    /** Centre placement is legitimate (talking head) but less dynamic. */
    weight: number;
  }> = [
    ...THIRDS_POINTS.map((p) => ({ ...p, kind: 'thirds' as const, weight: 1 })),
    ...SPIRAL_POINTS.map((p) => ({ ...p, kind: 'spiral' as const, weight: 0.97 })),
    { x: 0.5, y: 0.5, kind: 'centre' as const, weight: 0.85 },
  ];

  let best = candidates[0];
  let bestDist = Infinity;
  let bestValue = -Infinity;
  for (const c of candidates) {
    const d = focalDistance(centre, c, canvasAspect as number);
    // Gaussian falloff: on the point ≈ weight, ~0.18 diagonal away ≈ 0.37×.
    const value = c.weight * Math.exp(-((d / 0.16) ** 2));
    if (value > bestValue) {
      bestValue = value;
      best = c;
      bestDist = d;
    }
  }

  let score = bestValue;
  const edgeGap = Math.min(box.x, box.y, 1 - (box.x + box.w), 1 - (box.y + box.h));
  const touchesEdge = edgeGap < 0.02;
  if (touchesEdge) {
    score *= 0.72;
    reasons.push('subject box touches or nearly touches a frame edge (clipping risk)');
  }
  const area = box.w * box.h;
  if (area > 0.8) {
    score *= 0.8;
    reasons.push('subject fills most of the frame; little compositional headroom');
  } else if (area < 0.01) {
    score *= 0.75;
    reasons.push('subject is very small in frame (<1% of area)');
  }

  let focalPoint: FocalPointKind = best.kind;
  if (bestDist > 0.2 && (centre.x < 0.16 || centre.x > 0.84 || centre.y < 0.16 || centre.y > 0.84)) {
    focalPoint = 'edge';
    reasons.push('subject centre sits near a frame edge, away from any focal point');
  } else if (bestDist <= 0.05) {
    reasons.push(`subject centre lands on a ${best.kind} focal point`);
  } else if (bestDist <= 0.12) {
    reasons.push(`subject centre is near a ${best.kind} focal point`);
  } else {
    reasons.push(`subject centre is between focal points (nearest: ${best.kind})`);
  }
  if (best.kind === 'centre' && focalPoint === 'centre') {
    reasons.push('centred placement: fine for talking-head/product hero, less dynamic than thirds');
  }

  return {
    measured: true,
    score: Math.round(clamp01(score) * 1000) / 1000,
    focalPoint,
    centre,
    nearestFocal: { x: best.x, y: best.y, kind: best.kind },
    reasons,
  };
}

export interface CropWindow {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Vertical (default 9:16) crop window biased so the subject centre lands
 * on a thirds/golden focal position inside the crop instead of the
 * centre-crop default. Returned in source pixels, even dimensions
 * (yuv420-safe), clamped fully in-frame. When the subject is wider than
 * the crop, the crop is centred on the subject as far as clamping allows
 * and the caller should expect the subject to overflow — see `fits`.
 */
/**
 * Bounded crop geometry: source dims are integers in 16..7680 and the
 * target aspect in 0.1..10, otherwise the crop is unmeasured (a
 * 1e9x10 source at aspect 1000 previously cropped "measured" at
 * 10000x10). Fallback geometry stays finite, even and in-frame.
 */
function boundedCropGeometry(params: {
  sourceW: number;
  sourceH: number;
  targetAspect?: number;
}): {
  sourceW: number;
  sourceH: number;
  targetAspect: number;
  cropW: number;
  cropH: number;
  dimsMeasured: boolean;
} {
  const rawSourceW = readFieldB125(params, 'sourceW');
  const rawSourceH = readFieldB125(params, 'sourceH');
  const rawTargetAspect = readFieldB125(params, 'targetAspect');
  const dimsMeasured =
    validSourceDim(rawSourceW) &&
    validSourceDim(rawSourceH) &&
    (rawTargetAspect === undefined || validAspect(rawTargetAspect));
  const clampDim = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.min(SOURCE_MAX, Math.max(2, Math.round(v)))
      : 2;
  const sourceW = clampDim(rawSourceW);
  const sourceH = clampDim(rawSourceH);
  const targetAspect = validAspect(rawTargetAspect) ? rawTargetAspect : 9 / 16;
  let cropH = Math.min(sourceH, sourceW / targetAspect);
  let cropW = cropH * targetAspect;
  if (cropW > sourceW) {
    cropW = sourceW;
    cropH = cropW / targetAspect;
  }
  const evenWithin = (v: number, max: number): number =>
    Math.max(2, Math.min(Math.floor(max / 2) * 2 || 2, Math.floor(v / 2) * 2));
  cropW = evenWithin(cropW, sourceW);
  cropH = evenWithin(cropH, sourceH);
  return { sourceW, sourceH, targetAspect, cropW, cropH, dimsMeasured };
}

export function verticalCropWindow(params: {
  sourceW: number;
  sourceH: number;
  subjectBox: SubjectBox;
  /** Target width/height. Default 9/16. */
  targetAspect?: number;
}): CropWindow & { fits: boolean; measured: boolean; subjectFocalFrac: { x: number; y: number } } {
  // Corrupt/out-of-bounds source/subject/aspect: geometry below is a
  // finite fallback only — measured:false + fits:false mean do not
  // render from it. Null params degrade the same way.
  const geo = boundedCropGeometry(params);
  const { sourceW, sourceH, cropW, cropH } = geo;
  const subjectBox = snapshotBoxB125(readFieldB125(params, 'subjectBox'));
  const measured = geo.dimsMeasured && !subjectBoxCorrupt(subjectBox);
  const box = normaliseBox(subjectBox ?? { x: 0, y: 0, w: 0, h: 0 });
  const centre = { x: box.x + box.w / 2, y: box.y + box.h / 2 };

  // Place the subject centre on the thirds line on its own side of the
  // frame (left subject → left third), preserving look-room direction
  // instead of dragging everything to dead centre.
  const focalX = centre.x < 0.5 ? 1 / 3 : 2 / 3;
  const focalY = centre.y < 0.5 ? GOLDEN_MINOR : GOLDEN_MAJOR;

  const idealX = centre.x * sourceW - focalX * cropW;
  const idealY = centre.y * sourceH - focalY * cropH;
  const x = Math.round(Math.min(Math.max(0, idealX), Math.max(0, sourceW - cropW)));
  const y = Math.round(Math.min(Math.max(0, idealY), Math.max(0, sourceH - cropH)));

  const subjectPx = {
    left: box.x * sourceW,
    right: (box.x + box.w) * sourceW,
    top: box.y * sourceH,
    bottom: (box.y + box.h) * sourceH,
  };
  const fits = measured &&
    subjectPx.left >= x - 1 &&
    subjectPx.right <= x + cropW + 1 &&
    subjectPx.top >= y - 1 &&
    subjectPx.bottom <= y + cropH + 1;

  return {
    x,
    y,
    w: cropW,
    h: cropH,
    fits,
    measured,
    subjectFocalFrac: measured
      ? {
          x: cropW > 0 ? (centre.x * sourceW - x) / cropW : 0.5,
          y: cropH > 0 ? (centre.y * sourceH - y) / cropH : 0.5,
        }
      : { x: NaN, y: NaN },
  };
}

export interface FrameInFrameLayout {
  /** Outer frame rect (fractions). Always the full canvas. */
  outer: SubjectBox;
  /** Inner picture rect (fractions) — the "frame within the frame". */
  inner: SubjectBox;
  /** Border thickness as a fraction of canvas width. */
  borderFrac: number;
  /** Where captions may sit without covering the inner picture. */
  captionBand: SubjectBox;
  /**
   * False when params were corrupt (garbage position, non-finite or
   * out-of-bounds aspect, non-object params): geometry is a disclosed
   * default fallback, not the requested layout — do not render from
   * it as if measured.
   */
  measured: boolean;
  /** Clamps/adjustments applied, disclosed rather than silent. */
  reasons: string[];
}

/**
 * Frame-in-frame preset geometry (reaction / list formats): an inset
 * inner picture with a border, leaving a caption band clear of it.
 * Pure geometry; the renderer decides colours.
 *
 * Batch 46 (owner fix 7): the caption band always stays in-frame and
 * clear of the inner picture — a tall inner picture previously put
 * the band at y 0.94..1.04, outside the frame and over the picture.
 * The inner picture shrinks (aspect preserved) to reserve the band.
 * Garbage positions are unmeasured, never silently read as upper.
 */
export function frameInFrameLayout(params?: {
  /** Inner width as a fraction of canvas width. Default 0.78, clamped 0.4..0.94. */
  innerWidthFrac?: number;
  /** Inner aspect w/h. Default 9/16 (vertical picture in vertical canvas). */
  innerAspect?: number;
  /** Canvas aspect w/h. Default 9/16. */
  canvasAspect?: number;
  position?: 'centre' | 'upper' | 'lower';
}): FrameInFrameLayout {
  const reasons: string[] = [];
  let measured = true;
  if (
    params !== undefined &&
    (!params || typeof params !== 'object' || Array.isArray(params))
  ) {
    measured = false;
    reasons.push('layout params corrupt — default geometry only, unmeasured');
  }
  const p = {
    canvasAspect: readFieldB125(params, 'canvasAspect'),
    innerAspect: readFieldB125(params, 'innerAspect'),
    innerWidthFrac: readFieldB125(params, 'innerWidthFrac'),
    position: readFieldB125(params, 'position'),
  };
  const aspectOrDefault = (
    value: unknown,
    name: string,
  ): number => {
    if (value === undefined) return 9 / 16;
    if (!validAspect(value)) {
      measured = false;
      reasons.push(
        `${name} corrupt/outside 0.1..10 — default 9/16 geometry only, unmeasured`,
      );
      return 9 / 16;
    }
    return value;
  };
  const canvasAspect = aspectOrDefault(p.canvasAspect, 'canvasAspect');
  const innerAspect = aspectOrDefault(p.innerAspect, 'innerAspect');
  let innerW = 0.78;
  if (p.innerWidthFrac !== undefined) {
    if (
      typeof p.innerWidthFrac !== 'number' ||
      !Number.isFinite(p.innerWidthFrac)
    ) {
      measured = false;
      reasons.push(
        'innerWidthFrac corrupt — default 0.78 geometry only, unmeasured',
      );
    } else {
      innerW = Math.min(0.94, Math.max(0.4, p.innerWidthFrac));
      if (innerW !== p.innerWidthFrac) {
        reasons.push(
          `innerWidthFrac ${p.innerWidthFrac} clamped to ${innerW} (documented 0.4..0.94 bounds)`,
        );
      }
    }
  }
  let position: 'centre' | 'upper' | 'lower' = 'upper';
  if (p.position !== undefined) {
    if (
      p.position === 'centre' ||
      p.position === 'upper' ||
      p.position === 'lower'
    ) {
      position = p.position as 'centre' | 'upper' | 'lower';
    } else {
      measured = false;
      reasons.push(
        'position unknown — garbage positions never silently read upper; default geometry only, unmeasured',
      );
    }
  }
  // Reserve the caption band: band height 0.1 (0.05 minimum for a
  // tall lower picture), 0.02 gap, frame margins. The inner height
  // cap per position keeps inner + gap + band inside the frame.
  const maxInnerH =
    position === 'centre' ? 0.72 : position === 'lower' ? 0.85 : 0.8;
  // Height fraction: innerH_px = innerW_px / innerAspect; as a
  // fraction of canvas height that is innerW * canvasAspect / innerAspect.
  let innerH = (innerW * canvasAspect) / innerAspect;
  if (innerH > maxInnerH) {
    innerH = maxInnerH;
    // Shrink width with height so the inner aspect is preserved.
    innerW = (innerH * innerAspect) / canvasAspect;
    reasons.push(
      'inner picture shrunk (aspect preserved) so the caption band stays in-frame and clear of it',
    );
  }
  const innerX = (1 - innerW) / 2;
  const innerY =
    position === 'centre'
      ? (1 - innerH) / 2
      : position === 'lower'
        ? 0.96 - innerH
        : 0.06;
  const captionBand: SubjectBox =
    position === 'lower'
      ? {
          x: 0.06,
          y: 0.04,
          w: 0.88,
          h: Math.min(0.1, Math.max(0.05, innerY - 0.06)),
        }
      : { x: 0.06, y: innerY + innerH + 0.02, w: 0.88, h: 0.1 };

  return {
    outer: { x: 0, y: 0, w: 1, h: 1 },
    inner: { x: innerX, y: innerY, w: innerW, h: innerH },
    borderFrac: 0.012,
    captionBand,
    measured,
    reasons,
  };
}

/* ------------------------------------------------------------------ */
/* Vision focal point -> crop (batch 5, workstream C)                  */
/* ------------------------------------------------------------------ */

/** Main-subject centre from stock vision, frame fractions 0..1. */
export interface FocalPoint {
  x: number;
  y: number;
}

export function isValidFocalPoint(value: unknown): value is FocalPoint {
  const f = snapshotFocalB125(value);
  return f !== null && (
    typeof f.x === 'number' && Number.isFinite(f.x) && f.x >= 0 && f.x <= 1 &&
    typeof f.y === 'number' && Number.isFinite(f.y) && f.y >= 0 && f.y <= 1
  );
}

/**
 * Where the focal point should sit inside the vertical crop: on the
 * thirds line on its own side of the frame horizontally (preserving
 * look-room direction) and on a golden line vertically — the same
 * placement verticalCropWindow uses for a subject box.
 */
export function focalTargetFrac(focal: FocalPoint): { x: number; y: number } {
  // A corrupt point invents no thirds/golden target: NaN in, NaN out
  // (NaN previously read as the right/bottom target).
  const snap = snapshotFocalB125(focal);
  if (!snap || !isValidFocalPoint(snap)) return { x: NaN, y: NaN };
  return {
    x: (snap.x as number) < 0.5 ? 1 / 3 : 2 / 3,
    y: (snap.y as number) < 0.5 ? GOLDEN_MINOR : GOLDEN_MAJOR,
  };
}

/**
 * Vertical crop window for a point focal (vision returns a centre, not
 * a box): largest target-aspect rect, offset so the focal point lands
 * on its thirds/golden target inside the crop, clamped in-frame.
 * Centre crop remains the default when no focal point exists — callers
 * must not invent one.
 */
export function cropWindowForFocalPoint(params: {
  sourceW: number;
  sourceH: number;
  focal: FocalPoint;
  targetAspect?: number;
}): CropWindow & { fits: boolean; measured: boolean; subjectFocalFrac: { x: number; y: number } } {
  // Null/corrupt/out-of-bounds params degrade to an unmeasured crop.
  const geo = boundedCropGeometry(params);
  const { sourceW, sourceH, cropW, cropH } = geo;
  const focalSnap = snapshotFocalB125(readFieldB125(params, 'focal'));
  const measured = geo.dimsMeasured
    && focalSnap !== null && isValidFocalPoint(focalSnap);
  const focal = {
    x: clamp01(typeof focalSnap?.x === 'number' ? focalSnap.x : NaN),
    y: clamp01(typeof focalSnap?.y === 'number' ? focalSnap.y : NaN),
  };
  const target = measured
    ? focalTargetFrac(focal)
    : { x: 0.5, y: 0.5 };
  const x = Math.round(
    Math.min(Math.max(0, focal.x * sourceW - target.x * cropW), Math.max(0, sourceW - cropW))
  );
  const y = Math.round(
    Math.min(Math.max(0, focal.y * sourceH - target.y * cropH), Math.max(0, sourceH - cropH))
  );
  const subjectFocalFrac = {
    x: cropW > 0 ? (focal.x * sourceW - x) / cropW : 0.5,
    y: cropH > 0 ? (focal.y * sourceH - y) / cropH : 0.5,
  };
  return {
    x, y, w: cropW, h: cropH,
    measured,
    fits: measured && subjectFocalFrac.x >= 0 && subjectFocalFrac.x <= 1 &&
      subjectFocalFrac.y >= 0 && subjectFocalFrac.y <= 1,
    subjectFocalFrac: measured ? subjectFocalFrac : { x: NaN, y: NaN },
  };
}
