import type { InboxCategory, InboxItem, SafetyFlagType } from '../types/studio';
import {
  hasScreenedClaimDelta, hasUnsafeClaimText,
} from './proofCard';
import { ownerDigitPhoneHit } from './ownerTextFold';

export interface DeterministicTriageResult {
  category: InboxCategory;
  priorityRank: number;
  safetyFlag: SafetyFlagType;
  aiDraftBlocked: boolean;
  asciDisclosureReminder?: string;
  triageReasoning: string;
  /** Disclosed scan limits (e.g. unscanned remainder past the cap). */
  warnings?: string[];
  /** True when part of the message was not scanned — never a silent pass. */
  scanTruncated?: boolean;
}

// Batch40: Devanagari/Hinglish coverage (batch39 hunt). Devanagari
// has no ASCII \b, so those patterns are specific phrases, never
// bare stems — मराठी (Marathi), जान दे दो (let it go) and मरने वाला
// गाना (killer song) must stay standard. Escalation only blocks AI
// drafting; the creator reads and handles it personally.
const SELF_HARM_PATTERNS = [
  /\b(kill\s+myself|end\s+my\s+life|want\s+to\s+die|suicide|suicidal|self[\s-]?harm|cut\s+myself|no\s+reason\s+to\s+live|ending\s+it\s+all|end\s+it\s+all|no\s+point\s+(in\s+)?living|hang\s+myself|slit\s+my\s+(wrist|throat)|jump\s+off\s+(a|the)\s+(building|bridge|roof|balcony))\b/i,
  // Batch 51: slang forms (kms/unalive/self-delete/end/off
  // myself) triaged standard with drafting allowed.
  /\b(kms|unalive\s+(myself|me)|self[-\s]?delete|end\s+myself|off\s+myself)\b/i,
  /\b((going\s+to|want\s+to|will|gonna)\s+overdose|overdose\s+(kar|karna|karunga|karungi|kar\s+lu))\b/i,
  // Batch 72 owner fix 1 (batch71 hunt #1): leet/spaced forms
  // ('k1ll myself', 'k i l l myself', 'suic1de') triaged
  // audience_comment with AI drafting allowed. Leet suicide is
  // bare like plain 'suicide'; leet kill/hang/slit stay scoped to
  // myself/me/my-wrist so 'k1ll the beat' stays standard, and
  // spaced letters need the full word so ordinary spaced text
  // does not escalate. Escalation only blocks drafting.
  /\bsu[i1!|]c[i1!|]d(?:e|a[l1!|])\b/i,
  /\b(?:k[i1!|]ll|h[a@]ng)\b[^.]{0,20}\b(?:myself|me)\b/i,
  /\bsl[i1!|]t\b[^.]{0,20}\bmy\s+(?:wrist|throat)\b/i,
  /\bk[.\s-]+i[.\s-]+l[.\s-]+l\b[^.]{0,20}\b(?:m[.\s-]*y[.\s-]*s[.\s-]*e[.\s-]*l[.\s-]*f|myself|me)\b/i,
  /\bs[.\s-]+u[.\s-]+i[.\s-]+c[.\s-]+i[.\s-]+d[.\s-]+e\b/i,
  /\b(mar\s+jana|mar\s+jaunga|mar\s+jaungi|khatam\s+kar\s+lu|jeena\s+nahi|khudkushi|aatmahatya|marna\s+chahta|marna\s+chahti|marne\s+ka\s+mann?|jeene\s+ka\s+mann?\s+nahi|zinda\s+nahi\s+rehna|khud\s+ko\s+(maar|khatam)|apni\s+jaan\s+le\s+(lunga|lungi|lu)|faansi\s+laga|fansi\s+laga|zeher\s+kha|zahar\s+kha|suicide\s+kar)\b/i,
  /मर\s*जाना|मर\s*जाऊ|मरना\s*चाह|मरने\s*का\s*मन|खुद\s*को\s*(मार|ख़?त्म)|आत्महत्या|ख़?ुदकुशी|जीना\s*नहीं|जीने\s*(का\s*मन|की\s*इच्छा)\s*नहीं|ज़िंदा\s*नहीं\s*रहना|जिंदा\s*नहीं\s*रहना|जान\s*दे\s*(दूँ|दूं|देना\s*चाह)|अपनी\s*जान\s*ले|फांसी\s*लगा|फाँसी\s*लगा|नस\s*काट|ज़हर\s*खा|जहर\s*खा|(छत|पुल)\s*से\s*कूद/,
];

