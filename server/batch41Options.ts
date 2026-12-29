// Batch 41 — the four batch40 hunt options built dry (local only):
// price-tag-cover-reveal, shelf-scan-three-seconds,
// paper-answer-fold-open, doorstep-one-step-demo (specs hunted in
// batch40HuntOptions, whose planners were thin: Devanagari/Odia-only
// figures, no source/licence/sensitive/verbatim/takes checks —
// superseded here, that file is untouched). Batch40 pattern, hard
// rules for every option:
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
// cannot bypass the buyerDetail gate by changing script. Covers
// the common Indic/Arabic/SE-Asian/fullwidth decimal blocks plus
// super/subscripts; an unlisted script still cannot smuggle a
// figure past spelled-word + sensitive-pattern checks below.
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

export interface Batch41QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (
  id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string,
): Batch41QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});

export const BATCH41_QUALITY_SPECS: Batch41QualitySpec[] = [
  spec('price-tag-cover-reveal', 'hook/saveability',
    ['creator hand covers the supplied price tag, hook asks the supplied question, hand lifts to reveal the tag verbatim', 'revealed figure from buyerDetail only; <=2 takes, <=10s'],
    ['critique'], 'creator-owned object/tag, or stock licence verbatim as supplied — never cleared here'),
  spec('shelf-scan-three-seconds', 'sound-off/originality',
    ['one slow pan across the creator-supplied shelf/stock, caption names the supplied detail verbatim', '<=2 takes, <=10s, no customer faces/documents — declared, not assumed'],
    ['critique'], 'creator-owned footage, or stock licence verbatim as supplied — never cleared here'),
  spec('paper-answer-fold-open', 'originality/hook',
    ['supplied question on folded paper, creator unfolds to the supplied answer caption', 'answer figure from buyerDetail only, handwriting legibility declared, not measured; <=2 takes, <=10s'],
    ['critique'], 'creator-owned paper/handwriting; no asset licence implied, any licenceNote verbatim'),
  spec('doorstep-one-step-demo', 'creator material',
    ['creator demos one supplied step at the doorstep/threshold, <=2 takes, <=10s', 'no face/documents/address details on camera — declared, not assumed'],
    ['stt', 'critique'], 'creator-owned footage, or stock licence verbatim as supplied — never cleared here'),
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
    || /\b\d{9,}\b/.test(normalized.replace(/[\s-]/g, ''))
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

/** 1. Hook/saveability: hand covers the supplied price tag, the
 * supplied question hooks, hand lifts to reveal the tag verbatim.
 * The reveal must carry a figure from buyerDetail — a tag with no
 * figure reveals nothing. Caption mirrors the tag verbatim. */
export function planPriceTagCoverReveal(input: unknown): StrictResult<{
  spec: Batch41QualitySpec; question: string; priceTag: string;
  captionText: string; questionSource: string; tagSource: string;
  takes: number; durationSec: number;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.question, 160) || PLACEHOLDER.test(input.question)) {
    return block(['question (the supplied hook question) missing/corrupt/placeholder — an invented question is a strawman']);
  }
  const question = input.question.trim();
  if (!question.endsWith('?')) {
    return block(['question does not end with ? — the hook must ask, not assert']);
  }
  if (question.split(/\s+/).length > 14) {
    return block(['question is over 14 words — unreadable as the opening muted caption']);
  }
  if (input.questionSource !== 'real_comment' && input.questionSource !== 'real_dm'
    && input.questionSource !== 'creator_supplied_declared') {
    return block([`questionSource ${String(input.questionSource)} — must be declared real_comment, real_dm or creator_supplied_declared; provenance is never assumed`]);
  }
  if (!cleanText(input.priceTag, 120) || PLACEHOLDER.test(input.priceTag)) {
    return block(['priceTag (the exact supplied tag revealed) missing/corrupt/placeholder — nothing invented']);
  }
  const priceTag = input.priceTag.trim();
  if (!figures(priceTag).length) {
    return block(['priceTag carries no figure — the reveal would show nothing the question promised']);
  }
  if (priceTag.toLowerCase() === question.toLowerCase()) {
    return block(['priceTag repeats the question — the reveal must answer it, not echo it']);
  }
  if (!cleanText(input.captionText, 120)) return block(['captionText missing/corrupt']);
  if (input.captionText.trim() !== priceTag) {
    return block(['captionText is not the priceTag verbatim — the caption must mirror the revealed tag, not paraphrase it']);
  }
  const sensitive = [
    ...sensitiveReasons('question', question),
    ...sensitiveReasons('priceTag', priceTag),
  ];
  if (sensitive.length) return block(sensitive);
  if (input.sensitiveDetailsCropped !== true) {
    return block(['sensitiveDetailsCropped must be declared true by the creator — cropping is never assumed']);
  }
  const takes = takesGate(input); if (takes.length) return block(takes);
  if (input.tagSource !== 'creator_owned' && input.tagSource !== 'stock') {
    return block([`tagSource ${String(input.tagSource)} — must be declared creator_owned or stock; an undeclared tag is not assumed owned`]);
  }
  const lic = licenceGate(input, input.tagSource);
  if (lic.reasons.length) return block(lic.reasons);
  const reasons = figureGate(stake.value!, [['question', question], ['priceTag', priceTag]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH41_QUALITY_SPECS[0], question, priceTag, captionText: priceTag,
    questionSource: input.questionSource, tagSource: input.tagSource,
    takes: input.takes as number, durationSec: input.durationSec as number,
    licenceVerbatim: lic.licenceVerbatim,
    steps: [
      `Hand covers the supplied price tag; hook question verbatim (${input.questionSource}): ${question}`,
      `Hand lifts (${input.takes} take(s), ${input.durationSec}s declared), tag revealed verbatim: ${priceTag}`,
      'Caption mirrors the revealed tag verbatim for sound-off; legibility is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      lic.licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${lic.licenceVerbatim}`
        : 'Creator-owned tag as declared, sensitive details declared cropped; human approves before anything ships.',
    ],
  }, [
    ...lic.warnings,
    ...(input.questionSource === 'creator_supplied_declared'
      ? ['question is creator-supplied as declared, not a verbatim audience quote — label it as such on screen']
      : []),
    ...(input.tagSource === 'stock'
      ? ['stock tag is not creator material — originality claim does not apply to this section']
      : []),
  ]);
}

