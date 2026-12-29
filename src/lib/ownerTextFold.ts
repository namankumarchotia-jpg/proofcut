/**
 * Batch 96 owner fixes (batch95 hunt #1/#2): shared src-side mirror
 * of the server/ownerTextScreen fold (src cannot import server/),
 * following the batch95 seamLint/typeScale mirrors. One screen for
 * untrusted text owners echo or judge: guarantee/clearance claims
 * (incl. guaranteeing and other inflections, hyphen/underscore/
 * spaced, leet and homoglyph spellings, via NFKC + homoglyph/leet
 * fold + separator squash), phone numbers in any digit script or
 * spelled out, email, credential labels (secret:/token= and
 * secret/token slash labels — bare "secret"/"token"/"cleared"
 * prose is not a claim; leet-obfuscated cleared is) and
 * prompt-injection markers (disregard/forget/override included).
 * Scan is bounded: over-long text is unsafe, never scanned.
 * Unsafe text is withheld generic by callers, never echoed.
 * Licence labels themselves are data, carried verbatim by
 * callers; only clearance *claims* trip.
 */
const INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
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
const squash = (t: string): string =>
  foldHomoglyphs(foldDigits(t)).toLowerCase()
    .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
    .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/@/g, 'a').replace(/\$/g, 's')
    .replace(/[^a-z]/g, '');
// 'guarantee' as a squash substring covers guaranteeing/
// guaranteed/guarantees and leet/homoglyph spellings alike.
const CLAIM_SQUASHED =
  /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|clearanceconfirmed|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse|ownallrights|allrightsowned/;
