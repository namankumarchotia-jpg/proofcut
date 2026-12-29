// Batch 42 — the four batch41 hunt options built dry (local only):
// ledger-page-turn-proof, queue-token-number-call,
// repair-bench-before-after-hands, menu-board-point-and-read
// (specs hunted in batch41HuntOptions, whose planners were thin:
// Devanagari/Odia-only figures, no source/licence/sensitive/
// verbatim/takes checks — superseded here, that file is untouched).
// Batch41 pattern, hard rules for every option:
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

export interface Batch42QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (
  id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string,
): Batch42QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});

export const BATCH42_QUALITY_SPECS: Batch42QualitySpec[] = [
  spec('ledger-page-turn-proof', 'originality/saveability',
    ['creator turns one supplied ledger/notebook page, finger lands on the supplied line verbatim', 'no customer names/account figures on camera — declared, figures from buyerDetail only; <=2 takes, <=10s'],
    ['critique'], 'creator-owned ledger/page, or stock licence verbatim as supplied — never cleared here'),
  spec('queue-token-number-call', 'hook/creator material',
    ['creator holds the supplied queue/token card, hook asks the supplied question, card flips to the supplied number', '<=2 takes, <=10s, number from buyerDetail only'],
    ['critique'], 'creator-owned card, or stock licence verbatim as supplied — never cleared here'),
  spec('repair-bench-before-after-hands', 'sound-off/originality',
    ['hands-only before state of the supplied item, one supplied repair step, after state held to camera', 'no face/documents declared; result caption supplied verbatim; <=2 takes, <=10s'],
    ['critique'], 'creator-owned item/bench footage, or stock licence verbatim as supplied — never cleared here'),
  spec('menu-board-point-and-read', 'creator material/hook',
    ['creator points at one supplied menu/board line and reads the supplied caption aloud', 'board figure from buyerDetail only, other board text declared non-sensitive; <=2 takes, <=10s'],
    ['stt', 'critique'], 'creator-owned board, or stock licence verbatim as supplied — never cleared here'),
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

/** 1. Originality/saveability: page turns, finger lands on the
 * supplied ledger line verbatim; caption mirrors it for sound-off.
 * Other page content (customer names, account figures) absence is
 * declared, never assumed. */
export function planLedgerPageTurnProof(input: unknown): StrictResult<{
  spec: Batch42QualitySpec; ledgerLine: string; captionText: string;
  takes: number; durationSec: number; ledgerSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.ledgerLine, 160) || PLACEHOLDER.test(input.ledgerLine)) {
    return block(['ledgerLine (the exact supplied line the finger lands on) missing/corrupt/placeholder — nothing invented']);
  }
  const ledgerLine = input.ledgerLine.trim();
  if (ledgerLine.split(/\s+/).length > 12) {
    return block(['ledgerLine is over 12 words — unreadable as the muted caption on the page-turn beat']);
  }
  if (!cleanText(input.captionText, 160)) return block(['captionText missing/corrupt']);
  if (input.captionText.trim() !== ledgerLine) {
    return block(['captionText is not the ledgerLine verbatim — the caption must mirror the supplied line, not paraphrase it']);
  }
  const sensitive = sensitiveReasons('ledgerLine', ledgerLine);
  if (sensitive.length) return block(sensitive);
  const echo = echoGate('ledgerLine', ledgerLine, stake.value!);
  if (echo.length) return block(echo);
  if (input.customerNamesVisible !== false) {
    return block(['customerNamesVisible must be declared false — no customer names on the page/camera, never assumed']);
  }
  if (input.otherAccountFiguresVisible !== false) {
    return block(['otherAccountFiguresVisible must be declared false — no other account figures on camera beyond the supplied line, never assumed']);
  }
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'ledgerSource', 'ledger');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['ledgerLine', ledgerLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH42_QUALITY_SPECS[0], ledgerLine, captionText: ledgerLine,
    takes: input.takes as number, durationSec: input.durationSec as number,
    ledgerSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Page turns (${input.takes} take(s), ${input.durationSec}s declared), finger lands on the supplied line verbatim: ${ledgerLine}`,
      'Caption mirrors the supplied line verbatim for sound-off; handwriting legibility is not measured dry.',
      'No customer names/other account figures on camera, as declared.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned ledger/page as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 2. Hook/creator material: token card held up, supplied question
 * hooks, card flips to the supplied number. The card must carry a
 * figure from buyerDetail — a number call with no number is empty.
 * Caption mirrors the card verbatim. */
export function planQueueTokenNumberCall(input: unknown): StrictResult<{
  spec: Batch42QualitySpec; question: string; tokenCard: string;
  captionText: string; questionSource: string; tokenSource: string;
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
  if (!cleanText(input.tokenCard, 120) || PLACEHOLDER.test(input.tokenCard)) {
    return block(['tokenCard (the exact supplied card text revealed) missing/corrupt/placeholder — nothing invented']);
  }
  const tokenCard = input.tokenCard.trim();
  if (!figures(tokenCard).length) {
    return block(['tokenCard carries no figure — the number call would reveal nothing the question promised']);
  }
  if (tokenCard.toLowerCase() === question.toLowerCase()) {
    return block(['tokenCard repeats the question — the flip must answer it, not echo it']);
  }
  if (!cleanText(input.captionText, 120)) return block(['captionText missing/corrupt']);
  if (input.captionText.trim() !== tokenCard) {
    return block(['captionText is not the tokenCard verbatim — the caption must mirror the revealed card, not paraphrase it']);
  }
  const sensitive = [
    ...sensitiveReasons('question', question),
    ...sensitiveReasons('tokenCard', tokenCard),
  ];
  if (sensitive.length) return block(sensitive);
  if (input.sensitiveDetailsCropped !== true) {
    return block(['sensitiveDetailsCropped must be declared true by the creator — cropping is never assumed']);
  }
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'tokenSource', 'token card');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['question', question], ['tokenCard', tokenCard]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH42_QUALITY_SPECS[1], question, tokenCard, captionText: tokenCard,
    questionSource: input.questionSource, tokenSource: src.source,
    takes: input.takes as number, durationSec: input.durationSec as number,
    licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Token card held to camera; hook question verbatim (${input.questionSource}): ${question}`,
      `Card flips (${input.takes} take(s), ${input.durationSec}s declared), supplied token verbatim: ${tokenCard}`,
      'Caption mirrors the revealed card verbatim for sound-off; legibility is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned card as declared, sensitive details declared cropped; human approves before anything ships.',
    ],
  }, [
    ...src.warnings,
    ...(input.questionSource === 'creator_supplied_declared'
      ? ['question is creator-supplied as declared, not a verbatim audience quote — label it as such on screen']
      : []),
  ]);
}

