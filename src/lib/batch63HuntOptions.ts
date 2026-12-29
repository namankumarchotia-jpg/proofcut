// Batch 63 hunt — guards + new quality option names.
// Hunted fresh (not batches 59-62): creatorShotList,
// scriptCraft, briefCrossCheck, voiceDirection,
// nicheGenerality, colourCast, compositionScore. Probes
// temp-dir only, fake numbers; no ledger/store/data, no
// provider/network. BATCH63_OWNER_FIXES ranked source fixes;
// batch 64 fixed them at source and rewired these guards (see
// per-section notes): unsafe text now reaches the owner, which
// withholds it whole, and the guard verifies no echo in the
// output instead of pre-blocking. Dry, fail-closed,
// providerCalls 0, publishes false, licence verbatim, approval
// gate untouched. Options NAMES ONLY.
// Probed real defects (batch 63; fixed batch 64):
// creatorShotList echoes a phone
// voiceoverLine/buyerDetail/stakeIntake text into takes,
// placeholders and formatted text, and forged lists pass
// through format/placeholder reads verbatim; scriptCraft
// breath/audit/repair echo phone (spelled out), guarantee,
// injection and invisible-split text; briefCrossCheck
// evaluate echoes liveGeminiProbe detail text verbatim and
// validateMaterialLicence accepts a guarantee licence as
// valid commercial provenance; voiceDirection directs a
// clearance-claim line into TTS verbatim. nicheGenerality,
// colourCast and compositionScore are already hardened;
// guards pin that behaviour at the boundary.
import {
  buildCreatorShotList, creatorPlaceholderForScene,
  creatorShotKindForScene, formatCreatorShotListText,
} from './creatorShotList';
import {
  auditSpokenLine, breathMarkLine, estimateBeatTimings,
  planHookFormulas, repairSpokenLine, scoreScriptDry,
} from './scriptCraft';
import {
  buildReelDisclosureManifest, checkAsciBrandDisclosure,
  evaluateBriefCrossCheck, validateMaterialLicence,
} from './briefCrossCheck';
import {
  auditMonotone, boundStyleDirection, buildVoiceDirection,
  selectEmphasisWords,
} from './voiceDirection';
import {
  buildNichePremiseQueries, buildNicheShotList,
  detectNicheStake, panelNicheStakeRead, planNicheProofCard,
} from './nicheGenerality';
import {
  castConsistencyAudit, complementaryCorrection, estimateCast,
} from './colourCast';
import {
  cropWindowForFocalPoint, frameInFrameLayout,
  scoreComposition, verticalCropWindow,
} from './compositionScore';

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
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (text.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const jsonGate = (v: unknown, max: number): string | null => {
  const text = tryOwner(() => JSON.stringify(v));
  const scan = text?.replace(/\d+\.\d+/g, '0');
  return text && scan && text.length <= max && !INVISIBLE.test(text)
    && !sensitiveHit(scan) && !INJECTION.test(text)
    && !GUARANTEE.test(text) && !CLEARANCE.test(text) ? text : null;
};
// Output gate: owner boilerplate legitimately names e.g.
// "account number" in privacy notes and "guarantee" in
// withheld warnings, so outputs are screened for actual
// contact/claim payloads, not those boilerplate words.
const outGate = (v: unknown, max: number): boolean => {
  const text = tryOwner(() => JSON.stringify(v));
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = text.replace(/\d+\.\d+/g, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !INJECTION.test(text) && !CLEARANCE.test(text);
};
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
// Batch 64 guard wiring: structural bounds only for owner-fixed
// paths — content screening is the owner's job now, verified by
// outGate on the result. textGate/optText/jsonGate remain for
// paths not in the batch63 fix list (defence in depth).
const boundedStr = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length <= max;
const optBounded = (v: unknown, max: number): boolean =>
  v === undefined || v === null || boundedStr(v, max);
const jsonSizeGate = (v: unknown, max: number): boolean => {
  const text = tryOwner(() => JSON.stringify(v));
  return !!text && text.length <= max;
};

// 1. creatorShotList — FIXED batch 64: owner screens scene/
// buyer/stake text whole (withheld, disclosed, no echo) and
// forged lists fail structural+content validation in the
// format/placeholder reads. Guard flip justified: pre-blocking
// would never exercise the fixed owner; structural bounds +
// outGate verification remain.
const shotSceneGate = (s: unknown): boolean => isRec(s)
  && (s.sceneNumber === undefined || intIn(s.sceneNumber, 1, 1000))
  && (s.durationSec === undefined || finiteIn(s.durationSec, 0.01, 600))
  && optBounded(s.voiceoverLine, 1000) && optBounded(s.onScreenCaption, 500)
  && optBounded(s.visualDescription, 1000) && optBounded(s.visualIntent, 300)
  && (s.concreteNouns === undefined || (Array.isArray(s.concreteNouns)
    && s.concreteNouns.length <= 50
    && s.concreteNouns.every((n) => boundedStr(n, 100))));
export function strictBuildCreatorShotList(params: unknown): StrictResult<{
  list: ReturnType<typeof buildCreatorShotList>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length === 0 || params.scenes.length > 30
    || !params.scenes.every(shotSceneGate)
    || (params.lane !== undefined
      && !['auto', 'human', 'screen', 'stock_ok'].includes(params.lane as string))
    || !optBounded(params.buyerDetail, 1000)
    || (params.stakeIntake !== undefined && (!isRec(params.stakeIntake)
      || !boundedStr(params.stakeIntake.sendableDetail, 1000)
      || (params.stakeIntake.withheldSegments !== undefined
        && (!Array.isArray(params.stakeIntake.withheldSegments)
          || params.stakeIntake.withheldSegments.length > 20
          || params.stakeIntake.withheldSegments.some((w) => !boundedStr(w, 100))))))
    || (params.budgetSec !== undefined && !finiteIn(params.budgetSec, 2, 10))
    || (params.coveredSceneIndexes !== undefined
      && !jsonGate(params.coveredSceneIndexes, 10_000))
    || (params.placeholderSceneIndexes !== undefined
      && !jsonGate(params.placeholderSceneIndexes, 10_000))) {
    return block(['shot-list inputs corrupt/oversize — structural bounds only; owner withholds sensitive/guarantee/clearance/injection/invisible text whole']);
  }
  const list = tryOwner(() => buildCreatorShotList(params as never));
  if (!list || !outGate(list, 500_000)) {
    return block(['shot list failed/sensitive — withheld, nothing claimed covered']);
  }
  return pass({ list }, [
    ...(list.note.includes('withheld whole')
      ? ['unsafe input field(s) withheld whole by owner — no echo in takes/placeholders'] : []),
    ...(list.takes.length ? ['shot ask only — creator material still owed, approval gate on']
      : ['no takes — creator material unmeasured, not covered']),
  ]);
}
export function strictFormatCreatorShotListText(params: unknown): StrictResult<{ text: string }> {
  // Batch 64 flip justified: forged lists now read unmeasured at
  // source; guard passes bounded structure through and verifies
  // the formatted text carries no payload.
  if (!isRec(params) || !isRec(params.list) || !jsonSizeGate(params.list, 500_000)) {
    return block(['shot list corrupt/oversize — withheld']);
  }
  const text = tryOwner(() => formatCreatorShotListText(params.list as never));
  if (!text || !outGate(text, 500_000)) {
    return block(['shot-list text failed/sensitive — withheld']);
  }
  return pass({ text }, [text.includes('unmeasured')
    ? 'forged/corrupt list read unmeasured by owner — nothing echoed'
    : 'disclosure text only — approval gate on']);
}
export function strictCreatorPlaceholder(params: unknown): StrictResult<{
  placeholder: ReturnType<typeof creatorPlaceholderForScene>;
}> {
  // Batch 64 flip justified: forged placeholders now return null
  // at source; guard verifies no placeholder text rides out.
  if (!isRec(params) || !isRec(params.list) || !jsonSizeGate(params.list, 500_000)
    || !intIn(params.sceneIndex, 0, 1000)) {
    return block(['placeholder inputs corrupt/oversize — withheld from frame']);
  }
  const placeholder = tryOwner(() => creatorPlaceholderForScene(
    params.list as never, params.sceneIndex as number));
  if (placeholder === null) {
    return pass({ placeholder: null }, ['no placeholder for scene — nothing rendered on frame']);
  }
  if (!placeholder || !outGate(placeholder, 100_000)) {
    return block(['placeholder failed/sensitive — withheld from frame']);
  }
  return pass({ placeholder }, ['needs-buyer-input label only — never faked footage']);
}
export function strictCreatorShotKind(params: unknown): StrictResult<{
  kind: ReturnType<typeof creatorShotKindForScene>;
}> {
  if (!isRec(params) || !shotSceneGate(params.scene)
    || !intIn(params.sceneIndex, 0, 1000)
    || typeof params.isFirstUncovered !== 'boolean'
    || (params.lane !== undefined
      && !['auto', 'human', 'screen', 'stock_ok'].includes(params.lane as string))) {
    return block(['shot-kind inputs corrupt/sensitive — kind unmeasured']);
  }
  const kind = tryOwner(() => creatorShotKindForScene(params as never));
  if (!kind) return block(['shot-kind failed — unmeasured']);
  return pass({ kind });
}

// 2. scriptCraft — FIXED batch 64: breath/audit/repair withhold
// sensitive/guarantee/clearance/injection/invisible lines whole
// (audit no longer spells a phone out; repair never returns a
// guarantee/injection line as speakable). Guard flips justified:
// bounded line reaches owner, outGate verifies no echo.
export function strictBreathMarkLine(params: unknown): StrictResult<{ line: string }> {
  if (!isRec(params) || !boundedStr(params.line, 2000)) {
    return block(['line corrupt/oversize — withheld']);
  }
  const line = tryOwner(() => breathMarkLine(params.line as string));
  if (line === null || !outGate(line, 10_000)) return block(['breath-mark failed/sensitive — withheld']);
  return pass({ line },
    line === '' && (params.line as string).trim()
      ? ['unsafe line withheld whole by owner — nothing breath-marked for TTS'] : []);
}
export function strictAuditSpokenLine(params: unknown): StrictResult<{
  result: ReturnType<typeof auditSpokenLine>;
}> {
  if (!isRec(params) || !boundedStr(params.line, 2000)
    || (params.beatIndex !== undefined && !intIn(params.beatIndex, 0, 1000))) {
    return block(['spoken line corrupt/oversize — audit withheld']);
  }
  const result = tryOwner(() => auditSpokenLine(
    params.line as string, (params.beatIndex as number | undefined) ?? 0));
  if (!result || !outGate(result, 100_000)) {
    return block(['spoken audit failed/sensitive — withheld']);
  }
  return pass({ result },
    result.issues.length ? ['spoken issues present — fix before voice'] : []);
}
export function strictRepairSpokenLine(params: unknown): StrictResult<{
  result: ReturnType<typeof repairSpokenLine>;
}> {
  if (!isRec(params) || !boundedStr(params.line, 2000)) {
    return block(['line corrupt/oversize — repair withheld']);
  }
  const result = tryOwner(() => repairSpokenLine(params.line as string));
  if (!result || !outGate(result, 100_000)) {
    return block(['spoken repair failed/sensitive — withheld']);
  }
  return pass({ result }, [result.line === '' && (params.line as string).trim()
    ? 'unsafe line withheld whole by owner — not repaired into speakable text'
    : 'repair only — human approval gate on']);
}
export function strictPlanHookFormulas(params: unknown): StrictResult<{
  plan: ReturnType<typeof planHookFormulas>;
}> {
  if (!isRec(params) || !optText(params.niche, 80)
    || !optText(params.topic, 500) || !optText(params.buyerDetail, 1000)
    || (params.pointCount !== undefined && !intIn(params.pointCount, 1, 20))) {
    return block(['hook-formula inputs corrupt/sensitive/guarantee — plan withheld']);
  }
  const plan = tryOwner(() => planHookFormulas(params as never));
  if (!plan || !outGate(plan, 200_000)) {
    return block(['hook-formula plan failed/sensitive — withheld']);
  }
  return pass({ plan }, ['candidates only — approval gate on, stake never invented']);
}
export function strictScoreScriptDry(params: unknown): StrictResult<{
  result: ReturnType<typeof scoreScriptDry>;
}> {
  if (!isRec(params) || !isRec(params.draft) || !jsonGate(params.draft, 500_000)) {
    return block(['script draft corrupt/sensitive/guarantee — dry score withheld']);
  }
  const result = tryOwner(() => scoreScriptDry(params.draft as never));
  if (!result || !outGate(result, 200_000)) {
    return block(['dry script score failed/sensitive — withheld']);
  }
  return pass({ result }, ['dry rubric only — not a retention prediction']);
}
export function strictEstimateBeatTimings(params: unknown): StrictResult<{
  timings: ReturnType<typeof estimateBeatTimings>;
}> {
  if (!isRec(params) || !Array.isArray(params.beats)
    || params.beats.length === 0 || params.beats.length > 100
    || !jsonGate(params.beats, 500_000)) {
    return block(['beats corrupt/sensitive/oversize — timings unmeasured']);
  }
  const timings = tryOwner(() => estimateBeatTimings(params.beats as never));
  if (!timings || !outGate(timings, 100_000)) {
    return block(['beat timings failed — unmeasured']);
  }
  return pass({ timings },
    timings.some((t) => t.source === 'unmeasured')
      ? ['some beats unmeasured — never floored to a fake pass'] : []);
}

// 3. briefCrossCheck — FIXED batch 64: probe detail screened
// whole in evaluate; guarantee licence prose rejected in
// validateMaterialLicence (and withheld in manifest text).
// Manifest/ASCI paths were already screened. Guard flips
// justified below; manifest/ASCI guards unchanged.
export function strictValidateMaterialLicence(params: unknown): StrictResult<{
  result: ReturnType<typeof validateMaterialLicence>;
}> {
  // Batch 64 flip justified: owner now rejects guarantee/
  // clearance/sensitive provenance itself (valid:false, static
  // reason); guard verifies the verdict instead of pre-blocking.
  if (!isRec(params) || !boundedStr(params.source, 1000)
    || !boundedStr(params.creatorCredit, 500)
    || !boundedStr(params.licence, 4000)
    || typeof params.commercialAllowed !== 'boolean') {
    return block(['licence inputs corrupt/oversize — provenance unmeasured']);
  }
  const result = tryOwner(() => validateMaterialLicence(params as never));
  // Owner reason is static boilerplate naming clearance/guarantee
  // as categories; scan for contact/injection payloads only.
  const reasonText = typeof result?.reason === 'string' ? result.reason : '';
  if (!result || typeof result.valid !== 'boolean' || reasonText.length > 1000
    || sensitiveHit(reasonText) || INJECTION.test(reasonText)
    || INVISIBLE.test(reasonText)) {
    return block(['licence validation failed — provenance unmeasured']);
  }
  return pass({ result },
    result.valid ? ['licence verbatim as entered — never cleared by this check']
      : ['licence invalid — commercial use not confirmed']);
}
export function strictCheckAsciDisclosure(params: unknown): StrictResult<{
  result: ReturnType<typeof checkAsciBrandDisclosure>;
}> {
  if (!isRec(params) || !textGate(params.replyText, 5000)) {
    return block(['reply corrupt/sensitive/guarantee — disclosure read withheld']);
  }
  const result = tryOwner(() => checkAsciBrandDisclosure(params.replyText as string));
  if (!result) return block(['ASCI check failed — disclosure unmeasured']);
  return pass({ result },
    result.hasDisclosure ? [] : ['no #Ad disclosure — add before sending']);
}
export function strictBuildDisclosureManifest(params: unknown): StrictResult<{
  manifest: ReturnType<typeof buildReelDisclosureManifest>;
}> {
  if (!isRec(params) || !isRec(params.run) || !jsonGate(params.run, 500_000)
    || !Array.isArray(params.materials) || params.materials.length > 200
    || !jsonGate(params.materials, 500_000)
    || !textGate(params.creatorHandle, 200)) {
    return block(['manifest inputs corrupt/sensitive/guarantee/clearance — manifest withheld']);
  }
  const manifest = tryOwner(() => buildReelDisclosureManifest(
    params.run as never, params.materials as never,
    params.creatorHandle as string));
  if (!manifest || !outGate(manifest, 1_000_000)) {
    return block(['manifest failed/sensitive — withheld']);
  }
  return pass({ manifest },
    manifest.manifestWithheld === true
      ? ['manifest withheld by owner — not a handover record']
      : ['handover manifest only — autoPublish stays false']);
}
export function strictEvaluateBriefCrossCheck(params: unknown): StrictResult<{
  report: ReturnType<typeof evaluateBriefCrossCheck>;
}> {
  // Batch 64 flip justified for probe detail only: owner screens
  // it whole, so the gate blanks probe details before screening
  // the rest of the input (other report echoes stay guard-held).
  const gateInput = isRec(params) && isRec(params.liveGeminiProbe)
    ? { ...params, liveGeminiProbe: {
        ...params.liveGeminiProbe, primaryDetail: '', fallbackDetail: '',
        ttsDetail: '', groundingDetail: '' } }
    : params;
  if (!isRec(params) || !jsonGate(gateInput, 2_000_000)
    || !jsonSizeGate(params, 2_000_000)) {
    return block(['cross-check input corrupt/sensitive/guarantee — withheld, no PASS fabricated']);
  }
  const report = tryOwner(() => evaluateBriefCrossCheck(params as never));
  if (!report || !outGate(report, 1_000_000)) {
    return block(['cross-check failed/sensitive — withheld, no PASS fabricated']);
  }
  return pass({ report }, ['cross-check only — approval gate on']);
}

// 4. voiceDirection — FIXED batch 64: voiceTextBlocked now
// screens clearance claims, so clearance lines withhold whole
// like sensitive/guarantee/injection. Guard flips justified:
// bounded lines reach owner, outGate verifies nothing directed.
const voiceLinesGate = (v: unknown): boolean => Array.isArray(v)
  && v.length > 0 && v.length <= 50
  && v.every((l) => boundedStr(l, 500)
    || (isRec(l) && boundedStr(l.voiceoverLine, 500)));
export function strictBuildVoiceDirection(params: unknown): StrictResult<{
  plan: ReturnType<typeof buildVoiceDirection>;
}> {
  if (!isRec(params) || !voiceLinesGate(params.lines)
    || !optBounded(params.targetEmotion, 200)
    || !optBounded(params.baseStyleDirection, 1000)
    || !optBounded(params.niche, 80) || !optBounded(params.goal, 200)
    || !optBounded(params.topic, 500) || !optBounded(params.format, 80)
    || (params.plan !== undefined && !jsonGate(params.plan, 100_000))) {
    return block(['voice inputs corrupt/oversize — nothing sent to TTS']);
  }
  const plan = tryOwner(() => buildVoiceDirection(params as never));
  if (!plan || !outGate(plan, 500_000)) {
    return block(['voice direction failed/sensitive — nothing sent to TTS']);
  }
  return pass({ plan },
    plan.lines.length ? ['direction only — approval gate on']
      : ['direction withheld — nothing sent to TTS']);
}
export function strictBoundStyleDirection(params: unknown): StrictResult<{
  result: ReturnType<typeof boundStyleDirection>;
}> {
  if (!isRec(params) || !boundedStr(params.head, 5000)
    || !Array.isArray(params.lineClauses) || params.lineClauses.length > 50
    || params.lineClauses.some((c) => !boundedStr(c, 1000))
    || (params.capChars !== undefined && !intIn(params.capChars, 1, 1800))) {
    return block(['style direction corrupt/oversize — withheld from TTS']);
  }
  const result = tryOwner(() => boundStyleDirection(params as never));
  if (!result || !outGate(result, 100_000)) {
    return block(['style bound failed/sensitive — withheld']);
  }
  return pass({ result }, result.styleDirection === ''
    ? ['unsafe style direction withheld whole by owner — nothing sent to TTS']
    : result.truncation ? ['clauses dropped whole — disclosed in truncation record'] : []);
}
export function strictAuditMonotone(params: unknown): StrictResult<{
  result: ReturnType<typeof auditMonotone>;
}> {
  if (!isRec(params) || !voiceLinesGate(params.lines)) {
    return block(['monotone lines corrupt/oversize — audit unmeasured']);
  }
  const result = tryOwner(() => auditMonotone(params.lines as never));
  if (!result || !outGate(result, 200_000)) {
    return block(['monotone audit failed/sensitive — withheld']);
  }
  return pass({ result }, ['delivery audit only — not a quality score']);
}
export function strictSelectEmphasisWords(params: unknown): StrictResult<{
  words: ReturnType<typeof selectEmphasisWords>;
}> {
  if (!isRec(params) || !boundedStr(params.line, 500)
    || (params.maxPerLine !== undefined && !intIn(params.maxPerLine, 1, 5))) {
    return block(['emphasis line corrupt/oversize — withheld']);
  }
  const words = tryOwner(() => selectEmphasisWords(
    params.line as string, (params.maxPerLine as number | undefined) ?? 2));
  if (!words || !outGate(words, 10_000)) {
    return block(['emphasis select failed — unmeasured']);
  }
  return pass({ words });
}

// 5. nicheGenerality — hardened + batch 64 residual closed:
// nicheTextBlocked now screens clearance at source (premise
// slots echoed "all rights cleared" before). Guard flips
// justified for detail/slots: owner withholds whole, outGate
// verifies; unknown niche stays guard-blocked (structural).
const NICHE_IDS = ['finance', 'fitness', 'food', 'tech',
  'education', 'comedy', 'business', 'travel'];
const nicheGate = (v: unknown): boolean =>
  typeof v === 'string' && NICHE_IDS.includes(v);
export function strictDetectNicheStake(params: unknown): StrictResult<{
  result: ReturnType<typeof detectNicheStake>;
}> {
  if (!isRec(params) || !nicheGate(params.niche)
    || !optBounded(params.buyerDetail, 1000)) {
    return block(['niche stake inputs corrupt/oversize — stake unmeasured, no grammar borrowed']);
  }
  const result = tryOwner(() => detectNicheStake(
    params.niche as never, params.buyerDetail as string | undefined));
  if (!result || !outGate(result, 100_000)) {
    return block(['niche stake failed/sensitive — withheld']);
  }
  return pass({ result },
    result.hasStake ? ['stake verbatim only — approval gate on']
      : ['no stake — ask buyer, never invent']);
}
export function strictPlanNicheProofCard(params: unknown): StrictResult<{
  plan: ReturnType<typeof planNicheProofCard>;
}> {
  if (!isRec(params) || !nicheGate(params.niche)
    || !optBounded(params.buyerDetail, 1000)) {
    return block(['proof-card inputs corrupt/oversize — honest placeholder only']);
  }
  const plan = tryOwner(() => planNicheProofCard(
    params.niche as never, params.buyerDetail as string | undefined));
  if (!plan || !outGate(plan, 200_000)) {
    return block(['proof-card plan failed/sensitive — withheld']);
  }
  return pass({ plan },
    plan.kind === 'honest_placeholder'
      ? ['needs-buyer-input — nothing invented'] : ['buyer figures verbatim only']);
}
export function strictBuildNichePremiseQueries(params: unknown): StrictResult<{
  queries: string[];
}> {
  if (!isRec(params) || !nicheGate(params.niche) || !isRec(params.slots)
    || Object.keys(params.slots).length > 20
    || Object.values(params.slots).some((v) => !boundedStr(v, 200))
    || (params.maxQueries !== undefined && !intIn(params.maxQueries, 1, 20))) {
    return block(['premise slots corrupt/oversize — no query sent']);
  }
  const queries = tryOwner(() => buildNichePremiseQueries(
    params.niche as never, params.slots as Record<string, string>,
    (params.maxQueries as number | undefined) ?? 5));
  if (!queries || !outGate(queries, 50_000)) {
    return block(['premise queries failed/sensitive — withheld']);
  }
  return pass({ queries }, [queries.length
    ? 'queries only — never a claimed clip or licence'
    : 'unsafe premise slot withheld whole by owner — no query sent']);
}
export function strictBuildNicheShotList(params: unknown): StrictResult<{
  list: ReturnType<typeof buildNicheShotList>;
}> {
  if (!isRec(params) || !nicheGate(params.niche)
    || !optBounded(params.buyerDetail, 1000)) {
    return block(['niche shot inputs corrupt/oversize — shot list unmeasured']);
  }
  const list = tryOwner(() => buildNicheShotList(
    params.niche as never, params.buyerDetail as string | undefined));
  if (!list || !outGate(list, 200_000)) {
    return block(['niche shot list failed/sensitive — withheld']);
  }
  return pass({ list },
    list.stakeFilled ? ['stake verbatim only'] : ['stake unfilled — film what is true']);
}
export function strictPanelNicheStakeRead(params: unknown): StrictResult<{
  result: ReturnType<typeof panelNicheStakeRead>;
}> {
  if (!isRec(params) || !optBounded(params.niche, 80)
    || !optBounded(params.topic, 500) || !optBounded(params.buyerDetail, 1000)) {
    return block(['panel stake inputs corrupt/oversize — unmeasured, fail closed']);
  }
  const result = tryOwner(() => panelNicheStakeRead(params as never));
  if (!result || !outGate(result, 100_000)) {
    return block(['panel stake read failed/sensitive — withheld']);
  }
  return pass({ result },
    result.hasStake === null ? ['niche unresolved — fail closed'] : []);
}

// 6. colourCast — hardened, PINNED batch 64 (residual not a
// defect): undeclared channels >1 are unambiguously 0-255
// (batch 46 documented semantics; all-<=1 undeclared already
// reads unmeasured), so requiring a declared scale at source
// would break legitimate callers for no safety gain. Guard
// keeps requiring a declared scale at this boundary.
const rgbMeanGate = (v: unknown, hi: number): boolean => isRec(v)
  && finiteIn(v.r, 0, hi) && finiteIn(v.g, 0, hi) && finiteIn(v.b, 0, hi);
export function strictEstimateCast(params: unknown): StrictResult<{
  result: ReturnType<typeof estimateCast>;
}> {
  if (!isRec(params)
    || (params.scale !== '0-1' && params.scale !== '0-255')
    || !rgbMeanGate(params.meanColour, params.scale === '0-1' ? 1 : 255)) {
    return block(['cast inputs corrupt/NaN/scale-undeclared — cast unmeasured']);
  }
  const result = tryOwner(() => estimateCast(
    params.meanColour as never, { scale: params.scale as never }));
  if (!result || !result.measured) {
    return pass({ result: result ?? null } as never,
      ['cast unmeasured — no correction prescribed']);
  }
  return pass({ result });
}
export function strictComplementaryCorrection(params: unknown): StrictResult<{
  result: ReturnType<typeof complementaryCorrection>;
}> {
  const label = /^[A-Za-z0-9_:.-]{1,32}$/;
  if (!isRec(params) || !isRec(params.cast) || !jsonGate(params.cast, 50_000)
    || (params.inputLabel !== undefined
      && (typeof params.inputLabel !== 'string' || !label.test(params.inputLabel)))
    || (params.outputLabel !== undefined
      && (typeof params.outputLabel !== 'string' || !label.test(params.outputLabel)))
    || (params.maxOpacity !== undefined && !finiteIn(params.maxOpacity, 0, 0.35))) {
    return block(['correction inputs corrupt/label-injection — no filter prescribed']);
  }
  const result = tryOwner(() => complementaryCorrection(params.cast as never, {
    inputLabel: params.inputLabel as string | undefined,
    outputLabel: params.outputLabel as string | undefined,
    maxOpacity: params.maxOpacity as number | undefined,
  }));
  if (!result || !outGate(result, 50_000)) {
    return block(['correction failed — unmeasured']);
  }
  return pass({ result },
    result.ffmpegFilter ? ['filter plan only — approval gate on']
      : ['no correction prescribed']);
}
export function strictCastConsistencyAudit(params: unknown): StrictResult<{
  issues: ReturnType<typeof castConsistencyAudit>;
}> {
  if (!isRec(params) || !Array.isArray(params.sceneCasts)
    || params.sceneCasts.length < 2 || params.sceneCasts.length > 30
    || !jsonGate(params.sceneCasts, 200_000)
    || (params.divergenceThreshold !== undefined
      && !finiteIn(params.divergenceThreshold, 0, 0.5))
    || (params.scale !== undefined
      && params.scale !== '0-1' && params.scale !== '0-255')) {
    return block(['cast audit inputs corrupt/oversize/threshold-out-of-range — seams unmeasured, never clean']);
  }
  const issues = tryOwner(() => castConsistencyAudit(params.sceneCasts as never, {
    divergenceThreshold: params.divergenceThreshold as number | undefined,
    scale: params.scale as never,
  }));
  if (!issues || !outGate(issues, 200_000)) {
    return block(['cast audit failed — unmeasured']);
  }
  return pass({ issues },
    issues.length ? ['cast issues present — human judges the grade'] : []);
}

// 7. compositionScore — hardened, PINNED batch 64 (residual
// already closed at source): source dims bounded 16..7680 in
// boundedCropGeometry, huge inputs read measured:false/
// fits:false with clamped fallback geometry. Guard pins the
// stricter boundary; no owner change needed.
const boxGate = (v: unknown): boolean => isRec(v)
  && finiteIn(v.x, 0, 1) && finiteIn(v.y, 0, 1)
  && finiteIn(v.w, 0.001, 1) && finiteIn(v.h, 0.001, 1)
  && (v.x as number) + (v.w as number) <= 1
  && (v.y as number) + (v.h as number) <= 1;
export function strictScoreComposition(params: unknown): StrictResult<{
  result: ReturnType<typeof scoreComposition>;
}> {
  if (!isRec(params) || !boxGate(params.subjectBox)
    || !finiteIn(params.canvasAspect, 0.1, 10)) {
    return block(['composition inputs corrupt/clipped — unmeasured, no invented centre']);
  }
  const result = tryOwner(() => scoreComposition(params as never));
  if (!result || !result.measured || !finiteIn(result.score, 0, 1)) {
    return block(['composition failed — unmeasured']);
  }
  return pass({ result }, ['composition read only — not a quality score']);
}
export function strictVerticalCropWindow(params: unknown): StrictResult<{
  result: ReturnType<typeof verticalCropWindow>;
}> {
  if (!isRec(params) || !intIn(params.sourceW, 2, 16384)
    || !intIn(params.sourceH, 2, 16384) || !boxGate(params.subjectBox)
    || (params.targetAspect !== undefined
      && !finiteIn(params.targetAspect, 0.1, 10))) {
    return block(['crop inputs corrupt/huge — unmeasured, do not render from fallback geometry']);
  }
  const result = tryOwner(() => verticalCropWindow(params as never));
  if (!result || !result.measured) {
    return block(['crop failed — unmeasured']);
  }
  return pass({ result },
    result.fits ? [] : ['subject does not fit crop — reframe before render']);
}
export function strictFrameInFrameLayout(params: unknown): StrictResult<{
  result: ReturnType<typeof frameInFrameLayout>;
}> {
  if (!isRec(params)
    || (params.innerWidthFrac !== undefined
      && !finiteIn(params.innerWidthFrac, 0.4, 0.94))
    || (params.innerAspect !== undefined && !finiteIn(params.innerAspect, 0.1, 10))
    || (params.canvasAspect !== undefined && !finiteIn(params.canvasAspect, 0.1, 10))
    || (params.position !== undefined
      && !['centre', 'upper', 'lower'].includes(params.position as string))) {
    return block(['layout inputs corrupt/garbage-position — default geometry unmeasured']);
  }
  const result = tryOwner(() => frameInFrameLayout(params as never));
  if (!result || !result.measured) return block(['layout failed — unmeasured']);
  return pass({ result },
    result.reasons.length ? ['layout adjustments disclosed in reasons'] : []);
}
export function strictCropWindowForFocalPoint(params: unknown): StrictResult<{
  result: ReturnType<typeof cropWindowForFocalPoint>;
}> {
  if (!isRec(params) || !intIn(params.sourceW, 2, 16384)
    || !intIn(params.sourceH, 2, 16384) || !isRec(params.focal)
    || !finiteIn(params.focal.x, 0, 1) || !finiteIn(params.focal.y, 0, 1)
    || (params.targetAspect !== undefined
      && !finiteIn(params.targetAspect, 0.1, 10))) {
    return block(['focal crop inputs corrupt — unmeasured, no focal point invented']);
  }
  const result = tryOwner(() => cropWindowForFocalPoint(params as never));
  if (!result || !result.measured) return block(['focal crop failed — unmeasured']);
  return pass({ result });
}

export const BATCH63_OWNER_FIXES: string[] = [
  '1. creatorShotList: buildCreatorShotList must screen scene voiceover/caption/description/nouns, buyerDetail and stakeIntake sendableDetail/withheldSegments for sensitive/guarantee/clearance/injection/invisible text — a phone line echoes into takes and on-frame placeholders today; formatCreatorShotListText and creatorPlaceholderForScene must not return forged list/placeholder text verbatim.',
  '2. scriptCraft: breathMarkLine/auditSpokenLine/repairSpokenLine must withhold sensitive/guarantee/injection/invisible lines instead of echoing them verbatim (audit spells a phone number out in its issue message; repair returns guarantee/injection lines as speakable text).',
  '3. briefCrossCheck: evaluateBriefCrossCheck must screen liveGeminiProbe detail fields (phone/guarantee/clearance/injection echo verbatim into the report today); validateMaterialLicence must reject guarantee licence prose instead of validating it as commercial provenance (clearance prose already rejects, manifest already screens).',
  '4. voiceDirection: voiceTextBlocked must also screen clearance claims — an "all rights cleared" line is directed into TTS verbatim today (sensitive/guarantee/injection already withheld whole).',
  '5. nicheGenerality: residual — guard-verified hardened (sensitive detail withheld whole, unknown niche unmeasured, no grammar borrowed); keep clearance screening inside nicheTextBlocked so callers need not pre-screen.',
  '6. colourCast: residual — NaN/huge channels unmeasured, label injection refused, forged casts prescribe nothing; require a declared scale at source instead of inferring 0-255 from channels >1.',
  '7. compositionScore: residual — corrupt/clipped boxes unmeasured and corrupt crops measured:false/fits:false; bound source dimensions at source so huge inputs cannot yield huge fallback geometry.',
];

export type Batch63QuotaLane = 'critique' | 'stt';
export interface Batch63QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch63QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch63QuotaLane[], licenceNote: string): Batch63QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH63_HUNT_QUALITY_SPECS: Batch63QualitySpec[] = [
  spec('tide-chart-unroll-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned harbour footage; any stock licence verbatim, never cleared'),
  spec('marionette-crossbar-lift-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned puppet footage; any stock licence verbatim, never cleared'),
  spec('seed-tray-dome-lift-reveal', 'originality/saveability',
    ['critique'], 'creator-owned seedling footage; any stock licence verbatim, never cleared'),
  spec('ferris-wheel-cabin-swing-reveal', 'hook/creator material',
    ['critique'], 'creator-owned fairground footage; any stock licence verbatim, never cleared'),
];
