/**
 * Caption grammar by content type (batch 14 lane F, 14 Dec 2026).
 *
 * Root cause (Naman, index-fund video): captions named image elements
 * ("notebook", "pen") instead of carrying the spoken line. A caption's
 * job differs by content type, but in every type its words come from
 * the script/transcript — never from visual/object labels. The picture
 * already shows the notebook; the caption must carry what is said.
 *
 * Evidence folded in:
 * - Technique backlog caption entries: per-word vs per-phrase reveal
 *   (explainers/finance per-phrase, comedy/hot-take per-word), reading
 *   rate ~0.3s/word (BBC 160-180wpm cited), one emphasised idea per
 *   caption, subtitle line-break grammar (vertical ~25 chars/line),
 *   delayed-punchline comedy (one short caption line on the hit),
 *   title vs caption redundancy (title adds tension, captions carry
 *   speech sound-off).
 * - ML library niche aggregates (n=3 each, provisional): finance
 *   captions are phrase/word pop-ins synchronised with dialogue;
 *   education phrases pop in synchronised with speech; travel 3/3
 *   profiles recorded no caption style/animation (minimal/title);
 *   comedy mostly none recorded. Priors only — not rules.
 */
import { assessCaptionFragment } from './captionRules';
import { hasUnsafeClaimText } from './proofCard';
import { ownerClaimLabelUnsafe } from './ownerTextFold';

export type CaptionContentType =
  | 'talking_head_finance'
  | 'list_verdict'
  | 'tutorial_demo'
  | 'comedy'
  | 'travel_cinematic'
  | 'education';

export interface CaptionGrammar {
  type: CaptionContentType;
  /** What the caption is FOR in this content type. */
  role: string;
  reveal: 'per_word' | 'per_phrase' | 'static' | 'minimal';
  /** The one emphasised element allowed per caption. */
  emphasis: 'key_figure' | 'verdict' | 'step_action' | 'punchline' | 'none' | 'term';
  maxWords: number;
  maxCharsPerLine: number;
  maxLines: number;
  /** Minimum share of caption content tokens present in the spoken line. */
  minAlignment: number;
  /** Reading-speed ceiling; above it the caption cannot be read in time. */
  maxCharsPerSec: number;
  /** Captions derive from speech in every grammar. No exceptions. */
  source: 'spoken_line' | 'title_only';
  allowObjectLabels: false;
  timingNote: string;
}

export const CAPTION_GRAMMARS: Record<CaptionContentType, CaptionGrammar> = {
  talking_head_finance: {
    type: 'talking_head_finance',
    role: 'Synced phrase captions carrying the spoken argument sound-off; the key figure is emphasised, the rest stays plain.',
    reveal: 'per_phrase',
    emphasis: 'key_figure',
    maxWords: 7,
    maxCharsPerLine: 25,
    maxLines: 2,
    minAlignment: 0.6,
    maxCharsPerSec: 20,
    source: 'spoken_line',
    allowObjectLabels: false,
    timingNote: 'Phrase chunks land with the spoken phrase; figure pops when spoken, not before.',
  },
  list_verdict: {
    type: 'list_verdict',
    role: 'Item + verdict phrase per point; the accumulating list is the argument muted viewers read.',
    reveal: 'static',
    emphasis: 'verdict',
    maxWords: 8,
    maxCharsPerLine: 25,
    maxLines: 3,
    // A verdict may paraphrase the spoken point, but must share its anchor.
    minAlignment: 0.34,
    maxCharsPerSec: 20,
    source: 'spoken_line',
    allowObjectLabels: false,
    timingNote: 'Label lands with its point and stays; no per-word churn.',
  },
  tutorial_demo: {
    type: 'tutorial_demo',
    role: 'Step captions naming the action being shown, in the words spoken for that step.',
    reveal: 'per_phrase',
    emphasis: 'step_action',
    maxWords: 8,
    maxCharsPerLine: 28,
    maxLines: 2,
    minAlignment: 0.6,
    maxCharsPerSec: 20,
    source: 'spoken_line',
    allowObjectLabels: false,
    timingNote: 'Caption changes when the step changes, held long enough to follow hands-on.',
  },
  comedy: {
    type: 'comedy',
    role: 'Minimal captions; the punchline line lands on the hit, setup stays uncaptioned or sparse.',
    reveal: 'per_word',
    emphasis: 'punchline',
    maxWords: 6,
    maxCharsPerLine: 25,
    maxLines: 2,
    minAlignment: 0.6,
    maxCharsPerSec: 24,
    source: 'spoken_line',
    allowObjectLabels: false,
    timingNote: 'Never caption the punchline before it is spoken; hold on the reaction.',
  },
  travel_cinematic: {
    type: 'travel_cinematic',
    role: 'Minimal/title only: place or chapter title, scenery carries the rest. No per-scene object labels.',
    reveal: 'minimal',
    emphasis: 'none',
    maxWords: 5,
    maxCharsPerLine: 28,
    maxLines: 1,
    minAlignment: 0,
    maxCharsPerSec: 17,
    source: 'title_only',
    allowObjectLabels: false,
    timingNote: 'Title at the opening of a place/chapter, then clean frame.',
  },
  education: {
    type: 'education',
    role: 'Term + definition captions synced to speech; the term is emphasised once when defined.',
    reveal: 'per_phrase',
    emphasis: 'term',
    maxWords: 9,
    maxCharsPerLine: 28,
    maxLines: 2,
    minAlignment: 0.6,
    maxCharsPerSec: 20,
    source: 'spoken_line',
    allowObjectLabels: false,
    timingNote: 'Term appears as it is defined and holds through the definition.',
  },
};

// Batch 46 (owner fix 5): the grammar table is canonical and frozen —
// mutating a floor/budget must not re-grade every caption, and a
// caller-supplied grammar object is only trusted when it matches the
// canonical entry field-for-field (a forged title_only grammar with
// zeroed floors previously passed an object-label caption).
for (const grammar of Object.values(CAPTION_GRAMMARS)) Object.freeze(grammar);
Object.freeze(CAPTION_GRAMMARS);