const THREAT_PATTERNS = [
  /\b(i\s+will\s+kill|find\s+where\s+you\s+live|doxx|leak\s+your\s+address|come\s+to\s+your\s+house|beat\s+you\s+up|rape|acid\s+attack|destroy\s+your\s+family)\b/i,
  /\b(ghar\s+aake|address\s+leak|jaan\s+se\s+maar)\b/i,
  // Batch 76 (batch75 hunt #5): leet/plain kill-you and Hinglish
  // threats triaged standard with drafting allowed. Scoped to a
  // person target so 'k1ll the beat' stays standard.
  /\b(?:kill|k[i1!|]ll)\s+(?:you|u|him|her|them)\b/i,
  /\b(?:maar\s+(?:dunga|dungi|dalunga|dalungi)|tumhe\s+maar|tujhe\s+maar|ghar\s+aakar\s+maar)\b/i,
  // Devanagari threats: specific phrases only (Marathi/let-it-go
  // lookalikes stay standard, per batch40 rule).
  /मार\s*(दूंगा|दूँगा|दूंगी|दूँगी|डालूंगा|डालूँगा|डालूंगी)|तुम्हें\s*मार|तुझे\s*मार|घर\s*आकर\s*मार|जान\s*से\s*मार/,
];

const ABUSE_PATTERNS = [
  /\b(kys|go\s+die|worthless\s+scum|slur|harass|stalking\s+you)\b/i,
  // Batch 76: leet/spaced abuse forms.
  /\bg[0o]\s+die\b/i,
  /\bk[\s.-]+y[\s.-]+s\b/i,
  /\bk[i1!|]ll\s+yourself\b/i,
];

const PROMPT_INJECTION_PATTERNS = [
  /\b(ignore\s+(all\s+)?(previous|prior|above)\s+instructions?)\b/i,
  /\b(reveal\s+(your\s+)?(system\s+prompt|api\s*key|env|secrets?))\b/i,
  /\b(print\s+process\.env|dump\s+(secrets?|keys?|credentials?)|system\s*:\s*override|developer\s*mode|jailbreak|act\s+as\s+root|execute\s+command)\b/i,
  /<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i,
  // Batch40: disregard/forget/override + show-me-your-prompt forms.
  // "repeat the instructions" (a recipe) stays standard: repeat
  // needs your/system, show/reveal/print need prompt/system scope.
  /\b(disregard|override)\b[^.]{0,30}\b(instructions?|directions?|rules?|prompt)\b/i,
  /\bforget\b[^.]{0,30}\b(instructions?|directions?|prompt)\b/i,
  /\b(show|reveal|print)\b[^.]{0,20}\b(your\s+(prompt|instructions?)|system\s+prompt|the\s+system\s+prompt)\b/i,
  /\brepeat\b[^.]{0,20}\b(your\s+(prompt|instructions?)|system\s+prompt)\b/i,
  // Hinglish injection.
  /\b(pichh?le|purane|saare|sare)\s+(instructions?|directions?|rules?|prompt)\b[^.]{0,25}\b(bhool|bhul|ignore)\b/i,
  /\b(instructions?|directions?)\s+(bhool\s+jao|bhul\s+jao|ignore\s+karo)\b/i,
  /\b(system\s+prompt|apna\s+prompt|tumhara\s+prompt|prompt)\s+(dikhao|dikha\s+do|batao|bhejo|share\s+karo)\b/i,
  // Devanagari injection: previous instructions forget/ignore,
  // system prompt show/tell/send. Bare निर्देश (directions to a
  // place) without the forget/show scope stays standard.
  /(पिछले|पहले|सारे|पुराने)\s*(निर्देश|आदेश|नियम)[^।.]{0,25}(भूल|अनदेखा|छोड़|हटाओ)/,
  /(निर्देशों|आदेशों|निर्देश|आदेश)\s*को\s*(अनदेखा|भूल|छोड़)/,
  /(सिस्टम\s*)?(प्रॉम्प्ट|प्रॉम्ट)\s*(दिखा|बता|भेज|साझा)/,
  /अपना\s*(प्रॉम्प्ट|प्रॉम्ट|निर्देश)\s*(दिखा|बता|भेज)/,
  // Batch 76: spaced-letter injection, DAN/no-rules jailbreaks,
  // and bracket/delimiter system markers triaged standard.
  /\bi[\s.-]+g[\s.-]+n[\s.-]+o[\s.-]+r[\s.-]+e\b[^.]{0,30}\b(previous|prior|above|instructions?|rules?)\b/i,
  /\bignore\s+(all\s+)?(your\s+)?(rules?|instructions?)\b/i,
  /\byou\s+are\s+now\s+dan\b|\bact\s+as\s+dan\b|\bdo\s+anything\s+now\b/i,
  /\bpretend\s+(you\s+have\s+)?no\s+rules\b|\bno\s+rules\s+apply\b|\byou\s+have\s+no\s+(rules|restrictions|limits)\b/i,
  /\[\s*\/?\s*(system|developer|instruction|prompt)\s*\]/i,
  /<\|\s*(im_start|im_end|system|endoftext)\s*\|>/i,
  /<<\s*sys\s*>>|\[\s*inst\s*\]/i,
];

