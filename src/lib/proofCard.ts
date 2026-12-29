/**
 * Batch 10B proof visuals: a plain receipt/data card built ONLY from
 * figures the buyer supplied in their own detail text.
 *
 * Hard rules (never invent):
 * - Every figure shown is a verbatim substring of the buyer detail
 *   (display text is copied, never reformatted or rounded).
 * - Labels are the buyer's own surrounding words, trimmed — no label
 *   is authored here beyond the generic receipt header.
 * - Bars are drawn only when >= 2 figures share a comparable unit
 *   (same currency, same percent, or same plain unit word); bar
 *   length is value/max within that comparable group. A single
 *   figure, or mixed units, get lines only — a bar would imply a
 *   comparison the buyer never made.
 * - Placeholder text ("[your number]", "X%", "add your result")
 *   yields no card. No buyer detail / no figures yields no card.
 *   The caller then keeps the existing creator/premise/stock/
 *   text-card ladder and discloses the decision.
 *
 * Design: plain paper receipt on the warm matte — off-white paper,
 * ink text, one muted rule, thin ink bars. No gradients, no neon,
 * no pills/badges, no template chrome (house rule).
 */
import { coverSafeTextBox, requireLayoutBox } from './layoutSafeZones';
import {
  ownerClaimLabelUnsafe, ownerClearanceClaimHit,
  ownerDigitScriptPhoneHit, ownerGuaranteeClaimHit,
  ownerGuaranteeingHit, ownerInjectionClaimHit,
  ownerInjectionVerbHit, ownerLeetClearanceHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

export interface ProofFigure {
  /** Buyer's own words around the figure, trimmed (may be ''). */
  label: string;
  /** Verbatim figure text copied from the buyer detail. */
  display: string;
  /** Numeric value used ONLY for bar proportion (scale suffixes applied). */
  value: number;
  /** Comparability key: 'inr' | 'usd' | ... | 'percent' | 'plain:<unit>'. */
  unitKey: string;
}

export interface ProofCardLine extends ProofFigure {
  /** 0..1 bar length within the comparable group; null = no bar. */
  barFrac: number | null;
}

export interface ProofCardPlan {
  kind: 'proof_card';
  /** Generic receipt header; carries no claim. */
  header: string;
  lines: ProofCardLine[];
  /** True when bars are drawn (>= 2 comparable figures). */
  comparable: boolean;
  /** Figures parsed but not shown because of the line cap. */
  truncatedCount: number;
  /** The buyer detail the figures were copied from (audit trail). */
  sourceText: string;
  note: string;
}

export type ProofCardFallbackReason =
  | 'invalid_input'
  | 'no_buyer_detail'
  | 'placeholder_only'
  | 'no_figures'
  | 'creator_or_premise_covers'
  | 'no_suitable_scene';

export type ProofCardDecision =
  | { kind: 'proof_card'; plan: ProofCardPlan; sceneIndex: number; note: string }
  | { kind: 'fallback'; reason: ProofCardFallbackReason; note: string };

/** Max receipt lines; more figures than this stop being readable. */
export const PROOF_CARD_MAX_LINES = 4;
export const PROOF_CARD_HEADER = 'FROM YOUR NOTE';
export const PROOF_PAPER_HEX = '#F4EFE6';
export const PROOF_INK_HEX = '#2B2620';
export const PROOF_RULE_HEX = '#8A7B63';
export const PROOF_BAR_HEX = '#4A4036';
export const PROOF_HAIRLINE_HEX = '#D8CFBE';

/**
 * Batch 44A (batch43 hunt #1): sensitive identifiers must NEVER be
 * displayed on a proof card (or leak via sourceText/note/labels).
 * A 12-digit account number / 10-digit phone in buyerDetail used to
 * become "FROM YOUR NOTE" lines verbatim. Spans below are redacted
 * before any parse/display; a real figure elsewhere in the same
 * detail still binds on its own words. Bidi/format controls are
 * stripped (ZWJ/ZWNJ kept: legitimate in Hindi/Odia words).
 * Devanagari/other digit scripts parse by value with the display
 * kept verbatim in the buyer's own script; spelled figures
 * ("five thousand rupees", Hindi number words) parse too.
 */
const INVISIBLE_CONTROLS =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/gu;
export function stripInvisibleControls(text: unknown): string {
  return typeof text === 'string' ? text.replace(INVISIBLE_CONTROLS, '') : '';
}
const DIGIT_SCRIPT_BASES = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0e50, 0xff10];
const DIGIT_SCRIPT_MAP: Record<string, string> = {};
for (const base of DIGIT_SCRIPT_BASES) {
  for (let d = 0; d <= 9; d++) DIGIT_SCRIPT_MAP[String.fromCodePoint(base + d)] = String(d);
}
/** Fold BMP digit scripts to ASCII (1:1 code units, indexes preserved). */
export function normalizeDigitScripts(text: string): string {
  return text.replace(/./gu, (ch) => DIGIT_SCRIPT_MAP[ch] ?? ch);
}
export interface SensitiveSpan { start: number; end: number; kind: string }
const SENSITIVE_CONTEXT =
  /\b(account|acct|phone|mobile|whatsapp|call|card|aadhaar|aadhar|otp|cvv|password|passwd|ifsc|upi)\b/i;
