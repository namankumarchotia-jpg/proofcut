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
  DEFAULT_TYPE_SCALE_PRESET,
  TYPE_SCALE_PRESET_IDS,
  deriveTypeScale,
  type TypeScalePresetId,
  type TypeScaleResult,
} from './typeScale';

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
export const RAPID_LIST_TOTAL_RANGE_SEC: [number, number] = [15, 25];
/** Default type-scale base (caption role) on the 1080-wide canvas. */
export const RAPID_LIST_DEFAULT_BASE_PX = 48;

export type RapidListCardSource = 'meme' | 'stock' | 'none';

export interface RapidListConfig {
  pointCount: number;
  perPointSec: number;
  typeScalePreset: TypeScalePresetId;
  typeScaleBasePx: number;
  cardSource: RapidListCardSource;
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
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const notes: string[] = [];

  let pointCount = RAPID_LIST_DEFAULT_POINTS;
  if (raw.pointCount != null) {
    const n = Math.round(Number(raw.pointCount));
    if (Number.isFinite(n)) {
      pointCount = clamp(n, RAPID_LIST_MIN_POINTS, RAPID_LIST_MAX_POINTS);
      if (pointCount !== n) {
        notes.push(
          `Point count ${n} clamped to ${pointCount} (format range ${RAPID_LIST_MIN_POINTS}–${RAPID_LIST_MAX_POINTS}).`
        );
      }
    }
  }

  let perPointSec = RAPID_LIST_DEFAULT_PER_POINT_SEC;
  if (raw.perPointSec != null) {
    const n = Number(raw.perPointSec);
    if (Number.isFinite(n) && n > 0) {
      perPointSec = round2(clamp(n, RAPID_LIST_MIN_PER_POINT_SEC, RAPID_LIST_MAX_PER_POINT_SEC));
      if (perPointSec !== round2(n)) {
        notes.push(
          `Per-point seconds ${n} clamped to ${perPointSec}s (format range ${RAPID_LIST_MIN_PER_POINT_SEC}–${RAPID_LIST_MAX_PER_POINT_SEC}s).`
        );
      }
    }
  }

  const typeScalePreset = TYPE_SCALE_PRESET_IDS.includes(raw.typeScalePreset as TypeScalePresetId)
    ? (raw.typeScalePreset as TypeScalePresetId)
    : DEFAULT_TYPE_SCALE_PRESET;

  let typeScaleBasePx = RAPID_LIST_DEFAULT_BASE_PX;
  if (raw.typeScaleBasePx != null) {
    const n = Math.round(Number(raw.typeScaleBasePx));
    if (Number.isFinite(n) && n > 0) typeScaleBasePx = clamp(n, 32, 72);
  }

  const cardSource: RapidListCardSource =
    raw.cardSource === 'stock' || raw.cardSource === 'none' ? raw.cardSource : 'meme';

  return { config: { pointCount, perPointSec, typeScalePreset, typeScaleBasePx, cardSource }, notes };
}

/**
 * Pacing plan in generationQuality's shape so the existing prompt,
 * enforcement and acceptance code consume it unchanged.
 * maxVoiceWordsPerScene is the split-avoidance ceiling (7), NOT the
 * spoken budget (rapidListWordBudget, 4 at 1.5s/point): splitting a
 * point would break the numbered promise, so over-budget lines are
 * caught by the Stage-2 retry + format lint instead.
 */
export function rapidListPacingPlan(config: RapidListConfig): PacingPlan {
  const targetTotalSec = round2(config.pointCount * config.perPointSec);
  return {
    perSceneSec: config.perPointSec,
    targetSceneCount: config.pointCount,
    targetTotalSec,
    totalInRange:
      targetTotalSec >= PACING_TOTAL_RANGE_SEC[0] && targetTotalSec <= PACING_TOTAL_RANGE_SEC[1],
    maxVoiceWordsPerScene: RAPID_LIST_SPLIT_CEILING_WORDS,
    sourceAvgShotLengthSec: config.perPointSec,
  };
}

export const RAPID_LIST_PACING_CITATION =
  'rapid numbered list format (reference reel @realahmadbranding Dg1iVCCz9rw, n=1): one point per scene at the configured per-point seconds';

