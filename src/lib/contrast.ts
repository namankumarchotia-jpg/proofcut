/**
 * WCAG contrast maths for the glass/neon surfaces (review-fix round).
 *
 * Glass is translucent, so its effective background depends on what is
 * behind it. These helpers composite a translucent fill over a stated
 * backdrop and compute the real ratio, so tests can assert the worst
 * case (light glass over a black backdrop, dark glass over a white
 * one) instead of trusting the comment in index.css.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function parseHex(hex: string): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Not a #rrggbb colour: ${hex}`);
  const v = parseInt(m[1], 16);
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
}

/** Parse `rgb(255 255 255 / 0.62)` / `rgb(23 20 43 / 0.88)` CSS fills. */
export function parseCssRgbAlpha(css: string): { rgb: Rgb; alpha: number } {
  const m = /rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([\d.]+)\s*\)/.exec(css);
  if (!m) throw new Error(`Not an rgb(r g b / a) fill: ${css}`);
  return {
    rgb: { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) },
    alpha: Number(m[4]),
  };
}

/** Source-over composite of a translucent fill onto an opaque backdrop. */
export function compositeOver(fill: Rgb, alpha: number, backdrop: Rgb): Rgb {
  const a = Math.min(1, Math.max(0, alpha));
  return {
    r: fill.r * a + backdrop.r * (1 - a),
    g: fill.g * a + backdrop.g * (1 - a),
    b: fill.b * a + backdrop.b * (1 - a),
  };
}

function channelLuminance(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance({ r, g, b }: Rgb): number {
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

/** WCAG 2.x contrast ratio, 1..21. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const WCAG_AA_TEXT = 4.5;
export const WCAG_AA_LARGE_OR_NON_TEXT = 3;

/**
 * Fallback text colour for a surface: whichever of ink/paper passes AA
 * with the better ratio. Returns null when neither passes — the
 * surface itself must then change (solid fallback), not the text.
 */
export function pickReadableText(
  background: Rgb,
  candidates: { ink: Rgb; paper: Rgb }
): { choice: 'ink' | 'paper'; ratio: number } | null {
  const inkRatio = contrastRatio(candidates.ink, background);
  const paperRatio = contrastRatio(candidates.paper, background);
  const best =
    inkRatio >= paperRatio
      ? { choice: 'ink' as const, ratio: inkRatio }
      : { choice: 'paper' as const, ratio: paperRatio };
  return best.ratio >= WCAG_AA_TEXT ? best : null;
}