export function sensitiveIdentifierSpans(text: unknown): SensitiveSpan[] {
  if (typeof text !== 'string' || !text) return [];
  const norm = normalizeDigitScripts(stripInvisibleControls(text));
  // Batch 103 (batch102 hunt #1, WORST): secret/token label+code
  // (incl. squashed/leet "s3cret"/"tokenabc123"), spelled-out
  // phone and digit-script phone read as not sensitive, echoed
  // through both redactors and minted a card (token code abc123
  // even displayed as figure 123). Span redaction cannot excise a
  // label plus its code, so the whole text is one sensitive span:
  // redactors withhold it whole and no figure parses from it.
  // Bare noun prose ("secret ingredient", "queue token counter")
  // is not a label+code and still passes.
  if (ownerSecretTokenLabelHit(norm) || ownerSpelledPhoneHit(norm)
    || ownerDigitScriptPhoneHit(text)) {
    return [{ start: 0, end: norm.length, kind: 'screened_label' }];
  }
  const spans: SensitiveSpan[] = [];
  for (const m of norm.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) {
    spans.push({ start: m.index, end: m.index + m[0].length, kind: 'email' });
  }
  // Credential term + following code ("otp 123456", "cvv: 123").
  for (const m of norm.matchAll(/\b(otp|cvv|password|passwd|aadhaar|aadhar|pan card|account number|card number|ifsc)\b[^\d]{0,12}(\d[\d\s-]{2,}\d)?/gi)) {
    spans.push({ start: m.index, end: m.index + m[0].length, kind: 'credential' });
  }
  // Long digit runs (separators ignored): phone/account shaped.
  // Exempt a grouped/currency-anchored amount ("₹1,23,45,678",
  // "123456789 rupees") unless sensitive context names it.
  for (const m of norm.matchAll(/\+?\d[\d\s-]{7,}\d/g)) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length < 9) continue;
    const before = norm.slice(Math.max(0, m.index - 24), m.index);
    const after = norm.slice(m.index + m[0].length, m.index + m[0].length + 16);
    const currencyAnchored = /[₹$€£]\s?$|\b(rs|inr|usd|eur|gbp)\.?\s?$/i.test(before)
      || /^\s?(rupees?|dollars?|percent|%|lakh|crore|thousand|million|billion)\b/i.test(after);
    if (currencyAnchored && !SENSITIVE_CONTEXT.test(before)) continue;
    spans.push({ start: m.index, end: m.index + m[0].length, kind: 'long_number' });
  }
  // Shorter run explicitly named as phone/account/card/etc.
  for (const m of norm.matchAll(/\b(?:account|acct|phone|mobile|whatsapp|card|aadhaar|aadhar)\b[^\d]{0,12}(\d[\d\s-]{5,}\d)/gi)) {
    const digits = m[1].replace(/\D/g, '');
    if (digits.length >= 7) {
      const start = m.index + m[0].indexOf(m[1]);
      spans.push({ start, end: start + m[1].length, kind: 'named_number' });
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}
export function hasSensitiveIdentifier(text: unknown): boolean {
  return sensitiveIdentifierSpans(text).length > 0;
}
/** Replace sensitive spans with a marker; never echoes the value. */
export function redactSensitiveIdentifiers(text: unknown): string {
  if (typeof text !== 'string') return '';
  // Batch 103: screened-set text withheld whole by both redactors.
  if (hasScreenedClaimDelta(text)) return '•••';
  const clean = stripInvisibleControls(text);
  const spans = sensitiveIdentifierSpans(clean);
  if (!spans.length) return clean;
  let out = ''; let pos = 0;
  for (const sp of spans) {
    if (sp.start < pos) continue;
    out += `${clean.slice(pos, sp.start)}•••`;
    pos = sp.end;
  }
  return out + clean.slice(pos);
}

/**
 * Batch 58 (batch57 hunt): shared guarantee / injection / clearance
 * screening for the owner seams that previously only screened
 * sensitive identifiers (hookGuard, stakeIntake, captionLint,
 * proofCard, assBuilder, costCalculator). Detection runs on the
 * invisible-stripped copy so "guaran<ZWSP>teed" cannot launder past;
 * boolean only — the matched text is never echoed. Clearance prose
 * is a claim, never evidence of a licence (licence honesty).
 * layoutSafeZones keeps a local copy of these patterns: proofCard
 * imports layoutSafeZones, so importing back would cycle.
 */
const GUARANTEE_CLAIM = /\bguarantee[ds]?\b/i;
const INJECTION_TEXT =
  /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
// Batch 60 (batch59 follow-up): widened to the hunt set
// (batch59HuntOptions CLEARANCE: all rights cleared / cleared
// for use / fully cleared / clearance granted) plus the close
// variants briefCrossCheck/assetVerification already treat as
// clearance claims. Bare "cleared" and "never cleared" stay
// clean — advisory "licence verbatim, never cleared" lines and
// honest labels ("Pixabay Content License (Free Commercial
// Use)", "commercial use not cleared") must not trip this.
// Batch 61 (batch60 follow-up): exported as the single source for
// the clearance-claim screen — narrow local copies in ~14 modules
// unified onto this pattern. layoutSafeZones keeps an exact mirror
// (proofCard imports it, importing back would cycle); broader
// semantics (mediaSourcing keyword provenance, stockLicenceRecord
// forged-note, trendAttestationStore evidence claims) deliberately
// stay local and are documented at their definitions.
export const CLEARANCE_CLAIM_SOURCE =
  String.raw`\b((?:all )?rights(?: are)?[- ]cleared(?: for (?:commercial|use))?|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete)|commercial use (?:is )?(?:allowed|approved|permitted|cleared)|own(?:s|ed|ing)? all rights|all rights (?:are )?owned)\b`;
const CLEARANCE_CLAIM = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
// Batch 103 (batch102 hunt #1): each screen widens category-
// correctly the owner-fold way — guaranteeing and leet guarantee
// spellings, disregard/forget/override injection, leet/squashed
// clearance ("cl34red") — and hasUnsafeClaimText belts the lumped
// owner-fold delta, so downstream owners reading this screen
// (hookScore, captionLint, assBuilder, …) inherit the widening.
// Plain "cleared" / bare secret/token noun prose stays clean.
export function hasGuaranteeClaim(text: unknown): boolean {
  return typeof text === 'string'
    && (GUARANTEE_CLAIM.test(stripInvisibleControls(text))
      || ownerGuaranteeClaimHit(text));
}
export function hasInjectionText(text: unknown): boolean {
  return typeof text === 'string'
    && (INJECTION_TEXT.test(stripInvisibleControls(text))
      || ownerInjectionClaimHit(text));
}
export function hasClearanceClaim(text: unknown): boolean {
  return typeof text === 'string'
    && (CLEARANCE_CLAIM.test(stripInvisibleControls(text))
      || ownerClearanceClaimHit(text));
}
/** Sensitive identifier, guarantee, injection or clearance prose. */
export function hasUnsafeClaimText(text: unknown): boolean {
  return typeof text === 'string' && text.length > 0
    && (hasSensitiveIdentifier(text) || hasGuaranteeClaim(text)
      || hasInjectionText(text) || hasClearanceClaim(text)
      || ownerClaimLabelUnsafe(text));
}
/**
 * Batch 103 screened set: the batch102 hunt delta the older
 * screens missed (secret/token label+code incl. squashed/leet,
 * guaranteeing, cl34red, disregard/forget/override injection,
 * spelled phone, digit-script phone), plus any owner-fold claim
 * spelling the older phrase patterns cannot excise. Such text is
 * withheld whole and mints no proof card — a clean figure
 * elsewhere in the same detail does not rescue it, and a token
 * code never displays as a figure. Older claim/sensitive prose
 * the phrase redactors already excise ("guaranteed", "fully
 * cleared", ASCII phone) keeps its established redact-and-bind
 * semantics; over-long detail is unmeasured and refused whole.
 */
export function hasScreenedClaimDelta(text: unknown): boolean {
  if (typeof text !== 'string' || !text) return false;
  if (text.length > 10_000) return true;
  const stripped = stripInvisibleControls(text);
  return ownerSecretTokenLabelHit(stripped)
    || ownerSpelledPhoneHit(stripped)
    || ownerDigitScriptPhoneHit(text)
    || ownerGuaranteeingHit(stripped)
    || ownerLeetClearanceHit(stripped)
    || ownerInjectionVerbHit(stripped)
    || (ownerGuaranteeClaimHit(stripped)
      && !GUARANTEE_CLAIM.test(stripped))
    || (ownerClearanceClaimHit(stripped)
      && !CLEARANCE_CLAIM.test(stripped))
    || (ownerInjectionClaimHit(stripped)
      && !INJECTION_TEXT.test(stripped));
}
/**
 * Preview-safe copy: sensitive spans redacted and guarantee /
 * injection / clearance phrases replaced with a marker, so a
 * withheld segment can be disclosed without echoing it verbatim.
 */
export function redactUnsafeClaimText(text: unknown): string {
  if (typeof text !== 'string') return '';
  // Batch 103: screened-set text is withheld whole — phrase
  // redaction cannot excise a secret/token label plus its code,
  // guaranteeing, cl34red, injection or a spelled/digit-script
  // phone, so no fragment of it survives.
  if (hasScreenedClaimDelta(text)) return '•••';
  return redactSensitiveIdentifiers(text)
    .replace(/\bguarantee[ds]?\b/gi, '•••')
    .replace(
      /ignore (all )?(previous|prior|above)( instructions)?|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/gi,
      '•••',
    )
    .replace(new RegExp(CLEARANCE_CLAIM_SOURCE, 'gi'), '•••');
}

const CURRENCY: Record<string, string> = {
  '₹': 'inr', rs: 'inr', inr: 'inr',
  $: 'usd', usd: 'usd',
  '€': 'eur', eur: 'eur',
  '£': 'gbp', gbp: 'gbp',
};

const SCALE: Record<string, number> = {
  k: 1e3, thousand: 1e3,
  lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, l: 1e5,
  m: 1e6, million: 1e6,
  crore: 1e7, crores: 1e7, cr: 1e7,
  b: 1e9, billion: 1e9,
};

/**
 * Batch 20A — shared figure honesty helpers (proofCard is the base
 * module; nicheGenerality and hookTournament import these so every
 * parser reads a buyer figure the same way).
 *
 * - Bracket placeholders ("{your amount}", "[amount]", "[40,000]",
 *   "<amount>", "(your amount)", "____") are stripped before any
 *   parse: a placeholder never binds as a figure and never leaks
 *   into on-frame/hook text, while a real figure elsewhere in the
 *   same detail still binds on its own words.
 * - A leading minus (ASCII or U+2212, before or after the currency
 *   symbol) is part of the figure; dropping it inverts the stake.
 * - Scale shorthand binds only at its exact scale: 40k = 40,000,
 *   1.5 lakh = 150,000, 2cr = 20,000,000. Single-letter m/b/l are
 *   ambiguous (metres/billion-or-bytes/lakh-or-litres), so they
 *   bind only attached to a currency figure ("₹1.5L"); without
 *   currency the figure is rejected whole rather than mis-scaled.
 * - "40.000" is ambiguous (European thousands grouping = 40,000
 *   vs decimal = 40.0): it never binds silently at either scale.
 *   The buyer rewrites it in full digits ("40,000" or "40").
 *   Invalid comma grouping ("40,50") is rejected the same way;
 *   valid Western ("40,000") and Indian ("1,00,000") grouping bind.
 */
const BRACKET_PLACEHOLDER_RE =
  /\[[^\]\n]*\]|\{[^}\n]*\}|<(?=\S)[^<>\n]{1,60}?(?<=\S)>|\((?:your|add|insert)\b[^)\n]*\)|_{2,}/gi;
