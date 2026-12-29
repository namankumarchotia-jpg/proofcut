import type { CaptionOption } from '../types/studio';
import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
  ownerDigitScriptPhoneHit,
} from './ownerTextFold';

const BANNED_HYPE_WORDS = [
  'unlock',
  'transform',
  'skyrocket',
  'game-changer',
  'game changer',
  'unleash',
  'supercharge',
  'crush your goals',
  'level up your',
  'secret hack',
  'follow for more',
];

export interface CaptionLintResult {
  passed: boolean;
  issues: string[];
  hashtagCount: number;
}

/* Batch 33 source fix (batch32 caption guards deduped here):
   evasions must not pass lint — Unicode hashtags, ZWJ/ZWNJ and other
   invisible/format characters inside words or tags, fullwidth ＃,
   letter-spacing ("f o l l o w"), and spacing/punctuation between
   banned-phrase words ("follow,  for   more"). Detection runs on a
   normalised copy; the creator's text itself is never altered by lint. */
const INVISIBLE_RE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/gu;

/* Batch 47 source fix (batch46 item 4): homoglyph banned words,
   Devanagari/other-script numbered lists, and sensitive or
   placeholder captions must not lint-pass. Detection folds
   Cyrillic/Greek lookalikes to Latin and non-ASCII digits to ASCII;
   the creator's text is never altered by lint, and sensitive text is
   never echoed in an issue/disclosure. */
const HOMOGLYPHS: Record<string, string> = {
  '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p', '\u0441': 'c',
  '\u0443': 'y', '\u0445': 'x', '\u0456': 'i', '\u0458': 'j', '\u0455': 's',
  '\u04bb': 'h', '\u0410': 'A', '\u0412': 'B', '\u0415': 'E', '\u041a': 'K',
  '\u041c': 'M', '\u041d': 'H', '\u041e': 'O', '\u0420': 'P', '\u0421': 'C',
  '\u0422': 'T', '\u0425': 'X', '\u03b1': 'a', '\u03b5': 'e', '\u03bf': 'o',
  '\u03c1': 'p', '\u03c4': 't', '\u03c5': 'u', '\u03c7': 'x', '\u03b9': 'i',
  '\u03ba': 'k', '\u03bd': 'v', '\u03bc': 'u', '\u03b2': 'b', '\u0391': 'A',
  '\u0392': 'B', '\u0395': 'E', '\u0397': 'H', '\u0399': 'I', '\u039a': 'K',
  '\u039c': 'M', '\u039d': 'N', '\u039f': 'O', '\u03a1': 'P', '\u03a4': 'T',
  '\u03a7': 'X', '\u0396': 'Z',
};
const DIGIT_BASES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10];
const DIGIT_FOLD: Record<string, string> = {};
for (const base of DIGIT_BASES) {
  for (let d = 0; d <= 9; d++) DIGIT_FOLD[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGIT_FOLD[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGIT_FOLD[ch] = String(i); });
const foldDigits = (text: string): string =>
  text.replace(/./gu, (ch) => DIGIT_FOLD[ch] ?? ch);
const foldHomoglyphs = (text: string): string =>
  text.replace(/./gu, (ch) => HOMOGLYPHS[ch] ?? ch);

/** Sensitive identifier pattern (email, 9+ digit run in any digit
 *  script, or credential keyword). Boolean only — never echoes. */
export function captionHasSensitivePattern(text: unknown): boolean {
  if (typeof text !== 'string' || !text) return false;
  // Batch 103 (batch102 hunt #3): the owner-fold delta — secret/
  // token label+code incl. squashed/leet, guaranteeing, cl34red,
  // disregard/forget/override injection, spelled phone — plus
  // digit-script phone. Such a caption is sensitive, fails lint,
  // is not a complete fragment and is never accepted as a repair
  // or echoed verbatim. Bare noun prose ("secret ingredient",
  // "queue token counter", "cleared the desk") stays clean.
  if (ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)) {
    return true;
  }
  const folded = foldDigits(stripCaptionInvisible(text));
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(folded);
}

const PLACEHOLDER_RE = /\[[^\]]*\]|\{\{[^}]*\}\}|\bplaceholder\b|\blorem(?:\s+ipsum)?\b|\btodo\b/i;
export function captionIsPlaceholder(text: unknown): boolean {
  return typeof text === 'string' && PLACEHOLDER_RE.test(text);
}
const HASHTAG_RE = /#[\p{L}\p{M}\p{N}_]+/gu;

