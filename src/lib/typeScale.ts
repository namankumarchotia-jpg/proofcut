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

import {
  captionHasSensitivePattern, captionIsPlaceholder, stripCaptionInvisible,
} from './captionRules';

// Batch 68 owner fix (batch67 hunt #7, residual): suggestTypeScalePreset
// defaulted on garbage/phone text as if it had read a signal, and a
// forged ratio/title could echo in warnings. Suggestions now carry
// an explicit hasSignal read (no-signal text is withheld, never
// echoed), screened on an NFKC / invisible-stripped / separator-
// normalised fold; NaN sizes stay measured:false, never quoted.
const INVISIBLE_B68 = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLAIM_B68 = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b|\bcc by (nc|nd)\b|\bnon commercial\b|\bpersonal use only\b/i;
// Batch 95 owner fix 2 (batch94 hunt #2): mirror of the
// server/ownerTextScreen fold (src cannot import server/):
// NFKC + digit-script fold + homoglyph/leet separator squash
// so guar4ntee/cl34red, spelled phones, secret:/token= labels
// and disregard/forget/override injection stop signalling a
// preset or measuring under a claim title. Bare "cleared" /
// "secret" prose is not a claim; leet cleared is.
const DIGIT_BASES_B95 = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66,
  0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0,
  0xf20, 0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80,
  0x1a90, 0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900,
  0xa9d0, 0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066,
  0x110f0, 0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650,
  0x116c0, 0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0,
  0x11f50, 0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigitsB95 = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES_B95) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const squashB95 = (t: string): string => foldDigitsB95(t).toLowerCase()
  .replace(/[\u0430\u03b1]/g, 'a').replace(/[\u0435\u03b5]/g, 'e')
  .replace(/[\u043e\u03bf]/g, 'o').replace(/\u0440/g, 'p')
  .replace(/\u0441/g, 'c').replace(/\u0445/g, 'x')
  .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
  .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/@/g, 'a').replace(/\$/g, 's').replace(/[^a-z]/g, '');
const CLAIM_SQUASHED_B95 =
  /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse/;