const GRAMMAR_FIELDS = [
  'type', 'role', 'reveal', 'emphasis', 'maxWords', 'maxCharsPerLine',
  'maxLines', 'minAlignment', 'maxCharsPerSec', 'source',
  'allowObjectLabels', 'timingNote',
] as const;

export function isCanonicalCaptionGrammar(
  grammar: unknown,
): grammar is CaptionGrammar {
  // Batch 102: getter-safe — a throwing grammar getter is not
  // canonical, never throws echoing.
  try {
    if (!grammar || typeof grammar !== 'object' || Array.isArray(grammar)) {
      return false;
    }
    const g = grammar as Record<string, unknown>;
    if (typeof g.type !== 'string' || !(g.type in CAPTION_GRAMMARS)) return false;
    const canonical = CAPTION_GRAMMARS[g.type as CaptionContentType];
    return GRAMMAR_FIELDS.every(
      (f) => g[f] === canonical[f as keyof CaptionGrammar],
    );
  } catch {
    return false;
  }
}

/** Invisible/bidi/format characters: never ride a caption or voice line. */
export const CAPTION_INVISIBLE_RE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;

// Non-ASCII decimal digits (Devanagari, Bengali, Arabic-Indic,
// fullwidth, super/subscripts, …) normalise to ASCII before
// tokenising, so "rent ५०००" is the figure 5000 — it previously
// tokenised to nothing and aligned 1.0 against "rent 9000".
const DIGIT_RANGES = [
  0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6,
  0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20, 0x1040, 0x1090,
  0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50, 0x1bb0, 0x1c40,
  0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50, 0xabf0, 0xff10,
];
const DIGIT_MAP: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) {
    DIGIT_MAP[String.fromCodePoint(base + d)] = String(d);
  }
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGIT_MAP[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGIT_MAP[ch] = String(i); });

export function normalizeCaptionDigits(text: string): string {
  return typeof text === 'string'
    ? text.replace(/./gu, (ch) => DIGIT_MAP[ch] ?? ch)
    : '';
}

/**
 * Sensitive identifier patterns (email, phone-length digit runs in any
 * digit script, credential keywords). Such text blocks the gate and
 * is never echoed back in a blocking message.
 */
export function captionTextSensitive(text: unknown): boolean {
  if (typeof text !== 'string') return false;
  // Batch 102 (batch101 hunt #2): the owner-fold delta —
  // secret/token label+code, guaranteeing, leet clearance
  // (cl34red), disregard/forget/override injection and spelled
  // phone read sensitive, so the set aligns withheld at 0,
  // derives nothing and blocks the gate instead of aligning 1
  // and passing. Benign bare secret/token noun prose ("secret
  // ingredient", "queue token counter") still passes.
  if (ownerClaimLabelUnsafe(text)) return true;
  return (
    /[\w.+-]+@[\w-]+\.[\w.]+/.test(text) ||
    (normalizeCaptionDigits(text).match(/\d[\d -]{7,}\d/g) ?? []).some(
      (run) => run.replace(/\D/g, '').length >= 9,
    ) ||
    /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
  );
}

/**
 * Batch 59 (batch58 hunt #6): sensitive/guarantee/injection/
 * clearance text is withheld from alignment/object-label reads —
 * a phone token previously aligned at score 1 and rode
 * matchedTokens/reason verbatim. Boolean only, never echoed.
 */
const captionUnsafeText = (text: unknown): boolean =>
  captionTextSensitive(text) || hasUnsafeClaimText(text);

const cleanSignalText = (v: unknown): string =>
  typeof v === 'string' &&
  v.length <= 200 &&
  !CAPTION_INVISIBLE_RE.test(v) &&
  !captionUnsafeText(v)
    ? v
    : '';

export interface CaptionGrammarSignals {
  niche?: string;
  format?: string;
  goal?: string;
  topic?: string;
  isRapidList?: boolean;
  hasVoiceover?: boolean;
}

export interface CaptionGrammarSelection {
  grammar: CaptionGrammar;
  /** Which rule fired, for audit disclosure (never silent). */
  matchedRule: string;
  /**
   * 'explicit' = a content signal named this grammar;
   * 'default_fallback' = no signal matched and talking-head/finance
   * budgets were inherited — disclosed, because an unknown niche
   * silently inheriting finance budgets was the batch-20 blind spot.
   */
  confidence: 'explicit' | 'default_fallback';
  disclosure: string;
}

/**
 * Automatic grammar selection from niche/format/goal signals, with
 * provenance. Batch 22B fixes for the batch-20 mis-selections:
 * - fitness "mistake list" missed the list regex and inherited
 *   finance budgets; mistake/error lists and numbered-point formats
 *   are list_verdict in any niche.
 * - travel itinerary/budget/guide formats carry a spoken cost/point
 *   per scene, so they are list_verdict, not title-only cinematic
 *   (title-only exempted their noun-label captions from the gate).
 *   Genuine cinematic travel (no itinerary/list/cost signal, or
 *   explicitly no voiceover) stays travel_cinematic.
 * - fitness/coaching form content without a list shape is a
 *   step-action tutorial, not finance.
 */
export function selectCaptionGrammarWithProvenance(
  signals: CaptionGrammarSignals
): CaptionGrammarSelection {
  // Batch 102: getter-safe — throwing signal getters degrade
  // to the disclosed default, never throw echoing.
  try {
    return selectCaptionGrammarWithProvenanceInner(signals);
  } catch {
    return selectCaptionGrammarWithProvenanceInner({});
  }
}