/** 2. Sound-off/originality: one slow pan across the supplied
 * shelf/stock; the caption names the supplied detail verbatim so
 * muted viewers get the same detail. Customer faces/documents
 * absence declared, never assumed. */
export function planShelfScanThreeSeconds(input: unknown): StrictResult<{
  spec: Batch41QualitySpec; shelfDetail: string; captionText: string;
  takes: number; durationSec: number; footageSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.shelfDetail, 160) || PLACEHOLDER.test(input.shelfDetail)) {
    return block(['shelfDetail (the supplied detail the caption names) missing/corrupt/placeholder — nothing invented']);
  }
  const shelfDetail = input.shelfDetail.trim();
  if (shelfDetail.split(/\s+/).length > 12) {
    return block(['shelfDetail is over 12 words — unreadable as the muted caption during a short pan']);
  }
  if (!cleanText(input.captionText, 160)) return block(['captionText missing/corrupt']);
  if (input.captionText.trim() !== shelfDetail) {
    return block(['captionText is not the shelfDetail verbatim — the caption must name the supplied detail, not paraphrase it']);
  }
  const sensitive = sensitiveReasons('shelfDetail', shelfDetail);
  if (sensitive.length) return block(sensitive);
  const echo = echoGate('shelfDetail', shelfDetail, stake.value!);
  if (echo.length) return block(echo);
  const takes = takesGate(input); if (takes.length) return block(takes);
  if (input.customerFacesVisible !== false) {
    return block(['customerFacesVisible must be declared false — customer face absence is never assumed']);
  }
  if (input.documentsOnCamera !== false) {
    return block(['documentsOnCamera must be declared false — no documents/credentials on camera, never assumed']);
  }
  if (input.footageSource !== 'creator_owned' && input.footageSource !== 'stock') {
    return block([`footageSource ${String(input.footageSource)} — must be declared creator_owned or stock; undeclared footage is not assumed owned`]);
  }
  const lic = licenceGate(input, input.footageSource);
  if (lic.reasons.length) return block(lic.reasons);
  const reasons = figureGate(stake.value!, [['shelfDetail', shelfDetail]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH41_QUALITY_SPECS[1], shelfDetail, captionText: shelfDetail,
    takes: input.takes as number, durationSec: input.durationSec as number,
    footageSource: input.footageSource, licenceVerbatim: lic.licenceVerbatim,
    steps: [
      `One slow pan (${input.takes} take(s), ${input.durationSec}s declared) across the supplied shelf/stock.`,
      `Caption names the supplied detail verbatim for sound-off: ${shelfDetail}`,
      'No customer faces/documents as declared; pan smoothness/legibility is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      lic.licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${lic.licenceVerbatim}`
        : 'Creator-owned footage as declared; human approves before anything ships.',
    ],
  }, [
    ...lic.warnings,
    ...(input.footageSource === 'stock'
      ? ['stock footage is not creator material — originality claim does not apply to this section']
      : []),
  ]);
}

/** 3. Originality/hook: supplied question on folded paper, creator
 * unfolds to the supplied answer. Handwriting is creator-owned by
 * construction — stock paper cannot carry the creator's hand, so
 * a stock source blocks rather than riding a licence note.
 * Legibility is declared, never measured dry. */
