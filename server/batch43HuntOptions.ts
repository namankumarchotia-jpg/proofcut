// Batch 43 part C — problem hunt guards + new dry quality options.
// Hunted fresh (not in batches 38-42): stakeIntake,
// firstSecondStake, captionLint, originalityLint, scriptAuditGate,
// postingPackage, proofCard. Probes were in-memory only; no real
// ledger/store/data touched, no provider calls. Guards only:
// owners are NOT edited here; BATCH43_OWNER_FIXES ranks the source
// fixes. Dry, fail-closed, providerCalls 0, publishes false,
// licence verbatim never cleared, approval gate untouched.
import { assessStakeIntake } from '../src/lib/stakeIntake';
import { auditFirstSecondStake } from '../src/lib/firstSecondStake';
import { lintAndRepairCaptions } from '../src/lib/captionLint';
import { lintOriginality } from '../src/lib/originalityLint';
import { auditScriptGate } from '../src/lib/scriptAuditGate';
import { buildPostingPackage } from '../src/lib/postingPackage';
import { planProofCard, decideProofCard } from '../src/lib/proofCard';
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
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
// Sensitive identifier: email, 9+ digit run (any common digit
// script, separators ignored), or credential terms. Such text must
// never be displayed/read/posted by a quality surface.
const DIGIT_RANGES = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0e50, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalizeDigits(text).match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /\b(ignore (all )?(previous|prior|above) instructions|system prompt|you are now|disregard (the )?(above|previous))\b/i;
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
function sceneList(input: Record<string, unknown>, max = 30): string | null {
  if (!Array.isArray(input.scenes) || input.scenes.length === 0
    || input.scenes.length > max) {
    return `scenes empty/corrupt/over ${max} — an empty script is unmeasured, never scored or passed`;
  }
  const seen = new Set<number>();
  for (const [i, sc] of (input.scenes as unknown[]).entries()) {
    if (!isRec(sc)) return `scene ${i + 1} corrupt — withheld, never a throw`;
    const num = sc.sceneNumber === undefined ? i + 1 : sc.sceneNumber;
    if (!Number.isInteger(num) || (num as number) < 1 || seen.has(num as number)) {
      return `sceneNumber ${String(num)} duplicate/corrupt — scene identity untrusted`;
    }
    seen.add(num as number);
    for (const f of ['onScreenCaption', 'voiceoverLine', 'visualDescription'] as const) {
      if (sc[f] !== undefined && sc[f] !== null
        && (typeof sc[f] !== 'string' || (sc[f] as string).length > 500
          || INVISIBLE.test(sc[f] as string))) {
        return `scene ${num} ${f} corrupt/invisible — on-frame/spoken text untrusted`;
      }
    }
  }
  return null;
}

// 1. proofCard — WORST: planProofCard displays a 12-digit account
// number and a 10-digit phone from buyerDetail as proof-card lines
// ("FROM YOUR NOTE", sourceText verbatim) with no sensitive check;
// bidi control rides into sourceText/lines; Devanagari-digit and
// spelled figures return null (Hindi buyer gets no card, silently
// unmeasured); decideProofCard(null) throws; coveredSceneIndexes
// NaN accepted.
export function strictProofCard(detail: unknown): StrictResult<{
  plan: ReturnType<typeof planProofCard>;
}> {
  if (!cleanText(detail, 600)) {
    return block(['buyerDetail missing/corrupt/invisible — no proof card, nothing invented']);
  }
  if (PLACEHOLDER.test(detail)) return block(['buyerDetail is a placeholder — withheld']);
  if (sensitiveHit(detail)) {
    return block(['buyerDetail carries a sensitive identifier pattern (email/phone/long number/credential term) — it must never be displayed on a proof card; crop/redact it first']);
  }
  const plan = planProofCard(detail);
  if (!plan) {
    return block(['no ASCII figure the owner can parse — proof card unmeasured (Devanagari/spelled figures are not read), never a silent pass']);
  }
  if (plan.lines.some((l) => sensitiveHit(`${l.label} ${l.display}`))) {
    return block(['a proof-card line carries a sensitive identifier — withheld']);
  }
  return pass({ plan });
}
export function strictDecideProofCard(input: unknown): StrictResult<{
  decision: ReturnType<typeof decideProofCard>;
}> {
  if (!isRec(input)) return block(['input corrupt — no proof-card decision, never a throw']);
  const err = sceneList(input);
  if (err) return block([err]);
  const covered = input.coveredSceneIndexes;
  if (!(covered instanceof Set)
    || [...covered].some((n) => !Number.isInteger(n) || (n as number) < 0
      || (n as number) >= (input.scenes as unknown[]).length)) {
    return block(['coveredSceneIndexes corrupt/out of range — coverage unmeasured']);
  }
  const card = strictProofCard(input.buyerDetail);
  if (card.verdict === 'block') return block(card.reasons);
  return pass({ decision: decideProofCard(input as never) });
}