export function stripCaptionInvisible(text: string): string {
  if (typeof text !== 'string') return '';
  return foldHomoglyphs(foldDigits(
    text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(INVISIBLE_RE, ''),
  ));
}

/** Detection form: invisible chars gone, non-alphanumerics -> single
 *  spaces, letter-spaced words rejoined. Padded for word-boundary tests. */
function squashedForDetection(text: string): string {
  const spaced = stripCaptionInvisible(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const rejoined = spaced.replace(/\b(?:\p{L} )+\p{L}\b/gu, (m) => m.replace(/ /g, ''));
  return ` ${rejoined} `;
}

function bannedPhraseIn(text: string): string[] {
  const squashed = squashedForDetection(text);
  const seen = new Set<string>();
  return BANNED_HYPE_WORDS.filter((phrase) => {
    const key = phrase.replace(/-/g, ' ');
    if (seen.has(key) || !squashed.includes(` ${key} `)) return false;
    seen.add(key);
    return true;
  });
}

export function countCaptionHashtags(text: string): number {
  return (stripCaptionInvisible(text).match(HASHTAG_RE) ?? []).length;
}

/**
 * Deterministic voice linter enforcing Section 4 & 13 rules for @dead_deeds:
 * - No banned AI/marketing words ("unlock", "transform", "follow for more", etc.)
 * - No numbered lists ("1.", "2.")
 * - No colon headings ("Hook:", "Takeaway:", "Lesson:")
 * - At most 1 hashtag (no hashtag stacks)
 * - Short lines, human 11 PM text feel
 */
export function lintCreatorCaption(rawText: string): CaptionLintResult {
  const text = (typeof rawText === 'string' ? rawText : '').trim();
  const issues: string[] = [];

  if (!text) {
    return { passed: false, issues: ['Caption is empty.'], hashtagCount: 0 };
  }

  if (captionHasSensitivePattern(text)) {
    issues.push('Contains a sensitive identifier pattern (email/phone/credential) — redact it; it must never ship in a caption.');
  }
  if (captionIsPlaceholder(text)) {
    issues.push('Contains placeholder text — supply the real caption; placeholders never lint-pass.');
  }
  for (const phrase of bannedPhraseIn(text)) {
    issues.push(`Contains banned AI/sales phrase "${phrase}".`);
  }

  if (/(?:^|\n)\s*\d+[.)]\s+/m.test(foldDigits(text))) {
    issues.push('Contains a numbered list (disallowed — write like texting a friend at 11 PM).');
  }

  if (/(?:^|\n)\s*[A-Za-z][A-Za-z\s]{1,22}:\s+\S/m.test(text)) {
    issues.push('Contains a colon heading (disallowed — remove "Label:" prefixes).');
  }

  const hashtagCount = countCaptionHashtags(text);
  if (hashtagCount > 1) {
    issues.push(`Contains ${hashtagCount} hashtags (maximum is 1 hashtag).`);
  }

  if (text.length > 420) {
    issues.push('Too long (>420 chars) for a tight 11 PM short-video caption.');
  }

  return {
    passed: issues.length === 0,
    issues,
    hashtagCount,
  };
}

/**
 * Cleans up a caption to enforce hard rules while preserving the creator's
 * wording, then runs the deterministic linter. v4 guard audit: numbered
 * lists, colon headings, banned hype phrases, hashtag stacks and over-long
 * captions are repaired deterministically (labelled in repairNotes) instead
 * of only failing lint with no repair attempt. Wording is never replaced
 * with invented copy — banned phrases are removed, structure markers are
 * stripped, and an over-long caption is truncated at a line boundary.
 *
 * Batch 33: repair:false returns user copy VERBATIM (previously the
 * hashtag trim and blank-line collapse still rewrote it); rule breaks
 * surface only as lint issues. Repair-mode banned-phrase removal and
 * hashtag trimming use the same evasion-proof detection as lint
 * (ZWJ/spacing/punctuation/Unicode tags), and truncation never cuts a
 * disclaimer — the disclaimer is preserved whole and the body is
 * truncated around it, or not truncated at all (lint fails) when the
 * disclaimer itself cannot fit.
 */
const DISCLAIMER_RE =
  /not (?:financial|medical|legal|investment|tax) advice|not advice\b|disclaimer|for (?:educational|information(?:al)?) purposes only|do your own research|consult (?:a|your) (?:doctor|physician|lawyer|attorney|financial adviser|financial advisor)/i;

