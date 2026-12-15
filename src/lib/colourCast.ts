/**
 * Complementary-colour cast neutralization (backlog entry of the same
 * name, paraphrased; n=1 creator demonstration on concert photos).
 *
 * HONESTY: this is a mean-colour heuristic, not a colour-managed
 * pipeline. A scene whose *content* is legitimately blue (sky, pool)
 * will read as a blue cast. Use it to make mixed-source clips sit
 * together and as a judge consistency check — never as proof a clip is
 * "wrong", and keep the correction opacity capped so a misread cannot
 * wreck the grade. Human approval still gates the render.
 */

export type CastScale = '0-1' | '0-255';

export interface RgbMean {
  r: number;
  g: number;
  b: number;
  /**
   * Batch 46: declared channel scale. Undeclared means are only
   * judged when the scale is unambiguous (a channel >1 can only be
   * 0-255); all-channels-<=1 without a declaration is ambiguous
   * (mid-grey 0-1 vs near-black 0-255) and reads unmeasured.
   */
  scale?: CastScale;
}

export type CastDirection =
  | 'neutral'
  | 'too_blue'
  | 'too_yellow'
  | 'too_green'
  | 'too_magenta'
  | 'too_red'
  | 'too_cyan'
  | 'unmeasured';

export interface CastEstimate {
  /**
   * False when the mean colour was corrupt (non-finite, negative or
   * >255 channel): direction is 'unmeasured', strength/mean/axes are
   * NaN, and no correction may be prescribed from it.
   */
  measured: boolean;
  direction: CastDirection;
  /** 0..1 heuristic strength of the dominant cast axis (NaN if unmeasured). */
  strength: number;
  /** Normalised mean colour actually judged (0..1 per channel). */
  mean: RgbMean;
  /** Signed axis values: +blue/-yellow, +green/-magenta, +red/-cyan. */
  axes: { blueYellow: number; greenMagenta: number; redCyan: number };
  /** Scale the mean was judged on; null when unmeasured. */
  scale: CastScale | null;
}

const NEUTRAL_STRENGTH = 0.04;
/** Hard cap: a soft-light overlay above this stops looking like a fix. */
export const MAX_CORRECTION_OPACITY = 0.35;

const unmeasuredCast = (): CastEstimate => ({
  measured: false,
  direction: 'unmeasured',
  strength: NaN,
  mean: { r: NaN, g: NaN, b: NaN },
  axes: { blueYellow: NaN, greenMagenta: NaN, redCyan: NaN },
  scale: null,
});

export function estimateCast(
  meanColour: RgbMean,
  opts?: { scale?: CastScale },
): CastEstimate {
  // Batch 125 (batch124 hunt #1): throwing mean/opts getters read
  // unmeasured generic, never throw echoing the getter's message.
  try {
    return estimateCastInner(meanColour, opts);
  } catch {
    return unmeasuredCast();
  }
}

function estimateCastInner(
  meanColour: RgbMean,
  opts?: { scale?: CastScale },
): CastEstimate {
  const channels = meanColour && typeof meanColour === 'object'
    ? [meanColour.r, meanColour.g, meanColour.b]
    : [];
  if (channels.length !== 3
    || !channels.every((v) => Number.isFinite(v) && v >= 0)) {
    return unmeasuredCast();
  }
  // Batch 46: scale is declared, not guessed. A channel >1 is
  // unambiguously 0-255; all channels <=1 could be either scale, so
  // without a declaration the cast is unmeasured. A declared 0-255
  // mean with every channel <=1 is likewise ambiguous (the caller
  // almost certainly meant 0-1) and must be re-declared.
  const optScale = opts?.scale;
  const declared = optScale === undefined ? meanColour.scale : optScale;
  if (declared !== undefined && declared !== '0-1' && declared !== '0-255') {
    return unmeasuredCast();
  }
  let scale: CastScale;
  if (declared) {
    scale = declared;
    if (scale === '0-255' && channels.every((v) => v <= 1)) return unmeasuredCast();
  } else if (channels.some((v) => v > 1)) {
    scale = '0-255';
  } else {
    return unmeasuredCast();
  }
  const max = scale === '0-1' ? 1 : 255;
  if (channels.some((v) => v > max)) return unmeasuredCast();
  const [r, g, b] = channels.map((v) => v / max);
  const mean = { r, g, b };
  const axes = {
    blueYellow: b - (r + g) / 2,
    greenMagenta: g - (r + b) / 2,
    redCyan: r - (g + b) / 2,
  };
  const entries: Array<[keyof typeof axes, CastDirection, CastDirection]> = [
    ['blueYellow', 'too_blue', 'too_yellow'],
    ['greenMagenta', 'too_green', 'too_magenta'],
    ['redCyan', 'too_red', 'too_cyan'],
  ];
  let direction: CastDirection = 'neutral';
  let strength = 0;
  for (const [axis, positive, negative] of entries) {
    const value = axes[axis];
    // Scale by scene brightness so a dark scene's small absolute offsets
    // are not read as a huge cast, and vice versa.
    const brightness = Math.max(0.08, (r + g + b) / 3);
    const s = Math.min(1, Math.abs(value) / (brightness * 1.6));
    if (s > strength) {
      strength = s;
      direction = value >= 0 ? positive : negative;
    }
  }
  if (strength < NEUTRAL_STRENGTH) direction = 'neutral';
  return { measured: true, direction, strength: Math.round(strength * 1000) / 1000, mean, axes, scale };
}