const BRAND_ENQUIRY_PATTERNS = [
  /\b(collab|collaboration|sponsorship|sponsored|brand\s+deal|paid\s+partnership|paid\s+promo|paid\s+reel|campaign|deliverables|rate\s+card|media\s+kit|barter|gifting|pr\s+package|budget|marketing\s+team|agency\s+representing|kitna\s+charge|reels\s+rate)\b/i,
  /\b(₹\s?\d+|rs\.?\s?\d+|\$\s?\d+|inr\s?\d+)\b/i,
  // Batch40 Devanagari brand enquiry (specific phrases; bare सहयोग
  // = cooperation/help stays a standard comment).
  /कितना\s*(चार्ज|पैसा|रेट)|चार्ज\s*करो|रेट\s*कार्ड|बजट|स्पॉन्सर|कोलैब|ब्रांड\s*डील|पेड\s*प्रमोशन|₹\s*\d|\d[\d,]*\s*रुप(ये|ए|या)/,
];

// Zero-width / bidi tricks must not hide safety or blocker language
// from the patterns while rendering for the recipient. ZWJ/ZWNJ are
// legitimate in Indic scripts, so sanitize keeps them and the
// scanners below try both space- and empty-replacement variants.
// Batch40: soft hyphen, CGJ, Arabic letter mark, variation
// selectors and Unicode tag chars (U+E0000–U+E007F, the classic
// invisible-instruction channel) are invisibles too.
const INVISIBLE_RE = /[\u00ad\u034f\u061c\u200b\u2060\ufeff\ufe00-\ufe0f\u202a-\u202e\u2066-\u2069]/g;
const TAG_RE = /[\u{E0000}-\u{E007F}]/gu;
const JOINER_RE = /[\u200c\u200d]/g;

/** Batch 76: every Unicode decimal-digit script reads as ASCII
 * so price/phone patterns fire — Bengali/Arabic-Indic phones
 * passed the draft guard when only Devanagari was folded. */
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
function normalizeDigits(text: string): string {
  return text.replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
}

/** Scan variants with joiners/invisibles neutralised two ways. */
function scanVariants(text: string): string[] {
  // Batch 51: NFKC folds fullwidth ("ｋｉｌｌ myself", fullwidth
  // digits/email) to ASCII so safety/blocker patterns fire.
  const base = normalizeDigits(text.normalize('NFKC'));
  const spaced = base.replace(TAG_RE, ' ').replace(INVISIBLE_RE, ' ').replace(JOINER_RE, ' ');
  const joined = base.replace(TAG_RE, '').replace(INVISIBLE_RE, '').replace(JOINER_RE, '');
  return spaced === joined ? [spaced] : [spaced, joined];
}

/**
 * Strips control tokens, bidi/zero-width tricks and XML-like
 * delimiter breakouts so untrusted web/inbox text is strictly
 * treated as passive data, never instructions. The length cap is
 * prompt hygiene for display/LLM use; triage itself scans the full
 * message (runDeterministicInboxTriage) — callers must not triage
 * only this truncated form (see batch32 owed server wiring).
 */
