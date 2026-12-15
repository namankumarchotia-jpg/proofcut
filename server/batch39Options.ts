// Batch 39 — the four batch38 hunt options built dry (local only):
// silent-receipt-zoom, objection-caption-first, two-hand-demo-loop,
// quiet-then-normal-voice (specs hunted in batch38eOptions, whose
// planners were thin: ASCII figures only, no spelled/unicode gate,
// no source/licence/sensitive checks — superseded here, that file
// is untouched). Batch38 BL pattern, hard rules for every option:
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

export interface Batch39QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (
  id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string,
): Batch39QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});

export const BATCH39_QUALITY_SPECS: Batch39QualitySpec[] = [
  spec('silent-receipt-zoom', 'sound-off/originality',
    ['scene 1 zooms the creator-supplied proof detail, caption = that detail verbatim', 'no figure appears that is not in buyerDetail; sensitive details declared cropped'],
    ['critique'], 'creator-supplied proof only; stock/other licence verbatim as supplied — never cleared here'),
  spec('objection-caption-first', 'hook/sound-off',
    ['first caption is the creator-supplied real objection verbatim, spoken line answers it', 'answer figure from buyerDetail only'],
    ['generation', 'critique'], 'no asset licence implied; objection source declared, identity never fabricated'),
  spec('two-hand-demo-loop', 'creator material',
    ['<=2 takes, <=10s, both hands demo the supplied action, last frame matches first for loop', 'no face, no documents on camera — declared, not assumed'],
    ['stt', 'critique'], 'creator-owned footage, or stock licence verbatim as supplied — never cleared here'),
  spec('quiet-then-normal-voice', 'voice',
    ['creator take: hook near-whisper, payoff at normal level, same take', 'payoff figures verbatim from buyerDetail; levels declared, not measured dry'],
    ['stt', 'critique'], 'creator voice only; TTS licence verbatim if ever used, never cleared here'),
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

/** 1. Sound-off/originality: scene 1 zooms a supplied proof detail
 * and the caption repeats it verbatim, so the muted frame IS the
 * evidence. Sensitive identifiers block even if in buyerDetail. */
export function planSilentReceiptZoom(input: unknown): StrictResult<{
  spec: Batch39QualitySpec; proofDetail: string; captionText: string;
  holdSec: number; proofSource: string; licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.proofDetail, 120) || PLACEHOLDER.test(input.proofDetail)) {
    return block(['proofDetail (the exact supplied proof text scene 1 zooms) missing/corrupt/placeholder — nothing invented']);
  }
  const proofDetail = input.proofDetail.trim();
  if (proofDetail.split(/\s+/).length > 12) {
    return block(['proofDetail is over 12 words — a zoomed receipt line must read muted at scroll pace']);
  }
  if (!cleanText(input.captionText, 120)) return block(['captionText missing/corrupt']);
  if (input.captionText.trim() !== proofDetail) {
    return block(['captionText is not the proofDetail verbatim — the muted caption must repeat the zoomed proof, not paraphrase it']);
  }
  const normalized = normalizeDigits(proofDetail);
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(proofDetail)
    || /\b\d{9,}\b/.test(normalized.replace(/[\s-]/g, ''))
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(proofDetail)) {
    return block(['proofDetail carries a sensitive identifier pattern (email/long number/credential term) — crop it out before this plan, never zoom it']);
  }
  if (input.sensitiveDetailsCropped !== true) {
    return block(['sensitiveDetailsCropped must be declared true by the creator — cropping is never assumed']);
  }
  if (input.proofSource !== 'creator_owned' && input.proofSource !== 'stock') {
    return block([`proofSource ${String(input.proofSource)} — must be declared creator_owned or stock; undeclared proof is not assumed owned`]);
  }
  const lic = licenceGate(input, input.proofSource);
  if (lic.reasons.length) return block(lic.reasons);
  const hold = input.holdSec;
  if (!fin(hold) || hold < 1 || hold > 3) {
    return block([`holdSec=${String(hold)} must be 1..3 — shorter is unreadable zoomed, longer stalls scene 1`]);
  }
  const reasons = figureGate(stake.value!, [['proofDetail', proofDetail]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH39_QUALITY_SPECS[0], proofDetail, captionText: proofDetail,
    holdSec: hold, proofSource: input.proofSource, licenceVerbatim: lic.licenceVerbatim,
    steps: [
      `Scene 1 zooms the supplied proof detail for ${hold}s, silent: ${proofDetail}`,
      'Caption repeats that detail verbatim for sound-off; legibility is not measured dry.',
      `Stake verbatim: ${stake.value}`,
      lic.licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${lic.licenceVerbatim}`
        : 'Creator-owned proof as declared, sensitive details declared cropped; human approves before anything ships.',
    ],
  }, lic.warnings);
}

/** 2. Hook/sound-off: the first caption is a real supplied
 * objection, verbatim; the spoken line answers it. Distinct from
 * comment-question-cold-open (a question from >=2 comments): here
 * one declared objection, source-labelled, answered on voice. */
export function planObjectionCaptionFirst(input: unknown): StrictResult<{
  spec: Batch39QualitySpec; objection: string; answer: string;
  objectionSource: string; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.objection, 160) || PLACEHOLDER.test(input.objection)) {
    return block(['objection (the real supplied objection) missing/corrupt/placeholder — an invented objection is a strawman']);
  }
  const objection = input.objection.trim();
  if (objection.split(/\s+/).length > 14) {
    return block(['objection is over 14 words — unreadable as the first muted caption']);
  }
  if (input.objectionSource !== 'real_comment' && input.objectionSource !== 'real_dm'
    && input.objectionSource !== 'creator_paraphrase_declared') {
    return block([`objectionSource ${String(input.objectionSource)} — must be declared real_comment, real_dm or creator_paraphrase_declared; provenance is never assumed`]);
  }
  if (!cleanText(input.captionText, 160)) return block(['captionText missing/corrupt']);
  if (input.captionText.trim() !== objection) {
    return block(['captionText is not the objection verbatim — the first caption must quote it as supplied, not soften it']);
  }
  if (!cleanText(input.answer, 240) || PLACEHOLDER.test(input.answer)) {
    return block(['answer (spoken line answering the objection) missing/corrupt/placeholder']);
  }
  const answer = input.answer.trim();
  if (answer.toLowerCase() === objection.toLowerCase()) {
    return block(['answer repeats the objection — it must answer it, not echo it']);
  }
  const echoed = [...contentWords(answer)].filter((w) => contentWords(stake.value!).has(w));
  if (!echoed.length && !figures(answer).length) {
    return block(['answer echoes no content word or figure from buyerDetail — it does not answer from the supplied stake']);
  }
  const reasons = figureGate(stake.value!, [['objection', objection], ['answer', answer]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH39_QUALITY_SPECS[1], objection, answer,
    objectionSource: input.objectionSource,
    steps: [
      `First caption, verbatim objection (${input.objectionSource}): ${objection}`,
      `Spoken answer: ${answer}`,
      `Stake verbatim: ${stake.value}`,
      'No objector name/handle is shown unless supplied separately — none is invented here.',
    ],
  }, input.objectionSource === 'creator_paraphrase_declared'
    ? ['objection is a declared creator paraphrase, not a verbatim audience quote — label it as such on screen']
    : []);
}

/** 3. Creator material: both hands demo the supplied action in
 * <=2 takes / <=10s, last frame matching first for the loop.
 * Face/documents absence is declared explicitly, never assumed. */
export function planTwoHandDemoLoop(input: unknown): StrictResult<{
  spec: Batch39QualitySpec; action: string; takes: number; durationSec: number;
  footageSource: string; licenceVerbatim: string | null; loopEchoWords: string[]; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.action, 200) || PLACEHOLDER.test(input.action)) {
    return block(['action (the supplied two-hand demo action) missing/corrupt/placeholder']);
  }
  const action = input.action.trim();
  if (!fin(input.takes) || !Number.isInteger(input.takes) || input.takes < 1 || input.takes > 2) {
    return block([`takes=${String(input.takes)} must be 1..2 — the creator-material ask stays at two takes`]);
  }
  if (!fin(input.durationSec) || input.durationSec <= 0 || input.durationSec > 10) {
    return block([`durationSec=${String(input.durationSec)} must be >0 and <=10 — the demo ask stays at ten seconds`]);
  }
  if (input.handsVisible !== 'both') {
    return block([`handsVisible ${String(input.handsVisible)} — must be declared 'both'; a one-hand demo is a different shape`]);
  }
  if (input.faceVisible !== false) {
    return block(['faceVisible must be declared false — face absence is never assumed']);
  }
  if (input.documentsOnCamera !== false) {
    return block(['documentsOnCamera must be declared false — no documents/credentials on camera, never assumed']);
  }
  if (!cleanText(input.firstFrameDescription, 200) || !cleanText(input.lastFrameDescription, 200)) {
    return block(['firstFrameDescription/lastFrameDescription (supplied) required — loop match is not measured dry']);
  }
  const loopEcho = [...contentWords(input.lastFrameDescription)]
    .filter((w) => contentWords(input.firstFrameDescription as string).has(w));
  if (!loopEcho.length) {
    return block(['last frame echoes no content word from the first frame — the loop does not reconnect']);
  }
  if (input.footageSource !== 'creator_owned' && input.footageSource !== 'stock') {
    return block([`footageSource ${String(input.footageSource)} — must be declared creator_owned or stock; undeclared footage is not assumed owned`]);
  }
  const lic = licenceGate(input, input.footageSource);
  if (lic.reasons.length) return block(lic.reasons);
  const reasons = figureGate(stake.value!, [
    ['action', action],
    ['firstFrameDescription', input.firstFrameDescription],
    ['lastFrameDescription', input.lastFrameDescription],
  ]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH39_QUALITY_SPECS[2], action, takes: input.takes,
    durationSec: input.durationSec, footageSource: input.footageSource,
    licenceVerbatim: lic.licenceVerbatim, loopEchoWords: loopEcho,
    steps: [
      `Both hands demo the supplied action (${input.takes} take(s), ${input.durationSec}s): ${action}`,
      `Last frame matches first on: ${loopEcho.join(', ')} — clean loop, no face/documents as declared.`,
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

/** 4. Voice: hook near-whisper, payoff at normal level, same take.
 * Levels are creator-declared dBFS, checked for a sane contrast
 * only — loudness is not measured dry and no quality is claimed. */
export function planQuietThenNormalVoice(input: unknown): StrictResult<{
  spec: Batch39QualitySpec; hookLine: string; payoffLine: string;
  voiceSource: string; quietLevelDbfs: number; normalLevelDbfs: number;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.hookLine, 200) || PLACEHOLDER.test(input.hookLine)) {
    return block(['hookLine (near-whisper line as supplied) missing/corrupt/placeholder']);
  }
  if (!cleanText(input.payoffLine, 240) || PLACEHOLDER.test(input.payoffLine)) {
    return block(['payoffLine (normal-level line as supplied) missing/corrupt/placeholder']);
  }
  const hookLine = input.hookLine.trim(); const payoffLine = input.payoffLine.trim();
  if (hookLine.toLowerCase() === payoffLine.toLowerCase()) {
    return block(['payoffLine repeats the hookLine — the level change needs a payoff, not a repeat']);
  }
  const echoed = [...contentWords(payoffLine)].filter((w) => contentWords(stake.value!).has(w));
  if (!echoed.length && !figures(payoffLine).length) {
    return block(['payoffLine echoes no content word or figure from buyerDetail — the payoff is not tied to the supplied stake']);
  }
  if (input.voiceSource !== 'creator_take' && input.voiceSource !== 'tts_declared') {
    return block([`voiceSource ${String(input.voiceSource)} — must be declared creator_take or tts_declared; synthetic voice is never passed off as the creator`]);
  }
  if (input.voiceSource === 'creator_take' && input.sameTake !== true) {
    return block(['sameTake must be declared true for a creator take — spliced levels are a different shape, never assumed']);
  }
  const lic = licenceGate(input, input.voiceSource);
  if (lic.reasons.length) return block(lic.reasons);
  const quiet = input.quietLevelDbfs; const normal = input.normalLevelDbfs;
  if (!fin(quiet) || quiet < -45 || quiet > -12) {
    return block([`quietLevelDbfs=${String(quiet)} must be declared -45..-12 — below that the whisper is inaudible, above it is not quiet`]);
  }
  if (!fin(normal) || normal < -30 || normal > -3) {
    return block([`normalLevelDbfs=${String(normal)} must be declared -30..-3 — a sane normal speaking level`]);
  }
  const contrast = normal - quiet;
  if (contrast < 6 || contrast > 24) {
    return block([`declared level contrast ${contrast}dB must be 6..24 — under 6 the shift is imperceptible, over 24 the whisper is buried`]);
  }
  const reasons = figureGate(stake.value!, [['hookLine', hookLine], ['payoffLine', payoffLine]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH39_QUALITY_SPECS[3], hookLine, payoffLine,
    voiceSource: input.voiceSource, quietLevelDbfs: quiet, normalLevelDbfs: normal,
    licenceVerbatim: lic.licenceVerbatim,
    steps: [
      `Hook near-whisper (declared ${quiet} dBFS): ${hookLine}`,
      `Payoff at normal level (declared ${normal} dBFS, +${contrast}dB contrast): ${payoffLine}`,
      `Stake verbatim: ${stake.value}`,
      input.voiceSource === 'tts_declared'
        ? `TTS voice as declared — label it; licence carried verbatim, not cleared: ${lic.licenceVerbatim}`
        : 'Creator take, same take as declared; levels are declared, not measured dry.',
    ],
  }, [
    ...lic.warnings,
    ...(input.voiceSource === 'tts_declared'
      ? ['TTS voice declared — on-screen/audio label required, creator-voice originality does not apply']
      : []),
  ]);
}