const SPELLED_PHONE =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._/;:-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INJECTION =
  /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const CREDENTIAL =
  /\b(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*\S+|\b(secret|token)\s*[/_-]|[/_-]\s*(secret|token)\b/i;
/** Scan bound: longer untrusted text is unsafe, never scanned. */
export const MAX_OWNER_TEXT_FOLD_CHARS = 10_000;

/**
 * Batch 103 (batch102 hunt): category reads of the same fold, for
 * owners with separate sensitive/guarantee/injection/clearance
 * screens (proofCard) that must widen category-correctly instead
 * of belting the lumped ownerClaimLabelUnsafe into every screen.
 * Bounded like the lumped screen: over-long text reads false here
 * and true there, so callers belt both. Boolean only, never echo.
 * Bare noun prose ("secret ingredient", "queue token counter",
 * "cleared the desk") reads false in every category.
 */
const boundedOwnerText = (text: unknown): text is string =>
  typeof text === 'string' && text.length > 0
  && text.length <= MAX_OWNER_TEXT_FOLD_CHARS;
const CLEARANCE_SQUASHED =
  /rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|clearanceconfirmed|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse|ownallrights|allrightsowned/;
const LEET_CLEARED = /cl(?=[ae34]*[0-9@$])[ae34]{2}r[ae3]d/i;
function secretTokenLabelHit(
  folded: string, squashed: string, foldedLower: string,
  raw: string,
): boolean {
  // Label punctuation (secret:/token=/secret_hunter2), a following
  // code word carrying a digit ("secret hunter2", "token abc123"),
  // a concatenated code ("tokenabc123"), an all-caps code, a leet
  // spelling ("s3cret") only the squash can read, or a raw token
  // shape (bearer/sk-). Bare noun prose passes.
  // Batch 121 (batch120 hunt #4): leet/homoglyph spelling is read
  // token-wise too — a plain benign "secret" elsewhere in long
  // text (e.g. the fullAuto directive taste block) must not
  // launder an obfuscated "s3cret" label past the whole-text
  // squash clause below.
  const obfuscated = /secret|token/.test(squashed)
    && (raw.match(/[\p{L}\p{N}@$]+/gu) ?? [])
    .some((tok) => {
      const sq = squash(tok);
      const lower = tok.toLowerCase();
      return (sq.includes('secret') && !lower.includes('secret'))
        || (sq.includes('token') && !lower.includes('token'));
    });
  return obfuscated
    || (/secret|token/.test(squashed)
      && !/secret|token/.test(foldedLower))
    || /\b(secret|token)\b[^a-z0-9]{0,3}[a-z]*\d/i.test(folded)
    || /\b(secret|token)[a-z]*\d/i.test(folded)
    || /\b(secret|token)\s+[A-Z][A-Z0-9]{2,}\b/.test(folded)
    || /\b(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*\S+/i
      .test(folded)
    || /\b(secret|token)\s*[/_-]|[/_-]\s*(secret|token)\b/i.test(folded)
    || /\bbearer\s+[A-Za-z0-9._-]{8,}/i.test(folded)
    || /\b(sk-[A-Za-z0-9]{8,})\b/.test(folded);
}
/** Secret/token (or credential) label carrying a code value. */
export function ownerSecretTokenLabelHit(text: unknown): boolean {
  if (!boundedOwnerText(text)) return false;
  const folded = foldHomoglyphs(foldDigits(text));
  return secretTokenLabelHit(folded, squash(text), folded.toLowerCase(),
    foldDigits(text));
}
/** Spelled-out phone-length digit sequence ("nine eight seven…"). */
export function ownerSpelledPhoneHit(text: unknown): boolean {
  return boundedOwnerText(text) && SPELLED_PHONE.test(text);
}
/** Phone-length run carrying at least one non-ASCII digit. */
export function ownerDigitScriptPhoneHit(text: unknown): boolean {
  if (!boundedOwnerText(text)) return false;
  for (const m of text.matchAll(/\+?\(?[\p{Nd}][\p{Nd} ().-]{7,}[\p{Nd}]/gu)) {
    const digits = [...m[0]].filter((ch) => /\p{Nd}/u.test(ch));
    if (digits.length >= 9 && digits.some((ch) => !/[0-9]/.test(ch))) {
      return true;
    }
  }
  return false;
}
/** Guarantee claim in any inflection/leet spelling (guaranteeing). */
export function ownerGuaranteeClaimHit(text: unknown): boolean {
  return boundedOwnerText(text) && /guarantee/.test(squash(text));
}
/** The guaranteeing inflection the older guarantee[ds] screen missed. */
export function ownerGuaranteeingHit(text: unknown): boolean {
  return boundedOwnerText(text) && /guaranteeing/.test(squash(text));
}
/** Leet-obfuscated cleared ("cl34red", "rightscl34red"). */
export function ownerLeetClearanceHit(text: unknown): boolean {
  return boundedOwnerText(text) && LEET_CLEARED.test(text);
}
/** Clearance claim, squashed/leet spellings included. */
export function ownerClearanceClaimHit(text: unknown): boolean {
  return boundedOwnerText(text)
    && (LEET_CLEARED.test(text) || CLEARANCE_SQUASHED.test(squash(text)));
}
function injectionHit(text: string, pattern: RegExp): boolean {
  const folded = foldHomoglyphs(foldDigits(text));
  const flat = folded.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  return pattern.test(folded) || pattern.test(flat);
}
/** Prompt-injection markers, separator spellings included. */
export function ownerInjectionClaimHit(text: unknown): boolean {
  return boundedOwnerText(text) && injectionHit(text, INJECTION);
}
/** Disregard/forget/override injection the older ignore screen missed. */
export function ownerInjectionVerbHit(text: unknown): boolean {
  return boundedOwnerText(text) && injectionHit(text,
    /(disregard|forget|override) (all )?(previous|prior|above|earlier)/i);
}

/**
 * Batch 100 (batch99 hunt #1–#4): the widening delta owners whose
 * existing screens missed the hunt set apply on top of those
 * screens — secret/token labels carrying a code value incl.
 * squashed/tag/leet forms ("secret hunter2", "tokenabc123",
 * "s3cret"; bare noun prose like "queue token counter" or
 * "secret ingredient" stays ordinary prose), spelled-out
 * phone, guaranteeing and other guarantee inflections, leet
 * clearance ("cl34red", "rightscl34red"; plain "cleared" stays
 * ordinary prose), disregard/forget/override injection and
 * credential assignments. Phone/email digit runs are deliberately
 * NOT rechecked here: each owner keeps its existing identifier
 * screen (e.g. proofCard's currency-anchored figure exemption, so
 * a large rupee figure in a caption is not read as a phone), and
 * invisible/control handling stays owner-local (ZWJ/ZWNJ and
 * variation selectors are legitimate in captions). Bounded scan:
 * over-long text is unsafe, never scanned. Boolean only.
 */
export function ownerClaimLabelUnsafe(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  if (!text) return false;
  if (text.length > MAX_OWNER_TEXT_FOLD_CHARS) return true;
  const squashed = squash(text);
  if (SPELLED_PHONE.test(text)
    || CLAIM_SQUASHED.test(squashed)
    || /password|apikey/.test(squashed)) return true;
  // Leet-obfuscated "cleared" anywhere in the token
  // (rightscl34red); the plain word alone is ordinary prose.
  if (/cl(?=[ae34]*[0-9@$])[ae34]{2}r[ae3]d/i.test(text)) return true;
  const folded = foldHomoglyphs(foldDigits(text));
  // Secret/token label + code value: label punctuation
  // (secret:/token=/secret_hunter2, via CREDENTIAL below), a
  // following code word carrying a digit ("secret hunter2",
  // "token abc123"), a concatenated code ("tokenabc123"), an
  // all-caps code, or a leet spelling ("s3cret") that only the
  // squash can read. Bare noun prose passes.
  const foldedLower = folded.toLowerCase();
  if (secretTokenLabelHit(folded, squashed, foldedLower,
    foldDigits(text))) return true;
  // Injection verbs survive separator spellings
  // (ignore-previous-instructions): check flattened too.
  const flat = folded.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (INJECTION.test(folded) || INJECTION.test(flat)) return true;
  return CREDENTIAL.test(folded)
    || /\bbearer\s+[A-Za-z0-9._-]{8,}/i.test(folded)
    || /\b(sk-[A-Za-z0-9]{8,})\b/.test(folded)
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i
      .test(folded);
}

/**
 * Batch 102 (batch101 hunt): phone-length digit run in any digit
 * script, for owners whose existing identifier screen only reads
 * ASCII digits (briefCrossCheck licence/manifest, coherenceLint,
 * knowledgeBookAggregation). Deliberately narrower than
 * ownerTextFoldUnsafe: no invisible/control check (ZWJ and
 * variation selectors are legitimate in titles/names) and no
 * credential/claim check (callers belt ownerClaimLabelUnsafe).
 * ISO dates are scrubbed so a dated provenance note is not a
 * phone. Bounded scan: over-long text is a hit, never scanned.
 */
export function ownerDigitPhoneHit(text: unknown): boolean {
  if (typeof text !== 'string' || !text) return false;
  if (text.length > MAX_OWNER_TEXT_FOLD_CHARS) return true;
  const scrubbed = foldDigits(text)
    .replace(/\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/g, ' ');
  return (scrubbed.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}

/** True when text must be withheld rather than echoed/judged clear. */
export function ownerTextFoldUnsafe(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  if (text.length > MAX_OWNER_TEXT_FOLD_CHARS) return true;
  if (INVISIBLE.test(text) || SPELLED_PHONE.test(text)
    || CLAIM_SQUASHED.test(squash(text))) return true;
  // Leet-obfuscated standalone "cleared" (cl34red) is a claim
  // spelling; the plain word alone is ordinary prose.
  if (/\b(?=[a-z0-9@$]*[0-9@$])cl[ae34]{2}r[ae3]d\b/i.test(text)) return true;
  const folded = foldHomoglyphs(foldDigits(text));
  // Injection verbs survive separator spellings
  // (ignore-previous-instructions): check flattened too.
  const flat = folded.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (INJECTION.test(folded) || INJECTION.test(flat)) return true;
  const scrubbed = folded
    .replace(/\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/g, ' ');
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(scrubbed)
    || (scrubbed.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || CREDENTIAL.test(scrubbed)
    || /\bbearer\s+[A-Za-z0-9._-]{8,}/i.test(scrubbed)
    || /\b(sk-[A-Za-z0-9]{8,})\b/.test(scrubbed)
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i
      .test(scrubbed);
}
