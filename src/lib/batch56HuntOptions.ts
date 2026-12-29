// Batch 56 hunt — guards + new quality option names.
// Hunted fresh (not batches 50-55): assetVerification,
// originalityLint, screenplayParser, captionRules, proofStats,
// groundingPolicy, postingPackage. Probes temp-dir only, fake
// numbers; no ledger/store/data, no provider/network calls.
// Guards only: owners NOT edited; BATCH56_OWNER_FIXES ranks
// source fixes. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim, approval gate untouched.
// Options NAMES ONLY (batch57 builds them).
import {
  buildSceneVisualRecord, sceneVisualRecordProblems,
  summarizeVerification,
} from './assetVerification';
import {
  concreteSceneBlock, lintOriginality, STOCK_PHRASE_PATTERNS,
} from './originalityLint';
import {
  exportScriptToFountain, parseFountainScript,
} from './screenplayParser';
import { lintCreatorCaption, normalizeAndLintCaption } from './captionRules';
import { computeProofSummary, interpretPostOutcome } from './proofStats';
import { buildGroundingTopicKey } from './groundingPolicy';
import {
  guardHashtags, isTrendClaimTag, TREND_CLAIM_TAGS,
} from './postingPackage';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[]): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings: [], value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const CLEARANCE = /\b(licence cleared|license cleared|commercial use allowed|cleared for commercial|own all rights|all rights owned|rights cleared)\b/i;
const GUARANTEE = /\bguarantee[ds]?\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v);
const idGate = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9:_-]{1,120}$/.test(v) && !sensitiveHit(v);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};

// 1. assetVerification — WORST: clearance licence prose ("cleared
// for commercial use, own all rights") + phone-number author pass
// sceneVisualRecordProblems with [] and summarize allOk:true;
// buildSceneVisualRecord stamps verifiedAt on the same record.
const recordGate = (r: unknown): boolean => isRec(r)
  && Number.isInteger(r.sceneIndex) && (r.sceneIndex as number) >= 0
  && (r.mediaType === 'video' || r.mediaType === 'image')
  && idGate(r.assetId) && textGate(r.cachePath, 500)
  && !r.cachePath.includes('..')
  && Number.isInteger(r.bytes) && (r.bytes as number) > 0
  && textGate(r.licence, 500) && !CLEARANCE.test(r.licence)
  && textGate(r.author, 200) && !GUARANTEE.test(r.author)
  && isRec(r.verification);
export function strictSceneVisualRecordProblems(params: unknown): StrictResult<{
  problems: string[];
}> {
  if (!isRec(params) || !recordGate(params.record)) {
    return block(['scene visual record corrupt/clearance/sensitive — owner returns no problems and allOk for clearance prose with a phone author']);
  }
  const problems = tryOwner(() => sceneVisualRecordProblems(params.record));
  if (!problems) return block(['record problems read failed — unmeasured']);
  return pass({ problems },
    problems.length ? [] : ['record shape only — licence verbatim, never cleared']);
}
export function strictSummarizeVerification(params: unknown): StrictResult<{
  result: ReturnType<typeof summarizeVerification>;
}> {
  if (!isRec(params) || !Array.isArray(params.records)
    || params.records.length === 0 || params.records.length > 100
    || !params.records.every(recordGate)) {
    return block(['verification records corrupt/clearance/sensitive — summary withheld']);
  }
  const result = tryOwner(() => summarizeVerification(params.records as never));
  if (!result || result.lines.some((l) => sensitiveHit(l) || CLEARANCE.test(l))) {
    return block(['verification summary failed/sensitive — withheld']);
  }
  return pass({ result }, ['summary only — human approval required']);
}
export function strictBuildSceneVisualRecord(params: unknown): StrictResult<{
  result: ReturnType<typeof buildSceneVisualRecord>;
}> {
  if (!isRec(params) || !recordGate(params.input)
    || !textGate((params.input as Record<string, unknown>).sourceUrl, 500)
    || !textGate((params.input as Record<string, unknown>).pageUrl, 500)) {
    return block(['scene visual input corrupt/clearance/sensitive — owner stamps verifiedAt on clearance prose']);
  }
  const result = tryOwner(() => buildSceneVisualRecord(params.input as never));
  if (!result || sensitiveHit(result.author) || CLEARANCE.test(result.licence)) {
    return block(['scene visual build failed/sensitive — withheld']);
  }
  return pass({ result }, ['record only — licence verbatim, approval gate on']);
}

