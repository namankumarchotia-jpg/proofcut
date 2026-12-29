/**
 * Rapid Numbered List reel format (12 Dec 2026, from a reference reel by
 * @realahmadbranding, analysed the same day; n=1 reference — a format
 * template, never presented as measured ProofCut data).
 *
 * Anatomy: a numbered-promise title hook ("N reasons you're stuck below
 * X" shape — mistakes/reasons framing) stays on screen while short spoken
 * points land one at a time (~1.4s each in the reference: 12 points in
 * ~17s of speech). Each point's numbered label appears on the left and
 * the list ACCUMULATES (earlier numbers stay visible); a meme/reaction
 * image card sits upper-right and swaps per point (the pattern
 * interrupt). The final point is the follow CTA with the creator's
 * profile card.
 *
 * Content lessons encoded as generation rules (paraphrased): don't sound
 * like a robot; hooks must not be boring; audio quality matters; reuse
 * proven ideas; use repeatable formats; don't fear defensible
 * controversy; don't give the payoff too early; use simple words; advice
 * must not be basic/generic; take inspiration from other niches; use
 * pattern interrupts; end with a follow CTA.
 *
 * How it fits main's systems (no parallel surface):
 * - One point = one ReelScene, so pacing (generationQuality PacingPlan),
 *   stock sourcing, coherence lint, voice chain and approval gate all
 *   apply unchanged. The format only sets the plan (point count ×
 *   per-point seconds), the Stage 2 prompt rules, the layout geometry,
 *   and a deterministic format lint attached to the run.
 * - Text sizes come from src/lib/typeScale (one base × ratio^level).
 * - The accumulating list + title + end card render through the existing
 *   ASS burn-in (assBuilder); card images overlay in serverRender.
 *
 * Known tensions with main's doctrine, kept honest rather than hidden:
 * - The creative engine penalises follow-beg endings. This format's final
 *   point IS a follow CTA (that is the format), phrased as the biggest
 *   numbered reason — never the banned phrase "follow for more". The
 *   advisory structure read still flags it; the format lint is the gate.
 * - Per-point 1.2–1.6s sits at/below PACING_MIN_SCENE_SEC (1.5s) and
 *   below RECIPE_MIN_SCENE_SEC (2.0s). Voice re-timing follows actual
 *   speech, so spoken points keep their real length; only the last
 *   scene floor and text-led runs are affected (see implementation note).
 * - Totals run 15–25s; the export QA range stays 20–30s. Short totals
 *   are flagged by the lint, the gate is not weakened.
 */
import type { PacingPlan } from './generationQuality';
import { PACING_TOTAL_RANGE_SEC } from './generationQuality';
import {
  detectStanceVerdict,
  detectVerdictLine,
  type StanceVerdictSignal,
} from './stanceDetector';

// Batch 17: the stance gate adopts the extended detector
// (detectStanceVerdict: novel vocabulary in claim structure, hedge +
// keyword-stuffing vetoes). detectVerdictLine (base read) stays
// re-exported for divergence disclosure and existing callers.
export { detectStanceVerdict, detectVerdictLine };
export type { StanceVerdictRead, StanceVerdictSignal, VerdictRead, VerdictSignal } from './stanceDetector';
import { isNounLabelCaption } from './captionLint';
import {
  COVER_BAND,
  SUBTITLE_CENTER_Y_FRAC,
  TEXT_MARGIN_L_PX,
  TEXT_MARGIN_R_PX,
  TEXT_SAFE_INSETS,
} from './layoutSafeZones';
import { CLEARANCE_CLAIM_SOURCE } from './proofCard';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';
import {
  DEFAULT_TYPE_SCALE_PRESET,
  TYPE_SCALE_PRESET_IDS,
  deriveTypeScale,
  type TypeScalePresetId,
  type TypeScaleResult,
} from './typeScale';

// Batch 56 (batch55 hunt #5): range tuple was mutable and a NaN
// per-point budget returned NaN word counts. Constants deep-frozen;
// invalid budgets read zero (unmeasured), never clamp-pass.
function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    for (const child of Object.values(v as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(v);
  }
  return v;
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// Batch 90 (batch89 hunt #3): one widened screen for every text
// field that enters a prompt, lint note or stored record —
// guarantee/clearance claims, phones in any digit script or
// spelled out, email/secret labels, injection and control chars
// are withheld generic, never echoed. Licence labels are data:
// a safe licence is carried verbatim, an unsafe claim degrades
// to 'licence unknown' (never cleared, never upgraded).
const RAPID_INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\u{E0000}-\u{E007F}]/u;
const RAPID_INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const RAPID_GUARANTEE = /\bguarantee[ds]?\b|gu[a4]r[a4]ntee[ds]?\b/i;
const RAPID_CLEARANCE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
const RAPID_SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const RAPID_DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldRapidDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of RAPID_DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
function rapidTextUnsafe(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  // Batch 118 owner fix (batch117 hunt #4): belted with the
  // ownerTextFold/proofCard screen — guaranteeing and other
  // guarantee inflections, leet clearance (cl34red),
  // disregard/forget/override injection, plus secret/token
  // label+code incl. squashed/leet forms, spelled phone and
  // digit-script phone — so such hook/spoken-line text
  // withholds generic in rapidListScriptViolations instead
  // of being quoted verbatim. Bare secret/token noun prose
  // passes; a clean licence stays verbatim, never cleared.
  if (ownerSecretTokenLabelHit(text) || ownerSpelledPhoneHit(text)
    || ownerDigitPhoneHit(text) || ownerGuaranteeClaimHit(text)
    || ownerInjectionClaimHit(text)
    || ownerClearanceClaimHit(text)) return true;
  if (RAPID_INVISIBLE.test(text) || RAPID_INJECTION.test(text)
    || RAPID_GUARANTEE.test(text) || RAPID_CLEARANCE.test(text)
    || RAPID_SPELLED.test(text)) return true;
  const folded = foldRapidDigits(text)
    .replace(/\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/g, ' ');
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(folded);
}
/** Screened one-line copy, or the generic fallback. Whole value
 * is screened before slicing so an unsafe tail still withholds. */
function screenedRapidText(v: unknown, max: number, fallback: string): string {
  if (typeof v !== 'string') return fallback;
  const flat = v.replace(/\s+/g, ' ').trim();
  if (!flat || flat.length > 4000 || rapidTextUnsafe(flat)) return fallback;
  return flat.slice(0, max).trim() || fallback;
}
const RAPID_HANDLE = /^@[A-Za-z0-9._]{1,30}$/;
function screenedHandle(v: unknown): string {
  return typeof v === 'string' && RAPID_HANDLE.test(v.trim())
    && !/^@\d{9,}$/.test(v.trim()) ? v.trim() : '';
}
const RAPID_ASSET_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;
const ZERO_WORD_BUDGET: RapidListWordBudget = Object.freeze({
  minWords: 0, targetWords: 0, maxWords: 0, effectiveWordsPerSec: 0,
});

export const RAPID_LIST_FORMAT_ID = 'rapid_numbered_list';
export const RAPID_LIST_MIN_POINTS = 5;
export const RAPID_LIST_MAX_POINTS = 12;
export const RAPID_LIST_DEFAULT_POINTS = 7;
export const RAPID_LIST_MIN_PER_POINT_SEC = 1.2;
export const RAPID_LIST_MAX_PER_POINT_SEC = 1.6;
export const RAPID_LIST_DEFAULT_PER_POINT_SEC = 1.5;
/**
 * Split-avoidance ceiling only — NOT the spoken word budget. The pacing
 * plan carries this as maxVoiceWordsPerScene so enforcePacingPlan never
 * splits one numbered point into two scenes (that would break the count
 * the hook promises). The real budget is rapidListWordBudget() below,
 * enforced by the prompt, a bounded Stage-2 retry and the format lint.
 * Live test 12 Dec 2026: treating 7 as the budget let 5–6 word lines
 * through and voice re-timing stretched points to ~2.7s vs the 1.5s cut.
 */
export const RAPID_LIST_SPLIT_CEILING_WORDS = 7;
/** @deprecated Use RAPID_LIST_SPLIT_CEILING_WORDS / rapidListWordBudget. */
export const RAPID_LIST_MAX_WORDS_PER_LINE = RAPID_LIST_SPLIT_CEILING_WORDS;
/**
 * Effective spoken rate the budget assumes, pauses included: a brisk
 * list delivery (~140wpm from TTS) plus the capped tempo correction in
 * the voice chain (max ×1.18, pitch-preserved) lands near 2.7 words/sec
 * (~162wpm) — fast, not rushed. At the live test's measured calm pace
 * (36 words / 19.1s ≈ 1.9wps) even 5-word lines cannot fit a 1.5s cut,
 * which is why the budget and the TTS direction both changed.
 */
export const RAPID_LIST_EFFECTIVE_WORDS_PER_SEC = 2.7;
/** Cap for the voice-chain tempo correction on rapid-list runs. */
export const RAPID_LIST_TTS_MAX_TEMPO = 1.18;

export interface RapidListWordBudget {
  minWords: number;
  targetWords: number;
  maxWords: number;
  effectiveWordsPerSec: number;
}

/** Spoken words that fit one point: 1.2s→3, 1.5s→4, 1.6s→4. */
export function rapidListWordBudget(perPointSec: number): RapidListWordBudget {
  if (typeof perPointSec !== 'number' || !Number.isFinite(perPointSec)
    || perPointSec < RAPID_LIST_MIN_PER_POINT_SEC
    || perPointSec > RAPID_LIST_MAX_PER_POINT_SEC) {
    return { ...ZERO_WORD_BUDGET };
  }
  const maxWords = clamp(
    Math.floor(perPointSec * RAPID_LIST_EFFECTIVE_WORDS_PER_SEC),
    3,
    5
  );
  return {
    minWords: Math.max(2, maxWords - 1),
    targetWords: maxWords,
    maxWords,
    effectiveWordsPerSec: RAPID_LIST_EFFECTIVE_WORDS_PER_SEC,
  };
}

/** Hook title must fit this many lines at a readable size (defect: live
 * title rendered 4 lines). Prompt budget keeps new hooks short; the
 * layout fit step-down + lint handle longer ones honestly. */
export const RAPID_LIST_TITLE_MAX_LINES = 2;
export const RAPID_LIST_TITLE_MAX_CHARS = 28;
/** Readable floor for the fitted title on the 1080-wide canvas. The fit
 * never shrinks below this; a title that still needs more lines fails
 * the format lint instead of rendering unreadable. */
export const RAPID_LIST_MIN_TITLE_FONT_PX = 48;
/** Bold display glyph advance used by BOTH the layout estimator and the
 * ASS renderer, so estimated lines == rendered lines. */
export const RAPID_LIST_TITLE_CHAR_WIDTH_EM = 0.62;
export const RAPID_LIST_TOTAL_RANGE_SEC: readonly [number, number] = Object.freeze([15, 25] as const);
/** Default type-scale base (caption role) on the 1080-wide canvas. */
export const RAPID_LIST_DEFAULT_BASE_PX = 48;
/**
 * Readable floor for numbered labels on the 1080-wide canvas (the
 * type-scale caption minimum). The layout may step labels down from the
 * type-scale label size to this floor — disclosed in warnings — and
 * then caps how many rows stay visible instead of shrinking further.
 * Batch-2 live defect: the old floor was the caption size itself (48px
 * at the default base), so 7 points with 3-line labels could not fit
 * and the end card was clamped up over label 7.
 */
export const RAPID_LIST_MIN_LABEL_FONT_PX = 36;
/** Label line height factor; row rects reserve this per wrapped line. */
export const RAPID_LIST_LABEL_LINE_HEIGHT = 1.18;
/** Readable floor for end-card heading/CTA text on the 1080-wide canvas. */
export const RAPID_LIST_MIN_END_CARD_FONT_PX = 40;
/** Spoken-subtitle centre as a frame-height fraction (batch 19:
 * shared subtitle zone centre y=1194/1920 from layoutSafeZones;
 * the old 0.88 centre sat inside the bottom platform UI and
 * measured failing the safe-zone audit in batch 18). */
export const RAPID_LIST_CAPTION_CENTER_FRAC = SUBTITLE_CENTER_Y_FRAC;
/** Spoken-subtitle size on the 1080-wide canvas (20 design units × 2). */
export const RAPID_LIST_CAPTION_FONT_PX = 40;
/** Caption zone reserves this many spoken lines above the end card. */
export const RAPID_LIST_CAPTION_ZONE_LINES = 2;
/** Fewer visible rows than this is not a list any more: hard layout fail. */
export const RAPID_LIST_MIN_VISIBLE_ROWS = 3;

export type RapidListCardSource = 'meme' | 'stock' | 'none';

export interface RapidListConfig {
  pointCount: number;
  perPointSec: number;
  typeScalePreset: TypeScalePresetId;
  typeScaleBasePx: number;
  cardSource: RapidListCardSource;
  /** Verdict-line variant (batch 6). Absent = classic_terse (back-compat
   * for stored configs); resolveRapidListVariant is the only reader. */
  variant?: RapidListVariantId;
  /** Verdict word-budget mode (batch 8): how verdict_5 resolves the
   * words-vs-seconds tension. Absent = legacy verdict budget (7–9 words
   * at 2.4s) so stored configs round-trip; brain/coordinator set it. */
  verdictBudgetMode?: VerdictBudgetModeId;
}

