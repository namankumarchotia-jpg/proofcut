/**
 * Licence rules — one shared place deciding what a licence label means.
 *
 * History: the pre-PR #39 sourcing lane checked licences with a regex that
 * missed hyphenated labels ("CC-BY 4.0" did not match /cc\s*by/), so real
 * CC-BY assets were treated as unknown. These rules pin the hyphenated,
 * spaced and compact spellings, and the NC/ND exclusions, with tests.
 *
 * Live-test defect (12 Dec 2026): two CC-BY-NC Openverse assets were
 * sourced into a reel and only blocked at agency export time. Sourcing
 * now filters through `licenceUsableForMode` at ranking time, so an
 * agency/commercial scene fills with a usable asset or falls through to
 * the next rung instead of carrying an export-blocking licence.
 *
 * Batch 27 source fix (batch26 defect 2): prose restrictions leak no
 * longer. Real stock/donor labels pair a permissive token with
 * restrictive prose ("CC-BY 4.0, no commercial use", "Pixabay License
 * - editorial use only", "derivatives not allowed"); the restrictive
 * term wins and commercialAllowed reads false until a human reads the
 * actual licence text. Attribution-required and no-resale are
 * satisfiable conditions, not commercial bans: they are surfaced in
 * licenceRestrictions but do not by themselves flip commercialAllowed
 * (Pixabay's own terms bar standalone resale of an otherwise
 * commercial-allowed asset; crediting CC-BY is the normal path).
 *
 * Honesty rules (non-negotiable):
 * - "licence unknown" is NEVER commercial-allowed.
 * - Meme / YouTube / Instagram third-party assets are "licence unknown"
 *   unless a real licence label was returned by the source.
 * - AI-generated music is never presented as licensed music (handled by
 *   callers labelling it as AI-generated; this module never upgrades it).
 */

import {
  ownerDigitPhoneHit, ownerDigitScriptPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerLeetClearanceHit, ownerSecretTokenLabelHit,
  ownerSpelledPhoneHit,
} from './ownerTextFold';

const UNKNOWN_LABELS = new Set(['', 'unknown', 'licence unknown', 'license unknown', 'n/a', 'none']);

/**
 * Batch 39 (batch38 hunt #1, licence laundering): invisible/format
 * characters split words so token/prose reads miss the restriction
 * ("no\u200bcommercial use" read commercial-allowed). A label or
 * note carrying them is corrupt — never commercial-allowed, never
 * clear — and detection below also reads the de-invisibled text so
 * the NC/ND helpers still name the restriction. ZWNJ/ZWJ are
 * included here: no honest licence label needs joiner controls.
 */
const INVISIBLE_CHARS =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const hasInvisibleChars = (text: string): boolean => INVISIBLE_CHARS.test(text);

/**
 * Batch 51 (batch50 hunt #1): homoglyph/tag-char laundering. A
 * Cyrillic "а" in "no commerciаl use" and Unicode tag chars
 * spelling a hidden "nc" both read commercial-allowed beside a
 * CC-BY token. Reads below therefore run on a folded form: NFKC
 * (fullwidth/ligatures), Cyrillic/Greek lookalikes folded to the
 * Latin letters they imitate, tag chars decoded to the ASCII
 * they encode (so a hidden NC still names the restriction), and
 * other invisibles stripped. The original carrying invisibles
 * stays corrupt regardless (commercialAllowed/classify check
 * hasInvisibleChars on the raw text first).
 */
const HOMOGLYPHS: Record<string, string> = {
  // Cyrillic lookalikes
  'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x',
  'і': 'i', 'ї': 'i', 'ј': 'j', 'ѕ': 's', 'һ': 'h', 'ԁ': 'd', 'ԝ': 'w',
  'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O',
  'Р': 'P', 'С': 'C', 'Т': 'T', 'Х': 'X', 'І': 'I', 'Ј': 'J', 'Ѕ': 'S',
  // Greek lookalikes
  'α': 'a', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ο': 'o', 'ρ': 'p',
  'τ': 't', 'υ': 'u', 'χ': 'x', 'ω': 'w', 'Α': 'A', 'Β': 'B', 'Ε': 'E',
  'Η': 'H', 'Ι': 'I', 'Κ': 'K', 'Μ': 'M', 'Ν': 'N', 'Ο': 'O', 'Ρ': 'P',
  'Τ': 'T', 'Χ': 'X', 'Ζ': 'Z',
};
const foldLicenceText = (text: string): string =>
  text
    .normalize('NFKC')
    .replace(/[\u{E0020}-\u{E007E}]/gu, (ch) =>
      String.fromCharCode((ch.codePointAt(0) ?? 0xe0020) - 0xe0000))
    .replace(/[^\x00-\x7f]/g, (ch) => HOMOGLYPHS[ch] ?? ch);
const stripInvisibleChars = (text: string): string =>
  foldLicenceText(text).replace(
    /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu,
    ''
  );
/**
 * Batch 76 (batch75 hunt #2): a licence label is a label, not a
 * document. Overlong labels (a 1M-char label was scanned whole)
 * read as unknown — never truncated, because truncation could cut
 * a restrictive tail off a permissive head. 2000 matches the
 * timelineExport verbatim cap.
 */
export const LICENCE_LABEL_MAX_CHARS = 2000;
/** String value or '' — corrupt/overlong labels read as unknown. */
const asLabel = (licence?: string | null): string =>
  typeof licence === 'string' && licence.length <= LICENCE_LABEL_MAX_CHARS
    ? licence
    : '';

