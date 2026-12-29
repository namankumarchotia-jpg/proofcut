// Batch 43 — the four batch42 hunt options built dry (local only):
// counter-bell-ring-proof, key-in-lock-turn-demo,
// notebook-cross-out-rewrite, tap-open-close-water-check
// (specs hunted in batch42HuntOptions, whose planners were thin —
// superseded here, that file is untouched). Batch42 pattern, hard rules for every option:
//   - dry plan only: providerCalls 0, publishes false,
//     approvalEffect 'none_advisory_only', human approval gate on;
//   - stake = creator-supplied buyerDetail ONLY — a generated hook
//     is never accepted as the stake, and any figure named (digits
//     in any script, or spelled) must appear in that buyerDetail
//     (invented figures block);
//   - corrupt/placeholder/invisible input blocks fail-closed;
//   - licence text is carried verbatim, never cleared; declared
//     levels/sources are labelled declared, never measured dry;
//     no score/price/legibility quality is claimed;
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

export interface Batch43QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (
  id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string,
): Batch43QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});

export const BATCH43_QUALITY_SPECS: Batch43QualitySpec[] = [
  spec('counter-bell-ring-proof', 'hook/creator material',
    ['creator hand rings the supplied counter bell once, supplied caption lands verbatim on the ring', 'no other customers/faces declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned counter/bell, or stock licence verbatim as supplied — never cleared here'),
  spec('key-in-lock-turn-demo', 'sound-off/originality',
    ['hands-only key enters the supplied lock, one turn, door opens to the supplied end state', 'no address/number-plate/face visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned lock/door, or stock licence verbatim as supplied — never cleared here'),
  spec('notebook-cross-out-rewrite', 'originality/saveability',
    ['creator crosses out the supplied wrong line and writes the supplied corrected line under it', 'figures from buyerDetail only, other page text declared non-sensitive; <=2 takes, <=10s'],
    ['critique'], 'creator-owned notebook, or stock licence verbatim as supplied — never cleared here'),
  spec('tap-open-close-water-check', 'creator material/hook',
    ['creator opens the supplied tap, supplied caption over running water, tap closes on the supplied payoff line', 'one tap cycle declared, no other people declared; <=2 takes, <=10s'],
    ['stt', 'critique'], 'creator-owned tap/room, or stock licence verbatim as supplied — never cleared here'),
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

/** 1. Hook/creator material: one bell ring, supplied caption lands
 * verbatim. Other customers/faces absence declared, never assumed. */
export function planCounterBellRingProof(input: unknown): StrictResult<{
  spec: Batch43QualitySpec; captionText: string; onScreenCaption: string;
  takes: number; durationSec: number; counterSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.captionText, 160) || PLACEHOLDER.test(input.captionText)) {
    return block(['captionText (the exact supplied caption on the ring) missing/corrupt/placeholder — nothing invented']);
  }
  const captionText = input.captionText.trim();
  if (captionText.split(/\s+/).length > 12) return block(['captionText is over 12 words — unreadable on the ring beat muted']);
  const vc = verbatimCaption(input, 'onScreenCaption', captionText); if (vc.length) return block(vc);
  const sensitive = sensitiveReasons('captionText', captionText); if (sensitive.length) return block(sensitive);
  const echo = echoGate('captionText', captionText, stake.value!); if (echo.length) return block(echo);
  if (input.ringCount !== 1) return block([`ringCount=${String(input.ringCount)} must be declared 1 — one ring is the shape, repeated ringing is not assumed away`]);
  if (input.otherCustomersVisible !== false) return block(['otherCustomersVisible must be declared false — no other customers on camera, never assumed']);
  if (input.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'counterSource', 'counter');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH43_QUALITY_SPECS[0], captionText, onScreenCaption: captionText,
    takes: input.takes as number, durationSec: input.durationSec as number,
    counterSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Hand rings the counter bell once (${input.takes} take(s), ${input.durationSec}s declared); caption verbatim on the ring: ${captionText}`,
      'No other customers/faces on camera, as declared; ring audibility is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned counter/bell as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 2. Sound-off/originality: hands-only key, one turn, supplied end
 * state caption verbatim. Address/plate/face absence declared. */
export function planKeyInLockTurnDemo(input: unknown): StrictResult<{
  spec: Batch43QualitySpec; endStateCaption: string; captionText: string;
  takes: number; durationSec: number; lockSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.endStateCaption, 160) || PLACEHOLDER.test(input.endStateCaption)) {
    return block(['endStateCaption (the supplied caption when the door opens) missing/corrupt/placeholder — nothing invented']);
  }
  const endStateCaption = input.endStateCaption.trim();
  if (endStateCaption.split(/\s+/).length > 12) return block(['endStateCaption is over 12 words — unreadable as the muted end-state caption']);
  const vc = verbatimCaption(input, 'captionText', endStateCaption); if (vc.length) return block(vc);
  const sensitive = sensitiveReasons('endStateCaption', endStateCaption); if (sensitive.length) return block(sensitive);
  const echo = echoGate('endStateCaption', endStateCaption, stake.value!); if (echo.length) return block(echo);
  if (input.turnCount !== 1) return block([`turnCount=${String(input.turnCount)} must be declared 1 — one turn is the shape`]);
  if (input.handsOnlyDeclared !== true) return block(['handsOnlyDeclared must be declared true by the creator — hands-only framing is declared, never assumed']);
  if (input.faceVisible !== false) return block(['faceVisible must be declared false — face absence is never assumed']);
  if (input.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  if (input.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'lockSource', 'lock/door');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['endStateCaption', endStateCaption]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH43_QUALITY_SPECS[1], endStateCaption, captionText: endStateCaption,
    takes: input.takes as number, durationSec: input.durationSec as number,
    lockSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      'Hands-only key enters the supplied lock, one turn, door opens to the supplied end state.',
      `Caption verbatim (${input.takes} take(s), ${input.durationSec}s declared): ${endStateCaption}`,
      'No face/address/number-plate on camera, as declared; lock function is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned lock/door as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 3. Originality/saveability: supplied wrong line crossed out,
 * supplied corrected line written under it; caption mirrors the
 * corrected line verbatim. Other page text declared non-sensitive. */
export function planNotebookCrossOutRewrite(input: unknown): StrictResult<{
  spec: Batch43QualitySpec; wrongLine: string; correctedLine: string;
  captionText: string; takes: number; durationSec: number;
  notebookSource: string; licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  for (const f of ['wrongLine', 'correctedLine'] as const) {
    if (!cleanText(input[f], 160) || PLACEHOLDER.test(input[f] as string)) {
      return block([`${f} (the exact supplied notebook line) missing/corrupt/placeholder — nothing invented`]);
    }
    if ((input[f] as string).trim().split(/\s+/).length > 12) {
      return block([`${f} is over 12 words — unreadable as a muted notebook line`]);
    }
  }
  const wrongLine = (input.wrongLine as string).trim();
  const correctedLine = (input.correctedLine as string).trim();
  if (wrongLine.toLowerCase() === correctedLine.toLowerCase()) {
    return block(['correctedLine repeats the wrongLine — the rewrite must change the line, not echo it']);
  }
  const vc = verbatimCaption(input, 'captionText', correctedLine); if (vc.length) return block(vc);
  const sensitive = [...sensitiveReasons('wrongLine', wrongLine), ...sensitiveReasons('correctedLine', correctedLine)];
  if (sensitive.length) return block(sensitive);
  const echo = echoGate('correctedLine', correctedLine, stake.value!); if (echo.length) return block(echo);
  if (input.otherPageTextNonSensitiveDeclared !== true) {
    return block(['otherPageTextNonSensitiveDeclared must be declared true by the creator — other page text is declared non-sensitive, never assumed']);
  }
  if (input.customerNamesVisible !== false) return block(['customerNamesVisible must be declared false — no customer names on the page/camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'notebookSource', 'notebook');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['wrongLine', wrongLine], ['correctedLine', correctedLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH43_QUALITY_SPECS[2], wrongLine, correctedLine, captionText: correctedLine,
    takes: input.takes as number, durationSec: input.durationSec as number,
    notebookSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Supplied wrong line crossed out verbatim: ${wrongLine}`,
      `Supplied corrected line written under it (${input.takes} take(s), ${input.durationSec}s declared); caption verbatim: ${correctedLine}`,
      'Other page text declared non-sensitive, no customer names, as declared; handwriting legibility is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned notebook as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 4. Creator material/hook: tap opens under the supplied caption,
 * closes on the supplied payoff line; on-screen caption mirrors the
 * payoff verbatim. One cycle, other people absence declared. */
export function planTapOpenCloseWaterCheck(input: unknown): StrictResult<{
  spec: Batch43QualitySpec; captionText: string; payoffLine: string;
  onScreenCaption: string; takes: number; durationSec: number;
  tapSource: string; licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  for (const f of ['captionText', 'payoffLine'] as const) {
    if (!cleanText(input[f], 160) || PLACEHOLDER.test(input[f] as string)) {
      return block([`${f} (the exact supplied line) missing/corrupt/placeholder — nothing invented`]);
    }
    if ((input[f] as string).trim().split(/\s+/).length > 12) {
      return block([`${f} is over 12 words — unreadable muted over the water beat`]);
    }
  }
  const captionText = (input.captionText as string).trim();
  const payoffLine = (input.payoffLine as string).trim();
  if (captionText.toLowerCase() === payoffLine.toLowerCase()) {
    return block(['payoffLine repeats the caption — the close must land the payoff, not echo the open']);
  }
  const vc = verbatimCaption(input, 'onScreenCaption', payoffLine); if (vc.length) return block(vc);
  const sensitive = [...sensitiveReasons('captionText', captionText), ...sensitiveReasons('payoffLine', payoffLine)];
  if (sensitive.length) return block(sensitive);
  const echo = echoGate('payoffLine', payoffLine, stake.value!); if (echo.length) return block(echo);
  if (input.tapCycles !== 1) return block([`tapCycles=${String(input.tapCycles)} must be declared 1 — one open-close cycle is the shape`]);
  if (input.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people on camera, never assumed']);
  if (input.documentsOnCamera !== false) return block(['documentsOnCamera must be declared false — no documents/credentials on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'tapSource', 'tap/room');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText], ['payoffLine', payoffLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH43_QUALITY_SPECS[3], captionText, payoffLine, onScreenCaption: payoffLine,
    takes: input.takes as number, durationSec: input.durationSec as number,
    tapSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Tap opens; supplied caption verbatim over running water: ${captionText}`,
      `Tap closes on the supplied payoff line (${input.takes} take(s), ${input.durationSec}s declared); on-screen caption verbatim: ${payoffLine}`,
      'No other people/documents on camera, as declared; water flow/pressure is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned tap/room as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}