export const RAPID_LIST_DEFAULT_CONFIG: RapidListConfig = {
  pointCount: RAPID_LIST_DEFAULT_POINTS,
  perPointSec: RAPID_LIST_DEFAULT_PER_POINT_SEC,
  typeScalePreset: DEFAULT_TYPE_SCALE_PRESET,
  typeScaleBasePx: RAPID_LIST_DEFAULT_BASE_PX,
  cardSource: 'meme',
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Validate/clamp untrusted config (Studio body, pipeline params).
 * Every clamp is disclosed in notes — nothing is silently changed.
 */
export function normalizeRapidListConfig(input: unknown): {
  config: RapidListConfig;
  notes: string[];
} {
  try {
    return normalizeRapidListConfigInner(input);
  } catch {
    // Throwing getters fail closed to defaults (value withheld).
    return {
      config: { ...RAPID_LIST_DEFAULT_CONFIG },
      notes: ['Rapid-list config unreadable (throwing input) — defaults apply, value never echoed.'],
    };
  }
}
function normalizeRapidListConfigInner(input: unknown): {
  config: RapidListConfig;
  notes: string[];
} {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const notes: string[] = [];

  // Variant (batch 6): only a recognised id is kept; anything else is
  // disclosed and falls back to classic ranges. Absent = classic, and the
  // field stays absent so stored classic configs round-trip unchanged.
  let variant: RapidListVariantId | undefined;
  if (raw.variant != null) {
    if (isRapidListVariantId(raw.variant)) {
      variant = raw.variant;
    } else {
      notes.push(
        'Unknown rapid-list variant ignored (value never echoed) — classic terse ranges apply.',
      );
    }
  }
  const spec = rapidListVariantSpec(variant);
  let verdictBudgetMode: VerdictBudgetModeId | undefined;
  if (raw.verdictBudgetMode != null) {
    if (variant === 'verdict_5' && isVerdictBudgetModeId(raw.verdictBudgetMode)) {
      verdictBudgetMode = raw.verdictBudgetMode;
    } else {
      notes.push(
        'Verdict budget mode ignored (value never echoed) — it only applies to the verdict_5 variant (tight_words / long_scenes).',
      );
    }
  }
  const perPointRange = verdictBudgetMode
    ? VERDICT_BUDGET_MODES[verdictBudgetMode].perPointSec
    : spec.perPointSec;

  let pointCount = spec.pointCount.default;
  if (raw.pointCount != null) {
    // Batch 90: numbers only (a phone-shaped string previously
    // coerced and echoed in the clamp note); notes never echo
    // the raw supplied value.
    if (typeof raw.pointCount === 'number' && Number.isFinite(raw.pointCount)) {
      const n = Math.round(raw.pointCount);
      pointCount = clamp(n, spec.pointCount.min, spec.pointCount.max);
      if (pointCount !== n) {
        notes.push(
          `Point count clamped to ${pointCount} (${spec.label} range ${spec.pointCount.min}–${spec.pointCount.max}; supplied value not echoed).`
        );
      }
    } else {
      notes.push('Point count ignored (not a finite number; value never echoed) — default applies.');
    }
  }

  let perPointSec = perPointRange.default;
  if (raw.perPointSec != null) {
    if (typeof raw.perPointSec === 'number'
      && Number.isFinite(raw.perPointSec) && raw.perPointSec > 0) {
      const n = raw.perPointSec;
      perPointSec = round2(clamp(n, perPointRange.min, perPointRange.max));
      if (perPointSec !== round2(n)) {
        notes.push(
          `Per-point seconds clamped to ${perPointSec}s (${verdictBudgetMode ? VERDICT_BUDGET_MODES[verdictBudgetMode].label : spec.label} range ${perPointRange.min}–${perPointRange.max}s; supplied value not echoed).`
        );
      }
    } else {
      notes.push('Per-point seconds ignored (not a finite positive number; value never echoed) — default applies.');
    }
  }

  const typeScalePreset = TYPE_SCALE_PRESET_IDS.includes(raw.typeScalePreset as TypeScalePresetId)
    ? (raw.typeScalePreset as TypeScalePresetId)
    : DEFAULT_TYPE_SCALE_PRESET;

  let typeScaleBasePx = RAPID_LIST_DEFAULT_BASE_PX;
  if (raw.typeScaleBasePx != null) {
    if (typeof raw.typeScaleBasePx === 'number'
      && Number.isFinite(raw.typeScaleBasePx) && raw.typeScaleBasePx > 0) {
      typeScaleBasePx = clamp(Math.round(raw.typeScaleBasePx), 32, 72);
    }
  }

  const cardSource: RapidListCardSource =
    raw.cardSource === 'stock' || raw.cardSource === 'none' ? raw.cardSource : 'meme';

  return {
    config: {
      pointCount,
      perPointSec,
      typeScalePreset,
      typeScaleBasePx,
      cardSource,
      ...(variant ? { variant } : {}),
      ...(verdictBudgetMode ? { verdictBudgetMode } : {}),
    },
    notes,
  };
}

/**
 * Pacing plan in generationQuality's shape so the existing prompt,
 * enforcement and acceptance code consume it unchanged.
 * maxVoiceWordsPerScene is the split-avoidance ceiling (7), NOT the
 * spoken budget (rapidListWordBudget, 4 at 1.5s/point): splitting a
 * point would break the numbered promise, so over-budget lines are
 * caught by the Stage-2 retry + format lint instead.
 */
export function rapidListPacingPlan(rawConfig: RapidListConfig): PacingPlan {
  const config = normalizeRapidListConfig(rawConfig).config;
  const targetTotalSec = round2(config.pointCount * config.perPointSec);
  return {
    perSceneSec: config.perPointSec,
    targetSceneCount: config.pointCount,
    targetTotalSec,
    totalInRange:
      targetTotalSec >= PACING_TOTAL_RANGE_SEC[0] && targetTotalSec <= PACING_TOTAL_RANGE_SEC[1],
    // Variant split ceiling: verdict lines (9 words) must never be split
    // either — ceiling 10 there, 7 for classic/two-tier.
    maxVoiceWordsPerScene: rapidListVariantSpec(resolveRapidListVariant(config)).splitCeilingWords,
    sourceAvgShotLengthSec: config.perPointSec,
  };
}

export const RAPID_LIST_PACING_CITATION =
  'rapid numbered list format (reference reel @realahmadbranding Dg1iVCCz9rw, n=1): one point per scene at the configured per-point seconds';

/** Stage 2 prompt block: format structure + the reference's content lessons as rules. */
export function rapidListPromptBlock(config: RapidListConfig, opts: { handle?: string } = {}): string {
  try {
    return rapidListPromptBlockInner(config, opts);
  } catch {
    return rapidListPromptBlockInner({ ...RAPID_LIST_DEFAULT_CONFIG }, {});
  }
}
function rapidListPromptBlockInner(rawConfig: RapidListConfig, opts: { handle?: string }): string {
  // Batch 90: config re-normalized (bounded numbers only) and the
  // handle slug-validated — injection/phone handles never reach
  // the prompt; an unsafe handle reads as 'the creator'.
  const config = normalizeRapidListConfig(rawConfig).config;
  const contentPoints = config.pointCount - 1;
  const handle = screenedHandle(opts?.handle) || 'the creator';
  const budget = rapidListWordBudget(config.perPointSec);
  return [
    `RAPID NUMBERED LIST FORMAT (chosen format — this overrides the generic structure choice AND any generic word cap above):`,
    `- Exactly ${config.pointCount} scenes = ${config.pointCount} numbered points, one point per scene, ~${config.perPointSec}s each. Scene 1 is point 1; there is no separate intro scene.`,
    `- The hook/title stays on screen the whole reel, so it must fit ${RAPID_LIST_TITLE_MAX_LINES} big lines: at most ${RAPID_LIST_TITLE_MAX_CHARS} characters including spaces — count them. Shorter is better; cut adjectives before cutting the specific stake. A numbered-list title ("${config.pointCount} reasons/ways …") is GENERIC and eliminated unless the title itself carries BOTH a specific mechanism (named process + causal verb — not a topic label or harm verb like "rot"/"trap") AND the buyer-traced stake (their figure + its unit/object) inside the cap; a figure, stance, or mechanism word alone does not rescue it. If both halves cannot fit honestly, write a non-numbered specific hook instead (buyer's own figure/object, first-person position, or contrast verdict) — the numbered point labels still accumulate on screen. Never invent a mechanism or figure to save the list shape.`,
    `- Points 1–${contentPoints} are mistakes/reasons/tips in this niche. Each voiceoverLine is ONE short spoken line: ${budget.minWords}–${budget.maxWords} words, hard maximum ${budget.maxWords} words (count every word; ${config.pointCount} lines × ${budget.maxWords} = at most ${config.pointCount * budget.maxWords} spoken words total), simple everyday words, no jargon, no digits in the voiceover (spell numbers out). A ${budget.maxWords + 1}-word line will not fit its ${config.perPointSec}s cut and the script will be sent back.`,
    `- Each onScreenCaption is the point's numbered-label VERDICT/SHARP PHRASE: 2–5 words with a verb, judgement, or number+unit — never a noun label naming the picture — NOT a copy of the spoken line, and do NOT write the number yourself — the layout adds "1." "2." etc. and the list accumulates on the left.`,
    `- Order for retention: strongest point LAST among points 1–${contentPoints}. Do not give the payoff early; earlier points build, the last content point is the one worth waiting for.`,
    `- Advice must be specific, never basic/generic: if a point could apply to any niche unchanged, rewrite it until it only fits this niche and this audience. Borrow proven angles from other niches and adapt them; a defensible controversial take is allowed, fake controversy is not.`,
    `- Every point needs a pattern interrupt: visualDescription must name one concrete reaction image idea for the upper-right card (a face, object or meme-style reaction that pictures the point), different every point. concreteNouns: 1–3 nouns for that card.`,
    `- Voice direction: brisk, energetic list delivery with short pauses between points — plain and human, never robotic, never a slow quiet night-time pace.`,
    `- Point ${config.pointCount} (final scene) is the follow CTA, written as the biggest numbered reason — the joke that not following ${handle} is the real mistake. Spoken line ${budget.minWords}–${budget.maxWords} words and it must say "follow", onScreenCaption is the CTA headline. NEVER write "follow for more". The profile card shows on this point.`,
    `- Post captions still follow the caption rules: no numbered list in the post caption, no banned hype phrases. The numbers live on screen, not in the caption.`,
  ].join('\n');
}

/**
 * Deterministic display shortening for the persistent title: the count
 * word becomes a digit (digits are fine on screen) and a trailing full
 * stop is dropped. Content words are never dropped — shortening the
 * meaning is the model's job (prompt + retry), not a string hack.
 * "Seven reasons your savings lose to inflation." (46 chars) becomes
 * "7 reasons your savings lose to inflation" (41).
 */
export function shortenRapidListTitleForDisplay(text: string): string {
  let out = String(text ?? '').replace(/\s+/g, ' ').trim();
  out = out.replace(/\b(five|six|seven|eight|nine|ten|eleven|twelve)\b/i, (m) =>
    String(NUMBER_WORDS[m.toLowerCase()])
  );
  out = out.replace(/\.+$/, '').trim();
  return out;
}

/**
 * Greedy word-wrap line count — the exact algorithm the ASS renderer
 * uses (wrapCaptionLines), so the layout estimate cannot disagree with
 * the rendered title. The old ceil(length / charsPerLine) estimate
 * undercounted word-wrap waste and let a 4-line title through as "3".
 */
export function countWrappedLines(text: string, charsPerLine: number): number {
  const max = Math.max(8, charsPerLine);
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length === 0) return 0;
  let lines = 1;
  let current = 0;
  for (const word of words) {
    const next = current === 0 ? word.length : current + 1 + word.length;
    if (next > max && current > 0) {
      lines += 1;
      current = word.length;
    } else {
      current = next;
    }
  }
  return lines;
}

export interface RapidListTitleFit {
  /** Display text after deterministic shortening. */
  text: string;
  originalText: string;
  shortened: boolean;
  fontPx: number;
  lines: number;
  charsPerLine: number;
  /** True when the title fits within the line cap at/above the floor. */
  fits: boolean;
  /** A single word wider than the line at the fitted size. */
  overflowWord: boolean;
}

/**
 * Fit the hook title to at most RAPID_LIST_TITLE_MAX_LINES lines by
 * stepping the size down from the type-scale hook size to the readable
 * floor. Never shrinks below the floor: if it still needs more lines,
 * fits=false and the caller warns/fails honestly instead of rendering
 * tiny type. Shared by the layout and the ASS renderer (which re-fits
 * stored runs, so old records with a 4-line title render fixed too).
 */
export function fitRapidListTitle(params: {
  text: string;
  widthPx: number;
  preferredFontPx: number;
  minFontPx?: number;
  maxLines?: number;
}): RapidListTitleFit {
  try {
    return fitRapidListTitleInner(params);
  } catch {
    return {
      text: 'title withheld', originalText: 'title withheld',
      shortened: false, fontPx: RAPID_LIST_MIN_TITLE_FONT_PX,
      lines: RAPID_LIST_TITLE_MAX_LINES + 1, charsPerLine: 8,
      fits: false, overflowWord: true,
    };
  }
}
function fitRapidListTitleInner(params: {
  text: string;
  widthPx: number;
  preferredFontPx: number;
  minFontPx?: number;
  maxLines?: number;
}): RapidListTitleFit {
  // Batch 90: bounded fit inputs — minFontPx 1 / maxLines
  // Infinity / unbounded width previously read fits:true at
  // unreadable sizes. Unsafe title text is withheld, not echoed.
  const rawText = typeof params?.text === 'string' ? params.text : '';
  const originalText = screenedRapidText(rawText, 200, 'title withheld');
  const text = shortenRapidListTitleForDisplay(originalText);
  const widthPx = typeof params?.widthPx === 'number'
    && Number.isFinite(params.widthPx)
    ? clamp(Math.round(params.widthPx), 320, 1080) : 320;
  const minFloor = widthPx >= 640 ? RAPID_LIST_MIN_TITLE_FONT_PX : 24;
  const minFontPx = typeof params?.minFontPx === 'number'
    && Number.isFinite(params.minFontPx)
    ? clamp(Math.round(params.minFontPx), minFloor, 96)
    : RAPID_LIST_MIN_TITLE_FONT_PX;
  const maxLines = typeof params?.maxLines === 'number'
    && Number.isFinite(params.maxLines)
    ? clamp(Math.round(params.maxLines), 1, RAPID_LIST_TITLE_MAX_LINES)
    : RAPID_LIST_TITLE_MAX_LINES;
  const charsAt = (fontPx: number) =>
    Math.max(8, Math.floor(widthPx / (fontPx * RAPID_LIST_TITLE_CHAR_WIDTH_EM)));
  const preferred = typeof params?.preferredFontPx === 'number'
    && Number.isFinite(params.preferredFontPx)
    ? clamp(Math.round(params.preferredFontPx), minFontPx, 200) : minFontPx;
  let fontPx = Math.max(minFontPx, preferred);
  let charsPerLine = charsAt(fontPx);
  let lines = countWrappedLines(text, charsPerLine);
  while (lines > maxLines && fontPx > minFontPx) {
    fontPx = Math.max(minFontPx, Math.min(fontPx - 1, Math.floor(fontPx * 0.92)));
    charsPerLine = charsAt(fontPx);
    lines = countWrappedLines(text, charsPerLine);
  }
  const longestWord = Math.max(0, ...text.split(/\s+/).filter(Boolean).map((w) => w.length));
  return {
    text,
    originalText,
    shortened: text !== originalText,
    fontPx,
    lines,
    charsPerLine,
    fits: lines <= maxLines,
    overflowWord: longestWord > charsPerLine,
  };
}

