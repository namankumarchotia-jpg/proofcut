/**
 * Rendered-frame pixel sampling, dry (batch 23C, 14 Dec 2026).
 *
 * Batch 22B built the night luminance audit (nightLuminance.ts) and
 * the rapid-stack geometry audit (layout arithmetic), but both stop
 * short of pixels: night had no sampler feeding it frame samples,
 * and geometry was renderer inputs, not rendered output. This module
 * is the missing sampler + pixel geometry check. It consumes pixel
 * grids supplied by the caller (e.g. frames extracted from a local
 * render and downscaled); it renders nothing, calls no provider,
 * and invents no pixels.
 *
 * Fail-closed contract (binding, same as batch 22B):
 * - No grid / too few valid pixels = UNMEASURED, verdict
 *   'unmeasured', never a pass by default.
 * - Invalid luminance values (NaN, outside 0..1, null) are excluded
 *   and counted; a grid under the coverage floor is unmeasured, not
 *   averaged over its surviving corner.
 * - The pixel geometry check detects luminance-spread "ink" inside
 *   the layout text zones. It is NOT OCR: busy background texture
 *   can mimic ink, and text in a zone this module does not know
 *   about is invisible to it. The disclosure says so every time.
 */
import type {
  NightLuminanceAudit,
  SceneLuminanceSample,
} from './nightLuminance';
import { guardedStrictNight } from './batch30Wiring';
import { TEXT_SAFE_INSETS, LAYOUT_FRAME_W, LAYOUT_FRAME_H } from './layoutSafeZones';

/** Minimum share of valid pixels for a grid to count as measured. */
export const PIXEL_GRID_MIN_COVERAGE = 0.5;
/** Ink = pixel luminance far from its zone median (text vs ground). */
export const PIXEL_INK_DEVIATION = 0.35;
/** Text-evidence ink band inside a zone: below = no text rendered,
 *  above = saturated/whiteout surface, not readable text. */
export const PIXEL_INK_MIN_SHARE = 0.003;
export const PIXEL_INK_MAX_SHARE = 0.45;
/** WCAG large-text AA contrast floor, applied to p98 vs p02 zone
 *  luminance (extreme percentiles: caption text is often <10% of
 *  zone pixels, so p10/p90 reads flat on real renders). */
export const PIXEL_TEXT_CONTRAST_MIN = 3;
/** Batch 73 owner fix (batch72 hunt #6): hard bounds checked
 * before any scan/sort/allocation — grid pixels, raw value
 * lists and per-run frame lists past these are unmeasured,
 * never mapped unbounded. Downscaled grids are the contract. */
export const PIXEL_GRID_MAX_PIXELS = 1_048_576;
export const PIXEL_MAX_FRAMES = 120;

export interface PixelGrid {
  width: number;
  height: number;
  /** Row-major relative luminance 0..1; null/invalid = unsampled. */
  luminance: readonly (number | null)[];
  /** Where the pixels came from, carried into every disclosure. */
  provenance: string;
}

const validLum = (v: number | null | undefined): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

/* Batch 47 source fix (batch46 item 5): integer bounded geometry,
   exact byte length, validated provenance (never echoed sensitive),
   non-opaque alpha excluded as unsampled, coverage capped at 1,
   forged grids unmeasured, zones frozen, null degrades. */
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE_RE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const DIGIT_BASES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10];
const DIGIT_FOLD: Record<string, string> = {};
for (const base of DIGIT_BASES) {
  for (let d = 0; d <= 9; d++) DIGIT_FOLD[String.fromCodePoint(base + d)] = String(d);
}
function sensitivePattern(text: string): boolean {
  const folded = text.replace(/./gu, (ch) => DIGIT_FOLD[ch] ?? ch);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(folded);
}
/** Provenance is carried into disclosures, so it must be a short,
 *  clean, non-sensitive label — anything else is withheld whole. */