/** Evasion-tolerant removal pattern for one banned phrase: invisible
 *  chars / single spaces between letters, any spacing or punctuation
 *  between words. */
function bannedPhraseRemovalRe(phrase: string): RegExp {
  const inv = '[\\u00ad\\u061c\\u180e\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u2064\\ufeff]';
  // Each Latin letter also matches its Cyrillic/Greek homoglyphs, so
  // a phrase lint can see via folding is a phrase repair can remove.
  const variants = (c: string): string => {
    const alts = Object.entries(HOMOGLYPHS)
      .filter(([, latin]) => latin.toLowerCase() === c.toLowerCase())
      .map(([glyph]) => glyph);
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return alts.length ? `(?:${[c, ...alts].map(esc).join('|')})` : esc(c);
  };
  const word = (w: string) =>
    w.split('').map(variants).join(`(?:${inv}| )*`);
  const body = phrase.replace(/-/g, ' ').split(' ').map(word).join(`(?:${inv}|[\\s\\p{P}])+`);
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'giu');
}

function truncatePreservingDisclaimer(cleaned: string, repairNotes: string[]): string {
  const match = DISCLAIMER_RE.exec(cleaned);
  if (!match) {
    const cut = cleaned.slice(0, 420);
    const boundary = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf(' '));
    repairNotes.push('Truncated the post caption to the 420-character limit at a word boundary.');
    return (boundary > 200 ? cut.slice(0, boundary) : cut).trim();
  }
  // Disclaimer segment: from its sentence/line start to the end of the
  // caption (a trailing hashtag rides along). It is kept verbatim.
  const before = cleaned.slice(0, match.index);
  const sentenceStart = Math.max(
    before.lastIndexOf('\n'),
    before.lastIndexOf('. '),
    before.lastIndexOf('! '),
    before.lastIndexOf('? '),
  );
  let disclaimerStart = sentenceStart >= 0 ? sentenceStart + (cleaned[sentenceStart] === '\n' ? 1 : 2) : 0;
  // No sentence boundary before the disclaimer (body words run straight
  // into it): the segment is the disclaimer phrase itself, not the
  // whole caption.
  if (cleaned.length - disclaimerStart > 220) disclaimerStart = match.index;
  const disclaimer = cleaned.slice(disclaimerStart).trim();
  const body = cleaned.slice(0, disclaimerStart).trim();
  const budget = 420 - disclaimer.length - 1; // newline join
  if (budget < 40) {
    repairNotes.push(
      'Caption is over 420 characters and was NOT truncated: truncation would cut the disclaimer. Shorten the body manually.',
    );
    return cleaned;
  }
  const cut = body.slice(0, budget);
  const boundary = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf(' '));
  const keptBody = (boundary > 40 ? cut.slice(0, boundary) : cut).trim();
  repairNotes.push(
    'Truncated the post caption body to the 420-character limit, preserving the disclaimer in full.',
  );
  return keptBody ? `${keptBody}\n${disclaimer}` : disclaimer;
}

/* Batch 57 source fix (batch56 hunt item 4): normalizeAndLintCaption
   withheld sensitive caption text but echoed a phone + guarantee id
   (and label) verbatim in the returned option. Id and label are now
   validated/redacted like the text: sensitive / guarantee /
   injection / invisible / placeholder / banned-hype values are
   replaced with a safe placeholder, lint fails, and the original is
   never echoed. Clean ids/labels ("cap-quiet", "Style 1 — Quiet
   11 PM") pass byte-verbatim in both repair and verbatim modes. */
