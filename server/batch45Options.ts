// Batch 45 — the four batch44 hunt options built dry (local only):
// tape-measure-pull-lock, padlock-click-open-check,
// kettle-steam-whistle-cut, curtain-open-window-light
// (specs hunted in batch44HuntOptions BATCH44_HUNT_QUALITY_SPECS,
// whose planners were thin — superseded here, that file is
// untouched). Batch44 pattern, hard rules for every option:
//   - dry plan only: providerCalls 0, publishes false,
//     approvalEffect 'none_advisory_only', human approval gate on;
//   - stake = creator-supplied buyerDetail ONLY — a generated hook
//     is never accepted as the stake, and any figure named (digits
//     in any script, or spelled) must appear in that buyerDetail
//     (invented figures block); guarantee words likewise;
//   - sensitive identifiers block, including in buyerDetail;
//   - corrupt/placeholder/invisible input blocks fail-closed;
//   - safety absences are declared-not-assumed, never inferred;
//   - licence text is carried verbatim, never cleared; declared
//     levels/sources are labelled declared, never measured dry;
//     no score/weight/legibility quality is claimed;
//   - creator-material asks stay <=2 takes and <=10s.
import type { QuotaLane } from './quotaBudget';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

// Digit scripts normalised before figure extraction so a figure
// cannot bypass the buyerDetail gate by changing script (batch41).
const DIGIT_RANGES = [
  0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66,
  0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10,
];
const DIGIT_SCRIPTS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGIT_SCRIPTS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGIT_SCRIPTS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGIT_SCRIPTS[ch] = String(i); });
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGIT_SCRIPTS[ch] ?? ch);
const figures = (s: string) =>
  [...normalizeDigits(s).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million|billion|percent|half|double|triple|dozen)\b/gi;
const contentWords = (s: string) =>
  new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
    .filter((w) => w.length >= 4));

export interface Batch45QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (
  id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string,
): Batch45QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});

