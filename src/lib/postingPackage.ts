/**
 * Batch 21F — beyond-competitor posting package (dry, approval-gated).
 *
 * Hook A/B variants, cover/thumbnail variant specs and a posting
 * package (caption draft + niche-bound hashtags + cover choice).
 * Everything is a DRAFT for human approval: `autoPublishEnabled: false`
 * everywhere, nothing posts, no provider/network/quota.
 *
 * Honesty rules:
 * - Variants are rearrangements of the SUPPLIED stake only. No number,
 *   result or claim is invented: a digit appears in a variant only if
 *   it was in the supplied stake/payoff text. An empty/thin stake
 *   (<3 real words) produces NO hook, cover or caption at all —
 *   template framing around nothing is an invented claim.
 * - Hashtags come only from the caller-supplied niche vocabulary.
 *   Trend-claim tags (viral, fyp, trending, foryou…) are rejected even
 *   if supplied, including digit/punctuation/invisible-character
 *   variants (#viral2026, #fyp!, ZWJ-padded) — ProofCut has no live
 *   trend data here and must not present an invented trend as real.
 * - Cover text is ≤4 words; longer hook text is shortened by taking
 *   its first 4 content words and the truncation is disclosed.
 * - Cover geometry respects the grid-crop safe band (rows 480–1640
 *   on 1080×1920) and the cover∩safe text box (y 480–1248).
 */
import { scoreHookText, type HookBreakdown } from './clipFinder';
import { COVER_BAND, TEXT_SAFE_INSETS } from './layoutSafeZones';
import {
  hasClearanceClaim, hasGuaranteeClaim, hasSensitiveIdentifier,
} from './proofCard';

export const POSTING_PACKAGE_VERSION = 'posting-package-v1-2026-12-14-batch21';

export interface StakeInput {
  /** The specific stake, in the creator's words (may contain the number). */
  stakeText: string;
  /** Optional myth/enemy the stance argues against, supplied only. */
  mythText?: string;
  /** Optional payoff line, supplied only. */
  payoffText?: string;
  niche: string;
  /** Optional topic; single-line only, never spliced into drafts. */
  topic?: string;
  /** Allowed hashtag vocabulary for this niche (without '#'). */
  nicheHashtags: string[];
  /**
   * Batch 35: caller attests myth/payoff text is creator-supplied.
   * Without it, myth/payoff figures not already in the stake are
   * withheld instead of spliced into hooks/caption unattested.
   */
  attestMythPayoffSupplied?: boolean;
}

export type HookVariantShape = 'verdict' | 'question' | 'stake_first';

export interface HookVariant {
  id: string;
  shape: HookVariantShape;
  text: string;
  hook: HookBreakdown;
  /** Tournament-ready: same scorer as clip finder, rank within set. */
  tournamentRank: number;
  inventedClaim: false;
  note: string;
}

/** Invisible/format characters that must not pad a stake or launder a tag. */
const INVISIBLE_CHARS = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]/g;

export function stripInvisibleChars(text: string): string {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(INVISIBLE_CHARS, '');
}

function cleanSentence(text: string): string {
  return stripInvisibleChars(typeof text === 'string' ? text : '').trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
}

/**
 * Batch 77 (batch76 hunt #6): input bounds. A stake/myth/payoff is
 * a line, not a document; oversize text is withheld whole (never
 * truncated — cutting a tail could cut a negation and invent a
 * claim), the niche is never echoed unbounded in notes, and
 * hashtag lists/tags are capped so rejected echoes stay bounded.
 */
export const POSTING_STAKE_MAX_CHARS = 280;
export const POSTING_SIDE_TEXT_MAX_CHARS = 280;
export const POSTING_NICHE_MAX_CHARS = 60;
export const POSTING_TOPIC_MAX_CHARS = 120;
export const POSTING_HASHTAG_MAX_CHARS = 50;
export const POSTING_HASHTAG_LIST_MAX = 50;
const POSTING_VOCABULARY_MAX = 100;

/**
 * Digit-folded sensitive screen (batch77): proofCard folds the
 * common Indic/Arabic/fullwidth digit scripts, but its phone-run
 * separators miss "(৯৮৭) ৬৫৪.৩২১০" (Bengali digits, parenthesised
 * and dot-separated), which shipped in the caption. Fold every
 * Unicode decimal-digit block, then read runs across space/dot/
 * dash/parenthesis separators. A currency-anchored amount keeps
 * proofCard's exemption unless sensitive context names it.
 */
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
function foldAllDigits(text: string): string {
  return text.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
}
const SENSITIVE_CONTEXT =
  /\b(account|acct|phone|mobile|whatsapp|call|card|aadhaar|aadhar|otp|cvv|password|ifsc|upi)\b/i;