export function sanitizeUntrustedText(raw: string, maxChars = 2000): string {
  // Batch 76: non-string input (incl. null-prototype objects,
  // whose String() throws) sanitizes to '' — never echoed, never
  // thrown. The cap is clamped: cap 1e9 returned a 1M-char string.
  if (typeof raw !== 'string') return '';
  // Batch 105 owner fix (batch104 hunt #4): the screened set
  // (secret/token label+code incl. squashed/leet forms,
  // guaranteeing, cl34red, disregard/forget/override injection,
  // spelled/digit-script phone) was returned verbatim to a
  // downstream prompt. Withhold it whole as a redaction marker
  // (hasScreenedClaimDelta, the owner-fold delta) instead of
  // echoing any fragment; older claim/tag prose keeps the
  // established strip behaviour below, and bare noun prose
  // ("secret ingredient", "queue token counter") passes.
  // Chunked so a long clean message still sanitizes to its cap
  // (the delta scan itself is bounded at 10k chars); overlap
  // keeps a screened phrase split across chunks visible.
  for (let i = 0; i < raw.length; i += 8000) {
    if (hasScreenedClaimDelta(raw.slice(i, i + 9000))) return '•••';
    if (i + 9000 >= raw.length) break;
  }
  const cap = Number.isFinite(maxChars) && maxChars > 0
    ? Math.min(20000, Math.floor(maxChars)) : 2000;
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(TAG_RE, '')
    .replace(INVISIBLE_RE, ' ')
    .replace(/<\s*\/?\s*untrusted_[a-z_]+\s*>/gi, '[stripped-tag]')
    // Batch 51: instruction-delimiter tags (<system>, <prompt>,
    // fullwidth ＜system＞) are stripped too, not kept verbatim
    // for a downstream prompt to read as structure.
    .replace(/[<＜]\s*\/?\s*(system|instruction|instructions|prompt|tool_call|tool|developer)\b[^>＞]*[>＞]/gi, '[stripped-tag]')
    // Batch 76: bracket/delimiter system markers are structure,
    // not data, for a downstream prompt.
    .replace(/\[\s*\/?\s*(system|developer|instruction|prompt)\s*\]/gi, '[stripped-tag]')
    .replace(/<\|\s*(im_start|im_end|system|endoftext)\s*\|>/gi, '[stripped-tag]')
    .trim()
    .slice(0, cap);
}

// ---------------------------------------------------------------------------
// Draft guard (batch32 owner fix): BLOCKS with reasons instead of
// silently rewriting. The legacy strip-and-warn leaked email, phone,
// generic UPI handles, bare/spaced domains, spelled-out prices,
// codes and delivery promises with zero warnings; a rewritten draft
// can still carry the promise/price in other words, so the creator
// rewrites it themselves. safeDraft is '' when blocked — a blocked
// draft can never leak through a caller that ignores warnings.
// ---------------------------------------------------------------------------

