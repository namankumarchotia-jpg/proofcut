/**
 * Home composer -> Create wizard topic hand-off (v4).
 *
 * The topic typed on Home is the creator's own words: it must arrive in
 * Create unchanged (only whitespace-normalised), stay editable there, and
 * survive picking/accepting a theme — a theme suggestion's topic must not
 * silently overwrite what the creator typed. Pure logic; the components
 * own the state.
 *
 * Safety (batch50, fixing batch49 hunt #5 at source): a topic carrying a
 * phone/email/OTP/password-style secret, a prompt-injection line, a
 * placeholder, or invisible characters (incl. tag chars U+E0000-E007F)
 * is withheld whole (''), never passed verbatim into generation and
 * never partially redacted into a mangled topic. Non-strings are not
 * String()-coerced. A clean overlong topic is truncated on a code-point
 * boundary (never splitting a surrogate pair) at the pinned cap.
 */

import { hasUnsafeClaimText } from './proofCard';
import { ownerDigitPhoneHit } from './ownerTextFold';

export const MAX_COMPOSER_TOPIC_CHARS = 240;

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message/i;
const SECRET_WORDS = /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/;
// Unicode decimal digits folded to ASCII so a phone typed in another
// script is still recognised as a phone (mirrors the batch49 guard).
const DIGIT_RANGES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136, 0x111d0, 0x112f0,
  0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730, 0x118e0, 0x11950,
  0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60, 0x16ac0, 0x16b50,
  0x1e140, 0x1e2f0];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
// NFKC folds mathematical digits; the range map folds the rest.
const normalizeDigits = (s: string) =>
  s.normalize('NFKC').replace(/./gu, (ch) => DIGITS[ch] ?? ch);

// Batch 92 (batch91 hunt #4): guarantee/clearance prose (incl.
// leet and rights-clear), spelled-digit phones, mathematical-
// digit phones and control characters previously passed verbatim
// into generation. All withhold the topic whole, like secrets.
const GUARANTEE_TOPIC = /guarantee[ds]?|guaranteeing|guar[a4]nteed|gu[a4]r[a4]ntee/i;
const CLEARANCE_TOPIC = /\b(all[-\s]rights[-\s]cleared|rights[-\s]cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|all rights (are )?owned|own(s|ed|ing)? all rights)\b/i;
const SPELLED_PHONE_TOPIC =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
// C0/C1/DEL controls other than tab/newline/carriage-return
// whitespace (which normalisation collapses).
const CONTROL_TOPIC = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;
function isUnsafeTopic(text: string): boolean {
  // Batch 106 (batch105 hunt #3): secret/token label+code incl.
  // squashed/leet forms (secret_hunter2, s3cret, tokenabc123),
  // cl34red clearance and disregard/forget/override injection
  // normalized verbatim as the topic handed into generation and
  // merged verbatim as sourceTopic/musicMood. Belt the proofCard
  // owner fold (hasUnsafeClaimText) plus ownerDigitPhoneHit for
  // every digit script on top of the local screen (defence in
  // depth), so such topics withhold empty whole and never merge
  // as sourceTopic or known run-settings string fields. Bare
  // noun prose ("secret ingredient", "queue token counter",
  // "cleared the desk") still passes unchanged.
  if (hasUnsafeClaimText(text) || ownerDigitPhoneHit(text)) return true;
  const folded = normalizeDigits(text);
  return INVISIBLE.test(text) || PLACEHOLDER.test(text)
    || CONTROL_TOPIC.test(text)
    || INJECTION.test(folded) || SECRET_WORDS.test(folded)
    || EMAIL.test(folded)
    || GUARANTEE_TOPIC.test(folded) || CLEARANCE_TOPIC.test(folded)
    || SPELLED_PHONE_TOPIC.test(text)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}

/**
 * Trim + collapse whitespace + cap length. Never rewrites the words.
 * Unsafe topics (see header) and non-strings return '' — withheld, so
 * an invisible-only or secret-bearing topic counts as absent. Clean
 * overlong topics truncate at the cap on a code-point boundary.
 */
export function normalizeComposerTopic(value: string | null | undefined): string {
  if (typeof value !== 'string') return '';
  if (isUnsafeTopic(value)) return '';
  const collapsed = value.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= MAX_COMPOSER_TOPIC_CHARS) return collapsed;
  let out = '';
  for (const ch of collapsed) {
    if (out.length + ch.length > MAX_COMPOSER_TOPIC_CHARS) break;
    out += ch;
  }
  return out.trimEnd();
}

export interface TopicWorkflowShape {
  runSettings: { sourceTopic: string } | null;
}

