// Batch 108 — four quality options built dry
// (local only): fossa-shoulder-prowl-reveal,
// bilby-ear-twitch-reveal, bandicoot-nose-sniff-reveal,
// wombat-burrow-turn-reveal
// (built here dry, local only).
// Batch65 pattern, hard rules for every option:
//   - dry plan only: providerCalls 0, publishes false,
//     approvalEffect 'none_advisory_only', human approval gate on;
//   - stake = creator-supplied buyerDetail ONLY — a generated hook
//     is never accepted as the stake, and any figure named (digits
//     in any script, or spelled) must appear in that buyerDetail
//     (invented figures block); guarantee/clearance words likewise;
//   - sensitive identifiers block, including in buyerDetail;
//   - corrupt/placeholder/invisible/oversized input and throwing
//     getters block fail-closed (getter-safe snapshot, bounded);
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
const safeStr = (v: unknown): string => {
  try { return String(v).slice(0, 80); } catch { return 'unprintable'; }
};
/** Getter-safe bounded snapshot: spreading triggers any getter
 * once, here, so a throwing getter blocks instead of escaping;
 * oversized objects block rather than being walked unbounded. */
function snapshot(input: unknown): StrictResult<Record<string, unknown>> {
  if (!isRec(input)) return block(['input is not an object']);
  try {
    if (Object.keys(input).length > 64) {
      return block(['input has over 64 fields — bounded inputs only, withheld']);
    }
    return pass({ ...input });
  } catch {
    return block(['input getter threw — corrupt input blocks fail-closed, nothing assumed']);
  }
}

// Digit scripts normalised before figure extraction so a figure
// cannot bypass the buyerDetail gate by changing script (batch41).
const DIGIT_RANGES = [
  0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66,
  0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0,
  0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0,
  0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50,
  0x16a60, 0x16ac0, 0x16b50, 0x1d7ce, 0x1d7d8, 0x1d7e2, 0x1d7ec,
  0x1d7f6, 0x1e140, 0x1e2f0,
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

export interface Batch108QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (
  id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string,
): Batch108QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});