// 2. originalityLint — STOCK_PHRASE_PATTERNS entries mutable
// (pattern rewrite sticks); concreteSceneBlock quotes a phone +
// guarantee buyerDetail verbatim into the prompt block.
const PATTERNS_SNAPSHOT = STOCK_PHRASE_PATTERNS
  .map((p) => `${String(p.pattern)}|${JSON.stringify(p)}`).join('\n');
const patternsIntact = (): boolean => STOCK_PHRASE_PATTERNS
  .map((p) => `${String(p.pattern)}|${JSON.stringify(p)}`).join('\n')
  === PATTERNS_SNAPSHOT;
export function strictConcreteSceneBlock(params: unknown): StrictResult<{
  block: string;
}> {
  if (!patternsIntact()) {
    return block(['stock phrase patterns mutated — originality block withheld']);
  }
  if (!isRec(params)
    || (params.buyerDetail !== undefined
      && (!textGate(params.buyerDetail, 500) || GUARANTEE.test(params.buyerDetail)))
    || (params.suppliedDetails !== undefined
      && (!Array.isArray(params.suppliedDetails)
        || params.suppliedDetails.length > 20
        || params.suppliedDetails.some((d) => !textGate(d, 500)
          || GUARANTEE.test(d as string))))) {
    return block(['buyer detail corrupt/sensitive — owner quotes phone+guarantee detail verbatim into the prompt block']);
  }
  const text = tryOwner(() => concreteSceneBlock(params as never));
  if (!text || sensitiveHit(text) || GUARANTEE.test(text.replace(/never[^.]*guarantee[^.]*/gi, ''))) {
    return block(['concrete scene block failed/sensitive — withheld']);
  }
  return pass({ block: text });
}
export function strictLintOriginality(params: unknown): StrictResult<{
  result: ReturnType<typeof lintOriginality>;
}> {
  if (!patternsIntact()) {
    return block(['stock phrase patterns mutated — originality lint withheld']);
  }
  if (!isRec(params) || !Array.isArray(params.lines)
    || params.lines.length === 0 || params.lines.length > 50
    || params.lines.some((l) => !textGate(l, 500) || GUARANTEE.test(l as string))) {
    return block(['originality lines corrupt/sensitive/guarantee — withheld']);
  }
  const result = tryOwner(() => lintOriginality(params as never));
  if (!result) return block(['originality lint failed — unmeasured']);
  return pass({ result });
}

// 3. screenplayParser — phone + guarantee + injection dialogue is
// parsed and retained verbatim; export writes a phone title
// verbatim; null input throws.
export function strictParseFountainScript(params: unknown): StrictResult<{
  result: ReturnType<typeof parseFountainScript>;
}> {
  if (!isRec(params) || typeof params.text !== 'string'
    || params.text.trim().length === 0 || params.text.length > 200_000
    || INVISIBLE.test(params.text) || sensitiveHit(params.text)
    || INJECTION.test(params.text) || GUARANTEE.test(params.text)) {
    return block(['script corrupt/sensitive/injection — owner retains phone+guarantee+injection dialogue verbatim and throws on null']);
  }
  const result = tryOwner(() => parseFountainScript(params.text as string));
  if (!result || sensitiveHit(result.plainTextSummary)) {
    return block(['script parse failed/sensitive — withheld']);
  }
  return pass({ result }, ['parse only — approval gate on']);
}
export function strictExportScriptToFountain(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params)
    || (params.title !== undefined && !textGate(params.title, 200))
    || (params.author !== undefined && !textGate(params.author, 200))
    || (params.fallbackText !== undefined
      && (!textGate(params.fallbackText, 5000)
        || GUARANTEE.test(params.fallbackText)))) {
    return block(['script export fields corrupt/sensitive — owner writes a phone title verbatim']);
  }
  const text = tryOwner(() => exportScriptToFountain(params as never));
  if (!text || sensitiveHit(text)) {
    return block(['script export failed/sensitive — withheld']);
  }
  return pass({ text });
}