function selectCaptionGrammarWithProvenanceInner(
  signals: CaptionGrammarSignals
): CaptionGrammarSelection {
  // Null/corrupt signals degrade to the disclosed default, never throw.
  const safe: CaptionGrammarSignals =
    signals && typeof signals === 'object' && !Array.isArray(signals)
      ? signals
      : {};
  const text = [safe.niche, safe.format, safe.goal, safe.topic]
    .map(cleanSignalText)
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const pick = (
    type: CaptionContentType,
    matchedRule: string
  ): CaptionGrammarSelection => ({
    grammar: CAPTION_GRAMMARS[type],
    matchedRule,
    confidence: 'explicit',
    disclosure: `caption grammar ${type} selected by ${matchedRule}`,
  });

  // Exact booleans only: isRapidList:"false" (string) must not select
  // list_verdict, and hasVoiceover:"false" must not read as voiced.
  const isListShape =
    safe.isRapidList === true ||
    /\b(rapid list|numbered list|ranking|tier list|listicle|verdict list|mistake list|mistakes list|error list|errors list|top \d+|\d+ (mistakes|errors|points|reasons|tips|ways|things))\b/.test(text) ||
    /\blist\b[^.]*\b\d+ points\b/.test(text);
  // Travel itinerary/budget/guide with spoken points is a list even
  // though the niche says travel; cinematic travel has no such shape.
  const isTravel = /\b(travel|destination|vlog|scenery|landscape|tour|itinerary|trip)\b/.test(text);
  const isTravelList =
    isTravel &&
    (safe.hasVoiceover === true || safe.hasVoiceover === undefined) &&
    /\b(itinerary|budget|costs?|guide|list|days? in|rupees|price)\b/.test(text) &&
    !/\bcinematic\b/.test(text);
  if (isListShape || isTravelList) {
    return pick(
      'list_verdict',
      isTravelList && !isListShape
        ? 'travel itinerary/budget list shape (spoken point per scene, not title-only)'
        : 'list/verdict format signal'
    );
  }
  if (/\b(comedy|sketch|meme|prank|funny|standup|stand-up)\b/.test(text)) {
    return pick('comedy', 'comedy format signal');
  }
  if (isTravel || /\bcinematic\b/.test(text)) {
    return pick('travel_cinematic', 'travel/cinematic signal with no list shape');
  }
  if (
    /\b(tutorial|how to|how-to|recipe|cooking|demo|diy|step.by.step|workout form|makeup tutorial|fitness|coaching|gym|squat|form check|skincare routine)\b/.test(text)
  ) {
    return pick('tutorial_demo', 'tutorial/demo/fitness-form signal');
  }
  if (/\b(education|learning|explainer|science|history|lesson|study|school|facts|documentary)\b/.test(text)) {
    return pick('education', 'education/explainer signal');
  }
  if (/\b(finance|investing|money|business|talking.head|founder|cafe owners|sales|marketing)\b/.test(text)) {
    return pick('talking_head_finance', 'finance/business talking-head signal');
  }
  return {
    grammar: CAPTION_GRAMMARS.talking_head_finance,
    matchedRule: 'no content signal matched',
    confidence: 'default_fallback',
    disclosure:
      'caption grammar talking_head_finance inherited by DEFAULT (no niche/format signal matched) — budgets may not fit this content type; disclosed, not silent',
  };
}

/** Automatic grammar selection from niche/format/goal signals. */
export function selectCaptionGrammar(signals: CaptionGrammarSignals): CaptionGrammar {
  return selectCaptionGrammarWithProvenance(signals).grammar;
}

/* ------------------------------------------------------------------ */
/* Token alignment: caption tokens as subset/compression of speech     */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for',
  'with', 'from', 'by', 'is', 'are', 'was', 'were', 'be', 'it', 'its', 'this',
  'that', 'you', 'your', 'i', 'we', 'they', 'he', 'she', 'my', 'our', 'their',
  'as', 'so', 'if', 'than', 'then', 'into', 'over', 'per', 'every', 'most',
]);

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
};
const NUMBER_SCALES: Record<string, number> = {
  hundred: 100, thousand: 1000, lakh: 100000, million: 1000000, crore: 10000000,
};

/**
 * Unicode-aware tokens (batch29, defect 6): letters/marks/numbers in
 * any script survive — the old [^a-z0-9%] split stripped Hindi (and
 * every non-Latin script) to nothing, so an identical Hindi caption
 * aligned 0. Signed figures stay one token ("-5%", "₹4,000" -> "4,000",
 * "1.5"); a hyphen after a digit is a range, not a sign ("5-10").
 */
export function captionTokens(text: string): string[] {
  const normalized = normalizeCaptionDigits(
    typeof text === 'string' ? text : '',
  )
    .toLowerCase()
    .replace(/\u2212/g, '-');
  return (
    normalized.match(
      /(?<![\p{L}\p{N}])-\d[\d,]*(?:\.\d+)?%?|\d[\d,]*(?:\.\d+)?%?|[\p{L}\p{M}][\p{L}\p{M}\p{N}\u200c\u200d]*/gu
    ) ?? []
  );
}