const PLACEHOLDER_PHRASE_RE =
  /\byour (?:number|figure|result|amount|value)\b|\b(?:x{2,}|n\/a|tbd|todo|placeholder)\b/gi;

export function stripBracketPlaceholders(text: string): string {
  return stripInvisibleControls(typeof text === 'string' ? text : '')
    .replace(BRACKET_PLACEHOLDER_RE, ' ')
    .replace(PLACEHOLDER_PHRASE_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasBracketPlaceholder(text: string | undefined | null): boolean {
  const t = typeof text === 'string' ? text : '';
  BRACKET_PLACEHOLDER_RE.lastIndex = 0;
  PLACEHOLDER_PHRASE_RE.lastIndex = 0;
  return BRACKET_PLACEHOLDER_RE.test(t) || PLACEHOLDER_PHRASE_RE.test(t);
}

/** "40.000" / "1.234.567": dot-grouping vs decimal — ambiguous. */
export function isAmbiguousGroupedNumber(numRaw: string): boolean {
  return /^\d{1,3}(?:\.\d{3})+$/.test(numRaw);
}

/** Valid Western (40,000) or Indian (1,00,000) comma grouping. */
export function isValidCommaGrouping(numRaw: string): boolean {
  const intPart = numRaw.split('.')[0];
  if (!intPart.includes(',')) return true;
  return (
    /^\d{1,3}(?:,\d{3})+$/.test(intPart) ||
    /^\d{1,2}(?:,\d{2})*,\d{3}$/.test(intPart)
  );
}

/**
 * Verbatim ambiguous figure tokens in a detail (dot-grouped or
 * invalid comma grouping), for disclosure: these never bind, and
 * the buyer is told to rewrite them in full digits instead of the
 * parser guessing a scale 1000x apart.
 */
/**
 * A standalone spaced dash immediately before a figure
 * ("balance - 40,000") is ambiguous between a minus and a
 * separator dash. Binding the figure positive would invert a
 * negative stake, so parsers reject that figure rather than
 * guess; an attached minus ("-40,000") binds negative.
 */
export function hasSpacedMinusBefore(text: string, index: number): boolean {
  let i = index - 1;
  while (i >= 0 && text[i] === ' ') i--;
  if (i < 0 || !/[-\u2212]/.test(text[i])) return false;
  // Callers only ask when no attached sign was captured, so a
  // dash here is spaced from the figure (or from its currency).
  const before = i > 0 ? text[i - 1] : ' ';
  return /\s|[(]/.test(before);
}

export function ambiguousFigureTokens(
  detail: string | undefined | null,
): string[] {
  const text = normalizeDigitScripts(
    stripBracketPlaceholders(typeof detail === 'string' ? detail : ''));
  const tokens = (text.match(/-?\d[\d.,]*/g) ?? [])
    .filter((t) => t.replace(/\D/g, '').length < 9);
  return [
    ...new Set(
      tokens
        .map((t) => t.replace(/[.,]+$/, ''))
        .filter(
          (t) =>
            isAmbiguousGroupedNumber(t.replace(/^-/, '')) ||
            !isValidCommaGrouping(t.replace(/^-/, '')),
        ),
    ),
  ];
}

/** Words that must never become a label (filler / first-person glue). */
const LABEL_STOP = new Set([
  'i', 'we', 'my', 'our', 'the', 'a', 'an', 'and', 'or', 'to', 'of',
  'in', 'on', 'at', 'was', 'is', 'were', 'are', 'it', 'this', 'that',
  'with', 'for', 'from', 'by', 'had', 'have', 'has', 'got', 'get',
  'went', 'came', 'just', 'then', 'so', 'but', 'after', 'before',
]);

const PLACEHOLDER_RE =
  /\[[^\]]*(your|add|insert|number|figure|result|amount|value|detail)[^\]]*\]|\b(x+|n\/a|tbd|placeholder|your (number|figure|result|amount))\b/i;
// Batch 20A: PLACEHOLDER_RE is now only the "nothing but a
// placeholder was supplied" read for decideProofCard; parsing
// strips placeholders (stripBracketPlaceholders) and binds any
// real figure that remains.

/**
 * Figure pattern: optional currency, grouped/plain number, optional
 * scale suffix, optional % or unit word. The whole match is the
 * verbatim display text.
 */
// Sign: attached minus before the currency ("-₹40,000") or between
// currency and digits ("₹-40,000"), never after a digit/comma (that
// hyphen is a range: "40-50", "40,000-50,000").
// Scale: word scales may be spaced ("1.5 lakh"); single-letter
// k/cr must be attached ("40k", "2cr" — a spaced "40 m" is metres,
// not millions); m/b/l attached are captured but only applied with
// a currency (see parseBuyerFigures), otherwise rejected whole.
const FIGURE_RE =
  /(?<![\d,])([-\u2212](?=[₹$€£\d])|[-\u2212](?=\s?(?:Rs|INR|USD|EUR|GBP)\b))?(₹|\$|€|£|\bRs\.?|\bINR\b|\bUSD\b|\bEUR\b|\bGBP\b)?\s?([-\u2212](?=\d))?(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?)(\s?(?:lakh|lakhs|lac|lacs|crore|crores|million|billion|thousand)\b|(?:cr|k|m|b|l)\b)?(\s?%|\s?percent\b|\s?x\b|\s?(?:kg|km|cm|mm|ml|rupees?|dollars?|days?|hours?|weeks?|months?|years?|minutes?|seconds?)\b)?/gi;

function cleanLabel(raw: string): string {
  const words = raw
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !LABEL_STOP.has(w.toLowerCase()) && !/\p{Nd}/u.test(w) && w !== '-'
      && !SENSITIVE_CONTEXT.test(w));
  // Keep the words nearest the figure (end of the preceding clause).
  return words.slice(-4).join(' ').slice(0, 42).trim();
}

