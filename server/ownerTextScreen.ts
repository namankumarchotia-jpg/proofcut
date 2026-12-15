/**
 * Batch 89 owner fixes (batch88 hunt), hardened batch 93
 * (batch92 hunt item 2): one shared screen for untrusted text
 * that owners persist or echo — guarantee / clearance claims
 * (incl. hyphen/underscore/spaced, leet, homoglyph and
 * mathematical/fullwidth spellings, via NFKC + homoglyph/leet
 * fold + separator squash), phone numbers in any digit script
 * or spelled out (comma separators included), email,
 * credential labels/assignments and prompt-injection markers
 * (disregard/forget/override included). Input scan is bounded;
 * the screenedOwnerText fallback is itself screened, never
 * echoed unscreened; dictionary/repeated/sequential keys never
 * read as configured. Unsafe text is withheld generic, never
 * echoed. Licence labels themselves are data and are carried
 * verbatim by callers; only clearance *claims* trip.
 */
const INVISIBLE =
  /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
export function foldOwnerDigits(text: string): string {
  return text.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
}
const SPELLED_PHONE =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._/;:-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const GUARANTEE = /\bguarantee[ds]?\b|gu[a4]r[a4]ntee[ds]?\b/i;
const CLEARANCE =
  /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|commercial use allowed)\b/i;
const INJECTION =
  /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
/** Credential assignment (secret:/token=...), not the bare word. */
const CREDENTIAL_ASSIGN =
  /\b(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*\S+/i;
/** Scan bound: longer untrusted text is withheld, never scanned. */
export const MAX_OWNER_TEXT_SCAN_CHARS = 10_000;

// Cyrillic/Greek lookalikes folded to Latin before claim checks
// so a homoglyph spelling cannot slip a claim past the screen.
const HOMOGLYPHS: Record<string, string> = {
  '\u0430': 'a', '\u03b1': 'a', '\u0435': 'e', '\u03b5': 'e',
  '\u043e': 'o', '\u03bf': 'o', '\u0440': 'p', '\u03c1': 'p',
  '\u0441': 'c', '\u0445': 'x', '\u03c7': 'x', '\u0443': 'y',
  '\u0456': 'i', '\u0458': 'j', '\u0455': 's', '\u04bb': 'h',
  '\u043a': 'k', '\u043c': 'm', '\u043d': 'h', '\u0442': 't',
  '\u0432': 'b', '\u0410': 'a', '\u0415': 'e', '\u041e': 'o',
  '\u0420': 'p', '\u0421': 'c', '\u0425': 'x', '\u0423': 'y',
  '\u041a': 'k', '\u041c': 'm', '\u041d': 'h', '\u0422': 't',
  '\u0412': 'b',
};
const foldHomoglyphs = (t: string): string =>
  t.replace(/./gu, (ch) => HOMOGLYPHS[ch] ?? ch);
/**
 * Squash for claim detection: NFKC (mathematical/fullwidth fold
 * to ASCII), homoglyph + leet fold, then drop every separator
 * so hyphen/underscore/em-dash/spaced spellings of a guarantee
 * or clearance claim cannot slip past.
 */
const squashClaims = (t: string): string =>
  foldHomoglyphs(foldOwnerDigits(t)).toLowerCase()
    .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
    .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/@/g, 'a').replace(/\$/g, 's')
    .replace(/[^a-z]/g, '');
const CLAIM_SQUASHED =
  /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse/;

/** True when text must be withheld rather than persisted/echoed. */
export function ownerTextUnsafe(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  // Bounded scan (batch92: 1MB input took ~2s): over-long
  // untrusted text is withheld outright, never scanned.
  if (text.length > MAX_OWNER_TEXT_SCAN_CHARS) return true;
  if (INVISIBLE.test(text) || GUARANTEE.test(text)
    || CLEARANCE.test(text) || SPELLED_PHONE.test(text)
    || CLAIM_SQUASHED.test(squashClaims(text))) return true;
  const folded = foldHomoglyphs(foldOwnerDigits(text));
  // Injection verbs survive separator spellings (ignore-previous-
  // instructions): check on a separator-flattened copy too.
  const flat = folded.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (INJECTION.test(folded) || INJECTION.test(flat)) return true;
  const scrubbed = folded
    .replace(/\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/g, ' ');
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(scrubbed)
    || (scrubbed.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || CREDENTIAL_ASSIGN.test(scrubbed)
    || /\bbearer\s+[A-Za-z0-9._-]{8,}/i.test(scrubbed)
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i
      .test(scrubbed);
}

/**
 * Bounded one-line text, or the generic fallback when the value
 * is missing/corrupt/unsafe. The whole value is screened before
 * slicing so an unsafe tail beyond the cap still withholds it.
 * Batch 93: the fallback itself is screened — an unscreened
 * fallback (e.g. carrying a phone) is never echoed; it degrades
 * to a generic withheld label (empty stays empty for callers
 * that use '' as their no-text value).
 */
export function screenedOwnerText(
  value: unknown, maxLength: number, fallback: string,
): string {
  const safeFallback = typeof fallback === 'string'
    && (fallback === ''
      || (fallback.length <= 2000 && !ownerTextUnsafe(fallback)))
    ? fallback : 'withheld';
  if (typeof value !== 'string') return safeFallback;
  const flat = value.replace(/\s+/g, ' ').trim();
  if (!flat || flat.length > MAX_OWNER_TEXT_SCAN_CHARS
    || ownerTextUnsafe(flat)) return safeFallback;
  const cap = Number.isFinite(maxLength)
    ? Math.min(2000, Math.max(1, Math.floor(maxLength))) : 200;
  return flat.slice(0, cap).trim() || safeFallback;
}

/**
 * Placeholder/weak-shaped API key values never read as
 * configured (batch 93: dictionary words like password123,
 * repeated chars and digit/letter sequences are not keys).
 */
export function ownerKeyUsable(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const v = raw.trim();
  if (v.length < 8 || v.length > 512 || /\s/.test(v)) return false;
  if (/^(my_|your_|changeme|change-me|placeholder|example-key|dummy|todo|xxx+|none|null|undefined)/i
    .test(v)) return false;
  const lower = v.toLowerCase();
  if (/(password|passwd|letmein|qwerty|welcome|admin123|secret123|test1234|abcd1234)/.test(lower)) {
    return false;
  }
  // All-digit, single repeated char, or too few distinct chars.
  if (/^\d+$/.test(v)) return false;
  if (new Set(lower).size < 4) return false;
  // Short-period repetition (abababab, abcabcabc, ...).
  for (let period = 1; period <= 4 && period * 2 <= lower.length; period += 1) {
    if (lower === lower.slice(0, period).repeat(
      Math.ceil(lower.length / period)).slice(0, lower.length)) return false;
  }
  // Pure ascending/descending sequence (12345678, abcdefgh, ...).
  const codes = [...lower].map((c) => c.charCodeAt(0));
  const step = codes[1] - codes[0];
  if ((step === 1 || step === -1)
    && codes.every((c, i) => i === 0 || c - codes[i - 1] === step)) return false;
  return true;
}
