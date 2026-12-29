// Batch 38 worker D — five NEW dry quality options (local only).
// Distinct from prior shapes (receipt-first-hook, mistake-replay,
// supplied-question, home-language, before-after-desk,
// counterfactual-swap, hook-objection, hands-only, caption-echo,
// pause-payoff, batch35/36 five): these add comment-sourced cold
// open, two-figure tension, silent poster frame, dual-track
// captions, and end-card loop-back. Hard rules for every option:
//   - dry plan only: providerCalls 0, publishes false,
//     approvalEffect 'none_advisory_only', human approval gate on;
//   - stake = creator-supplied buyerDetail ONLY — a generated hook
//     is never accepted as the stake, and any figure named (digits
//     in any script, or spelled) must appear in that buyerDetail
//     (invented figures block);
//   - corrupt/placeholder/invisible input blocks fail-closed;
//   - licence text is carried verbatim, never cleared; no
//     score/price/translation quality is claimed.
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
const posInt = (v: unknown, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v) && v >= 1 && v <= max;

// Digit scripts normalised before figure extraction so a figure
// cannot bypass the buyerDetail gate by changing script.
const DIGIT_SCRIPTS: Record<string, string> = {};
'०१२३४५६७८९٠١٢٣٤٥٦٧٨٩০১২৩৪৫৬৭৮৯'.split('').forEach((ch, i) => { DIGIT_SCRIPTS[ch] = String(i % 10); });
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGIT_SCRIPTS[ch] ?? ch);
const figures = (s: string) =>
  [...normalizeDigits(s).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million|billion|percent|half|double|triple)\b/gi;
const contentWords = (s: string) =>
  new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
    .filter((w) => w.length >= 4));

export interface Batch38QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (
  id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string,
): Batch38QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});