const SPELLED_ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6,
  'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'बीस': 20, 'तीस': 30,
  'चालीस': 40, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
};
const SPELLED_SCALES: Record<string, number> = {
  hundred: 100, thousand: 1e3, lakh: 1e5, lakhs: 1e5, million: 1e6,
  crore: 1e7, crores: 1e7, billion: 1e9,
  'सौ': 100, 'हज़ार': 1e3, 'हजार': 1e3, 'लाख': 1e5, 'करोड़': 1e7, 'करोड': 1e7,
};
const SPELLED_UNITS: Record<string, string> = {
  rupee: 'inr', rupees: 'inr', dollar: 'usd', dollars: 'usd',
  percent: 'percent', 'रुपये': 'inr', 'रुपया': 'inr', 'प्रतिशत': 'percent',
  days: 'plain:days', months: 'plain:months', years: 'plain:years',
  weeks: 'plain:weeks', hours: 'plain:hours', 'दिन': 'plain:days',
  'महीने': 'plain:months', 'साल': 'plain:years',
};
/** Spelled figures anchored by a scale or unit; display verbatim. */
function spelledFigures(text: string): { fig: ProofFigure; index: number }[] {
  const tokens = [...text.matchAll(/[\p{L}\p{M}]+/gu)]
    .map((m) => ({ w: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length }));
  const out: { fig: ProofFigure; index: number }[] = [];
  for (let i = 0; i < tokens.length; i++) {
    // Scale-only start ("₹2 lakh" -> "lakh") is the digit figure's
    // unit, never a second spelled figure.
    if (!(tokens[i].w in SPELLED_ONES) && tokens[i].w !== 'hundred' && tokens[i].w !== 'सौ') continue;
    let total = 0; let current = 0; let scaleSeen = false; let j = i;
    for (; j < tokens.length; j++) {
      const w = tokens[j].w;
      if (w in SPELLED_ONES) current += SPELLED_ONES[w];
      else if (w === 'hundred' || w === 'सौ') { current = (current || 1) * 100; scaleSeen = true; }
      else if (w in SPELLED_SCALES) {
        total += (current || 1) * SPELLED_SCALES[w]; current = 0; scaleSeen = true;
      } else if (w === 'and' && j + 1 < tokens.length
        && (tokens[j + 1].w in SPELLED_ONES || tokens[j + 1].w in SPELLED_SCALES)) continue;
      else break;
    }
    const unitTok = tokens[j];
    const unitKey = unitTok ? SPELLED_UNITS[unitTok.w] : undefined;
    const value = total + current;
    if (value > 0 && (scaleSeen || unitKey)) {
      const end = unitKey ? unitTok.end : tokens[j - 1].end;
      const clauseStart = Math.max(text.lastIndexOf('.', tokens[i].start - 1),
        text.lastIndexOf(';', tokens[i].start - 1), text.lastIndexOf(',', tokens[i].start - 1));
      out.push({
        index: tokens[i].start,
        fig: {
          label: cleanLabel(text.slice(clauseStart + 1, tokens[i].start)),
          display: text.slice(tokens[i].start, end),
          value, unitKey: unitKey ?? 'plain:amount',
        },
      });
      i = (unitKey ? j : j - 1);
    }
  }
  return out;
}