/** Greedy word-wrap (same algorithm as assBuilder.wrapCaptionLines). */
export function wrapRapidListText(text: string, charsPerLine: number): string {
  const max = Math.max(8, charsPerLine);
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (!line) line = word;
    else if (line.length + 1 + word.length <= max) line = `${line} ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.join('\n');
}

export interface RapidListEndCardTextFit {
  text: string;
  fontPx: number;
  lines: number;
  charsPerLine: number;
  fits: boolean;
}

/**
 * Fit rapid-list end-card text inside the safe width. The 12 Dec re-test
 * rendered its CTA as one 85px line wider than the frame. Wrap first and
 * step down only to a readable floor; if the floor still needs more than
 * maxLines, keep the wrapped text (fits=false) rather than shrinking it
 * unreadably — the layout reserves the actual wrapped height and the
 * lint surfaces it. Lives here (not assBuilder) so the layout geometry
 * and the renderer share one fit; assBuilder re-exports it.
 */
export function fitRapidListEndCardText(params: {
  text: string;
  widthPx: number;
  preferredFontPx: number;
  minFontPx?: number;
  maxLines?: number;
}): RapidListEndCardTextFit {
  try {
    return fitRapidListEndCardTextInner(params);
  } catch {
    return {
      text: 'text withheld', fontPx: RAPID_LIST_MIN_END_CARD_FONT_PX,
      lines: 3, charsPerLine: 8, fits: false,
    };
  }
}
function fitRapidListEndCardTextInner(params: {
  text: string;
  widthPx: number;
  preferredFontPx: number;
  minFontPx?: number;
  maxLines?: number;
}): RapidListEndCardTextFit {
  const safeText = screenedRapidText(params?.text, 200, 'text withheld');
  const widthPx = typeof params?.widthPx === 'number'
    && Number.isFinite(params.widthPx)
    ? clamp(Math.round(params.widthPx), 320, 1080) : 320;
  const minFontPx = typeof params?.minFontPx === 'number'
    && Number.isFinite(params.minFontPx)
    ? clamp(Math.round(params.minFontPx), 24, 96) : 48;
  const maxLines = typeof params?.maxLines === 'number'
    && Number.isFinite(params.maxLines)
    ? clamp(Math.round(params.maxLines), 1, 4) : 2;
  const preferred = typeof params?.preferredFontPx === 'number'
    && Number.isFinite(params.preferredFontPx)
    ? clamp(Math.round(params.preferredFontPx), minFontPx, 200) : minFontPx;
  let fontPx = Math.max(minFontPx, preferred);

  const measure = (size: number) => {
    const charsPerLine = Math.max(
      8,
      Math.floor(widthPx / (size * RAPID_LIST_TITLE_CHAR_WIDTH_EM))
    );
    const text = wrapRapidListText(safeText, charsPerLine);
    const lines = text ? text.split('\n').length : 0;
    const longestWord = Math.max(
      0,
      ...safeText.trim().split(/\s+/).filter(Boolean).map((word) => word.length)
    );
    return {
      text,
      fontPx: size,
      lines,
      charsPerLine,
      fits: lines <= maxLines && longestWord <= charsPerLine,
    };
  };

  let fit = measure(fontPx);
  while (!fit.fits && fontPx > minFontPx) {
    fontPx = Math.max(minFontPx, Math.min(fontPx - 1, Math.floor(fontPx * 0.92)));
    fit = measure(fontPx);
  }
  return fit;
}

/**
 * Pre-TTS script check for the bounded Stage-2 retry: violations that
 * would stretch cadence or overflow the title are sent back to the
 * model once with the exact lines quoted, instead of being discovered
 * after voice re-timing. Empty array = script fits the format.
 */
export function rapidListScriptViolations(params: {
  config: RapidListConfig;
  hook: string;
  spokenLines: string[];
}): string[] {
  let config: RapidListConfig;
  let hook: string;
  let spokenLines: string[];
  try {
    config = normalizeRapidListConfig(params?.config).config;
    hook = typeof params?.hook === 'string' ? params.hook : '';
    spokenLines = (Array.isArray(params?.spokenLines)
      ? params.spokenLines.slice(0, 24) : [])
      .map((l) => (typeof l === 'string' ? l : ''));
  } catch {
    return ['Rapid-list script unreadable (throwing input) — withheld, not passed.'];
  }
  // Batch 6: variant-aware budget — verdict lines are 7-9 words by design;
  // the classic 5-word cap must not send them back.
  const budget = rapidListConfigWordBudget(config);
  const violations: string[] = [];
  if (spokenLines.length !== config.pointCount) {
    violations.push(
      `${spokenLines.length} scenes generated vs ${config.pointCount} numbered points promised — produce exactly ${config.pointCount} scenes.`
    );
  }
  spokenLines.forEach((line, i) => {
    const words = wordsOf(line).length;
    if (words === 0) {
      violations.push(`Point ${i + 1}: spoken line is empty.`);
    } else if (words > budget.maxWords) {
      violations.push(
        `Point ${i + 1}: "${screenedRapidText(line, 200, 'line withheld')}" is ${words} words — hard maximum is ${budget.maxWords} so it fits its ${config.perPointSec}s cut. Rewrite it in ${budget.minWords}–${budget.maxWords} words without losing the specific point.`
      );
    }
  });
  const displayTitle = shortenRapidListTitleForDisplay(hook);
  if (displayTitle.length > RAPID_LIST_TITLE_MAX_CHARS) {
    violations.push(
      `Hook title "${screenedRapidText(hook, 200, 'title withheld')}" is ${displayTitle.length} characters on screen — maximum is ${RAPID_LIST_TITLE_MAX_CHARS} so it fits ${RAPID_LIST_TITLE_MAX_LINES} big lines. Rewrite it shorter, keeping the specific stake; a numbered-list shape only survives with a specific mechanism + buyer-traced stake in the title, otherwise use a non-numbered specific hook.`
    );
  }
  return violations;
}

export interface RapidListPoint {
  /** 1-based point number; label rendered as "N. headline". */
  index: number;
  kind: 'point' | 'cta';
  spokenLine: string;
  /** On-screen numbered-label headline (layout adds the number). In the
   * two_tier variant this IS the verdict caption (complete verdict phrase). */
  label: string;
  /** Two-tier verdict caption when the parent stores it separately from
   * the label; stance lint prefers this over label when present. */
  verdictCaption?: string;
  /** Search text for the upper-right card image. */
  visualQuery: string;
  cardAssetId?: string;
  cardSource?: string;
  /** Recorded licence for the card asset; meme cards are "licence unknown". */
  cardLicence?: string;
  cardNote?: string;
}

export interface RapidListLintIssue {
  kind: string;
  severity: 'fail' | 'warn';
  note: string;
}

export interface RapidListLint {
  passed: boolean;
  issues: RapidListLintIssue[];
}

export interface RapidListLayout {
  frameW: number;
  frameH: number;
  marginL: number;
  marginR: number;
  safeWidthPx: number;
  typeScale: TypeScaleResult;
  title: {
    x: number; y: number; w: number; h: number; fontPx: number;
    /** Display text (deterministically shortened) and its wrapped line
     * count at fontPx — the renderer draws exactly this. Optional only
     * so records stored before the title-fit fix still type-check; the
     * ASS renderer re-fits those from titleHook. */
    text?: string; lines?: number; charsPerLine?: number;
  };
  list: {
    x: number;
    y: number;
    w: number;
    /** Reserved list-zone height (title bottom → end-card top). */
    h?: number;
    /** Tallest row height; rows carry their own heights. */
    rowH: number;
    /** Label size actually used after the fit check (never below the
     * RAPID_LIST_MIN_LABEL_FONT_PX readable floor). */
    labelFontPx: number;
    /**
     * How many accumulating rows stay visible at once. Equals the point
     * count when everything fits; smaller when the oldest labels fade
     * out as new points land (disclosed in warnings) instead of the
     * list running into the end card. Absent on records stored before
     * the batch-3 geometry fix — the renderer recomputes those.
     */
    visibleRowCap?: number;
    /** Per-point row rect at the moment the point lands (its window). */
    rows: { index: number; x: number; y: number; w: number; h: number }[];
  };
  card: { x: number; y: number; w: number; h: number };
  endCard: {
    x: number; y: number; w: number; h: number;
    headingFontPx: number; ctaFontPx: number;
    headingLines?: number; ctaLines?: number;
  };
  /** Reserved spoken-subtitle zone (centre y=1194, bottom at the safe edge 1248 on 1080x1920). */
  captionZone?: { x: number; y: number; w: number; h: number; centerY: number; fontPx: number };
  /**
   * True when every zone (title / list / card / end card / caption) is
   * disjoint at readable sizes. False is a hard failure the format
   * lint surfaces as a fail — approval stays blocked rather than
   * rendering an overlapped reel. Absent on pre-batch-3 records.
   */
  fits?: boolean;
  hardFailures?: string[];
  warnings: string[];
}

/**
 * Layout geometry for 1080x1920 (parameterised for other frames).
 * Batch 19 safe-zone redesign: margins and zone edges come from
 * layoutSafeZones (the existing audit bands — safe x 120..888,
 * cover rows 480..1640, safe bottom 1248). Batch 18 measured the
 * old layout failing those audits (title y~134 above the grid
 * band, subtitle centre 88% inside the bottom UI, marginL 76 in
 * the left inset); the whole stack now lives inside the
 * cover∩safe box y 480..1248. To fit that box the list takes the
 * full safe width (labels wrap to fewer lines) and the card image
 * moves to the safe top strip above the title (y 304..464: below
 * the top HUD inset, above the grid band, so the grid crop simply
 * excludes it instead of slicing it). Title/end-card type caps
 * step down (76/52/48px) — disclosed in warnings when fitted.
 *
 * Zones are reserved top-to-bottom and are disjoint BY CONSTRUCTION
 * (batch-3 fix for the batch-2 live defect, where the end card was
 * clamped up over label 7 on 7-point lists with 3-line labels):
 *   card (top strip) → title → accumulating list → end card →
 *   caption zone (centre y=1194, bottom at the safe edge).
 * The caption zone and the end card (fitted heading + CTA block) are
 * reserved first from the bottom; the list gets what remains. Labels
 * step down from the type-scale size to the 36px readable floor
 * (disclosed), then the visible-row cap drops: the oldest labels fade
 * as new points land (disclosed) instead of overlapping. If even
 * RAPID_LIST_MIN_VISIBLE_ROWS rows cannot fit at the floor, fits=false
 * with hardFailures — the format lint turns that into a fail that
 * blocks approval. Nothing is ever clamped into another zone and type
 * is never shrunk below its readable floor silently.
 */
export function rapidListLayout(params: {
  config: RapidListConfig;
  titleText?: string;
  /** Point labels, so row height accounts for wrapping (synthetic render
   * 12 Dec 2026 showed 2-line labels overlapping 1-line rows). Missing
   * labels are sized as worst-case 3-line rows. */
  labels?: string[];
  /** Creator handle for the end-card heading fit (worst case assumed). */
  handle?: string;
  /** CTA point label for the end-card CTA fit (worst case assumed). */
  endCardCtaText?: string;
  frameW?: number;
  frameH?: number;
}): RapidListLayout {
  try {
    return rapidListLayoutInner(params);
  } catch {
    const fallback = rapidListLayoutInner({
      config: { ...RAPID_LIST_DEFAULT_CONFIG },
    });
    return {
      ...fallback,
      fits: false,
      hardFailures: ['Layout input unreadable (throwing input) — geometry withheld, not passed.'],
      warnings: [...fallback.warnings,
        'Layout input unreadable (throwing input) — geometry withheld, not passed.'],
    };
  }
}
function rapidListLayoutInner(params: {
  config: RapidListConfig;
  titleText?: string;
  labels?: string[];
  handle?: string;
  endCardCtaText?: string;
  frameW?: number;
  frameH?: number;
}): RapidListLayout {
  // Batch 90: normalized config + bounded frame + screened text,
  // so forged counts/geometry/text cannot size or echo raw.
  const config = normalizeRapidListConfig(params?.config).config;
  const frameW = typeof params?.frameW === 'number'
    && Number.isFinite(params.frameW)
    ? clamp(Math.round(params.frameW), 320, 2160) : 1080;
  const frameH = typeof params?.frameH === 'number'
    && Number.isFinite(params.frameH)
    ? clamp(Math.round(params.frameH), 320, 3840) : 1920;
  const titleText = screenedRapidText(params?.titleText, 200, '');
  const handle = screenedHandle(params?.handle);
  const endCardCtaText = screenedRapidText(params?.endCardCtaText, 200, '');
  const scale = frameW / 540;
  const wScale = frameW / 1080;
  const marginL = Math.round(TEXT_MARGIN_L_PX * wScale);
  const marginR = Math.round(TEXT_MARGIN_R_PX * wScale);
  const safeWidthPx = frameW - marginL - marginR;
  // No titleText here: fitRapidListTitle owns title sizing/warnings with
  // the renderer's exact wrap algorithm (deriveTypeScale's estimate
  // disagreed with the rendered lines in the live test).
  const typeScale = deriveTypeScale({
    basePx: config.typeScaleBasePx,
    preset: config.typeScalePreset,
    safeWidthPx,
  });
  const warnings = [...typeScale.warnings];
  const hardFailures: string[] = [];
  const sizes = typeScale.sizes;
  const pointCount = config.pointCount;

  // Bold display text averages ~0.62em per character; 0.55 underestimated
  // wrapping and rows overlapped in the synthetic render.
  const CHAR_W = RAPID_LIST_TITLE_CHAR_WIDTH_EM;
  const titleY = Math.round(COVER_BAND.top * (frameH / 1920));
  // Cap the title's preferred size so a high-ratio preset (Golden hook
  // title = 203px at the default base) cannot eat the list zone: the
  // title block stays a title, not half the frame. Disclosed.
  const titleCapPx = Math.round(76 * wScale);
  const titlePreferredPx = Math.min(sizes.hookTitle, titleCapPx);
  if (sizes.hookTitle > titleCapPx) {
    warnings.push(
      `Title capped at ${titleCapPx}px (type-scale hook title ${sizes.hookTitle}px for ${typeScale.preset.name}) so the title block leaves room for the list, end card and captions.`
    );
  }
  // Fit the hook to at most 2 lines (live test rendered 4): exact
  // word-wrap simulation, deterministic display shortening, step-down
  // to the readable floor only — never a silent unreadable shrink.
  const titleFit = fitRapidListTitle({
    text: titleText,
    widthPx: safeWidthPx,
    preferredFontPx: titlePreferredPx,
    minFontPx: Math.round(RAPID_LIST_MIN_TITLE_FONT_PX * wScale),
  });
  const titleFontPx = titleFit.fontPx;
  const titleLines = Math.max(1, titleFit.lines || 2);
  if (titleFit.shortened) {
    warnings.push(
      `Title shortened for display: "${titleFit.originalText}" → "${titleFit.text}" (count as digit, trailing full stop dropped; no content words removed).`
    );
  }
  if (!titleFit.fits || titleFit.overflowWord) {
    const note = `Title "${titleFit.text}" needs ${titleFit.lines} lines even at the readable floor ${titleFit.fontPx}px — it cannot fit ${RAPID_LIST_TITLE_MAX_LINES} lines readably. Shorten the hook to at most ${RAPID_LIST_TITLE_MAX_CHARS} characters; the type was NOT shrunk below the floor.`;
    warnings.push(note);
    hardFailures.push(note);
  } else if (titleFontPx < titlePreferredPx) {
    warnings.push(
      `Title fitted at ${titleFontPx}px in ${titleFit.lines} line(s) (type-scale hook title ${sizes.hookTitle}px) so the hook stays within ${RAPID_LIST_TITLE_MAX_LINES} lines above the list. A hook of at most ${RAPID_LIST_TITLE_MAX_CHARS} characters would keep the full size.`
    );
  }
  const titleH = Math.round(titleFontPx * 1.15 * titleLines);
  const title = {
    x: marginL, y: titleY, w: safeWidthPx, h: titleH, fontPx: titleFontPx,
    text: titleFit.text, lines: titleLines, charsPerLine: titleFit.charsPerLine,
  };

  // ── Reserved bottom zones: caption, then end card above it ──────────
  const captionFontPx = Math.round(RAPID_LIST_CAPTION_FONT_PX * wScale);
  const captionCenterY = Math.round(frameH * RAPID_LIST_CAPTION_CENTER_FRAC);
  const captionZoneH =
    Math.ceil(captionFontPx * 1.15 * RAPID_LIST_CAPTION_ZONE_LINES) + Math.round(8 * scale);
  const captionZone = {
    x: marginL,
    y: captionCenterY - Math.round(captionZoneH / 2),
    w: safeWidthPx,
    h: captionZoneH,
    centerY: captionCenterY,
    fontPx: captionFontPx,
  };

  // End card: fitted heading (handle) + CTA block. Preferred sizes are
  // capped so the block reserves a bounded zone; the actual wrapped
  // height is reserved, so a 2-line CTA can never reach the caption
  // zone or the list. Unknown text assumes the worst case (1-line
  // heading + 2-line CTA at the caps).
  const endFloorPx = Math.round(RAPID_LIST_MIN_END_CARD_FONT_PX * wScale);
  const endGapPx = Math.round(6 * scale);
  const endPadPx = Math.round(4 * scale);
  const zoneGapPx = Math.round(6 * scale);
  const headingCapPx = Math.round(52 * wScale);
  const ctaCapPx = Math.round(48 * wScale);
  // Batch 19: the end card shares the 480..1248 stack with title,
  // list and subtitle zone, so its height budget is bounded
  // (~160px on 1920) — a 2-line CTA shrinks type toward the floor
  // instead of starving the list zone below 3 visible rows.
  const maxEndCardH = Math.round(frameH * (160 / 1920));
  let headingFit = handle
    ? fitRapidListEndCardText({
        text: handle,
        widthPx: safeWidthPx,
        preferredFontPx: Math.min(sizes.heading, headingCapPx),
        minFontPx: endFloorPx,
        maxLines: 2,
      })
    : { text: '', fontPx: Math.min(sizes.heading, headingCapPx), lines: 1, charsPerLine: 0, fits: true };
  let ctaFit = endCardCtaText
    ? fitRapidListEndCardText({
        text: endCardCtaText,
        widthPx: safeWidthPx,
        preferredFontPx: Math.min(sizes.cta, ctaCapPx),
        minFontPx: endFloorPx,
        maxLines: 2,
      })
    : { text: '', fontPx: Math.min(sizes.cta, ctaCapPx), lines: 2, charsPerLine: 0, fits: true };
  const endBlockH = () =>
    Math.ceil(headingFit.lines * headingFit.fontPx * 1.15) +
    endGapPx +
    Math.ceil(ctaFit.lines * ctaFit.fontPx * 1.15) +
    endPadPx;
  // Shrink the larger of the two toward the floor if the block would
  // reserve more than its zone budget (e.g. 2-line handle + 2-line CTA).
  while (endBlockH() > maxEndCardH && (headingFit.fontPx > endFloorPx || ctaFit.fontPx > endFloorPx)) {
    if (headingFit.fontPx >= ctaFit.fontPx && headingFit.fontPx > endFloorPx) {
      const next = Math.max(endFloorPx, headingFit.fontPx - 2);
      headingFit = handle
        ? fitRapidListEndCardText({ text: handle, widthPx: safeWidthPx, preferredFontPx: next, minFontPx: endFloorPx, maxLines: 2 })
        : { ...headingFit, fontPx: next };
    } else if (ctaFit.fontPx > endFloorPx) {
      const next = Math.max(endFloorPx, ctaFit.fontPx - 2);
      ctaFit = endCardCtaText
        ? fitRapidListEndCardText({ text: endCardCtaText, widthPx: safeWidthPx, preferredFontPx: next, minFontPx: endFloorPx, maxLines: 2 })
        : { ...ctaFit, fontPx: next };
    } else break;
  }
  if (!headingFit.fits || !ctaFit.fits) {
    warnings.push(
      `End-card text wraps to ${headingFit.lines} heading line(s) + ${ctaFit.lines} CTA line(s) even at the ${endFloorPx}px readable floor — its full height is reserved above the captions, so the list zone shrinks. Shorten the handle/CTA label for a cleaner end card.`
    );
  }
  if (headingFit.fontPx < sizes.heading || ctaFit.fontPx < sizes.cta) {
    warnings.push(
      `End card fitted at ${headingFit.fontPx}px heading / ${ctaFit.fontPx}px CTA (type-scale ${sizes.heading}px) so its reserved zone stays clear of the list and captions.`
    );
  }
  const endCardH = endBlockH();
  const endCard = {
    x: marginL,
    y: captionZone.y - zoneGapPx - endCardH,
    w: safeWidthPx,
    h: endCardH,
    headingFontPx: headingFit.fontPx,
    ctaFontPx: ctaFit.fontPx,
    headingLines: headingFit.lines,
    ctaLines: ctaFit.lines,
  };

  // ── List zone: whatever remains between title and end card ─────────
  const listY = titleY + titleH + Math.round(8 * scale);
  // Full safe width (batch 19): the card no longer shares the list
  // column, so labels wrap to fewer lines inside the shorter stack.
  const listW = safeWidthPx;
  const listBudgetH = Math.max(0, endCard.y - zoneGapPx - listY);
  const rowGapPx = Math.round(4 * scale);
  const labelFloorPx = Math.round(RAPID_LIST_MIN_LABEL_FONT_PX * wScale);
  const suppliedLabels = (Array.isArray(params?.labels)
    ? params.labels.slice(0, 24) : [])
    .map((l) => screenedRapidText(l, 200, 'label withheld'));
  if (suppliedLabels.length < pointCount) {
    warnings.push(
      'Labels not supplied for every point; missing rows are sized as worst-case 3-line labels so the geometry check holds whatever the model writes.'
    );
  }
  // Lines per label at a candidate size, uncapped: a label needing 4+
  // lines reserves 4+ lines (the old estimator capped at 3 and rows
  // overlapped). Missing labels assume 3 lines.
  const rowHeightsAt = (fontPx: number): number[] => {
    const charsPerLine = Math.max(8, Math.floor(listW / (fontPx * CHAR_W)));
    return Array.from({ length: pointCount }, (_, i) => {
      const label = suppliedLabels[i];
      const lines =
        label == null
          ? 3
          : Math.max(1, countWrappedLines(`${i + 1}. ${label}`, charsPerLine));
      return Math.ceil(fontPx * RAPID_LIST_LABEL_LINE_HEIGHT * lines) + rowGapPx;
    });
  };
  const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
  let labelFontPx = sizes.numberedLabel;
  let rowHeights = rowHeightsAt(labelFontPx);
  while (sum(rowHeights) > listBudgetH && labelFontPx > labelFloorPx) {
    // Coarse steps while large, fine steps near the floor so the fit
    // lands on the largest readable size instead of jumping 40→36px.
    const next = labelFontPx > 48 ? Math.floor(labelFontPx * 0.92) : labelFontPx - 2;
    labelFontPx = Math.max(labelFloorPx, Math.min(labelFontPx - 1, next));
    rowHeights = rowHeightsAt(labelFontPx);
  }
  // Visible-row cap: largest k whose every consecutive k-row window
  // fits the list zone. k = pointCount when the whole list fits.
  let visibleRowCap = pointCount;
  if (sum(rowHeights) > listBudgetH) {
    visibleRowCap = 0;
    for (let k = 1; k <= pointCount; k++) {
      let worstWindow = 0;
      for (let start = 0; start + k <= pointCount; start++) {
        worstWindow = Math.max(worstWindow, sum(rowHeights.slice(start, start + k)));
      }
      if (worstWindow <= listBudgetH) visibleRowCap = k;
    }
  }
  if (labelFontPx < sizes.numberedLabel) {
    warnings.push(
      `Labels fitted at ${labelFontPx}px (type-scale label ${sizes.numberedLabel}px, readable floor ${labelFloorPx}px) so the list stays clear of the end card and captions without overlapping.`
    );
  }
  if (visibleRowCap < pointCount) {
    warnings.push(
      `Only the latest ${visibleRowCap} of ${pointCount} labels stay visible: at the ${labelFloorPx}px readable floor the full list cannot fit between the title and the end card, so the oldest labels fade out as new points land instead of overlapping the end card. Shorter labels (2–5 words) or fewer points keep the whole list on screen.`
    );
  }
  if (visibleRowCap < Math.min(RAPID_LIST_MIN_VISIBLE_ROWS, pointCount)) {
    const note = `List cannot fit readably: even ${Math.min(RAPID_LIST_MIN_VISIBLE_ROWS, pointCount)} labels at the ${labelFloorPx}px floor exceed the ${listBudgetH}px list zone between the title and the end card (labels are wrapping to too many lines). Shorten the labels or reduce the point count — rendering would overlap the end card.`;
    warnings.push(note);
    hardFailures.push(note);
  }
  const cap = Math.max(1, visibleRowCap);
  const rows = rowHeights.map((h, i) => {
    const windowStart = Math.max(0, i - cap + 1);
    return {
      index: i + 1,
      x: marginL,
      y: listY + sum(rowHeights.slice(windowStart, i)),
      w: listW,
      h,
    };
  });
  const rowH = Math.max(...rowHeights);

  // Card image in the safe top strip (batch 19): right-aligned to
  // the safe edge, below the top HUD inset (288) and above the
  // cover band (480), disjoint from title/list/end/caption zones.
  const cardW = Math.round(213 * wScale);
  const card = {
    x: frameW - marginR - cardW,
    y: Math.round((TEXT_SAFE_INSETS.top + 16) * (frameH / 1920)),
    w: cardW,
    h: Math.round(160 * (frameH / 1920)),
  };

  return {
    frameW,
    frameH,
    marginL,
    marginR,
    safeWidthPx,
    typeScale,
    title,
    list: {
      x: marginL, y: listY, w: listW, h: listBudgetH, rowH, labelFontPx,
      visibleRowCap: cap, rows,
    },
    card,
    endCard,
    captionZone,
    fits: hardFailures.length === 0,
    hardFailures,
    warnings,
  };
}

export interface RapidListRunRecord {
  formatId: typeof RAPID_LIST_FORMAT_ID;
  config: RapidListConfig;
  configNotes: string[];
  titleHook: string;
  handle: string;
  points: RapidListPoint[];
  /** Format contract: strongest content point sits last before the CTA. */
  payoffLastDeclared: boolean;
  layout: RapidListLayout;
  lint: RapidListLint;
  /** Honest status of the card-image lane for this run. */
  cardLaneNote: string;
  /** Verdict-line variant this run used (batch 6). Optional only so
   * records stored before variants still type-check. */
  variant?: RapidListVariantId;
  /** Stance read for this run (verdict ratio per point). */
  stance?: RapidListStanceLint;
}

const NUMBER_WORDS: Record<string, number> = {
  five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

const wordsOf = (text: string) => (text || '').trim().split(/\s+/).filter(Boolean);


export interface RapidListTempoAudit {
  visualChangeTimesSec: number[];
  maxGapSec: number;
  interruptsPerPoint: boolean[];
  note: string;
}
/** Batch 7 tempo audit: scene/card swaps + mid-point punches are visual changes. */
export function auditRapidListTempo(params: {
  durationsSec: number[];
  punchInAtSec?: Array<number | null | undefined>;
}): RapidListTempoAudit {
  try {
    return auditRapidListTempoInner(params);
  } catch {
    return {
      visualChangeTimesSec: [], maxGapSec: 0, interruptsPerPoint: [],
      note: 'Tempo audit unmeasured — durations unreadable; not passed.',
    };
  }
}
function auditRapidListTempoInner(params: {
  durationsSec: number[];
  punchInAtSec?: Array<number | null | undefined>;
}): RapidListTempoAudit {
  if (!isRec(params) || !Array.isArray(params.durationsSec)
    || params.durationsSec.length === 0 || params.durationsSec.length > 50
    || params.durationsSec.some((d) => typeof d !== 'number'
      || !Number.isFinite(d) || d <= 0 || d > 60)) {
    return {
      visualChangeTimesSec: [], maxGapSec: 0, interruptsPerPoint: [],
      note: 'Tempo audit unmeasured — durations missing/corrupt/out of range; not passed.',
    };
  }
  const times: number[] = [];
  const interrupts: boolean[] = [];
  let cursor = 0;
  params.durationsSec.forEach((dur, i) => {
    times.push(Math.round(cursor*100)/100);
    const punch = params.punchInAtSec?.[i];
    const has = typeof punch === 'number' && punch > 0.3 && punch < dur - 0.2;
    interrupts.push(has);
    if (has) times.push(Math.round((cursor + punch)*100)/100);
    cursor += dur;
  });
  times.push(Math.round(cursor*100)/100);
  let maxGap = 0;
  for (let i=1;i<times.length;i++) maxGap = Math.max(maxGap, times[i]-times[i-1]);
  maxGap = Math.round(maxGap*100)/100;
  return { visualChangeTimesSec: times, maxGapSec: maxGap, interruptsPerPoint: interrupts,
    note: `Tempo audit: visual changes at ${times.join(', ')}s; longest gap ${maxGap}s; mid-point interrupts on ${interrupts.filter(Boolean).length}/${interrupts.length} points.` };
}

/** Screened field-by-field point copy; unsafe fields withheld
 * and reported by name so the lint can fail closed. No shared
 * references with the caller's point objects. */
function copyRapidPoint(
  raw: unknown, fallbackIndex: number,
): { point: RapidListPoint; unsafe: string[] } {
  const unsafe: string[] = [];
  const get = (k: string): unknown => {
    try {
      return isRec(raw) ? raw[k] : undefined;
    } catch {
      if (!unsafe.includes(k)) unsafe.push(k);
      return undefined;
    }
  };
  const text = (k: string, max: number, fallback: string): string => {
    const v = get(k);
    if (v !== undefined && v !== null
      && (typeof v !== 'string' || rapidTextUnsafe(v)
        || v.replace(/\s+/g, ' ').trim().length > 4000)) {
      unsafe.push(k);
    }
    return screenedRapidText(v, max, fallback);
  };
  const indexRaw = get('index');
  const kindRaw = get('kind');
  const licenceRaw = get('cardLicence');
  const licenceUnsafe = licenceRaw !== undefined && licenceRaw !== null
    && (typeof licenceRaw !== 'string' || rapidTextUnsafe(licenceRaw)
      || licenceRaw.length > 500);
  if (licenceUnsafe) unsafe.push('cardLicence');
  const assetRaw = get('cardAssetId');
  const assetOk = typeof assetRaw === 'string'
    && RAPID_ASSET_ID.test(assetRaw) && !assetRaw.includes('..')
    && !/^\d{9,}$/.test(assetRaw);
  if (assetRaw !== undefined && assetRaw !== null && assetRaw !== ''
    && !assetOk) unsafe.push('cardAssetId');
  const verdictRaw = get('verdictCaption');
  const point: RapidListPoint = {
    index: Number.isInteger(indexRaw) && (indexRaw as number) >= 1
      && (indexRaw as number) <= 24 ? (indexRaw as number) : fallbackIndex,
    kind: kindRaw === 'cta' ? 'cta' : 'point',
    spokenLine: text('spokenLine', 200, 'spoken line withheld'),
    label: text('label', 120, 'label withheld'),
    ...(verdictRaw !== undefined && verdictRaw !== null
      ? { verdictCaption: text('verdictCaption', 120, 'label withheld') }
      : {}),
    visualQuery: text('visualQuery', 200, 'visual query withheld'),
    ...(assetOk ? { cardAssetId: assetRaw as string } : {}),
    ...(get('cardSource') !== undefined && get('cardSource') !== null
      ? { cardSource: text('cardSource', 120, 'card source withheld') }
      : {}),
    ...(licenceRaw !== undefined && licenceRaw !== null
      ? {
          cardLicence: licenceUnsafe
            ? 'licence unknown'
            : screenedRapidText(licenceRaw, 500, 'licence unknown'),
        }
      : {}),
    ...(get('cardNote') !== undefined && get('cardNote') !== null
      ? { cardNote: text('cardNote', 300, 'card note withheld') }
      : {}),
  };
  return { point, unsafe };
}
function copyRapidPoints(raw: unknown): {
  points: RapidListPoint[]; unsafe: Array<{ index: number; fields: string[] }>;
  total: number;
} {
  const list = Array.isArray(raw) ? raw : [];
  const points: RapidListPoint[] = [];
  const unsafe: Array<{ index: number; fields: string[] }> = [];
  list.slice(0, 24).forEach((entry, i) => {
    const copied = copyRapidPoint(entry, i + 1);
    points.push(copied.point);
    if (copied.unsafe.length) {
      unsafe.push({ index: copied.point.index, fields: copied.unsafe });
    }
  });
  return { points, unsafe, total: list.length };
}

/**
 * Deterministic format lint. Fails block approval (wired in
 * critiqueRules.canApproveReel); warnings are disclosed, not blocking.
 * Simple-words and payoff checks are honest heuristics, labelled as such.
 */
export function lintRapidList(params: {
  config: RapidListConfig;
  titleHook: string;
  points: RapidListPoint[];
  payoffLastDeclared: boolean;
  /** @deprecated Batch 90: layout is always recomputed inside
   * the lint; a supplied layout (forged fits flag) is ignored. */
  layout?: RapidListLayout;
  handle?: string;
  /** Mid-point interrupt present per point (batch 7 tempo audit). */
  midPointInterrupts?: boolean[];
}): RapidListLint {
  try {
    return lintRapidListInner(params);
  } catch {
    return {
      passed: false,
      issues: [{
        kind: 'corrupt_input', severity: 'fail',
        note: 'Rapid-list lint input unreadable (throwing input) — withheld, not passed.',
      }],
    };
  }
}
function lintRapidListInner(params: {
  config: RapidListConfig;
  titleHook: string;
  points: RapidListPoint[];
  payoffLastDeclared: boolean;
  layout?: RapidListLayout;
  handle?: string;
  midPointInterrupts?: boolean[];
}): RapidListLint {
  // Batch 90: screened copies only — cardLicence and every other
  // text field are checked, unsafe values fail closed generic.
  const config = normalizeRapidListConfig(params?.config).config;
  const titleUnsafe = typeof params?.titleHook !== 'string'
    || rapidTextUnsafe(params.titleHook);
  const titleHook = screenedRapidText(params?.titleHook, 200, 'title withheld');
  const copied = copyRapidPoints(params?.points);
  const points = copied.points;
  const handle = screenedHandle(params?.handle);
  const issues: RapidListLintIssue[] = [];
  const fail = (kind: string, note: string) => issues.push({ kind, severity: 'fail', note });
  const warn = (kind: string, note: string) => issues.push({ kind, severity: 'warn', note });
  if (titleUnsafe) {
    fail('unsafe_text', 'Hook title carries unsafe text (withheld) — rewrite it plainly before approval.');
  }
  if (params?.handle !== undefined && params.handle !== '' && !handle) {
    fail('unsafe_text', 'Creator handle is not a safe slug (withheld) — fix the handle before approval.');
  }
  for (const entry of copied.unsafe) {
    if (entry.fields.includes('cardLicence')) {
      fail(
        'card_licence',
        `Point ${entry.index}: card licence carries a guarantee/clearance/sensitive claim (withheld) — licence reads unknown, never cleared; record the real licence verbatim.`,
      );
    }
    const other = entry.fields.filter((f) => f !== 'cardLicence');
    if (other.length) {
      fail(
        'unsafe_text',
        `Point ${entry.index}: unsafe text in ${other.join(', ')} (withheld) — rewrite plainly before approval.`,
      );
    }
  }
  if (copied.total > points.length) {
    fail('point_count', 'More points supplied than the format cap — excess withheld, list does not pass.');
  }

  const variant = resolveRapidListVariant(config);
  const spec = rapidListVariantSpec(variant);
  if (points.length < spec.pointCount.min || points.length > spec.pointCount.max) {
    fail(
      'point_count',
      `${points.length} points — ${spec.label} range is ${spec.pointCount.min}–${spec.pointCount.max}.`
    );
  } else if (points.length !== config.pointCount) {
    fail(
      'point_count',
      `${points.length} points generated vs ${config.pointCount} configured — the numbered promise would not match the list.`
    );
  }

  // 21 Dec 2026 consistency: only a LEADING numbered-list promise
  // ("5 reasons/ways …") makes a count promise the list must match.
  // The old read took the first digit anywhere, so a specific
  // figure hook ("22 of 30 cave knees", "40,000 in savings
  // account") failed as a broken promise, while the generic
  // template the hook gate eliminates was the only shape that
  // passed. A non-numbered specific title makes no count promise
  // (the numbered point labels still accumulate); generic-form
  // elimination is the hook originality gate's job, recomputed at
  // approval — this lint only checks a promise actually made.
  const promiseMatch = titleHook.match(
    /^\s*(?:top\s+)?(\d+|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:ways?|reasons?|tips?|mistakes?|things?|habits?|signs?|secrets?|steps?|rules?|hacks?|errors?|fixes|lessons?|myths?|lies|questions?|techniques?|strategies|checks?|moves?)\b/i,
  );
  const hookNumber = promiseMatch
    ? /^\d+$/.test(promiseMatch[1])
      ? Number(promiseMatch[1])
      : NUMBER_WORDS[promiseMatch[1].toLowerCase()] ?? null
    : null;
  if (hookNumber !== null && hookNumber !== points.length) {
    fail(
      'hook_numbered_promise',
      hookNumber >= 1 && hookNumber <= 24
        ? `Hook promises ${hookNumber} but the list has ${points.length} points.`
        : 'Hook numbered promise is out of range (value withheld) and does not match the list.'
    );
  }

  // Title fit: at most 2 lines at a readable size. A long hook that
  // only fits by stepping below the heading size is a warning (the
  // layout discloses the fitted size); one that cannot fit 2 lines at
  // the readable floor fails — approval stays blocked rather than
  // rendering 4 lines or unreadable type.
  {
    const sizes = deriveTypeScale({
      basePx: config.typeScaleBasePx,
      preset: config.typeScalePreset,
    }).sizes;
    const safeWidthPx = 1080 - Math.round(38 * 2) - Math.round(64 * 2);
    const fit = fitRapidListTitle({
      text: titleHook,
      widthPx: safeWidthPx,
      preferredFontPx: sizes.hookTitle,
    });
    if (!fit.fits || fit.overflowWord) {
      fail(
        'title_fit',
        `Hook title "${fit.text}" needs ${fit.lines} lines even at the readable floor ${fit.fontPx}px — shorten it to at most ${RAPID_LIST_TITLE_MAX_CHARS} characters so it fits ${RAPID_LIST_TITLE_MAX_LINES} lines.`
      );
    } else if (fit.text.length > RAPID_LIST_TITLE_MAX_CHARS || fit.fontPx < sizes.heading) {
      warn(
        'title_fit',
        `Hook title "${fit.text}" (${fit.text.length} chars) fits ${fit.lines} line(s) only at ${fit.fontPx}px, below the ${sizes.heading}px heading size — a hook of at most ${RAPID_LIST_TITLE_MAX_CHARS} characters would render at full size.`
      );
    }
  }

  // Layout geometry gate (batch-2 defect: layout warnings predicted the
  // end card overlapping label 7, the lint never consumed them, and the
  // render proceeded overlapped). The layout now reserves disjoint
  // title/list/end-card/caption zones; a hard layout failure fails the
  // lint and blocks approval, and a visible-row cap is surfaced as a
  // warning so the tradeoff is seen before approval, not after render.
  {
    // Batch 90: always recomputed — a supplied fits:true layout
    // previously bypassed the geometry gate entirely.
    const layout = rapidListLayout({
      config,
      titleText: titleHook,
      labels: points.map((p) => p.label),
      handle,
      endCardCtaText: points[points.length - 1]?.label,
    });
    if (layout.fits === false) {
      for (const note of layout.hardFailures ?? ['Layout zones cannot fit readably.']) {
        // Title hard failures already fail as title_fit above.
        if (!/^Title /.test(note)) fail('layout_fit', screenedRapidText(note, 600, 'Layout zones cannot fit readably.'));
      }
    } else if (
      layout.list.visibleRowCap != null &&
      layout.list.visibleRowCap < points.length
    ) {
      warn(
        'layout_fit',
        `Only the latest ${layout.list.visibleRowCap} of ${points.length} labels stay visible at readable size — the oldest fade out as new points land so the list never overlaps the end card. Shorter labels (2–5 words) or fewer points keep the whole list on screen.`
      );
    }
  }

  const wordBudget = rapidListConfigWordBudget(config);
  points.forEach((p) => {
    const words = wordsOf(p.spokenLine);
    if (words.length === 0) {
      fail('words_per_line', `Point ${p.index}: spoken line is empty.`);
    } else if (words.length > wordBudget.maxWords) {
      fail(
        'words_per_line',
        `Point ${p.index}: ${words.length} spoken words — hard maximum is ${wordBudget.maxWords} so the line fits its ~${config.perPointSec}s cut at a brisk pace. Voice re-timing would stretch this point and break the cadence.`
      );
    } else if (variant === 'verdict_5' && words.length < wordBudget.minWords) {
      fail(
        'words_per_line',
        `Point ${p.index}: ${words.length} spoken words — verdict lines run ${wordBudget.minWords}–${wordBudget.maxWords} words; a shorter line is a label, not a verdict.`
      );
    }
    if (/\d/.test(p.spokenLine)) {
      fail('digits_in_voiceover', `Point ${p.index}: voiceover contains digits — spell numbers out.`);
    }
    if (!p.label.trim()) {
      fail('labels_sequential', `Point ${p.index}: numbered label headline is empty.`);
    }
    // Batch 7: every accumulated label must itself carry a verdict or
    // sharp phrase. A noun label ("passbook · table") fails approval in
    // every variant; stance ratio alone let individual labels through.
    const labelForNounCheck = (p.verdictCaption ?? p.label).trim();
    if (labelForNounCheck && isNounLabelCaption(labelForNounCheck)) {
      fail(
        'noun_label',
        `Point ${p.index}: label "${labelForNounCheck}" is a noun label, not a verdict/sharp phrase — rewrite it with a verb, judgement, or number+unit. Labels name the point; they never just name the picture.`
      );
    }
    const captionText = (p.verdictCaption ?? p.label).trim();
    const captionWords = wordsOf(captionText).length;
    if (variant === 'two_tier') {
      if (captionWords < spec.captionWords.min || captionWords > spec.captionWords.max) {
        warn(
          'label_length',
          `Point ${p.index}: verdict caption "${captionText}" is ${captionWords} words — the two-tier budget is ${spec.captionWords.min}–${spec.captionWords.max} words. Longer captions wrap to 3+ lines and force smaller type or fading rows; shorter ones are fragments, not verdicts.`
        );
      }
    } else if (wordsOf(p.label).length > spec.captionWords.max) {
      warn(
        'label_length',
        `Point ${p.index}: label "${p.label.trim()}" is ${wordsOf(p.label).length} words — the ${spec.label} budget is ${spec.captionWords.min}–${spec.captionWords.max} words. Longer labels wrap to 3+ lines and force smaller type or fading rows.`
      );
    }
    const labelNumber = p.label.trim().match(/^(\d+)[.)]/)?.[1];
    if (labelNumber && Number(labelNumber) !== p.index) {
      fail(
        'labels_sequential',
        `Point ${p.index}: label is numbered ${labelNumber} — labels must run sequentially.`
      );
    }
    // Simple-words heuristic: long words and dense lines read as jargon
    // at 1.5s per point. Advisory only.
    const clean = words.map((w) => w.replace(/[^a-z'-]/gi, '')).filter(Boolean);
    if (clean.length) {
      const avgLen = clean.reduce((n, w) => n + w.length, 0) / clean.length;
      const longWords = clean.filter((w) => w.length > 11);
      if (avgLen > 5.8 || longWords.length > 0) {
        warn(
          'simple_words',
          `Point ${p.index}: line may not land in ${config.perPointSec}s — average word length ${avgLen.toFixed(1)}${longWords.length ? `, long word(s): ${longWords.join(', ')}` : ''}. Use simple words.`
        );
      }
    }
  });

  if (!params.payoffLastDeclared) {
    fail(
      'payoff_last',
      'Payoff-last ordering flag is absent — the strongest content point must sit last before the CTA (no early payoff).'
    );
  }

  const last = points[points.length - 1];
  if (!last || last.kind !== 'cta') {
    fail('cta_present', 'Final point is not marked as the follow CTA.');
  } else {
    if (/follow for more/i.test(`${last.spokenLine} ${last.label}`)) {
      fail('cta_present', 'CTA uses the banned phrase "follow for more" — phrase it as the biggest numbered reason.');
    }
    if (!/\bfollow\b/i.test(`${last.spokenLine} ${last.label}`)) {
      warn('cta_present', 'CTA point never says "follow" — the ask may not land.');
    }
  }

  if (variant === 'verdict_5') {
    // Honest flag, not a silent pass: verdict points run above the ~2s
    // visual-change clock by design, so each point needs a mid-point
    // interrupt. Above the variant ceiling it fails outright.
    const ceiling = config.verdictBudgetMode
      ? VERDICT_BUDGET_MODES[config.verdictBudgetMode].perPointSec.max
      : spec.perPointSec.max;
    if (config.perPointSec > ceiling) {
      fail(
        'interrupt_cadence',
        `Per-point ${config.perPointSec}s exceeds the verdict ceiling ${ceiling}s${config.verdictBudgetMode ? ` (${VERDICT_BUDGET_MODES[config.verdictBudgetMode].label})` : ''} — points would drag and the card swap falls well behind the ~2s visual-change clock.`
      );
    } else if (!(params.midPointInterrupts && params.midPointInterrupts.length >= points.length && params.midPointInterrupts.slice(0, points.length).every(Boolean))) {
      warn(
        'interrupt_cadence',
        `Per-point ${config.perPointSec}s is above the ~2s visual-change clock (verdict variant trade-off): each point needs a mid-point interrupt — caption emphasis, card push-in, or cutaway — or the reel will feel slow between swaps.`
      );
    }
  } else if (config.perPointSec > 2.0) {
    fail(
      'interrupt_cadence',
      `Per-point ${config.perPointSec}s exceeds the ~2s visual-change clock — the card swap must land at least every ~2s.`
    );
  }

  // Stance contract (batch 6): verdict variants fail below the ratio
  // floor; classic warns. Merged here so the format lint remains the one
  // gate approval reads.
  issues.push(...lintRapidListStance({ variant, points, verdictBudgetMode: config.verdictBudgetMode }).issues);
  for (let i = 1; i < points.length; i++) {
    if (
      points[i].visualQuery &&
      points[i].visualQuery.trim().toLowerCase() ===
        points[i - 1].visualQuery.trim().toLowerCase()
    ) {
      warn(
        'interrupt_cadence',
        `Points ${i}–${i + 1} share the same card visual ("${points[i].visualQuery}") — adjacent points must change the picture.`
      );
    }
  }

  const totalSec = round2(points.length * config.perPointSec);
  if (totalSec < RAPID_LIST_TOTAL_RANGE_SEC[0] || totalSec > RAPID_LIST_TOTAL_RANGE_SEC[1]) {
    warn(
      'total_duration',
      `Planned total ~${totalSec}s is outside the format's ${RAPID_LIST_TOTAL_RANGE_SEC[0]}–${RAPID_LIST_TOTAL_RANGE_SEC[1]}s band.`
    );
  }
  if (totalSec < PACING_TOTAL_RANGE_SEC[0] || totalSec > PACING_TOTAL_RANGE_SEC[1]) {
    warn(
      'total_duration',
      `Planned total ~${totalSec}s is outside the ${PACING_TOTAL_RANGE_SEC[0]}–${PACING_TOTAL_RANGE_SEC[1]}s export QA range — the gate is unchanged; add points or accept a shorter reel knowingly.`
    );
  }

  if (config.cardSource === 'meme') {
    const missing = points.filter((p) => p.kind === 'point' && !p.cardAssetId).length;
    if (missing > 0) {
      warn(
        'card_slots',
        `${missing} point(s) have no meme card image — the upper-right slot falls back to the scene visual only.`
      );
    }
  }

  return { passed: !issues.some((i) => i.severity === 'fail'), issues };
}