/**
 * Batch 99 (batch98 hunt #1): owner-fold squash — homoglyph/leet
 * spellings and separator-squashed forms read as the words they
 * imitate, so a bare secret/token label ("secret hunter2",
 * "token abc123", hashtag "secret_hunter2"/"tokenabc123") and a
 * spelled-out phone are sensitive, withheld whole. Boolean only.
 */
const POSTING_HOMOGLYPHS: Record<string, string> = {
  '\u0430': 'a', '\u03b1': 'a', '\u0435': 'e', '\u03b5': 'e',
  '\u043e': 'o', '\u03bf': 'o', '\u0440': 'p', '\u0441': 'c',
  '\u0445': 'x', '\u0443': 'y', '\u0456': 'i', '\u0455': 's',
  '\u0410': 'a', '\u0415': 'e', '\u041e': 'o', '\u0420': 'p',
  '\u0421': 'c', '\u0425': 'x',
};
const squashPosting = (t: string): string =>
  foldAllDigits(stripInvisibleChars(t))
    .replace(/./gu, (ch) => POSTING_HOMOGLYPHS[ch] ?? ch)
    .toLowerCase()
    .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
    .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/@/g, 'a').replace(/\$/g, 's')
    .replace(/[^a-z]/g, '');
const POSTING_SPELLED_PHONE =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._/;:-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const POSTING_CREDENTIAL_SQUASH = /secret|token|password|apikey/;
export function hasPostingSensitiveText(text: unknown): boolean {
  if (typeof text !== 'string' || !text) return false;
  if (hasSensitiveIdentifier(text)) return true;
  if (POSTING_SPELLED_PHONE.test(text)
    || POSTING_CREDENTIAL_SQUASH.test(squashPosting(text))) return true;
  const folded = foldAllDigits(stripInvisibleChars(text));
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)) return true;
  for (const m of folded.matchAll(/\+?\(?\d[\d ().-]{7,}\d\)?/g)) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length < 9) continue;
    const before = folded.slice(Math.max(0, m.index - 24), m.index);
    const after = folded.slice(m.index + m[0].length, m.index + m[0].length + 16);
    const currencyAnchored = /[₹$€£]\s?$|\b(rs|inr|usd|eur|gbp)\.?\s?$/i.test(before)
      || /^\s?(rupees?|dollars?|percent|%|lakh|crore|thousand|million|billion)\b/i.test(after);
    if (currencyAnchored && !SENSITIVE_CONTEXT.test(before)) continue;
    return true;
  }
  return false;
}

/**
 * Guarantee/clearance claim screen (batch77): stake, myth and
 * payoff carrying a guarantee or rights-clearance claim are
 * withheld exactly like sensitive text — today they shipped in
 * hooks/caption/cover under inventedClaim:false framing, which
 * presented an unverifiable promise as a supplied fact. Leet and
 * invisible-split spellings do not launder it. Boolean only; the
 * matched text is never echoed.
 */
const GUARANTEE_LEET = /\bguar[a4]ntee[ds]?\b|\bguarantee[ds]?\b/i;
const CLEARANCE_EXTRA =
  /\b(?:all\s+)?rights[-\s]clear(?:ed)?\b|\bclearance\s+(?:is\s+)?(?:granted|given|confirmed|obtained|complete)\b|\bcleared\s+for\s+(?:commercial|use|agency|client)\b|\bfully\s+cleared\b|\blicen[cs]e\s+cleared\b/i;
// Batch 99 (batch98 hunt #1): guaranteeing and other guarantee
// inflections, leet clearance (cl34red, rights cl34red) and
// disregard/forget/override injection shipped in hooks/caption.
// Squash catches inflections/separator/leet/homoglyph forms;
// leet-obfuscated standalone "cleared" is a claim spelling (the
// plain word alone stays ordinary prose).
const POSTING_CLAIM_SQUASH =
  /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commerciallycleared|licencecleared|licensecleared|clearancegranted|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse/;
const POSTING_LEET_CLEARED = /\b(?=[a-z0-9@$]*[0-9@$])cl[ae34]{2}r[ae3]d\b/i;
const POSTING_INJECTION =
  /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
export function hasPostingClaimText(text: unknown): boolean {
  if (typeof text !== 'string' || !text) return false;
  const read = stripInvisibleChars(text);
  const flat = read.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  return hasGuaranteeClaim(read) || hasClearanceClaim(read)
    || GUARANTEE_LEET.test(read) || CLEARANCE_EXTRA.test(read)
    || POSTING_CLAIM_SQUASH.test(squashPosting(text))
    || POSTING_LEET_CLEARED.test(read)
    || POSTING_INJECTION.test(read) || POSTING_INJECTION.test(flat);
}
const hasWithheldText = (text: string): boolean =>
  hasPostingSensitiveText(text) || hasPostingClaimText(text);