export const BATCH45_QUALITY_SPECS: Batch45QualitySpec[] = [
  spec('tape-measure-pull-lock', 'hook/creator material',
    ['creator pulls the tape to the supplied mark, lock clicks, supplied caption lands verbatim on the locked tape', 'measurement figure from buyerDetail only, other labels declared non-sensitive; <=2 takes, <=10s'],
    ['critique'], 'creator-owned tape/object, or stock licence verbatim as supplied — never cleared here'),
  spec('padlock-click-open-check', 'sound-off/originality',
    ['hands-only padlock clicks shut on the supplied hasp, supplied caption, lock opens on the supplied payoff line', 'no keys/codes/address visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned lock/door, or stock licence verbatim as supplied — never cleared here'),
  spec('kettle-steam-whistle-cut', 'originality/saveability',
    ['kettle steam rises over the supplied counter, supplied caption, whistle cut lands on the supplied payoff line', 'figures from buyerDetail only, other labels declared non-sensitive; <=2 takes, <=10s'],
    ['stt', 'critique'], 'creator-owned kettle/kitchen, or stock licence verbatim as supplied — never cleared here'),
  spec('curtain-open-window-light', 'creator material/hook',
    ['creator draws the supplied curtain open, light fills the frame, supplied caption verbatim over the window', 'no faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned curtain/room, or stock licence verbatim as supplied — never cleared here'),
];

/** Stake gate: buyerDetail only. A hook field is rejected outright
 * so generated copy can never masquerade as the creator's stake. */
function stakeGate(input: Record<string, unknown>): StrictResult<string> {
  if (input.hook !== undefined && input.buyerDetail === undefined) {
    return block(['stake must be the creator-supplied buyerDetail — the generated hook is never substituted']);
  }
  const stake = input.buyerDetail;
  if (!cleanText(stake, 500)) {
    return block(['buyerDetail missing/corrupt/invisible — nothing invented to fill it']);
  }
  if (PLACEHOLDER.test(stake)) {
    return block(['buyerDetail is a placeholder — withheld']);
  }
  const sensitive = sensitiveReasons('buyerDetail', stake);
  if (sensitive.length) return block(sensitive);
  return pass(stake.trim());
}

/** Every figure (digit or spelled) and guarantee word in `texts`
 * must already be in the supplied buyerDetail. */
function figureGate(stake: string, texts: Array<[string, string]>): string[] {
  const allowed = figures(stake);
  const stakeWords = new Set((stake.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase()));
  const reasons: string[] = [];
  for (const [label, text] of texts) {
    const bad = figures(text).filter((f) => !allowed.includes(f));
    if (bad.length) {
      reasons.push(`${label} figure(s) ${bad.join(', ')} not in supplied buyerDetail — invented figure withheld`);
    }
    const spelled = (text.match(NUMBER_WORDS) ?? [])
      .map((w) => w.toLowerCase()).filter((w) => !stakeWords.has(w));
    if (spelled.length) {
      reasons.push(`${label} spelled figure(s) ${[...new Set(spelled)].join(', ')} absent from supplied buyerDetail — invented claim withheld`);
    }
    if (/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(text)
      && !/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(stake)) {
      reasons.push(`${label} adds a guarantee the supplied buyerDetail never made`);
    }
  }
  return reasons;
}

/** Licence carried verbatim or not at all; stock/other sources
 * require it. Returns block reasons, the verbatim text, warnings. */
function licenceGate(
  input: Record<string, unknown>, source: string,
): { reasons: string[]; licenceVerbatim: string | null; warnings: string[] } {
  let licenceVerbatim: string | null = null;
  if (input.licenceNote !== undefined) {
    if (!cleanText(input.licenceNote, 300)) {
      return { reasons: ['licenceNote corrupt/invisible — carried verbatim or not at all'], licenceVerbatim: null, warnings: [] };
    }
    licenceVerbatim = input.licenceNote.trim();
  }
  if (source !== 'creator_owned' && source !== 'creator_take' && !licenceVerbatim) {
    return { reasons: [`${source} material with no licenceNote — rights unknown, never cleared by silence`], licenceVerbatim, warnings: [] };
  }
  const warnings = licenceVerbatim
    && /no commercial|all rights reserved|editorial only|not licensed|expired/i.test(licenceVerbatim)
    ? ['licence text is restrictive as supplied — carried verbatim, commercial use is NOT cleared']
    : [];
  return { reasons: [], licenceVerbatim, warnings };
}

/** Sensitive identifier patterns block even if in buyerDetail. */
function sensitiveReasons(label: string, text: string): string[] {
  const normalized = normalizeDigits(text);
  return (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalized.match(/\d[\d -]{7,}\d/g) ?? []).some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text))
    ? [`${label} carries a sensitive identifier pattern (email/long number/credential term) — crop it out before this plan, never show/read it`]
    : [];
}

/** Creator-material ask ceiling shared by all four options. */
function takesGate(input: Record<string, unknown>): string[] {
  if (!fin(input.takes) || !Number.isInteger(input.takes) || input.takes < 1 || input.takes > 2) {
    return [`takes=${String(input.takes)} must be 1..2 — the creator-material ask stays at two takes`];
  }
  if (!fin(input.durationSec) || input.durationSec <= 0 || input.durationSec > 10) {
    return [`durationSec=${String(input.durationSec)} must be >0 and <=10 — the creator-material ask stays at ten seconds`];
  }
  return [];
}

/** Text must tie to the supplied stake (content word or figure). */
function echoGate(label: string, text: string, stake: string): string[] {
  const echoed = [...contentWords(text)].filter((w) => contentWords(stake).has(w));
  return !echoed.length && !figures(text).length
    ? [`${label} echoes no content word or figure from buyerDetail — it is not tied to the supplied stake`]
    : [];
}

function sourceGate(
  input: Record<string, unknown>, field: string, what: string,
): { reasons: string[]; source: string; licenceVerbatim: string | null; warnings: string[] } {
  const source = input[field];
  if (source !== 'creator_owned' && source !== 'stock') {
    return {
      reasons: [`${field} ${String(source)} — must be declared creator_owned or stock; undeclared ${what} is not assumed owned`],
      source: '', licenceVerbatim: null, warnings: [],
    };
  }
  const lic = licenceGate(input, source);
  return {
    reasons: lic.reasons, source,
    licenceVerbatim: lic.licenceVerbatim,
    warnings: [...lic.warnings,
      ...(source === 'stock'
        ? [`stock ${what} is not creator material — originality claim does not apply to this section`]
        : [])],
  };
}


