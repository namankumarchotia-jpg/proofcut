// Batch 70 track B — the four batch69 hunt options built dry
// (local only): cable-car-gondola-dock-reveal,
// drawbridge-counterweight-drop-reveal, escalator-step-flatten-reveal,
// folding-bicycle-frame-lock-reveal
// (from the batch69 hunt; built here dry). Drawbridge
// counterweight DROP here is distinct from the batch67
// drawbridge-counterweight-lift-reveal.
// Batch65 pattern, hard rules for every option:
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
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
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

export interface Batch70QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (
  id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string,
): Batch70QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});

export const BATCH70_QUALITY_SPECS: Batch70QualitySpec[] = [
  spec('cable-car-gondola-dock-reveal', 'hook/sound-off',
    ['creator cable-car gondola docks once, supplied caption lands verbatim as the gondola docks', 'figures from buyerDetail only, no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned cable-car gondola footage, or stock licence verbatim as supplied — never cleared here'),
  spec('drawbridge-counterweight-drop-reveal', 'retention/creator material',
    ['supplied drawbridge counterweight drops once, supplied payoff line lands verbatim on the reveal', 'figures from buyerDetail only, no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['stt', 'critique'], 'creator-owned drawbridge counterweight footage, or stock licence verbatim as supplied — never cleared here'),
  spec('escalator-step-flatten-reveal', 'originality/saveability',
    ['escalator step flattens once in supplied footage, supplied caption over the escalator step, payoff line lands verbatim as it flattens', 'no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned escalator step footage, or stock licence verbatim as supplied — never cleared here'),
  spec('folding-bicycle-frame-lock-reveal', 'hook/retention',
    ['creator folding-bicycle frame locks once, supplied caption verbatim over the reveal; no other people/address visible, declared', 'no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned folding bicycle footage, or stock licence verbatim as supplied — never cleared here'),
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


/** Shared verbatim-caption tail for the single-line options. */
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

/** 1. Hook/sound-off: cable-car gondola docks once, supplied
 * caption lands verbatim as the gondola docks. Other-people,
 * face, plate and address absence declared, never assumed;
 * gondola-dock legibility never measured dry. */
export function planCableCarGondolaDockReveal(input: unknown): StrictResult<{
  spec: Batch70QualitySpec; captionText: string; onScreenCaption: string;
  takes: number; durationSec: number; cableCarSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'cable-car');
  if (cap.reasons.length) return block(cap.reasons);
  const captionText = cap.line;
  const vc = verbatimCaption(input, 'onScreenCaption', captionText); if (vc.length) return block(vc);
  const echo = echoGate('captionText', captionText, stake.value!); if (echo.length) return block(echo);
  if (input.cableCarGondolaDocks !== 1) return block([`cableCarGondolaDocks=${String(input.cableCarGondolaDocks)} must be declared 1 — one gondola dock, one reveal is the shape`]);
  if (input.otherLabelsNonSensitiveDeclared !== true) return block(['otherLabelsNonSensitiveDeclared must be declared true by the creator — other labels on camera are declared non-sensitive, never assumed']);
  if (input.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people on camera, never assumed']);
  if (input.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (input.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (input.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'cableCarSource', 'cable-car gondola footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH70_QUALITY_SPECS[0], captionText, onScreenCaption: captionText,
    takes: input.takes as number, durationSec: input.durationSec as number,
    cableCarSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Cable-car gondola docks once (${input.takes} take(s), ${input.durationSec}s declared); caption verbatim as the gondola docks: ${captionText}`,
      'Other labels declared non-sensitive, no other people/faces/number-plates/address on camera, as declared; gondola dock is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned cable-car gondola footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 2. Retention/creator material: drawbridge counterweight drops once,
 * payoff lands verbatim on the reveal;
 * on-screen caption mirrors the payoff. Face/plate/address
 * absence declared, never assumed. */
export function planDrawbridgeCounterweightDropReveal(input: unknown): StrictResult<{
  spec: Batch70QualitySpec; captionText: string; payoffLine: string;
  onScreenCaption: string; takes: number; durationSec: number;
  drawbridgeSource: string; licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'drawbridge');
  if (cap.reasons.length) return block(cap.reasons);
  const pay = suppliedLine(input, 'payoffLine', 'drawbridge-reveal');
  if (pay.reasons.length) return block(pay.reasons);
  const captionText = cap.line;
  const payoffLine = pay.line;
  if (captionText.toLowerCase() === payoffLine.toLowerCase()) {
    return block(['payoffLine repeats the caption — the dropping drawbridge counterweight must land the payoff, not echo the drawbridge counterweight']);
  }
  const vc = verbatimCaption(input, 'onScreenCaption', payoffLine); if (vc.length) return block(vc);
  const echo = echoGate('payoffLine', payoffLine, stake.value!); if (echo.length) return block(echo);
  if (input.drawbridgeCounterweightDrops !== 1) return block([`drawbridgeCounterweightDrops=${String(input.drawbridgeCounterweightDrops)} must be declared 1 — one counterweight drop, one reveal is the shape`]);
  if (input.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people beside the drawbridge counterweight, never assumed']);
  if (input.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (input.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (input.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'drawbridgeSource', 'drawbridge counterweight footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText], ['payoffLine', payoffLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH70_QUALITY_SPECS[1], captionText, payoffLine, onScreenCaption: payoffLine,
    takes: input.takes as number, durationSec: input.durationSec as number,
    drawbridgeSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Drawbridge counterweight drops once; supplied caption verbatim: ${captionText}`,
      `Payoff line lands verbatim on the reveal (${input.takes} take(s), ${input.durationSec}s declared); on-screen caption verbatim: ${payoffLine}`,
      'No other people/faces/number-plates/address on camera, as declared; counterweight drop is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned drawbridge counterweight footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 3. Originality/saveability: escalator step flattens once
 * in supplied footage, caption over the escalator step, payoff lands
 * verbatim as it flattens; on-screen caption mirrors the payoff.
 * Other-people/face/plate/address absence declared, never assumed. */
export function planEscalatorStepFlattenReveal(input: unknown): StrictResult<{
  spec: Batch70QualitySpec; captionText: string; payoffLine: string;
  onScreenCaption: string; takes: number; durationSec: number;
  escalatorSource: string; licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'escalator');
  if (cap.reasons.length) return block(cap.reasons);
  const pay = suppliedLine(input, 'payoffLine', 'escalator-reveal');
  if (pay.reasons.length) return block(pay.reasons);
  const captionText = cap.line;
  const payoffLine = pay.line;
  if (captionText.toLowerCase() === payoffLine.toLowerCase()) {
    return block(['payoffLine repeats the caption — the flattening escalator step must land the payoff, not echo the escalator step']);
  }
  const vc = verbatimCaption(input, 'onScreenCaption', payoffLine); if (vc.length) return block(vc);
  const echo = echoGate('payoffLine', payoffLine, stake.value!); if (echo.length) return block(echo);
  if (input.escalatorStepFlattens !== 1) return block([`escalatorStepFlattens=${String(input.escalatorStepFlattens)} must be declared 1 — one escalator step flatten is the shape`]);
  if (input.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people on camera, never assumed']);
  if (input.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (input.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (input.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'escalatorSource', 'escalator step footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText], ['payoffLine', payoffLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH70_QUALITY_SPECS[2], captionText, payoffLine, onScreenCaption: payoffLine,
    takes: input.takes as number, durationSec: input.durationSec as number,
    escalatorSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Escalator step flattens once in supplied footage; supplied caption verbatim over the escalator step: ${captionText}`,
      `Payoff line lands verbatim as it flattens (${input.takes} take(s), ${input.durationSec}s declared); on-screen caption verbatim: ${payoffLine}`,
      'No other people/faces/number-plates/address on camera, as declared; escalator step flatten is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned escalator step footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 4. Hook/retention: folding-bicycle frame locks once,
 * supplied caption verbatim over the reveal.
 * Other-people/face/plate/address absence declared, never assumed. */
export function planFoldingBicycleFrameLockReveal(input: unknown): StrictResult<{
  spec: Batch70QualitySpec; captionText: string; onScreenCaption: string;
  takes: number; durationSec: number; foldingBicycleSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'folding-bicycle');
  if (cap.reasons.length) return block(cap.reasons);
  const captionText = cap.line;
  const vc = verbatimCaption(input, 'onScreenCaption', captionText); if (vc.length) return block(vc);
  const echo = echoGate('captionText', captionText, stake.value!); if (echo.length) return block(echo);
  if (input.foldingBicycleFrameLocks !== 1) return block([`foldingBicycleFrameLocks=${String(input.foldingBicycleFrameLocks)} must be declared 1 — one frame lock is the shape`]);
  if (input.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people beside the folding bicycle, never assumed']);
  if (input.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (input.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (input.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'foldingBicycleSource', 'folding bicycle footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH70_QUALITY_SPECS[3], captionText, onScreenCaption: captionText,
    takes: input.takes as number, durationSec: input.durationSec as number,
    foldingBicycleSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Folding-bicycle frame locks once (${input.takes} take(s), ${input.durationSec}s declared); caption verbatim over the reveal: ${captionText}`,
      'No other people/faces/number-plates/address on camera, as declared; frame lock is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned folding bicycle footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}