// 4. captionRules — normalizeAndLintCaption withholds sensitive
// caption text but echoes a phone+guarantee id verbatim in the
// returned option.
export function strictNormalizeAndLintCaption(params: unknown): StrictResult<{
  result: ReturnType<typeof normalizeAndLintCaption>;
}> {
  if (!isRec(params) || !idGate(params.id) || !textGate(params.style, 40)
    || !textGate(params.label, 200) || !textGate(params.rawText, 500)
    || GUARANTEE.test(params.rawText)) {
    return block(['caption option corrupt/sensitive — owner echoes a phone+guarantee id while withholding the text']);
  }
  const result = tryOwner(() => normalizeAndLintCaption(
    params.id as string, params.style as never,
    params.label as string, params.rawText as string));
  if (!result || sensitiveHit(result.id) || sensitiveHit(result.text)) {
    return block(['caption normalize failed/sensitive — withheld']);
  }
  return pass({ result });
}
export function strictLintCreatorCaption(params: unknown): StrictResult<{
  result: ReturnType<typeof lintCreatorCaption>;
}> {
  if (!isRec(params) || !textGate(params.text, 1000)
    || GUARANTEE.test(params.text)) {
    return block(['creator caption corrupt/sensitive/guarantee — withheld']);
  }
  const result = tryOwner(() => lintCreatorCaption(params.text as string));
  if (!result) return block(['creator caption lint failed — unmeasured']);
  return pass({ result });
}

// 5. proofStats — computeProofSummary warnings/notice echo a
// phone-shaped outcome id and phone-shaped baseline followers
// verbatim.
const countGate = (v: unknown): boolean =>
  v === null || (Number.isInteger(v) && (v as number) >= 0
    && (v as number) <= 1_000_000_000);
export function strictComputeProofSummary(params: unknown): StrictResult<{
  result: ReturnType<typeof computeProofSummary>;
}> {
  const outcomeGate = (o: unknown): boolean => isRec(o) && idGate(o.id)
    && (o.format === 'reel' || o.format === 'carousel' || o.format === 'still_post')
    && countGate(o.views) && countGate(o.reach) && countGate(o.saves)
    && countGate(o.shares) && countGate(o.likes);
  if (!isRec(params) || !isRec(params.baseline)
    || !countGate(params.baseline.followers) || params.baseline.followers === null
    || !Array.isArray(params.outcomes) || params.outcomes.length > 500
    || !params.outcomes.every(outcomeGate)) {
    return block(['proof inputs corrupt/sensitive — owner echoes phone id and phone baseline in warnings']);
  }
  const result = tryOwner(() => computeProofSummary(
    params.baseline as never, params.outcomes as never));
  if (!result || sensitiveHit(result.sufficiencyNotice)
    || result.warnings.some((w) => sensitiveHit(w))) {
    return block(['proof summary failed/sensitive — withheld']);
  }
  return pass({ result },
    result.canClaimPattern ? [] : ['no pattern claim — sample not sufficient']);
}
export function strictInterpretPostOutcome(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || !isRec(params.post) || !idGate(params.post.id)
    || !countGate(params.post.views) || !countGate(params.post.reach)) {
    return block(['post outcome corrupt/sensitive — interpretation withheld']);
  }
  const text = tryOwner(() => interpretPostOutcome(params.post as never));
  if (!text || sensitiveHit(text)) {
    return block(['post interpretation failed/sensitive — withheld']);
  }
  return pass({ text });
}

// 6. groundingPolicy — buildGroundingTopicKey percent-encodes a
// phone creatorId and phone+injection focus into the cache key
// verbatim (digits survive encoding).
export function strictBuildGroundingTopicKey(params: unknown): StrictResult<{
  key: string;
}> {
  if (!isRec(params) || !idGate(params.creatorId)
    || typeof params.day !== 'string'
    || !/^\d{4}-\d{2}-\d{2}$/.test(params.day)
    || (params.focus !== undefined && !textGate(params.focus, 200))) {
    return block(['grounding key inputs corrupt/sensitive — owner encodes phone and injection into the cache key']);
  }
  const key = tryOwner(() => buildGroundingTopicKey(params as never));
  if (!key || sensitiveHit(decodeURIComponent(key)) || INJECTION.test(decodeURIComponent(key))) {
    return block(['grounding key failed/sensitive — withheld']);
  }
  return pass({ key });
}