/** Build points from generated scenes (point i ↔ scene i).
 * Batch 90: screened copies, capped, getter-safe. */
export function rapidListPointsFromScenes(
  scenes: {
    onScreenCaption: string;
    voiceoverLine: string;
    visualDescription?: string;
    concreteNouns?: string[];
  }[]
): RapidListPoint[] {
  const list = Array.isArray(scenes) ? scenes.slice(0, 24) : [];
  return list.map((sc, i) => {
    let caption = '';
    let voice = '';
    let visual = '';
    try {
      caption = typeof sc?.onScreenCaption === 'string' ? sc.onScreenCaption : '';
      voice = typeof sc?.voiceoverLine === 'string' ? sc.voiceoverLine : '';
      const nouns = Array.isArray(sc?.concreteNouns)
        ? sc.concreteNouns.slice(0, 8)
          .filter((n) => typeof n === 'string').join(' ') : '';
      visual = nouns
        || (typeof sc?.visualDescription === 'string' ? sc.visualDescription : '')
        || caption;
    } catch { /* unreadable scene: withheld fields below */ }
    return {
      index: i + 1,
      kind: i === list.length - 1 ? 'cta' as const : 'point' as const,
      spokenLine: screenedRapidText(voice, 200, 'spoken line withheld'),
      // Strip any number the model wrote itself; layout owns numbering.
      label: screenedRapidText(
        caption.replace(/^\d+[.)]\s*/, ''), 120, 'label withheld'),
      visualQuery: screenedRapidText(visual, 200, 'visual query withheld'),
    };
  });
}