/**
 * Batch 46: a cast estimate is only usable if it re-derives from
 * its own normalised mean — forged direction/strength/axes (or a
 * direction string outside the enum, which used to throw on
 * COMPLEMENT[direction].slice) degrade to unmeasured, never throw
 * and never prescribe a correction.
 */
function usableCastSnapshot(cast: CastEstimate): CastEstimate | null {
  // Batch 125: snapshot every field getter-safely — a throwing
  // cast/mean/axes getter is unusable, never a throw echoing.
  try {
    if (!cast || typeof cast !== 'object' || cast.measured !== true) return null;
    const direction = cast.direction;
    const strength = cast.strength;
    const rawMean = cast.mean;
    const rawAxes = cast.axes;
    if (!['neutral', 'too_blue', 'too_yellow', 'too_green', 'too_magenta',
      'too_red', 'too_cyan'].includes(direction)) return null;
    if (!Number.isFinite(strength) || strength < 0 || strength > 1) return null;
    if (!rawMean || typeof rawMean !== 'object') return null;
    const mean = { r: rawMean.r, g: rawMean.g, b: rawMean.b };
    if (![mean.r, mean.g, mean.b]
      .every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) return null;
    if (!rawAxes || typeof rawAxes !== 'object') return null;
    const axes = {
      blueYellow: rawAxes.blueYellow,
      greenMagenta: rawAxes.greenMagenta,
      redCyan: rawAxes.redCyan,
    };
    if (![axes.blueYellow, axes.greenMagenta, axes.redCyan]
      .every((v) => Number.isFinite(v) && v >= -1 && v <= 1)) return null;
    const rederived = estimateCast(mean, { scale: '0-1' });
    const usable = rederived.measured
      && rederived.direction === direction
      && Math.abs(rederived.strength - strength) <= 0.001
      && Math.abs(rederived.axes.blueYellow - axes.blueYellow) <= 0.001
      && Math.abs(rederived.axes.greenMagenta - axes.greenMagenta) <= 0.001
      && Math.abs(rederived.axes.redCyan - axes.redCyan) <= 0.001;
    // Plain snapshot: callers never re-read the caller's getters,
    // so a stateful getter cannot swap in screened text later.
    return usable
      ? { measured: true, direction, strength, mean, axes, scale: '0-1' }
      : null;
  } catch {
    return null;
  }
}

/** Complementary overlay colour per cast (too blue → yellow, etc.). */
const COMPLEMENT: Record<Exclude<CastDirection, 'neutral' | 'unmeasured'>, string> = {
  too_blue: '#FFD84D', // yellow
  too_yellow: '#4D7DFF', // blue
  too_green: '#C44DFF', // purple/magenta
  too_magenta: '#4DFF7D', // green
  too_red: '#4DFFF2', // cyan
  too_cyan: '#FF4D4D', // red
};

export interface CastCorrection {
  overlayColour: string | null;
  /** 0..MAX_CORRECTION_OPACITY, scaled by cast strength. */
  opacity: number;
  /**
   * filter_complex fragment: splits the input, fills one branch with the
   * complementary colour and soft-light blends it back. Labels are
   * parameterisable so serverRender can splice it into its graph.
   * Empty string when the cast is neutral (no correction needed).
   */
  ffmpegFilter: string;
  note: string;
}

/** Plain ffmpeg stream labels only — never spliced raw unchecked. */
const LABEL_RE = /^[A-Za-z0-9_:.-]{1,32}$/;
const RESERVED_LABELS = new Set(['castbase', 'castsrc', 'castover', 'castbasefmt']);

export function complementaryCorrection(
  cast: CastEstimate,
  opts?: { inputLabel?: string; outputLabel?: string; maxOpacity?: number },
): CastCorrection {
  // Batch 125 (batch124 hunt #1): throwing cast/label/opts getters
  // read no-correction generic, never throw echoing.
  try {
    return complementaryCorrectionInner(cast, opts);
  } catch {
    return {
      overlayColour: null,
      opacity: 0,
      ffmpegFilter: '',
      note: 'cast/label input is corrupt (throwing getter or unreadable field, value withheld); no complementary overlay prescribed — re-measure the mean colour first',
    };
  }
}