/**
 * Batch 109 owner fix (batch108 hunt #1, WORST): screened prose
 * beside a permissive token laundered to commercialAllowed:true /
 * agency-usable / condition-only — secret/token label+code in
 * squashed/leet forms (secret_hunter2, s3cret, tokenabc123, label
 * + code with no colon), guaranteeing inflections, leet clearance
 * (cl34red), disregard/forget/override (and ignore) injection,
 * spelled-out and digit-script phones. Category reads of the
 * shared owner fold, not the lumped screen: a plain permissive
 * label ("CC-BY 4.0, commercial use allowed") and benign bare
 * secret/token noun prose ("secret ingredient", "queue token
 * counter", "cleared the desk") stay verbatim data, never
 * "cleared". Screened text reads licence unknown, restrictive,
 * commercialAllowed false — the label is withheld by callers,
 * never echoed from these reads.
 */
const screenedLicenceText = (text: string): boolean =>
  ownerSecretTokenLabelHit(text) || ownerGuaranteeClaimHit(text)
  || ownerLeetClearanceHit(text) || ownerInjectionClaimHit(text)
  || ownerSpelledPhoneHit(text) || ownerDigitScriptPhoneHit(text)
  // Batch 110 residual (batch109 JP): an ASCII phone or email
  // beside a permissive token still read commercial in
  // licenceRules alone (only the record layer withheld it).
  // Phone-length digit runs (ISO dates scrubbed by the fold)
  // and email shapes are screened here too, so such a label
  // reads licence unknown/restrictive, never commercial or
  // agency-usable. Clean CC-BY/CC0/Pixabay/Pexels labels and
  // benign bare secret/token noun prose stay verbatim data.
  || ownerDigitPhoneHit(text)
  || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text.normalize('NFKC'));

/** True when the label carries no usable licence information. */
export function isLicenceUnknown(licence?: string | null): boolean {
  if (typeof licence !== 'string') return true;
  // Batch 76: overlong label = unknown, and never scanned whole.
  if (licence.length > LICENCE_LABEL_MAX_CHARS) return true;
  // Batch 109: screened prose beside CC-BY is unknown, not a licence.
  if (screenedLicenceText(licence)) return true;
  return UNKNOWN_LABELS.has(stripInvisibleChars(licence).trim().toLowerCase());
}

/**
 * Lowercase word tokens of a licence label. Every separator spelling
 * real sources return — hyphen, space, underscore, slash, dot — splits
 * the same way, so "CC-BY-NC", "cc by nc", "by_nc" and a licence URL
 * ("creativecommons.org/licenses/by-nc/4.0") tokenise identically.
 */