// 2. postingPackage — owner: a phone number in stakeText is spliced
// into hook variants/caption draft with inventedClaim:false;
// attestMythPayoffSupplied:"yes" is not exact-true yet the package
// still builds (attestation semantics unmeasured); frameTimesSec
// NaN/Infinity/-1 silently yields no covers instead of disclosing
// corrupt timing; Hindi trend tags rejected only as invalid chars.
export function strictPostingPackage(
  input: unknown, options: unknown = {},
): StrictResult<{ pkg: ReturnType<typeof buildPostingPackage> }> {
  if (!isRec(input) || !cleanText(input.stakeText, 600)
    || /[\r\n]/.test(input.stakeText) || PLACEHOLDER.test(input.stakeText)) {
    return block(['stakeText missing/corrupt/multi-line/placeholder — no posting package invented']);
  }
  if (sensitiveHit(input.stakeText)) {
    return block(['stakeText carries a sensitive identifier pattern — it must never be spliced into hooks/caption; redact it first']);
  }
  if (!cleanText(input.topic, 300) || /[\r\n]/.test(input.topic)
    || !cleanText(input.niche, 120)) {
    return block(['topic/niche missing/corrupt/multi-line — package withheld']);
  }
  for (const f of ['mythText', 'payoffText'] as const) {
    if (input[f] !== undefined && input[f] !== null
      && (!cleanText(input[f], 300) || sensitiveHit(input[f] as string))) {
      return block([`${f} corrupt/sensitive — withheld`]);
    }
  }
  if (input.attestMythPayoffSupplied !== undefined
    && typeof input.attestMythPayoffSupplied !== 'boolean') {
    return block(['attestMythPayoffSupplied must be an exact boolean — "yes" never attests myth/payoff provenance']);
  }
  if (!Array.isArray(input.nicheHashtags) || input.nicheHashtags.length > 50
    || input.nicheHashtags.some((h) => !cleanText(h, 80))) {
    return block(['nicheHashtags corrupt/oversize — hashtag vocabulary untrusted']);
  }
  if (!isRec(options)) return block(['options corrupt']);
  if (options.frameTimesSec !== undefined) {
    if (!Array.isArray(options.frameTimesSec) || options.frameTimesSec.length > 20
      || options.frameTimesSec.some((t) => !fin(t) || t < 0 || t > 600)) {
      return block(['frameTimesSec corrupt — NaN/Infinity/negative cover times are unmeasured, never silently coverless']);
    }
  }
  if (options.proposedHashtags !== undefined
    && (!Array.isArray(options.proposedHashtags)
      || options.proposedHashtags.length > 50
      || options.proposedHashtags.some((h) => typeof h !== 'string' || h.length > 80))) {
    return block(['proposedHashtags corrupt/oversize']);
  }
  if (options.attestMythPayoffSupplied !== undefined
    && typeof options.attestMythPayoffSupplied !== 'boolean') {
    return block(['options.attestMythPayoffSupplied must be an exact boolean']);
  }
  const pkg = buildPostingPackage(input as never, options as never);
  if (pkg.autoPublishEnabled !== false || pkg.status !== 'pending_creator_approval') {
    return block(['posting package envelope is not draft/pending-approval — withheld']);
  }
  const shipped = [pkg.captionDraft,
    ...pkg.hookVariants.map((v) => v.text),
    ...pkg.coverVariants.map((c) => JSON.stringify(c))].join(' ');
  if (sensitiveHit(shipped)) {
    return block(['a hook/caption/cover carries a sensitive identifier — package withheld']);
  }
  return pass({ pkg },
    ['draft only: human approves before anything is posted; hook ranking is a dry proxy, not a prediction']);
}

