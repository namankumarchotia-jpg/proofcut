/**
 * Typography type scale (12 Dec 2026, from a reference reel by
 * @aevyvideoschool, analysed the same day; n=1 reference, craft guidance
 * only — never presented as measured ProofCut data).
 *
 * Stop guessing font sizes: derive the whole text hierarchy from ONE base
 * size multiplied by a fixed ratio per level (level n size = base ×
 * ratio^n). The fixed ratio is what creates deliberate visual balance and
 * contrast between title, heading, subheading and body, instead of
 * arbitrary sizes picked per element.
 *
 * Ratio presets (vibe / best use paraphrased from the reference):
 * - Golden Ratio 1.618 — premium, natural elegance — logos, luxury
 *   branding, hero sections.
 * - Silver Ratio 1.414 — modern, geometric, minimal — UI grids, tech
 *   layouts.
 * - Perfect Fifth 1.5 — strong, confident steps — display headlines.
 * - Perfect Fourth 1.333 — friendly, balanced, stable — typography
 *   H1–H2, posters.
 * - Major Third 1.25 — soft, calm, gentle — buttons, body text, spacing.
 * - Minor Third 1.2 — subtle, professional, editorial — magazines,
 *   refined UI, minimal design.
 *
 * Labelling note: the reference reel calls 1.25 "Perfect Fifth". Standard
 * typography names 1.25 Major Third and 1.5 Perfect Fifth, so this module
 * uses the standard names/values and carries both presets.
 *
 * Integration: ProofCut's existing caption system sizes captions from
 * KARAOKE_STYLES fontSizePx (design units on a 540-wide canvas, scaled in
 * assBuilder.captionLayoutForFrame). This module does not replace that;
 * it derives the ADDITIONAL hierarchy roles (hook title, heading,
 * numbered label, CTA) from a base size so a format layout (rapid
 * numbered list) steps sizes by one ratio instead of inventing each one.
 * The caption role is the base itself, so the scale stays anchored to a
 * readable body size.
 */

export type TypeScalePresetId =
  | 'golden'
  | 'silver'
  | 'perfect_fifth'
  | 'perfect_fourth'
  | 'major_third'
  | 'minor_third';

export interface TypeScalePreset {
  id: TypeScalePresetId;
  name: string;
  ratio: number;
  vibe: string;
  bestUse: string;
}

export const TYPE_SCALE_PRESETS: Record<TypeScalePresetId, TypeScalePreset> = {
  golden: {
    id: 'golden',
    name: 'Golden Ratio',
    ratio: 1.618,
    vibe: 'premium, natural elegance',
    bestUse: 'logos, luxury branding, hero sections',
  },
  silver: {
    id: 'silver',
    name: 'Silver Ratio',
    ratio: 1.414,
    vibe: 'modern, geometric, minimal',
    bestUse: 'UI grids, tech layouts',
  },
  perfect_fifth: {
    id: 'perfect_fifth',
    name: 'Perfect Fifth',
    ratio: 1.5,
    vibe: 'strong, confident steps',
    bestUse: 'display headlines, bold posters',
  },
  perfect_fourth: {
    id: 'perfect_fourth',
    name: 'Perfect Fourth',
    ratio: 1.333,
    vibe: 'friendly, balanced, stable',
    bestUse: 'typography H1–H2, posters, numbered lists',
  },
  major_third: {
    id: 'major_third',
    name: 'Major Third',
    ratio: 1.25,
    vibe: 'soft, calm, gentle',
    bestUse: 'buttons, body text, spacing',
  },
  minor_third: {
    id: 'minor_third',
    name: 'Minor Third',
    ratio: 1.2,
    vibe: 'subtle, professional, editorial',
    bestUse: 'magazines, refined UI, minimal design',
  },
};

export const TYPE_SCALE_PRESET_IDS = Object.keys(TYPE_SCALE_PRESETS) as TypeScalePresetId[];

/** Default for the rapid numbered list: poster-like steps, not luxury jumps. */
export const DEFAULT_TYPE_SCALE_PRESET: TypeScalePresetId = 'perfect_fourth';

/** Text roles sized by the scale. Levels are ratio exponents. */
export type TypeRole = 'hookTitle' | 'heading' | 'numberedLabel' | 'caption' | 'cta';

export const TYPE_ROLE_LEVELS: Record<TypeRole, number> = {
  caption: 0,
  numberedLabel: 1,
  heading: 2,
  cta: 2,
  hookTitle: 3,
};

/**
 * Minimum readable caption size on a 1080-wide canvas. The existing
 * spoken-subtitle size is 20 design units × scale 2 = 40px; 36px is the
 * floor below which caption text stops being comfortably readable on a
 * phone. Guard rail only — sizes are flagged, never silently shrunk.
 */
export const MIN_READABLE_CAPTION_PX = 36;

/** Average glyph advance heuristic, same 0.55em assBuilder uses for wrap. */
export const AVG_CHAR_WIDTH_EM = 0.55;

/** Size at one scale level: base × ratio^level, rounded to whole px. */
export function typeScaleSize(basePx: number, ratio: number, level: number): number {
  return Math.round(basePx * Math.pow(ratio, level));
}