function complementaryCorrectionInner(
  cast: CastEstimate,
  opts?: { inputLabel?: string; outputLabel?: string; maxOpacity?: number },
): CastCorrection {
  const rawInputLabel = opts?.inputLabel;
  const rawOutputLabel = opts?.outputLabel;
  const inputLabel = rawInputLabel === undefined ? '0:v' : rawInputLabel;
  const outputLabel = rawOutputLabel === undefined ? 'vcast' : rawOutputLabel;
  const rawCap = opts?.maxOpacity;
  const cap = rawCap === undefined
    ? MAX_CORRECTION_OPACITY
    : typeof rawCap === 'number' && Number.isFinite(rawCap)
      ? Math.min(MAX_CORRECTION_OPACITY, Math.max(0, rawCap))
      : NaN;
  // Batch 46: labels are validated before they enter the filter
  // graph — "0:v];evil[" used to break out of the label (filter
  // injection for any caller passing untrusted labels). Reserved
  // internal labels and input==output would corrupt the graph too.
  if (typeof inputLabel !== 'string' || !LABEL_RE.test(inputLabel)
    || typeof outputLabel !== 'string' || !LABEL_RE.test(outputLabel)
    || RESERVED_LABELS.has(inputLabel) || RESERVED_LABELS.has(outputLabel)
    || inputLabel === outputLabel) {
    return {
      overlayColour: null,
      opacity: 0,
      ffmpegFilter: '',
      note: 'ffmpeg input/output label is not a plain stream label (or collides with the correction graph); no filter prescribed — labels are never spliced raw into a filter graph',
    };
  }
  // Never prescribe a correction from an unmeasured/corrupt/forged
  // cast, and never let a corrupt opacity cap through as NaN.
  const usable = usableCastSnapshot(cast);
  if (!usable || !Number.isFinite(cap)) {
    return {
      overlayColour: null,
      opacity: 0,
      ffmpegFilter: '',
      note: 'cast is unmeasured/corrupt (or opacity cap is non-finite); no complementary overlay prescribed — re-measure the mean colour first',
    };
  }
  if (usable.direction === 'neutral' || usable.strength < NEUTRAL_STRENGTH) {
    return {
      overlayColour: null,
      opacity: 0,
      ffmpegFilter: '',
      note: 'mean colour is near-neutral; no complementary overlay applied',
    };
  }
  const overlayColour = COMPLEMENT[usable.direction as Exclude<CastDirection, 'neutral' | 'unmeasured'>];
  const opacity = Math.round(Math.min(cap, usable.strength * 0.55) * 1000) / 1000;
  const hex = `0x${overlayColour.slice(1)}`;
  // Both blend branches must share size/format: the overlay branch is a
  // split of the input filled with the complement, so size always matches.
  const ffmpegFilter =
    `[${inputLabel}]split=2[castbase][castsrc];` +
    `[castsrc]drawbox=x=0:y=0:w=iw:h=ih:color=${hex}@1:t=fill,format=rgb24[castover];` +
    `[castbase]format=rgb24[castbasefmt];` +
    `[castover][castbasefmt]blend=all_mode=softlight:all_opacity=${opacity.toFixed(3)},format=yuv420p[${outputLabel}]`;
  return {
    overlayColour,
    opacity,
    ffmpegFilter,
    note:
      `soft-light ${overlayColour} overlay at ${opacity} opacity against a ` +
      `${usable.direction.replace('_', ' ')} cast (mean-colour heuristic; check by eye)`,
  };
}

export interface CastConsistencyIssue {
  sceneIndex: number;
  previousSceneIndex: number;
  severity: 'warn' | 'block';
  message: string;
  divergence: number;
}

/**
 * Judge check: adjacent scenes whose casts diverge sharply will read as
 * a colour jump at the cut. Accepts raw means or prior estimates.
 * `block` is reserved for opposite-direction strong casts; it is a
 * flag for human review, not an automatic render refusal.
 */
export const CAST_AUDIT_MAX_SCENES = 30;
export const CAST_DIVERGENCE_THRESHOLD_MAX = 0.5;