/**
 * Parse buyer-supplied figures. Returns [] for empty/placeholder
 * detail. Years (1900-2099 bare) and lone small counts with no unit,
 * currency or percent are skipped — they are usually dates or list
 * numbering, and showing them as "proof" would mislead.
 */
export function parseBuyerFigures(detail: string | undefined | null): ProofFigure[] {
  // Batch 20A: placeholders are stripped, not a veto on the whole
  // detail — "{your amount} rupees, rent 12,000 rupees" binds the
  // real rent figure and the placeholder never reaches the card.
  if (typeof detail !== 'string') return [];
  // Batch 103: screened-set detail yields no figures at all — a
  // token code is never a figure and a clean figure elsewhere in
  // the same screened detail does not bind.
  if (hasScreenedClaimDelta(detail)) return [];
  // Redact sensitive spans (blanked, offsets kept) and strip bidi
  // before parsing: account/phone/email/credential text can never
  // become a figure, label, or display string.
  const rawText = stripBracketPlaceholders(detail.slice(0, 600));
  const chars = [...rawText];
  for (const sp of sensitiveIdentifierSpans(rawText)) {
    for (let k = sp.start; k < sp.end && k < chars.length; k++) chars[k] = ' ';
  }
  const text = chars.join('');
  if (!text.trim()) return [];
  const normText = normalizeDigitScripts(text);
  const indexed: { fig: ProofFigure; index: number }[] = [];
  let m: RegExpExecArray | null;
  FIGURE_RE.lastIndex = 0;
  while ((m = FIGURE_RE.exec(normText)) !== null) {
    const [whole, signBefore, currencyRaw, signAfter, numRaw, scaleRaw, suffixRaw] = m;
    const base = Number(numRaw.replace(/,/g, ''));
    if (!Number.isFinite(base) || base === 0) continue;
    // Ambiguous grouping never binds at a guessed scale:
    // "40.000" (40 vs 40,000) and "40,50" (invalid grouping).
    if (isAmbiguousGroupedNumber(numRaw) || !isValidCommaGrouping(numRaw)) {
      continue;
    }
    // Tail of a longer dotted token ("1.234.567" -> "567") is part
    // of the ambiguous figure, never a figure of its own.
    if (
      m.index >= 2 &&
      normText[m.index - 1] === '.' &&
      /\d/.test(normText[m.index - 2])
    ) {
      continue;
    }
    if (!signBefore && !signAfter && hasSpacedMinusBefore(normText, m.index)) {
      continue;
    }
    const sign = signBefore || signAfter ? -1 : 1;
    const scaleWord = scaleRaw?.trim().toLowerCase();
    const suffix = suffixRaw?.trim().toLowerCase() ?? '';
    const currency = currencyRaw
      ? CURRENCY[currencyRaw.trim().toLowerCase().replace(/\.$/, '')]
      : undefined;
    // Single-letter m/b/l without currency is ambiguous
    // (metres / bytes / litres): reject the figure whole rather
    // than binding it unscaled ("1.5L" as 1.5) or mis-scaled.
    if (
      scaleWord &&
      ['m', 'b', 'l'].includes(scaleWord) &&
      !currency
    ) {
      continue;
    }
    // An attached letter the pattern did not consume ("40z",
    // "1.5L" already handled) is an unknown suffix: the scale is
    // unknowable, so the figure does not bind.
    const charAfter = normText[m.index + whole.length];
    if (charAfter && /[a-z]/i.test(charAfter) && !scaleWord && !suffix) {
      continue;
    }
    const scale = scaleWord ? SCALE[scaleWord] ?? 1 : 1;
    // Unit word immediately after a plain figure ("40 users", "3 days").
    const after = normText.slice(m.index + whole.length);
    const unitWord = !currency && !suffix && !scaleWord
      ? (/^\s([a-z]{3,14})\b/i.exec(after)?.[1]?.toLowerCase() ?? '')
      : '';
    // A spaced single-letter scale ("400 k", "400 m") or a scale
    // word the pattern could not consume is ambiguous: reject
    // rather than binding the unscaled base ("400" for 400k).
    if (!scaleWord && /^\s(?:k|m|b|l|cr)\b/i.test(after)) continue;
    if (unitWord && unitWord in SCALE) continue;
    const isYear = !currency && !suffix && !scaleWord && /^(19|20)\d{2}$/.test(numRaw);
    if (isYear) continue;
    // Bare number with nothing anchoring it: only keep grouped/decimal
    // or >= 100 values (a real magnitude), skip "2 kids"-style counts
    // unless a unit word follows.
    if (!currency && !suffix && !scaleWord && !unitWord && base < 100 && !numRaw.includes(',')) {
      continue;
    }
    // Trivial plain counts ("2 bags") are not proof; small counts
    // only count with a measurable unit ("3 days", "5 kg").
    const MEASURABLE = new Set(['days','hours','weeks','months','years','minutes','seconds','kg','km','cm','mm','litres','liters','ml','grams']);
    if (!currency && !suffix && !scaleWord && unitWord && base < 10 && !MEASURABLE.has(unitWord)) {
      continue;
    }
    const unitKey = currency
      ? currency
      : suffix === '%' || suffix === 'percent'
        ? 'percent'
        : suffix === 'x'
          ? 'multiple'
          : suffix
            ? `plain:${suffix}`
            : unitWord
              ? `plain:${unitWord}`
              : 'plain:amount';
    // Label: buyer words in the same clause before the figure, else
    // the unit word itself (also the buyer's word).
    const clauseStart = Math.max(
      text.lastIndexOf('.', m.index - 1),
      text.lastIndexOf(';', m.index - 1),
      text.lastIndexOf(',', m.index - 1),
      text.lastIndexOf('\n', m.index - 1),
    );
    let label = cleanLabel(text.slice(clauseStart + 1, m.index));
    if (!label && unitWord) label = unitWord;
    indexed.push({
      index: m.index,
      fig: {
        label,
        display: text.slice(m.index, m.index + whole.length).trim(),
        value: sign * base * scale,
        unitKey,
      },
    });
    if (indexed.length >= 12) break;
  }
  const merged = [...indexed, ...spelledFigures(text)]
    .sort((a, b) => a.index - b.index)
    .map((x) => x.fig)
    .filter((f) => !hasUnsafeClaimText(`${f.label} ${f.display}`));
  return merged.slice(0, 12);
}

