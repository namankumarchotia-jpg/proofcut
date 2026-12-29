/**
 * WCAG contrast maths for the glass/neon surfaces (review-fix round).
 *
 * Glass is translucent, so its effective background depends on what is
 * behind it. These helpers composite a translucent fill over a stated
 * backdrop and compute the real ratio, so tests can assert the worst
 * case (light glass over a black backdrop, dark glass over a white
 * one) instead of trusting the comment in index.css.
 *
 * Batch 27 (source fix for the batch-26 probe): channels and alpha are
 * range-checked at every entry point. Previously
 * parseCssRgbAlpha('rgb(999 999 999 / 2)') was accepted and
 * contrastRatio against black returned 482.97 — impossible, WCAG
 * ratios are bounded 1..21 — and alpha "1.2.3" parsed to NaN and
 * composited to NaN channels. Any audit consuming those numbers
 * without range checks could pass on impossible values. Invalid input
 * is rejected (batch 48: null) instead of being clamped/substituted
 * silently; the final ratio is additionally clamped to [1, 21] as a
 * belt against floating-point drift, never as a substitute for the
 * input validation.
 *
 * Batch 48A (batch47 hunt #5): garbage degrades to null (unmeasured)
 * instead of throwing — a throw crashed audits that only needed a
 * disclosed unmeasured verdict, and callers that caught it could
 * still read a missing ratio as passing. Every entry point returns
 * null on corrupt input; callers must treat null as unmeasured,
 * never as a pass. Short hex (#fff) is rejected by name: only
 * #rrggbb is accepted here (loose parsers live in batch24cGuards).
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

function validChannel(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 255;
}
// Batch 95 owner fix 4 (batch94 hunt #4): snapshot channels
// exactly once, getter-safe. A throwing channel/candidate
// accessor degrades null (unmeasured) like every other corrupt
// input — never throws echoing into an audit.
function snapshotRgb(rgb: unknown): Rgb | null {
  try {
    if (!rgb || typeof rgb !== 'object' || Array.isArray(rgb)) return null;
    const c = rgb as Rgb;
    const r = c.r; const g = c.g; const b = c.b;
    return validChannel(r) && validChannel(g) && validChannel(b)
      ? { r, g, b } : null;
  } catch { return null; }
}
function validRgb(rgb: unknown): rgb is Rgb {
  return snapshotRgb(rgb) !== null;
}
function validAlpha(alpha: unknown): alpha is number {
  return typeof alpha === 'number' && Number.isFinite(alpha) && alpha >= 0 && alpha <= 1;
}

/** Parse #rrggbb only. Short hex (#fff) and garbage degrade null. */
export function parseHex(hex: string): Rgb | null {
  const m = typeof hex === 'string' ? /^#([0-9a-f]{6})$/i.exec(hex.trim()) : null;
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
}

/** Parse `rgb(255 255 255 / 0.62)` / `rgb(23 20 43 / 0.88)` CSS fills. */
export function parseCssRgbAlpha(css: string): { rgb: Rgb; alpha: number } | null {
  // Anchored, strict alpha grammar: "1.2.3", "2", "-0.5", "62%" and
  // trailing garbage are rejected rather than partially parsed.
  const m =
    typeof css === 'string'
      ? /^rgb\(\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})\s*\/\s*(0(?:\.\d+)?|1(?:\.0+)?|\.\d+)\s*\)$/.exec(
          css.trim()
        )
      : null;
  if (!m) return null;
  const rgb = { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
  const alpha = Number(m[4]);
  if (!validRgb(rgb) || !validAlpha(alpha)) return null;
  return { rgb, alpha };
}

/** Source-over composite of a translucent fill onto an opaque backdrop. */
export function compositeOver(fill: Rgb, alpha: number, backdrop: Rgb): Rgb | null {
  const f = snapshotRgb(fill);
  const bg = snapshotRgb(backdrop);
  if (!f || !bg || !validAlpha(alpha)) return null;
  const a = alpha;
  return {
    r: f.r * a + bg.r * (1 - a),
    g: f.g * a + bg.g * (1 - a),
    b: f.b * a + bg.b * (1 - a),
  };
}

function channelLuminance(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(rgb: Rgb): number | null {
  const snap = snapshotRgb(rgb);
  if (!snap) return null;
  const { r, g, b } = snap;
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

/** WCAG 2.x contrast ratio, 1..21. Corrupt input degrades null. */
export function contrastRatio(a: Rgb, b: Rgb): number | null {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  if (la === null || lb === null) return null;
  const ratio = (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  if (!Number.isFinite(ratio)) return null;
  // Inputs are already range-checked, so this only absorbs float drift
  // at the 1 / 21 boundaries; it can never mask an impossible input.
  return Math.min(21, Math.max(1, ratio));
}

export const WCAG_AA_TEXT = 4.5;
export const WCAG_AA_LARGE_OR_NON_TEXT = 3;

/**
 * Fallback text colour for a surface: whichever of ink/paper passes AA
 * with the better ratio. Returns null when neither passes — the
 * surface itself must then change (solid fallback), not the text.
 * Invalid background/candidates (including empty candidates)
 * degrade null — the same disclosed-unreadable signal, never a throw
 * and never a guessed pick.
 */
export function pickReadableText(
  background: Rgb,
  candidates: { ink: Rgb; paper: Rgb }
): { choice: 'ink' | 'paper'; ratio: number } | null {
  let ink: Rgb | null = null;
  let paper: Rgb | null = null;
  try {
    if (!candidates || typeof candidates !== 'object') return null;
    ink = snapshotRgb(candidates.ink);
    paper = snapshotRgb(candidates.paper);
  } catch { return null; }
  const bg = snapshotRgb(background);
  if (!bg || !ink || !paper) return null;
  const inkRatio = contrastRatio(ink, bg);
  const paperRatio = contrastRatio(paper, bg);
  if (inkRatio === null || paperRatio === null) return null;
  const best =
    inkRatio >= paperRatio
      ? { choice: 'ink' as const, ratio: inkRatio }
      : { choice: 'paper' as const, ratio: paperRatio };
  return best.ratio >= WCAG_AA_TEXT ? best : null;
}