const CAPTION_GUARANTEE_RE = /\bguarantee[ds]?\b/i;
const CAPTION_INJECTION_RE = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
function captionMetaTainted(value: unknown, max: number, isId = false): boolean {
  if (typeof value !== 'string' || !value.trim() || value.length > max) return true;
  const folded = stripCaptionInvisible(value);
  // Ids legitimately embed timestamps ("cap-<ms>-1"), so for ids a
  // digit run alone is not sensitive; a bare phone-shaped id, email,
  // credential or guarantee pitch still redacts. Labels are prose
  // and keep the full sensitive screen.
  const sensitive = isId
    ? /[\w.+-]+@[\w-]+\.[\w.]+|\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i
        .test(folded)
      || (/^\+?[\d .-]+$/.test(folded.trim())
        && folded.replace(/\D/g, '').length >= 9)
      // Batch 103: digit-script phone in an id withholds whole;
      // an ASCII phone run embedded in prose words does too,
      // while a timestamp-shaped id ("cap-<ms>-1") stays legit.
      || ownerDigitScriptPhoneHit(value)
      || (!/^[A-Za-z][A-Za-z0-9]*-\d{10,}(-\d+)?$/.test(value.trim())
        && ownerDigitPhoneHit(value))
    : captionHasSensitivePattern(value);
  return new RegExp(INVISIBLE_RE.source, 'u').test(value) // INVISIBLE_RE is /g; .test on it is stateful
    || sensitive
    // Batch 103: screened id/label withheld whole (ids keep the
    // timestamp exemption above — no digit-phone belt for ids).
    || ownerClaimLabelUnsafe(value)
    || captionIsPlaceholder(value)
    || CAPTION_GUARANTEE_RE.test(folded)
    || CAPTION_INJECTION_RE.test(folded)
    || bannedPhraseIn(value).length > 0;
}
function screenedCaptionMeta(id: unknown, label: unknown): {
  id: string; label: string; issues: string[];
} {
  const issues: string[] = [];
  const safeId = captionMetaTainted(id, 120, true) ? 'caption-redacted' : (id as string);
  if (safeId !== id) {
    issues.push('Caption id carried a sensitive/guarantee pattern — redacted, never echoed; supply a clean id.');
  }
  const safeLabel = captionMetaTainted(label, 200) ? 'Caption' : (label as string);
  if (safeLabel !== label) {
    issues.push('Caption label carried a sensitive/guarantee pattern — redacted, never echoed; supply a clean label.');
  }
  return { id: safeId, label: safeLabel, issues };
}