/**
 * Getter-safe snapshots (batch77): every exported entry point
 * reads caller fields once, inside a try, and fails closed on a
 * throwing getter — a corrupt input produces no hook, cover,
 * caption or hashtag, never a throw and never an echo.
 */
interface SafeStakeInput {
  stakeText: unknown; mythText: unknown; payoffText: unknown;
  niche: unknown; topic: unknown; nicheHashtags: unknown;
  attestMythPayoffSupplied: unknown; corrupt: boolean;
}
function readStakeInput(input: unknown): SafeStakeInput {
  const empty: SafeStakeInput = {
    stakeText: undefined, mythText: undefined, payoffText: undefined,
    niche: undefined, topic: undefined, nicheHashtags: undefined,
    attestMythPayoffSupplied: undefined, corrupt: true,
  };
  if (!input || typeof input !== 'object') return empty;
  try {
    const rec = input as Record<string, unknown>;
    return {
      stakeText: rec.stakeText, mythText: rec.mythText,
      payoffText: rec.payoffText, niche: rec.niche, topic: rec.topic,
      nicheHashtags: rec.nicheHashtags,
      attestMythPayoffSupplied: rec.attestMythPayoffSupplied,
      corrupt: false,
    };
  } catch { return empty; }
}
interface SafeArray { items: unknown[]; truncated: boolean; corrupt: boolean }
function readArray(value: unknown, max: number): SafeArray {
  if (!Array.isArray(value)) return { items: [], truncated: false, corrupt: false };
  try {
    const length = value.length;
    const items: unknown[] = [];
    for (let i = 0; i < Math.min(length, max); i++) items.push(value[i]);
    return { items, truncated: length > max, corrupt: false };
  } catch { return { items: [], truncated: false, corrupt: true }; }
}