function licenceTokens(licence?: string | null): string[] {
  return stripInvisibleChars(asLabel(licence)).toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

export type LicenceProseRestriction =
  | 'no-commercial-use'
  | 'personal-use-only'
  | 'editorial-use-only'
  | 'limited-audience-use-only'
  | 'no-ads-use'
  | 'no-derivatives-prose'
  | 'no-monetisation'
  | 'limited-scope-use-only'
  | 'licence-no-longer-valid'
  | 'consent-required'
  | 'no-use'
  | 'preview-only'
  | 'rights-disputed'
  | 'fee-required'
  | 'guarantee-clearance-claim'
  | 'screened-licence-text'
  | 'no-resale'
  | 'attribution-required';

/**
 * Prose restrictions in a licence label, beyond NC/ND tokens.
 * Hard restrictions (no-commercial / personal-only / editorial-only /
 * no-derivatives) block commercial use; no-resale and
 * attribution-required are conditions surfaced for the record.
 * Negated conditions do not trip it: "Free Commercial Use",
 * "commercial use allowed" and "no attribution required" stay clean,
 * and "for personal and commercial use" is not personal-only.
 */
/**
 * Batch 99 (batch98 hunt #3): leet restrictive spellings read as
 * the words they imitate — "editori4l only", "w4termarked",
 * "s1ngle use only" classified condition with no ack prompt.
 * Fold a digit/@/$ only when it sits inside a word (letter
 * neighbour), so licence versions/dates ("CC-BY 4.0", "valid
 * till 2020") keep their digits.
 */
const LEET_FOLD: Record<string, string> = {
  '4': 'a', '3': 'e', '0': 'o', '1': 'i', '5': 's', '7': 't',
  '@': 'a', '$': 's',
};
const foldLeetWords = (t: string): string =>
  t.replace(/[0-9@$]/g, (ch, offset: number, whole: string) => {
    const before = whole[offset - 1] ?? '';
    const after = whole[offset + 1] ?? '';
    return /[a-z]/i.test(before) || /[a-z]/i.test(after)
      ? (LEET_FOLD[ch] ?? ch) : ch;
  });

export function licenceProseRestrictions(
  licence?: string | null
): LicenceProseRestriction[] {
  const rawLabel = stripInvisibleChars(asLabel(licence));
  const label = foldLeetWords(rawLabel.toLowerCase());
  if (!label.trim()) return [];
  const out: LicenceProseRestriction[] = [];
  // Batch 109: screened prose is a hard restriction in its own
  // right — never "no restrictions" beside a permissive token.
  // Read on the raw label (digit-script/spelled forms intact).
  if (screenedLicenceText(asLabel(licence))) {
    out.push('screened-licence-text');
  }
  const notAlsoCommercial = String.raw`(?![^.,;]{0,24}\b(?:and|or)\s+(?:commercial|business)\b)`;
  if (
    /\b(?:no|not\s+for|never|non[-\s]?)\s*commercial(?:ly)?\b/.test(label) ||
    /\bcommercial\s+(?:use|purposes?|exploitation)\s+(?:is\s+)?(?:prohibited|forbidden|banned|not\s+(?:allowed|permitted))\b/.test(label) ||
    /\bcommercially\s+(?:is\s+)?(?:prohibited|forbidden|not\s+(?:allowed|permitted))\b/.test(label) ||
    /\bdo\s+not\s+use\s+commercially\b/.test(label) ||
    /\b(?:cannot|can\s*not|may\s+not|must\s+not|not\s+to\s+be)\s+(?:be\s+)?used\s+(?:commercially|for\s+commercial\s+(?:use|purposes?))\b/.test(label) ||
    /\bnot\s+for\s+commercial\s+(?:use|purposes?)\b/.test(label) ||
    /\bprohibited\s+from\s+commercial\s+(?:use|purposes?)\b/.test(label) ||
    // Batch 76: leet non-commercial ("n0n-c0mmercial") beside a
    // permissive token read commercial-allowed.
    /\bn[0o]n[-\s]?c[0o]mmercial\b/.test(label) ||
    /\bprofit(?:[-\s]making)?\s+(?:use\s+)?(?:is\s+)?(?:banned|prohibited|forbidden|not\s+(?:allowed|permitted))\b/.test(label) ||
    /\bnot\s+for\s+profit\b/.test(label) ||
    /\bno\s+profit(?:[-\s]making)?\s+use\b/.test(label)
  ) {
    out.push('no-commercial-use');
  }
  // Batch 76 (batch75 hunt #2): restrictive prose the earlier
  // patterns missed beside a permissive token — bare use bans,
  // preview/sample/comp, takedown/DMCA, fees, guarantee/clearance
  // claims. The restrictive term wins; a human reads the actual
  // licence text before any commercial use.
  if (
    /\bdo\s+not\s+use\b(?!\s+(?:commercially|in|for)\b)/.test(label) ||
    /\b(?:use|usage)\s+(?:is\s+)?(?:prohibited|forbidden|banned|not\s+(?:allowed|permitted))\b/.test(label) ||
    /\bnot\s+for\s+use\b/.test(label) ||
    /\bnever\s+use\b/.test(label) ||
    /\bmust\s+not\s+be\s+used\b/.test(label)
  ) {
    out.push('no-use');
  }
  if (
    /\bwatermark(?:ed)?\b/.test(label) ||
    /\b(?:preview|sample|comp)\s+(?:use\s+)?only\b/.test(label) ||
    /\bfor\s+(?:preview|sample|comp)\s+(?:use\s+)?only\b/.test(label) ||
    /\bcomp(?:ing)?\s+(?:image|asset|only)\b/.test(label) ||
    /\bnot\s+for\s+(?:final|production)\s+use\b/.test(label)
  ) {
    out.push('preview-only');
  }
  if (
    /\btakedown\b/.test(label) ||
    /\bdmca\b/.test(label) ||
    /\brights?\s+holder\s+(?:has\s+)?objected\b/.test(label) ||
    /\b(?:copyright|infringement)\s+(?:claim|complaint|dispute)\b/.test(label)
  ) {
    out.push('rights-disputed');
  }
  if (
    /\bfee\s+(?:is\s+)?required\b/.test(label) ||
    /\bcommercial\s+use\s+for\s+a\s+fee\b/.test(label) ||
    /\blicen[cs]e\s+fee\b/.test(label) ||
    /\bpaid\s+licen[cs]e\s+(?:is\s+)?required\b/.test(label) ||
    /\brequires?\s+(?:a\s+)?(?:fee|payment)\b/.test(label) ||
    /\bpaywall\s+only\b/.test(label) ||
    /\bbehind\s+a\s+paywall\b/.test(label)
  ) {
    out.push('fee-required');
  }
  if (
    // A guarantee/clearance claim is prose, not licence evidence:
    // "guaranteed all rights cleared CC-BY" is not a licence.
    /\bguarantee[ds]?\b/.test(label) ||
    /\bguar[a4]nteed\b/.test(label) ||
    /\ball\s+rights\s+cleared\b/.test(label) ||
    /\brights\s+cleared\b/.test(label) ||
    /\bclearance\s+(?:is\s+)?(?:granted|given)\b/.test(label) ||
    /\bfully\s+cleared\b/.test(label) ||
    /\bcleared\s+for\s+(?:commercial|use|agency|client)\b/.test(label) ||
    /\blicen[cs]e\s+cleared\b/.test(label)
  ) {
    out.push('guarantee-clearance-claim');
  }
  if (
    new RegExp(String.raw`\bpersonal[-\s]+(?:use|purposes?)[-\s]+(?:only|licen[cs]e)\b`).test(label) ||
    new RegExp(String.raw`\bfor\s+personal\s+(?:use|purposes?)\b${notAlsoCommercial}`).test(label) ||
    /\bpersonal[-\s]only\b/.test(label)
  ) {
    out.push('personal-use-only');
  }
  if (
    new RegExp(String.raw`\beditorial[-\s]+(?:use|purposes?)[-\s]+(?:only|licen[cs]e)\b`).test(label) ||
    new RegExp(String.raw`\bfor\s+editorial\s+(?:use|purposes?)\b${notAlsoCommercial}`).test(label) ||
    /\beditorial[-\s]only\b/.test(label) ||
    /\brestricted\s+to\s+editorial\b/.test(label)
  ) {
    out.push('editorial-use-only');
  }
  // Batch 51: audience-limited and ads bans beside a permissive
  // token ("CC-BY, non-profit use only", "educational use only",
  // "internal use only", "do not use in ads") are hard
  // restrictions — a commercial/agency reel is none of those
  // audiences. A bare audience mention without use/only scope
  // ("non-profit organisation") and "only for educational and
  // commercial use" stay clean.
  const limitedAudience =
    String.raw`(?:non[-\s]?profit|educational|education|internal|research|academic|classroom|charity|charitable|student|school)`;
  if (
    new RegExp(String.raw`\b${limitedAudience}\s+(?:use|purposes?)\s+only\b`).test(label) ||
    new RegExp(String.raw`\bonly\s+for\s+${limitedAudience}\b${notAlsoCommercial}`).test(label) ||
    new RegExp(String.raw`\bfor\s+${limitedAudience}\s+(?:use|purposes?)\s+only\b`).test(label) ||
    new RegExp(String.raw`\b${limitedAudience}[-\s]only\b`).test(label) ||
    new RegExp(String.raw`\brestricted\s+to\s+${limitedAudience}\b`).test(label) ||
    // Batch 76: internal-review / classroom-screening scope.
    /\binternal\s+review(?:\s+only)?\b/.test(label) ||
    /\bfor\s+internal\s+(?:review|use)\b/.test(label) ||
    /\bclassroom\s+screening\b/.test(label)
  ) {
    out.push('limited-audience-use-only');
  }
  if (
    /\bdo\s+not\s+use\s+(?:in|for)\s+(?:ads?|advertising|marketing|promotional)\b/.test(label) ||
    /\bnot\s+for\s+(?:ads?|advertising|marketing|promotional)(?:\s+(?:use|purposes?))?\b/.test(label) ||
    /\bno\s+(?:ads?|advertising|marketing)\s+(?:use|purposes?)\b/.test(label) ||
    /\b(?:ads?|advertising|marketing)\s+(?:use\s+)?(?:is\s+)?(?:prohibited|forbidden|not\s+(?:allowed|permitted))\b/.test(label) ||
    /\bnot\s+to\s+be\s+used\s+(?:in|for)\s+(?:ads?|advertising|marketing)\b/.test(label)
  ) {
    out.push('no-ads-use');
  }
  if (
    /\bderivative(?:\s+works?)?s?\s+(?:are\s+)?(?:not\s+(?:allowed|permitted)|prohibited|forbidden)\b/.test(label) ||
    /\bno\s+(?:derivative(?:\s+works?)?s?|modifications?|editing|alterations?)\b/.test(label) ||
    /\bmodifications?\s+(?:are\s+)?(?:not\s+(?:allowed|permitted)|prohibited|forbidden)\b/.test(label) ||
    /\bdo\s+not\s+(?:modify|edit|alter)\b/.test(label) ||
    /\bmust\s+not\s+be\s+(?:modified|edited|altered)\b/.test(label) ||
    /\buse\s+(?:unaltered|unmodified)\s+only\b/.test(label)
  ) {
    out.push('no-derivatives-prose');
  }
  // Batch 62 (batch61 hunt #1): restrictive prose the earlier
  // patterns missed beside a permissive token — "CC-BY, do not
  // monetize", "monetisation prohibited", "licence lapsed",
  // "rights withdrawn", "formerly CC-BY", "print/festival/
  // territory only", "brand use with written consent". The
  // restrictive term wins; explicit permissive forms
  // ("monetisation allowed", "written consent recorded",
  // "brand use allowed") stay clean.
  const monet = String.raw`monet(?:is|iz)\w*`;
  if (
    new RegExp(String.raw`\b(?:do\s+not|don't|never|no|not|must\s+not|may\s+not|cannot|can\s*not|non[-\s]?)\s*(?:be\s+)?${monet}\b`).test(label) ||
    new RegExp(String.raw`\b${monet}\s+(?:is\s+)?(?:prohibited|forbidden|banned|disabled|not\s+(?:allowed|permitted))\b`).test(label) ||
    /\bnon[-\s]?monet(?:is|iz)ed\b/.test(label) ||
    /\b(?:no|not\s+for|never)\s+(?:revenue[-\s](?:use|generation|generating)|paid\s+promotions?|brand\s+use|merchandise|merchandising|merch)\b/.test(label) ||
    /\b(?:revenue[-\s](?:use|generation|generating)(?:\s+use)?|paid\s+promotions?|brand\s+use|merchandise|merchandising)\s+(?:is\s+|are\s+)?(?:prohibited|forbidden|banned|not\s+(?:allowed|permitted))\b/.test(label) ||
    /\bnot\s+(?:for\s+)?(?:paid\s+promotions?|brand\s+use|merchandise|merchandising)\b/.test(label)
  ) {
    out.push('no-monetisation');
  }
  const scope = String.raw`(?:print|festival|territory|territorial|merchandise|merch|broadcast|theatrical|cinema|radio|television|tv|online|social[-\s]media|youtube|instagram|paid\s+promotion|brand)`;
  if (
    new RegExp(String.raw`\b${scope}(?:\s+(?:use|screening|distribution|exhibition))?[-\s]only\b`).test(label) ||
    new RegExp(String.raw`\bonly\s+(?:for|in|on)\s+(?:the\s+)?${scope}\b${notAlsoCommercial}`).test(label) ||
    new RegExp(String.raw`\bfor\s+${scope}\s+(?:use\s+)?only\b`).test(label) ||
    /\blimited\s+to\s+(?:the\s+)?(?:territory|print|festival)\b/.test(label) ||
    /\bterritory\s*:\s*(?!(?:worldwide|global|all)\b)\S+/.test(label) ||
    /\buse\s+only\s+until\b/.test(label) ||
    /\bvalid\s+(?:only\s+)?until\b/.test(label) ||
    // Batch 76: territory-only ("India only", "only in India"),
    // dated validity ("valid till 2020", "expires 2020"), one-time
    // / single use, and no-sublicence scope beside a permissive
    // token. A dated/territory permission is not a general
    // commercial permission until a human reads the licence.
    /\b(?:india|usa|u\.s\.a\.|uk|u\.k\.|europe|asia|africa|america|canada|australia|germany|france|japan|china|brazil|mexico|spain|italy|netherlands|singapore|uae|pakistan|bangladesh|nepal|sri\s+lanka)\s+only\b/.test(label) ||
    /\bonly\s+in\s+(?:the\s+)?[a-z][a-z\s]{1,30}\b/.test(label) &&
      /\bonly\s+in\s+(?:india|the\s+usa|the\s+uk|europe|asia|africa|america|canada|australia|germany|france|japan|china|brazil|mexico|spain|italy|the\s+netherlands|singapore|the\s+uae|pakistan|bangladesh|nepal|sri\s+lanka)\b/.test(label) ||
    // Capitalised "<Place> only" in the raw label, excluding
    // condition words that are not places.
    /\b(?!Attribution\b|Credit\b|Commercial\b|Personal\b|Editorial\b|Preview\b|Sample\b|Internal\b|Classroom\b|Worldwide\b|Global\b)[A-Z][a-z]{2,}\s+only\b/.test(rawLabel) ||
    /\bvalid\s+(?:only\s+)?(?:till|until|through|thru)\s+\d{4}\b/.test(label) ||
    /\bexpires?\s+(?:on\s+|in\s+)?\d{4}\b/.test(label) ||
    /\bexpiry\s*(?::|date)?\s*\d{4}\b/.test(label) ||
    /\bexpires?\s+soon\b/.test(label) ||
    /\bone[-\s]+time[-\s]+use\b/.test(label) ||
    /\bsingle[-\s]+use[-\s]+only\b/.test(label) ||
    /\bsublicen[cs]e\s+(?:is\s+)?not\s+allowed\b/.test(label) ||
    /\bno\s+sublicen[cs]e\b/.test(label)
  ) {
    out.push('limited-scope-use-only');
  }
  if (
    /\b(?:lapsed|withdrawn|rescinded|formerly)\b/.test(label) ||
    /\bright(?:s)?\s+(?:were\s+|have\s+been\s+|are\s+)?(?:withdrawn|revoked|rescinded)\b/.test(label) ||
    /\bnot\s+anymore\b/.test(label) ||
    /\bno\s+longer\s+(?:valid|licensed|licenced|permitted|available|authori[sz]ed)\b/.test(label) ||
    /\blicen[cs]e\s+(?:has\s+)?(?:lapsed|expired|terminated|been\s+(?:withdrawn|revoked|rescinded))\b/.test(label)
  ) {
    out.push('licence-no-longer-valid');
  }
  if (
    !/\bwritten\s+(?:consent|permission)\s+(?:is\s+)?(?:granted|recorded|obtained|given|on\s+file)\b/.test(label) &&
    !/\bconsent\s+(?:is\s+)?(?:granted|recorded|obtained|given|on\s+file)\b/.test(label) &&
    (/\bwritten\s+(?:consent|permission)\b/.test(label) ||
      /\bbrand\s+use\s+(?:requires?|only\s+with|with|subject\s+to)\b/.test(label) ||
      /\b(?:requires?|only\s+with|subject\s+to)\s+(?:prior\s+)?(?:written\s+)?consent\b/.test(label) ||
      /\bwithout\s+(?:prior\s+)?(?:written\s+)?consent\b/.test(label))
  ) {
    out.push('consent-required');
  }
  if (
    /\b(?:no|not\s+for)\s+(?:resale|redistribution)\b/.test(label) ||
    /\b(?:resale|redistribution)\s+(?:is\s+)?(?:prohibited|forbidden|not\s+(?:allowed|permitted))\b/.test(label) ||
    /\bdo\s+not\s+(?:resell|redistribute)\b/.test(label)
  ) {
    out.push('no-resale');
  }
  if (
    !/\b(?:no|not)\s+attribution\b/.test(label) &&
    !/\battribution\s+(?:is\s+)?not\s+required\b/.test(label) &&
    (/\battribution\s+(?:is\s+)?required\b/.test(label) ||
      /\bcredit\s+(?:is\s+)?required\b/.test(label) ||
      /\bmust\s+(?:credit|attribute)\b/.test(label))
  ) {
    out.push('attribution-required');
  }
  return out;
}

/** Hard prose restrictions that block commercial use (restrictive wins). */
const HARD_PROSE: ReadonlySet<LicenceProseRestriction> = new Set([
  'no-commercial-use',
  'personal-use-only',
  'editorial-use-only',
  'limited-audience-use-only',
  'no-ads-use',
  'no-derivatives-prose',
  'no-monetisation',
  'limited-scope-use-only',
  'licence-no-longer-valid',
  'consent-required',
  'no-use',
  'preview-only',
  'rights-disputed',
  'fee-required',
  'guarantee-clearance-claim',
  'screened-licence-text',
]);

export function hasResaleRestrictionTerm(licence?: string | null): boolean {
  return licenceProseRestrictions(licence).includes('no-resale');
}

export function hasAttributionRequirement(licence?: string | null): boolean {
  // Batch 109: a screened label is unknown — no attribution duty is
  // derived from a permissive token laundered by screened prose.
  if (screenedLicenceText(asLabel(licence))) return false;
  if (licenceProseRestrictions(licence).includes('attribution-required')) return true;
  // Batch 76: the CC-BY token itself carries the attribution
  // condition — CC-BY-SA reported attributionRequired:false.
  // BY beside NC/ND is already non-commercial/no-derivatives and
  // keeps its pinned read; plain BY / BY-SA require credit.
  const label = stripInvisibleChars(asLabel(licence)).toLowerCase();
  if (/\bcc[-\s]?by(?![-\s]?(?:nc|nd)\b)/.test(label)) return true;
  const tokens = licenceTokens(licence);
  return tokens.some((t) => t === 'ccby' || t === 'ccbysa');
}

/**
 * True when the label carries a non-commercial (NC) term in any
 * spelling: "CC-BY-NC", "CC BY NC", "by-nc-sa", compact "CCBYNC",
 * "Non-Commercial", "noncommercial", "non commercial use only".
 * Whole-token matching only — "second" or "England" never trip it,
 * and "Free Commercial Use" (Pixabay) is not non-commercial.
 */
export function hasNonCommercialTerm(licence?: string | null): boolean {
  const label = stripInvisibleChars(asLabel(licence)).toLowerCase();
  if (/non[-\s]?commercial/.test(label)) return true;
  // Batch 76: leet spelling is the same term.
  if (/\bn[0o]n[-\s]?c[0o]mmercial\b/.test(label)) return true;
  // Prose bans ("no commercial use", "personal use only",
  // "editorial use only") are non-commercial terms in plain words.
  const prose = licenceProseRestrictions(licence);
  if (
    prose.includes('no-commercial-use') ||
    prose.includes('personal-use-only') ||
    prose.includes('editorial-use-only') ||
    prose.includes('limited-audience-use-only') ||
    prose.includes('no-monetisation')
  ) {
    return true;
  }
  const tokens = licenceTokens(licence);
  if (tokens.includes('nc')) return true;
  // Compact forms with no separator: CCBYNC, BYNC, CCBYNCND, BYNCSA…
  const compact = tokens.join('');
  return /(^|cc)by(nc|nd)/.test(compact) && /bync/.test(compact);
}

/**
 * True when the label carries a no-derivatives (ND) term in any
 * spelling: "CC-BY-ND", "CC BY ND", "by-nd", compact "CCBYND",
 * "No-Derivatives", "no derivatives", "noderivatives".
 */
export function hasNoDerivativesTerm(licence?: string | null): boolean {
  const label = stripInvisibleChars(asLabel(licence)).toLowerCase();
  if (/no[-\s]?derivatives?/.test(label)) return true;
  // Prose bans ("derivatives not allowed", "no modifications",
  // "do not modify") are ND terms in plain words.
  if (licenceProseRestrictions(licence).includes('no-derivatives-prose')) return true;
  const tokens = licenceTokens(licence);
  if (tokens.includes('nd')) return true;
  const compact = tokens.join('');
  return /bynd/.test(compact);
}

export interface LicenceRestrictions {
  unknown: boolean;
  nonCommercial: boolean;
  noDerivatives: boolean;
  commercialAllowed: boolean;
  /** Every prose restriction found, hard bans and conditions alike. */
  proseRestrictions: LicenceProseRestriction[];
  /** Condition: asset itself must not be resold/redistributed. */
  resaleRestricted: boolean;
  /** Condition: a credit line must ship with the reel. */
  attributionRequired: boolean;
}

/** One structured read of a licence label, for sourcing and gates. */
export function licenceRestrictions(licence?: string | null): LicenceRestrictions {
  const proseRestrictions = licenceProseRestrictions(licence);
  return {
    unknown: isLicenceUnknown(licence),
    nonCommercial: hasNonCommercialTerm(licence),
    noDerivatives: hasNoDerivativesTerm(licence),
    commercialAllowed: commercialAllowedForLicence(licence),
    proseRestrictions,
    resaleRestricted: proseRestrictions.includes('no-resale'),
    attributionRequired: hasAttributionRequirement(licence),
  };
}

/**
 * Whether a licence label permits commercial use.
 *
 * Accepts the spellings real sources return: "CC0 1.0", "CC-BY 4.0",
 * "CC BY 4.0", "CCBY", "CC-BY-SA 4.0", "Pixabay Content License",
 * "Pexels License", "Public Domain". Rejects anything with an NC
 * (non-commercial) or ND (no-derivatives) term, in any spelling, and
 * rejects unknown/empty labels.
 */
/**
 * Batch 39 laundering terms: a permissive token paired with a
 * negation/expiry/fake-brand term is restrictive, never commercial
 * ("CC-BY, licence expired", "Not Pixabay - all rights reserved",
 * "fake-pixabay-license", "not authorized", "no permission
 * granted"). Targeted, not a blanket not/no ban: satisfiable
 * conditions ("no attribution required", "no resale", "free
 * commercial use") stay clean, as batch 27 pinned.
 */
const LICENCE_LAUNDERING =
  /\b(?:expired|revoked|terminated|lapsed|withdrawn|rescinded|formerly|proprietary|unknown|unverified|unauthori[sz]ed|unlicen[cs]ed|fake|clone|cloned|counterfeit|imitation)\b|\ball rights reserved\b|\bnot\s+(?:authori[sz]ed|licensed|licenced|cleared|permitted|granted)\b|\bno\s+permission\b|\bpermission\s+(?:denied|refused|not\s+granted)\b|\bwithout\s+(?:a\s+)?(?:licen[cs]e|permission|authori[sz]ation)\b|\b(?:not|no|never|non)[-\s]+(?:a\s+)?(?:pixabay|pexels|cc0|cc|creative\s+commons|public\s+domain)\b|\bnot\s+for\s+(?:commercial|agency|client)\s+use\b/i;
const hasLaunderingTerm = (text: string): boolean =>
  LICENCE_LAUNDERING.test(stripInvisibleChars(text));

/**
 * Batch 62: one hard-restriction read for export/record callers
 * that carry a claimed commercialAllowed flag beside a label.
 * True when the label itself is unknown/corrupt or carries an
 * NC/ND term, hard prose restriction or laundering term — a
 * claimed commercial flag must never survive it. An unrecognised
 * but unrestricted label ("creator original", "client-authorized")
 * is NOT hard here: the caller's claim stands or falls on its own
 * record, it is not upgraded by this read.
 */
export function hasHardLicenceRestriction(licence?: string | null): boolean {
  if (isLicenceUnknown(licence)) return true;
  if (hasInvisibleChars(asLabel(licence))) return true;
  if (hasLaunderingTerm(asLabel(licence))) return true;
  if (hasNonCommercialTerm(licence) || hasNoDerivativesTerm(licence)) return true;
  return licenceProseRestrictions(licence).some((r) => HARD_PROSE.has(r));
}

export function commercialAllowedForLicence(licence?: string | null): boolean {
  if (isLicenceUnknown(licence)) return false;
  // Batch 109 defence-in-depth: screened prose beside CC-BY/CC0/
  // Pixabay/Pexels never reads commercial-allowed (also covered by
  // the unknown + hard-prose reads above/below).
  if (screenedLicenceText(asLabel(licence))) return false;
  // Invisible/format characters in a licence label are corrupt
  // input (word-splitting laundering) — never commercial-allowed.
  if (hasInvisibleChars(asLabel(licence))) return false;
  if (hasLaunderingTerm(asLabel(licence))) return false;
  // NC / ND terms kill commercial use, wherever they appear in the label.
  if (hasNonCommercialTerm(licence) || hasNoDerivativesTerm(licence)) return false;
  // Restrictive prose wins over a permissive token: "CC-BY 4.0, no
  // commercial use" is a contradiction a human must resolve, never a
  // commercial clearance. (Attribution / no-resale conditions alone
  // do not block; they are recorded via licenceRestrictions.)
  if (licenceProseRestrictions(licence).some((r) => HARD_PROSE.has(r))) return false;
  const tokens = licenceTokens(licence);
  // Whole-token brand/public-domain reads only (batch 39): a
  // substring inside another word ("notpixabay", "xpublicdomainx")
  // is not the brand licence.
  const hasPublicDomain = tokens.some(
    (t, i) => t === 'public' && tokens[i + 1] === 'domain'
  );
  if (tokens.includes('cc0') || hasPublicDomain) return true;
  // CC-BY with hyphen, space or no separator ("CC-BY 4.0", "CC BY", "CCBY").
  if (tokens.includes('ccby')) return true;
  const ccIndex = tokens.indexOf('cc');
  if (ccIndex >= 0 && tokens[ccIndex + 1] === 'by') return true;
  if (tokens.includes('pixabay') || tokens.includes('pexels')) return true;
  return false;
}

/**
 * The two product modes that decide licence handling at sourcing time.
 * Mirrors ProofCutMode in personalMode.ts; kept as a local type so this
 * module stays dependency-free (personalMode imports gate helpers that
 * must not cycle back here).
 */
export type LicenceUseMode = 'personal' | 'agency';

/**
 * Whether a candidate with this licence may be sourced for the mode.
 *
 * - agency (commercial, and the product default — parseMode defaults
 *   to agency and generation carries no mode today): only licences
 *   that permit commercial use. NC, ND, unknown and unrecognised
 *   labels are filtered at sourcing/ranking time so the scene fills
 *   with a usable asset or falls through to the next rung.
 * - personal: the owner's own drafts keep every candidate, NC/ND
 *   included; personal mode turns rights problems into warnings plus
 *   a recorded attestation at approval/export (personalMode.ts), and
 *   the licence is still recorded honestly on the asset. Filtering
 *   here would silently change personal-mode semantics.
 */
export function licenceUsableForMode(
  licence: string | null | undefined,
  mode: LicenceUseMode
): boolean {
  // Exact 'personal' only: a corrupt/typo mode reads agency-strict,
  // never personal-lenient (batch 39, same rule as contentSniff).
  if (mode === 'personal') return true;
  return commercialAllowedForLicence(licence);
}

/** The label recorded for third-party video/meme assets with no real licence. */
export const LICENCE_UNKNOWN = 'licence unknown';

// ---------------------------------------------------------------------------
// Licence-NOTE classification (batch32 personalMode gate).
//
// Approval carries a prose licenceNote, not a bare label, so
// commercialAllowedForLicence(note) is the wrong read (most honest
// prose is not a licence label). This classifier looks for
// restrictive signals in the prose — unknown/unverified, NC/ND,
// editorial/personal-only, expired/revoked, all-rights-reserved,
// no-licence — plus satisfiable conditions (attribution, no-resale),
// and recognisable clear signals (CC0/CC-BY/Pixabay/Pexels/public
// domain/owned/authorized/licensed). A note with no recognisable
// signal is 'unrecognised', never silently clear: agency blocks
// until the typed acknowledgement, personal warns (personalMode.ts).
// ---------------------------------------------------------------------------

export type LicenceNoteState = 'clear' | 'condition' | 'restrictive' | 'missing' | 'unrecognised';

export interface LicenceNoteClassification {
  state: LicenceNoteState;
  /** Human-readable reasons, disclosed in UI/audit surfaces. */
  reasons: string[];
}

const RESTRICTIVE_NOTE_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\bunknown\b|\bunverified\b|\bnot (?:independently )?verified\b|\bnot treated as cleared\b/i, reason: 'licence is unknown/unverified' },
  { re: /\bno (?:usable )?licen[cs]e\b|\bwithout (?:a )?licen[cs]e\b|\bunlicen[cs]ed\b/i, reason: 'no licence is recorded' },
  { re: /\bexpired\b|\brevoked\b|\blicen[cs]e (?:has )?(?:expired|terminated)\b/i, reason: 'licence is expired or revoked' },
  // Batch 62 (batch61 hunt #1): lapsed/withdrawn/formerly and
  // scope/consent prose classify restrictive beside any clear
  // signal ("I own the footage, do not monetize" was clear).
  { re: /\b(?:lapsed|withdrawn|rescinded|formerly|proprietary)\b|\bnot anymore\b|\bno longer (?:valid|licensed|licenced|permitted|available|authori[sz]ed)\b/i, reason: 'licence/rights are lapsed, withdrawn, former or proprietary — not a current permission' },
  { re: /\ball rights reserved\b/i, reason: 'all rights reserved by the rights holder' },
  { re: /\bnot (?:cleared|licensed|authori[sz]ed) for (?:commercial|agency|client) use\b/i, reason: 'not cleared for commercial/agency use' },
  // Batch 39: negated clear-signals read restrictive, never clear
  // ("not authorized", "no permission granted", "not licensed
  // stock" previously matched the clear signal's authorized/
  // licensed-stock/permission-granted arms).
  { re: /\bnot\s+(?:authori[sz]ed|licensed|licenced|cleared|permitted|granted)\b|\bunauthori[sz]ed\b/i, reason: 'note negates the authorization/licence it mentions' },
  { re: /\bno\s+permission\b|\bpermission\s+(?:denied|refused|not\s+granted)\b|\bwithout\s+(?:permission|authori[sz]ation)\b/i, reason: 'permission is not granted' },
  { re: /\b(?:fake|clone|cloned|counterfeit|imitation)\b|\b(?:not|no|never|non)[-\s]+(?:a\s+)?(?:pixabay|pexels|cc0|cc|creative\s+commons|public\s+domain)\b/i, reason: 'note negates/fakes the brand licence it mentions' },
];