export interface TypeScaleResult {
  preset: TypeScalePreset;
  basePx: number;
  /** Whole-px size per role. Ordering: hookTitle > heading = cta > numberedLabel > caption. */
  sizes: Record<TypeRole, number>;
  /** Guard-rail flags. Overflow is reported, never silently shrunk away. */
  warnings: string[];
}

/**
 * Derive role sizes from one base size and a ratio preset.
 * Optional safeWidthPx + titleText enable the title-overflow guard: if the
 * title would need more than 3 wrapped lines at the derived size (or one
 * word alone exceeds the safe width), it is flagged so the caller can pick
 * a smaller base/ratio instead of the layout quietly crushing the type.
 */
export function deriveTypeScale(params: {
  basePx: number;
  preset?: TypeScalePresetId;
  ratio?: number;
  safeWidthPx?: number;
  titleText?: string;
}): TypeScaleResult {
  const preset = TYPE_SCALE_PRESETS[params.preset ?? DEFAULT_TYPE_SCALE_PRESET];
  const ratio = params.ratio ?? preset.ratio;
  const basePx = Math.round(params.basePx);
  const sizes = Object.fromEntries(
    (Object.keys(TYPE_ROLE_LEVELS) as TypeRole[]).map((role) => [
      role,
      typeScaleSize(basePx, ratio, TYPE_ROLE_LEVELS[role]),
    ])
  ) as Record<TypeRole, number>;

  const warnings: string[] = [];
  if (sizes.caption < MIN_READABLE_CAPTION_PX) {
    warnings.push(
      `Caption size ${sizes.caption}px is below the ${MIN_READABLE_CAPTION_PX}px readable floor on a 1080-wide canvas — raise the base size instead of shrinking type.`
    );
  }
  if (params.safeWidthPx && params.titleText?.trim()) {
    const titlePx = sizes.hookTitle;
    const charsPerLine = Math.max(
      1,
      Math.floor(params.safeWidthPx / (titlePx * AVG_CHAR_WIDTH_EM))
    );
    const words = params.titleText.trim().split(/\s+/);
    const longestWord = Math.max(...words.map((w) => w.length));
    // Greedy wrap estimate at charsPerLine.
    let lines = 1;
    let lineLen = 0;
    for (const w of words) {
      if (lineLen > 0 && lineLen + 1 + w.length > charsPerLine) {
        lines += 1;
        lineLen = w.length;
      } else {
        lineLen = lineLen > 0 ? lineLen + 1 + w.length : w.length;
      }
    }
    if (longestWord > charsPerLine) {
      warnings.push(
        `Title overflow: a ${longestWord}-character word cannot fit the ${params.safeWidthPx}px safe width at ${titlePx}px (${preset.name} from a ${basePx}px base). Pick a smaller base or ratio.`
      );
    } else if (lines > 3) {
      warnings.push(
        `Title needs ~${lines} lines at ${titlePx}px (${preset.name} from a ${basePx}px base) inside the ${params.safeWidthPx}px safe width — more than the 3-line title box. Pick a smaller base or ratio.`
      );
    }
  }
  return { preset, basePx, sizes, warnings };
}

/**
 * Suggest a preset from niche/style words (distilled-profile niche ids,
 * theme names, topic text). Suggestion only — the creator can always
 * override; nothing here forces a preset on a run.
 */
export function suggestTypeScalePreset(text: string): {
  presetId: TypeScalePresetId;
  reason: string;
} {
  const t = ` ${String(text ?? '').toLowerCase()} `;
  if (/\b(luxury|premium|logo|hero|wealth|brand film|high-end|elegan)/.test(t)) {
    return {
      presetId: 'golden',
      reason: 'Luxury/premium signals suit the Golden Ratio (1.618) — natural elegance, hero-scale contrast.',
    };
  }
  if (/\b(tech|ui|grid|software|app|saas|gadget|device)/.test(t)) {
    return {
      presetId: 'silver',
      reason: 'Tech/UI signals suit the Silver Ratio (1.414) — modern, geometric, minimal.',
    };
  }
  if (/\b(editorial|magazine|news|journal|refined|minimal design|publishing)/.test(t)) {
    return {
      presetId: 'minor_third',
      reason: 'Editorial signals suit the Minor Third (1.2) — subtle, professional steps.',
    };
  }
  if (/\b(calm|soft|gentle|wellness|sleep|slow|body text)/.test(t)) {
    return {
      presetId: 'major_third',
      reason: 'Calm/gentle signals suit the Major Third (1.25) — soft steps for body-led layouts.',
    };
  }
  if (/\b(bold|display|poster|headline|loud|punchy)/.test(t)) {
    return {
      presetId: 'perfect_fifth',
      reason: 'Bold display signals suit the Perfect Fifth (1.5) — strong, confident steps.',
    };
  }
  return {
    presetId: DEFAULT_TYPE_SCALE_PRESET,
    reason: 'Default Perfect Fourth (1.333) — friendly, balanced, stable for lists and posters.',
  };
}