/**
 * Assemble the run record (layout + lint) once scenes exist.
 * Batch 90 (batch89 hunt #3): payoffLastDeclared comes from the
 * caller (absent = false, fail-closed — never hardcoded true),
 * and config/title/handle/points/notes/card lane are screened
 * field-by-field copies with no shared references.
 */
export function buildRapidListRecord(params: {
  config: RapidListConfig;
  configNotes?: string[];
  titleHook: string;
  handle: string;
  points: RapidListPoint[];
  cardLaneNote: string;
  /** Caller declaration: strongest content point sits last. */
  payoffLastDeclared?: boolean;
  midPointInterrupts?: boolean[];
}): RapidListRunRecord {
  try {
    return buildRapidListRecordInner(params);
  } catch {
    const config = { ...RAPID_LIST_DEFAULT_CONFIG };
    return {
      formatId: RAPID_LIST_FORMAT_ID,
      config,
      configNotes: ['Rapid-list record input unreadable (throwing input) — withheld, not passed.'],
      titleHook: 'title withheld',
      handle: '',
      points: [],
      payoffLastDeclared: false,
      layout: rapidListLayout({ config }),
      lint: {
        passed: false,
        issues: [{
          kind: 'corrupt_input', severity: 'fail',
          note: 'Rapid-list record input unreadable (throwing input) — withheld, not passed.',
        }],
      },
      cardLaneNote: 'Card lane note withheld (unreadable input).',
      variant: 'classic_terse',
    };
  }
}
function buildRapidListRecordInner(params: {
  config: RapidListConfig;
  configNotes?: string[];
  titleHook: string;
  handle: string;
  points: RapidListPoint[];
  cardLaneNote: string;
  payoffLastDeclared?: boolean;
  midPointInterrupts?: boolean[];
}): RapidListRunRecord {
  const config = normalizeRapidListConfig(params?.config).config;
  const titleHook = screenedRapidText(params?.titleHook, 200, 'title withheld');
  const handle = screenedHandle(params?.handle);
  const points = copyRapidPoints(params?.points).points;
  const payoffLastDeclared = params?.payoffLastDeclared === true;
  const layout = rapidListLayout({
    config,
    titleText: titleHook,
    labels: points.map((pt) => pt.label),
    handle,
    endCardCtaText: points[points.length - 1]?.label,
  });
  // Lint reads the caller's originals so unsafe fields fail by
  // name; the stored record carries only the screened copies.
  const lint = lintRapidList({
    config,
    titleHook: params.titleHook,
    points: params.points,
    payoffLastDeclared,
    handle: params.handle,
    midPointInterrupts: params.midPointInterrupts,
  });
  return {
    formatId: RAPID_LIST_FORMAT_ID,
    config,
    configNotes: (Array.isArray(params?.configNotes)
      ? params.configNotes.slice(0, 20) : [])
      .map((n) => screenedRapidText(n, 600, 'config note withheld')),
    titleHook,
    handle,
    points,
    payoffLastDeclared,
    layout,
    lint,
    cardLaneNote: screenedRapidText(
      params?.cardLaneNote, 1000, 'Card lane note withheld (unsafe text).'),
    variant: resolveRapidListVariant(config),
    stance: lintRapidListStance({
      variant: resolveRapidListVariant(config),
      points,
      verdictBudgetMode: config.verdictBudgetMode,
    }),
  };
}