const CLEAR_NOTE_SIGNAL =
  /\bcc0\b|\bcc[-\s]?by\b|\bcreative commons\b|\bpixabay\b|\bpexels\b|\bpublic domain\b|\bown(?:s|ed)? (?:the )?(?:footage|media|content|rights)\b|\bcreator[-\s]owned\b|\bauthori[sz]ed\b|\bauthori[sz]ation recorded\b|\blicen[cs]ed (?:stock|audio|music|footage|media)\b|\bpermission (?:granted|recorded|given)\b|\bcommercial use (?:allowed|permitted)\b|\bfree commercial use\b/i;

export function classifyLicenceNote(note?: string | null): LicenceNoteClassification {
  const text = typeof note === 'string' ? note.trim() : '';
  if (!text) {
    return { state: 'missing', reasons: ['no licence note is recorded'] };
  }
  // Batch 76: bounded scan — an overlong note is corrupt, never
  // clear, and is not scanned whole.
  if (text.length > 5000) {
    return {
      state: 'restrictive',
      reasons: ['licence note is overlong/corrupt — not read as clear'],
    };
  }
  const reasons: string[] = [];
  // Invisible/format characters are corrupt input (word-splitting
  // laundering) — restrictive, never clear; pattern reads below run
  // on the de-invisibled text so split restrictions still name.
  if (hasInvisibleChars(text)) {
    reasons.push('licence note carries invisible/format characters — corrupt, never read as clear');
  }
  const readText = stripInvisibleChars(text);
  // Batch 109: screened prose in a note is restrictive, never a
  // condition beside a clear signal; the text itself is withheld.
  if (screenedLicenceText(text)) {
    reasons.push('licence note carries screened text (secret/token label, guarantee/clearance claim, injection, or a phone/email) — licence unknown, not read as clear');
  }
  for (const { re, reason } of RESTRICTIVE_NOTE_PATTERNS) {
    if (re.test(readText)) reasons.push(reason);
  }
  if (hasNonCommercialTerm(text)) reasons.push('licence carries a non-commercial / editorial / personal-use / limited-audience / no-monetisation restriction');
  const prose = licenceProseRestrictions(text);
  if (prose.includes('no-ads-use')) reasons.push('licence bars ads/advertising/marketing use');
  if (prose.includes('limited-scope-use-only')) reasons.push('licence is limited to a named scope (print/festival/territory/merchandise/brand or a validity window) — not a general commercial permission');
  if (prose.includes('consent-required')) reasons.push('use requires written consent that is not recorded as granted');
  if (prose.includes('licence-no-longer-valid')) reasons.push('licence/rights are lapsed, withdrawn, former or time-expired');
  // Batch 76: every other hard prose restriction (do-not-use,
  // preview/sample, takedown/DMCA, fee, guarantee/clearance
  // claim, territory/dated/one-time scope) is restrictive in a
  // note too, beside any clear signal.
  if (prose.some((r) => HARD_PROSE.has(r))) {
    reasons.push('licence note carries a restrictive term (use ban, preview/sample, disputed rights, fee, dated/territory/one-time scope, or a guarantee/clearance claim) — not a general commercial permission');
  }
  if (hasNoDerivativesTerm(text)) reasons.push('licence carries a no-derivatives restriction');
  if (reasons.length > 0) return { state: 'restrictive', reasons: [...new Set(reasons)] };

  const conditions: string[] = [];
  if (hasAttributionRequirement(text) || /\bcc[-\s]?by\b/i.test(readText)) {
    conditions.push('attribution/credit must ship with the reel');
  }
  if (hasResaleRestrictionTerm(text)) {
    conditions.push('the asset itself must not be resold or redistributed');
  }
  if (CLEAR_NOTE_SIGNAL.test(readText)) {
    return conditions.length
      ? { state: 'condition', reasons: conditions }
      : { state: 'clear', reasons: [] };
  }
  if (conditions.length) return { state: 'condition', reasons: conditions };
  return {
    state: 'unrecognised',
    reasons: ['licence note does not record a recognisable licence, ownership, or permission'],
  };
}