// 7. postingPackage — TREND_CLAIM_TAGS is a mutable exported Set:
// adding a legit niche tag ("finance") makes guardHashtags reject
// it as a trend claim.
const TAGS_SNAPSHOT = [...TREND_CLAIM_TAGS].sort().join(',');
const tagsIntact = (): boolean =>
  [...TREND_CLAIM_TAGS].sort().join(',') === TAGS_SNAPSHOT;
export function strictGuardHashtags(params: unknown): StrictResult<{
  result: ReturnType<typeof guardHashtags>;
}> {
  if (!tagsIntact()) {
    return block(['trend claim tags mutated — hashtag guard withheld']);
  }
  const tagGate = (t: unknown): boolean =>
    typeof t === 'string' && /^#?[\p{L}\p{N}_]{1,60}$/u.test(t)
    && !sensitiveHit(t);
  if (!isRec(params) || !Array.isArray(params.proposed)
    || !Array.isArray(params.nicheHashtags)
    || params.proposed.length > 50 || params.nicheHashtags.length > 100
    || ![...params.proposed, ...params.nicheHashtags].every(tagGate)) {
    return block(['hashtags corrupt/sensitive — withheld']);
  }
  const result = tryOwner(() => guardHashtags(
    params.proposed as string[], params.nicheHashtags as string[]));
  if (!result) return block(['hashtag guard failed — withheld']);
  return pass({ result }, ['hashtags only — approval gate on']);
}
export function strictIsTrendClaimTag(params: unknown): StrictResult<{
  trendClaim: boolean;
}> {
  if (!tagsIntact()) {
    return block(['trend claim tags mutated — trend read withheld']);
  }
  if (!isRec(params) || typeof params.tag !== 'string'
    || params.tag.length === 0 || params.tag.length > 60
    || sensitiveHit(params.tag) || INVISIBLE.test(params.tag)) {
    return block(['tag corrupt/sensitive — withheld']);
  }
  const trendClaim = tryOwner(() => isTrendClaimTag(params.tag));
  if (trendClaim === null) return block(['trend read failed — unmeasured']);
  return pass({ trendClaim },
    trendClaim ? ['trend claim — no live trend data'] : []);
}

export const BATCH56_OWNER_FIXES: string[] = [
  '1. assetVerification: clearance licence prose and sensitive author text must fail sceneVisualRecordProblems/summarize/build (clearance + phone author read allOk verified today); licence stays verbatim, never cleared.',
  '2. originalityLint: deep-freeze STOCK_PHRASE_PATTERNS entries, screen sensitive/guarantee buyerDetail before concreteSceneBlock quotes it into the prompt block.',
  '3. screenplayParser: screen sensitive/injection/guarantee dialogue on parse and sensitive title/author on export; null/empty returns unmeasured instead of throwing.',
  '4. captionRules: normalizeAndLintCaption must validate/redact the id (and label) like the caption text — a phone+guarantee id echoes verbatim today.',
  '5. proofStats: warnings/notice must not echo raw outcome ids or baseline values (phone-shaped id and followers echo verbatim today); redact corrupt values.',
  '6. groundingPolicy: buildGroundingTopicKey must reject/hash sensitive or injection creatorId/focus instead of percent-encoding them into the cache key.',
  '7. postingPackage: freeze TREND_CLAIM_TAGS behind a read-only view — adding a legit niche tag today makes guardHashtags reject it as a trend claim.',
];

export type Batch56QuotaLane = 'critique' | 'stt';
export interface Batch56QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch56QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch56QuotaLane[], licenceNote: string): Batch56QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH56_HUNT_QUALITY_SPECS: Batch56QualitySpec[] = [
  spec('toaster-lever-pop-up-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned toaster footage; any stock licence verbatim, never cleared'),
  spec('bathtub-plug-chain-pull-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned bathtub footage; any stock licence verbatim, never cleared'),
  spec('bookshelf-ladder-slide-reveal', 'originality/saveability',
    ['critique'], 'creator-owned bookshelf footage; any stock licence verbatim, never cleared'),
  spec('piano-lid-prop-open-reveal', 'hook/creator material',
    ['critique'], 'creator-owned piano footage; any stock licence verbatim, never cleared'),
];