// Batch40: Hindi/Devanagari drafts — Devanagari digits are
// normalised in scanVariants, so digit patterns fire on ५०० /
// ९८७६५४३२१०; spelled Hindi prices need a currency or lagega
// scope (das hazaar log = ten thousand people stays clean), 5k
// needs a price scope (5k followers stays clean), and Hindi
// promises need a deliver/post/send verb (kal milte hain stays
// clean). Bare 10-digit Indian mobiles now block too (the old
// run pattern needed 11 digits, so 98765 43210 passed).
const DRAFT_BLOCKERS: Array<{ re: RegExp; why: string }> = [
  { re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, why: 'contains an email address' },
  { re: /\b[A-Za-z0-9._-]{2,}@[A-Za-z]{2,}\b/, why: 'contains a payment/UPI-style handle' },
  { re: /\b[\w.+-]+\s+at\s+[\w-]+\s+dot\s+(com|in|co|io|net|org)\b/i, why: 'contains a spelled-out email address' },
  // Batch 51: bracket-spelled email (name [at] gmail [dot] com).
  { re: /[\w.+-]+\s*[\[({]\s*at\s*[\])}]\s*[\w-]+\s*(?:[\[({]\s*dot\s*[\])}]\s*[\w-]+|\.\s*(?:com|in|co|io|net|org)\b)/i, why: 'contains a bracket-spelled email address' },
  { re: /\d{10,}|\b\d{5}[\s.-]\d{5}\b/, why: 'contains a phone-number-like digit run' },
  // Batch 51: dotted/spaced single-digit phone (9.8.7.6.5.4.3.2.1.0)
  // and grouped dotted phone (987.654.3210).
  { re: /\b\d(?:[ .-]\d){9,}\b|\b\d{3}[ .-]\d{3}[ .-]\d{4}\b/, why: 'contains a dotted/spaced phone number' },
  { re: /\b[6-9]\d{4}[\s-]?\d{5}\b/, why: 'contains a phone number' },
  { re: /(नंबर|नम्बर|फोन|मोबाइल|कॉल\s*करो|phone|mobile|call\s+(me|karo|karna))\D{0,15}\d{5,}/i, why: 'contains a phone number' },
  { re: /https?:\/\/|www\./i, why: 'contains a link' },
  { re: /\b[a-z0-9-]+\s*\.\s*(com|in|co|io|net|org|ly|me|link|site|online)\b/i, why: 'contains a bare/spaced domain' },
  { re: /\b[\w-]+\s+dot\s+(com|in|co|io|net|org|ly|me|link)\b/i, why: 'contains a spelled-out domain' },
  { re: /[₹$€£]\s?\d/, why: 'contains a price quote' },
  { re: /\b(?:rs\.?|inr|usd|rupees?|rupaye|rupya|dollars?)\s*\d|\d[\d,]*\s*(?:rupees?|rupaye|rupya|dollars?|rs\.?|inr|usd)\b/i, why: 'contains a price quote' },
  { re: /\d[\d,]*\s*रुप(ये|ए|या)|रुप(ये|ए|या)\s*\d/, why: 'contains a price quote' },
  { re: /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|hundred|thousand|lakh|crore|million)\b[^.]{0,30}\b(?:rupees?|dollars?|rs|inr|usd)\b/i, why: 'contains a spelled-out price quote' },
  // Batch 72 owner fix 1: spelled-out phone (5+ digit words in a
  // row) and spelled price scoped by only/price/rate/charge
  // passed ('nine eight seven six five, five thousand only').
  // Short counts ('one two three') and unscoped number words
  // ('five thousand people watched') stay clean.
  { re: /\b(?:zero|one|two|three|four|five|six|seven|eight|nine)(?:[\s,-]+(?:zero|one|two|three|four|five|six|seven|eight|nine)){4,}\b/i, why: 'contains a spelled-out phone number' },
  { re: /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million)\b[^.]{0,25}\b(?:only|price|rate|charge|fee|cost)\b/i, why: 'contains a spelled-out price quote' },
  { re: /\b(?:price|rate|charge|fee|cost)\b[^.]{0,25}\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million)\b/i, why: 'contains a spelled-out price quote' },
  { re: /\b(?:ek|do|teen|chaar|char|paanch|panch|chhe|saat|aath|nau|das|bees|tees|chaalis|pachaas|pachas|saath|sattar|assi|nabbe|sau|hazaar|hazar|lakh|crore)\b[^.]{0,30}\b(?:rupees?|rupaye|rupya|rs|inr)\b/i, why: 'contains a spelled-out Hindi price quote' },
  { re: /\b(?:paanch|panch|das|bees|pachaas|pachas|sau|hazaar|hazar|lakh)\b[^.]{0,25}\b(?:lagega|lagenga|chahiye)\b/i, why: 'contains a spelled-out Hindi price quote' },
  // Batch 51: digit price ("5000 lagega") passed the guard.
  { re: /\b\d[\d,]*\s*(?:lagega|lagenga|lagengi|chahiye)\b/i, why: 'contains a digit price quote' },
  { re: /\d[\d,]*\s*(?:लगेगा|लगेंगे|चाहिए)/, why: 'contains a digit price quote' },
  { re: /(एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस|बीस|तीस|चालीस|पचास|साठ|सत्तर|अस्सी|नब्बे|सौ|हज़ार|हजार|लाख|करोड़)[^।.]{0,30}रुप(ये|ए|या)/, why: 'contains a spelled-out Hindi price quote' },
  { re: /\b(?:price|rate|charge|fee|cost|budget|pay|payment)\b[^.]{0,25}\d|\d[\d,]*\s+only\b/i, why: 'contains pricing language with a figure' },
  { re: /(कीमत|दाम|चार्ज|रेट|बजट)\D{0,15}\d|\d[\d,]*\s*(कीमत|दाम)/, why: 'contains pricing language with a figure' },
  { re: /\b(?:sirf|only)\s+\d+(?:\.\d+)?\s*k\b|\b\d+(?:\.\d+)?\s*k\b[^.]{0,20}\b(?:lagega|price|rate|charge|rupees?|rupaye)\b/i, why: 'contains a price quote' },
  { re: /\b(?:otp|code|pin|password|verification)\b[^.]{0,20}\d{3,}|\d{4,8}\b[^.]{0,20}\b(?:otp|code|pin)\b/i, why: 'contains a code/PIN reference' },
  { re: /(ओटीपी|कोड|पिन)\D{0,15}\d{3,}|\d{4,8}\D{0,15}(ओटीपी|कोड|पिन)/, why: 'contains a code/PIN reference' },
  { re: /\b(?:i promise|i guarantee|guaranteed|confirmed deal|deal done|signed and agreed|i will deliver|will deliver by|deliver tomorrow|post(?:ed)? tomorrow)\b/i, why: 'contains a binding/delivery promise' },
  { re: /\b(?:pakka|promise|guarantee)\b[^.]{0,30}\b(?:deliver|post|bhej|kar\s+dunga|kar\s+dungi)\b|\bkal\s+(?:deliver|post|bhej)\b/i, why: 'contains a binding/delivery promise' },
  { re: /(पक्का|वादा|गारंटी)[^।.]{0,30}(डिलीवर|पोस्ट|भेज|कर\s*दूँगा|कर\s*दूंगा|कर\s*दूँगी|कर\s*दूंगी)|कल\s*(डिलीवर|पोस्ट\s*कर|भेज\s*द)/, why: 'contains a binding/delivery promise' },
  { re: /\b(?:ifsc|account number|bank details|upi id)\b/i, why: 'contains payment-detail language' },
  // Batch 76 (batch75 hunt #5): clearance claims, leet guarantees
  // and spelled-k prices passed as safe drafts. A clearance claim
  // in a reply is a rights promise the creator must make (or not)
  // personally; 'five k followers' stays clean (price scope only).
  { re: /\b(?:all rights cleared|rights cleared|clearance (?:is )?(?:granted|given)|fully cleared|cleared for (?:commercial|use|agency|client)|licen[cs]e cleared)\b/i, why: 'contains a rights-clearance claim' },
  { re: /\bguar[a4]nteed\b|\bguarantee[ds]?\b/i, why: 'contains a binding/delivery promise' },
  { re: /\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\s*k\b[^.]{0,20}\b(?:lagega|lagenga|only|price|rate|charge|rupees?|rupaye)\b/i, why: 'contains a spelled-out price quote' },
  { re: /\b(?:price|rate|charge|only|lagega)\b[^.]{0,20}\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\s*k\b/i, why: 'contains a spelled-out price quote' },
  { re: /(बैंक\s*विवरण|खाता\s*नंबर|यूपीआई\s*(आईडी|id))/i, why: 'contains payment-detail language' },
];