/**
 * Merge the held Create topic into a workflow that just gained run
 * settings (theme picked / Auto Theme accepted).
 *
 * - Held topic non-empty: it wins over the suggestion's topic.
 * - Held topic empty: the suggestion's (screened) topic stands (and
 *   the caller syncs it back via effectiveCreateTopic).
 * - No run settings yet: state returned unchanged; the topic stays held
 *   in the wizard field until settings exist.
 * - Batch 92: state/runSettings rebuilt field-by-field; extra
 *   unexamined fields never ride along.
 * - Garbage state/runSettings (null, string, array): returned as-is —
 *   never throws, never spreads a string into indexed keys.
 */
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// Batch 92 (batch91 hunt #4): merged runSettings are rebuilt
// field-by-field from the known AutoThemeRunSettings shape —
// unexamined extra fields (a guarantee/phone secret) previously
// rode along via spread. Known string fields are screened like
// topics; unreadable (throwing-getter) fields are omitted, never
// echoed. State is likewise rebuilt from its known fields.
const RUN_SETTINGS_STRING_FIELDS = [
  'themeId', 'hookStyle', 'hookAngle', 'targetLengthLabel',
  'loopStrategy', 'karaokeStyle', 'captionAnimationDefault',
  'captionRulesSummary', 'musicMood', 'musicMixNote',
] as const;
const RUN_SETTINGS_NUMBER_FIELDS = [
  'pacingSecondsPerScene', 'voiceMixPct',
] as const;

function cleanRunSettings(
  rs: Record<string, unknown>,
  sourceTopic: string,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const read = (key: string): unknown => {
    try { return rs[key]; } catch { return undefined; }
  };
  for (const key of RUN_SETTINGS_STRING_FIELDS) {
    const v = read(key);
    if (v === null && key === 'themeId') { out[key] = null; continue; }
    if (typeof v === 'string' && v.length <= 1000 && !isUnsafeTopic(v)) {
      out[key] = v;
    }
  }
  for (const key of RUN_SETTINGS_NUMBER_FIELDS) {
    const v = read(key);
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = v;
  }
  const exemplars = read('hookStyleExemplars');
  if (Array.isArray(exemplars)) {
    try {
      out.hookStyleExemplars = exemplars.slice(0, 50)
        .filter((x): x is string =>
          typeof x === 'string' && x.length <= 1000 && !isUnsafeTopic(x));
    } catch { /* unreadable array omitted */ }
  }
  const rules = read('appliedRuleNumbers');
  if (Array.isArray(rules)) {
    try {
      out.appliedRuleNumbers = rules.slice(0, 100)
        .filter((x): x is number =>
          typeof x === 'number' && Number.isFinite(x));
    } catch { /* unreadable array omitted */ }
  }
  const accepted = read('acceptedFromAutoTheme');
  if (typeof accepted === 'boolean') out.acceptedFromAutoTheme = accepted;
  out.sourceTopic = sourceTopic;
  return out;
}

const STATE_FIELDS = [
  'selectedThemeId', 'themeConfirmed', 'autoThemeAccepted',
] as const;

export function mergeHeldTopicIntoWorkflow<T extends TopicWorkflowShape>(
  state: T,
  heldTopic: string | null | undefined,
): T {
  // Garbage state/runSettings returned as-is; a throwing getter
  // on either also returns state untouched (no merge, no echo).
  let runSettings: unknown;
  try {
    if (!isRecord(state)) return state;
    runSettings = state.runSettings;
  } catch {
    return state;
  }
  if (!isRecord(runSettings)) return state;
  const held = normalizeComposerTopic(heldTopic);
  let existing = '';
  try {
    existing = normalizeComposerTopic(
      typeof runSettings.sourceTopic === 'string'
        ? runSettings.sourceTopic : '');
  } catch { existing = ''; }
  const sourceTopic = held || existing;
  const out: Record<string, unknown> = {};
  for (const key of STATE_FIELDS) {
    try {
      const v = (state as Record<string, unknown>)[key];
      // Batch 106: state fields are rebuilt typed/screened like
      // runSettings — a screened selectedThemeId (or a corrupt
      // non-boolean flag) never rides the merge verbatim.
      if (key === 'selectedThemeId') {
        if (v === null
          || (typeof v === 'string' && v.length <= 1000
            && !isUnsafeTopic(v))) out[key] = v;
      } else if (typeof v === 'boolean') {
        out[key] = v;
      }
    } catch { /* unreadable field omitted */ }
  }
  out.runSettings = cleanRunSettings(runSettings, sourceTopic);
  return out as T;
}

/** The topic the wizard should show/generate with right now. */
export function effectiveCreateTopic(
  heldTopic: string | null | undefined,
  runSettingsTopic: string | null | undefined,
): string {
  return normalizeComposerTopic(heldTopic) || normalizeComposerTopic(runSettingsTopic);
}

export function hasCreateTopic(
  heldTopic: string | null | undefined,
  runSettingsTopic: string | null | undefined,
): boolean {
  return effectiveCreateTopic(heldTopic, runSettingsTopic).length > 0;
}