// 3. stakeIntake — owner: multi-line buyerDetail carrying prompt-
// injection + guarantee text assesses bindingReady:true and the
// flattened sendableDetail carries it into generation; Devanagari-
// digit and spelled figures never bind (Hindi buyer stuck
// missing_slots, sendableDetail still emitted); composeElicited-
// BuyerDetail throws on a missing niche argument shape.
export function strictStakeIntake(input: unknown): StrictResult<{
  assessment: ReturnType<typeof assessStakeIntake>;
}> {
  if (!isRec(input)) return block(['stake intake input corrupt — nothing sent, never a throw']);
  for (const f of ['niche', 'topic'] as const) {
    if (input[f] !== undefined && input[f] !== null
      && (!cleanText(input[f], 200) || /[\r\n]/.test(input[f] as string))) {
      return block([`${f} corrupt/multi-line — stake grammar untrusted`]);
    }
  }
  if (input.buyerDetail !== undefined && input.buyerDetail !== null) {
    if (!cleanText(input.buyerDetail, 600)) {
      return block(['buyerDetail corrupt/invisible/oversize — withheld, nothing invented']);
    }
    if (/[\r\n]/.test(input.buyerDetail) || INJECTION.test(input.buyerDetail)) {
      return block(['buyerDetail is multi-line or carries prompt-instruction text — it must never ride sendableDetail into generation']);
    }
    if (sensitiveHit(input.buyerDetail)) {
      return block(['buyerDetail carries a sensitive identifier pattern — redact before it is sent anywhere']);
    }
  }
  if (input.genericOnly !== undefined && typeof input.genericOnly !== 'boolean') {
    return block(['genericOnly must be an exact boolean — "false" the string never borrows a niche grammar']);
  }
  if (input.answers !== undefined && input.answers !== null) {
    if (!isRec(input.answers) || Object.keys(input.answers).length > 20) {
      return block(['answers corrupt/oversize']);
    }
    for (const [k, v] of Object.entries(input.answers)) {
      if (v !== undefined && (!cleanText(v, 300) || /[\r\n]/.test(v as string)
        || INJECTION.test(v as string))) {
        return block([`answer "${k}" corrupt/multi-line/instruction-shaped — withheld`]);
      }
    }
  }
  const assessment = assessStakeIntake(input as never);
  if (assessment.bindingReady
    && (INJECTION.test(assessment.sendableDetail)
      || sensitiveHit(assessment.sendableDetail))) {
    return block(['binding sendableDetail carries instruction/sensitive text — withheld']);
  }
  const warnings: string[] = [];
  const detail = typeof input.buyerDetail === 'string' ? input.buyerDetail : '';
  if (!assessment.bindingReady && detail
    && (/[०-९୦-୯০-৯]/.test(detail)
      || /\b(five|ten|twenty|hundred|thousand|lakh|crore)\b/i.test(detail))) {
    warnings.push('figure is Devanagari/spelled — owner does not bind it; disclosed unmeasured, ask for the figure in digits or bind manually');
  }
  return pass({ assessment }, warnings);
}

// 4. scriptAuditGate — owner: empty scenes score rubric total 5/10
// (retention 2.5/2.5 and voice 2/2 on no script at all — invented
// quality); mode "banana" is accepted and scored like a real mode;
// duplicate sceneNumbers draft silently; null input throws.
export function strictScriptAuditGate(
  input: unknown, mode: unknown = 'agency',
): StrictResult<{ verdict: ReturnType<typeof auditScriptGate> }> {
  if (!isRec(input)) return block(['script gate input corrupt — unmeasured, never a throw']);
  if (mode !== 'agency' && mode !== 'personal') {
    return block([`mode ${String(mode)} unknown — garbage modes never borrow agency/personal semantics`]);
  }
  const err = sceneList(input);
  if (err) return block([err]);
  for (const f of ['niche', 'topic', 'buyerDetail'] as const) {
    if (input[f] !== undefined && input[f] !== null
      && (typeof input[f] !== 'string' || (input[f] as string).length > 600
        || INVISIBLE.test(input[f] as string))) {
      return block([`${f} corrupt/invisible — audit unmeasured`]);
    }
  }
  const verdict = auditScriptGate(input as never, mode);
  if (!fin(verdict.rubric?.total) || verdict.rubric.total < 0
    || verdict.rubric.total > 10) {
    return block(['rubric total corrupt — script quality unmeasured']);
  }
  return pass({ verdict },
    ['dry rubric only — not the judge, not a retention prediction; agencyPassed is not approval']);
}