const SPELLED_PHONE_B95 =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._/;:-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION_B68 = /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const CREDENTIAL_B95 =
  /\b(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*\S+|\b(secret|token)\s*[/_-]|[/_-]\s*(secret|token)\b/i;
function foldedB68(v: string): string {
  const folded = stripCaptionInvisible(v.normalize('NFKC')).replace(/[-_/]+/g, ' ');
  return folded.replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
}
function unsafeTextB68(v: unknown, max: number): boolean {
  if (typeof v !== 'string' || v.length > max
    || INVISIBLE_B68.test(v.replace(/[\t\n\r]/g, ''))) return true;
  const folded = foldedB68(v);
  const digitFolded = foldDigitsB95(v);
  const flat = digitFolded.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  return captionHasSensitivePattern(v) || CLAIM_B68.test(folded)
    || CLAIM_SQUASHED_B95.test(squashB95(v))
    || /\b(?=[a-z0-9@$]*[0-9@$])cl[ae34]{2}r[ae3]d\b/i.test(v)
    || SPELLED_PHONE_B95.test(v)
    || CREDENTIAL_B95.test(digitFolded)
    || /\bbearer\s+[A-Za-z0-9._-]{8,}/i.test(digitFolded)
    || INJECTION_B68.test(folded) || INJECTION_B68.test(flat)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(digitFolded)
    || (digitFolded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}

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

// Batch 48A (batch47 hunt #2): presets are deep-frozen — mutating a
// ratio used to redefine every scale derived afterwards.
for (const preset of Object.values(TYPE_SCALE_PRESETS)) Object.freeze(preset);
Object.freeze(TYPE_SCALE_PRESETS);

export const TYPE_SCALE_PRESET_IDS = Object.freeze(
  Object.keys(TYPE_SCALE_PRESETS) as TypeScalePresetId[],
) as readonly TypeScalePresetId[];

/** Default for the rapid numbered list: poster-like steps, not luxury jumps. */
export const DEFAULT_TYPE_SCALE_PRESET: TypeScalePresetId = 'perfect_fourth';

/** Text roles sized by the scale. Levels are ratio exponents. */
export type TypeRole = 'hookTitle' | 'heading' | 'numberedLabel' | 'caption' | 'cta';

export const TYPE_ROLE_LEVELS: Record<TypeRole, number> = Object.freeze({
  caption: 0,
  numberedLabel: 1,
  heading: 2,
  cta: 2,
  hookTitle: 3,
});

/**
 * Minimum readable caption size on a 1080-wide canvas. The existing
 * spoken-subtitle size is 20 design units × scale 2 = 40px; 36px is the
 * floor below which caption text stops being comfortably readable on a
 * phone. Guard rail only — sizes are flagged, never silently shrunk.
 */
export const MIN_READABLE_CAPTION_PX = 36;

/** Average glyph advance heuristic, same 0.55em assBuilder uses for wrap. */
export const AVG_CHAR_WIDTH_EM = 0.55;

/** Batch 48A sane bounds: level 100 used to return 1.2e14px. */
export const TYPE_SCALE_MIN_BASE_PX = 8;
export const TYPE_SCALE_MAX_BASE_PX = 200;
export const TYPE_SCALE_MIN_RATIO = 1.05;
export const TYPE_SCALE_MAX_RATIO = 2;
export const TYPE_SCALE_MIN_LEVEL = -2;
export const TYPE_SCALE_MAX_LEVEL = 6;
export const TYPE_SCALE_MAX_SIZE_PX = 1000;

/** Size at one scale level: base × ratio^level, rounded to whole px. */
export function typeScaleSize(basePx: number, ratio: number, level: number): number {
  // Corrupt/out-of-bound inputs read unmeasured (NaN), never a
  // plausible or absurd size. Bounds are wider than deriveTypeScale's
  // base range so worked examples (200px stepped down) still compute.
  if (typeof basePx !== 'number' || !Number.isFinite(basePx)
      || basePx < 1 || basePx > TYPE_SCALE_MAX_SIZE_PX ||
      typeof ratio !== 'number' || !Number.isFinite(ratio)
      || ratio < TYPE_SCALE_MIN_RATIO || ratio > TYPE_SCALE_MAX_RATIO ||
      !Number.isInteger(level)
      || level < TYPE_SCALE_MIN_LEVEL || level > TYPE_SCALE_MAX_LEVEL) return NaN;
  const size = Math.round(basePx * Math.pow(ratio, level));
  return size >= 1 && size <= TYPE_SCALE_MAX_SIZE_PX ? size : NaN;
}

export interface TypeScaleResult {
  /** False when preset/base/ratio/safe-width/title was corrupt or
   *  out of bound: sizes are NaN (or, for safe-width/title only, the
   *  fit is unmeasured), warnings say why. No silent default is
   *  ever presented as measured (batch 48A). */
  measured: boolean;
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
  const warnings: string[] = [];
  // Garbage params degrade unmeasured instead of throwing.
  // Batch 95: snapshot fields exactly once, getter-safe — a
  // throwing params accessor degrades unmeasured, never throws
  // echoing (batch94 hunt #2).
  let p = {} as typeof params;
  let paramsGetterCorrupt = false;
  try {
    if (params && typeof params === 'object' && !Array.isArray(params)) {
      p = {
        basePx: params.basePx, preset: params.preset,
        ratio: params.ratio, safeWidthPx: params.safeWidthPx,
        titleText: params.titleText,
      };
    }
  } catch {
    p = {} as typeof params;
    paramsGetterCorrupt = true;
  }
  if (paramsGetterCorrupt) {
    warnings.push(
      'Type scale unmeasured: params could not be read (throwing accessor) — sizes are NaN, value never echoed.'
    );
  }
  // Batch 48A: an unknown preset is unmeasured with NaN sizes — it
  // used to silently default to Perfect Fourth with measured:true.
  // The preset field still carries the default object for shape
  // compatibility, but measured:false + NaN sizes say it was NOT
  // applied. The garbage value is never echoed (it may be sensitive).
  const presetKnown = p.preset === undefined
    || (TYPE_SCALE_PRESET_IDS as readonly string[]).includes(p.preset);
  const preset = presetKnown && p.preset !== undefined
    ? TYPE_SCALE_PRESETS[p.preset]
    : TYPE_SCALE_PRESETS[DEFAULT_TYPE_SCALE_PRESET];
  if (!presetKnown) {
    warnings.push(
      'Type scale unmeasured: unknown preset — no default preset is silently substituted as measured; sizes are NaN. Supply a known preset id.'
    );
  }
  const ratio = p.ratio ?? preset.ratio;
  const baseOk = typeof p.basePx === 'number' && Number.isFinite(p.basePx)
    && p.basePx >= TYPE_SCALE_MIN_BASE_PX && p.basePx <= TYPE_SCALE_MAX_BASE_PX;
  // Corrupt base reads NaN, never a quoted forged size.
  const basePx = baseOk ? Math.round(p.basePx as number) : NaN;
  const ratioOk = typeof ratio === 'number' && Number.isFinite(ratio)
    && ratio >= TYPE_SCALE_MIN_RATIO && ratio <= TYPE_SCALE_MAX_RATIO;
  let measured = presetKnown && baseOk && ratioOk;
  if (!baseOk) {
    warnings.push(
      `Type scale unmeasured: base size is corrupt/outside ${TYPE_SCALE_MIN_BASE_PX}..${TYPE_SCALE_MAX_BASE_PX}px — sizes are NaN, not a guessed hierarchy. Supply a real base size.`
    );
  }
  if (!ratioOk) {
    warnings.push(
      typeof ratio === 'number' && Number.isFinite(ratio) && ratio <= 1
        ? 'Ratio is <= 1, so the hierarchy does not step up (title <= caption) — this is not a type scale; type scale unmeasured, sizes are NaN. Pick a preset ratio above 1.'
        : `Type scale unmeasured: ratio is corrupt/outside ${TYPE_SCALE_MIN_RATIO}..${TYPE_SCALE_MAX_RATIO} (value withheld) — sizes are NaN. Supply a real ratio or a preset.`
    );
  }
  const sizes = Object.fromEntries(
    (Object.keys(TYPE_ROLE_LEVELS) as TypeRole[]).map((role) => [
      role,
      measured ? typeScaleSize(basePx, ratio, TYPE_ROLE_LEVELS[role]) : NaN,
    ])
  ) as Record<TypeRole, number>;
  if (measured && Object.values(sizes).some((v) => !Number.isFinite(v))) {
    measured = false;
    warnings.push('Type scale unmeasured: a derived size is outside the sane bound — sizes withheld as NaN.');
    for (const role of Object.keys(sizes) as TypeRole[]) sizes[role] = NaN;
  }

  if (measured && sizes.caption < MIN_READABLE_CAPTION_PX) {
    warnings.push(
      `Caption size ${sizes.caption}px is below the ${MIN_READABLE_CAPTION_PX}px readable floor on a 1080-wide canvas — raise the base size instead of shrinking type.`
    );
  }
  const safeWidthOk = p.safeWidthPx === undefined
    || (typeof p.safeWidthPx === 'number' && Number.isFinite(p.safeWidthPx)
      && p.safeWidthPx >= 100 && p.safeWidthPx <= 7680);
  if (!safeWidthOk) {
    measured = false;
    warnings.push(
      'Safe width is corrupt/outside 100..7680px — title-overflow check unmeasured, not passed.'
    );
  }
  const titleOk = p.titleText === undefined
    || (typeof p.titleText === 'string' && p.titleText.trim().length > 0
      && p.titleText.length <= 200 && !captionIsPlaceholder(p.titleText)
      && !unsafeTextB68(p.titleText, 200));
  if (!titleOk) {
    measured = false;
    warnings.push(
      'Title text is corrupt/placeholder/sensitive — title-overflow check unmeasured, not passed; the value is never echoed.'
    );
  }
  if (measured && p.safeWidthPx && safeWidthOk && titleOk && p.titleText?.trim()) {
    const titlePx = sizes.hookTitle;
    const charsPerLine = Math.max(
      1,
      Math.floor(p.safeWidthPx / (titlePx * AVG_CHAR_WIDTH_EM))
    );
    const words = p.titleText.trim().split(/\s+/);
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
        `Title overflow: a ${longestWord}-character word cannot fit the ${p.safeWidthPx}px safe width at ${titlePx}px (${preset.name} from a ${basePx}px base). Pick a smaller base or ratio.`
      );
    } else if (lines > 3) {
      warnings.push(
        `Title needs ~${lines} lines at ${titlePx}px (${preset.name} from a ${basePx}px base) inside the ${p.safeWidthPx}px safe width — more than the 3-line title box. Pick a smaller base or ratio.`
      );
    }
  }
  return { measured, preset, basePx, sizes, warnings };
}

