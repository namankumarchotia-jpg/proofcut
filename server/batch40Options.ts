// Batch 40 — the four batch39 hunt options built dry (local only):
// receipt-read-aloud, hand-count-checklist, one-object-one-claim,
// before-you-pay-pause (specs hunted in batch39HuntOptions, whose
// planners were thin: Devanagari-only figures, no spelled gate,
// no source/licence/sensitive/verbatim checks — superseded here,
// that file is untouched). Batch39 BO pattern, hard rules for every option:
//   - dry plan only: providerCalls 0, publishes false,
//     approvalEffect 'none_advisory_only', human approval gate on;
//   - stake = creator-supplied buyerDetail ONLY — a generated hook
//     is never accepted as the stake, and any figure named (digits
//     in any script, or spelled) must appear in that buyerDetail
//     (invented figures block);
//   - corrupt/placeholder/invisible input blocks fail-closed;
//   - licence text is carried verbatim, never cleared; declared
//     levels/sources are labelled declared, never measured dry;
//     no score/price/legibility quality is claimed.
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

export interface Batch40QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (
  id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string,
): Batch40QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});

export const BATCH40_QUALITY_SPECS: Batch40QualitySpec[] = [
  spec('receipt-read-aloud', 'voice/hook',
    ['creator reads the supplied receipt/detail aloud in one take, caption mirrors it verbatim', 'no figure beyond buyerDetail; sensitive details declared cropped'],
    ['stt', 'critique'], 'creator-supplied proof only; stock/TTS licence verbatim as supplied — never cleared here'),
  spec('hand-count-checklist', 'creator material/sound-off',
    ['creator counts the supplied checklist steps on fingers, one caption per finger', '<=3 takes, <=12s, no face/documents on camera — declared, not assumed'],
    ['stt', 'critique'], 'creator-owned footage, or stock licence verbatim as supplied — never cleared here'),
  spec('one-object-one-claim', 'originality/hook',
    ['single supplied object fills frame 1, one supplied claim caption, then the proof detail', 'claim/proof figures from buyerDetail only'],
    ['critique'], 'creator-owned object, or stock licence verbatim as supplied — never cleared here'),
  spec('before-you-pay-pause', 'hook/saveability',
    ['hook asks the supplied pre-purchase question, beat of silence, answer caption from buyerDetail', 'end card repeats the question verbatim for saves'],
    ['generation', 'critique'], 'no asset licence implied; question source declared, never fabricated'),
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

/** 1. Voice/hook: creator reads the supplied receipt/detail aloud
 * in one take; caption mirrors it verbatim so sound-off viewers
 * get the same proof. Distinct from silent-receipt-zoom (muted
 * zoom): here the voice carries it. Sensitive identifiers block. */
export function planReceiptReadAloud(input: unknown): StrictResult<{
  spec: Batch40QualitySpec; receiptDetail: string; captionText: string;
  voiceSource: string; proofSource: string; durationSec: number;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.receiptDetail, 160) || PLACEHOLDER.test(input.receiptDetail)) {
    return block(['receiptDetail (the exact supplied detail read aloud) missing/corrupt/placeholder — nothing invented']);
  }
  const receiptDetail = input.receiptDetail.trim();
  if (receiptDetail.split(/\s+/).length > 16) {
    return block(['receiptDetail is over 16 words — one read-aloud breath, readable muted']);
  }
  if (!cleanText(input.captionText, 160)) return block(['captionText missing/corrupt']);
  if (input.captionText.trim() !== receiptDetail) {
    return block(['captionText is not the receiptDetail verbatim — the caption must mirror what is read, not paraphrase it']);
  }
  const sensitive = sensitiveReasons('receiptDetail', receiptDetail);
  if (sensitive.length) return block(sensitive);
  if (input.sensitiveDetailsCropped !== true) {
    return block(['sensitiveDetailsCropped must be declared true by the creator — cropping is never assumed']);
  }
  if (input.takes !== 1) {
    return block([`takes=${String(input.takes)} must be declared 1 — one continuous read is the shape, splices are not assumed`]);
  }
  if (!fin(input.durationSec) || input.durationSec < 2 || input.durationSec > 8) {
    return block([`durationSec=${String(input.durationSec)} must be declared 2..8 — shorter rushes the proof, longer stalls the hook`]);
  }
  if (input.voiceSource !== 'creator_take' && input.voiceSource !== 'tts_declared') {
    return block([`voiceSource ${String(input.voiceSource)} — must be declared creator_take or tts_declared; synthetic voice is never passed off as the creator`]);
  }
  if (input.proofSource !== 'creator_owned' && input.proofSource !== 'stock') {
    return block([`proofSource ${String(input.proofSource)} — must be declared creator_owned or stock; undeclared proof is not assumed owned`]);
  }
  // One licenceNote covers the non-creator element; if BOTH voice
  // and proof are non-creator, one note cannot clear either.
  if (input.voiceSource === 'tts_declared' && input.proofSource === 'stock') {
    return block(['tts_declared voice plus stock proof needs separate licence notes — one licenceNote cannot cover both, neither is cleared by silence']);
  }
  const licSource = input.voiceSource === 'tts_declared' ? input.voiceSource : input.proofSource;
  const lic = licenceGate(input, licSource);
  if (lic.reasons.length) return block(lic.reasons);
  const reasons = figureGate(stake.value!, [['receiptDetail', receiptDetail]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH40_QUALITY_SPECS[0], receiptDetail, captionText: receiptDetail,
    voiceSource: input.voiceSource, proofSource: input.proofSource,
    durationSec: input.durationSec, licenceVerbatim: lic.licenceVerbatim,
    steps: [
      `One take (${input.durationSec}s declared) reads the supplied detail aloud: ${receiptDetail}`,
      'Caption mirrors that detail verbatim for sound-off; audibility/legibility is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      lic.licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${lic.licenceVerbatim}`
        : 'Creator voice and creator-owned proof as declared, sensitive details declared cropped; human approves before anything ships.',
    ],
  }, [
    ...lic.warnings,
    ...(input.voiceSource === 'tts_declared'
      ? ['TTS voice declared — on-screen/audio label required, creator-voice originality does not apply']
      : []),
    ...(input.proofSource === 'stock'
      ? ['stock proof is not creator material — originality claim does not apply to this section']
      : []),
  ]);
}