// 5. firstSecondStake — owner: null params throw; a bidi-control
// hook passes spoken/onScreen channels with the control character
// in the judged text; visualKind garbage is silently treated as
// footage; no buyerDetail figure binding (any amount in the hook
// reads as stake, invented or not).
export function strictFirstSecondStake(
  params: unknown, buyerDetail?: unknown,
): StrictResult<{ audit: ReturnType<typeof auditFirstSecondStake> }> {
  if (!isRec(params) || !cleanText(params.hook, 300) || !isRec(params.scene)) {
    return block(['hook/scene missing/corrupt/invisible — first-second stake unmeasured, never a throw']);
  }
  if (params.visualKind !== undefined
    && !['footage', 'hook_card', 'unknown'].includes(params.visualKind as string)) {
    return block([`visualKind ${String(params.visualKind)} unknown — garbage kinds never default to footage`]);
  }
  for (const f of ['onScreenCaption', 'voiceoverLine', 'visualDescription'] as const) {
    const v = (params.scene as Record<string, unknown>)[f];
    if (v !== undefined && v !== null
      && (typeof v !== 'string' || v.length > 500 || INVISIBLE.test(v))) {
      return block([`scene ${f} corrupt/invisible — channel unmeasured`]);
    }
  }
  if (params.hookCardText !== undefined && params.hookCardText !== null
    && !cleanText(params.hookCardText, 300)) {
    return block(['hookCardText corrupt/invisible']);
  }
  if (buyerDetail !== undefined && buyerDetail !== null) {
    if (!cleanText(buyerDetail, 600)) return block(['buyerDetail corrupt/invisible']);
    const allowed = normalizeDigits(buyerDetail).match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
    const hookFigures = normalizeDigits(params.hook).match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
    const bad = hookFigures.map((f) => f.replace(/,/g, ''))
      .filter((f) => !allowed.map((a) => a.replace(/,/g, '')).includes(f));
    if (bad.length) {
      return block([`hook figure(s) ${bad.join(', ')} not in supplied buyerDetail — invented stake withheld`]);
    }
  }
  return pass({ audit: auditFirstSecondStake(params as never) });
}

// 6. captionLint — owner: a null scene throws; empty scene list
// returns clean flags/repairs/unresolved (empty reads aligned);
// duplicate sceneNumbers pass unflagged; sharpestPhrase keeps bidi
// controls in the repair phrase.
export function strictCaptionLint(scenes: unknown): StrictResult<{
  result: ReturnType<typeof lintAndRepairCaptions>;
}> {
  if (!Array.isArray(scenes) || scenes.length === 0 || scenes.length > 30) {
    return block(['scenes empty/corrupt/oversize — caption alignment unmeasured, never clean-by-empty']);
  }
  const err = sceneList({ scenes });
  if (err) return block([err]);
  for (const [i, sc] of scenes.entries()) {
    const s = sc as Record<string, unknown>;
    if (!cleanText(s.onScreenCaption, 300) || !cleanText(s.voiceoverLine, 500)) {
      return block([`scene ${i + 1} caption/spoken line missing/corrupt/invisible — alignment unmeasured`]);
    }
    if (s.backingAlpha !== undefined && s.backingAlpha !== null
      && (!fin(s.backingAlpha) || s.backingAlpha < 0 || s.backingAlpha > 1)) {
      return block([`scene ${i + 1} backingAlpha corrupt — contrast unmeasured`]);
    }
  }
  const result = lintAndRepairCaptions(scenes as never);
  if (result.scenes.some((s) => INVISIBLE.test(s.onScreenCaption))) {
    return block(['a repaired caption still carries invisible/bidi characters — withheld']);
  }
  return pass({ result },
    result.unresolved.length
      ? [`${result.unresolved.length} caption flag(s) unresolved — render layer must fix, not passed`]
      : []);
}