/**
 * Suggest a preset from niche/style words (distilled-profile niche ids,
 * theme names, topic text). Suggestion only — the creator can always
 * override; nothing here forces a preset on a run.
 */
export function suggestTypeScalePreset(text: string): {
  presetId: TypeScalePresetId;
  reason: string;
  /** False = explicit no-signal read: presetId carries the default
   *  only for shape compatibility and must not be quoted as a
   *  suggestion read from the text. */
  hasSignal: boolean;
} {
  const noSignal = {
    presetId: DEFAULT_TYPE_SCALE_PRESET,
    reason: 'No type-scale signal read from that text (garbage, sensitive or claim text withheld) — '
      + 'no preset is suggested; pick one deliberately. Default Perfect Fourth (1.333) shown for shape only.',
    hasSignal: false,
  };
  if (typeof text !== 'string' || !text.trim() || unsafeTextB68(text, 500)) {
    return noSignal;
  }
  const t = ` ${foldedB68(text).toLowerCase()} `;
  if (/\b(luxury|premium|logo|hero|wealth|brand film|high end|elegan)/.test(t)) {
    return {
      presetId: 'golden', hasSignal: true,
      reason: 'Luxury/premium signals suit the Golden Ratio (1.618) — natural elegance, hero-scale contrast.',
    };
  }
  if (/\b(tech|ui|grid|software|app|saas|gadget|device)/.test(t)) {
    return {
      presetId: 'silver', hasSignal: true,
      reason: 'Tech/UI signals suit the Silver Ratio (1.414) — modern, geometric, minimal.',
    };
  }
  if (/\b(editorial|magazine|news|journal|refined|minimal design|publishing)/.test(t)) {
    return {
      presetId: 'minor_third', hasSignal: true,
      reason: 'Editorial signals suit the Minor Third (1.2) — subtle, professional steps.',
    };
  }
  if (/\b(calm|soft|gentle|wellness|sleep|slow|body text)/.test(t)) {
    return {
      presetId: 'major_third', hasSignal: true,
      reason: 'Calm/gentle signals suit the Major Third (1.25) — soft steps for body-led layouts.',
    };
  }
  if (/\b(bold|display|poster|headline|loud|punchy)/.test(t)) {
    return {
      presetId: 'perfect_fifth', hasSignal: true,
      reason: 'Bold display signals suit the Perfect Fifth (1.5) — strong, confident steps.',
    };
  }
  return noSignal;
}