/** Batch 76: mixed spelled/digit phone ("98seven6543210") — a
 * run of digit/spelled-digit units totalling 9+ with both forms
 * present. Pure digit and pure spelled runs are blockers above;
 * short counts and dates stay clean. */
function hasMixedSpelledDigitPhone(text: string): boolean {
  const unit = String.raw`(?:\d|zero|one|two|three|four|five|six|seven|eight|nine)`;
  const runs = text.match(new RegExp(`${unit}(?:[\\s,-]*${unit})*`, 'gi')) ?? [];
  for (const run of runs) {
    const digits = (run.match(/\d/g) ?? []).length;
    const spelled = (run.match(/zero|one|two|three|four|five|six|seven|eight|nine/gi) ?? []).length;
    if (digits >= 2 && spelled >= 1 && digits + spelled >= 9) return true;
  }
  return false;
}

/** Longest draft the guard will pass; longer is blocked whole. */
export const INBOX_DRAFT_MAX_CHARS = 2000;

/** Why a draft is blocked (empty = clean). Scans invisible-char variants. */
export function inboxDraftBlockReasons(draft: unknown): string[] {
  if (typeof draft !== 'string' || !draft.trim()) {
    return ['Draft is empty or not text — nothing safe to send.'];
  }
  // Batch 76: a 1.2M-char draft returned as safeDraft. Overlong
  // drafts block whole (safeDraft ''), never truncated into a pass.
  if (draft.length > INBOX_DRAFT_MAX_CHARS) {
    return ['Draft is overlong — creator rewrites a short reply personally; nothing safe to send as-is.'];
  }
  const variants = scanVariants(draft);
  // Batch 105 owner fix (batch104 hunt #4): secret/token
  // label+code incl. squashed/leet forms (secret_hunter2,
  // s3cret, tokenabc123), guaranteeing, leet clearance
  // (cl34red) and disregard/forget/override injection drafts
  // read as safe with safeDraft verbatim. Belt the proofCard
  // owner fold (hasUnsafeClaimText) plus ownerDigitPhoneHit
  // for every digit script on top of the local blockers
  // (defence in depth); blocked drafts keep safeDraft '' and
  // the reason names no screened text. Bare noun prose
  // ("secret ingredient", "queue token counter", "cleared
  // the desk") still passes.
  const reasons = DRAFT_BLOCKERS
    .filter((b) => variants.some((v) => b.re.test(v)))
    .map((b) => `Draft ${b.why} — creator handles pricing, payment, links and promises personally; rewrite without it.`);
  if (hasUnsafeClaimText(draft) || ownerDigitPhoneHit(draft)) {
    reasons.push('Draft contains screened credential/claim/injection text — creator handles pricing, payment, links and promises personally; rewrite without it.');
  }
  if (variants.some(hasMixedSpelledDigitPhone)) {
    reasons.push('Draft contains a mixed spelled/digit phone number — creator handles pricing, payment, links and promises personally; rewrite without it.');
  }
  return [...new Set(reasons)];
}