export function normalizeAndLintCaption(
  id: string,
  style: CaptionOption['style'],
  label: string,
  rawText: string,
  opts?: { repair?: boolean }
): CaptionOption {
  // Repair is for provider-authored captions. User-authored copy (upload
  // reel topic captions) passes repair:false so a rule break stays a
  // visible blocking issue instead of being silently rewritten — the
  // text comes back byte-for-byte as supplied (batch 33).
  // Repair runs on an exact boolean true, or when repair is omitted
  // (the historical provider-caption default, incl. {repair:
  // undefined}). Any other defined value — repair:"false", repair:0,
  // null opts — is verbatim: a string "false" must never rewrite
  // user copy.
  // Batch 103: getter-safe opts read — a throwing repair getter
  // is verbatim (never rewrites), never throws echoing.
  let repairValue: unknown;
  let optsCorrupt = false;
  try {
    repairValue = opts && typeof opts === 'object' ? opts.repair : undefined;
  } catch {
    optsCorrupt = true;
  }
  const repairRequested = !optsCorrupt && (opts === undefined
    || (typeof opts === 'object' && opts !== null
      && (repairValue === undefined || repairValue === true)));
  const meta = screenedCaptionMeta(id, label);
  // Batch 103: screened style withheld; clean unknown styles keep
  // their established pass-through.
  const safeStyle = typeof style === 'string'
    && !captionHasSensitivePattern(style)
    ? style : 'quiet_11pm';
  const styleIssues = safeStyle !== style
    ? ['Caption style carried a sensitive/claim pattern — withheld, never echoed.']
    : [];
  // Batch 103: screened caption text withheld whole in both
  // modes — repair cannot launder it and verbatim mode never
  // echoes it. Clean user copy still returns byte-for-byte.
  const rawCaption = typeof rawText === 'string' ? rawText : '';
  if (captionHasSensitivePattern(rawCaption)) {
    const lint = lintCreatorCaption(rawCaption);
    return {
      id: meta.id, style: safeStyle, label: meta.label, text: '',
      lintPassed: false,
      lintIssues: [...meta.issues, ...styleIssues, ...lint.issues,
        'Caption text withheld whole (screened sensitive/claim pattern) — supply a clean caption.'],
    };
  }
  if (!repairRequested) {
    const text = rawCaption;
    const lint = lintCreatorCaption(text);
    const lintIssues = [...meta.issues, ...styleIssues, ...lint.issues];
    return {
      id: meta.id, style: safeStyle, label: meta.label, text,
      lintPassed: lintIssues.length === 0, lintIssues,
    };
  }

  const repairNotes: string[] = [];
  let cleaned = (typeof rawText === 'string' ? rawText : '').trim();

  // Numbered list markers ("1. ...", "2) ...") -> plain lines.
  const withoutNumbers = cleaned.replace(
    /(^|\n)\s*[\d\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\u0a66-\u0a6f\u0ae6-\u0aef\u0b66-\u0b6f\u0be6-\u0bef\u0c66-\u0c6f\u0ce6-\u0cef\u0d66-\u0d6f\uff10-\uff19]+[.)]\s+/g,
    '$1',
  );
  if (withoutNumbers !== cleaned) {
    repairNotes.push('Removed numbered-list markers from the post caption.');
    cleaned = withoutNumbers;
  }

  // Colon headings ("Lesson: ...") -> the text after the heading.
  const withoutHeadings = cleaned.replace(
    /(^|\n)\s*([A-Za-z][A-Za-z\s]{1,22}):\s+/g,
    (m, prefix: string, heading: string) =>
      /^(https?|www)$/i.test(heading.trim()) ? m : prefix
  );
  if (withoutHeadings !== cleaned) {
    repairNotes.push('Removed colon heading(s) from the post caption.');
    cleaned = withoutHeadings;
  }

  // Banned hype phrases are removed, never swapped for invented copy.
  // Detection is evasion-proof, so removal must be too — a phrase lint
  // can see but repair cannot remove would ship failing or, worse,
  // be waved through by a caller trusting repairNotes.
  for (const phrase of BANNED_HYPE_WORDS) {
    const re = bannedPhraseRemovalRe(phrase);
    if (re.test(cleaned)) {
      cleaned = cleaned
        .replace(bannedPhraseRemovalRe(phrase), '')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\s+([.!?])/g, '$1')
        .trim();
      repairNotes.push(`Removed banned hype phrase "${phrase}" from the post caption.`);
    }
  }

  // Keep at most 1 hashtag if model accidentally stacked them. Tags are
  // matched on the invisible-stripped form so ZWJ/fullwidth/Unicode
  // tags cannot evade the trim; the kept tag is the stripped form.
  const stripped = stripCaptionInvisible(cleaned);
  const foundTags = stripped.match(HASHTAG_RE) ?? [];
  if (foundTags.length > 1) {
    const keep = foundTags[0] ?? '';
    cleaned = stripped.replace(HASHTAG_RE, '').replace(/\s{2,}/g, ' ').trim();
    cleaned = cleaned ? `${cleaned}\n${keep}` : keep;
    repairNotes.push(`Trimmed ${foundTags.length} stacked hashtags to 1 in the post caption.`);
  }

  // Over-long: truncate at a line/word boundary, labelled — never
  // through a disclaimer.
  if (cleaned.length > 420) {
    cleaned = truncatePreservingDisclaimer(cleaned, repairNotes);
  }

  cleaned = cleaned.replace(/\n{3,}/g, '\n\n').trim();
  const lint = lintCreatorCaption(cleaned);
  const lintIssues = [...meta.issues, ...styleIssues, ...lint.issues];
  return {
    id: meta.id,
    style: safeStyle,
    label: meta.label,
    text: cleaned,
    lintPassed: lintIssues.length === 0,
    lintIssues,
    ...(repairNotes.length ? { repairNotes } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Batch 6: caption fragment guard                                     */
/*                                                                     */
/* Batch 5 human-take run: sound-off readability regressed 8 -> 4      */
/* because deterministic caption repairs (sharpest-phrase window       */
/* slicing) produced mid-phrase fragments ("cash melts a little       */
/* every", "thousand rupees idle for"). A repair that is not a         */
/* complete readable phrase must never reach the render: it falls      */
/* back to the original caption (or scene label), disclosed.           */
/* ------------------------------------------------------------------ */

// Words a caption may not END on: the phrase was cut mid-thought.
const DANGLING_END = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'so', 'yet', 'nor', 'for', 'of', 'to',
  'in', 'on', 'at', 'by', 'with', 'from', 'into', 'onto', 'over', 'under',
  'than', 'then', 'that', 'this', 'these', 'those', 'every', 'each', 'any',
  'some', 'no', 'your', 'my', 'his', 'her', 'their', 'our', 'its', 'is', 'are',
  'was', 'were', 'be', 'been', 'being', 'will', 'would', 'can', 'could',
  'should', 'must', 'has', 'have', 'had', 'do', 'does', 'did', 'if', 'when',
  'while', 'because', 'as', 'per', 'via', 'about', 'after', 'before', 'very',
  'more', 'most', 'single', 'just', 'only', 'even', 'still',
]);