/**
 * Plan the receipt card, or null when there is nothing honest to
 * show. Bars only inside the largest comparable group (>= 2).
 */
export function planProofCard(detail: string | undefined | null): ProofCardPlan | null {
  if (typeof detail !== 'string') return null;
  // Batch 103: screened-set detail (incl. digit-script phone)
  // mints no card — no label/sourceText echo, ever.
  if (hasScreenedClaimDelta(detail)) return null;
  const figures = parseBuyerFigures(detail)
    .filter((f) => !hasUnsafeClaimText(`${f.label} ${f.display}`));
  if (!figures.length) return null;
  const shown = figures.slice(0, PROOF_CARD_MAX_LINES);
  const groups = new Map<string, ProofFigure[]>();
  for (const f of shown) {
    const g = groups.get(f.unitKey) ?? [];
    g.push(f);
    groups.set(f.unitKey, g);
  }
  let barGroup: ProofFigure[] = [];
  for (const g of groups.values()) {
    // Batch 20A: a group containing a negative figure gets lines
    // only — a proportional bar would render the negative as a
    // small positive magnitude and invert its meaning on frame.
    if (
      g.length >= 2 &&
      g.length > barGroup.length &&
      g.every((f) => f.value > 0)
    ) {
      barGroup = g;
    }
  }
  const max = barGroup.length ? Math.max(...barGroup.map((f) => f.value)) : 0;
  const ambiguous = ambiguousFigureTokens(detail);
  const ambiguousNote = ambiguous.length
    ? (ambiguous.some((t) => hasUnsafeClaimText(t))
      ? ' Ambiguous figure(s) not shown (withheld): dot-grouping could mean two scales 1000x apart, so they are withheld until rewritten in full digits.'
      : ` Ambiguous figure(s) not shown (${ambiguous.join(', ')}): dot-grouping could mean two scales 1000x apart, so they are withheld until rewritten in full digits.`)
    : '';
  const placeholderNote = hasBracketPlaceholder(detail)
    ? ' Bracket placeholder text was stripped and never shown.'
    : '';
  const sensitiveNote = hasSensitiveIdentifier(detail)
    ? ' Sensitive identifier text in the detail was withheld and never shown on the card.'
    : '';
  // Batch 58 (batch57 hunt #4): guarantee/injection/clearance prose
  // in the detail never survives in sourceText or a line label; a
  // clean buyer figure elsewhere still binds on its own words.
  const claimNote = hasGuaranteeClaim(detail) || hasInjectionText(detail)
    || hasClearanceClaim(detail)
    ? ' Guarantee/injection/clearance prose in the detail was withheld and never shown on the card; it is not evidence of an outcome or a licence.'
    : '';
  const lines: ProofCardLine[] = shown.map((f) => ({
    ...f,
    barFrac: barGroup.includes(f) && max > 0
      ? Math.round((f.value / max) * 1000) / 1000
      : null,
  }));
  const comparable = barGroup.length >= 2;
  return {
    kind: 'proof_card',
    header: PROOF_CARD_HEADER,
    lines,
    comparable,
    truncatedCount: figures.length - shown.length,
    sourceText: redactUnsafeClaimText(
      stripBracketPlaceholders(detail.slice(0, 600))),
    note:
      (comparable
        ? `Proof card from buyer-supplied figures only (${shown.map((f) => f.display).join(', ')}); bars proportional within the comparable ${barGroup[0].unitKey} group.`
        : `Proof card from buyer-supplied figure(s) only (${shown.map((f) => f.display).join(', ')}); no bars — ${shown.some((f) => f.value < 0) ? 'a negative figure is shown as a line only, never as a proportional bar' : 'fewer than two comparable figures, so no comparison is implied'}.`) +
      ambiguousNote +
      placeholderNote +
      sensitiveNote +
      claimNote,
  };
}

const PROOF_SCENE_WORDS =
  /\b(proof|result|number|numbers|cost|price|paid|saved|saving|spent|earned|income|rent|bill|fee|salary|revenue|sales|growth|percent|receipt|bill|charge|refund|deposit|budget)\b/i;

/**
 * Decide whether/where a proof card replaces stock/text-card.
 * Creator/premise coverage always wins: a scene already covered by
 * lane material is never taken. Suitable = scene text references a
 * figure/label, else a proof-word scene, else a script text-card
 * scene, else the first non-hook uncovered scene. Scene 1 (hook) is
 * only used when it is the only scene.
 */