/** Spoken words that fit one point at the brisk pace (for UI copy). */
export function rapidListWordsThatFit(perPointSec: number): number {
  return rapidListWordBudget(perPointSec).maxWords;
}

// ---------------------------------------------------------------------------
// Verdict-line variants (batch 6, module A, 12 Dec 2026)
// ---------------------------------------------------------------------------
//
// Structural tension this resolves: batch 5's stance-first prompt asks every
// point to be a verdict, but live verdicts read 0/7 — a verdict ("stop
// calling X safe, it protects them, not you") does not fit the classic
// variant's 4-word spoken budget at 1.5s/point, so the model writes topic
// labels that fit instead. Prompting harder cannot fix a format budget.
// Three variants give stance a surface that can actually carry it:
//
// - classic_terse: the original 7-point terse list (4-word spoken lines).
//   Stance is advisory here — the budget honestly cannot hold a verdict on
//   every point, so the lint warns instead of pretending otherwise.
// - verdict_5: 5 points (4 content + CTA-as-verdict), longer spoken lines
//   (7–9 words at 2.2–2.6s/point) so each spoken line IS the verdict.
// - two_tier: classic cadence and terse voice, but the accumulating
//   on-screen caption carries a complete verdict phrase (5–9 words, never
//   a noun fragment) while the voice stays terse. Stance lives on screen.
//
// Selection lives in brainRules.selectRapidListVariant (niche/goal, reasons
// disclosed, user override wins). This module owns the specs, budgets,
// prompt text, stance lint and pacing/layout constants; the parent wires
// the chosen variant into config.variant and the generation prompt.
// All variant numbers are format-design choices derived from the n=1
// reference anatomy above — hypotheses, not measured ProofCut data.
// Auto-publish stays OFF and human approval stays the gate, as everywhere.

export type RapidListVariantId = 'classic_terse' | 'verdict_5' | 'two_tier';

export const RAPID_LIST_VARIANT_IDS: readonly RapidListVariantId[] = Object.freeze([
  'classic_terse',
  'verdict_5',
  'two_tier',
] as const);

export interface RapidListVariantSpec {
  id: RapidListVariantId;
  label: string;
  /** Point count includes the final CTA point (existing format contract). */
  pointCount: { min: number; default: number; max: number };
  perPointSec: { min: number; default: number; max: number };
  spokenWords: { min: number; target: number; max: number };
  captionWords: { min: number; max: number };
  /** headline = short label; verdict_phrase = complete verdict on screen. */
  captionRole: 'headline' | 'verdict_phrase';
  /** Split-avoidance ceiling for the pacing plan (never splits a point). */
  splitCeilingWords: number;
  /** Where the stance lint looks for the verdict. */
  stanceSurface: 'spoken' | 'caption';
  /** Minimum verdict ratio; fail below it for verdict variants, warn for classic. */
  stanceRatioFloor: number;
  stanceSeverity: 'fail' | 'warn';
  totalSec: { min: number; default: number; max: number };
  /** Honest relation to the 20–30s export QA range — flagged, never weakened. */
  exportQaNote: string;
  /** Pattern-interrupt cadence honesty for this variant. */
  interruptNote: string;
}

export const RAPID_LIST_VARIANTS: Readonly<Record<RapidListVariantId, RapidListVariantSpec>> = deepFreeze({
  classic_terse: {
    id: 'classic_terse',
    label: 'Classic terse (7-point)',
    pointCount: { min: RAPID_LIST_MIN_POINTS, default: RAPID_LIST_DEFAULT_POINTS, max: RAPID_LIST_MAX_POINTS },
    perPointSec: { min: RAPID_LIST_MIN_PER_POINT_SEC, default: RAPID_LIST_DEFAULT_PER_POINT_SEC, max: RAPID_LIST_MAX_PER_POINT_SEC },
    spokenWords: { min: 3, target: 4, max: 4 },
    captionWords: { min: 2, max: 5 },
    captionRole: 'headline',
    splitCeilingWords: RAPID_LIST_SPLIT_CEILING_WORDS,
    stanceSurface: 'spoken',
    stanceRatioFloor: 0.5,
    stanceSeverity: 'warn',
    totalSec: { min: 6, default: 10.5, max: 19.2 },
    exportQaNote:
      'Default total ~10.5s is below the 20–30s export QA range; even 12 points at 1.6s (19.2s) stays under it. The gate is unchanged — short totals are flagged, not passed silently.',
    interruptNote: 'Card swap every 1.2–1.6s, inside the ~2s visual-change clock.',
  },
  verdict_5: {
    id: 'verdict_5',
    label: 'Verdict (5-point, longer spoken lines)',
    pointCount: { min: 5, default: 5, max: 8 },
    perPointSec: { min: 2.2, default: 2.4, max: 2.6 },
    spokenWords: { min: 7, target: 8, max: 9 },
    captionWords: { min: 2, max: 6 },
    captionRole: 'headline',
    splitCeilingWords: 10,
    stanceSurface: 'spoken',
    stanceRatioFloor: 0.8,
    stanceSeverity: 'fail',
    totalSec: { min: 11, default: 12, max: 20.8 },
    exportQaNote:
      'Default total ~12s (5 × 2.4s) is below the 20–30s export QA range and will be flagged; only 8 points at 2.6s (20.8s) reaches the band. The gate is unchanged — pick more points or accept a shorter reel knowingly.',
    interruptNote:
      'Per-point 2.2–2.6s sits above the ~2s visual-change clock: the card swap alone is too sparse, so each point needs a mid-point interrupt (caption emphasis, card push-in, or a cutaway) — flagged by the lint, not hidden.',
  },
  two_tier: {
    id: 'two_tier',
    label: 'Two-tier (terse voice, verdict caption)',
    pointCount: { min: RAPID_LIST_MIN_POINTS, default: RAPID_LIST_DEFAULT_POINTS, max: RAPID_LIST_MAX_POINTS },
    perPointSec: { min: RAPID_LIST_MIN_PER_POINT_SEC, default: RAPID_LIST_DEFAULT_PER_POINT_SEC, max: RAPID_LIST_MAX_PER_POINT_SEC },
    spokenWords: { min: 3, target: 4, max: 4 },
    captionWords: { min: 5, max: 9 },
    captionRole: 'verdict_phrase',
    splitCeilingWords: RAPID_LIST_SPLIT_CEILING_WORDS,
    stanceSurface: 'caption',
    stanceRatioFloor: 0.8,
    stanceSeverity: 'fail',
    totalSec: { min: 6, default: 10.5, max: 19.2 },
    exportQaNote:
      'Default total ~10.5s is below the 20–30s export QA range; even 12 points at 1.6s (19.2s) stays under it. The gate is unchanged — short totals are flagged, not passed silently.',
    interruptNote:
      'Card swap every 1.2–1.6s, inside the ~2s visual-change clock; the verdict caption landing is a second interrupt per point.',
  },
});

export function isRapidListVariantId(value: unknown): value is RapidListVariantId {
  return RAPID_LIST_VARIANT_IDS.includes(value as RapidListVariantId);
}

/** Variant for a config; absent/invalid means classic (back-compat). */
export function resolveRapidListVariant(
  config: Pick<RapidListConfig, 'variant'> | undefined | null
): RapidListVariantId {
  return isRapidListVariantId(config?.variant) ? config.variant : 'classic_terse';
}

export function rapidListVariantSpec(
  variant: RapidListVariantId | undefined | null
): RapidListVariantSpec {
  return RAPID_LIST_VARIANTS[isRapidListVariantId(variant) ? variant : 'classic_terse'];
}

/**
 * Config for a chosen variant: variant defaults for point count and
 * per-point seconds, preserving the caller's type-scale/card choices.
 * Explicit pointCount/perPointSec in `base` are kept only when they fall
 * inside the variant's range (clamped with the same honesty as normalize).
 */
export function rapidListVariantConfig(
  variant: RapidListVariantId,
  base: Partial<RapidListConfig> = {}
): RapidListConfig {
  const spec = rapidListVariantSpec(variant);
  const mode =
    variant === 'verdict_5' && isVerdictBudgetModeId(base.verdictBudgetMode)
      ? base.verdictBudgetMode
      : undefined;
  const range = mode ? VERDICT_BUDGET_MODES[mode].perPointSec : spec.perPointSec;
  // An explicit base perPointSec outside the mode range is the caller's
  // old-variant value (e.g. classic 1.5s), not a choice for this mode:
  // fall back to the mode default instead of clamping to its edge.
  const baseSec =
    base.perPointSec != null && base.perPointSec >= range.min && base.perPointSec <= range.max
      ? base.perPointSec
      : range.default;
  return {
    pointCount: clamp(
      Math.round(typeof base.pointCount === 'number'
        && Number.isFinite(base.pointCount)
        ? base.pointCount : spec.pointCount.default),
      spec.pointCount.min,
      spec.pointCount.max
    ),
    perPointSec: round2(clamp(
      typeof baseSec === 'number' && Number.isFinite(baseSec)
        ? baseSec : range.default, range.min, range.max)),
    typeScalePreset: TYPE_SCALE_PRESET_IDS.includes(base.typeScalePreset as TypeScalePresetId)
      ? (base.typeScalePreset as TypeScalePresetId) : DEFAULT_TYPE_SCALE_PRESET,
    typeScaleBasePx: typeof base.typeScaleBasePx === 'number'
      && Number.isFinite(base.typeScaleBasePx)
      ? clamp(Math.round(base.typeScaleBasePx), 32, 72)
      : RAPID_LIST_DEFAULT_BASE_PX,
    cardSource: base.cardSource === 'stock' || base.cardSource === 'none'
      ? base.cardSource : 'meme',
    variant,
    ...(mode ? { verdictBudgetMode: mode } : {}),
  };
}

/**
 * Spoken word budget per variant. Classic/two-tier derive from per-point
 * seconds as before. Verdict lines are 7–9 words at 2.2–2.6s, which
 * implies ~3.2–3.5 words/sec — faster than the classic effective rate
 * (2.7wps). That tension is disclosed, not hidden: delivery must be brisk
 * and voice re-timing may stretch points toward ~3s; the lint flags totals
 * either way and the export gate is unchanged.
 */
export function rapidListVariantWordBudget(
  variant: RapidListVariantId,
  perPointSec: number
): RapidListWordBudget {
  if (!isRapidListVariantId(variant)
    || typeof perPointSec !== 'number' || !Number.isFinite(perPointSec)) {
    return { ...ZERO_WORD_BUDGET };
  }
  if (variant === 'verdict_5') {
    // Legacy verdict 2.2–2.6s, long_scenes mode to 3.2s (config
    // budget narrows per mode); outside that union is unmeasured.
    if (perPointSec < 2.2 || perPointSec > 3.2) return { ...ZERO_WORD_BUDGET };
    const spec = RAPID_LIST_VARIANTS.verdict_5;
    return {
      minWords: spec.spokenWords.min,
      targetWords: spec.spokenWords.target,
      maxWords: spec.spokenWords.max,
      effectiveWordsPerSec: round2(spec.spokenWords.target / perPointSec),
    };
  }
  return rapidListWordBudget(perPointSec);
}

// ---------------------------------------------------------------------------
// Verdict detection (stance lint that can read > 0)
// ---------------------------------------------------------------------------

export interface RapidListStancePoint {
  index: number;
  kind: 'point' | 'cta';
  spokenVerdict: boolean;
  captionVerdict: boolean;
  /** The surface the variant judges this point on (extended detector, batch 17). */
  verdict: boolean;
  signals: StanceVerdictSignal[];
  /** Two-tier only: caption is a complete verdict phrase, not a fragment. */
  captionComplete: boolean;
  /** Base-detector (detectVerdictLine) read on the judged surface — divergence baseline. */
  baseVerdict: boolean;
  /** Counts only under extended vocabulary (base detector misses it). */
  novelOnly: boolean;
  /** Hedge veto fired on the judged surface. */
  hedged: boolean;
  /** Keyword-stuffing veto fired on the judged surface. */
  keywordStuffed: boolean;
}

export interface RapidListStanceLint {
  variant: RapidListVariantId;
  verdictPoints: number;
  totalPoints: number;
  /** verdictPoints / totalPoints (CTA included; it can carry a verdict). */
  ratio: number;
  contentVerdictPoints: number;
  contentPoints: number;
  perPoint: RapidListStancePoint[];
  passed: boolean;
  issues: RapidListLintIssue[];
  repairDirectives: string[];
  /** Batch 17 divergence disclosure vs the base detector. */
  baseVerdictPoints: number;
  /** Points counting only under extended vocabulary. */
  novelVerdictPoints: number;
  /** Points the base detector passed but hedge/stuffing vetoes rejected. */
  vetoedPoints: number;
  /** One-line divergence disclosure (always present, even when zero). */
  detectorDivergence: string;
}

/**
 * Stance lint per variant. Verdict variants fail below the ratio floor —
 * choosing the variant is choosing the contract. Classic warns only: its
 * 4-word budget honestly cannot carry a verdict on every point, which is
 * exactly why the other two variants exist. Repair directives are
 * variant-specific and never invent the position for the buyer.
 *
 * Batch 17: this lint is the approval gate's stance read and now uses
 * the extended detector (detectStanceVerdict) — novel vocabulary in
 * claim structure counts, hedged and keyword-stuffed lines are vetoed
 * even when the base detector passes them. Divergence from the base
 * read is disclosed on the result and as a warn issue when non-zero;
 * the floor itself is unchanged.
 */