// Words a caption may not START on (subordinators / connectives mean the
// clause it belonged to was cut away), unless the phrase still carries a
// complete main clause after a comma — repairs never produce that, so a
// leading subordinator is a fragment here.
const DANGLING_START = new Set([
  'and', 'or', 'but', 'so', 'because', 'that', 'which', 'who', 'whom',
  'while', 'when', 'if', 'than', 'then', 'as', 'for', 'with', 'into', 'onto',
  'of', 'to', 'a', 'an', 'every', 'each',
]);

// Bare transitive verbs a caption may not END on ("accounts earn" —
// earn what?). Intransitive endings ("cash melts", "prices rose") pass.
const TRANSITIVE_END = new Set([
  'earn', 'earns', 'lose', 'loses', 'pay', 'pays', 'charge', 'charges',
  'take', 'takes', 'give', 'gives', 'make', 'makes', 'keep', 'keeps',
  'eat', 'eats', 'ate', 'buy', 'buys', 'sell', 'sells', 'spend', 'spends',
  'save', 'saves', 'raise', 'raises', 'lower', 'lowers', 'beat', 'beats',
  'steal', 'steals', 'drain', 'drains', 'trap', 'traps', 'cost', 'costs',
  'add', 'adds', 'count', 'counts', 'hold', 'holds', 'leave', 'leaves',
  'build', 'builds', 'fix', 'fixes', 'hide', 'hides', 'show', 'shows',
]);

const GUARD_VERBISH =
  /\b(is|are|was|were|be|been|has|have|had|do|does|did|will|would|can|could|should|must|ate|rose|fell|lost|won|paid|kept|took|gave|made|left|grew|shrank|bought|sold|spent|earned|saved|died|broke|stole|burnt|burned)\b|\b(stop|keep|lose|pay|cost|eat|grow|shrink|rise|fall|raise|charge|take|give|make|leave|hold|wait|check|move|quit|skip|avoid|start|buy|sell|earn|spend|save|thank|follow|comment|share|watch|read|write|call|ask|tell|show|hide|break|fix|build|fail|win|beat|hurt|help|kill|steal|burn|melt|drain|leak|erode|trap|drop|climb|rot|lag|bite|cut|lock|sit|stand|run|walk|count|add|double|halve|lower|bleed|starve|crush|squeeze|punish|reward|work|matter|change|treat|use|think|believe|trust|fear|want|need|know|feel|look|seem|turn|become|pretend|ignore|chase|copy|pick|choose)(s|es|ed|ing)?\b/i;

// Deliberate verdict phrases need no verb: "₹4,000 gone", "two years
// wasted", "rent > raise", "no savings left".
const VERDICT_WORD =
  /\b(gone|lost|wasted|dead|over|enough|nothing|never|left|idle|parked|stuck|empty|broke|free|done|finished|zero|none|worse|better|bigger|smaller|higher|lower|faster|slower)\b/i;

const NUMBERISH =
  /[₹$]\s?[\d,]+|\d+(?:\.\d+)?\s?%|\b\d+\s?(lakh|crore|thousand|million|months?|years?|weeks?|days?|hours?|rupees?|times)\b|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore)\s+(percent|rupees?|months?|years?|weeks?|days?|hours?|times)\b/i;

export interface CaptionFragmentAssessment {
  complete: boolean;
  /** Plain-language reasons the phrase reads as a fragment (empty = complete). */
  reasons: string[];
}

