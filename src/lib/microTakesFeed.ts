// Batch 37 child B — StudioView micro-takes feed validation.
// Batch 50A owner fix (batch49 hunt #1, worst): exactly one
// creator_micro_takes section, sensitive/placeholder/injection/
// invisible (incl. tag chars U+E0000-E007F) gates on line+framing,
// at most 2 takes, each <=10s, total <=10s, line <=12 words,
// guarantee/promise words blocked outright (this owner has no
// buyerDetail to verify a promise against — advisory takes must
// not promise), long digit runs blocked (short figures like a
// 5000-rupee stake stay; the strict guard checks figures against
// buyerDetail), and block reasons are never echoed raw.
//
// Batch 73 owner fix (batch72 hunt #5): spelled-out phone digit
// sequences, all-rights-cleared/clearance claims, system-tag
// injection and leet guarantee forms (guar4nteed) block in take
// lines/framing, and a throwing getter plan fails closed with a
// plain withheld reason instead of throwing.
//
// The quality-plan endpoint returns the batch36 advisory plan; only
// its creator_micro_takes section may feed CreatorShotListPanel's
// microTakes prop. The response is untrusted display data: validate
// fail-closed (blocked/corrupt/out-of-range => no takes + a plain
// reason, never a partial or invented list). Rendering the takes
// claims nothing was recorded; approval/publish are untouched.

import {
  ownerClaimLabelUnsafe, ownerDigitPhoneHit,
} from './ownerTextFold';

export interface MicroTakeFeedItem {
  sceneIndex: number;
  line: string;
  maxSec: number;
  framing: string;
}

export interface MicroTakesFeedResult {
  takes: MicroTakeFeedItem[] | null;
  /** Plain reason when takes is null; null on success. */
  reason: string | null;
}

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>|\[\s*\/?\s*(system|instruction|prompt)\s*\]/i;
const GUARANTEE = /\b(guaranteed|guarantees?|promise[sd]?)\b/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
// Five or more spelled digit words in a row is a phone read aloud,
// however the words are separated (spaces, hyphens, commas).
const SPELLED_PHONE = /\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b([\s,-]+\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
// Leet-folded copy so guar4nteed / pr0mise cannot slip the
// guarantee gate by swapping a letter for a lookalike digit/symbol.
const leetFold = (t: string): string => t.toLowerCase()
  .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
  .replace(/1/g, 'i').replace(/7/g, 't').replace(/\$/g, 's').replace(/@/g, 'a');
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);

// Unicode decimal digits folded to ASCII so a phone written in
// Devanagari/fullwidth/etc. digits cannot slip the sensitive gate.
const DIGIT_RANGES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGITS[ch] ?? ch);

function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalizeDigits(text).match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}

/** A take/framing string safe to relay as a creator instruction. */
function takeTextGate(v: unknown, max: number): v is string {
  // Batch 107 owner fix (batch106 hunt #3): belt the shared owner
  // fold — secret/token labels incl. squashed/leet forms
  // (secret_hunter2, s3cret, tokenabc123, label+code without a
  // colon), guaranteeing inflections, leet clearance (cl34red),
  // disregard/forget/override injection, spelled phone — plus
  // digit-script phone. Such line/framing withholds the whole
  // list generic, never relayed verbatim. Bare noun prose
  // ("secret ingredient", "queue token counter", "cleared the
  // desk") still passes.
  return cleanText(v, max) && !ownerClaimLabelUnsafe(v)
    && !ownerDigitPhoneHit(v) && !/[\r\n]/.test(v)
    && !PLACEHOLDER.test(v) && !INJECTION.test(v)
    && !GUARANTEE.test(leetFold(v)) && !CLEARANCE.test(v)
    && !SPELLED_PHONE.test(v) && !sensitiveHit(v)
    // Long digit runs (6+ digits, commas/spaces folded) are
    // unverifiable figures or identifiers here; short stakes pass.
    && !(normalizeDigits(v).match(/\d[\d,]*\d|\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 6);
}

const withheld = (reason: string): MicroTakesFeedResult => ({ takes: null, reason });

export function extractMicroTakesFromQualityPlan(
  plan: unknown,
  sceneCount: unknown,
): MicroTakesFeedResult {
  try {
    return extractMicroTakesInner(plan, sceneCount);
  } catch {
    // Throwing getter/proxy in caller input: fail closed, no throw.
    return withheld('Quality plan response was corrupt — micro-takes not shown.');
  }
}

function extractMicroTakesInner(
  plan: unknown,
  sceneCount: unknown,
): MicroTakesFeedResult {
  if (!Number.isInteger(sceneCount) || (sceneCount as number) < 1 || (sceneCount as number) > 30) {
    return withheld('Scene count is unmeasured — micro-takes not shown.');
  }
  if (!isRec(plan) || !Array.isArray(plan.sections)
    || plan.sections.length === 0 || plan.sections.length > 20) {
    return withheld('Quality plan response was corrupt — micro-takes not shown.');
  }
  // Advisory envelope must hold; anything claiming an approval
  // effect or provider spend is not relayed into the shot list.
  if (plan.approvalEffect !== 'none_advisory_only' || plan.providerCalls !== 0 || plan.publishes !== false) {
    return withheld('Quality plan was not advisory-only — micro-takes not shown.');
  }
  // Exactly one micro-takes section: a forged first duplicate must
  // never win over a later block.
  const sections = plan.sections.filter(
    (s) => isRec(s) && s.id === 'creator_micro_takes',
  ) as Record<string, unknown>[];
  if (sections.length !== 1) {
    return withheld('Quality plan micro-takes section was missing or duplicated — nothing shown.');
  }
  const section = sections[0];
  if (section.verdict === 'block' || !isRec(section.value)) {
    // Reasons withheld verbatim: upstream text can carry a phone
    // or other sensitive detail straight into the UI.
    return withheld('Micro-takes blocked — reasons withheld, unmeasured, not passed.');
  }
  if (section.verdict !== 'pass' && section.verdict !== 'warn') {
    return withheld('Micro-takes verdict was corrupt — nothing shown.');
  }
  const raw = section.value.takes;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 2) {
    return withheld('Micro-takes list was empty or over two takes — nothing shown.');
  }
  const seen = new Set<number>();
  const takes: MicroTakeFeedItem[] = [];
  let totalSec = 0;
  for (const item of raw) {
    if (!isRec(item)) return withheld('A micro-take was corrupt — list withheld.');
    const { sceneIndex, line, maxSec, framing } = item;
    if (
      !Number.isInteger(sceneIndex) || (sceneIndex as number) < 0 ||
      (sceneIndex as number) >= (sceneCount as number) || seen.has(sceneIndex as number)
    ) {
      return withheld('A micro-take pointed outside this run — list withheld.');
    }
    if (!takeTextGate(line, 160) || !takeTextGate(framing, 160)
      || line.trim().split(/\s+/).length > 12) {
      return withheld('A micro-take line was corrupt or unsafe — list withheld.');
    }
    if (typeof maxSec !== 'number' || !Number.isFinite(maxSec) || maxSec <= 0 || maxSec > 10) {
      return withheld('A micro-take duration was corrupt — list withheld.');
    }
    totalSec += maxSec;
    seen.add(sceneIndex as number);
    takes.push({ sceneIndex: sceneIndex as number, line: line.trim(), maxSec, framing: framing.trim() });
  }
  if (totalSec > 10) {
    return withheld('Micro-takes total over 10 seconds — list withheld.');
  }
  takes.sort((a, b) => a.sceneIndex - b.sceneIndex);
  return { takes, reason: null };
}