export function castConsistencyAudit(
  sceneCasts: Array<RgbMean | CastEstimate>,
  opts?: { divergenceThreshold?: number; scale?: CastScale },
): CastConsistencyIssue[] {
  // Batch 125 (batch124 hunt #1): throwing audit-element/opts
  // getters read block-generic unmeasured, never throw echoing.
  try {
    return castConsistencyAuditInner(sceneCasts, opts);
  } catch {
    return [{
      sceneIndex: 0,
      previousSceneIndex: -1,
      severity: 'block',
      divergence: NaN,
      message:
        'colour cast consistency is unmeasured: audit input is corrupt '
        + '(throwing getter or unreadable field, value withheld) — no seam '
        + 'was judged, not a clean audit; supply per-scene mean colours '
        + 'with a declared scale',
    }];
  }
}

function castConsistencyAuditInner(
  sceneCasts: Array<RgbMean | CastEstimate>,
  opts?: { divergenceThreshold?: number; scale?: CastScale },
): CastConsistencyIssue[] {
  const unmeasured = (message: string): CastConsistencyIssue[] => [{
    sceneIndex: 0,
    previousSceneIndex: -1,
    severity: 'block',
    divergence: NaN,
    message,
  }];
  // Batch 46: null/empty/single/oversize lists disclose unmeasured
  // instead of auditing clean-by-absence ([]), and the threshold is
  // bounded — 1000 used to audit opposite casts clean, and a corrupt
  // threshold silently defaulted.
  if (!Array.isArray(sceneCasts) || sceneCasts.length < 2) {
    return unmeasured(
      'colour cast consistency is unmeasured: fewer than two scene casts supplied — no seam was judged, not a clean audit; supply per-scene mean colours with a declared scale',
    );
  }
  if (sceneCasts.length > CAST_AUDIT_MAX_SCENES) {
    return unmeasured(
      `colour cast consistency is unmeasured: ${sceneCasts.length} scenes over the ${CAST_AUDIT_MAX_SCENES}-scene bound — audit is bounded, split the reel`,
    );
  }
  // Batch 125: snapshot opts once and never interpolate the raw
  // threshold — a screened string (or screened/throwing toString
  // object) threshold used to echo verbatim in this message
  // (12 of 12). The value is withheld generic; only a finite
  // number in 0..0.5 is judged.
  const rawThreshold = opts?.divergenceThreshold;
  const declaredScale = opts?.scale;
  const threshold = rawThreshold === undefined ? 0.22 : rawThreshold;
  if (typeof threshold !== 'number' || !Number.isFinite(threshold)
    || threshold < 0 || threshold > CAST_DIVERGENCE_THRESHOLD_MAX) {
    return unmeasured(
      `colour cast consistency is unmeasured: divergenceThreshold is corrupt/outside 0–${CAST_DIVERGENCE_THRESHOLD_MAX} (value withheld) — a huge/corrupt threshold never audits opposite casts clean`,
    );
  }
  const estimates = sceneCasts.map((c) => {
    const est = c && typeof c === 'object' && 'direction' in c
      ? c as CastEstimate
      : estimateCast(c as RgbMean, { scale: declaredScale });
    return usableCastSnapshot(est) ?? unmeasuredCast();
  });
  const issues: CastConsistencyIssue[] = [];
  // An unmeasured/forged scene is a block finding, not a clean seam.
  estimates.forEach((est, i) => {
    if (!est.measured) {
      issues.push({
        sceneIndex: i,
        previousSceneIndex: i - 1,
        severity: 'block',
        divergence: NaN,
        message:
          `scene ${i + 1} colour cast is unmeasured/corrupt — consistency cannot be judged ` +
          'and no correction may be prescribed; re-measure its mean colour with a declared scale',
      });
    }
  });
  for (let i = 1; i < estimates.length; i++) {
    const prev = estimates[i - 1];
    const cur = estimates[i];
    if (!prev.measured || !cur.measured) continue; // already block-flagged
    const divergence = Math.sqrt(
      (prev.axes.blueYellow - cur.axes.blueYellow) ** 2 +
        (prev.axes.greenMagenta - cur.axes.greenMagenta) ** 2 +
        (prev.axes.redCyan - cur.axes.redCyan) ** 2,
    );
    if (divergence <= threshold) continue;
    const opposite =
      prev.direction !== 'neutral' &&
      cur.direction !== 'neutral' &&
      prev.direction !== cur.direction &&
      prev.strength > 0.15 &&
      cur.strength > 0.15;
    issues.push({
      sceneIndex: i,
      previousSceneIndex: i - 1,
      severity: opposite ? 'block' : 'warn',
      divergence: Math.round(divergence * 1000) / 1000,
      message:
        `colour cast jumps between scene ${i} (${prev.direction}, strength ${prev.strength}) ` +
        `and scene ${i + 1} (${cur.direction}, strength ${cur.strength}); ` +
        'apply complementary correction or re-grade so the cut does not read as a colour jump',
    });
  }
  return issues;
}