/** Stage 2 prompt block: format structure + the reference's content lessons as rules. */
export function rapidListPromptBlock(config: RapidListConfig, opts: { handle?: string } = {}): string {
  const contentPoints = config.pointCount - 1;
  const handle = opts.handle?.trim() || 'the creator';
  const budget = rapidListWordBudget(config.perPointSec);
  return [
    `RAPID NUMBERED LIST FORMAT (chosen format — this overrides the generic structure choice AND any generic word cap above):`,
    `- Exactly ${config.pointCount} scenes = ${config.pointCount} numbered points, one point per scene, ~${config.perPointSec}s each. Scene 1 is point 1; there is no separate intro scene.`,
    `- The hook/title is a numbered promise in mistakes/reasons framing: "${config.pointCount} reasons you're stuck" shape, adapted to this niche. The number in the hook MUST be ${config.pointCount} (digits on screen are fine). It stays on screen the whole reel, so it must fit ${RAPID_LIST_TITLE_MAX_LINES} big lines: at most ${RAPID_LIST_TITLE_MAX_CHARS} characters including the number and spaces — count them. Shorter is better; cut adjectives before cutting the specific stake.`,
    `- Points 1–${contentPoints} are mistakes/reasons/tips in this niche. Each voiceoverLine is ONE short spoken line: ${budget.minWords}–${budget.maxWords} words, hard maximum ${budget.maxWords} words (count every word; ${config.pointCount} lines × ${budget.maxWords} = at most ${config.pointCount * budget.maxWords} spoken words total), simple everyday words, no jargon, no digits in the voiceover (spell numbers out). A ${budget.maxWords + 1}-word line will not fit its ${config.perPointSec}s cut and the script will be sent back.`,
    `- Each onScreenCaption is the point's numbered-label headline: 2–5 words, NOT a copy of the spoken line, and do NOT write the number yourself — the layout adds "1." "2." etc. and the list accumulates on the left.`,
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
  const originalText = String(params.text ?? '').trim();
  const text = shortenRapidListTitleForDisplay(originalText);
  const minFontPx = params.minFontPx ?? RAPID_LIST_MIN_TITLE_FONT_PX;
  const maxLines = params.maxLines ?? RAPID_LIST_TITLE_MAX_LINES;
  const charsAt = (fontPx: number) =>
    Math.max(8, Math.floor(params.widthPx / (fontPx * RAPID_LIST_TITLE_CHAR_WIDTH_EM)));
  let fontPx = Math.max(minFontPx, Math.round(params.preferredFontPx));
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
  const { config, hook, spokenLines } = params;
  const budget = rapidListWordBudget(config.perPointSec);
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
        `Point ${i + 1}: "${line.trim()}" is ${words} words — hard maximum is ${budget.maxWords} so it fits its ${config.perPointSec}s cut. Rewrite it in ${budget.minWords}–${budget.maxWords} words without losing the specific point.`
      );
    }
  });
  const displayTitle = shortenRapidListTitleForDisplay(hook);
  if (displayTitle.length > RAPID_LIST_TITLE_MAX_CHARS) {
    violations.push(
      `Hook title "${hook.trim()}" is ${displayTitle.length} characters on screen — maximum is ${RAPID_LIST_TITLE_MAX_CHARS} so it fits ${RAPID_LIST_TITLE_MAX_LINES} big lines. Rewrite it shorter, keeping the number ${config.pointCount} and the specific stake.`
    );
  }
  return violations;
}

export interface RapidListPoint {
  /** 1-based point number; label rendered as "N. headline". */
  index: number;
  kind: 'point' | 'cta';
  spokenLine: string;
  /** On-screen numbered-label headline (layout adds the number). */
  label: string;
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
    rowH: number;
    /** Label size actually used after the fit check (never below caption size). */
    labelFontPx: number;
    rows: { index: number; x: number; y: number; w: number; h: number }[];
  };
  card: { x: number; y: number; w: number; h: number };
  endCard: { x: number; y: number; w: number; h: number; headingFontPx: number; ctaFontPx: number };
  warnings: string[];
}

