// Batch 62 track C — the four batch61 hunt options built dry
// (local only): tidepool-sluice-gate-lift-reveal,
// windmill-brake-lever-pull-reveal, observatory-dome-shutter-slide-reveal,
// canal-lock-paddle-wind-reveal
// (from the batch61 hunt; built here dry).
// Batch61 pattern, hard rules for every option:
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

export interface Batch62QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (
  id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string,
): Batch62QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});

export const BATCH62_QUALITY_SPECS: Batch62QualitySpec[] = [
  spec('tidepool-sluice-gate-lift-reveal', 'hook/sound-off',
    ['creator tidepool sluice gate lifts once, supplied caption lands verbatim as the sluice gate lifts', 'figures from buyerDetail only, no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned tidepool footage, or stock licence verbatim as supplied — never cleared here'),
  spec('windmill-brake-lever-pull-reveal', 'retention/creator material',
    ['supplied windmill brake lever pulls once, supplied payoff line lands verbatim on the reveal', 'figures from buyerDetail only, no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['stt', 'critique'], 'creator-owned windmill footage, or stock licence verbatim as supplied — never cleared here'),
  spec('observatory-dome-shutter-slide-reveal', 'originality/saveability',
    ['observatory dome shutter slides once in supplied footage, supplied caption over the observatory, payoff line lands verbatim as it slides', 'no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned observatory footage, or stock licence verbatim as supplied — never cleared here'),
  spec('canal-lock-paddle-wind-reveal', 'hook/creator material',
    ['creator canal lock paddle winds once, supplied caption verbatim over the reveal; no other people/address visible, declared', 'no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned canal lock footage, or stock licence verbatim as supplied — never cleared here'),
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

/** 1. Hook/sound-off: tidepool sluice gate lifts once, supplied
 * caption lands verbatim as the sluice gate lifts. Other-people,
 * face, plate and address absence declared, never assumed;
 * sluice-gate-lift legibility never measured dry. */
export function planTidepoolSluiceGateLiftReveal(input: unknown): StrictResult<{
  spec: Batch62QualitySpec; captionText: string; onScreenCaption: string;
  takes: number; durationSec: number; tidepoolSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'tidepool-sluice-gate');
  if (cap.reasons.length) return block(cap.reasons);
  const captionText = cap.line;
  const vc = verbatimCaption(input, 'onScreenCaption', captionText); if (vc.length) return block(vc);
  const echo = echoGate('captionText', captionText, stake.value!); if (echo.length) return block(echo);
  if (input.tidepoolSluiceGateLifts !== 1) return block([`tidepoolSluiceGateLifts=${String(input.tidepoolSluiceGateLifts)} must be declared 1 — one sluice gate lift, one reveal is the shape`]);
  if (input.otherLabelsNonSensitiveDeclared !== true) return block(['otherLabelsNonSensitiveDeclared must be declared true by the creator — other labels on camera are declared non-sensitive, never assumed']);
  if (input.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people on camera, never assumed']);
  if (input.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (input.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (input.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'tidepoolSource', 'tidepool footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH62_QUALITY_SPECS[0], captionText, onScreenCaption: captionText,
    takes: input.takes as number, durationSec: input.durationSec as number,
    tidepoolSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Tidepool sluice gate lifts once (${input.takes} take(s), ${input.durationSec}s declared); caption verbatim as the sluice gate lifts: ${captionText}`,
      'Other labels declared non-sensitive, no other people/faces/number-plates/address on camera, as declared; sluice gate lift is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned tidepool footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 2. Retention/creator material: windmill brake lever pulls once,
 * payoff lands verbatim on the reveal;
 * on-screen caption mirrors the payoff. Face/plate/address
 * absence declared, never assumed. */
export function planWindmillBrakeLeverPullReveal(input: unknown): StrictResult<{
  spec: Batch62QualitySpec; captionText: string; payoffLine: string;
  onScreenCaption: string; takes: number; durationSec: number;
  windmillSource: string; licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'windmill-brake-lever');
  if (cap.reasons.length) return block(cap.reasons);
  const pay = suppliedLine(input, 'payoffLine', 'windmill-reveal');
  if (pay.reasons.length) return block(pay.reasons);
  const captionText = cap.line;
  const payoffLine = pay.line;
  if (captionText.toLowerCase() === payoffLine.toLowerCase()) {
    return block(['payoffLine repeats the caption — the pulling windmill brake lever must land the payoff, not echo the windmill']);
  }
  const vc = verbatimCaption(input, 'onScreenCaption', payoffLine); if (vc.length) return block(vc);
  const echo = echoGate('payoffLine', payoffLine, stake.value!); if (echo.length) return block(echo);
  if (input.windmillBrakeLeverPulls !== 1) return block([`windmillBrakeLeverPulls=${String(input.windmillBrakeLeverPulls)} must be declared 1 — one brake lever pull, one reveal is the shape`]);
  if (input.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people beside the windmill, never assumed']);
  if (input.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (input.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (input.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'windmillSource', 'windmill footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText], ['payoffLine', payoffLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH62_QUALITY_SPECS[1], captionText, payoffLine, onScreenCaption: payoffLine,
    takes: input.takes as number, durationSec: input.durationSec as number,
    windmillSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Windmill brake lever pulls once; supplied caption verbatim: ${captionText}`,
      `Payoff line lands verbatim on the reveal (${input.takes} take(s), ${input.durationSec}s declared); on-screen caption verbatim: ${payoffLine}`,
      'No other people/faces/number-plates/address on camera, as declared; brake lever pull is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned windmill footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 3. Originality/saveability: observatory dome shutter slides once
 * in supplied footage, caption over the observatory, payoff lands
 * verbatim as it slides; on-screen caption mirrors the payoff.
 * Other-people/face/plate/address absence declared, never assumed. */
export function planObservatoryDomeShutterSlideReveal(input: unknown): StrictResult<{
  spec: Batch62QualitySpec; captionText: string; payoffLine: string;
  onScreenCaption: string; takes: number; durationSec: number;
  observatorySource: string; licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'observatory-dome-shutter');
  if (cap.reasons.length) return block(cap.reasons);
  const pay = suppliedLine(input, 'payoffLine', 'observatory-reveal');
  if (pay.reasons.length) return block(pay.reasons);
  const captionText = cap.line;
  const payoffLine = pay.line;
  if (captionText.toLowerCase() === payoffLine.toLowerCase()) {
    return block(['payoffLine repeats the caption — the sliding observatory dome shutter must land the payoff, not echo the observatory']);
  }
  const vc = verbatimCaption(input, 'onScreenCaption', payoffLine); if (vc.length) return block(vc);
  const echo = echoGate('payoffLine', payoffLine, stake.value!); if (echo.length) return block(echo);
  if (input.observatoryDomeShutterSlides !== 1) return block([`observatoryDomeShutterSlides=${String(input.observatoryDomeShutterSlides)} must be declared 1 — one observatory dome shutter slide is the shape`]);
  if (input.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people on camera, never assumed']);
  if (input.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (input.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (input.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'observatorySource', 'observatory footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText], ['payoffLine', payoffLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH62_QUALITY_SPECS[2], captionText, payoffLine, onScreenCaption: payoffLine,
    takes: input.takes as number, durationSec: input.durationSec as number,
    observatorySource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Observatory dome shutter slides once in supplied footage; supplied caption verbatim over the observatory: ${captionText}`,
      `Payoff line lands verbatim as it slides (${input.takes} take(s), ${input.durationSec}s declared); on-screen caption verbatim: ${payoffLine}`,
      'No other people/faces/number-plates/address on camera, as declared; observatory dome shutter slide is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned observatory footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 4. Hook/creator material: canal lock paddle winds once,
 * supplied caption verbatim over the reveal.
 * Other-people/face/plate/address absence declared, never assumed. */
export function planCanalLockPaddleWindReveal(input: unknown): StrictResult<{
  spec: Batch62QualitySpec; captionText: string; onScreenCaption: string;
  takes: number; durationSec: number; canalLockSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(input, 'captionText', 'canal-lock-paddle');
  if (cap.reasons.length) return block(cap.reasons);
  const captionText = cap.line;
  const vc = verbatimCaption(input, 'onScreenCaption', captionText); if (vc.length) return block(vc);
  const echo = echoGate('captionText', captionText, stake.value!); if (echo.length) return block(echo);
  if (input.canalLockPaddleWinds !== 1) return block([`canalLockPaddleWinds=${String(input.canalLockPaddleWinds)} must be declared 1 — one paddle wind is the shape`]);
  if (input.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people beside the canal lock, never assumed']);
  if (input.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (input.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (input.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'canalLockSource', 'canal lock footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH62_QUALITY_SPECS[3], captionText, onScreenCaption: captionText,
    takes: input.takes as number, durationSec: input.durationSec as number,
    canalLockSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Canal lock paddle winds once (${input.takes} take(s), ${input.durationSec}s declared); caption verbatim over the reveal: ${captionText}`,
      'No other people/faces/number-plates/address on camera, as declared; paddle wind is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned canal lock footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}