/** Shared verbatim-caption + declared-safety tail for options 1/2/4. */
function verbatimCaption(input: Record<string, unknown>, field: string, expected: string): string[] {
  if (!cleanText(input[field], 200)) return [`${field} missing/corrupt`];
  return (input[field] as string).trim() !== expected
    ? [`${field} is not the supplied line verbatim — the caption must mirror it, not paraphrase it`] : [];
}

/** Shared supplied-line gate: clean, non-placeholder, <=12 words,
 * no sensitive identifier. Returns the trimmed line or reasons. */
function suppliedLine(
  input: Record<string, unknown>, field: string, beat: string,
): { reasons: string[]; line: string } {
  if (!cleanText(input[field], 160) || PLACEHOLDER.test(input[field] as string)) {
    return { reasons: [`${field} (the exact supplied line) missing/corrupt/placeholder — nothing invented`], line: '' };
  }
  const line = (input[field] as string).trim();
  if (line.split(/\s+/).length > 12) {
    return { reasons: [`${field} is over 12 words — unreadable muted on the ${beat} beat`], line: '' };
  }
  const sensitive = sensitiveReasons(field, line);
  if (sensitive.length) return { reasons: sensitive, line: '' };
  return { reasons: [], line };
}

/** 1. Hook/creator material: tape pulled once to the supplied
 * mark, lock clicks, supplied caption lands verbatim. Other-label
 * safety and face absence declared, never assumed; measurement
 * accuracy never measured dry. */
export function planTapeMeasurePullLock(input: unknown): StrictResult<{
  spec: Batch45QualitySpec; captionText: string; onScreenCaption: string;
  takes: number; durationSec: number; tapeSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'locked-tape');
  if (cap.reasons.length) return block(cap.reasons);
  const captionText = cap.line;
  const vc = verbatimCaption(input, 'onScreenCaption', captionText); if (vc.length) return block(vc);
  const echo = echoGate('captionText', captionText, stake.value!); if (echo.length) return block(echo);
  if (input.tapePulls !== 1) return block([`tapePulls=${String(input.tapePulls)} must be declared 1 — one pull, one lock is the shape`]);
  if (input.otherLabelsNonSensitiveDeclared !== true) return block(['otherLabelsNonSensitiveDeclared must be declared true by the creator — other labels on camera are declared non-sensitive, never assumed']);
  if (input.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'tapeSource', 'tape/object');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH45_QUALITY_SPECS[0], captionText, onScreenCaption: captionText,
    takes: input.takes as number, durationSec: input.durationSec as number,
    tapeSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Tape pulled to the supplied mark once, lock clicks (${input.takes} take(s), ${input.durationSec}s declared); caption verbatim on the locked tape: ${captionText}`,
      'Other labels declared non-sensitive, no faces on camera, as declared; measurement accuracy is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned tape/object as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 2. Sound-off/originality: hands-only padlock clicks shut,
 * opens on the supplied payoff; on-screen caption mirrors the
 * payoff verbatim. Key/code/address absence declared. */
export function planPadlockClickOpenCheck(input: unknown): StrictResult<{
  spec: Batch45QualitySpec; captionText: string; payoffLine: string;
  onScreenCaption: string; takes: number; durationSec: number;
  lockSource: string; licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'padlock');
  if (cap.reasons.length) return block(cap.reasons);
  const pay = suppliedLine(input, 'payoffLine', 'lock-open');
  if (pay.reasons.length) return block(pay.reasons);
  const captionText = cap.line;
  const payoffLine = pay.line;
  if (captionText.toLowerCase() === payoffLine.toLowerCase()) {
    return block(['payoffLine repeats the caption — the open must land the payoff, not echo the shut']);
  }
  const vc = verbatimCaption(input, 'onScreenCaption', payoffLine); if (vc.length) return block(vc);
  const echo = echoGate('payoffLine', payoffLine, stake.value!); if (echo.length) return block(echo);
  if (input.lockCycles !== 1) return block([`lockCycles=${String(input.lockCycles)} must be declared 1 — one shut-open cycle is the shape`]);
  if (input.handsOnlyDeclared !== true) return block(['handsOnlyDeclared must be declared true by the creator — hands-only framing is declared, never assumed']);
  if (input.keysVisible !== false) return block(['keysVisible must be declared false — no keys on camera, never assumed']);
  if (input.codeVisible !== false) return block(['codeVisible must be declared false — no lock code/combination on camera, never assumed']);
  if (input.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'lockSource', 'lock/door');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText], ['payoffLine', payoffLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH45_QUALITY_SPECS[1], captionText, payoffLine, onScreenCaption: payoffLine,
    takes: input.takes as number, durationSec: input.durationSec as number,
    lockSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Hands-only padlock clicks shut on the supplied hasp; supplied caption verbatim: ${captionText}`,
      `Lock opens on the supplied payoff line (${input.takes} take(s), ${input.durationSec}s declared); on-screen caption verbatim: ${payoffLine}`,
      'No keys/code/address on camera, as declared; lock security is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned lock/door as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 3. Originality/saveability: kettle steam rises under the
 * supplied caption, whistle cut lands on the supplied payoff;
 * on-screen caption mirrors the payoff verbatim. Other-label
 * safety and other-people absence declared, never assumed. */