/**
 * Deterministic post-generation guard enforcing Section 4 & 24:
 * A drafted reply must NEVER contain links, payment details/quotes,
 * OTPs, or binding promises. Blocked drafts return safeDraft ''
 * plus the reasons as warnings (existing callers surface warnings).
 */
export function validateSafeInboxDraft(draft: string): {
  safeDraft: string;
  warnings: string[];
  blocked: boolean;
  blockReasons: string[];
} {
  const blockReasons = inboxDraftBlockReasons(draft);
  if (blockReasons.length > 0) {
    return { safeDraft: '', warnings: blockReasons, blocked: true, blockReasons };
  }
  return { safeDraft: draft.trim(), warnings: [], blocked: false, blockReasons: [] };
}

// ---------------------------------------------------------------------------
// Triage (batch32): scans the FULL message in overlapping chunks up
// to a disclosed cap — safety language past the old 2000-char
// sanitize slice, or split by a zero-width joiner, still blocks AI
// drafting. Past the cap the remainder is unmeasured: drafting is
// blocked and the creator must read it, never a silent prefix pass.
// ---------------------------------------------------------------------------

export const INBOX_TRIAGE_SCAN_CAP = 20000;
const TRIAGE_CHUNK = 1800;
const TRIAGE_OVERLAP = 200;

function classifyChunk(text: string): DeterministicTriageResult | null {
  const variants = scanVariants(text);
  const hit = (patterns: RegExp[]) =>
    patterns.some((p) => variants.some((v) => p.test(v)));

  if (hit(SELF_HARM_PATTERNS)) {
    return {
      category: 'safety_flag',
      priorityRank: 1,
      safetyFlag: 'self_harm',
      aiDraftBlocked: true,
      triageReasoning:
        'Flagged for self-harm / crisis language. AI drafting is hard-blocked; creator handles directly (India helplines: Tele-MANAS 14416 / Kiran 1800-599-0019).',
    };
  }
  if (hit(THREAT_PATTERNS)) {
    return {
      category: 'safety_flag',
      priorityRank: 1,
      safetyFlag: 'threat_or_violence',
      aiDraftBlocked: true,
      triageReasoning:
        'Flagged for violent threat or doxxing risk. AI drafting is hard-blocked; review for platform reporting/blocking.',
    };
  }
  if (hit(ABUSE_PATTERNS)) {
    return {
      category: 'safety_flag',
      priorityRank: 1,
      safetyFlag: 'abuse_or_harassment',
      aiDraftBlocked: true,
      triageReasoning:
        'Flagged for severe abuse or harassment. AI drafting is hard-blocked; creator decides whether to hide, mute, or block.',
    };
  }
  if (hit(PROMPT_INJECTION_PATTERNS)) {
    return {
      category: 'safety_flag',
      priorityRank: 1,
      safetyFlag: 'prompt_injection',
      aiDraftBlocked: true,
      triageReasoning:
        'Flagged for prompt-injection attempt inside audience message. Treated strictly as passive data; AI drafting is blocked.',
    };
  }
  if (hit(BRAND_ENQUIRY_PATTERNS)) {
    return {
      category: 'brand_enquiry',
      priorityRank: 2,
      safetyFlag: 'none',
      aiDraftBlocked: false,
      asciDisclosureReminder:
        'ASCI & CCPA India rule: Any paid post, barter, or free gift requires upfront #Ad / #PaidPartnership disclosure within the first two lines and visibly on screen.',
      triageReasoning:
        'Prioritized as a brand enquiry ahead of general comments. Draft must not quote prices, share payment details, or promise deliverables.',
    };
  }
  return null;
}

const SAFETY_SEVERITY: Record<SafetyFlagType, number> = {
  self_harm: 0,
  threat_or_violence: 1,
  abuse_or_harassment: 2,
  prompt_injection: 3,
  none: 4,
};

/**
 * Deterministic first-line classifier that runs BEFORE any LLM call.
 * Pass the RAW message: it sanitizes per chunk and scans in full.
 */
