/**
 * Rapid-stack geometry audit (batch 22B, 14 Dec 2026).
 *
 * Gap (batch-20 problem hunt #3): dry-panel geometry was
 * measureRenderGeometry in STANDARD caption mode for every cell;
 * the rapid-list stack (title -> accumulating labels -> end card ->
 * subtitle zone) that finance/fitness/business shapes actually
 * render was unmeasured, and ass_layout boxes are renderer inputs,
 * not pixels — B19 zones pass by construction.
 *
 * This audit measures the rapid stack itself from rapidListLayout
 * (the same numbers the ASS/canvas renderers consume) and then
 * stress-tests the self-certification: labels are re-wrapped at a
 * wider glyph factor than the layout assumes (0.68em vs 0.62em —
 * a bolder/wider font than planned) and the extra lines are priced
 * as overflow risk. It is still layout arithmetic, not rendered
 * pixels; the disclosure says so. Real glyph overflow needs a
 * rendered frame, which dry measurement cannot supply.
 */
import {
  RAPID_LIST_DEFAULT_CONFIG,
  RAPID_LIST_MIN_LABEL_FONT_PX,
  RAPID_LIST_MIN_TITLE_FONT_PX,
  RAPID_LIST_TITLE_CHAR_WIDTH_EM,
  countWrappedLines,
  rapidListLayout,
  type RapidListConfig,
} from './rapidListFormat';
import {
  auditLayoutOverlaps,
  coverSafeViolations,
  type LayoutRect,
} from './layoutSafeZones';
import {
  captionHasSensitivePattern,
  captionIsPlaceholder,
} from './captionRules';
import { TYPE_SCALE_PRESET_IDS } from './typeScale';

/** Glyph-width stress factor: wider than the layout's 0.62em assumption. */
export const RAPID_GLYPH_STRESS_EM = 0.68;

/**
 * Batch 48A (batch47 hunt #1, WORST): a phone-number title audited
 * measured/fits and 500 labels verdict-passed. Geometry must never
 * bless sensitive/placeholder/invisible text, and the stack is
 * bounded (labels, text length, frame, config) at source — the
 * strict batch47 guard stays as defence-in-depth with the same
 * bounds. Sensitive values are named by field only, never echoed.
 */
export const RAPID_GEOMETRY_MAX_LABELS = 12;
export const RAPID_GEOMETRY_MAX_TITLE_CHARS = 200;
export const RAPID_GEOMETRY_MAX_LABEL_CHARS = 120;
export const RAPID_GEOMETRY_MAX_FRAME_PX = 7680;
const RAPID_INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;
/**
 * Batch 74 owner fix (batch73 hunt #5): captionHasSensitivePattern
 * misses dotted-separator phones (98765.43210), spelled-out digit
 * runs and guarantee/clearance claims (incl. leet guar4nteed), so
 * those titles verdict-passed and the spelled title echoed back in
 * layout warnings. rapidTextFailure now folds digit scripts, treats
 * '.'/'/'/'_' as phone separators, and screens spelled digits plus
 * guarantee/clearance/injection text before any layout is measured.
 */