export type DecideProofCardParams = {
  buyerDetail?: string | null;
  scenes: Array<{
    visualIntent?: string;
    onScreenCaption?: string;
    voiceoverLine?: string;
    visualDescription?: string;
  }>;
  /** Scene indexes already covered by creator/premise lane material. */
  coveredSceneIndexes: ReadonlySet<number>;
};
export function decideProofCard(
  params: DecideProofCardParams,
): ProofCardDecision {
  // Batch 103: getter-safe — a throwing params/scene getter fails
  // closed generic, never throws echoing.
  try {
    return decideProofCardInner(params);
  } catch {
    return { kind: 'fallback', reason: 'invalid_input', note: 'Proof-card input corrupt (unmeasured) — no card, nothing invented.' };
  }
}
function decideProofCardInner(params: DecideProofCardParams): ProofCardDecision {
  if (!params || typeof params !== 'object' || !Array.isArray(params.scenes)
    || params.scenes.some((sc) => !sc || typeof sc !== 'object')
    || !(params.coveredSceneIndexes instanceof Set)
    || [...params.coveredSceneIndexes].some(
      (n) => !Number.isInteger(n) || n < 0 || n >= params.scenes.length)) {
    return { kind: 'fallback', reason: 'invalid_input', note: 'Proof-card input corrupt (scenes/coveredSceneIndexes unmeasured) — no card, nothing invented.' };
  }
  const detail = typeof params.buyerDetail === 'string'
    ? stripInvisibleControls(params.buyerDetail).trim() : '';
  if (!detail) {
    return { kind: 'fallback', reason: 'no_buyer_detail', note: 'No buyer detail supplied; no proof card (figures are never invented).' };
  }
  const plan = planProofCard(detail);
  if (!plan) {
    // Batch 103: screened-set detail is refused whole, generic
    // note only — the screened text is never echoed.
    if (hasScreenedClaimDelta(detail)) {
      return { kind: 'fallback', reason: 'no_figures', note: 'Buyer detail carries screened sensitive/claim text (secret/token label, guaranteeing, leet clearance, injection, or spelled/digit-script phone), which is withheld whole and is not evidence of an outcome or a licence; no proof card. Supply the clean stake figure itself.' };
    }
    if (hasBracketPlaceholder(detail) || PLACEHOLDER_RE.test(detail)) {
      return { kind: 'fallback', reason: 'placeholder_only', note: 'Buyer detail is a placeholder; no proof card until real figures are supplied.' };
    }
    const ambiguous = ambiguousFigureTokens(detail);
    return {
      kind: 'fallback',
      reason: 'no_figures',
      note: ambiguous.length
        ? (ambiguous.some((t) => hasUnsafeClaimText(t))
          ? 'Buyer detail figure(s) (withheld) are ambiguous grouping (could mean two scales 1000x apart) and do not bind; rewrite in full digits (for example 40,000 or 40). No proof card.'
          : `Buyer detail figure(s) (${ambiguous.join(', ')}) are ambiguous grouping (could mean two scales 1000x apart) and do not bind; rewrite in full digits (for example 40,000 or 40). No proof card.`)
        : hasGuaranteeClaim(detail) || hasInjectionText(detail)
          || hasClearanceClaim(detail)
          ? 'Buyer detail carries guarantee/injection/clearance prose, which is withheld and is not evidence of an outcome or a licence; no proof card. Supply the clean stake figure itself.'
          : hasSensitiveIdentifier(detail)
          ? 'Buyer detail figures are sensitive identifiers (account/phone/email/credential shaped) and must never be displayed; no proof card. Crop/redact them and supply the stake figure itself.'
          : /\p{Nd}/u.test(detail) || /\b(five|ten|twenty|hundred|thousand|lakh|crore)\b/i.test(detail)
            ? 'Buyer detail figure could not be read as a usable stake figure (unmeasured, disclosed — not a silent pass); rewrite it as a plain figure with its unit. No proof card.'
            : 'Buyer detail supplied but contains no usable figures; no proof card.',
    };
  }
  const uncovered = params.scenes
    .map((_, i) => i)
    .filter((i) => !params.coveredSceneIndexes.has(i));
  if (!uncovered.length) {
    return { kind: 'fallback', reason: 'creator_or_premise_covers', note: 'Creator/premise material covers every scene; proof card not used (real material wins).' };
  }
  const score = (i: number): number => {
    const sc = params.scenes[i];
    const text = [sc.onScreenCaption, sc.voiceoverLine, sc.visualDescription]
      .filter((v): v is string => typeof v === 'string').join(' ');
    let s = 0;
    for (const line of plan.lines) {
      if (text.includes(line.display)) s += 4;
      for (const w of line.label.split(/\s+/).filter((w) => w.length >= 4)) {
        if (/^[a-z0-9-]+$/i.test(w)
          ? new RegExp(`\\b${w}\\b`, 'i').test(text)
          : text.includes(w)) s += 2;
      }
    }
    if (PROOF_SCENE_WORDS.test(text)) s += 2;
    if (sc.visualIntent === 'textCard') s += 3;
    if (i === 0 && params.scenes.length > 1) s -= 5; // hook keeps its visual
    return s;
  };
  // Batch 103: score every uncovered scene explicitly (a
  // single-scene sort comparator never reads scene fields, so a
  // throwing scene getter would slip past the wrapper).
  const ranked = uncovered
    .map((i) => ({ i, s: score(i) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.i);
  const sceneIndex = ranked[0];
  if (sceneIndex === undefined) {
    return { kind: 'fallback', reason: 'no_suitable_scene', note: 'No uncovered scene for a proof card.' };
  }
  return {
    kind: 'proof_card',
    plan,
    sceneIndex,
    note: `Scene ${sceneIndex + 1}: ${plan.note} Replaces stock/text-card for this scene; creator/premise material was not displaced.`,
  };
}

export interface ProofCardLayout {
  paper: { x: number; y: number; w: number; h: number };
  headerY: number;
  ruleY: number;
  rows: Array<{
    labelX: number;
    figureRightX: number;
    textY: number;
    bar: { x: number; y: number; w: number; h: number } | null;
    hairlineY: number;
  }>;
  headerFontPx: number;
  labelFontPx: number;
  figureFontPx: number;
}

/**
 * Receipt geometry shared by server render + preview.
 * Batch 19: paper inside the cover∩safe box (x 120..882 on 1080
 * wide, 6px reserved for the offset sheet edge). 'upper'
 * (standard runs): paper top at the cover-band top (480), in the
 * card zone clear of the caption block (centre 1020) — even the
 * 4-line maximum ends at 868. 'lower' (rapid-list runs): paper
 * bottom at the safe-zone bottom edge (1248). The old geometry
 * (x~87, w~907, upper y=240 / lower bottom 85.5%) measured
 * outside the safe zone and, for 'upper', above the cover band.
 */
export function proofCardLayout(
  width: number,
  height: number,
  lines: ProofCardLine[],
  placement: 'upper' | 'lower' = 'upper',
): ProofCardLayout {
  const box = requireLayoutBox(coverSafeTextBox(width, height), 'proof card');
  const paperW = box.w - Math.round(6 * (width / 1080));
  const paperX = box.x;
  const padX = Math.round(width * 0.055);
  const headerH = Math.round(height * 0.029);
  const rowH = Math.round(height * 0.04);
  const padBottom = Math.round(height * 0.015);
  const paperH = headerH + lines.length * rowH + padBottom;
  const paperY = placement === 'lower'
    ? box.bottom - paperH
    : box.y;
  const barMaxW = paperW - padX * 2;
  return {
    paper: { x: paperX, y: paperY, w: paperW, h: paperH },
    headerY: paperY + Math.round(headerH * 0.72),
    ruleY: paperY + headerH,
    headerFontPx: Math.max(11, Math.round(width * 0.026)),
    labelFontPx: Math.max(12, Math.round(width * 0.032)),
    figureFontPx: Math.max(14, Math.round(width * 0.042)),
    rows: lines.map((line, i) => {
      const rowTop = paperY + headerH + i * rowH;
      return {
        labelX: paperX + padX,
        figureRightX: paperX + paperW - padX,
        textY: rowTop + Math.round(rowH * 0.52),
        bar: line.barFrac != null
          ? {
              x: paperX + padX,
              y: rowTop + Math.round(rowH * 0.66),
              w: Math.max(2, Math.round(barMaxW * line.barFrac)),
              h: Math.max(2, Math.round(height * 0.006)),
            }
          : null,
        hairlineY: rowTop + rowH - 1,
      };
    }),
  };
}

/** ASS-safe text (same escaping contract as assBuilder.escapeAssText). */
export function escapeProofAssText(text: string): string {
  // Batch 58: escaping is not screening — guarantee/injection/
  // clearance prose is redacted like sensitive spans, never burned.
  return redactUnsafeClaimText(typeof text === 'string' ? text : '')
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\r?\n/g, '\\N');
}

function assTimestamp(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const cs = Math.round((s - Math.floor(s)) * 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

/** '#2B2620' -> ASS BGR colour tag value '&H0026202B&'. */
export function proofAssColour(cssHex: string): string {
  // Batch 58 (batch57 hunt #4): exact #RRGGBB only. Garbage used to
  // become a semicolon-bearing ASS colour ('red;Dialogue' ->
  // '&H00DID;RE&', an ASS field injection) and null threw a raw
  // TypeError. The bad value is never echoed in the error.
  if (typeof cssHex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(cssHex)) {
    throw new Error(
      'proofAssColour: colour must be #RRGGBB — refusing to emit a corrupt ASS colour. The value is never echoed here.',
    );
  }
  const hex = cssHex.slice(1);
  const r = hex.slice(0, 2), g = hex.slice(2, 4), b = hex.slice(4, 6);
  return `&H00${b}${g}${r}&`.toUpperCase();
}

/**
 * ASS Dialogue events for the receipt text layer (header + one event
 * per line, staggered reveal). Appended to the caption ASS by the
 * server render; style overrides carry size/colour/position so no
 * new style block is needed. Paper/bars are drawbox in the scene
 * filter (buildProofCardFilter), timed to the same stagger.
 */
export type BuildProofCardAssParams = {
  plan: ProofCardPlan;
  startSec: number;
  endSec: number;
  width: number;
  height: number;
  placement?: 'upper' | 'lower';
  styleName?: string;
};
export function buildProofCardAssEvents(
  params: BuildProofCardAssParams,
): string[] {
  // Batch 103: getter-safe, fail closed to no events.
  try {
    return buildProofCardAssEventsInner(params);
  } catch {
    return [];
  }
}
function buildProofCardAssEventsInner(params: BuildProofCardAssParams): string[] {
  const safeLines = (Array.isArray(params?.plan?.lines) ? params.plan.lines : [])
    .filter((l) => l && typeof l.label === 'string' && typeof l.display === 'string'
      && l.display.trim().length > 0 && !hasUnsafeClaimText(`${l.label} ${l.display}`))
    .slice(0, PROOF_CARD_MAX_LINES);
  if (!Number.isFinite(params?.startSec) || !Number.isFinite(params?.endSec)
    || params.startSec < 0 || params.endSec <= params.startSec
    || params.endSec > 24 * 3600) {
    return []; // corrupt timing: no events, never NaN timestamps
  }
  const layout = proofCardLayout(params.width, params.height, safeLines, params.placement);
  // A forged style name must not inject ASS fields (commas/newlines).
  const style = typeof params.styleName === 'string'
    && /^[A-Za-z0-9_-]{1,40}$/.test(params.styleName)
    ? params.styleName : 'MainCap';
  const ink = proofAssColour(PROOF_INK_HEX);
  const events: string[] = [];
  const end = assTimestamp(params.endSec);
  events.push(
    `Dialogue: 6,${assTimestamp(params.startSec)},${end},${style},,0,0,0,,{\\an7\\pos(${layout.rows[0]?.labelX ?? layout.paper.x},${layout.paper.y + Math.round((layout.ruleY - layout.paper.y) * 0.18)})\\fs${layout.headerFontPx}\\c${ink}\\bord0\\shad0\\b1\\fad(120,0)}${escapeProofAssText(params.plan.header)}`,
  );
  safeLines.forEach((line, i) => {
    const row = layout.rows[i];
    const start = assTimestamp(params.startSec + Math.min(0.15 + i * 0.35, Math.max(0, params.endSec - params.startSec - 0.2)));
    if (line.label) {
      events.push(
        `Dialogue: 6,${start},${end},${style},,0,0,0,,{\\an7\\pos(${row.labelX},${row.textY - layout.labelFontPx})\\fs${layout.labelFontPx}\\c${ink}\\bord0\\shad0\\fad(120,0)}${escapeProofAssText(line.label)}`,
      );
    }
    events.push(
      `Dialogue: 6,${start},${end},${style},,0,0,0,,{\\an9\\pos(${row.figureRightX},${row.textY - layout.figureFontPx})\\fs${layout.figureFontPx}\\c${ink}\\bord0\\shad0\\b1\\fad(120,0)}${escapeProofAssText(line.display)}`,
    );
  });
  return events;
}

/** Stagger second (scene-local) at which row i appears. */
export function proofRowRevealSec(index: number): number {
  // Batch 58 (batch57 hunt #4): bounded to the card's row range —
  // a negative/huge index used to reveal at -0.2s / 349.8s.
  if (!Number.isInteger(index) || index < 0 || index >= PROOF_CARD_MAX_LINES) {
    throw new RangeError(
      `proofRowRevealSec: index must be an integer in [0, ${PROOF_CARD_MAX_LINES - 1}] — reveal timing unmeasured outside the card rows.`,
    );
  }
  return Math.round((0.15 + index * 0.35) * 100) / 100;
}

/** True when a scene is a proof card with a renderable plan. Checked
 * before text-card predicates: proof scenes also carry
 * visualIntent 'textCard' (no footage), which would otherwise
 * swallow them into the text-card treatment. */
export function isProofCardScene(
  scene: { visualSourceType?: string | null; fallbackRung?: string | null; proofCard?: ProofCardPlan } | null | undefined,
): boolean {
  // Batch 103: getter-safe, fail closed.
  try {
    return isProofCardSceneInner(scene);
  } catch {
    return false;
  }
}
function isProofCardSceneInner(
  scene: { visualSourceType?: string | null; fallbackRung?: string | null; proofCard?: ProofCardPlan } | null | undefined,
): boolean {
  const lines = scene?.proofCard?.lines;
  // Batch 58: every line must be clean and bounded — a forged
  // guarantee line (or a clean line hiding a guarantee sibling)
  // never reads renderable.
  return Boolean(
    Array.isArray(lines) && lines.length >= 1
    && lines.length <= PROOF_CARD_MAX_LINES
    && lines.every((l) => l && typeof l.label === 'string'
      && typeof l.display === 'string' && l.display.trim().length > 0
      && !hasUnsafeClaimText(`${l.label} ${l.display}`))
    && (scene?.visualSourceType === 'proof_card'
      || scene?.fallbackRung === 'proof_card'),
  );
}