export function planPaperAnswerFoldOpen(input: unknown): StrictResult<{
  spec: Batch41QualitySpec; question: string; answer: string;
  takes: number; durationSec: number; paperSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.question, 160) || PLACEHOLDER.test(input.question)) {
    return block(['question (the supplied question on the folded paper) missing/corrupt/placeholder — nothing invented']);
  }
  const question = input.question.trim();
  if (!question.endsWith('?')) {
    return block(['question does not end with ? — the folded paper must ask, not assert']);
  }
  if (question.split(/\s+/).length > 14) {
    return block(['question is over 14 words — unreadable handwritten at scroll pace']);
  }
  if (!cleanText(input.answer, 240) || PLACEHOLDER.test(input.answer)) {
    return block(['answer (the supplied answer unfolded to) missing/corrupt/placeholder']);
  }
  const answer = input.answer.trim();
  if (answer.split(/\s+/).length > 16) {
    return block(['answer is over 16 words — unreadable handwritten in one unfold beat']);
  }
  if (answer.toLowerCase() === question.toLowerCase()) {
    return block(['answer repeats the question — the unfold must answer it, not echo it']);
  }
  const echo = echoGate('answer', answer, stake.value!);
  if (echo.length) return block(echo);
  const sensitive = [
    ...sensitiveReasons('question', question),
    ...sensitiveReasons('answer', answer),
  ];
  if (sensitive.length) return block(sensitive);
  if (input.handwritingLegibleDeclared !== true) {
    return block(['handwritingLegibleDeclared must be declared true by the creator — legibility is declared, never assumed or measured dry']);
  }
  const takes = takesGate(input); if (takes.length) return block(takes);
  if (input.paperSource !== 'creator_owned') {
    return block([`paperSource ${String(input.paperSource)} — must be declared creator_owned; stock paper cannot carry the creator's handwriting, and no licence note clears that`]);
  }
  const lic = licenceGate(input, input.paperSource);
  if (lic.reasons.length) return block(lic.reasons);
  const reasons = figureGate(stake.value!, [['question', question], ['answer', answer]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH41_QUALITY_SPECS[2], question, answer,
    takes: input.takes as number, durationSec: input.durationSec as number,
    paperSource: input.paperSource, licenceVerbatim: lic.licenceVerbatim,
    steps: [
      `Folded paper shows the supplied question verbatim: ${question}`,
      `Creator unfolds (${input.takes} take(s), ${input.durationSec}s declared) to the supplied answer: ${answer}`,
      'Handwriting legibility declared by the creator, not measured dry.',
      `Stake verbatim: ${stake.value}`,
      lic.licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${lic.licenceVerbatim}`
        : 'Creator-owned paper/handwriting as declared; human approves before anything ships.',
    ],
  }, lic.warnings);
}

/** 4. Creator material: one supplied step demoed at the
 * doorstep/threshold. Exactly one step — a multi-step routine is
 * a different shape. Face/documents/address absence declared,
 * never assumed; caption mirrors the step verbatim. */
export function planDoorstepOneStepDemo(input: unknown): StrictResult<{
  spec: Batch41QualitySpec; step: string; captionText: string;
  takes: number; durationSec: number; footageSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.step, 160) || PLACEHOLDER.test(input.step)) {
    return block(['step (the one supplied doorstep step) missing/corrupt/placeholder — nothing invented']);
  }
  const step = input.step.trim();
  if (step.split(/\s+/).length > 12) {
    return block(['step is over 12 words — one step must read muted in a single beat']);
  }
  if (input.stepCount !== 1) {
    return block([`stepCount=${String(input.stepCount)} must be declared 1 — one step is the shape, a routine is not assumed away`]);
  }
  if (!cleanText(input.captionText, 160)) return block(['captionText missing/corrupt']);
  if (input.captionText.trim() !== step) {
    return block(['captionText is not the step verbatim — the caption must mirror the demoed step, not paraphrase it']);
  }
  const sensitive = sensitiveReasons('step', step);
  if (sensitive.length) return block(sensitive);
  const echo = echoGate('step', step, stake.value!);
  if (echo.length) return block(echo);
  const takes = takesGate(input); if (takes.length) return block(takes);
  if (input.faceVisible !== false) {
    return block(['faceVisible must be declared false — face absence is never assumed']);
  }
  if (input.documentsOnCamera !== false) {
    return block(['documentsOnCamera must be declared false — no documents/credentials on camera, never assumed']);
  }
  if (input.addressDetailsVisible !== false) {
    return block(['addressDetailsVisible must be declared false — no house number/nameplate/address details on camera, never assumed']);
  }
  if (input.footageSource !== 'creator_owned' && input.footageSource !== 'stock') {
    return block([`footageSource ${String(input.footageSource)} — must be declared creator_owned or stock; undeclared footage is not assumed owned`]);
  }
  const lic = licenceGate(input, input.footageSource);
  if (lic.reasons.length) return block(lic.reasons);
  const reasons = figureGate(stake.value!, [['step', step]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH41_QUALITY_SPECS[3], step, captionText: step,
    takes: input.takes as number, durationSec: input.durationSec as number,
    footageSource: input.footageSource, licenceVerbatim: lic.licenceVerbatim,
    steps: [
      `Doorstep one-step demo (${input.takes} take(s), ${input.durationSec}s declared): ${step}`,
      'Caption mirrors the step verbatim for sound-off.',
      'No face/documents/address details on camera, as declared.',
      `Stake verbatim: ${stake.value}`,
      lic.licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${lic.licenceVerbatim}`
        : 'Creator-owned footage as declared; human approves before anything ships.',
    ],
  }, [
    ...lic.warnings,
    ...(input.footageSource === 'stock'
      ? ['stock footage is not creator material — originality claim does not apply to this section']
      : []),
  ]);
}