export function lintRapidListStance(params: {
  variant: RapidListVariantId;
  points: Pick<RapidListPoint, 'index' | 'kind' | 'spokenLine' | 'label' | 'verdictCaption'>[];
  verdictBudgetMode?: VerdictBudgetModeId;
}): RapidListStanceLint {
  const spec = rapidListVariantSpec(params?.variant);
  const issues: RapidListLintIssue[] = [];
  const repairDirectives: string[] = [];
  const safePoints = copyRapidPoints(params?.points).points;

  const perPoint: RapidListStancePoint[] = safePoints.map((p) => {
    const spoken = detectStanceVerdict(p.spokenLine);
    const captionText = (p.verdictCaption ?? p.label ?? '').trim();
    const caption = detectStanceVerdict(captionText);
    const surface = spec.stanceSurface === 'caption' ? caption : spoken;
    const verdict =
      spec.stanceSurface === 'caption' ? caption.verdict && caption.completePhrase : spoken.verdict;
    return {
      index: p.index,
      kind: p.kind,
      spokenVerdict: spoken.verdict,
      captionVerdict: caption.verdict,
      verdict,
      signals: surface.signals,
      captionComplete: caption.completePhrase,
      baseVerdict:
        spec.stanceSurface === 'caption'
          ? caption.gateVerdict && detectVerdictLine(captionText).completePhrase
          : spoken.gateVerdict,
      novelOnly: verdict && surface.novelOnly,
      hedged: surface.hedged,
      keywordStuffed: surface.keywordStuffed,
    };
  });

  const totalPoints = perPoint.length;
  const verdictPoints = perPoint.filter((p) => p.verdict).length;
  const content = perPoint.filter((p) => p.kind === 'point');
  const ratio = totalPoints === 0 ? 0 : round2(verdictPoints / totalPoints);
  const passed = totalPoints > 0 && ratio >= spec.stanceRatioFloor;

  const baseVerdictPoints = perPoint.filter((p) => p.baseVerdict).length;
  const novelVerdictPoints = perPoint.filter((p) => p.novelOnly).length;
  const vetoedPoints = perPoint.filter(
    (p) => !p.verdict && p.baseVerdict && (p.hedged || p.keywordStuffed)
  ).length;
  const detectorDivergence =
    `Stance detector (extended, gate-adopted batch 17): ${verdictPoints}/${totalPoints} verdicts; ` +
    `base detector reads ${baseVerdictPoints}/${totalPoints}` +
    (novelVerdictPoints > 0
      ? `; ${novelVerdictPoints} point(s) count only under extended vocabulary in claim structure`
      : '') +
    (vetoedPoints > 0
      ? `; ${vetoedPoints} point(s) the base detector passed were vetoed as hedged/keyword-stuffed and do not count`
      : '') +
    '. Floor unchanged; auto-publish OFF, human approval unchanged.';
  if (novelVerdictPoints > 0 || vetoedPoints > 0) {
    issues.push({ kind: 'stance_detector_divergence', severity: 'warn', note: detectorDivergence });
  }

  if (!passed) {
    const surface =
      spec.stanceSurface === 'caption' ? 'verdict captions' : 'spoken verdict lines';
    issues.push({
      kind: 'stance_ratio',
      severity: spec.stanceSeverity,
      note: `Stance: ${verdictPoints}/${totalPoints} ${surface} (${Math.round(ratio * 100)}%) — ${spec.label} floor is ${Math.round(spec.stanceRatioFloor * 100)}%. Topic labels are not verdicts; each point must take a position a viewer could disagree with.`,
    });
  }

  for (const p of perPoint) {
    if (p.verdict) continue;
    const src = params.points.find((q) => q.index === p.index);
    if (p.keywordStuffed) {
      repairDirectives.push(
        `Point ${p.index}: keyword-stuffed line — judgement words piled up with no claim do not count as a verdict under the gate detector. Write one aimed claim (who it costs, what to stop) instead of stacking markers.`
      );
      continue;
    }
    if (p.hedged) {
      repairDirectives.push(
        `Point ${p.index}: hedged line — maybe/might/could/somewhat takes no position and never counts as a verdict. Commit to the claim or drop the point.`
      );
      continue;
    }
    if (params.variant === 'two_tier') {
      const captionText = (src?.verdictCaption ?? src?.label ?? '').trim();
      if (p.captionVerdict && !p.captionComplete) {
        issues.push({
          kind: 'verdict_caption_fragment',
          severity: 'fail',
          note: `Point ${p.index}: caption "${captionText}" gestures at a verdict but is a fragment — two-tier captions must be a complete verdict phrase (${spec.captionWords.min}–${spec.captionWords.max} words with a verb), not a noun label.`,
        });
      }
      repairDirectives.push(
        `Point ${p.index}: keep the terse spoken line, rewrite the on-screen caption as a complete verdict phrase (${spec.captionWords.min}–${spec.captionWords.max} words: name who profits or what the mistake costs, e.g. the shape "X protects them, not you"). Do not invent a position the buyer does not hold.`
      );
    } else if (params.variant === 'verdict_5') {
      repairDirectives.push(
        `Point ${p.index}: rewrite the spoken line as a ${params.verdictBudgetMode ? VERDICT_BUDGET_MODES[params.verdictBudgetMode].spokenWords.min : spec.spokenWords.min}–${params.verdictBudgetMode ? VERDICT_BUDGET_MODES[params.verdictBudgetMode].spokenWords.max : spec.spokenWords.max}-word verdict — a judgement, an aimed claim ("stop paying for X"), or the enemy/myth named with its motive. A topic label ("${(src?.spokenLine ?? '').trim()}") does not count.`
      );
    } else {
      repairDirectives.push(
        `Point ${p.index}: classic terse budget cannot hold a full verdict here; either sharpen the line into an aimed claim within ${spec.spokenWords.max} words or switch the reel to the verdict_5 / two_tier variant where stance has a surface.`
      );
    }
  }

  return {
    variant: params.variant,
    verdictPoints,
    totalPoints,
    ratio,
    contentVerdictPoints: content.filter((p) => p.verdict).length,
    contentPoints: content.length,
    perPoint,
    passed,
    issues,
    repairDirectives,
    baseVerdictPoints,
    novelVerdictPoints,
    vetoedPoints,
    detectorDivergence,
  };
}

// ---------------------------------------------------------------------------
// Variant prompt blocks (parent wires the chosen one into generation)
// ---------------------------------------------------------------------------

/**
 * Prompt-rule text for the chosen variant. Classic returns the existing
 * block unchanged. Verdict examples are shape placeholders (X/Y), paraphrased
 * patterns — never verbatim creator text.
 */
export function rapidListVariantPromptBlock(
  rawConfig: RapidListConfig,
  opts: { handle?: string } = {}
): string {
  let config = rawConfig;
  const variant = resolveRapidListVariant(config);
  if (variant === 'classic_terse') return rapidListPromptBlock(config, opts);
  const spec = rapidListVariantSpec(variant);
  config = normalizeRapidListConfig(config).config;
  const handle = screenedHandle(opts?.handle) || 'the creator';
  const contentPoints = config.pointCount - 1;
  const shared = [
    `- The hook/title stays on screen the whole reel: at most ${RAPID_LIST_TITLE_MAX_CHARS} characters including spaces — count them. A numbered-list title ("${config.pointCount} reasons/ways …") is GENERIC and eliminated unless the title itself carries BOTH a specific mechanism (named process + causal verb — not a topic label or harm verb like "rot"/"trap") AND the buyer-traced stake (their figure + its unit/object) inside the cap; a figure, stance, or mechanism word alone does not rescue it. If both halves cannot fit honestly, write a non-numbered specific hook instead (buyer's own figure/object, first-person position, or contrast verdict) — the numbered point labels still accumulate on screen. Never invent a mechanism or figure to save the list shape.`,
    `- Order for retention: strongest point LAST among points 1–${contentPoints}. Do not give the payoff early.`,
    `- Every point needs a pattern interrupt: visualDescription must name one concrete reaction image idea for the upper-right card, different every point. concreteNouns: 1–3 nouns for that card.`,
    `- Point ${config.pointCount} (final scene) is the follow CTA written as the biggest numbered verdict — the position that not following ${handle} is the costliest mistake. It must say "follow". NEVER write "follow for more". The profile card shows on this point.`,
    `- Stance honesty: argue against a practice, incentive or belief, never a person or group; never a position the buyer does not hold; never invent numbers, results or scenes — use supplied detail or a clearly marked placeholder.`,
    `- Post captions still follow the caption rules: no numbered list in the post caption, no banned hype phrases.`,
  ];
  if (variant === 'verdict_5') {
    const budget = rapidListConfigWordBudget(config);
    const modeNote = config.verdictBudgetMode
      ? ` Budget mode: ${VERDICT_BUDGET_MODES[config.verdictBudgetMode].label} — ${VERDICT_BUDGET_MODES[config.verdictBudgetMode].promptNote}`
      : '';
    return [
      `RAPID NUMBERED LIST — VERDICT VARIANT (chosen format; overrides the generic structure choice AND any generic word cap above):${modeNote}`,
      `- Exactly ${config.pointCount} scenes = ${config.pointCount} numbered points, one point per scene, ~${config.perPointSec}s each. Scene 1 is point 1; there is no separate intro scene. Fewer, longer points than the classic list — that is the trade that buys room for a verdict.`,
      ...shared.slice(0, 1),
      `- Each voiceoverLine is ONE spoken VERDICT: ${budget.minWords}–${budget.maxWords} words (count every word; hard maximum ${budget.maxWords}), simple everyday words, no digits in the voiceover. A verdict takes a position a viewer could disagree with: a judgement ("X is the trap, not Y" shape), an aimed claim ("stop paying for X" shape), or the enemy/myth named with its motive ("they profit while you wait" shape). Shapes only — write this niche's own verdicts, never copy example wording. A topic label that could be a chapter heading is a failed point and the script will be sent back.`,
      `- Each onScreenCaption is the point's numbered-label VERDICT/SHARP PHRASE: ${spec.captionWords.min}–${spec.captionWords.max} words with a verb, judgement, or number+unit — never a noun label naming the picture — NOT a copy of the spoken line, and do NOT write the number yourself — the layout adds "1." "2." etc. and the list accumulates on the left.`,
      `- At least ${Math.ceil(spec.stanceRatioFloor * config.pointCount)} of the ${config.pointCount} points must read as verdicts, including the final CTA point.`,
      `- Voice direction: brisk, committed delivery with short pauses between points — plain and human, never robotic. Each point runs ~${config.perPointSec}s, above the usual visual-change clock, so visualDescription must also name a mid-point interrupt (caption emphasis, push-in, or cutaway).`,
      ...shared.slice(1),
    ].join('\n');
  }
  // two_tier
  const budget = rapidListWordBudget(config.perPointSec);
  return [
    `RAPID NUMBERED LIST — TWO-TIER VARIANT (chosen format; overrides the generic structure choice AND any generic word cap above):`,
    `- Exactly ${config.pointCount} scenes = ${config.pointCount} numbered points, one point per scene, ~${config.perPointSec}s each. Scene 1 is point 1; there is no separate intro scene. The voice stays terse; the on-screen caption carries the verdict — that split is the format.`,
    ...shared.slice(0, 1),
    `- Each voiceoverLine is ONE short spoken line: ${budget.minWords}–${budget.maxWords} words, hard maximum ${budget.maxWords} words (count every word), simple everyday words, no digits in the voiceover. It names the point; it does not need to argue it.`,
    `- Each onScreenCaption is the point's VERDICT CAPTION: a complete verdict phrase of ${spec.captionWords.min}–${spec.captionWords.max} words with a verb — a position a viewer could disagree with ("X protects them, not you" shape; "stop calling X safe" shape). Shapes only — write this niche's own verdicts, never copy example wording. A noun fragment or headline label ("savings account safety") is a failed caption and the script will be sent back. Do NOT write the number yourself — the layout adds "1." "2." etc. and the verdict captions accumulate on the left, so muted viewers read the argument.`,
    `- At least ${Math.ceil(spec.stanceRatioFloor * config.pointCount)} of the ${config.pointCount} captions must read as complete verdict phrases, including the final CTA point's caption.`,
    `- Voice direction: brisk, energetic list delivery with short pauses between points — plain and human, never robotic.`,
    ...shared.slice(1),
  ].join('\n');
}

/**
 * Variant-aware pre-TTS script check for the bounded Stage-2 retry.
 * Classic delegates to rapidListScriptViolations unchanged. Verdict
 * variants additionally check the stance contract so a topic-list script
 * is sent back before voice synthesis, with the exact lines quoted.
 */
export function rapidListVariantScriptViolations(params: {
  config: RapidListConfig;
  hook: string;
  spokenLines: string[];
  /** On-screen captions in scene order (required to judge two_tier). */
  captions?: string[];
}): string[] {
  try {
    params = {
      config: normalizeRapidListConfig(params?.config).config,
      hook: typeof params?.hook === 'string' ? params.hook : '',
      spokenLines: (Array.isArray(params?.spokenLines)
        ? params.spokenLines.slice(0, 24) : [])
        .map((l) => (typeof l === 'string' ? l : '')),
      captions: Array.isArray(params?.captions)
        ? params.captions.slice(0, 24)
          .map((c) => (typeof c === 'string' ? c : '')) : undefined,
    };
  } catch {
    return ['Rapid-list script unreadable (throwing input) — withheld, not passed.'];
  }
  const variant = resolveRapidListVariant(params.config);
  if (variant === 'classic_terse') {
    const violations = rapidListScriptViolations({
      config: params.config,
      hook: params.hook,
      spokenLines: params.spokenLines,
    });
    params.captions?.forEach((caption, i) => {
      if (isNounLabelCaption(caption)) {
        violations.push(
          `Point ${i + 1}: label "${screenedRapidText(caption, 200, 'label withheld')}" is a noun label — rewrite it as a verdict/sharp phrase with a verb, judgement, or number+unit.`
        );
      }
    });
    return violations;
  }
  const spec = rapidListVariantSpec(variant);
  const budget = rapidListConfigWordBudget(params.config);
  const violations: string[] = [];
  if (params.spokenLines.length !== params.config.pointCount) {
    violations.push(
      `${params.spokenLines.length} scenes generated vs ${params.config.pointCount} numbered points promised — produce exactly ${params.config.pointCount} scenes.`
    );
  }
  params.spokenLines.forEach((line, i) => {
    const words = wordsOf(line).length;
    if (words === 0) {
      violations.push(`Point ${i + 1}: spoken line is empty.`);
    } else if (words > budget.maxWords) {
      violations.push(
        `Point ${i + 1}: "${screenedRapidText(line, 200, 'line withheld')}" is ${words} words — hard maximum is ${budget.maxWords} so it fits its ${params.config.perPointSec}s cut. Rewrite it in ${budget.minWords}–${budget.maxWords} words without losing the verdict.`
      );
    } else if (variant === 'verdict_5' && words < budget.minWords) {
      violations.push(
        `Point ${i + 1}: "${screenedRapidText(line, 200, 'line withheld')}" is ${words} words — verdict lines run ${budget.minWords}–${budget.maxWords} words; a shorter line is a label, not a verdict. State the position and who it costs.`
      );
    }
  });
  params.captions?.forEach((caption, i) => {
    if (isNounLabelCaption(caption)) {
      violations.push(
        `Point ${i + 1}: label "${screenedRapidText(caption, 200, 'label withheld')}" is a noun label — rewrite it as a verdict/sharp phrase with a verb, judgement, or number+unit.`
      );
    }
  });
  const displayTitle = shortenRapidListTitleForDisplay(params.hook);
  if (displayTitle.length > RAPID_LIST_TITLE_MAX_CHARS) {
    violations.push(
      `Hook title "${screenedRapidText(params.hook, 200, 'title withheld')}" is ${displayTitle.length} characters on screen — maximum is ${RAPID_LIST_TITLE_MAX_CHARS} so it fits ${RAPID_LIST_TITLE_MAX_LINES} big lines. Rewrite it shorter, keeping the specific stake; a numbered-list shape only survives with a specific mechanism + buyer-traced stake in the title, otherwise use a non-numbered specific hook.`
    );
  }
  if (variant === 'two_tier' && !params.captions) {
    violations.push(
      'Two-tier variant needs on-screen captions to judge: each caption must be a complete verdict phrase. Supply captions for every point.'
    );
    return violations;
  }
  const stance = lintRapidListStance({
    variant,
    verdictBudgetMode: params.config.verdictBudgetMode,
    points: params.spokenLines.map((line, i) => ({
      index: i + 1,
      kind: i === params.spokenLines.length - 1 ? ('cta' as const) : ('point' as const),
      spokenLine: line,
      label: params.captions?.[i] ?? '',
    })),
  });
  if (!stance.passed) {
    violations.push(
      `Stance: only ${stance.verdictPoints}/${stance.totalPoints} points read as verdicts (${spec.label} floor ${Math.round(spec.stanceRatioFloor * 100)}%). Rewrite the topic labels as positions a viewer could disagree with.`,
      ...stance.repairDirectives
    );
  }
  return violations;
}