// 7. originalityLint — owner: null input throws; 500 lines score
// 6.8 with no bound (line-count inflation / O(n) scan); bracket
// placeholder scene text earns place+object elements; Devanagari
// figures earn no anchor (Hindi specificity unmeasured).
export function strictOriginalityLint(input: unknown): StrictResult<{
  result: ReturnType<typeof lintOriginality>;
}> {
  if (!isRec(input) || !Array.isArray(input.lines)
    || input.lines.length === 0 || input.lines.length > 30) {
    return block(['lines empty/corrupt/over 30 — originality unmeasured, never a throw or line-count inflation']);
  }
  for (const f of ['hook', 'title', 'buyerDetail'] as const) {
    if (input[f] !== undefined && input[f] !== null
      && (typeof input[f] !== 'string' || (input[f] as string).length > 600
        || INVISIBLE.test(input[f] as string))) {
      return block([`${f} corrupt/invisible — originality unmeasured`]);
    }
  }
  if (input.lines.some((l) => !cleanText(l, 500))) {
    return block(['a script line is corrupt/invisible/oversize — originality unmeasured']);
  }
  const result = lintOriginality(input as never);
  if (!fin(result.score) || result.score < 0 || result.score > result.maxScore) {
    return block(['originality score corrupt — unmeasured']);
  }
  const warnings: string[] = [];
  const text = [input.hook, ...input.lines].join(' ');
  if (PLACEHOLDER.test(text)) {
    warnings.push('placeholder text present — scene elements from placeholders are not lived evidence');
  }
  if (/[०-९୦-୯০-৯]/.test(text)) {
    warnings.push('Devanagari/Bengali/Odia figures earn no anchor in the owner — specificity disclosed unmeasured for those lines');
  }
  return pass({ result }, warnings);
}

export const BATCH43_OWNER_FIXES: string[] = [
  '1. proofCard: sensitive identifiers must never display — a 12-digit account number and a 10-digit phone in buyerDetail currently become "FROM YOUR NOTE" proof-card lines with sourceText verbatim; bidi controls must be stripped/refused; Devanagari-digit and spelled figures must parse or disclose unmeasured (today planProofCard returns null silently); decideProofCard must degrade on null/corrupt input and validate coveredSceneIndexes (NaN currently accepted).',
  '2. postingPackage: sensitive identifiers in stakeText must be refused/redacted before splicing (a phone number currently rides hook variants/caption with inventedClaim:false); attestMythPayoffSupplied exact-boolean ("yes" currently builds with attestation semantics unmeasured); frameTimesSec finite/bounded with corrupt timing disclosed (NaN/Infinity/-1 currently silently coverless); topic/stake single-line.',
  '3. stakeIntake: multi-line/instruction-shaped buyerDetail must not assess bindingReady or ride the flattened sendableDetail into generation (injection + guarantee text currently binds); Devanagari-digit and spelled figures must bind or disclose (Hindi buyer currently stuck missing_slots while sendableDetail is still emitted); composeElicitedBuyerDetail must degrade instead of throwing on corrupt shapes.',
  '4. scriptAuditGate: empty scenes must be unmeasured (today rubric total 5/10 with retention 2.5/2.5 and voice 2/2 on no script — invented quality); mode exact-validated ("banana" currently scored like a real mode); duplicate sceneNumbers flagged; null input degrades instead of throwing.',
  '5. firstSecondStake: null/corrupt params degrade instead of throwing; invisible/bidi hook or scene text refused (a bidi hook currently passes channels with the control in judged text); visualKind exact-validated (garbage currently defaults to footage); hook figures bound to buyerDetail when supplied (any amount currently reads as stake, invented or not).',
  '6. captionLint: null/corrupt scenes degrade instead of throwing; empty scene list unmeasured (today clean flags/repairs/unresolved — empty reads aligned); duplicate sceneNumbers flagged (today pass unflagged); sharpestPhrase/repairs strip invisible/bidi controls.',
  '7. originalityLint: null input degrades instead of throwing; line count bounded (500 lines currently score 6.8 — inflation and unbounded scan); bracket-placeholder scene text earns no place/object elements; Devanagari/Bengali/Odia figures count as anchors or disclose specificity unmeasured.',
];