function stem(word: string): string {
  if (/^-?\d/.test(word)) return word.replace(/[,%]/g, '');
  // English suffix stemming only; never mangle other scripts.
  if (!/^[a-z]+$/.test(word)) return word;
  let w = word;
  if (w.length > 4 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`;
  // yearly->year, monthly->month: time adverbs align with the spoken
  // noun (needed once "4,000" is one token, not two matched halves).
  else if (w.length > 5 && w.endsWith('ly')) w = w.slice(0, -2);
  else if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.length > 4 && /(ss|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s')) w = w.slice(0, -1); // loses->lose, fees->fee
  return w;
}

/**
 * Numeric values mentioned, digits or spelled ("four thousand" -> 4000).
 * Signed: "-5%" is -5, never 5 (the sign was previously dropped, so a
 * -5% caption matched a +5% voice line); "minus five" is -5 too.
 */
export function captionNumbers(text: string): Set<number> {
  const values = new Set<number>();
  const normalized = normalizeCaptionDigits(
    typeof text === 'string' ? text : '',
  ).replace(/\u2212/g, '-');
  for (const m of normalized.matchAll(
    /(?<![\p{L}\p{N}])(?:(minus|negative)\s+)?(-)?(\d[\d,]*(?:\.\d+)?)/giu
  )) {
    const sign = m[1] || m[2] ? -1 : 1;
    values.add(sign * Number(m[3].replace(/,/g, '')));
  }
  const tokens = captionTokens(text);
  let current: number | null = null;
  let sign = 1;
  for (const token of tokens) {
    if (token === 'minus' || token === 'negative') {
      sign = -1;
    } else if (token in NUMBER_WORDS) {
      current = (current ?? 0) + NUMBER_WORDS[token];
    } else if (token in NUMBER_SCALES) {
      current = (current ?? 1) * NUMBER_SCALES[token];
      values.add(sign * current);
      current = null;
      sign = 1;
    } else if (current !== null) {
      values.add(sign * current);
      current = null;
      sign = 1;
    } else {
      sign = 1;
    }
  }
  if (current !== null) values.add(sign * current);
  return values;
}

function contentStems(text: string): string[] {
  return captionTokens(text)
    .filter(
      (t) =>
        !STOPWORDS.has(t) &&
        t !== 'minus' &&
        t !== 'negative' &&
        !(t in NUMBER_WORDS) &&
        !(t in NUMBER_SCALES)
    )
    .map(stem);
}

export interface CaptionAlignment {
  /** Share of caption content tokens present (stemmed) in the spoken line. */
  score: number;
  matchedTokens: string[];
  unmatchedTokens: string[];
  sharedNumber: boolean;
}

export function captionAlignment(caption: string, voiceoverLine: string): CaptionAlignment {
  // Batch 59: unsafe caption/voice aligns nothing and echoes no
  // token — score 0 is the withheld read, never a clean 1.
  // Batch 102: input length bounded before tokenising — an
  // unbounded alignment returned a huge token result. Caption/
  // voice lines are <=500 chars at the gate; 2000 is headroom,
  // beyond it the read is withheld unmeasured (score 0).
  if (typeof caption !== 'string' || typeof voiceoverLine !== 'string'
    || caption.length > 2000 || voiceoverLine.length > 2000
    || captionUnsafeText(caption) || captionUnsafeText(voiceoverLine)) {
    return { score: 0, matchedTokens: [], unmatchedTokens: [], sharedNumber: false };
  }
  const captionContent = contentStems(caption);
  const voiceStems = new Set(contentStems(voiceoverLine));
  const captionNums = captionNumbers(caption);
  const voiceNums = captionNumbers(voiceoverLine);
  const sharedNumber = [...captionNums].some((n) => voiceNums.has(n));
  const matched: string[] = [];
  const unmatched: string[] = [];
  for (const token of captionContent) {
    if (/^-?\d/.test(token)) {
      // Per-number matching: this figure (sign included) must itself
      // be spoken — one shared number no longer marks every caption
      // number matched ("500 900" vs voice "500" scored 1).
      (voiceNums.has(Number(token)) ? matched : unmatched).push(token);
    } else if (voiceStems.has(token)) {
      matched.push(token);
    } else {
      unmatched.push(token);
    }
  }
  return {
    score: captionContent.length === 0 ? 0 : matched.length / captionContent.length,
    matchedTokens: matched,
    unmatchedTokens: unmatched,
    sharedNumber,
  };
}

/* ------------------------------------------------------------------ */
/* Object-label detection                                              */
/* ------------------------------------------------------------------ */

export interface ObjectLabelVerdict {
  isObjectLabel: boolean;
  /** Caption tokens traced to the visual/concrete nouns, absent from speech. */
  visualOnlyTokens: string[];
  reason: string | null;
}

/**
 * A caption is an object label when its content tokens come from the
 * image (visual description / concrete nouns) and not from the spoken
 * line — "notebook · pen" over an index-fund line. Without visual
 * metadata, a verb-less noun list whose tokens are absent from speech
 * is the same defect class.
 */
export function detectObjectLabelCaption(args: {
  caption: string;
  voiceoverLine: string;
  visualDescription?: string;
  concreteNouns?: string[];
}): ObjectLabelVerdict {
  // Batch 102: getter-safe — throwing args getters withhold
  // every token generic, never throw echoing.
  try {
    return detectObjectLabelCaptionInner(args);
  } catch {
    return { isObjectLabel: false, visualOnlyTokens: [],
      reason: 'caption/voice/visual text is corrupt — tokens withheld without echo' };
  }
}

function detectObjectLabelCaptionInner(args: {
  caption: string;
  voiceoverLine: string;
  visualDescription?: string;
  concreteNouns?: string[];
}): ObjectLabelVerdict {
  if (
    !args || typeof args !== 'object' ||
    typeof args.caption !== 'string' ||
    typeof args.voiceoverLine !== 'string'
  ) {
    return { isObjectLabel: false, visualOnlyTokens: [], reason: null };
  }
  // Batch 59: unsafe caption/voice/visual/concrete text withholds
  // every token; the reason never quotes it.
  if (captionUnsafeText(args.caption) || captionUnsafeText(args.voiceoverLine)
    || captionUnsafeText(args.visualDescription)
    || (Array.isArray(args.concreteNouns)
      && args.concreteNouns.some((n) => captionUnsafeText(n)))) {
    return { isObjectLabel: false, visualOnlyTokens: [],
      reason: 'caption/voice/visual text carries sensitive/guarantee/injection/clearance text — tokens withheld without echo' };
  }
  const captionContent = contentStems(args.caption);
  if (captionContent.length === 0) {
    return { isObjectLabel: false, visualOnlyTokens: [], reason: null };
  }
  const voiceStems = new Set(contentStems(args.voiceoverLine));
  const visualStems = new Set([
    ...contentStems(
      typeof args.visualDescription === 'string' ? args.visualDescription : '',
    ),
    ...(Array.isArray(args.concreteNouns) ? args.concreteNouns.slice(0, 20) : [])
      .filter((n): n is string => typeof n === 'string' && n.length <= 80)
      .flatMap((n) => contentStems(n)),
  ]);
  const visualOnly = captionContent.filter((t) => visualStems.has(t) && !voiceStems.has(t));
  const absentFromSpeech = captionContent.filter((t) => !voiceStems.has(t) && !/^-?\d/.test(t));
  const hasVisualMeta = visualStems.size > 0;
  if (hasVisualMeta && visualOnly.length >= Math.ceil(captionContent.length / 2) && visualOnly.length > 0) {
    return {
      isObjectLabel: true,
      visualOnlyTokens: visualOnly,
      reason: `caption tokens (${visualOnly.join(', ')}) come from the image, not the spoken line`,
    };
  }
  const nounListShape = /[·•|/]/.test(args.caption) || captionContent.length <= 2;
  const fragment = assessCaptionFragment(args.caption);
  if (
    !hasVisualMeta &&
    nounListShape &&
    !fragment.complete &&
    absentFromSpeech.length === captionContent.length &&
    contentStems(args.voiceoverLine).length >= 3
  ) {
    return {
      isObjectLabel: true,
      visualOnlyTokens: absentFromSpeech,
      reason: 'verb-less noun label with no token from the spoken line — labels the picture, not the point',
    };
  }
  return { isObjectLabel: false, visualOnlyTokens: visualOnly, reason: null };
}

/* ------------------------------------------------------------------ */
/* Placeholder / truncation                                            */
/* ------------------------------------------------------------------ */

const PLACEHOLDER_RE =
  /\[\s*(your|insert|add|placeholder|tbd|xxx)[^\]]*\]|lorem ipsum|\byour (hook|caption|text|number|amount) here\b|\bplaceholder\b|\bTODO\b/i;

export function isPlaceholderCaption(caption: string): boolean {
  return PLACEHOLDER_RE.test(caption || '');
}

/**
 * Mid-word truncation: the caption's last word is a strict prefix of a
 * longer spoken word and is not itself a spoken/complete word
 * ("retur" for "returns", "MAN" for "management").
 */
export function truncatedCaptionWord(caption: string, voiceoverLine: string): string | null {
  if (captionUnsafeText(caption) || captionUnsafeText(voiceoverLine)) return null;
  const captionWords = captionTokens(caption);
  const voiceWords = captionTokens(voiceoverLine);
  if (captionWords.length === 0 || voiceWords.length === 0) return null;
  const last = captionWords[captionWords.length - 1];
  if (last.length < 3 || /^-?\d/.test(last)) return null;
  if (voiceWords.includes(last)) return null;
  const longer = voiceWords.find((w) => w.length >= last.length + 2 && w.startsWith(last));
  return longer ? last : null;
}

/**
 * Meaning truncation (20 Dec 2026 panel, fitness sound-off 3): the
 * caption is a contiguous slice of the spoken line that drops the
 * final content word(s) completing the phrase — "Stop the knee"
 * for "Stop the knee cave.", "Stop blaming tight" for "Stop
 * blaming tight hips." Every word is whole and the fragment guard
 * reads it complete, so mid-word checks never caught it; sound-off
 * viewers get a phrase whose object was cut away.
 *
 * Narrow by design so legitimate compression stays legal: only a
 * dropped suffix of 1-2 content words (the completing object /
 * compound noun), or a caption ending on a dangling modifier whose
 * noun was dropped, counts. A paraphrase (not a contiguous slice),
 * a caption reaching the line's end, and a dropped adjunct
 * ("...hips for squats" -> "...hips") are not truncation. Returns
 * the dropped suffix text, or null.
 */
const TRUNCATION_ADJUNCT_START = new Set([
  'for', 'in', 'on', 'at', 'with', 'while', 'when', 'because',
  'before', 'after', 'during', 'without', 'by', 'from', 'and',
  'but', 'so', 'then', 'today', 'now', 'daily', 'again', 'too',
  'instead', 'together', 'alone', 'first', 'last',
]);
const TRUNCATION_DANGLING_END = new Set([
  'the', 'a', 'an', 'your', 'my', 'his', 'her', 'their', 'our',
  'this', 'that', 'every', 'each', 'more', 'most', 'tight',
  'idle', 'sloppy', 'useless', 'silent', 'hidden',
]);
const TRUNCATION_STOP = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for',
  'with', 'your', 'you', 'it', 'is', 'are', 'was', 'were',
]);

export function captionTruncatesSpokenMeaning(
  caption: string,
  voiceoverLine: string,
): string | null {
  if (typeof caption !== 'string' || typeof voiceoverLine !== 'string') return null;
  if (captionUnsafeText(caption) || captionUnsafeText(voiceoverLine)) return null;
  // Adjunct/dangling word lists are English-only: a non-Latin
  // caption dropping a time adjunct ("...हर महीने") is unmeasured
  // here, never mislabelled truncated (same rule as the fragment
  // assessor).
  if (/[^\u0000-\u024f\u20b9]/.test(caption) || /[^\u0000-\u024f\u20b9]/.test(voiceoverLine)) return null;
  // Strip a leading list index ("2. Stop the knee") before matching.
  const capWords = captionTokens(caption.replace(/^\s*\d+\s*[.)]\s*/, ''));
  const voiceWords = captionTokens(voiceoverLine);
  if (capWords.length < 2 || voiceWords.length <= capWords.length) return null;
  // Find the caption as a contiguous slice of the spoken line.
  let start = -1;
  for (let i = 0; i + capWords.length <= voiceWords.length; i++) {
    if (capWords.every((w, j) => voiceWords[i + j] === w)) { start = i; break; }
  }
  if (start < 0) return null;
  const suffix = voiceWords.slice(start + capWords.length);
  if (suffix.length === 0) return null;
  const suffixContent = suffix.filter((w) => !TRUNCATION_STOP.has(w));
  if (suffixContent.length === 0) return null;
  const lastCap = capWords[capWords.length - 1];
  const danglingEnd = TRUNCATION_DANGLING_END.has(lastCap);
  if (TRUNCATION_ADJUNCT_START.has(suffix[0]) && !danglingEnd) return null;
  // A lone trailing adverb ("...loses value monthly") is an
  // adjunct, not the completing object.
  if (!danglingEnd && suffix.length === 1 && /ly$/.test(suffix[0])) return null;
  // Dropped completing object: 1-2 trailing content words, no verb
  // or preposition starting a new clause/adjunct.
  const shortObjectDrop = suffix.length <= 2
    && suffixContent.length >= 1
    && !suffix.some((w) => TRUNCATION_ADJUNCT_START.has(w));
  if (shortObjectDrop || (danglingEnd && !TRUNCATION_ADJUNCT_START.has(suffix[0]))) {
    return suffix.join(' ');
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Derive a caption from speech (never from visuals)                   */
/* ------------------------------------------------------------------ */

export interface DerivedCaption {
  caption: string;
  /** The one emphasised element (figure/term/verdict word), if present. */
  emphasis: string | null;
  source: 'spoken_line';
  alignmentScore: number;
}

const VERBISH =
  /\b(is|are|was|were|has|have|will|would|can|could|should|must|ate|rose|fell|lost|won|paid|kept|took|made|left|grew|bought|sold|spent|earned|saved|died|broke)\b|\b(stop|keep|lose|pay|cost|eat|grow|shrink|rise|fall|raise|charge|take|give|make|leave|hold|wait|check|move|quit|skip|avoid|start|buy|sell|earn|spend|save|follow|comment|share|watch|read|show|hide|break|fix|build|fail|win|beat|help|kill|steal|burn|melt|drain|leak|erode|trap|drop|climb|rot|lag|bite|cut|lock|count|add|double|halve|lower|bleed|crush|treat|use|think|trust|want|need|know|feel|look|turn|become|ignore|chase|copy|pick|choose|protect|profit|fund|cover|spread|reduce|track|compound|means|follow|open|close|mix|pour|heat|stir|fold|press|lift|hold)(s|es|ed|ing)?\b/i;

/**
 * Compression of the spoken line under the grammar's word budget: the
 * window carrying the number/verb, verified complete and aligned.
 * Returns null for title-only grammar or when no complete aligned
 * window exists — never falls back to visual/object words.
 */
export function deriveCaptionFromSpeech(
  voiceoverLine: string,
  grammar: CaptionGrammar,
): DerivedCaption | null {
  // Batch 102: getter-safe — a throwing grammar getter derives
  // nothing, never throws echoing.
  try {
    return deriveCaptionFromSpeechInner(voiceoverLine, grammar);
  } catch {
    return null;
  }
}

function deriveCaptionFromSpeechInner(
  voiceoverLine: string,
  grammar: CaptionGrammar,
): DerivedCaption | null {
  // Forged/corrupt grammar budgets and sensitive/invisible speech
  // derive nothing — never a caption from untrusted floors or a
  // phone number riding the spoken line.
  if (!isCanonicalCaptionGrammar(grammar)) return null;
  if (
    typeof voiceoverLine !== 'string' ||
    voiceoverLine.length > 500 ||
    CAPTION_INVISIBLE_RE.test(voiceoverLine) ||
    captionUnsafeText(voiceoverLine)
  ) {
    return null;
  }
  if (grammar.source === 'title_only') return null;
  const text = voiceoverLine.trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  const ws = text.split(/\s+/).filter(Boolean);
  if (ws.length < 3) return null;
  const numIdx = ws.findIndex(
    (w) => /\d/.test(normalizeCaptionDigits(w)) || w.toLowerCase() in NUMBER_WORDS,
  );
  const verbIdx = ws.findIndex((w) => VERBISH.test(w));
  const anchor = numIdx >= 0 ? numIdx : verbIdx;
  if (anchor < 0) return null;
  let best: { caption: string; score: number } | null = null;
  for (let size = 3; size <= Math.min(grammar.maxWords, ws.length); size++) {
    for (let start = Math.max(0, anchor - size + 1); start <= Math.min(anchor, ws.length - size); start++) {
      const caption = ws.slice(start, start + size).join(' ').replace(/[,;:]+$/, '');
      if (caption.toLowerCase() === text.toLowerCase() && ws.length > grammar.maxWords) continue;
      if (!assessCaptionFragment(caption).complete) continue;
      // 20 Dec panel: a window dropping the completing object
      // ("Stop the knee" / cave) is meaning-truncated, never a
      // repair. No non-truncating window = null (block disclosed
      // upstream), never a cut phrase.
      if (captionTruncatesSpokenMeaning(caption, voiceoverLine)) continue;
      const alignment = captionAlignment(caption, voiceoverLine);
      if (alignment.score < Math.max(grammar.minAlignment, 0.6)) continue;
      let score = alignment.score * 10 - Math.abs(size - 5);
      if (numIdx >= start && numIdx < start + size) score += 5;
      if (VERBISH.test(caption)) score += 3;
      if (!best || score > best.score) best = { caption, score };
    }
  }
  if (!best) return null;
  const figure = normalizeCaptionDigits(best.caption).match(/(?:₹|\$)?\s?\d[\d,]*(?:\.\d+)?\s?(?:%|lakh|crore|thousand|rupees?|months?|years?)?/i)?.[0]?.trim();
  return {
    caption: best.caption,
    emphasis: grammar.emphasis === 'key_figure' && figure ? figure : null,
    source: 'spoken_line',
    alignmentScore: captionAlignment(best.caption, voiceoverLine).score,
  };
}

/* ------------------------------------------------------------------ */
/* Caption audit gate                                                  */
/* ------------------------------------------------------------------ */

export interface CaptionGateInput {
  caption: string;
  voiceoverLine: string;
  visualDescription?: string;
  concreteNouns?: string[];
  /** Seconds the caption is on screen. */
  durationSec?: number;
  grammar: CaptionGrammar;
  /** Frame safe-zone line budget override (chars/line from layout). */
  maxCharsPerLine?: number;
}

export interface CaptionGateResult {
  passed: boolean;
  blocking: string[];
  warnings: string[];
  alignmentScore: number;
  charsPerSec: number | null;
  objectLabel: boolean;
  soundOffComprehensible: boolean;
}

/**
 * Pre-approval caption gate: alignment, object labels, placeholder,
 * truncation, safe-zone fit, reading speed, sound-off comprehension.
 * Blocking = must not ship as-is; warnings = ship only disclosed.
 */
export function auditCaptionGate(input: CaptionGateInput): CaptionGateResult {
  // Batch 102: getter-safe — a throwing gate-input getter
  // blocks generic (the null-input verdict), never throws
  // echoing and never passes.
  try {
    return auditCaptionGateInner(input);
  } catch {
    return auditCaptionGateInner(null as never);
  }
}

function auditCaptionGateInner(input: CaptionGateInput): CaptionGateResult {
  // Null/corrupt input degrades to a blocked, unmeasured gate.
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      passed: false,
      blocking: ['caption gate input missing/corrupt — caption unmeasured, never passed'],
      warnings: [],
      alignmentScore: 0,
      charsPerSec: null,
      objectLabel: false,
      soundOffComprehensible: false,
    };
  }
  const blocking: string[] = [];
  const warnings: string[] = [];
  const caption = typeof input.caption === 'string' ? input.caption.trim() : '';
  const voiceoverLine =
    typeof input.voiceoverLine === 'string' ? input.voiceoverLine : '';
  if (typeof input.caption !== 'string' || typeof input.voiceoverLine !== 'string') {
    blocking.push('caption/voiceoverLine missing or not text — caption gate unmeasured');
  }
  // Canonical grammar only: a forged object (zeroed floors, widened
  // budgets, title_only source) blocks and is judged against the
  // canonical entry for its type, never its own budgets.
  const grammarType =
    input.grammar && typeof input.grammar === 'object' &&
    typeof (input.grammar as CaptionGrammar).type === 'string' &&
    (input.grammar as CaptionGrammar).type in CAPTION_GRAMMARS
      ? (input.grammar as CaptionGrammar).type
      : null;
  if (!isCanonicalCaptionGrammar(input.grammar)) {
    blocking.push(
      'grammar object is missing/unknown or differs from the canonical CAPTION_GRAMMARS entry — forged budgets/floors never pass a caption',
    );
  }
  const grammar = grammarType
    ? CAPTION_GRAMMARS[grammarType]
    : CAPTION_GRAMMARS.talking_head_finance;
  // Sensitive/invisible/placeholder/oversize text blocks outright and
  // is never echoed in a message (a phone caption aligned with the
  // voice line previously passed and rode the gate output raw).
  const visualText =
    typeof input.visualDescription === 'string' ? input.visualDescription : '';
  const concrete = Array.isArray(input.concreteNouns) ? input.concreteNouns : [];
  const unsafeText =
    caption.length > 500 || voiceoverLine.length > 500 || visualText.length > 500 ||
    concrete.length > 20 ||
    concrete.some((n) => typeof n !== 'string' || n.length > 80) ||
    (input.visualDescription !== undefined &&
      typeof input.visualDescription !== 'string') ||
    CAPTION_INVISIBLE_RE.test(caption) ||
    CAPTION_INVISIBLE_RE.test(voiceoverLine) ||
    CAPTION_INVISIBLE_RE.test(visualText) ||
    captionUnsafeText(caption) ||
    captionUnsafeText(voiceoverLine) ||
    captionUnsafeText(visualText) ||
    concrete.some((n) => typeof n === 'string' && captionUnsafeText(n)) ||
    isPlaceholderCaption(voiceoverLine);
  if (unsafeText) {
    return {
      passed: false,
      blocking: [
        ...blocking,
        'caption/voice/visual text is sensitive, invisible/bidi, placeholder, or oversize — withheld without echo; redact and re-audit',
      ],
      warnings,
      alignmentScore: 0,
      charsPerSec: null,
      objectLabel: false,
      soundOffComprehensible: false,
    };
  }
  const alignment = captionAlignment(caption, voiceoverLine);
  const object = detectObjectLabelCaption({ ...input, caption, voiceoverLine });
  const words = caption.split(/\s+/).filter(Boolean);
  // Missing duration blocks: reading speed was previously
  // passed-by-absence with charsPerSec:null. A supplied corrupt or
  // over-60s duration is likewise unmeasured, never 0 chars/sec.
  const duration =
    typeof input.durationSec === 'number' &&
    Number.isFinite(input.durationSec) &&
    input.durationSec > 0 &&
    input.durationSec <= 60
      ? input.durationSec
      : null;
  const charsPerSec = duration ? caption.length / duration : null;
  if (caption && duration === null) {
    blocking.push(
      input.durationSec === undefined
        ? 'caption durationSec missing — reading speed unmeasured, never passed-by-absence'
        : `caption duration ${String(input.durationSec)}s is not finite/positive/within 60s — reading speed is unmeasured, not 0 chars/sec`,
    );
  }
  // Safe-zone line budget is finite-bounded: Infinity previously
  // disabled the wrap check entirely.
  let maxCharsPerLine = grammar.maxCharsPerLine;
  if (input.maxCharsPerLine !== undefined) {
    if (
      Number.isInteger(input.maxCharsPerLine) &&
      input.maxCharsPerLine >= 8 &&
      input.maxCharsPerLine <= 60
    ) {
      maxCharsPerLine = input.maxCharsPerLine;
    } else {
      blocking.push(
        `maxCharsPerLine ${String(input.maxCharsPerLine)} is not an integer in 8..60 — safe-zone wrap judged at the canonical ${grammar.maxCharsPerLine} chars/line`,
      );
    }
  }

  if (!caption) {
    if (grammar.source !== 'title_only') blocking.push('empty caption: sound-off viewers get nothing');
  } else {
    if (isPlaceholderCaption(caption)) {
      blocking.push(`placeholder caption text "${caption}" must be filled or removed before approval`);
    }
    // A short separator-free title in title-only grammar ("Kasol")
    // is a place/chapter title, not an object label, unless its
    // tokens trace to the visual description (then it labels the
    // picture and still blocks).
    const titleExempt =
      grammar.source === 'title_only' &&
      !/[·•|/]/.test(caption) &&
      words.length <= 3 &&
      // Only the no-visual-metadata verb-less read is exempt; a
      // caption traced to the image still blocks.
      (object.reason?.startsWith('verb-less') ?? false);
    if (object.isObjectLabel && !titleExempt) {
      blocking.push(`object-label caption "${caption}": ${object.reason}; captions come from the spoken line, never image elements`);
    }
    // Batch 22B: title-only (travel_cinematic) exempted noun-label
    // captions entirely — alignment and sound-off completeness are
    // skipped for titles, so "river · dorm · cafes" passed untouched
    // (batch-20 verified). A separator noun list is a label list in
    // EVERY grammar (allowObjectLabels is false everywhere): block it
    // when most of its tokens are absent from the spoken line. A real
    // title whose words are spoken ("Kasol · 2 days · guide" over
    // that line) keeps passing; a place title without separators is
    // untouched.
    if (
      grammar.source === 'title_only' &&
      /[·•|/]/.test(caption) &&
      contentStems(caption).length >= 2 &&
      alignment.score < 0.5 &&
      !object.isObjectLabel
    ) {
      blocking.push(
        `noun-label caption "${caption}" in title-only grammar: separator label list with alignment ${alignment.score.toFixed(2)} to the spoken line — a title names the place/chapter, it does not label scene objects`
      );
    }
    const truncated = truncatedCaptionWord(caption, voiceoverLine);
    if (truncated) {
      blocking.push(`truncated caption "${caption}": "${truncated}" is cut mid-word from the spoken line`);
    }
    if (/(\.\.\.|…)$/.test(caption)) {
      blocking.push(`truncated caption "${caption}" ends with an ellipsis cut`);
    }
    // 20 Dec panel: whole-word meaning truncation ("Stop the
    // knee" dropping "cave") blocks exactly like a mid-word cut.
    const droppedMeaning = captionTruncatesSpokenMeaning(caption, voiceoverLine);
    if (droppedMeaning) {
      blocking.push(
        `truncated caption "${caption}": drops the completing word(s) "${droppedMeaning}" from the spoken line — carry the complete phrase sound-off or split it across cues disclosed`,
      );
    }
    // Alignment: zero overlap with a real spoken line is a mismatch in
    // every grammar except title-only; below the grammar floor warns.
    const voiceContent = contentStems(voiceoverLine).length;
    if (grammar.source !== 'title_only' && voiceContent >= 3) {
      if (alignment.score === 0 && !alignment.sharedNumber) {
        blocking.push(
          `caption-speech alignment 0: "${caption}" shares no content token with the spoken line "${voiceoverLine.trim()}"`,
        );
      } else if (alignment.score < grammar.minAlignment) {
        warnings.push(
          `caption-speech alignment ${alignment.score.toFixed(2)} below ${grammar.type} floor ${grammar.minAlignment} (unmatched: ${alignment.unmatchedTokens.join(', ') || 'none'})`,
        );
      }
    }
    // Safe-zone fit: wrapped line count at the grammar/layout budget.
    const maxChars = maxCharsPerLine;
    const lines = wrapLineCount(caption, maxChars);
    if (lines > grammar.maxLines) {
      blocking.push(
        `safe-zone overflow: "${caption}" wraps to ${lines} lines at ${maxChars} chars/line, over the ${grammar.type} budget of ${grammar.maxLines}`,
      );
    }
    if (words.length > grammar.maxWords + 4) {
      warnings.push(`caption is ${words.length} words, over the ${grammar.type} budget of ${grammar.maxWords}`);
    }
    // Reading speed.
    if (charsPerSec !== null && charsPerSec > grammar.maxCharsPerSec) {
      const msg = `reading speed ${charsPerSec.toFixed(1)} chars/sec over the ${grammar.maxCharsPerSec} ceiling for ${duration!.toFixed(1)}s on screen`;
      if (charsPerSec > grammar.maxCharsPerSec * 1.4) blocking.push(msg);
      else warnings.push(msg);
    }
    // Sound-off comprehension: complete phrase with verb/verdict/number.
    const fragment = assessCaptionFragment(caption);
    if (!fragment.complete && grammar.source !== 'title_only') {
      blocking.push(`not comprehensible sound-off: ${fragment.reasons.join('; ')}`);
    }
  }

  return {
    passed: blocking.length === 0,
    blocking,
    warnings,
    alignmentScore: alignment.score,
    charsPerSec,
    objectLabel: object.isObjectLabel,
    soundOffComprehensible: caption ? assessCaptionFragment(caption).complete : grammar.source === 'title_only',
  };
}

function wrapLineCount(text: string, maxChars: number): number {
  const max = Number.isFinite(maxChars)
    ? Math.min(60, Math.max(8, Math.floor(maxChars)))
    : 25;
  let lines = 1;
  let lineLen = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const chunks = Math.max(1, Math.ceil(word.length / max));
    if (chunks > 1) {
      lines += chunks - 1 + (lineLen > 0 ? 1 : 0);
      lineLen = word.length % max || max;
    } else if (lineLen === 0) {
      lineLen = word.length;
    } else if (lineLen + 1 + word.length <= max) {
      lineLen += 1 + word.length;
    } else {
      lines += 1;
      lineLen = word.length;
    }
  }
  return lines;
}

export const CAPTION_GRAMMAR_PROMPT_BLOCK = [
  'CAPTION GRAMMAR — CAPTIONS COME FROM SPEECH, NEVER FROM THE IMAGE:',
  '- Every onScreenCaption is a compression of that scene\'s spoken line (its sharpest phrase, figure, verdict, step or term). Never name objects visible in the footage ("notebook", "pen", "desk") — the picture already shows them; the caption carries what is said.',
  '- Talking-head/finance: synced phrase captions, emphasise the key figure only. List/verdict: item + verdict phrase. Tutorial/demo: step action in the spoken words. Comedy: minimal, punchline lands on the hit, never early. Travel/cinematic: title only, clean frame otherwise. Education: term + definition synced to speech.',
  '- A caption sharing no content word with its spoken line, a placeholder, or a mid-word cut is a defect: rewrite from the spoken line.',
].join('\n');