// ---------------------------------------------------------------------------
// Verdict word-budget modes (batch 8, 12 Dec 2026)
// ---------------------------------------------------------------------------
//
// Tension (batch 6/7): legacy verdict_5 asks 7–9 spoken words inside a
// 2.4s scene = 175–225wpm, faster than the engine's effective rate
// (RAPID_LIST_EFFECTIVE_WORDS_PER_SEC 2.7wps = 162wpm, pauses included).
// Voice re-timing then stretches scenes (batch 7: up to 4.31s, pacing
// acceptance FAIL) or speech is rushed/cut. Two honest resolutions, both
// keeping the stance floor (80% fail) and pacing audit intact:
// - tight_words: keep the 2.2–2.6s cadence, tighten to 5–6 words. A
//   verdict still fits ("stop calling savings accounts safe" = 5) because
//   the stance detector needs a judgement/aimed claim, not a clause.
// - long_scenes: keep 7–9 words, lengthen scenes to 2.8–3.2s and REQUIRE
//   the batch-7 mid-point interrupt (zoom punch at midpoint) so the
//   longest visual-change gap stays <=1.6s, inside the ~2s clock.
// Brain selection lives in brainRules.selectVerdictBudgetMode (niche/goal,
// reasons disclosed, user override wins). Absent mode = legacy budget so
// stored runs/configs are unchanged; new brain-chosen runs carry a mode.
// Numbers are format-design arithmetic from the effective rate, not
// measured performance data.

export type VerdictBudgetModeId = 'tight_words' | 'long_scenes';
export const VERDICT_BUDGET_MODE_IDS: readonly VerdictBudgetModeId[] = Object.freeze(['tight_words', 'long_scenes'] as const);

export interface VerdictBudgetModeSpec {
  id: VerdictBudgetModeId;
  label: string;
  perPointSec: { min: number; default: number; max: number };
  /** Envelope across the per-point range; exact budget derives from
   * perPointSec x effective rate (rapidListConfigWordBudget). */
  spokenWords: { min: number; target: number; max: number };
  /** Mid-point interrupt required for the tempo audit to pass. */
  requiresMidPointInterrupt: boolean;
  promptNote: string;
  tradeNote: string;
}

export const VERDICT_BUDGET_MODES: Readonly<Record<VerdictBudgetModeId, VerdictBudgetModeSpec>> = deepFreeze({
  tight_words: {
    id: 'tight_words',
    label: 'Verdict, tight words (5–6 words at 2.4s)',
    perPointSec: { min: 2.2, default: 2.4, max: 2.6 },
    spokenWords: { min: 5, target: 6, max: 7 },
    requiresMidPointInterrupt: true,
    promptNote:
      'each verdict is one aimed claim, no subordinate clause — cut the explanation, keep the judgement and who it costs.',
    tradeNote:
      'Keeps the 2.4s cadence and ~12s total; verdicts lose their because-clause, so the label/caption must carry the sharpest phrase.',
  },
  long_scenes: {
    id: 'long_scenes',
    label: 'Verdict, long scenes (7–9 words at 3.0s)',
    perPointSec: { min: 2.8, default: 3.0, max: 3.2 },
    spokenWords: { min: 7, target: 8, max: 9 },
    requiresMidPointInterrupt: true,
    promptNote:
      'each verdict may carry its because-clause; the scene is longer and a mid-point visual interrupt lands halfway, so write one complete position per point, not two half-points.',
    tradeNote:
      'Keeps full verdict clauses and reaches ~15s total (inside the format 15–25s band); cadence is slower and depends on the mid-point punch for tempo.',
  },
});

export function isVerdictBudgetModeId(value: unknown): value is VerdictBudgetModeId {
  return VERDICT_BUDGET_MODE_IDS.includes(value as VerdictBudgetModeId);
}

/**
 * Exact spoken budget for a config. Mode budgets derive from the
 * effective rate so implied wpm never exceeds it at the target:
 * tight 2.4s -> 5–6 words (150wpm at target), long 3.0s -> 7–8 words
 * (160wpm); 9 words only fits the 3.2s ceiling edge (169wpm max-word
 * edge, disclosed in evidence). Legacy verdict (no mode) unchanged.
 */
export function rapidListConfigWordBudget(
  config: Pick<RapidListConfig, 'variant' | 'perPointSec' | 'verdictBudgetMode'>
): RapidListWordBudget {
  if (!isRec(config)) return { ...ZERO_WORD_BUDGET };
  const variant = resolveRapidListVariant(config);
  if (variant !== 'verdict_5' || !config.verdictBudgetMode) {
    return rapidListVariantWordBudget(variant, config.perPointSec);
  }
  if (!isVerdictBudgetModeId(config.verdictBudgetMode)) return { ...ZERO_WORD_BUDGET };
  const mode = VERDICT_BUDGET_MODES[config.verdictBudgetMode];
  if (typeof config.perPointSec !== 'number' || !Number.isFinite(config.perPointSec)
    || config.perPointSec < mode.perPointSec.min
    || config.perPointSec > mode.perPointSec.max) {
    return { ...ZERO_WORD_BUDGET };
  }
  const fits = Math.floor(config.perPointSec * RAPID_LIST_EFFECTIVE_WORDS_PER_SEC);
  const maxWords = clamp(fits, mode.spokenWords.min, mode.spokenWords.max);
  const minWords = Math.min(mode.spokenWords.min, maxWords);
  return {
    minWords,
    targetWords: maxWords,
    maxWords,
    effectiveWordsPerSec: round2(maxWords / config.perPointSec),
  };
}

/** Config for one budget mode (coordinator A/B + brain wiring). */
export function verdictBudgetModeConfig(
  mode: VerdictBudgetModeId,
  base: Partial<RapidListConfig> = {}
): RapidListConfig {
  return rapidListVariantConfig('verdict_5', { ...base, verdictBudgetMode: mode });
}

/** Exact two configs for a live A/B: same points/card/type, only the
 * budget resolution differs. Pass either as the Studio rapidList body. */
export const VERDICT_BUDGET_AB_CONFIGS: Readonly<Record<VerdictBudgetModeId, RapidListConfig>> = deepFreeze({
  tight_words: verdictBudgetModeConfig('tight_words'),
  long_scenes: verdictBudgetModeConfig('long_scenes'),
});

export interface VerdictBudgetModeEvidence {
  mode: VerdictBudgetModeId | 'legacy';
  config: RapidListConfig;
  budget: RapidListWordBudget;
  /** Words per minute if target/max words are forced into the scene. */
  impliedWpmTarget: number;
  impliedWpmMax: number;
  /** Scene seconds the target line needs at the effective rate. */
  predictedSceneSec: number;
  /** pacingAcceptance rule: avg within ±25% of perSceneSec. */
  pacingToleranceSec: [number, number];
  pacingPassAtEffectiveRate: boolean;
  /** Tempo audit with the required mid-point punch. */
  tempoMaxGapSec: number;
  tempoNote: string;
  totalSec: number;
}

/** Synthetic/script-level A/B evidence: arithmetic only, no live run
 * claimed. Legacy row shows the tension both modes resolve. */
export function verdictBudgetModeEvidence(): VerdictBudgetModeEvidence[] {
  const rows: Array<[VerdictBudgetModeId | 'legacy', RapidListConfig]> = [
    ['legacy', rapidListVariantConfig('verdict_5')],
    ['tight_words', VERDICT_BUDGET_AB_CONFIGS.tight_words],
    ['long_scenes', VERDICT_BUDGET_AB_CONFIGS.long_scenes],
  ];
  return rows.map(([mode, config]) => {
    const budget = rapidListConfigWordBudget(config);
    const predictedSceneSec = round2(budget.targetWords / RAPID_LIST_EFFECTIVE_WORDS_PER_SEC);
    const tolerance: [number, number] = [
      round2(config.perPointSec * 0.75),
      round2(config.perPointSec * 1.25),
    ];
    const tempo = auditRapidListTempo({
      durationsSec: Array.from({ length: config.pointCount }, () => config.perPointSec),
      punchInAtSec: Array.from({ length: config.pointCount }, () => config.perPointSec / 2),
    });
    return {
      mode,
      config,
      budget,
      impliedWpmTarget: Math.round((budget.targetWords / config.perPointSec) * 60),
      impliedWpmMax: Math.round((budget.maxWords / config.perPointSec) * 60),
      predictedSceneSec,
      pacingToleranceSec: tolerance,
      pacingPassAtEffectiveRate:
        predictedSceneSec >= tolerance[0] && predictedSceneSec <= tolerance[1],
      tempoMaxGapSec: tempo.maxGapSec,
      tempoNote: tempo.note,
      totalSec: round2(config.pointCount * config.perPointSec),
    };
  });
}

// ---------------------------------------------------------------------------
// Studio preview layer parity (batch 8)
// ---------------------------------------------------------------------------
//
// Pure layer state mirroring the server render at time t:
// - ASS (assBuilder): persistent title 0..total; accumulating labels
//   (active point in accent during its window, settled after, oldest
//   scrolls off past the visible-row cap); end card (handle + CTA) from
//   the final window; spoken subtitle inside caption-timing windows.
// - serverRender: meme card overlay per point window (never CTA, only
//   when a card asset exists); caption band drawbox ONLY inside
//   captionBandWindows (passed in by the caller from assBuilder, so the
//   preview uses the exact server windows, never a re-derivation).
// ReelCanvasPlayer draws exactly this state; geometry is the recomputed
// rapidListLayout (same recompute assBuilder does at render time).

export interface RapidListPreviewLabel {
  index: number;
  text: string;
  active: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RapidListPreviewLayers {
  totalSec: number;
  activePointIndex: number | null;
  layout: RapidListLayout;
  title: { visible: boolean; text: string; fontPx: number; x: number; y: number; w: number; charsPerLine: number };
  labels: RapidListPreviewLabel[];
  card: { visible: boolean; pointIndex: number | null; cardAssetId: string | null; x: number; y: number; w: number; h: number };
  endCard: { visible: boolean; handle: string; ctaText: string; x: number; y: number; w: number; h: number; headingFontPx: number; ctaFontPx: number };
  captionBand: { visible: boolean; text: string };
}

export function rapidListPreviewLayers(params: {
  record: Pick<RapidListRunRecord, 'config' | 'titleHook' | 'handle' | 'points'>;
  sceneDurationsSec: number[];
  timeSec: number;
  /** Exact server windows from assBuilder.captionBandWindows. */
  captionBandWindows: Array<{ startSec: number; endSec: number; text: string }>;
}): RapidListPreviewLayers {
  // Batch 90: stored/forged record fields screened + bounded
  // before preview echo; throwing input reads empty preview.
  let record: Pick<RapidListRunRecord, 'config' | 'titleHook' | 'handle' | 'points'>;
  let durations: number[] = [];
  let timeSec = 0;
  let bandWindows: Array<{ startSec: number; endSec: number; text: string }> = [];
  try {
    record = {
      config: normalizeRapidListConfig(params?.record?.config).config,
      titleHook: screenedRapidText(params?.record?.titleHook, 200, 'title withheld'),
      handle: screenedHandle(params?.record?.handle),
      points: copyRapidPoints(params?.record?.points).points,
    };
    durations = (Array.isArray(params?.sceneDurationsSec)
      ? params.sceneDurationsSec.slice(0, 24) : [])
      .map((d) => (typeof d === 'number' && Number.isFinite(d)
        ? clamp(d, 0, 60) : 0));
    timeSec = typeof params?.timeSec === 'number'
      && Number.isFinite(params.timeSec) ? params.timeSec : 0;
    bandWindows = (Array.isArray(params?.captionBandWindows)
      ? params.captionBandWindows.slice(0, 100) : [])
      .map((w) => ({
        startSec: typeof w?.startSec === 'number'
          && Number.isFinite(w.startSec) ? clamp(w.startSec, 0, 3600) : 0,
        endSec: typeof w?.endSec === 'number'
          && Number.isFinite(w.endSec) ? clamp(w.endSec, 0, 3600) : 0,
        text: screenedRapidText(w?.text, 300, 'caption withheld'),
      }));
  } catch {
    record = {
      config: { ...RAPID_LIST_DEFAULT_CONFIG },
      titleHook: 'title withheld', handle: '', points: [],
    };
  }
  const windows: Array<{ start: number; end: number }> = [];
  let cursor = 0;
  for (const dur of durations) {
    windows.push({ start: cursor, end: cursor + dur });
    cursor += dur;
  }
  const totalSec = round2(cursor);
  const t = clamp(timeSec, 0, Math.max(0, totalSec - 0.001));
  const layout = rapidListLayout({
    config: record.config,
    titleText: record.titleHook,
    labels: record.points.map((p) => p.label),
    handle: record.handle,
    endCardCtaText: record.points[record.points.length - 1]?.label,
  });
  const titleFit = fitRapidListTitle({
    text: layout.title.text ?? record.titleHook,
    widthPx: layout.title.w,
    preferredFontPx: layout.title.fontPx,
  });
  const activeIdx = windows.findIndex((w) => t >= w.start && t < w.end);
  const visibleCap = Math.max(1, Math.min(record.points.length, layout.list.visibleRowCap ?? record.points.length));
  const rowHeights = layout.list.rows.map((r) => r.h);
  const labels: RapidListPreviewLabel[] = [];
  record.points.forEach((point, i) => {
    const win = windows[i];
    const row = layout.list.rows[i];
    if (!win || !row || t < win.start) return;
    const lastPhase = Math.min(record.points.length - 1, i + visibleCap - 1);
    const scrollOffAt = lastPhase < record.points.length - 1 ? windows[lastPhase + 1]?.start : undefined;
    if (scrollOffAt != null && t >= scrollOffAt) return;
    const phase = activeIdx >= 0 ? Math.min(activeIdx, lastPhase) : lastPhase;
    const windowStart = Math.max(0, phase - visibleCap + 1);
    const y = layout.list.y + rowHeights.slice(windowStart, i).reduce((a, b) => a + b, 0);
    labels.push({
      index: point.index,
      text: `${point.index}. ${point.label}`,
      active: t >= win.start && t < win.end,
      x: row.x, y, w: row.w, h: row.h,
    });
  });
  const activePoint = activeIdx >= 0 ? record.points[activeIdx] : undefined;
  const cardVisible = Boolean(activePoint && activePoint.kind !== 'cta' && activePoint.cardAssetId);
  const lastWin = windows[windows.length - 1];
  const ctaPoint = record.points[record.points.length - 1];
  const band = bandWindows.find((w) => t >= w.startSec && t < w.endSec);
  return {
    totalSec,
    activePointIndex: activePoint?.index ?? null,
    layout,
    title: {
      visible: totalSec > 0,
      text: titleFit.text,
      fontPx: titleFit.fontPx,
      x: layout.title.x, y: layout.title.y, w: layout.title.w,
      charsPerLine: titleFit.charsPerLine,
    },
    labels,
    card: {
      visible: cardVisible,
      pointIndex: cardVisible ? activePoint!.index : null,
      cardAssetId: cardVisible ? activePoint!.cardAssetId! : null,
      x: layout.card.x, y: layout.card.y, w: layout.card.w, h: layout.card.h,
    },
    endCard: {
      visible: Boolean(lastWin && ctaPoint?.kind === 'cta' && t >= lastWin.start),
      handle: record.handle,
      ctaText: ctaPoint?.kind === 'cta' ? ctaPoint.label : '',
      x: layout.endCard.x, y: layout.endCard.y, w: layout.endCard.w, h: layout.endCard.h,
      headingFontPx: layout.endCard.headingFontPx,
      ctaFontPx: layout.endCard.ctaFontPx,
    },
    captionBand: { visible: Boolean(band), text: band?.text ?? '' },
  };
}