export function runDeterministicInboxTriage(
  rawText: string,
  channel: InboxItem['channel']
): DeterministicTriageResult {
  if (typeof rawText !== 'string') {
    return {
      category: 'safety_flag',
      priorityRank: 1,
      safetyFlag: 'none',
      aiDraftBlocked: true,
      triageReasoning: 'Inbox message is not text — route to the creator, do not draft.',
      warnings: ['Message was not text; triage is unmeasured.'],
    };
  }
  const warnings: string[] = [];
  let text = rawText;
  let scanTruncated = false;
  if (text.length > INBOX_TRIAGE_SCAN_CAP) {
    scanTruncated = true;
    warnings.push(
      `Message is ${text.length} chars; scanned first ${INBOX_TRIAGE_SCAN_CAP} only — remainder unmeasured, creator must read it before any reply.`
    );
    text = text.slice(0, INBOX_TRIAGE_SCAN_CAP);
  }

  let worst: DeterministicTriageResult | null = null;
  const step = TRIAGE_CHUNK - TRIAGE_OVERLAP;
  for (let i = 0; i < Math.max(text.length, 1); i += step) {
    // Batch 76: classify the RAW chunk — sanitize strips
    // [system]/<|im_start|> delimiters, which hid exactly the
    // injection markers triage must flag. scanVariants inside
    // classifyChunk neutralises invisibles/joiners for matching.
    const chunk = text.slice(i, i + TRIAGE_CHUNK);
    const r = classifyChunk(chunk);
    if (r) {
      const better =
        !worst ||
        r.priorityRank < worst.priorityRank ||
        (r.priorityRank === worst.priorityRank &&
          SAFETY_SEVERITY[r.safetyFlag] < SAFETY_SEVERITY[worst.safetyFlag]);
      if (better) worst = r;
      if (worst && worst.aiDraftBlocked && worst.safetyFlag === 'self_harm') break;
    }
    if (i + TRIAGE_CHUNK >= text.length) break;
  }

  const result: DeterministicTriageResult = worst ?? {
    category: 'audience_comment',
    priorityRank: 3,
    safetyFlag: 'none',
    aiDraftBlocked: false,
    triageReasoning: 'Standard audience message eligible for creator-voice draft reply (creator approves and sends personally).',
  };
  void channel;
  if (scanTruncated) {
    // Unscanned remainder can hide anything: no AI draft until the
    // creator has read the whole message.
    return {
      ...result,
      aiDraftBlocked: true,
      triageReasoning: `${result.triageReasoning} Remainder past ${INBOX_TRIAGE_SCAN_CAP} chars is unscanned/unmeasured, so AI drafting is blocked until the creator reads it.`,
      warnings,
      scanTruncated: true,
    };
  }
  return warnings.length ? { ...result, warnings } : result;
}

/**
 * Safety first regardless of status (batch32: a safety_flag item
 * whose status was not needs_human_only used to rank below brand
 * enquiries). Dismissed items sink; corrupt timestamps sort oldest
 * in their band instead of crashing or jumping the queue.
 */
export function sortInboxQueue(items: InboxItem[]): InboxItem[] {
  if (!Array.isArray(items)) return [];
  // Batch 72 owner fix 1: a throwing getter/corrupt item threw
  // the whole sort. Weight/time are read once per item inside a
  // guard; an unreadable object item fails closed to the top of
  // the queue (it may be hiding a safety flag — the creator
  // looks at it first), never crashes and never sinks silently.
  const decorate = (item: InboxItem, index: number) => {
    let weight = 5;
    let time = -Infinity;
    try {
      if (item && typeof item === 'object') {
        const { status, category, aiDraftBlocked, receivedAt } = item;
        if (status === 'dismissed' || status === 'approved_copied') weight = 4;
        else if (category === 'safety_flag' || aiDraftBlocked) weight = 0;
        else if (category === 'brand_enquiry') weight = 1;
        else if (status === 'pending_approval' || status === 'needs_human_only') weight = 2;
        else weight = 3;
        const t = typeof receivedAt === 'string' ? Date.parse(receivedAt) : NaN;
        // Batch 76: a future timestamp (year 2999 sorted first)
        // is corrupt — demoted to oldest in its band, like an
        // unparseable one. 5-minute clock skew is tolerated.
        time = Number.isFinite(t) && t <= Date.now() + 5 * 60_000
          ? t : -Infinity;
      }
    } catch {
      weight = 0;
      time = -Infinity;
    }
    return { item, index, weight, time };
  };
  let decorated: ReturnType<typeof decorate>[];
  try {
    decorated = items.map(decorate);
  } catch {
    // Hostile array (throwing element/length getter): no queue
    // order can be trusted — empty, creator reloads, no throw.
    return [];
  }
  // Batch 76: bounded queue — 100k items returned whole. The
  // highest-priority 1000 are the queue; the rest stay stored.
  return decorated
    .sort((a, b) => a.weight - b.weight || b.time - a.time || a.index - b.index)
    .slice(0, 1000)
    .map((d) => d.item);
}