/** 3. Sound-off/originality: hands-only before state, one supplied
 * repair step, after state held to camera; caption mirrors the
 * supplied result verbatim. Face/documents absence declared. */
export function planRepairBenchBeforeAfterHands(input: unknown): StrictResult<{
  spec: Batch42QualitySpec; repairStep: string; resultCaption: string;
  captionText: string; takes: number; durationSec: number;
  footageSource: string; licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.repairStep, 160) || PLACEHOLDER.test(input.repairStep)) {
    return block(['repairStep (the one supplied repair step) missing/corrupt/placeholder — nothing invented']);
  }
  const repairStep = input.repairStep.trim();
  if (repairStep.split(/\s+/).length > 12) {
    return block(['repairStep is over 12 words — one step must read muted in a single beat']);
  }
  if (input.stepCount !== 1) {
    return block([`stepCount=${String(input.stepCount)} must be declared 1 — one repair step is the shape, a full repair routine is not assumed away`]);
  }
  if (!cleanText(input.resultCaption, 160) || PLACEHOLDER.test(input.resultCaption)) {
    return block(['resultCaption (the supplied after-state caption) missing/corrupt/placeholder']);
  }
  const resultCaption = input.resultCaption.trim();
  if (resultCaption.split(/\s+/).length > 12) {
    return block(['resultCaption is over 12 words — unreadable as the muted after-state caption']);
  }
  if (resultCaption.toLowerCase() === repairStep.toLowerCase()) {
    return block(['resultCaption repeats the repair step — the after state must show the result, not echo the step']);
  }
  if (!cleanText(input.captionText, 160)) return block(['captionText missing/corrupt']);
  if (input.captionText.trim() !== resultCaption) {
    return block(['captionText is not the resultCaption verbatim — the caption must mirror the supplied result, not paraphrase it']);
  }
  const sensitive = [
    ...sensitiveReasons('repairStep', repairStep),
    ...sensitiveReasons('resultCaption', resultCaption),
  ];
  if (sensitive.length) return block(sensitive);
  const echo = echoGate('resultCaption', resultCaption, stake.value!);
  if (echo.length) return block(echo);
  if (input.handsOnlyDeclared !== true) {
    return block(['handsOnlyDeclared must be declared true by the creator — hands-only framing is declared, never assumed']);
  }
  if (input.faceVisible !== false) {
    return block(['faceVisible must be declared false — face absence is never assumed']);
  }
  if (input.documentsOnCamera !== false) {
    return block(['documentsOnCamera must be declared false — no documents/credentials on camera, never assumed']);
  }
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'footageSource', 'footage');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['repairStep', repairStep], ['resultCaption', resultCaption]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH42_QUALITY_SPECS[2], repairStep, resultCaption,
    captionText: resultCaption,
    takes: input.takes as number, durationSec: input.durationSec as number,
    footageSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Hands-only before state, then the supplied repair step: ${repairStep}`,
      `After state held to camera (${input.takes} take(s), ${input.durationSec}s declared); caption verbatim: ${resultCaption}`,
      'No face/documents on camera, as declared; repair quality is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned item/bench footage as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}

/** 4. Creator material/hook: creator points at one supplied board
 * line and reads the supplied caption aloud. Other board text
 * non-sensitive is declared, never assumed; the spoken caption is
 * supplied verbatim, never generated. */
export function planMenuBoardPointAndRead(input: unknown): StrictResult<{
  spec: Batch42QualitySpec; boardLine: string; captionText: string;
  takes: number; durationSec: number; boardSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.boardLine, 160) || PLACEHOLDER.test(input.boardLine)) {
    return block(['boardLine (the exact supplied board line pointed at) missing/corrupt/placeholder — nothing invented']);
  }
  const boardLine = input.boardLine.trim();
  if (boardLine.split(/\s+/).length > 12) {
    return block(['boardLine is over 12 words — unreadable as the pointed-at muted line']);
  }
  if (!cleanText(input.captionText, 240) || PLACEHOLDER.test(input.captionText)) {
    return block(['captionText (the supplied caption read aloud) missing/corrupt/placeholder — spoken copy is never generated here']);
  }
  const captionText = input.captionText.trim();
  if (captionText.split(/\s+/).length > 16) {
    return block(['captionText is over 16 words — not readable aloud in one point-and-read beat']);
  }
  const sensitive = [
    ...sensitiveReasons('boardLine', boardLine),
    ...sensitiveReasons('captionText', captionText),
  ];
  if (sensitive.length) return block(sensitive);
  const echo = echoGate('captionText', captionText, stake.value!);
  if (echo.length) return block(echo);
  if (input.otherBoardTextNonSensitiveDeclared !== true) {
    return block(['otherBoardTextNonSensitiveDeclared must be declared true by the creator — other board text is declared non-sensitive, never assumed']);
  }
  const takes = takesGate(input); if (takes.length) return block(takes);
  const src = sourceGate(input, 'boardSource', 'board');
  if (src.reasons.length) return block(src.reasons);
  const reasons = figureGate(stake.value!, [['boardLine', boardLine], ['captionText', captionText]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH42_QUALITY_SPECS[3], boardLine, captionText,
    takes: input.takes as number, durationSec: input.durationSec as number,
    boardSource: src.source, licenceVerbatim: src.licenceVerbatim,
    steps: [
      `Creator points at the supplied board line verbatim: ${boardLine}`,
      `Reads the supplied caption aloud (${input.takes} take(s), ${input.durationSec}s declared): ${captionText}`,
      'Other board text declared non-sensitive by the creator; board legibility is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      src.licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${src.licenceVerbatim}`
        : 'Creator-owned board as declared; human approves before anything ships.',
    ],
  }, src.warnings);
}