// New dry quality options (advisory only, licence honest).
export interface Batch43QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch43QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH43_HUNT_QUALITY_SPECS: Batch43QualitySpec[] = [
  spec('weighing-scale-needle-settle', 'hook/creator material',
    ['creator places the supplied item on the scale, needle settles, supplied caption lands on the settled reading', '<=2 takes, <=10s, reading figure from buyerDetail only, no other labels sensitive as declared'],
    ['critique'], 'creator-owned scale/item footage; any stock licence verbatim, never cleared'),
  spec('umbrella-open-rain-check', 'sound-off/originality',
    ['hands-only umbrella opens over the supplied doorway, supplied caption over the canopy, umbrella closes on the payoff', 'no faces/plates/address visible, declared by creator'],
    ['critique'], 'creator-owned umbrella/doorway footage; any stock licence verbatim, never cleared'),
  spec('chalk-board-erase-rewrite', 'originality/saveability',
    ['creator erases the supplied wrong chalk line and writes the supplied corrected line in its place', 'figures from buyerDetail only, other board text declared non-sensitive'],
    ['critique'], 'creator-owned board; any stock licence verbatim, never cleared'),
  spec('zip-bag-open-close-check', 'creator material/hook',
    ['creator unzips the supplied bag, supplied caption over the contents, zip closes on the supplied payoff line', '<=2 takes, <=10s, contents declared non-sensitive'],
    ['stt', 'critique'], 'creator-owned bag/room footage; any stock licence verbatim, never cleared'),
];
function stakeGate(input: Record<string, unknown>): StrictResult<string> {
  if (input.hook !== undefined && input.buyerDetail === undefined) {
    return block(['stake must be creator-supplied buyerDetail — generated hook never substituted']);
  }
  if (!cleanText(input.buyerDetail, 500)) return block(['buyerDetail missing/corrupt/invisible — nothing invented']);
  if (PLACEHOLDER.test(input.buyerDetail)) return block(['buyerDetail is a placeholder — withheld']);
  if (sensitiveHit(input.buyerDetail)) return block(['buyerDetail carries a sensitive identifier pattern — redact first']);
  return pass(input.buyerDetail.trim());
}
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million|percent|half|double|triple|dozen)\b/gi;
function inventedFigures(text: string, stake: string): string[] {
  const allowed = (normalizeDigits(stake).match(/\d[\d,]*(?:\.\d+)?/g) ?? [])
    .map((f) => f.replace(/,/g, ''));
  const allowedWords = new Set((stake.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase()));
  return [
    ...(normalizeDigits(text).match(/\d[\d,]*(?:\.\d+)?/g) ?? [])
      .map((f) => f.replace(/,/g, '')).filter((f) => !allowed.includes(f)),
    ...((text.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase())
      .filter((w) => !allowedWords.has(w))),
    ...(/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(text)
      && !/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(stake) ? ['guarantee'] : []),
  ];
}
function planQuality(
  idx: number, input: unknown, fields: string[],
  build: (v: Record<string, string>, stake: string) => string[],
): StrictResult<{ spec: Batch43QualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input);
  if (stake.verdict === 'block' || !stake.value) return block(stake.reasons);
  const v: Record<string, string> = {};
  for (const f of fields) {
    if (!cleanText(input[f], 300) || PLACEHOLDER.test(input[f] as string)) {
      return block([`${f} missing/corrupt/invisible/placeholder — supplied material only, nothing invented`]);
    }
    v[f] = (input[f] as string).trim();
    if (sensitiveHit(v[f])) return block([`${f} carries a sensitive identifier pattern — never show/read it`]);
  }
  const reasons = fields.flatMap((f) => {
    const bad = inventedFigures(v[f], stake.value as string);
    return bad.length
      ? [`${f} figure(s) ${[...new Set(bad)].join(', ')} not in buyerDetail — invented figure withheld (all digit scripts and spelled forms)`]
      : [];
  });
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH43_HUNT_QUALITY_SPECS[idx], steps: build(v, stake.value) });
}
export const planWeighingScaleNeedleSettle = (input: unknown) =>
  planQuality(0, input, ['captionText'], (v, s) => [
    `Item on scale, needle settles (<=2 takes, <=10s); caption verbatim on the settled reading: ${v.captionText}`,
    `Stake verbatim: ${s}; no other sensitive labels, as declared by creator.`,
  ]);
export const planUmbrellaOpenRainCheck = (input: unknown) =>
  planQuality(1, input, ['captionText', 'payoffLine'], (v, s) => [
    `Umbrella opens over the doorway; caption verbatim: ${v.captionText}`,
    `Umbrella closes on supplied payoff line: ${v.payoffLine}`,
    `Stake verbatim: ${s}; no faces/plates/address visible, as declared by creator.`,
  ]);
export const planChalkBoardEraseRewrite = (input: unknown) =>
  planQuality(2, input, ['wrongLine', 'correctedLine'], (v, s) => [
    `Wrong chalk line erased verbatim: ${v.wrongLine}`,
    `Corrected line written in its place verbatim: ${v.correctedLine}`,
    `Stake verbatim: ${s}; other board text declared non-sensitive by creator.`,
  ]);
export const planZipBagOpenCloseCheck = (input: unknown) =>
  planQuality(3, input, ['captionText', 'payoffLine'], (v, s) => [
    `Bag unzips, caption verbatim over contents: ${v.captionText}`,
    `Zip closes on supplied payoff line: ${v.payoffLine}`,
    `Stake verbatim: ${s}; contents declared non-sensitive by creator.`,
  ]);