function captionWords(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

function bareWord(word: string): string {
  return word.toLowerCase().replace(/^[^a-z0-9₹$%]+|[^a-z0-9₹$%]+$/gi, '');
}

/**
 * Is this on-screen caption a complete readable phrase sound-off?
 * Complete = carries a verb, or is a deliberate verdict/number phrase;
 * no dangling preposition/article/conjunction at either end; no
 * mid-phrase truncation marks; minimum meaningful length.
 */
export function assessCaptionFragment(rawText: string): CaptionFragmentAssessment {
  const text = (typeof rawText === 'string' ? rawText : '').trim().replace(/\s+/g, ' ');
  const reasons: string[] = [];
  if (!text) return { complete: false, reasons: ['caption is empty'] };
  // Sensitive/placeholder text is never a shippable complete phrase,
  // and reasons must not quote it back (first/last-word reasons below
  // would echo a trailing phone number).
  if (captionHasSensitivePattern(text)) {
    return { complete: false, reasons: ['caption carries a sensitive identifier pattern — withheld, never echoed'] };
  }
  if (captionIsPlaceholder(text)) {
    return { complete: false, reasons: ['caption is placeholder text — not a complete supplied phrase'] };
  }
  // The verb/verdict lists below are English-only: a complete Hindi
  // (or other Indic-script) phrase would misread as a fragment.
  // Disclose completeness as unmeasured instead of passing or
  // fragmenting it on English rules; a human read decides.
  if (/[\u0900-\u097f\u0980-\u09ff\u0a00-\u0a7f\u0a80-\u0aff\u0b00-\u0b7f\u0b80-\u0bff\u0c00-\u0c7f\u0c80-\u0cff\u0d00-\u0d7f]/.test(text)) {
    return {
      complete: false,
      reasons: ['Indic-script caption — fragment completeness unmeasured (English-only verb list); human read required'],
    };
  }

  const ws = captionWords(text);
  const first = bareWord(ws[0]);
  const last = bareWord(ws[ws.length - 1]);

  if (/[,;:—–-]$/.test(text) || /\.\.\.$|…$/.test(text)) {
    reasons.push('ends with a truncation mark (cut mid-phrase)');
  }
  const quotes = (text.match(/["“”]/g) ?? []).length;
  if (quotes % 2 === 1) reasons.push('unbalanced quote (cut mid-phrase)');
  if (DANGLING_START.has(first)) {
    reasons.push(`starts with "${first}" — the clause it belonged to was cut away`);
  }
  if (DANGLING_END.has(last)) {
    reasons.push(`ends on dangling "${last}" — phrase cut mid-thought`);
  }

  const hasVerb = GUARD_VERBISH.test(text);
  // Ending on a bare transitive verb = object cut away ("accounts
  // earn"), unless an earlier verb makes it the object noun
  // ("rent ate the raise").
  if (
    ws.length >= 2 &&
    TRANSITIVE_END.has(last) &&
    !ws.slice(0, -1).some((w) => GUARD_VERBISH.test(bareWord(w)))
  ) {
    reasons.push(`ends on transitive verb "${last}" with no object — phrase cut mid-thought`);
  }
  const hasVerdict = VERDICT_WORD.test(text) || /[<>]/.test(text);
  const hasNumber = NUMBERISH.test(text);

  // Minimum meaningful length: 3+ words, or a tight 2-word verdict /
  // imperative ("₹4,000 gone", "stop scrolling", "two years wasted" is 3).
  if (ws.length < 2) {
    reasons.push('single word — not a readable phrase');
  } else if (ws.length === 2) {
    // Tight 2-word phrases pass only as imperative ("stop scrolling"),
    // number+verdict ("₹4,000 gone"), or predicate verdict ("cash gone")
    // — not adjective+noun labels ("idle cash").
    const imperative =
      GUARD_VERBISH.test(first) &&
      (/(ing|ed)$/.test(last) || /^(today|now|early|first|again|here|there|back|down|up|out)$/.test(last));
    const predicateVerdict = VERDICT_WORD.test(last) && (hasNumber || !VERDICT_WORD.test(first));
    if (!imperative && !predicateVerdict) {
      reasons.push('two words with no verb or verdict — label, not a phrase');
    }
  }
  if (!hasVerb && !hasVerdict && !(hasNumber && ws.length >= 3)) {
    reasons.push('no verb and no verdict — noun label, not a complete phrase');
  }
  return { complete: reasons.length === 0, reasons };
}

export function isCompleteCaptionPhrase(text: string): boolean {
  return assessCaptionFragment(text).complete;
}

export interface GuardedCaptionRepair {
  caption: string;
  /** True when the repaired caption passed the fragment guard. */
  accepted: boolean;
  /** Disclosure when the repair was rejected and a fallback used. */
  disclosure: string | null;
}

/**
 * Fragment guard for any caption repair (captionLint sharpest-phrase,
 * generationQuality C1, future repair sites outside this module):
 * a repaired caption that is not a complete readable phrase falls back
 * to the original caption, else the scene label — never silently, the
 * disclosure says what was rejected and why.
 *
 * Batch 33 (batch32 strictCaptionRepair deduped here): the fallback
 * must itself be a complete phrase. Previously a fragment fallback
 * shipped anyway ("cash melts every" kept because the repair was
 * worse). Now, when neither repair nor fallback is complete, caption
 * is '' — nothing ships — and the disclosure names both fragments.
 * Callers must treat '' as blocked, not as an empty-but-fine caption.
 */
export function guardCaptionRepair(args: {
  original: string;
  repaired: string | null | undefined;
  sceneLabel?: string;
}): GuardedCaptionRepair {
  const safe = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
  const usable = (v: string): boolean =>
    !!v && !captionHasSensitivePattern(v) && !captionIsPlaceholder(v);
  // Batch 103: getter-safe snapshot — a throwing repaired/
  // original/sceneLabel getter blocks generic, never throws
  // echoing and never accepts the repair.
  let rawRepaired = '';
  let rawOriginal = '';
  let rawLabel = '';
  let corrupt = false;
  try {
    rawRepaired = safe(args?.repaired);
    rawOriginal = safe(args?.original);
    rawLabel = safe(args?.sceneLabel);
  } catch {
    corrupt = true;
  }
  if (corrupt) {
    return {
      caption: '',
      accepted: false,
      disclosure: 'Caption repair withheld — input corrupt (unmeasured), never echoed; empty caption must not ship.',
    };
  }
  const repaired = usable(rawRepaired) ? rawRepaired : '';
  const fallback = usable(rawOriginal) ? rawOriginal
    : usable(rawLabel) ? rawLabel : '';
  const fallbackName = usable(rawOriginal) ? 'original caption' : 'scene label';
  const withheldSensitive =
    [rawRepaired, rawOriginal, rawLabel].some(
      (v) => !!v && (captionHasSensitivePattern(v) || captionIsPlaceholder(v)),
    );
  if (repaired && assessCaptionFragment(repaired).complete) {
    return { caption: repaired, accepted: true, disclosure: null };
  }
  const rejected = repaired
    ? `Caption repair "${repaired}" rejected as a fragment (${assessCaptionFragment(repaired).reasons.join('; ')}); `
    : withheldSensitive
      ? 'Caption repair/fallback withheld (sensitive or placeholder text, never echoed); '
      : 'No caption repair supplied; ';
  if (!fallback) {
    return {
      caption: '',
      accepted: false,
      disclosure: `${rejected}no fallback exists — empty caption must not ship.`,
    };
  }
  const fb = assessCaptionFragment(fallback);
  if (!fb.complete) {
    return {
      caption: '',
      accepted: false,
      disclosure:
        `${rejected}fallback ${fallbackName} "${fallback}" is also a fragment ` +
        `(${fb.reasons.join('; ')}) — nothing ships until a complete caption is supplied.`,
    };
  }
  return {
    caption: fallback,
    accepted: false,
    disclosure: repaired || withheldSensitive
      ? `${rejected}kept ${fallbackName} "${fallback}" instead.`
      : null,
  };
}

/**
 * Caption-band contrast (batch 6): white caption text over a black
 * backing band of the given alpha, worst case bright stock (near-white
 * background). Returns the WCAG contrast ratio of the composited band.
 * alpha 0.30 (the old serverRender cap) yields ~2.3:1 on bright stock —
 * unreadable sound-off; >= 0.55 yields >= ~5:1.
 */
export function captionBandContrastRatio(backingAlpha: number, backgroundSrgb = 0.95): number {
  // Out-of-range alpha/background is corrupt measurement, not a value
  // to clamp: alpha 2 used to clamp to a perfect 21:1 and alpha -1 to
  // a passable-looking 1.11. Report 1:1 (no contrast proven) so every
  // `< 4.5` readability check blocks until the input is re-measured.
  if (
    !Number.isFinite(backingAlpha) || backingAlpha < 0 || backingAlpha > 1 ||
    !Number.isFinite(backgroundSrgb) || backgroundSrgb < 0 || backgroundSrgb > 1
  ) {
    return 1;
  }
  const alpha = backingAlpha;
  const composited = (1 - alpha) * backgroundSrgb;
  const linear = composited <= 0.04045 ? composited / 12.92 : Math.pow((composited + 0.055) / 1.055, 2.4);
  // White text luminance 1.0.
  return 1.05 / (linear + 0.05);
}

/** Minimum band alpha for >= 4.5:1 white-text contrast on bright stock. */
export const MIN_CAPTION_BACKING_ALPHA = 0.55;