export const BATCH108_QUALITY_SPECS: Batch108QualitySpec[] = [
  spec('fossa-shoulder-prowl-reveal', 'hook/creator material',
    ['creator fossa shoulder prowl reveals once, supplied caption lands verbatim as the fossa shoulder prowl reveals', 'figures from buyerDetail only, no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned fossa footage, or stock licence verbatim as supplied — never cleared here'),
  spec('bilby-ear-twitch-reveal', 'retention/sound-off',
    ['supplied bilby ear twitch reveals once, supplied payoff line lands verbatim on the reveal', 'figures from buyerDetail only, no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['generation', 'critique'], 'creator-owned bilby footage, or stock licence verbatim as supplied — never cleared here'),
  spec('bandicoot-nose-sniff-reveal', 'hook/saveability',
    ['bandicoot nose sniff reveals once in supplied footage, supplied caption over the bandicoot, payoff line lands verbatim on the reveal', 'no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned bandicoot footage, or stock licence verbatim as supplied — never cleared here'),
  spec('wombat-burrow-turn-reveal', 'originality/retention',
    ['creator wombat burrow turn reveals once, supplied caption verbatim over the reveal; no other people/address visible, declared', 'no other people/faces/plates/address visible, declared; <=2 takes, <=10s'],
    ['critique'], 'creator-owned wombat footage, or stock licence verbatim as supplied — never cleared here'),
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

/** Every figure (digit or spelled) and guarantee/clearance word in `texts`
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
    if (/\b(cleared|clearance|licensed|licenced|rights[- ]cleared|commercially cleared)\b/i.test(text)
      && !/\b(cleared|clearance|licensed|licenced|rights[- ]cleared|commercially cleared)\b/i.test(stake)) {
      reasons.push(`${label} adds a licence clearance the supplied buyerDetail never made — licence is carried verbatim, never cleared`);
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
    || /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i.test(text)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text))
    ? [`${label} carries a sensitive identifier pattern (email/long number/credential term) — crop it out before this plan, never show/read it`]
    : [];
}

/** Creator-material ask ceiling shared by all four options. */
function takesGate(input: Record<string, unknown>): string[] {
  if (!fin(input.takes) || !Number.isInteger(input.takes) || input.takes < 1 || input.takes > 2) {
    return [`takes=${safeStr(input.takes)} must be 1..2 — the creator-material ask stays at two takes`];
  }
  if (!fin(input.durationSec) || input.durationSec <= 0 || input.durationSec > 10) {
    return [`durationSec=${safeStr(input.durationSec)} must be >0 and <=10 — the creator-material ask stays at ten seconds`];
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
      reasons: [`${field} ${safeStr(source)} — must be declared creator_owned or stock; undeclared ${what} is not assumed owned`],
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

/** 1. Hook/creator material: fossa shoulder prowl reveals once, supplied
 * caption lands verbatim as the fossa shoulder prowl reveals. Other-people,
 * face, plate and address absence declared, never assumed;
 * fossa shoulder prowl reveal legibility never measured dry. */
export function planFossaShoulderProwlReveal(input: unknown): StrictResult<{
  spec: Batch108QualitySpec; captionText: string; onScreenCaption: string;
  takes: number; durationSec: number; fossaSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  const snap = snapshot(input); if (snap.verdict === 'block') return block(snap.reasons);
  const rec = snap.value!;
  const stake = stakeGate(rec); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(rec, 'captionText', 'fossa');
  if (cap.reasons.length) return block(cap.reasons);
  const captionText = cap.line;
  const vc = verbatimCaption(rec, 'onScreenCaption', captionText); if (vc.length) return block(vc);
  const echo = echoGate('captionText', captionText, stake.value!); if (echo.length) return block(echo);
  if (rec.fossaShoulderProwlReveals !== 1) return block([`fossaShoulderProwlReveals=${safeStr(rec.fossaShoulderProwlReveals)} must be declared 1 — one fossa shoulder prowl reveal, one reveal is the shape`]);
  if (rec.otherLabelsNonSensitiveDeclared !== true) return block(['otherLabelsNonSensitiveDeclared must be declared true by the creator — other labels on camera are declared non-sensitive, never assumed']);
  if (rec.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people on camera, never assumed']);
  if (rec.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (rec.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (rec.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(rec); if (takes.length) return block(takes);
  const src = sourceGate(rec, 'fossaSource', 'fossa footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH108_QUALITY_SPECS[0], captionText, onScreenCaption: captionText,
    takes: rec.takes as number, durationSec: rec.durationSec as number,
    fossaSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Fossa shoulder prowl reveals once (${rec.takes} take(s), ${rec.durationSec}s declared); caption verbatim as the fossa shoulder prowl reveals: ${captionText}`,
      'Other labels declared non-sensitive, no other people/faces/number-plates/address on camera, as declared; fossa shoulder prowl reveal is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned fossa footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 2. Retention/sound-off: bilby ear twitch reveals once,
 * payoff lands verbatim on the reveal;
 * on-screen caption mirrors the payoff. Face/plate/address
 * absence declared, never assumed. */
export function planBilbyEarTwitchReveal(input: unknown): StrictResult<{
  spec: Batch108QualitySpec; captionText: string; payoffLine: string;
  onScreenCaption: string; takes: number; durationSec: number;
  bilbySource: string; licenceVerbatim: string | null; steps: string[];
}> {
  const snap = snapshot(input); if (snap.verdict === 'block') return block(snap.reasons);
  const rec = snap.value!;
  const stake = stakeGate(rec); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(rec, 'captionText', 'bilby ear twitch');
  if (cap.reasons.length) return block(cap.reasons);
  const pay = suppliedLine(rec, 'payoffLine', 'bilby-reveal');
  if (pay.reasons.length) return block(pay.reasons);
  const captionText = cap.line;
  const payoffLine = pay.line;
  if (captionText.toLowerCase() === payoffLine.toLowerCase()) {
    return block(['payoffLine repeats the caption — the revealed bilby ear twitch must land the payoff, not echo the bilby ear twitch']);
  }
  const vc = verbatimCaption(rec, 'onScreenCaption', payoffLine); if (vc.length) return block(vc);
  const echo = echoGate('payoffLine', payoffLine, stake.value!); if (echo.length) return block(echo);
  if (rec.bilbyEarTwitchReveals !== 1) return block([`bilbyEarTwitchReveals=${safeStr(rec.bilbyEarTwitchReveals)} must be declared 1 — one bilby ear twitch reveal, one reveal is the shape`]);
  if (rec.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people beside the bilby ear twitch, never assumed']);
  if (rec.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (rec.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (rec.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(rec); if (takes.length) return block(takes);
  const src = sourceGate(rec, 'bilbySource', 'bilby footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText], ['payoffLine', payoffLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH108_QUALITY_SPECS[1], captionText, payoffLine, onScreenCaption: payoffLine,
    takes: rec.takes as number, durationSec: rec.durationSec as number,
    bilbySource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Bilby ear twitch reveals once; supplied caption verbatim: ${captionText}`,
      `Payoff line lands verbatim on the reveal (${rec.takes} take(s), ${rec.durationSec}s declared); on-screen caption verbatim: ${payoffLine}`,
      'No other people/faces/number-plates/address on camera, as declared; bilby ear twitch reveal is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned bilby footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 3. Hook/saveability: bandicoot nose sniff reveals once
 * in supplied footage, caption over the bandicoot, payoff lands
 * verbatim on the reveal; on-screen caption mirrors the payoff.
 * Other-people/face/plate/address absence declared, never assumed. */
export function planBandicootNoseSniffReveal(input: unknown): StrictResult<{
  spec: Batch108QualitySpec; captionText: string; payoffLine: string;
  onScreenCaption: string; takes: number; durationSec: number;
  bandicootSource: string; licenceVerbatim: string | null; steps: string[];
}> {
  const snap = snapshot(input); if (snap.verdict === 'block') return block(snap.reasons);
  const rec = snap.value!;
  const stake = stakeGate(rec); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(rec, 'captionText', 'bandicoot');
  if (cap.reasons.length) return block(cap.reasons);
  const pay = suppliedLine(rec, 'payoffLine', 'bandicoot-reveal');
  if (pay.reasons.length) return block(pay.reasons);
  const captionText = cap.line;
  const payoffLine = pay.line;
  if (captionText.toLowerCase() === payoffLine.toLowerCase()) {
    return block(['payoffLine repeats the caption — the revealed bandicoot nose sniff must land the payoff, not echo the bandicoot']);
  }
  const vc = verbatimCaption(rec, 'onScreenCaption', payoffLine); if (vc.length) return block(vc);
  const echo = echoGate('payoffLine', payoffLine, stake.value!); if (echo.length) return block(echo);
  if (rec.bandicootNoseSniffReveals !== 1) return block([`bandicootNoseSniffReveals=${safeStr(rec.bandicootNoseSniffReveals)} must be declared 1 — one bandicoot nose sniff reveal is the shape`]);
  if (rec.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people on camera, never assumed']);
  if (rec.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (rec.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (rec.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(rec); if (takes.length) return block(takes);
  const src = sourceGate(rec, 'bandicootSource', 'bandicoot footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText], ['payoffLine', payoffLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH108_QUALITY_SPECS[2], captionText, payoffLine, onScreenCaption: payoffLine,
    takes: rec.takes as number, durationSec: rec.durationSec as number,
    bandicootSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Bandicoot nose sniff reveals once in supplied footage; supplied caption verbatim over the bandicoot: ${captionText}`,
      `Payoff line lands verbatim on the reveal (${rec.takes} take(s), ${rec.durationSec}s declared); on-screen caption verbatim: ${payoffLine}`,
      'No other people/faces/number-plates/address on camera, as declared; bandicoot nose sniff reveal is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned bandicoot footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 4. Originality/retention: wombat burrow turn reveals once,
 * supplied caption verbatim over the reveal.
 * Other-people/face/plate/address absence declared, never assumed. */
export function planWombatBurrowTurnReveal(input: unknown): StrictResult<{
  spec: Batch108QualitySpec; captionText: string; onScreenCaption: string;
  takes: number; durationSec: number; wombatSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  const snap = snapshot(input); if (snap.verdict === 'block') return block(snap.reasons);
  const rec = snap.value!;
  const stake = stakeGate(rec); if (stake.verdict === 'block') return block(stake.reasons);
  const cap = suppliedLine(rec, 'captionText', 'wombat');
  if (cap.reasons.length) return block(cap.reasons);
  const captionText = cap.line;
  const vc = verbatimCaption(rec, 'onScreenCaption', captionText); if (vc.length) return block(vc);
  const echo = echoGate('captionText', captionText, stake.value!); if (echo.length) return block(echo);
  if (rec.wombatBurrowTurnReveals !== 1) return block([`wombatBurrowTurnReveals=${safeStr(rec.wombatBurrowTurnReveals)} must be declared 1 — one wombat burrow turn reveal is the shape`]);
  if (rec.otherPeopleVisible !== false) return block(['otherPeopleVisible must be declared false — no other people beside the wombat, never assumed']);
  if (rec.facesVisible !== false) return block(['facesVisible must be declared false — face absence is never assumed']);
  if (rec.numberPlateVisible !== false) return block(['numberPlateVisible must be declared false — no number plate on camera, never assumed']);
  if (rec.addressVisible !== false) return block(['addressVisible must be declared false — no address/house number on camera, never assumed']);
  const takes = takesGate(rec); if (takes.length) return block(takes);
  const src = sourceGate(rec, 'wombatSource', 'wombat footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['captionText', captionText]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH108_QUALITY_SPECS[3], captionText, onScreenCaption: captionText,
    takes: rec.takes as number, durationSec: rec.durationSec as number,
    wombatSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Wombat burrow turn reveals once (${rec.takes} take(s), ${rec.durationSec}s declared); caption verbatim over the reveal: ${captionText}`,
      'No other people/faces/number-plates/address on camera, as declared; wombat burrow turn reveal is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned wombat footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}