export const BATCH38_QUALITY_SPECS: Batch38QualitySpec[] = [
  spec('comment-question-cold-open', 'hook',
    ['cold open quotes ONE of >=2 creator-supplied real comments verbatim', 'no commenter/handle invented; answer withheld to scene 3+'],
    ['critique'], 'comment text supplied by creator; identity never fabricated, no asset licence implied'),
  spec('two-number-tension-hook', 'hook',
    ['hook line carries BOTH distinct figures from buyerDetail', 'tension is the supplied pair only; no derived difference claimed'],
    ['generation', 'critique'], 'no asset licence implied'),
  spec('silent-first-frame-poster', 'sound-off',
    ['muted frame 1 reads as a poster: <=5-word caption echoing the stake', 'frame source declared; stock licence carried verbatim, never cleared'],
    ['vision', 'critique'], 'creator frame, or stock licence verbatim as supplied — never cleared here'),
  spec('local-language-caption-dual-track', 'sound-off + originality',
    ['every scene carries supplied primary + local-language captions', 'figure parity across both tracks and buyerDetail; translation source declared'],
    ['critique'], 'creator-supplied caption text only; no translation licence/quality claimed'),
  spec('end-card-loop-back', 'hook (loop) + sound-off',
    ['end card echoes a content word from the opening caption', 'hold 0.8-2.0s so the loop re-reads as the hook, figures from buyerDetail only'],
    ['critique'], 'no asset licence implied; end-card art licence verbatim if supplied'),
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
  if (/\[.*\]|placeholder|lorem|todo/i.test(stake)) {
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

/** 1. Hook: cold open on a real supplied comment, quoted verbatim.
 * Distinct from supplied-question (one paraphrase-risk question):
 * the creator supplies >=2 real comments and picks one by index;
 * the plan quotes that exact text and invents no commenter. */
export function planCommentQuestionColdOpen(input: unknown): StrictResult<{
  spec: Batch38QualitySpec; quotedComment: string; answerScene: number; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!Array.isArray(input.suppliedComments)
    || input.suppliedComments.length < 2 || input.suppliedComments.length > 20) {
    return block(['suppliedComments must be 2..20 real comments the creator received — a lone or invented comment is not a cold open']);
  }
  const comments: string[] = [];
  for (const [i, raw] of input.suppliedComments.entries()) {
    if (!cleanText(raw, 200)) return block([`supplied comment ${i + 1} missing/corrupt/invisible`]);
    if (/\[.*\]|placeholder|lorem|todo/i.test(raw)) {
      return block([`supplied comment ${i + 1} is a placeholder — withheld`]);
    }
    comments.push(raw.trim());
  }
  if (new Set(comments.map((c) => c.toLowerCase())).size !== comments.length) {
    return block(['supplied comments contain duplicates — the same comment pasted twice is not audience evidence']);
  }
  if (!posInt(input.chosenIndex, comments.length)) {
    return block([`chosenIndex must be 1..${comments.length} — the creator picks which real comment opens, the planner never writes one`]);
  }
  const quoted = comments[input.chosenIndex - 1];
  if (!quoted.endsWith('?')) {
    return block(['chosen comment does not end in ? — a cold-open question must be a real question as supplied, not re-punctuated']);
  }
  const reasons = figureGate(stake.value!, [['quoted comment', quoted]]);
  if (reasons.length) return block(reasons);
  if (!posInt(input.answerScene, 12) || input.answerScene < 3) {
    return block(['answerScene must be >=3 — answering in scene 1-2 kills the open loop']);
  }
  return pass({
    spec: BATCH38_QUALITY_SPECS[0], quotedComment: quoted, answerScene: input.answerScene,
    steps: [
      `Frame 1 quotes the supplied comment verbatim: ${quoted}`,
      'Show no commenter name/handle unless the creator supplied it separately — none is invented here.',
      `Withhold the answer to scene ${input.answerScene}; stake verbatim: ${stake.value}`,
      'Human approves before anything ships; nothing auto-publishes.',
    ],
  });
}

/** 2. Hook: tension from the two distinct figures already in
 * buyerDetail. No difference/ratio is computed or claimed — a
 * derived figure would be a new claim, not a supplied one. */
export function planTwoNumberTensionHook(input: unknown): StrictResult<{
  spec: Batch38QualitySpec; hookLine: string; figures: [string, string]; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  const stakeFigs = [...new Set(figures(stake.value!))];
  if (stakeFigs.length < 2) {
    return block(['buyerDetail carries fewer than two distinct figures — two-number tension is not invented to fill it']);
  }
  if (!cleanText(input.hookLine, 160)) return block(['hookLine missing/corrupt']);
  const reasons = figureGate(stake.value!, [['hookLine', input.hookLine]]);
  if (reasons.length) return block(reasons);
  const hookFigs = [...new Set(figures(input.hookLine))];
  if (hookFigs.length !== 2) {
    return block([`hookLine carries ${hookFigs.length} distinct figure(s) — exactly the two supplied figures must both appear, no more, no fewer`]);
  }
  return pass({
    spec: BATCH38_QUALITY_SPECS[1], hookLine: input.hookLine.trim(),
    figures: [hookFigs[0], hookFigs[1]],
    steps: [
      `Open on both supplied figures together: ${input.hookLine.trim()}`,
      `Stake verbatim: ${stake.value}`,
      'Claim no computed difference, ratio or saving — only the supplied pair is stated.',
    ],
  });
}

/** 3. Sound-off: frame 1 must work muted as a poster. The frame
 * description is creator-supplied (nothing is vision-measured dry);
 * a stock frame needs its licence verbatim, carried, never cleared. */
export function planSilentFirstFramePoster(input: unknown): StrictResult<{
  spec: Batch38QualitySpec; posterCaption: string; frameSource: string;
  licenceVerbatim: string | null; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.frameDescription, 240)) {
    return block(['frameDescription (what frame 1 actually shows, supplied) is required — poster quality is not measured dry']);
  }
  if (!cleanText(input.posterCaption, 60)) return block(['posterCaption missing/corrupt']);
  const caption = input.posterCaption.trim();
  if (caption.split(/\s+/).length > 5) {
    return block(['posterCaption is over 5 words — unreadable as a muted first frame at scroll pace']);
  }
  const echoed = [...contentWords(caption)].filter((w) => contentWords(stake.value!).has(w));
  if (!echoed.length && !figures(caption).length) {
    return block(['posterCaption echoes no content word or figure from buyerDetail — the muted poster does not state the stake']);
  }
  if (input.frameSource !== 'creator_owned' && input.frameSource !== 'stock') {
    return block([`frameSource ${String(input.frameSource)} — must be declared creator_owned or stock; undeclared frames are not assumed owned`]);
  }
  let licenceVerbatim: string | null = null;
  if (input.licenceNote !== undefined) {
    if (!cleanText(input.licenceNote, 300)) return block(['licenceNote corrupt/invisible — carried verbatim or not at all']);
    licenceVerbatim = input.licenceNote.trim();
  }
  if (input.frameSource === 'stock' && !licenceVerbatim) {
    return block(['stock frame with no licenceNote — rights unknown, never cleared by silence']);
  }
  const reasons = figureGate(stake.value!, [['posterCaption', caption], ['frameDescription', input.frameDescription]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH38_QUALITY_SPECS[2], posterCaption: caption,
    frameSource: input.frameSource, licenceVerbatim,
    steps: [
      `Frame 1 (muted poster): ${input.frameDescription.trim()}`,
      `Poster caption, readable sound-off: ${caption}`,
      licenceVerbatim
        ? `Licence carried verbatim, not cleared: ${licenceVerbatim}`
        : 'Creator-owned frame as declared; human approves before anything ships.',
    ],
  }, licenceVerbatim && /no commercial|all rights reserved|editorial only/i.test(licenceVerbatim)
    ? ['licence text is restrictive as supplied — carried verbatim, commercial use is NOT cleared']
    : []);
}

/** 4. Sound-off/originality: dual caption tracks, both supplied.
 * Distinct from home-language-hook (one hook line): every scene
 * carries both tracks, figures must match across tracks and
 * buyerDetail, and machine translation must be declared as such. */