export function planKettleSteamWhistleCut(input: unknown): StrictResult<{
  spec: Batch45QualitySpec; captionText: string; payoffLine: string;
  onScreenCaption: string; takes: number; durationSec: number;
  kettleSource: string; licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'kettle-steam');
  if (cap.reasons.length) return block(cap.reasons);
  const pay = suppliedLine(input, 'payoffLine', 'whistle-cut');
  if (pay.reasons.length) return block(pay.reasons);
  const captionText = cap.line;
  const payoffLine = pay.line;
  if (captionText.toLowerCase() === payoffLine.toLowerCase()) {
    return block(['payoffLine repeats the caption — the whistle cut must land the payoff, not echo the steam']);
  }
  const vc = verbatimCaption(input, 'onScreenCaption', payoffLine); if (vc.length) return block(vc);
  const echo = echoGate('payoffLine', payoffLine, stake.value!); if (echo.length) return block(echo);
  if (input.whistleCuts !== 1) return block([`whistleCuts=${String(input.whistleCuts)} must be declared 1 — one whistle cut is the shape`]);
  if (input.otherLabelsNonSensitiveDeclared !== true) return block(['otherLabelsNonSensitiveDeclared must be declared true by the creator — other labels on camera are declared non-sensitive, never assumed']);
  if (input.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'kettleSource', 'kettle/kitchen');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText], ['payoffLine', payoffLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH45_QUALITY_SPECS[2], captionText, payoffLine, onScreenCaption: payoffLine,
    takes: input.takes as number, durationSec: input.durationSec as number,
    kettleSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Kettle steam rises over the supplied counter; supplied caption verbatim: ${captionText}`,
      `Whistle cut lands on the supplied payoff line (${input.takes} take(s), ${input.durationSec}s declared); on-screen caption verbatim: ${payoffLine}`,
      'Other labels declared non-sensitive, no other people on camera, as declared; steam/whistle timing is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned kettle/kitchen as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 4. Creator material/hook: curtain drawn open once, light
 * fills the frame, supplied caption verbatim over the window.
 * Face/plate/address absence declared, never assumed. */
export function planCurtainOpenWindowLight(input: unknown): StrictResult<{
  spec: Batch45QualitySpec; captionText: string; onScreenCaption: string;
  takes: number; durationSec: number; curtainSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'window-light');
  if (cap.reasons.length) return block(cap.reasons);
  const captionText = cap.line;
  const vc = verbatimCaption(input, 'onScreenCaption', captionText); if (vc.length) return block(vc);
  const echo = echoGate('captionText', captionText, stake.value!); if (echo.length) return block(echo);
  if (input.curtainOpens !== 1) return block([`curtainOpens=${String(input.curtainOpens)} must be declared 1 — one open is the shape`]);
  if (input.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (input.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate through the window, never assumed']);
  if (input.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'curtainSource', 'curtain/room');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH45_QUALITY_SPECS[3], captionText, onScreenCaption: captionText,
    takes: input.takes as number, durationSec: input.durationSec as number,
    curtainSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Curtain drawn open once, light fills the frame (${input.takes} take(s), ${input.durationSec}s declared); caption verbatim over the window: ${captionText}`,
      'No faces/number-plates/address on camera, as declared; light/exposure is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned curtain/room as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}