/**
 * Layout geometry for 1080x1920 (parameterised for other frames).
 * Safe margins mirror assBuilder.captionLayoutForFrame vertical:
 * marginL 38 design units, marginR 64 (clear of the right action rail),
 * scaled from the 540-wide design canvas. Title persistent at top, list
 * accumulating down the left column, card slot upper-right, end card
 * centred for the CTA point. Fit problems are warnings, not silent
 * shrinks: the label size only steps down to the caption size, and if
 * even that cannot fit the rows, overflow is flagged.
 */
export function rapidListLayout(params: {
  config: RapidListConfig;
  titleText?: string;
  /** Point labels, so row height accounts for wrapping (synthetic render
   * 12 Dec 2026 showed 2-line labels overlapping 1-line rows). */
  labels?: string[];
  frameW?: number;
  frameH?: number;
}): RapidListLayout {
  const frameW = params.frameW ?? 1080;
  const frameH = params.frameH ?? 1920;
  const scale = frameW / 540;
  const marginL = Math.round(38 * scale);
  const marginR = Math.round(64 * scale);
  const safeWidthPx = frameW - marginL - marginR;
  // No titleText here: fitRapidListTitle owns title sizing/warnings with
  // the renderer's exact wrap algorithm (deriveTypeScale's estimate
  // disagreed with the rendered lines in the live test).
  const typeScale = deriveTypeScale({
    basePx: params.config.typeScaleBasePx,
    preset: params.config.typeScalePreset,
    safeWidthPx,
  });
  const warnings = [...typeScale.warnings];
  const sizes = typeScale.sizes;

  // Bold display text averages ~0.62em per character; 0.55 underestimated
  // wrapping and rows overlapped in the synthetic render.
  const CHAR_W = RAPID_LIST_TITLE_CHAR_WIDTH_EM;
  const titleY = Math.round(frameH * 0.07);
  // Fit the hook to at most 2 lines (live test rendered 4): exact
  // word-wrap simulation, deterministic display shortening, step-down
  // to the readable floor only — never a silent unreadable shrink.
  const titleFit = fitRapidListTitle({
    text: params.titleText ?? '',
    widthPx: safeWidthPx,
    preferredFontPx: sizes.hookTitle,
    minFontPx: Math.round(RAPID_LIST_MIN_TITLE_FONT_PX * (frameW / 1080)),
  });
  const titleFontPx = titleFit.fontPx;
  const titleLines = Math.max(1, titleFit.lines || 2);
  if (titleFit.shortened) {
    warnings.push(
      `Title shortened for display: "${titleFit.originalText}" → "${titleFit.text}" (count as digit, trailing full stop dropped; no content words removed).`
    );
  }
  if (!titleFit.fits || titleFit.overflowWord) {
    warnings.push(
      `Title "${titleFit.text}" needs ${titleFit.lines} lines even at the readable floor ${titleFit.fontPx}px — it cannot fit ${RAPID_LIST_TITLE_MAX_LINES} lines readably. Shorten the hook to at most ${RAPID_LIST_TITLE_MAX_CHARS} characters; the type was NOT shrunk below the floor.`
    );
  } else if (titleFontPx < sizes.hookTitle) {
    warnings.push(
      `Title fitted at ${titleFontPx}px in ${titleFit.lines} line(s) (type-scale hook title ${sizes.hookTitle}px) so the hook stays within ${RAPID_LIST_TITLE_MAX_LINES} lines above the list. A hook of at most ${RAPID_LIST_TITLE_MAX_CHARS} characters would keep the full size.`
    );
  }
  const titleH = Math.round(titleFontPx * 1.15 * titleLines);
  const title = {
    x: marginL, y: titleY, w: safeWidthPx, h: titleH, fontPx: titleFontPx,
    text: titleFit.text, lines: titleLines, charsPerLine: titleFit.charsPerLine,
  };

  const listY = titleY + titleH + Math.round(20 * scale);
  const listW = Math.round(safeWidthPx * 0.62);
  const listBottomLimit = Math.round(frameH * 0.82);
  const availableH = Math.max(0, listBottomLimit - listY);
  // Row height must cover wrapped labels: estimate lines per label at the
  // candidate size, step the label size down (floor: caption size) until
  // the whole list fits. Overflow is flagged, never overlapped silently.
  const labelTexts = (params.labels ?? []).map(
    (label, i) => `${i + 1}. ${label}`
  );
  const linesFor = (fontPx: number) => {
    const charsPerLine = Math.max(8, Math.floor(listW / (fontPx * CHAR_W)));
    if (labelTexts.length === 0) return 1;
    // Simulate word wrap: ceil(length/chars) underestimates when long
    // words waste line ends (row 5 overlapped row 6 in the render test).
    const wrappedLines = (text: string) => {
      let lines = 1;
      let current = 0;
      for (const word of text.split(/\s+/)) {
        const next = current === 0 ? word.length : current + 1 + word.length;
        if (next > charsPerLine && current > 0) {
          lines += 1;
          current = word.length;
        } else {
          current = next;
        }
      }
      return Math.min(3, lines);
    };
    return Math.max(...labelTexts.map(wrappedLines));
  };
  let labelFontPx = sizes.numberedLabel;
  let rowLines = linesFor(labelFontPx);
  let rowH = Math.round(labelFontPx * 1.25 * rowLines);
  while (
    params.config.pointCount * rowH > availableH &&
    labelFontPx > sizes.caption
  ) {
    labelFontPx = Math.max(sizes.caption, Math.floor(labelFontPx * 0.92));
    rowLines = linesFor(labelFontPx);
    rowH = Math.round(labelFontPx * 1.25 * rowLines);
  }
  if (params.config.pointCount * rowH > availableH) {
    warnings.push(
      `List overflow: ${params.config.pointCount} rows (${rowLines}-line labels) cannot fit between the title and the bottom safe zone even at caption size ${sizes.caption}px. Reduce point count or base size.`
    );
  } else if (labelFontPx < sizes.numberedLabel) {
    warnings.push(
      `List fitted at ${labelFontPx}px labels (type-scale label ${sizes.numberedLabel}px) so ${params.config.pointCount} points fit above the bottom safe zone without overlapping.`
    );
  }
  const rows = Array.from({ length: params.config.pointCount }, (_, i) => ({
    index: i + 1,
    x: marginL,
    y: listY + i * rowH,
    w: listW,
    h: rowH,
  }));

  const cardW = Math.round(safeWidthPx * 0.34);
  const card = {
    x: frameW - marginR - cardW,
    y: listY,
    w: cardW,
    h: Math.round(cardW * 0.75),
  };

  // End card below the accumulated list (centring it collided with the
  // list in the synthetic render). Falls back to lower-centre with a
  // warning when the list leaves no room.
  const listBottom = listY + params.config.pointCount * rowH;
  const endCardH = Math.round(frameH * 0.16);
  const endCardY = listBottom + Math.round(24 * scale);
  if (endCardY + endCardH > Math.round(frameH * 0.9)) {
    warnings.push(
      'End card has no clear space below the list; it will sit low over the frame. Reduce point count or base size for a clean profile card.'
    );
  }
  const endCard = {
    x: marginL,
    y: Math.min(endCardY, Math.round(frameH * 0.74)),
    w: safeWidthPx,
    h: endCardH,
    headingFontPx: sizes.heading,
    ctaFontPx: sizes.cta,
  };

  return {
    frameW,
    frameH,
    marginL,
    marginR,
    safeWidthPx,
    typeScale,
    title,
    list: { x: marginL, y: listY, w: listW, rowH, labelFontPx, rows },
    card,
    endCard,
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
}

const NUMBER_WORDS: Record<string, number> = {
  five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

const wordsOf = (text: string) => (text || '').trim().split(/\s+/).filter(Boolean);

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
}): RapidListLint {
  const { config, titleHook, points } = params;
  const issues: RapidListLintIssue[] = [];
  const fail = (kind: string, note: string) => issues.push({ kind, severity: 'fail', note });
  const warn = (kind: string, note: string) => issues.push({ kind, severity: 'warn', note });

  if (points.length < RAPID_LIST_MIN_POINTS || points.length > RAPID_LIST_MAX_POINTS) {
    fail(
      'point_count',
      `${points.length} points — format range is ${RAPID_LIST_MIN_POINTS}–${RAPID_LIST_MAX_POINTS}.`
    );
  } else if (points.length !== config.pointCount) {
    fail(
      'point_count',
      `${points.length} points generated vs ${config.pointCount} configured — the numbered promise would not match the list.`
    );
  }

  const hookDigit = titleHook.match(/\d+/)?.[0];
  const hookWord = Object.keys(NUMBER_WORDS).find((w) =>
    new RegExp(`\\b${w}\\b`, 'i').test(titleHook)
  );
  const hookNumber = hookDigit ? Number(hookDigit) : hookWord ? NUMBER_WORDS[hookWord] : null;
  if (hookNumber == null) {
    fail('hook_numbered_promise', 'Hook makes no numbered promise — the format title must name the count.');
  } else if (hookNumber !== points.length) {
    fail(
      'hook_numbered_promise',
      `Hook promises ${hookNumber} but the list has ${points.length} points.`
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

  const wordBudget = rapidListWordBudget(config.perPointSec);
  points.forEach((p) => {
    const words = wordsOf(p.spokenLine);
    if (words.length === 0) {
      fail('words_per_line', `Point ${p.index}: spoken line is empty.`);
    } else if (words.length > wordBudget.maxWords) {
      fail(
        'words_per_line',
        `Point ${p.index}: ${words.length} spoken words — hard maximum is ${wordBudget.maxWords} so the line fits its ~${config.perPointSec}s cut at a brisk pace. Voice re-timing would stretch this point and break the cadence.`
      );
    }
    if (/\d/.test(p.spokenLine)) {
      fail('digits_in_voiceover', `Point ${p.index}: voiceover contains digits — spell numbers out.`);
    }
    if (!p.label.trim()) {
      fail('labels_sequential', `Point ${p.index}: numbered label headline is empty.`);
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

  if (config.perPointSec > 2.0) {
    fail(
      'interrupt_cadence',
      `Per-point ${config.perPointSec}s exceeds the ~2s visual-change clock — the card swap must land at least every ~2s.`
    );
  }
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

/** Build points from generated scenes (point i ↔ scene i). */
export function rapidListPointsFromScenes(
  scenes: {
    onScreenCaption: string;
    voiceoverLine: string;
    visualDescription?: string;
    concreteNouns?: string[];
  }[]
): RapidListPoint[] {
  return scenes.map((sc, i) => ({
    index: i + 1,
    kind: i === scenes.length - 1 ? 'cta' : 'point',
    spokenLine: sc.voiceoverLine.trim(),
    // Strip any number the model wrote itself; the layout owns numbering.
    label: sc.onScreenCaption.trim().replace(/^\d+[.)]\s*/, ''),
    visualQuery: (sc.concreteNouns?.join(' ') || sc.visualDescription || sc.onScreenCaption).trim(),
  }));
}

/** Assemble the run record (layout + lint) once scenes exist. */
export function buildRapidListRecord(params: {
  config: RapidListConfig;
  configNotes?: string[];
  titleHook: string;
  handle: string;
  points: RapidListPoint[];
  cardLaneNote: string;
}): RapidListRunRecord {
  const layout = rapidListLayout({
    config: params.config,
    titleText: params.titleHook,
    labels: params.points.map((p) => p.label),
  });
  const lint = lintRapidList({
    config: params.config,
    titleHook: params.titleHook,
    points: params.points,
    payoffLastDeclared: true,
  });
  return {
    formatId: RAPID_LIST_FORMAT_ID,
    config: params.config,
    configNotes: params.configNotes ?? [],
    titleHook: params.titleHook,
    handle: params.handle,
    points: params.points,
    payoffLastDeclared: true,
    layout,
    lint,
    cardLaneNote: params.cardLaneNote,
  };
}

/** Spoken words that fit one point at the brisk pace (for UI copy). */
export function rapidListWordsThatFit(perPointSec: number): number {
  return rapidListWordBudget(perPointSec).maxWords;
}