export function planLocalLanguageCaptionDualTrack(input: unknown): StrictResult<{
  spec: Batch38QualitySpec; languageTag: string;
  scenes: Array<{ scene: number; primary: string; local: string }>; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.languageTag, 35) || !/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(input.languageTag.trim())) {
    return block([`languageTag ${String(input.languageTag)} must be a plain BCP-47-style tag (e.g. or, hi, or-IN) — the local track is named, not guessed`]);
  }
  if (input.translationSource !== 'creator_supplied' && input.translationSource !== 'machine_declared') {
    return block([`translationSource ${String(input.translationSource)} — must be declared creator_supplied or machine_declared; unlabelled translation never ships as the creator's words`]);
  }
  if (!Array.isArray(input.pairs) || input.pairs.length < 3 || input.pairs.length > 12) {
    return block(['pairs must be 3..12 supplied {primary, local} caption lines — the real track, not a sample']);
  }
  const reasons: string[] = [];
  const scenes = input.pairs.map((raw, i) => {
    if (!isRec(raw) || !cleanText(raw.primary, 90) || !cleanText(raw.local, 90)) {
      reasons.push(`pair ${i + 1} primary/local caption missing or corrupt`);
      return { scene: i + 1, primary: '', local: '' };
    }
    const primary = raw.primary.trim(); const local = raw.local.trim();
    if (primary.toLowerCase() === local.toLowerCase()) {
      reasons.push(`pair ${i + 1} local caption is identical to primary — a copied track is not a dual track`);
    }
    for (const [label, text] of [['primary', primary], ['local', local]] as const) {
      if (text.split(/\s+/).length > 7) {
        reasons.push(`${label} caption ${i + 1} is over 7 words — unreadable muted at scene pace`);
      }
    }
    const pf = figures(primary).sort().join(','); const lf = figures(local).sort().join(',');
    if (pf !== lf) {
      reasons.push(`pair ${i + 1} figures differ across tracks (primary ${pf || 'none'} vs local ${lf || 'none'}) — one audience would read a different claim`);
    }
    reasons.push(...figureGate(stake.value!, [[`primary caption ${i + 1}`, primary], [`local caption ${i + 1}`, local]]));
    return { scene: i + 1, primary, local };
  });
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH38_QUALITY_SPECS[3], languageTag: input.languageTag.trim(), scenes,
    steps: [
      `Render both supplied tracks per scene (primary + ${input.languageTag.trim()}), neither auto-generated here.`,
      input.translationSource === 'machine_declared'
        ? 'Translation is machine-made as declared — label it as such on screen; quality is not claimed.'
        : 'Translation is creator-supplied as declared; human approves wording before anything ships.',
    ],
  }, input.translationSource === 'machine_declared'
    ? ['machine translation declared — on-screen label required, accuracy unmeasured dry']
    : []);
}

/** 5. Loop: end card echoes the opening caption so the replay
 * re-reads as the hook. Echo is checked on supplied words only. */
export function planEndCardLoopBack(input: unknown): StrictResult<{
  spec: Batch38QualitySpec; endCardText: string; holdSec: number;
  echoedWords: string[]; steps: string[];
}> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input); if (stake.verdict === 'block') return block(stake.reasons);
  if (!cleanText(input.openingCaption, 160)) return block(['openingCaption (scene 1 as supplied) missing/corrupt']);
  if (!cleanText(input.endCardText, 90)) return block(['endCardText missing/corrupt']);
  const endCard = input.endCardText.trim();
  if (endCard.split(/\s+/).length > 7) {
    return block(['endCardText is over 7 words — unreadable in a loop-back hold']);
  }
  if (endCard.toLowerCase() === input.openingCaption.trim().toLowerCase()) {
    return block(['end card is the opening caption copied whole — a loop-back echoes it, it does not duplicate the hook card']);
  }
  const echoed = [...contentWords(endCard)]
    .filter((w) => contentWords(input.openingCaption as string).has(w));
  if (!echoed.length) {
    return block(['endCardText echoes no content word from the opening caption — the loop does not reconnect to the hook']);
  }
  const hold = input.holdSec;
  if (typeof hold !== 'number' || !Number.isFinite(hold) || hold < 0.8 || hold > 2.0) {
    return block([`holdSec=${String(hold)} must be 0.8..2.0 — shorter is unreadable, longer stalls the loop`]);
  }
  const reasons = figureGate(stake.value!, [['endCardText', endCard], ['openingCaption', input.openingCaption]]);
  if (reasons.length) return block(reasons);
  return pass({
    spec: BATCH38_QUALITY_SPECS[4], endCardText: endCard, holdSec: hold, echoedWords: echoed,
    steps: [
      `End card holds ${hold}s: ${endCard}`,
      `Echoed opening word(s): ${echoed.join(', ')} — replay lands back on the hook.`,
      'No follow/subscribe claim is added here; human approves before anything ships.',
    ],
  });
}