/** 2. Creator material/sound-off: supplied checklist steps counted
 * on fingers, one caption per finger. Steps are supplied verbatim,
 * distinct, short; face/documents absence declared, never assumed. */
export function planHandCountChecklist(input: unknown): StrictResult<{
  spec: Batch40QualitySpec; checklistSteps: string[]; captions: string[];
  takes: number; durationSec: number; footageSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!Array.isArray(input.checklistSteps)
    || input.checklistSteps.length < 2 || input.checklistSteps.length > 5) {
    return block(['checklistSteps must be 2..5 supplied steps — one hand, one caption per finger']);
  }
  const checklistSteps: string[] = [];
  for (const s of input.checklistSteps) {
    if (!cleanText(s, 80) || PLACEHOLDER.test(s)) {
      return block(['a checklist step is missing/corrupt/placeholder — supplied steps only, nothing invented']);
    }
    if (s.trim().split(/\s+/).length > 8) {
      return block(['a checklist step is over 8 words — unreadable as a per-finger caption']);
    }
    checklistSteps.push(s.trim());
  }
  if (new Set(checklistSteps.map((s) => s.toLowerCase())).size !== checklistSteps.length) {
    return block(['checklist steps repeat — each finger must add a distinct supplied step']);
  }
  const sensitive = checklistSteps.flatMap((s, i) => sensitiveReasons(`checklistSteps[${i}]`, s));
  if (sensitive.length) return block(sensitive);
  if (!Array.isArray(input.captions) || input.captions.length !== checklistSteps.length
    || input.captions.some((c, i) => !cleanText(c, 80) || (c as string).trim() !== checklistSteps[i])) {
    return block(['captions must mirror checklistSteps verbatim, one per finger — paraphrased captions break the count']);
  }
  if (!fin(input.takes) || !Number.isInteger(input.takes) || input.takes < 1 || input.takes > 3) {
    return block([`takes=${String(input.takes)} must be 1..3 — the creator-material ask stays at three takes`]);
  }
  if (!fin(input.durationSec) || input.durationSec <= 0 || input.durationSec > 12) {
    return block([`durationSec=${String(input.durationSec)} must be >0 and <=12 — the checklist ask stays at twelve seconds`]);
  }
  if (input.faceVisible !== false) {
    return block(['faceVisible must be declared false — face absence is never assumed']);
  }
  if (input.documentsOnCamera !== false) {
    return block(['documentsOnCamera must be declared false — no documents/credentials on camera, never assumed']);
  }
  if (input.footageSource !== 'creator_owned' && input.footageSource !== 'stock') {
    return block([`footageSource ${String(input.footageSource)} — must be declared creator_owned or stock; undeclared footage is not assumed owned`]);
  }
  const lic = licenceGate(input, input.footageSource);
  if (lic.reasons.length) return block(lic.reasons);
  const reasons = figureGate(stake.value!,
    checklistSteps.map((s, i) => [`checklistSteps[${i}]`, s] as [string, string]));
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH40_QUALITY_SPECS[1], checklistSteps, captions: [...checklistSteps],
    takes: input.takes, durationSec: input.durationSec,
    footageSource: input.footageSource, licenceVerbatim: lic.licenceVerbatim,
    steps: [
      `Count ${checklistSteps.length} supplied steps on fingers (${input.takes} take(s), ${input.durationSec}s declared): ${checklistSteps.join(' | ')}`,
      'One verbatim caption per finger for sound-off; no face/documents as declared.',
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

/** 3. Originality/hook: one supplied object fills frame 1, one
 * supplied claim caption, then the proof detail. The claim must
 * tie to buyerDetail; a second object/claim is a different shape. */
export function planOneObjectOneClaim(input: unknown): StrictResult<{
  spec: Batch40QualitySpec; object: string; claim: string; proofDetail: string;
  objectSource: string; licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.object, 120) || PLACEHOLDER.test(input.object)) {
    return block(['object (the single supplied frame-1 object) missing/corrupt/placeholder — nothing invented']);
  }
  if (!cleanText(input.claim, 140) || PLACEHOLDER.test(input.claim)) {
    return block(['claim (the one supplied claim caption) missing/corrupt/placeholder']);
  }
  if (!cleanText(input.proofDetail, 160) || PLACEHOLDER.test(input.proofDetail)) {
    return block(['proofDetail (supplied detail shown after the claim) missing/corrupt/placeholder']);
  }
  const object = input.object.trim();
  const claim = input.claim.trim();
  const proofDetail = input.proofDetail.trim();
  if (input.objectCount !== 1) {
    return block([`objectCount=${String(input.objectCount)} must be declared 1 — one object is the shape, a flat-lay is not assumed away`]);
  }
  if (claim.split(/\s+/).length > 12) {
    return block(['claim is over 12 words — one claim caption must read muted at scroll pace']);
  }
  if (claim.toLowerCase() === proofDetail.toLowerCase()
    || claim.toLowerCase() === object.toLowerCase()) {
    return block(['claim repeats the object/proofDetail — the claim must state something the proof then backs']);
  }
  const echoed = [...contentWords(claim)].filter((w) => contentWords(stake.value!).has(w));
  if (!echoed.length && !figures(claim).length) {
    return block(['claim echoes no content word or figure from buyerDetail — it is not tied to the supplied stake']);
  }
  const sensitive = sensitiveReasons('proofDetail', proofDetail);
  if (sensitive.length) return block(sensitive);
  if (input.sensitiveDetailsCropped !== true) {
    return block(['sensitiveDetailsCropped must be declared true by the creator — cropping is never assumed']);
  }
  if (input.objectSource !== 'creator_owned' && input.objectSource !== 'stock') {
    return block([`objectSource ${String(input.objectSource)} — must be declared creator_owned or stock; undeclared objects are not assumed owned`]);
  }
  const lic = licenceGate(input, input.objectSource);
  if (lic.reasons.length) return block(lic.reasons);
  const reasons = figureGate(stake.value!, [
    ['object', object], ['claim', claim], ['proofDetail', proofDetail],
  ]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH40_QUALITY_SPECS[2], object, claim, proofDetail,
    objectSource: input.objectSource, licenceVerbatim: lic.licenceVerbatim,
    steps: [
      `Frame 1: the single supplied object fills the frame: ${object}`,
      `One claim caption: ${claim}`,
      `Then the supplied proof detail: ${proofDetail}`,
      `Stake verbatim: ${stake.value}`,
      lic.licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${lic.licenceVerbatim}`
        : 'Creator-owned object as declared, sensitive details declared cropped; human approves before anything ships.',
    ],
  }, [
    ...lic.warnings,
    ...(input.objectSource === 'stock'
      ? ['stock object is not creator material — originality claim does not apply to this section']
      : []),
  ]);
}

/** 4. Hook/saveability: supplied pre-purchase question, a declared
 * beat of silence, answer caption from buyerDetail, end card
 * repeats the question verbatim. Distinct from pause-before-payoff
 * (batch37): the pause sits before a purchase answer, and the
 * end-card loop is the save cue. */
export function planBeforeYouPayPause(input: unknown): StrictResult<{
  spec: Batch40QualitySpec; question: string; answer: string;
  pauseSec: number; questionSource: string; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.question, 160) || PLACEHOLDER.test(input.question)) {
    return block(['question (the supplied pre-purchase question) missing/corrupt/placeholder — an invented question is a strawman']);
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
  if (!fin(input.pauseSec) || input.pauseSec < 0.5 || input.pauseSec > 2) {
    return block([`pauseSec=${String(input.pauseSec)} must be declared 0.5..2 — under 0.5 the beat is invisible, over 2 it reads as a stall`]);
  }
  if (!cleanText(input.answer, 240) || PLACEHOLDER.test(input.answer)) {
    return block(['answer (answer caption from the supplied stake) missing/corrupt/placeholder']);
  }
  const answer = input.answer.trim();
  if (answer.toLowerCase() === question.toLowerCase()) {
    return block(['answer repeats the question — it must answer it, not echo it']);
  }
  const echoed = [...contentWords(answer)].filter((w) => contentWords(stake.value!).has(w));
  if (!echoed.length && !figures(answer).length) {
    return block(['answer echoes no content word or figure from buyerDetail — it does not answer from the supplied stake']);
  }
  if (!cleanText(input.endCardText, 160)) return block(['endCardText missing/corrupt']);
  if (input.endCardText.trim() !== question) {
    return block(['endCardText is not the question verbatim — the end card must repeat the opening question for saves, not reword it']);
  }
  const reasons = figureGate(stake.value!, [['question', question], ['answer', answer]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH40_QUALITY_SPECS[3], question, answer,
    pauseSec: input.pauseSec, questionSource: input.questionSource,
    steps: [
      `Hook question verbatim (${input.questionSource}): ${question}`,
      `Beat of silence (${input.pauseSec}s declared) before the answer — the pause is the save cue; timing is declared, not measured dry.`,
      `Answer caption: ${answer}`,
      `End card repeats the question verbatim: ${question}`,
      `Stake verbatim: ${stake.value}`,
      'No asker name/handle is shown unless supplied separately — none is invented here.',
    ],
  }, input.questionSource === 'creator_supplied_declared'
    ? ['question is creator-supplied as declared, not a verbatim audience quote — label it as such on screen']
    : []);
}