const PROVENANCE_UNSAFE = /\bguarantee[ds]?\b|guar[a4]nteed|\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b|ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
function validProvenance(v: unknown): v is string {
  // Guarantee/clearance/injection/dotted-phone provenance is
  // withheld whole, never echoed into a disclosure (batch73).
  return typeof v === 'string' && v.trim().length > 0 && v.length <= 200
    && !INVISIBLE_RE.test(v) && !sensitivePattern(v)
    && !PROVENANCE_UNSAFE.test(v);
}
const PROVENANCE_WITHHELD = 'provenance withheld (invalid/sensitive)';
const intDim = (v: unknown, min: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= 7680;

/** WCAG relative luminance of one sRGB triple (0..255 channels). */
export function relativeLuminanceOfRgb(r: number, g: number, b: number): number {
  // Corrupt channels are invalid luminance (NaN, excluded downstream),
  // never clamped into an invented black/white reading.
  if (![r, g, b].every((c) => Number.isFinite(c) && c >= 0 && c <= 255)) return Number.NaN;
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/**
 * Build a luminance grid from raw RGB(A) bytes (e.g. an ffmpeg
 * rawvideo frame). A byte length that does not match width*height
 * yields an empty grid (unmeasured downstream), never a guess.
 */
export function pixelGridFromRgbBytes(params: {
  width: number;
  height: number;
  bytes: Uint8Array;
  bytesPerPixel?: 3 | 4;
  provenance: string;
}): PixelGrid {
  try {
    return pixelGridFromRgbBytesInner(params);
  } catch {
    return {
      width: 0, height: 0, luminance: [],
      provenance: 'grid empty, unmeasured: frame params corrupt (throwing input)',
    };
  }
}

function pixelGridFromRgbBytesInner(params: {
  width: number;
  height: number;
  bytes: Uint8Array;
  bytesPerPixel?: 3 | 4;
  provenance: string;
}): PixelGrid {
  const empty = (reason: string): PixelGrid => ({
    width: 0,
    height: 0,
    luminance: [],
    provenance: `grid empty, unmeasured: ${reason}`,
  });
  if (!isRec(params)) return empty('frame params missing/corrupt');
  const provenanceOk = validProvenance(params.provenance);
  const label = provenanceOk ? params.provenance : PROVENANCE_WITHHELD;
  if (!intDim(params.width, 1) || !intDim(params.height, 1)) {
    return empty(`width/height not integers in 1..7680 (${label})`);
  }
  const bpp = params.bytesPerPixel ?? 3;
  if (bpp !== 3 && bpp !== 4) {
    return empty(`bytesPerPixel must be 3 or 4 (${label})`);
  }
  if (!(params.bytes instanceof Uint8Array)) {
    return empty(`bytes missing/not a Uint8Array (${label})`);
  }
  if (!provenanceOk) return empty(PROVENANCE_WITHHELD);
  if (params.width * params.height > PIXEL_GRID_MAX_PIXELS) {
    return empty(`grid pixels over bound ${PIXEL_GRID_MAX_PIXELS} — downscale before sampling (${label})`);
  }
  const expected = params.width * params.height * bpp;
  if (params.bytes.length !== expected) {
    return empty(
      `byte length ${params.bytes.length} != expected ${expected} ` +
      `for ${params.width}x${params.height}x${bpp} (${label})`,
    );
  }
  const luminance: (number | null)[] = new Array(params.width * params.height);
  let nonOpaque = 0;
  for (let i = 0; i < luminance.length; i++) {
    const o = i * bpp;
    // Alpha is not composited here: a non-opaque pixel's RGB is not
    // what a viewer sees (transparent white must not read luminance
    // 1), so it is unsampled (null) and counted in the provenance.
    if (bpp === 4 && params.bytes[o + 3] < 250) {
      luminance[i] = null;
      nonOpaque++;
      continue;
    }
    luminance[i] =
      Math.round(
        relativeLuminanceOfRgb(params.bytes[o], params.bytes[o + 1], params.bytes[o + 2]) *
          1000
      ) / 1000;
  }
  return {
    width: params.width,
    height: params.height,
    luminance,
    provenance: nonOpaque
      ? `${params.provenance} (${nonOpaque} non-opaque pixel(s) excluded as unsampled; alpha not composited)`
      : params.provenance,
  };
}

export interface LuminanceStats {
  measured: boolean;
  validPixels: number;
  totalPixels: number;
  coverage: number;
  mean: number | null;
  p95: number | null;
  disclosure: string;
}

function percentile(sorted: readonly number[], q: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Mean/p95 luminance of a grid or raw sample list, fail-closed. */
export function luminanceStats(
  values: readonly (number | null)[],
  totalPixels?: number
): LuminanceStats {
  try {
    return luminanceStatsInner(values, totalPixels);
  } catch {
    return {
      measured: false, validPixels: 0, totalPixels: 0, coverage: 0,
      mean: null, p95: null,
      disclosure: 'luminance UNMEASURED: corrupt (throwing) sample input; absent pixels are never assumed dark or bright',
    };
  }
}

function luminanceStatsInner(
  values: readonly (number | null)[],
  totalPixels: number = Array.isArray(values) ? values.length : 0
): LuminanceStats {
  // Bound before scanning/sorting: an over-bound list is
  // unmeasured whole, never partially averaged (batch73).
  if (Array.isArray(values) && values.length > PIXEL_GRID_MAX_PIXELS) {
    return {
      measured: false, validPixels: 0,
      totalPixels: Number.isInteger(totalPixels) ? totalPixels : 0,
      coverage: 0, mean: null, p95: null,
      disclosure: `luminance UNMEASURED: ${values.length} supplied values over bound ${PIXEL_GRID_MAX_PIXELS}; downscale before sampling`,
    };
  }
  const list = Array.isArray(values) ? values : [];
  const valid = list.filter(validLum);
  // A total below the supplied value count (or non-integer/corrupt)
  // is forged geometry: coverage must never exceed 1 or read
  // measured. Report it unmeasured with coverage capped at 1.
  const totalOk = Number.isInteger(totalPixels)
    && totalPixels <= PIXEL_GRID_MAX_PIXELS
    && totalPixels >= list.length
    && (list.length > 0 || totalPixels === 0);
  const rawCoverage = totalOk && totalPixels > 0 ? valid.length / totalPixels : 0;
  const coverage = Math.min(1, rawCoverage);
  if (!totalOk || !valid.length || coverage < PIXEL_GRID_MIN_COVERAGE) {
    return {
      measured: false,
      validPixels: valid.length,
      totalPixels: Number.isInteger(totalPixels) ? totalPixels : 0,
      coverage: round3(coverage),
      mean: null,
      p95: null,
      disclosure: !totalOk
        ? `luminance UNMEASURED: totalPixels ${String(totalPixels)} corrupt or below ` +
          `${list.length} supplied values; coverage capped at 1, never measured on forged totals`
        : `luminance UNMEASURED: ${valid.length}/${totalPixels} valid pixels ` +
          `(coverage ${round3(coverage)} < floor ${PIXEL_GRID_MIN_COVERAGE}); ` +
          'absent pixels are never assumed dark or bright',
    };
  }
  const sorted = [...valid].sort((a, b) => a - b);
  return {
    measured: true,
    validPixels: valid.length,
    totalPixels,
    coverage: round3(coverage),
    mean: round3(valid.reduce((s, v) => s + v, 0) / valid.length),
    p95: round3(percentile(sorted, 0.95)),
    disclosure: `luminance measured on ${valid.length}/${totalPixels} pixels (coverage ${round3(coverage)})`,
  };
}

export interface SceneFrameInput {
  sceneNumber: number;
  durationSec: number;
  /** Rendered frame grid for this scene, when one was extracted. */
  grid?: PixelGrid | null;
  /** Or raw per-pixel luminance samples without geometry. */
  luminanceSamples?: readonly (number | null)[] | null;
}

/**
 * Convert per-scene frame grids/samples into the SceneLuminanceSample
 * list auditNightLuminance consumes. Scenes without usable pixels
 * stay 'declared_only' with no values = unmeasured in the audit,
 * which then fails closed (partial measurement cannot pass).
 */
export function sceneLuminanceSamplesFromFrames(
  frames: readonly SceneFrameInput[]
): { samples: SceneLuminanceSample[]; perScene: LuminanceStats[] } {
  try {
    return sceneLuminanceSamplesInner(frames);
  } catch {
    return { samples: [], perScene: [] };
  }
}

function sceneLuminanceSamplesInner(
  frames: readonly SceneFrameInput[]
): { samples: SceneLuminanceSample[]; perScene: LuminanceStats[] } {
  const perScene: LuminanceStats[] = [];
  const list = Array.isArray(frames) ? frames : [];
  // Over-bound frame list: unmeasured whole, never mapped (batch73).
  if (list.length > PIXEL_MAX_FRAMES) return { samples: [], perScene: [] };
  const samples = list.map((frame) => {
    const f = (isRec(frame) ? frame : {}) as unknown as SceneFrameInput;
    const stats = f.grid && gridShapeError(f.grid, 1) === null
      ? luminanceStats(f.grid.luminance, f.grid.width * f.grid.height)
      : Array.isArray(f.luminanceSamples)
        ? luminanceStats(f.luminanceSamples)
        : luminanceStats([], 0);
    perScene.push(stats);
    if (!stats.measured) {
      return {
        sceneNumber: f.sceneNumber,
        durationSec: f.durationSec,
        meanLuminance: null,
        p95Luminance: null,
        source: 'declared_only' as const,
      };
    }
    return {
      sceneNumber: f.sceneNumber,
      durationSec: f.durationSec,
      meanLuminance: stats.mean,
      p95Luminance: stats.p95,
      source: 'frame_sample' as const,
    };
  });
  return { samples, perScene };
}

/** Night audit straight from rendered-frame inputs (dry). */
export function auditNightFromFrames(
  frames: readonly SceneFrameInput[]
): { audit: NightLuminanceAudit; perScene: LuminanceStats[] } {
  try {
    return auditNightFromFramesInner(frames);
  } catch {
    return {
      audit: {
        measured: false, brightShare: null, glareScenes: [],
        unmeasuredScenes: [], luminanceJumps: [],
        verdict: 'unmeasured',
        issues: ['night check UNMEASURED: corrupt (throwing) frame input'],
        disclosure: 'night check UNMEASURED dry: corrupt (throwing) frame input',
      },
      perScene: [],
    };
  }
}

function auditNightFromFramesInner(
  frames: readonly SceneFrameInput[]
): { audit: NightLuminanceAudit; perScene: LuminanceStats[] } {
  const list = Array.isArray(frames) ? frames : [];
  if (list.length > PIXEL_MAX_FRAMES) {
    return {
      audit: {
        measured: false, brightShare: null, glareScenes: [],
        unmeasuredScenes: [], luminanceJumps: [],
        verdict: 'unmeasured',
        issues: [`night check UNMEASURED: ${list.length} frames over bound ${PIXEL_MAX_FRAMES}`],
        disclosure: `night check UNMEASURED dry: frame list over bound ${PIXEL_MAX_FRAMES}, never mapped unbounded`,
      },
      perScene: [],
    };
  }
  const { samples, perScene } = sceneLuminanceSamplesFromFrames(list);
  // Batch 30: strict night audit — duplicate/corrupt-duration/
  // invented-source samples and missing scenes block instead of
  // passing with an unmeasured share. The legacy audit shape is
  // preserved for panel consumers: a strict block reads measured=
  // false, brightShare=null, verdict='fail' with the issues named,
  // so no consumer can quote a night pass from corrupt samples.
  const strict = guardedStrictNight(
    samples,
    list.map((f) => (isRec(f) ? (f as unknown as SceneFrameInput).sceneNumber : Number.NaN)),
  );
  if (strict.audit) return { audit: strict.audit, perScene };
  return {
    audit: {
      measured: false,
      brightShare: null,
      glareScenes: [],
      unmeasuredScenes: samples.map((s) => s.sceneNumber),
      luminanceJumps: [],
      verdict: strict.verdict === 'unmeasured' ? 'unmeasured' : 'fail',
      issues: strict.issues,
      disclosure:
        `night check ${strict.verdict.toUpperCase()} dry: ${strict.issues.join(' ')}`,
    },
    perScene,
  };
}

/* ------------------------------------------------------------------ */
/* Pixel geometry: text-zone ink/contrast evidence from a frame grid.  */
/* ------------------------------------------------------------------ */

/**
 * Layout text zones as frame fractions (layoutSafeZones, 1080x1920):
 * card zone y 480..880, caption block y 896..1144, subtitle zone
 * y 1140..1248; x inside the safe insets (120..888).
 */
export const PIXEL_TEXT_ZONES = [
  { id: 'card', y0: 480 / LAYOUT_FRAME_H, y1: 880 / LAYOUT_FRAME_H },
  { id: 'caption', y0: 896 / LAYOUT_FRAME_H, y1: 1144 / LAYOUT_FRAME_H },
  { id: 'subtitle', y0: 1140 / LAYOUT_FRAME_H, y1: 1248 / LAYOUT_FRAME_H },
] as const;

for (const zone of PIXEL_TEXT_ZONES) Object.freeze(zone);
Object.freeze(PIXEL_TEXT_ZONES);

/** Forged-grid gate: exact integer geometry, luminance length exactly
 *  width*height, every cell null or finite 0..1, clean provenance.
 *  Returns the unmeasured reason, or null when the shape is sound. */
function gridShapeError(grid: unknown, minDim = 16): string | null {
  if (!isRec(grid)) return 'no frame pixel grid supplied';
  if (!intDim(grid.width, minDim) || !intDim(grid.height, minDim)) {
    return `grid width/height not integers in ${minDim}..7680 — geometry unmeasured`;
  }
  if ((grid.width as number) * (grid.height as number) > PIXEL_GRID_MAX_PIXELS) {
    return `grid pixels over bound ${PIXEL_GRID_MAX_PIXELS} — downscale before sampling, geometry unmeasured`;
  }
  if (!Array.isArray(grid.luminance)
    || grid.luminance.length !== grid.width * grid.height) {
    return 'grid luminance length does not match width*height — forged/partial grid unmeasured';
  }
  if (grid.luminance.some((v) => v !== null && !validLum(v as number))) {
    return 'grid carries non-null luminance outside finite 0..1 — forged values unmeasured';
  }
  if (!validProvenance(grid.provenance)) {
    return `${PROVENANCE_WITHHELD} — grid unmeasured`;
  }
  return null;
}

export interface PixelZoneStats {
  zone: string;
  measured: boolean;
  medianLuminance: number | null;
  /** Share of zone pixels far from the zone median (text ink proxy). */
  inkShare: number | null;
  /** WCAG contrast ratio, zone p98 vs p02 luminance. */
  contrastRatio: number | null;
  /** Share of zone pixels near-white (>0.85): bright-card occupancy. */
  brightShare: number | null;
  textEvidence: boolean;
}

export interface PixelGeometryAudit {
  measured: boolean;
  verdict: 'pass' | 'fail' | 'unmeasured';
  zones: PixelZoneStats[];
  /** Zones with readable-text pixel evidence. */
  textZones: string[];
  /**
   * Share of frame ink falling OUTSIDE the safe text box.
   * Disclosure only: background texture counts as ink, so this is
   * an occupancy read, never a verdict on its own.
   */
  inkOutsideSafeShare: number | null;
  issues: string[];
  disclosure: string;
}

function zonePixels(grid: PixelGrid, y0f: number, y1f: number): (number | null)[] {
  const x0 = Math.floor((TEXT_SAFE_INSETS.left / LAYOUT_FRAME_W) * grid.width);
  const x1 = Math.ceil(
    ((LAYOUT_FRAME_W - TEXT_SAFE_INSETS.right) / LAYOUT_FRAME_W) * grid.width
  );
  const y0 = Math.floor(y0f * grid.height);
  const y1 = Math.ceil(y1f * grid.height);
  const out: (number | null)[] = [];
  for (let y = y0; y < Math.min(y1, grid.height); y++) {
    for (let x = x0; x < Math.min(x1, grid.width); x++) {
      out.push(grid.luminance[y * grid.width + x] ?? null);
    }
  }
  return out;
}

/**
 * Pixel geometry check over one rendered frame grid. Pass requires
 * at least one layout text zone to show ink in the readable band
 * with contrast >= PIXEL_TEXT_CONTRAST_MIN. No grid / low coverage
 * = unmeasured (fail-closed, never pass). A measured frame with no
 * text evidence in any zone fails: captions that did not render,
 * rendered outside the safe zones, or washed out all look like this
 * in pixels, and the layout audit alone cannot see any of them.
 */
export function auditPixelGeometry(
  grid: PixelGrid | null | undefined
): PixelGeometryAudit {
  try {
    return auditPixelGeometryInner(grid);
  } catch {
    const reason = 'corrupt (throwing) grid input';
    return {
      measured: false, verdict: 'unmeasured', zones: [], textZones: [],
      inkOutsideSafeShare: null,
      issues: [`pixel geometry UNMEASURED: ${reason}`],
      disclosure: `pixel geometry UNMEASURED dry: ${reason}; layout arithmetic is not rendered-pixel evidence and must not be read as a pixel pass`,
    };
  }
}

function auditPixelGeometryInner(
  grid: PixelGrid | null | undefined
): PixelGeometryAudit {
  const unmeasured = (reason: string): PixelGeometryAudit => ({
    measured: false,
    verdict: 'unmeasured',
    zones: [],
    textZones: [],
    inkOutsideSafeShare: null,
    issues: [`pixel geometry UNMEASURED: ${reason}`],
    disclosure:
      `pixel geometry UNMEASURED dry: ${reason}; layout arithmetic ` +
      '(rapid-stack/safe-zone audits) is not rendered-pixel evidence and must not be read as a pixel pass',
  });
  const shapeError = gridShapeError(grid);
  if (shapeError || !grid) return unmeasured(shapeError ?? 'no frame pixel grid supplied');
  const frameStats = luminanceStats(grid.luminance, grid.width * grid.height);
  if (!frameStats.measured) {
    return unmeasured(`${frameStats.disclosure}; grid provenance: ${grid.provenance}`);
  }

  const zones: PixelZoneStats[] = PIXEL_TEXT_ZONES.map((zone) => {
    const values = zonePixels(grid, zone.y0, zone.y1).filter(validLum);
    if (!values.length) {
      return {
        zone: zone.id,
        measured: false,
        medianLuminance: null,
        inkShare: null,
        contrastRatio: null,
        brightShare: null,
        textEvidence: false,
      };
    }
    const sorted = [...values].sort((a, b) => a - b);
    const median = percentile(sorted, 0.5);
    const inkShare =
      values.filter((v) => Math.abs(v - median) > PIXEL_INK_DEVIATION).length /
      values.length;
    const contrastRatio =
      (percentile(sorted, 0.98) + 0.05) / (percentile(sorted, 0.02) + 0.05);
    const brightShare = values.filter((v) => v > 0.85).length / values.length;
    return {
      zone: zone.id,
      measured: true,
      medianLuminance: round3(median),
      inkShare: round3(inkShare),
      contrastRatio: Math.round(contrastRatio * 100) / 100,
      brightShare: round3(brightShare),
      textEvidence:
        inkShare >= PIXEL_INK_MIN_SHARE &&
        inkShare <= PIXEL_INK_MAX_SHARE &&
        contrastRatio >= PIXEL_TEXT_CONTRAST_MIN,
    };
  });

  // Ink occupancy outside the safe text box (disclosure only).
  const frameMedian = percentile(
    grid.luminance.filter(validLum).sort((a, b) => a - b),
    0.5
  );
  const safeX0 = (TEXT_SAFE_INSETS.left / LAYOUT_FRAME_W) * grid.width;
  const safeX1 = ((LAYOUT_FRAME_W - TEXT_SAFE_INSETS.right) / LAYOUT_FRAME_W) * grid.width;
  const safeY0 = (TEXT_SAFE_INSETS.top / LAYOUT_FRAME_H) * grid.height;
  const safeY1 = ((LAYOUT_FRAME_H - TEXT_SAFE_INSETS.bottom) / LAYOUT_FRAME_H) * grid.height;
  let inkTotal = 0;
  let inkOutside = 0;
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const v = grid.luminance[y * grid.width + x];
      if (!validLum(v) || Math.abs(v - frameMedian) <= PIXEL_INK_DEVIATION) continue;
      inkTotal++;
      if (x < safeX0 || x >= safeX1 || y < safeY0 || y >= safeY1) inkOutside++;
    }
  }
  const inkOutsideSafeShare = inkTotal ? round3(inkOutside / inkTotal) : null;

  const textZones = zones.filter((z) => z.textEvidence).map((z) => z.zone);
  const issues: string[] = [];
  if (!textZones.length) {
    issues.push(
      'no readable-text pixel evidence in card/caption/subtitle zones ' +
        `(ink band ${PIXEL_INK_MIN_SHARE}-${PIXEL_INK_MAX_SHARE}, contrast >= ${PIXEL_TEXT_CONTRAST_MIN}): ` +
        'captions may not have rendered, rendered outside safe zones, or washed out — layout audit cannot see this'
    );
  }
  for (const zone of zones) {
    if (zone.brightShare !== null && zone.brightShare > 0.5 && !zone.textEvidence) {
      issues.push(
        `${zone.zone} zone is ${Math.round(zone.brightShare * 100)}% near-white pixels with no text evidence (bright card/surface occupancy — night glare risk, see night audit)`
      );
    }
  }
  return {
    measured: true,
    verdict: textZones.length ? 'pass' : 'fail',
    zones,
    textZones,
    inkOutsideSafeShare,
    issues,
    disclosure:
      `pixel geometry measured from frame grid (${grid.width}x${grid.height}, ${grid.provenance}): ` +
      zones
        .map(
          (z) =>
            `${z.zone} ink ${z.inkShare ?? 'n/a'} contrast ${z.contrastRatio ?? 'n/a'} bright ${z.brightShare ?? 'n/a'}${z.textEvidence ? ' [text evidence]' : ''}`
        )
        .join('; ') +
      `; ink outside safe box ${inkOutsideSafeShare ?? 'n/a'} (occupancy disclosure, background texture counts as ink). ` +
      'Luminance-spread proxy only — no OCR; busy background can mimic ink and text outside the known zones is invisible.',
  };
}