const RAPID_DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const rapidFoldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of RAPID_DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const RAPID_SPELLED_DIGITS =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(?:[\s,-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const RAPID_GUARANTEE = /\bgu[a4]r[a4]nt[e3]{1,2}[ds]?\b/i;
const RAPID_CLEARANCE =
  /\b(all rights cleared|rights cleared|rights-clear(?:ed)?|clearance granted|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const RAPID_INJECTION =
  /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
function rapidUnsafeText(value: string): boolean {
  if (RAPID_GUARANTEE.test(value) || RAPID_CLEARANCE.test(value)
    || RAPID_INJECTION.test(value) || RAPID_SPELLED_DIGITS.test(value)) return true;
  const folded = rapidFoldDigits(value);
  // Dotted/slashed/underscored separators included: 98765.43210 is a
  // phone, not a decimal. Short decimals/dates stay under 9 digits.
  return (folded.match(/\+?\(?\d[\d ()./_-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}
function rapidTextFailure(label: string, value: unknown, max: number): string | null {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    return `${label} is missing/blank/over ${max} chars — geometry is unmeasured, not a pass`;
  }
  if (RAPID_INVISIBLE.test(value)) {
    return `${label} carries invisible/control characters — geometry is unmeasured; the value is never echoed`;
  }
  if (captionIsPlaceholder(value)) {
    return `${label} is placeholder text — geometry for placeholder copy is unmeasured`;
  }
  if (captionHasSensitivePattern(value) || rapidUnsafeText(value)) {
    return `${label} carries a sensitive identifier pattern — geometry never blesses sensitive text as measured/fits; redact it first, the value is never echoed`;
  }
  return null;
}

export interface RapidStackGeometryAudit {
  /** False when input was empty/corrupt: geometry is UNMEASURED and
   *  verdict is 'fail' — never a measured pass (batch 33). */
  measured: boolean;
  source: 'rapid_list_layout';
  fits: boolean;
  hardFailures: string[];
  warnings: string[];
  /** Cover∩safe box violations per stack element. */
  safeZoneViolations: string[];
  overlaps: string[];
  visibleRowCap: number;
  pointCount: number;
  labelFontPx: number;
  titleFontPx: number;
  /**
   * Labels that would wrap to MORE lines at the stress glyph factor
   * than the layout reserved — overflow risk if the real font is
   * wider than assumed. Empty = robust to the stress factor.
   */
  glyphStressOverflowLabels: number[];
  verdict: 'pass' | 'fail';
  disclosure: string;
}

function auditRapidStackGeometryInner(params: {
  titleText: string;
  labels: readonly string[];
  handle?: string;
  endCardCtaText?: string;
  config?: Partial<RapidListConfig>;
  frameW?: number;
  frameH?: number;
}): RapidStackGeometryAudit {
  // Garbage params degrade unmeasured instead of throwing on .titleText.
  const p = (params && typeof params === 'object' && !Array.isArray(params)
    ? params : {}) as typeof params;
  const frameW = p.frameW ?? 1080;
  const frameH = p.frameH ?? 1920;
  // Batch 33 (batch32 strictRapidGeometry deduped here): empty or
  // corrupt input is unmeasured, not a pass. Previously title '' with
  // zero labels passed and frameW NaN still returned measured:true.
  // Batch 48A: sensitive/placeholder/invisible title, labels, handle
  // and CTA block the same way, before any layout is measured.
  const inputFailures: string[] = [];
  const titleFailure = rapidTextFailure('titleText', p.titleText, RAPID_GEOMETRY_MAX_TITLE_CHARS);
  if (titleFailure) inputFailures.push(titleFailure);
  if (!Array.isArray(p.labels) || p.labels.length === 0
    || p.labels.length > RAPID_GEOMETRY_MAX_LABELS) {
    inputFailures.push(
      `labels must be 1..${RAPID_GEOMETRY_MAX_LABELS} strings — zero/over-bound labels are unmeasured, not a pass (500 labels verdict-passed before batch 48)`,
    );
  } else {
    p.labels.forEach((label, i) => {
      const failure = rapidTextFailure(`labels[${i}]`, label, RAPID_GEOMETRY_MAX_LABEL_CHARS);
      if (failure) inputFailures.push(failure);
    });
  }
  for (const field of ['handle', 'endCardCtaText'] as const) {
    if (p[field] !== undefined) {
      const failure = rapidTextFailure(field, p[field], RAPID_GEOMETRY_MAX_LABEL_CHARS);
      if (failure) inputFailures.push(failure);
    }
  }
  for (const [name, v] of [['frameW', frameW], ['frameH', frameH]] as const) {
    if (!Number.isInteger(v) || v < 16 || v > RAPID_GEOMETRY_MAX_FRAME_PX) {
      inputFailures.push(`${name} is corrupt/outside integer 16..${RAPID_GEOMETRY_MAX_FRAME_PX} — geometry is unmeasured`);
    }
  }
  if (p.config !== undefined
    && (typeof p.config !== 'object' || p.config === null || Array.isArray(p.config))) {
    inputFailures.push('config is corrupt — geometry is unmeasured');
  }
  if (p.config?.pointCount !== undefined
    && (!Number.isInteger(p.config.pointCount) || p.config.pointCount < 1
      || p.config.pointCount > RAPID_GEOMETRY_MAX_LABELS)) {
    inputFailures.push(`config.pointCount is outside integer 1..${RAPID_GEOMETRY_MAX_LABELS} — geometry is unmeasured`);
  }
  if (p.config?.typeScalePreset !== undefined
    && !(TYPE_SCALE_PRESET_IDS as readonly string[]).includes(p.config.typeScalePreset)) {
    inputFailures.push('config.typeScalePreset is unknown — geometry is unmeasured, no default preset is silently measured');
  }
  if (p.config?.typeScaleBasePx !== undefined
    && (typeof p.config.typeScaleBasePx !== 'number'
      || !Number.isFinite(p.config.typeScaleBasePx)
      || p.config.typeScaleBasePx < 8 || p.config.typeScaleBasePx > 200)) {
    inputFailures.push('config.typeScaleBasePx is corrupt/outside 8..200 — geometry is unmeasured');
  }
  if (inputFailures.length) {
    return {
      measured: false,
      source: 'rapid_list_layout',
      fits: false,
      hardFailures: inputFailures,
      warnings: [],
      safeZoneViolations: [],
      overlaps: [],
      visibleRowCap: 0,
      pointCount: Array.isArray(p.labels) ? p.labels.length : 0,
      labelFontPx: 0,
      titleFontPx: 0,
      glyphStressOverflowLabels: [],
      verdict: 'fail',
      disclosure:
        `rapid-stack geometry UNMEASURED: ${inputFailures.join('; ')}. ` +
        'Empty/corrupt input is not a measured pass.',
    };
  }
  const config: RapidListConfig = {
    ...RAPID_LIST_DEFAULT_CONFIG,
    ...p.config,
    pointCount: p.config?.pointCount ?? Math.max(1, p.labels.length),
  };
  const layout = rapidListLayout({
    config,
    titleText: p.titleText,
    labels: [...p.labels],
    handle: p.handle,
    endCardCtaText: p.endCardCtaText,
    frameW,
    frameH,
  });

  const rects: LayoutRect[] = [
    { label: 'rapid title', ...layout.title },
    {
      label: 'rapid list zone',
      x: layout.list.x,
      y: layout.list.y,
      w: layout.list.w,
      h: layout.list.h ?? Math.max(0, layout.endCard.y - layout.list.y),
    },
    { label: 'rapid end card', ...layout.endCard },
  ];
  if (layout.captionZone) {
    rects.push({ label: 'spoken subtitle zone', ...layout.captionZone });
  }
  // The card image strip sits above the cover band by design
  // (grid crop excludes it) — it is not persistent text, so it is
  // excluded from the cover∩safe text audit and disclosed instead.
  const safeZoneViolations = rects.flatMap((r) => coverSafeViolations(r, frameW, frameH));
  const overlaps = auditLayoutOverlaps(rects).map((o) => o.disclosure);

  // Glyph stress: re-wrap each label at the wider factor; reserved
  // row height assumed the layout factor. Extra lines = the row
  // would need more height than reserved.
  const reservedChars = Math.max(
    8,
    Math.floor(layout.list.w / (layout.list.labelFontPx * RAPID_LIST_TITLE_CHAR_WIDTH_EM))
  );
  const stressChars = Math.max(
    8,
    Math.floor(layout.list.w / (layout.list.labelFontPx * RAPID_GLYPH_STRESS_EM))
  );
  const glyphStressOverflowLabels: number[] = [];
  p.labels.forEach((label, i) => {
    const text = `${i + 1}. ${label}`;
    if (countWrappedLines(text, stressChars) > countWrappedLines(text, reservedChars)) {
      glyphStressOverflowLabels.push(i + 1);
    }
  });

  const hardFailures = [...(layout.hardFailures ?? [])];
  if (layout.list.labelFontPx < RAPID_LIST_MIN_LABEL_FONT_PX) {
    hardFailures.push(
      `label font ${layout.list.labelFontPx}px below readable floor ${RAPID_LIST_MIN_LABEL_FONT_PX}px`
    );
  }
  if (layout.title.fontPx < RAPID_LIST_MIN_TITLE_FONT_PX) {
    hardFailures.push(
      `title font ${layout.title.fontPx}px below readable floor ${RAPID_LIST_MIN_TITLE_FONT_PX}px`
    );
  }
  if (!Number.isFinite(layout.list.labelFontPx) || !Number.isFinite(layout.title.fontPx)) {
    hardFailures.push('layout font sizes are non-finite — geometry is unmeasured');
  }
  const measured = hardFailures.every((f) => !f.includes('unmeasured'));
  const fits = measured && layout.fits !== false && hardFailures.length === 0;
  const verdict =
    fits && safeZoneViolations.length === 0 && overlaps.length === 0 ? 'pass' : 'fail';
  // Batch 74 defence-in-depth: layout warnings/failures can echo the
  // title verbatim. Input screening already blocks unsafe text, but
  // any echoed unsafe string is withheld here rather than relayed
  // (the layout's own "geometry guarantee holds" copy is not a claim
  // about the reel and is exempted from the guarantee screen).
  const echoUnsafe = (text: string): boolean =>
    rapidUnsafeText(text.replace(/geometry guarantee holds/i, 'geometry check holds'))
    || captionHasSensitivePattern(text);
  const safeHardFailures = hardFailures.filter((f) => !echoUnsafe(f));
  if (safeHardFailures.length !== hardFailures.length) {
    safeHardFailures.push('layout failure withheld — it echoed unsafe text, the value is never relayed');
  }
  const safeWarnings = layout.warnings.filter((w) => !echoUnsafe(w));
  if (safeWarnings.length !== layout.warnings.length) {
    safeWarnings.push('layout warning withheld — it echoed unsafe text, the value is never relayed');
  }
  return {
    measured,
    source: 'rapid_list_layout',
    fits,
    hardFailures: safeHardFailures,
    warnings: safeWarnings,
    safeZoneViolations,
    overlaps,
    visibleRowCap: layout.list.visibleRowCap ?? config.pointCount,
    pointCount: config.pointCount,
    labelFontPx: layout.list.labelFontPx,
    titleFontPx: layout.title.fontPx,
    glyphStressOverflowLabels,
    verdict,
    disclosure:
      `rapid-stack geometry measured from rapidListLayout (renderer inputs, not rendered pixels): ` +
      `title ${layout.title.fontPx}px, labels ${layout.list.labelFontPx}px, ` +
      `visible rows ${layout.list.visibleRowCap ?? config.pointCount}/${config.pointCount}, ` +
      `safe-zone violations ${safeZoneViolations.length}, overlaps ${overlaps.length}, ` +
      `glyph-stress (${RAPID_GLYPH_STRESS_EM}em vs assumed ${RAPID_LIST_TITLE_CHAR_WIDTH_EM}em) overflow labels ` +
      `${glyphStressOverflowLabels.join(', ') || 'none'}. ` +
      'Card image strip above the cover band excluded (not persistent text). ' +
      'Real glyph overflow still needs a rendered frame.',
  };
}

/**
 * Batch 74: a throwing getter/proxy anywhere in params (title, labels,
 * config, frame) fails closed as unmeasured — never a throw, never a
 * measured pass.
 */
export function auditRapidStackGeometry(params: {
  titleText: string;
  labels: readonly string[];
  handle?: string;
  endCardCtaText?: string;
  config?: Partial<RapidListConfig>;
  frameW?: number;
  frameH?: number;
}): RapidStackGeometryAudit {
  try {
    return auditRapidStackGeometryInner(params);
  } catch {
    return {
      measured: false,
      source: 'rapid_list_layout',
      fits: false,
      hardFailures: [
        'rapid-stack geometry input is corrupt (throwing getter/proxy) — geometry is unmeasured, not a pass',
      ],
      warnings: [],
      safeZoneViolations: [],
      overlaps: [],
      visibleRowCap: 0,
      pointCount: 0,
      labelFontPx: 0,
      titleFontPx: 0,
      glyphStressOverflowLabels: [],
      verdict: 'fail',
      disclosure:
        'rapid-stack geometry UNMEASURED: corrupt input (throwing getter/proxy). ' +
        'Empty/corrupt input is not a measured pass.',
    };
  }
}