const PLACEHOLDER_TEXT = /\[[^\]]*\]|\{[^}]*\}|【[^】]*】|〔[^〕]*〕|〈[^〉]*〉|_{2,}|\b(x{2,}|n\/a|tbd|todo|placeholder)\b/i;
const BIDI_TEXT = /[\u061c\u202a-\u202e\u2066-\u206f]/;
function digitsOf(text: string): string[] {
  const folded = foldAllDigits(text);
  return [...folded.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
}
/** Myth/payoff usable only when real text and its figures are attested. */
function suppliedSideText(input: SafeStakeInput, field: 'mythText' | 'payoffText'): string | null {
  const raw = input[field];
  if (typeof raw !== 'string' || !raw.trim()) return null;
  if (raw.length > POSTING_SIDE_TEXT_MAX_CHARS
    || PLACEHOLDER_TEXT.test(raw) || BIDI_TEXT.test(raw) || /[\r\n]/.test(raw)
    || hasWithheldText(raw)) return null;
  const stakeDigits = new Set(digitsOf(typeof input.stakeText === 'string' ? input.stakeText : ''));
  const extra = digitsOf(raw).filter((d) => !stakeDigits.has(d));
  if (extra.length && input.attestMythPayoffSupplied !== true) return null;
  return cleanSentence(raw);
}
export function withheldSideText(input: StakeInput): string[] {
  const safe = readStakeInput(input);
  if (safe.corrupt) return [];
  const out: string[] = [];
  for (const field of ['mythText', 'payoffText'] as const) {
    const raw = safe[field];
    if (typeof raw === 'string' && raw.trim() && suppliedSideText(safe, field) === null) {
      out.push(`${field} withheld: placeholder/bidi/multi-line/sensitive/guarantee/clearance/oversize text or figure(s) not in the stake without exact-boolean creator-supplied attestation — not spliced into hooks/caption`);
    }
  }
  return out;
}

/**
 * A stake is usable only when the creator actually supplied one:
 * at least 3 real words after invisible characters are stripped
 * (batch33 source fix). Batch32 pinned an empty stake producing a
 * tournament-ranked #1 hook ("…Here's the part nobody tells you")
 * with inventedClaim:false — framing templates around nothing are
 * an invented claim, so no variant is produced at all below this.
 */
export function hasUsableStake(stakeText: unknown): stakeText is string {
  return (
    typeof stakeText === 'string' &&
    stakeText.length <= POSTING_STAKE_MAX_CHARS &&
    !PLACEHOLDER_TEXT.test(stakeText) &&
    !BIDI_TEXT.test(stakeText) &&
    !/[\r\n]/.test(stakeText) &&
    !hasWithheldText(stakeText) &&
    cleanSentence(stakeText).split(/\s+/).filter(Boolean).length >= 3
  );
}

function capitalise(text: string): string {
  return text.length ? text[0].toUpperCase() + text.slice(1) : text;
}

/**
 * Three hook variants from the same stake, different shapes:
 * verdict (stance first), question (curiosity gap, no answer given),
 * stake-first (the concrete stake leads). Templates only reframe the
 * supplied words — see `inventedClaim: false` and the digit guard in
 * tests. Ranked with the clip-finder hook scorer for tournament use;
 * ranking is a dry proxy (n=1), not a performance prediction.
 */
export function planHookVariants(input: StakeInput): HookVariant[] {
  // No supplied stake => no hooks. Never rank template framing
  // around an empty/thin stake as a tournament winner. A
  // guarantee/clearance/sensitive/oversize stake is likewise no
  // stake at all — no variant may carry it under inventedClaim
  // framing (batch77).
  const safe = readStakeInput(input);
  if (safe.corrupt || !hasUsableStake(safe.stakeText)) return [];
  const stake = cleanSentence(safe.stakeText);
  const myth = suppliedSideText(safe, 'mythText');
  const raw: { shape: HookVariantShape; text: string; note: string }[] = [
    {
      shape: 'verdict',
      text: myth ? `${capitalise(myth)} is wrong. ${capitalise(stake)}.` : `${capitalise(stake)}. Here's the part nobody tells you.`,
      note: myth ? 'verdict against the supplied myth, stake as evidence' : 'verdict shape; no myth supplied, contrarian frame only',
    },
    {
      shape: 'question',
      text: `Why does nobody talk about this: ${stake.charAt(0).toLowerCase() + stake.slice(1)}?`,
      note: 'question shape; stake stated, explanation withheld for the reel',
    },
    {
      shape: 'stake_first',
      text: `${capitalise(stake)} — and it changed how I do this.`,
      note: 'stake-first shape; concrete stake leads, story turn promised',
    },
  ];
  const scored = raw.map((v, i) => ({
    id: `hook-variant-${v.shape}`,
    shape: v.shape,
    text: v.text,
    hook: scoreHookText(v.text),
    tournamentRank: 0,
    inventedClaim: false as const,
    note: v.note,
    _i: i,
  }));
  [...scored]
    .sort((a, b) => b.hook.score - a.hook.score || a._i - b._i)
    .forEach((v, rank) => {
      v.tournamentRank = rank + 1;
    });
  return scored.map(({ _i, ...v }) => v);
}

export interface CoverVariant {
  id: string;
  kind: 'hook_text' | 'stake_number' | 'question';
  /** ≤4 words, enforced. */
  text: string;
  wordCount: number;
  truncated: boolean;
  frameTimeSec: number;
  /** Text box on 1080×1920, inside cover band 480–1640 ∩ safe zone. */
  textBox: { x: number; y: number; right: number; bottom: number };
  gridCropSafeBand: { top: number; bottom: number };
  note: string;
}

const COVER_STOPWORDS = new Set(['the', 'a', 'an', 'and', 'or', 'to', 'of', 'is', 'it', 'this', 'that', 'here', "here's", 'nobody', 'tells', 'you']);

function coverText(source: string): { text: string; truncated: boolean } {
  const words = cleanSentence(source).split(/\s+/).filter(Boolean);
  if (words.length <= 4) return { text: words.join(' '), truncated: false };
  const content = words.filter((w) => !COVER_STOPWORDS.has(w.toLowerCase().replace(/[^a-z']/g, '')));
  const picked = (content.length >= 2 ? content : words).slice(0, 4);
  return { text: picked.join(' '), truncated: true };
}

/**
 * Cover/thumbnail variant specs. Text sits in the cover∩safe box
 * (x 120–888, y 480–1248) so the profile-grid crop (rows 480–1640)
 * and platform UI overlays cannot eat it.
 */
export function planCoverVariants(
  input: StakeInput,
  hookVariants: HookVariant[],
  frameTimesSec: number[] = [0.5, 1.5, 3],
): CoverVariant[] {
  const textBox = {
    x: TEXT_SAFE_INSETS.left,
    y: COVER_BAND.top,
    right: 1080 - TEXT_SAFE_INSETS.right,
    bottom: 1920 - TEXT_SAFE_INSETS.bottom,
  };
  // Batch 35 (batch34 hunt): caller-supplied hook variants are
  // untrusted — a forged verdict hook ("Won 999999 rupees
  // guaranteed") rode straight onto the cover. Covers are built
  // only from hooks regenerated here from the supplied stake;
  // supplied variants that do not match regeneration are ignored.
  const safe = readStakeInput(input);
  if (safe.corrupt || !hasUsableStake(safe.stakeText)) return [];
  const hooks = planHookVariants(input);
  const byShape = (shape: HookVariantShape) => hooks.find((v) => v.shape === shape);
  const sources: { kind: CoverVariant['kind']; source: string; note: string }[] = [
    { kind: 'hook_text', source: byShape('verdict')?.text ?? safe.stakeText, note: 'verdict hook as cover text' },
    { kind: 'stake_number', source: safe.stakeText, note: 'stake itself; number leads if the stake carries one' },
    { kind: 'question', source: byShape('question')?.text ?? safe.stakeText, note: 'question hook as cover text' },
  ];
  // Getter-safe frame read (batch77): a throwing frame element
  // drops every cover rather than throwing.
  const frameRead = readArray(frameTimesSec, 3);
  if (frameRead.corrupt) return [];
  const frames = frameRead.items;
  return sources.flatMap((s, i) => {
    const { text, truncated } = coverText(typeof s.source === 'string' ? s.source : '');
    // An empty cover is not a variant (batch32 pinned cover text ''
    // from an empty stake); drop it instead of shipping a blank.
    if (!text.trim()) return [];
    // Corrupt/missing frame time drops the variant — Infinity,
    // negative and NaN times were carried verbatim (batch34), and
    // a default time would be invented.
    const frameTimeSec = frames[i] as number;
    if (!Number.isFinite(frameTimeSec) || frameTimeSec < 0 || frameTimeSec > 600) return [];
    return [{
      id: `cover-${s.kind}`,
      kind: s.kind,
      text,
      wordCount: text.split(/\s+/).filter(Boolean).length,
      truncated,
      frameTimeSec,
      textBox,
      gridCropSafeBand: { top: COVER_BAND.top, bottom: COVER_BAND.bottom },
      note: truncated ? `${s.note}; shortened to ≤4 words (truncation disclosed)` : s.note,
    }];
  });
}

/** Tags that claim a trend ProofCut cannot verify here. Always rejected. */
const TREND_CLAIM_TAG_SET = new Set([
  'viral', 'fyp', 'foryou', 'foryoupage', 'trending', 'trend', 'viralvideo',
  'explorepage', 'reelsviral', 'goviral', 'blowup', 'algorithm',
]);
// Batch57 (batch56 hunt item 7): the exported set used to be the
// live logic set, so TREND_CLAIM_TAGS.add('finance') made
// guardHashtags reject a legit niche tag as a trend claim (and
// .delete('viral') would have un-rejected one). Logic consults the
// private set above; the export is a frozen read-only view whose
// mutators throw — same pattern as humanVoice KNOWN_VOICE_PATHS.
class FrozenTrendClaimTags extends Set<string> {
  add(): this {
    throw new TypeError('TREND_CLAIM_TAGS is frozen — trend-claim tags are fixed at build time');
  }
  delete(): boolean {
    throw new TypeError('TREND_CLAIM_TAGS is frozen — trend-claim tags are fixed at build time');
  }
  clear(): void {
    throw new TypeError('TREND_CLAIM_TAGS is frozen — trend-claim tags are fixed at build time');
  }
}
export const TREND_CLAIM_TAGS: ReadonlySet<string> = (() => {
  const frozen = new FrozenTrendClaimTags();
  for (const tag of TREND_CLAIM_TAG_SET) Set.prototype.add.call(frozen, tag);
  return Object.freeze(frozen);
})();

export interface HashtagGuardResult {
  accepted: string[];
  rejected: { tag: string; reason: string }[];
}

/**
 * Canonical tag form for comparison: NFKD (full-width/compatibility
 * forms fold), combining marks and invisible characters (ZWJ/ZWNJ,
 * BOM, bidi controls…) stripped, leading '#'s dropped, lowercased.
 * Digits/punctuation are KEPT so validity/trend checks see them.
 */
export function normalizeHashtagTag(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  // Bounded scan (batch77): an overlong raw tag is never scanned
  // or echoed whole; the guard rejects it as oversize.
  if (raw.length > POSTING_HASHTAG_MAX_CHARS * 4) return '';
  return stripInvisibleChars(raw).trim().replace(/^#+/, '').trim().toLowerCase();
}

/**
 * Trend-claim detection that variants cannot launder (batch33 source
 * fix; batch32 pinned '#viral2026', '#fyp!' and ZWJ-padded tags
 * being accepted when supplied in the niche vocabulary): a trend
 * root followed by digits and/or a [_!.-] suffix is still the same
 * trend claim. Separators inside the root ('for_you', 'f.y.p') are
 * folded before matching. Batch 77: leet spellings fold too —
 * 'v1ral'/'vir4l' from supplied vocabulary shipped as accepted
 * tags; 1/4/0/3/5/7/@/$ read as the letters they imitate.
 */
const TREND_ROOT_PATTERN =
  /^(viral|fyp|foryou|foryoupage|trending|trend|viralvideo|explorepage|reelsviral|goviral|blowup|algorithm)(?:\d.*|[_!.-].*)?$/;
const leetFoldTag = (tag: string): string => tag
  .replace(/1/g, 'i').replace(/4/g, 'a').replace(/0/g, 'o')
  .replace(/3/g, 'e').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/@/g, 'a').replace(/\$/g, 's');
export function isTrendClaimTag(raw: unknown): boolean {
  const tag = normalizeHashtagTag(raw).replace(/\s+/g, '');
  if (!tag) return false;
  for (const form of [tag, leetFoldTag(tag)]) {
    if (TREND_CLAIM_TAG_SET.has(form) || TREND_ROOT_PATTERN.test(form)) return true;
    const folded = form.replace(/[_!.-]+/g, '');
    if (TREND_CLAIM_TAG_SET.has(folded) || TREND_ROOT_PATTERN.test(folded)) return true;
  }
  return false;
}

/**
 * Guarantee/clearance tags (batch77): '#guaranteedreturns' and
 * '#guar4nteed' from supplied vocabulary shipped in the caption.
 * A guarantee/clearance claim is not a niche tag, whatever the
 * vocabulary says; separator/leet forms fold before matching.
 */
export function isGuaranteeClaimTag(raw: unknown): boolean {
  const tag = normalizeHashtagTag(raw).replace(/\s+/g, '');
  if (!tag) return false;
  const folded = leetFoldTag(tag).replace(/[_!.-]+/g, '');
  // Batch 99: leet clearance tags (#cl34red, #rightscl34red)
  // fold to a "cleared" compound — same claim, rejected masked.
  // Secret/token tags reject masked via hasPostingSensitiveText.
  return /guarantee/.test(folded)
    || /cleared/.test(folded)
    || /(?:all)?rightscleared|fullycleared|clearancegranted|licen[cs]ecleared|clearedfor(?:commercial|use)/.test(folded);
}

/**
 * Invented-trend guard: a hashtag is accepted only if it is in the
 * supplied niche vocabulary AND is not a trend claim AND is a single
 * valid tag (letters/numbers/underscore). Anything else — including
 * plausible-sounding tags the model might invent, and trend variants
 * smuggled through the vocabulary itself — is rejected with the
 * reason recorded. Batch 77: guarantee/clearance tags reject too,
 * tag/list lengths are bounded, sensitive/oversize/guarantee tags
 * are masked in the rejected echo, and getter-corrupt lists fail
 * closed (nothing accepted) instead of throwing.
 */
export function guardHashtags(proposed: string[], nicheHashtags: string[]): HashtagGuardResult {
  const proposedRead = readArray(proposed, POSTING_HASHTAG_LIST_MAX);
  const vocabRead = readArray(nicheHashtags, POSTING_VOCABULARY_MAX);
  if (proposedRead.corrupt || vocabRead.corrupt) {
    return {
      accepted: [],
      rejected: [{ tag: '•••', reason: 'corrupt hashtag input (throwing getter) — no tag is shipped or echoed' }],
    };
  }
  const allowed = new Set(
    vocabRead.items
      .map((t) => normalizeHashtagTag(t).replace(/\s+/g, ''))
      .filter((t) => t.length >= 1 && t.length <= POSTING_HASHTAG_MAX_CHARS),
  );
  const accepted: string[] = [];
  const rejected: { tag: string; reason: string }[] = [];
  if (proposedRead.truncated || vocabRead.truncated) {
    rejected.push({
      tag: '•••',
      reason: `hashtag list oversize (cap ${POSTING_HASHTAG_LIST_MAX} proposed / ${POSTING_VOCABULARY_MAX} vocabulary) — tags beyond the cap are not shipped`,
    });
  }
  for (const raw of proposedRead.items) {
    if (typeof raw === 'string' && raw.length > POSTING_HASHTAG_MAX_CHARS * 4) {
      rejected.push({ tag: '•••', reason: `oversize hashtag (cap ${POSTING_HASHTAG_MAX_CHARS} chars) — never shipped or echoed whole` });
      continue;
    }
    const tag = normalizeHashtagTag(raw).replace(/\s+/g, '');
    if (!tag) continue;
    if (tag.length > POSTING_HASHTAG_MAX_CHARS) {
      rejected.push({ tag: '•••', reason: `oversize hashtag (cap ${POSTING_HASHTAG_MAX_CHARS} chars) — never shipped or echoed whole` });
    } else if (hasPostingSensitiveText(tag)) {
      rejected.push({ tag: '•••', reason: 'sensitive identifier shaped tag — never shipped or echoed' });
    } else if (isGuaranteeClaimTag(tag)) {
      rejected.push({ tag: '•••', reason: 'guarantee/clearance-claim tag — an unverifiable promise is never shipped as a niche tag (leet/separators do not launder it)' });
    } else if (isTrendClaimTag(tag)) {
      rejected.push({ tag, reason: 'trend-claim tag — no live trend data; never presented as a real trend (digits/punctuation/invisible/leet characters do not launder it)' });
    } else if (!/^[\p{L}\p{N}_]+$/u.test(tag)) {
      rejected.push({ tag, reason: 'not a single valid hashtag (letters, numbers and underscore only)' });
    } else if (!allowed.has(tag)) {
      rejected.push({ tag, reason: 'not in supplied niche vocabulary — invented tags are not shipped' });
    } else if (!accepted.includes(`#${tag}`)) {
      accepted.push(`#${tag}`);
    }
  }
  return { accepted, rejected };
}

export interface PostingPackage {
  version: string;
  status: 'pending_creator_approval';
  autoPublishEnabled: false;
  draftDisclosure: string;
  hookVariants: HookVariant[];
  coverVariants: CoverVariant[];
  /** Draft choice = tournament winner's cover; human may override. */
  coverChoiceId: string;
  captionDraft: string;
  hashtags: string[];
  rejectedHashtags: { tag: string; reason: string }[];
  notes: string[];
}

/**
 * Assemble the approval-gated posting package. Caption is drafted from
 * the supplied stance (stake + payoff) only — no invented results,
 * no call-to-action promising outcomes. Hashtags: first ≤5 accepted
 * niche tags; proposed tags beyond the vocabulary are rejected.
 */
export function buildPostingPackage(
  input: StakeInput,
  options: { proposedHashtags?: string[]; frameTimesSec?: number[]; attestMythPayoffSupplied?: boolean } = {},
): PostingPackage {
  // Getter-safe snapshots (batch77): caller fields are read once;
  // a throwing getter fails closed to an empty draft package —
  // pending_creator_approval, autoPublishEnabled false, nothing
  // shipped or echoed — instead of throwing.
  const safe = readStakeInput(input);
  let optProposed: unknown; let optFrames: unknown;
  let optAttest: unknown; let optionsCorrupt = false;
  if (options && typeof options === 'object') {
    try {
      const rec = options as Record<string, unknown>;
      optProposed = rec.proposedHashtags;
      optFrames = rec.frameTimesSec;
      optAttest = rec.attestMythPayoffSupplied;
    } catch { optionsCorrupt = true; }
  }
  const effective: SafeStakeInput = {
    ...safe,
    attestMythPayoffSupplied: optAttest === true
      ? true : safe.attestMythPayoffSupplied,
  };
  // Plain snapshot object for the sub-planners, so a getter that
  // changes its answer between reads cannot split caption/hooks.
  const plainInput = {
    stakeText: effective.stakeText, mythText: effective.mythText,
    payoffText: effective.payoffText, niche: effective.niche,
    topic: effective.topic, nicheHashtags: effective.nicheHashtags,
    attestMythPayoffSupplied: effective.attestMythPayoffSupplied,
  } as StakeInput;
  const usableStake = !safe.corrupt && hasUsableStake(safe.stakeText);
  const hookVariants = usableStake ? planHookVariants(plainInput) : [];
  const coverVariants = usableStake
    ? planCoverVariants(plainInput, hookVariants, optFrames as number[] | undefined)
    : [];
  const winner = hookVariants.find((v) => v.tournamentRank === 1) ?? hookVariants[0];
  const coverChoice =
    coverVariants.find((c) =>
      winner?.shape === 'question' ? c.kind === 'question' : winner?.shape === 'stake_first' ? c.kind === 'stake_number' : c.kind === 'hook_text',
    ) ?? coverVariants[0];

  const guard = safe.corrupt || optionsCorrupt
    ? {
        accepted: [] as string[],
        rejected: [{ tag: '•••', reason: 'corrupt posting input (throwing getter) — no tag is shipped or echoed' }],
      }
    : guardHashtags(
        (optProposed ?? safe.nicheHashtags) as string[],
        safe.nicheHashtags as string[],
      );
  const hashtags = guard.accepted.slice(0, 5);

  // No usable stake => no caption is invented around nothing; the
  // draft stays empty and the note below says what is owed. A
  // guarantee/clearance stake or payoff never reaches the caption
  // (batch77) — withheld like sensitive text, framing honest.
  const captionParts: string[] = [];
  if (usableStake) {
    captionParts.push(`${capitalise(cleanSentence(safe.stakeText as string))}.`);
    const payoff = suppliedSideText(effective, 'payoffText');
    if (payoff) {
      captionParts.push(`${capitalise(payoff)}.`);
    }
    captionParts.push('Full breakdown in the reel — save it for when you need it.');
    if (hashtags.length) captionParts.push(hashtags.join(' '));
  }

  const frameRead = optFrames === undefined
    ? null : readArray(optFrames, 21);
  const framesCorrupt = optFrames !== undefined && (
    !Array.isArray(optFrames) || frameRead === null || frameRead.corrupt
    || frameRead.truncated || frameRead.items.length > 20
    || frameRead.items.some(
      (v) => !Number.isFinite(v as number) || (v as number) < 0 || (v as number) > 600)
  );
  const nicheEcho = typeof safe.niche === 'string'
    && safe.niche.length <= POSTING_NICHE_MAX_CHARS
    && !/[\r\n]/.test(safe.niche) && !BIDI_TEXT.test(safe.niche)
    && stripInvisibleChars(safe.niche) === safe.niche
    && !hasWithheldText(safe.niche)
    ? safe.niche : 'withheld';

  return {
    version: POSTING_PACKAGE_VERSION,
    status: 'pending_creator_approval',
    autoPublishEnabled: false,
    draftDisclosure:
      'DRAFT posting package for human approval — caption, cover and hashtags are proposals from the supplied stake/niche only; nothing has been posted and nothing auto-posts',
    hookVariants,
    coverVariants,
    coverChoiceId: coverChoice?.id ?? '',
    captionDraft: captionParts.join('\n\n'),
    hashtags,
    rejectedHashtags: guard.rejected,
    notes: [
      ...(safe.corrupt || optionsCorrupt
        ? ['corrupt posting input (throwing getter) — draft withheld whole, nothing shipped or echoed; supply plain stake/niche values']
        : []),
      ...(usableStake
        ? []
        : ['no usable stake supplied (needs at least 3 real words) — no hook, cover or caption was invented; supply the stake in the creator\u2019s words first']),
      ...(!safe.corrupt ? withheldSideText(plainInput) : []),
      ...(framesCorrupt
        ? ['corrupt cover frame time(s) (NaN/Infinity/negative/over-range/oversize) disclosed and dropped — timing unmeasured, no frame time was invented']
        : []),
      ...((safe.attestMythPayoffSupplied !== undefined
          && typeof safe.attestMythPayoffSupplied !== 'boolean')
        || (optAttest !== undefined && typeof optAttest !== 'boolean')
        ? ['attestMythPayoffSupplied was not an exact boolean — "yes" never attests myth/payoff provenance; unattested side figures are withheld']
        : []),
      ...(typeof safe.topic === 'string' && safe.topic
          && (safe.topic.length > POSTING_TOPIC_MAX_CHARS
            || /[\r\n]/.test(safe.topic) || hasWithheldText(safe.topic)
            || BIDI_TEXT.test(safe.topic))
        ? ['topic withheld: multi-line/sensitive/guarantee/clearance/bidi/oversize topic text is never spliced into the package']
        : []),
      ...(typeof safe.stakeText === 'string' && hasPostingSensitiveText(safe.stakeText)
        ? ['stakeText carries a sensitive identifier — refused whole, never spliced into hooks/caption/cover; redact it and supply the stake figure itself']
        : []),
      ...(typeof safe.stakeText === 'string' && hasPostingClaimText(safe.stakeText)
        ? ['stakeText carries a guarantee/clearance claim — withheld whole like sensitive text, never spliced into hooks/caption/cover and never framed as a supplied fact; supply the stake without the promise']
        : []),
      ...(typeof safe.stakeText === 'string'
          && safe.stakeText.length > POSTING_STAKE_MAX_CHARS
        ? [`stakeText is oversize (cap ${POSTING_STAKE_MAX_CHARS} chars) — withheld whole, never truncated into a claim; supply the stake as one short line`]
        : []),
      ...(typeof safe.stakeText === 'string' && /[\r\n]/.test(safe.stakeText)
        ? ['stakeText is multi-line — refused; supply the stake as one line in the creator\u2019s words']
        : []),
      `niche "${nicheEcho}": hashtags limited to supplied niche vocabulary, trend-claim and promise-claim tags rejected`,
      'hook tournament ranking is a dry deterministic proxy (n=1), not a performance prediction',
      'cover text ≤4 words inside grid-crop safe band rows 480–1640',
    ],
  };
}
