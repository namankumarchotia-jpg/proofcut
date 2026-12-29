// Batch 64 hunt — guards + new quality option names.
// Hunted fresh (not batches 59-63): reviewFixRound2,
// allSpheres, v13Review, reworkPlanner,
// editGrammarOptimiser, uxNav, uploadChecksum. Probes
// temp-dir only, fake numbers; no ledger/store/data, no
// provider/network. Guards only: owners NOT edited;
// BATCH64_OWNER_FIXES ranks source fixes. Dry, fail-closed,
// providerCalls 0, publishes false, licence verbatim, approval
// gate untouched. Options NAMES ONLY.
// Probed real defects: reviewFixRound2 export/rights gates
// pass empty/garbage/guarantee inputs and throw on null;
// allSpheres grants hardRuleAllowed at n=Infinity/forged n
// and preflight ok on NaN/Infinity durations + phone hook;
// v13Review reads guarantee/CC-BY-NC licence as 'recorded',
// Measured n=Infinity, echoes phone in cost/receipt;
// reworkPlanner NaN/negative attempt loops unbounded and
// echoes lint text; editGrammarOptimiser throws on NaN,
// 0-scene/Infinity read feasible with NaN pacing; uxNav
// tables mutable, unknown sub-tab defaults, plainError/
// setup echo phone; uploadChecksum mostly hardened but
// manifestComplete ignores its own duplicate/whole=chunk
// warnings and sha256Hex throws on null.
import {
  approvalLicenceGate, assetRightsGate, exportQaGate,
  stateCoverage,
} from './reviewFixRound2';
import {
  generationPreflight, knowledgeConfidence,
  readinessScorecard,
} from './allSpheres';
import {
  evidenceChip, licenceStateFrom, preRunCost,
  quickRepairPlan, receiptRows, watchedGate,
} from './v13Review';
import { planRework } from './reworkPlanner';
import {
  equalSplitBaseline, optimiseSceneDurations,
} from './editGrammarOptimiser';
import {
  agencyStep, countDraftsWaiting, plainError,
  plainSetupSummary, productionSubTab, uploadStep,
} from './uxNav';
import {
  checksumManifestWarnings, chunksNeedingResend,
  emptyChecksumManifest, isValidSha256Hex,
  manifestComplete, verifyChecksumHex,
} from './uploadChecksum';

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
const NONCOMMERCIAL = /\bcc[- ]by[- ](nc|nd)\b|\bnon[- ]?commercial\b|\bpersonal use only\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const outGate = (v: unknown, max: number): boolean => {
  const text = tryOwner(() => JSON.stringify(v));
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = text.replace(/\d+\.\d+/g, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !INJECTION.test(text) && !CLEARANCE.test(text)
    && !/\b(NaN|Infinity)\b/.test(text);
};
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

// 1. reviewFixRound2 — WORST: hard gates pass empty,
// garbage-status, guarantee and spaced non-commercial
// inputs; null checks/licence throw; PROFILE_COUNTS mutable.
export function strictExportQaGate(params: unknown): StrictResult<{
  result: ReturnType<typeof exportQaGate>;
}> {
  const checks = isRec(params) ? params.checks : null;
  if (!Array.isArray(checks) || checks.length === 0 || checks.length > 100
    || checks.some((c) => !isRec(c) || !textGate(c.id, 80)
      || !textGate(c.label, 200) || !textGate(c.measuredValue, 200)
      || !['pass', 'warn', 'fail', 'not_measured'].includes(c.status as string))
    || !checks.some((c) => c.id === 'dimensions' && c.status === 'pass')
    || !checks.some((c) => c.id === 'size' && c.status === 'pass')) {
    return block(['export QA corrupt/empty/garbage-status/unmeasured-dimensions-or-size — owner passes empty and garbage checks, throws on null']);
  }
  const result = tryOwner(() => exportQaGate(checks as never));
  if (!result || !outGate(result, 50_000)) {
    return block(['export QA failed/sensitive — export withheld']);
  }
  return pass({ result },
    result.ok ? ['QA gate only — approval gate on'] : ['export blocked by QA gate']);
}
export function strictAssetRightsGate(params: unknown): StrictResult<{
  result: ReturnType<typeof assetRightsGate>;
}> {
  if (!isRec(params) || typeof params.commercial !== 'boolean'
    || !Array.isArray(params.entries) || params.entries.length > 500
    || (params.commercial && params.entries.length === 0)
    || params.entries.some((e) => !isRec(e) || !textGate(e.id, 200)
      || e.id === 'unknown' || !textGate(e.title, 300)
      || !textGate(e.licence, 1000)
      || (params.commercial && NONCOMMERCIAL.test(e.licence as string))
      || typeof e.commercialAllowed !== 'boolean'
      || !optText(e.creditName, 300)
      || (e.flags !== undefined && (!Array.isArray(e.flags)
        || e.flags.length > 50
        || e.flags.some((f) => !textGate(f, 100)))))) {
    return block(['rights inputs corrupt/empty/guarantee/clearance/non-commercial — owner passes guarantee and spaced "non commercial" licences, throws on null licence']);
  }
  const result = tryOwner(() => assetRightsGate(
    params.entries as never, params.commercial as boolean));
  if (!result || !outGate(result, 100_000)) {
    return block(['rights gate failed/sensitive — commercial export withheld']);
  }
  return pass({ result },
    !params.commercial ? ['non-commercial — rights gate not applied, licence verbatim']
      : result.ok ? ['licence verbatim as entered — never cleared by this gate']
        : ['commercial export blocked by rights gate']);
}
export function strictApprovalLicenceGate(params: unknown): StrictResult<{
  result: ReturnType<typeof approvalLicenceGate>;
}> {
  if (!isRec(params) || !textGate(params.licenceNote, 1000)
    || !optText(params.typedAck, 200)) {
    return block(['licence note corrupt/guarantee/clearance/invisible — owner approves guarantee and invisible-split "unk\\u200bnown" notes']);
  }
  const result = tryOwner(() => approvalLicenceGate(
    params.licenceNote as string,
    params.typedAck as string | undefined));
  if (!result || !outGate(result, 10_000)) {
    return block(['licence gate failed — approval withheld']);
  }
  return pass({ result },
    result.ok ? ['licence verbatim — human approval gate on']
      : ['approval disabled until typed acknowledgement']);
}
export function strictStateCoverage(params: unknown): StrictResult<{
  result: ReturnType<typeof stateCoverage>;
}> {
  if (!isRec(params) || typeof params.source !== 'string'
    || params.source.length > 500_000 || INVISIBLE.test(params.source)
    || sensitiveHit(params.source)) {
    return block(['state source corrupt/sensitive/oversize — coverage unmeasured']);
  }
  const result = tryOwner(() => stateCoverage(params.source as string));
  if (!result) return block(['state coverage failed — unmeasured']);
  return pass({ result },
    result.loading && result.empty && result.error
      ? [] : ['state coverage incomplete — missing surfaces named in result']);
}

// 2. allSpheres — hardRuleAllowed at Infinity/forged n,
// preflight ok on NaN/Infinity/phone, readiness echoes.
export function strictKnowledgeConfidence(params: unknown): StrictResult<{
  result: ReturnType<typeof knowledgeConfidence>;
}> {
  if (!isRec(params) || !intIn(params.sampleSize, 0, 100_000)
    || (params.sourceCount !== undefined && !intIn(params.sourceCount, 0, 1000))
    || (params.licenceKnown !== undefined
      && typeof params.licenceKnown !== 'boolean')) {
    return block(['confidence inputs corrupt/NaN/Infinity — owner grants strong/hard-rule at n=Infinity and forged n, throws on null']);
  }
  const result = tryOwner(() => knowledgeConfidence(params as never));
  if (!result || !outGate(result, 10_000)) {
    return block(['confidence failed — unmeasured']);
  }
  if (result.hardRuleAllowed && params.provenanceVerified !== true) {
    return block(['hard rule withheld — agreeing counts are not verified provenance; attest provenanceVerified outside the entry']);
  }
  return pass({ result },
    result.hardRuleAllowed ? ['hard-rule eligible only — promotion is a human decision']
      : ['soft suggestion only — never a hard rule']);
}
export function strictGenerationPreflight(params: unknown): StrictResult<{
  result: ReturnType<typeof generationPreflight>;
}> {
  if (!isRec(params) || !textGate(params.hook, 500)
    || !Array.isArray(params.scenes) || params.scenes.length === 0
    || params.scenes.length > 100
    || params.scenes.some((s) => !isRec(s)
      || !finiteIn(s.durationSec, 0.1, 600)
      || !optText(s.caption, 500) || !optText(s.voiceover, 2000))) {
    return block(['preflight corrupt/NaN/Infinity/sensitive/guarantee — owner returns ok on NaN/Infinity durations and a phone/guarantee hook, throws on null']);
  }
  const result = tryOwner(() => generationPreflight(params as never));
  if (!result || !outGate(result, 50_000)
    || !finiteIn(result.totalSec, 0, 60_000)
    || !finiteIn(result.wordsPerSec, 0, 100)) {
    return block(['preflight failed/non-finite — generation withheld']);
  }
  return pass({ result },
    result.ok ? ['preflight only — approval gate on'] : ['preflight issues — fix before generation']);
}
export function strictReadinessScorecard(params: unknown): StrictResult<{
  result: ReturnType<typeof readinessScorecard>;
}> {
  if (!isRec(params) || !Array.isArray(params.signals)
    || params.signals.length === 0 || params.signals.length > 100
    || params.signals.some((s) => !isRec(s) || !textGate(s.id, 80)
      || !textGate(s.label, 300) || !textGate(s.detail, 1000)
      || typeof s.ready !== 'boolean'
      || (s.ownerOnly !== undefined && typeof s.ownerOnly !== 'boolean'))) {
    return block(['readiness signals corrupt/empty/sensitive — owner echoes phone label/detail at 100%, throws on null']);
  }
  const result = tryOwner(() => readinessScorecard(params.signals as never));
  if (!result || !outGate(result, 200_000)) {
    return block(['readiness failed/sensitive — withheld']);
  }
  return pass({ result }, ['signal count only — not a quality or sales score']);
}

// 3. v13Review — guarantee/NC licence 'recorded',
// Measured n=Infinity, phone/NaN cost + receipt echo.
export function strictLicenceStateFrom(params: unknown): StrictResult<{
  state: ReturnType<typeof licenceStateFrom>;
}> {
  if (!isRec(params) || !textGate(params.raw, 1000)
    || NONCOMMERCIAL.test(params.raw as string)) {
    return block(['licence corrupt/guarantee/clearance/non-commercial — owner reads guarantee and CC-BY-NC as recorded, throws on non-string']);
  }
  const state = tryOwner(() => licenceStateFrom(params.raw as string));
  if (!state) return block(['licence state failed — unknown, check']);
  return pass({ state },
    state === 'recorded' ? ['licence verbatim — never cleared by this label']
      : ['licence needs check before commercial use']);
}
export function strictEvidenceChip(params: unknown): StrictResult<{
  chip: ReturnType<typeof evidenceChip>;
}> {
  if (!isRec(params)
    || (params.sampleSize !== undefined && params.sampleSize !== null
      && !intIn(params.sampleSize, 1, 100_000))
    || (params.hypothesis !== undefined
      && typeof params.hypothesis !== 'boolean')) {
    return block(['evidence corrupt/NaN/Infinity/fractional — owner labels Measured n=Infinity and n=1.5']);
  }
  const chip = tryOwner(() => evidenceChip(params as never));
  if (!chip || !outGate(chip, 10_000)) return block(['evidence chip failed — hypothesis only']);
  return pass({ chip },
    chip.kind === 'measured' ? ['measured label only — cite n verbatim']
      : ['hypothesis — not measured']);
}
export function strictPreRunCost(params: unknown): StrictResult<{
  cost: ReturnType<typeof preRunCost>;
}> {
  if (!isRec(params) || !optText(params.provider, 200)
    || (params.estimatedUsd !== undefined && params.estimatedUsd !== null
      && !finiteIn(params.estimatedUsd, 0, 10_000))
    || (params.capUsd !== undefined && params.capUsd !== null
      && !finiteIn(params.capUsd, 0.01, 100_000))) {
    return block(['cost inputs corrupt/NaN/Infinity/negative/sensitive — owner echoes phone provider and $NaN/$Infinity']);
  }
  const cost = tryOwner(() => preRunCost(params as never));
  if (!cost || !outGate(cost, 10_000)) return block(['cost label failed — spend unmeasured']);
  return pass({ cost }, ['estimate only — approval gate on, no spend authorised']);
}
export function strictWatchedGate(params: unknown): StrictResult<{
  result: ReturnType<typeof watchedGate>;
}> {
  if (!isRec(params)
    || !['personal', 'agency'].includes(params.mode as string)
    || !finiteIn(params.durationSec, 0.1, 86_400)
    || !finiteIn(params.watchedSec, 0, params.durationSec as number)) {
    return block(['watched inputs corrupt/NaN/over-duration/garbage-mode — owner unlocks at forged over-watch and labels NaN%']);
  }
  const result = tryOwner(() => watchedGate(params as never));
  if (!result || !outGate(result, 10_000)) return block(['watched gate failed — approval withheld']);
  return pass({ result },
    result.ok ? ['watch gate only — human approval still required']
      : ['watch to 90% to unlock approve']);
}
export function strictQuickRepairPlan(params: unknown): StrictResult<{
  items: ReturnType<typeof quickRepairPlan>;
}> {
  if (!isRec(params)
    || (params.hookWeak !== undefined && typeof params.hookWeak !== 'boolean')
    || (params.captionsOverflow !== undefined
      && typeof params.captionsOverflow !== 'boolean')
    || (params.silenceSec !== undefined && !finiteIn(params.silenceSec, 0, 3600))
    || (params.loudnessLufs !== undefined && params.loudnessLufs !== null
      && !finiteIn(params.loudnessLufs, -80, 0))
    || (params.licence !== undefined
      && !['recorded', 'check', 'unknown'].includes(params.licence as string))) {
    return block(['repair signals corrupt/NaN/Infinity — owner reports Infinitys of silence']);
  }
  const items = tryOwner(() => quickRepairPlan(params as never));
  if (!items || !outGate(items, 50_000)) return block(['repair plan failed — withheld']);
  return pass({ items }, ['repair menu only — approval gate on']);
}
export function strictReceiptRows(params: unknown): StrictResult<{
  rows: ReturnType<typeof receiptRows>;
}> {
  if (!isRec(params) || !optText(params.provider, 200)
    || (params.costUsd !== undefined && params.costUsd !== null
      && !finiteIn(params.costUsd, 0, 10_000))
    || (params.stagesTotal !== undefined && !intIn(params.stagesTotal, 1, 1000))
    || (params.stagesDone !== undefined
      && !intIn(params.stagesDone, 0, (params.stagesTotal as number) ?? 1000))
    || (params.repairs !== undefined && (!Array.isArray(params.repairs)
      || params.repairs.length > 50
      || params.repairs.some((r) => !textGate(r, 300))))
    || (params.sampleSize !== undefined && params.sampleSize !== null
      && !intIn(params.sampleSize, 1, 100_000))
    || (params.licence !== undefined
      && !['recorded', 'check', 'unknown'].includes(params.licence as string))) {
    return block(['receipt corrupt/Infinity/over-total/sensitive — owner echoes phone provider/repairs, $Infinity, 99/2 stages, Measured n=Infinity']);
  }
  const rows = tryOwner(() => receiptRows(params as never));
  if (!rows || !outGate(rows, 50_000)) return block(['receipt failed/sensitive — withheld']);
  return pass({ rows }, ['receipt only — missing stays not recorded']);
}

// 4. reworkPlanner — NaN/negative/fractional attempt
// loops unbounded; lint text echoed into fixes.
export function strictPlanRework(params: unknown): StrictResult<{
  plan: ReturnType<typeof planRework>;
}> {
  if (!isRec(params) || !intIn(params.attempt, 0, 2)
    || !Array.isArray(params.lintFailures) || params.lintFailures.length > 50
    || params.lintFailures.some((f) => !textGate(f, 500))
    || typeof params.pacingFailed !== 'boolean'
    || (params.critiqueScore !== undefined
      && !finiteIn(params.critiqueScore, 0, 10))
    || (params.hookWords !== undefined && !intIn(params.hookWords, 0, 1000))) {
    return block(['rework inputs corrupt/NaN/negative/sensitive/guarantee — owner allows NaN/negative attempts unbounded and echoes lint text, throws on null']);
  }
  const plan = tryOwner(() => planRework(params as never));
  if (!plan || !outGate(plan, 50_000)
    || !intIn(plan.nextAttempt, 0, 2)) {
    return block(['rework plan failed — manual decision needed']);
  }
  return pass({ plan },
    plan.allowed ? ['bounded rework only — re-lint, re-critique, human approval']
      : ['rework not allowed — person decides']);
}

// 5. editGrammarOptimiser — NaN throws RangeError,
// 0-scene/Infinity feasible with NaN pacing, huge DP.
const allocGate = (p: unknown): p is Record<string, unknown> => isRec(p)
  && finiteIn(p.totalSec, 1, 600) && intIn(p.sceneCount, 1, 100)
  && finiteIn(p.targetShotSec, 0.1, 60)
  && (p.hookMaxSec === undefined || finiteIn(p.hookMaxSec, 0.1, 600))
  && (p.minSceneSec === undefined || finiteIn(p.minSceneSec, 0.1, 60))
  && (p.maxSceneSec === undefined || finiteIn(p.maxSceneSec, 0.1, 600))
  && ((p.minSceneSec as number | undefined) ?? 0.5)
    <= ((p.maxSceneSec as number | undefined) ?? (p.totalSec as number))
  && (p.beatWeight === undefined || finiteIn(p.beatWeight, 0, 100))
  && (p.beatTimesSec === undefined || (Array.isArray(p.beatTimesSec)
    && p.beatTimesSec.length <= 500
    && p.beatTimesSec.every((b) => finiteIn(b, 0, p.totalSec as number))));
const allocOutOk = (r: { feasible: boolean; pacingMse: number;
  durationsSec: number[] } | null): boolean => !!r
  && r.durationsSec.every((d) => finiteIn(d, 0, 600))
  && (!r.feasible || (r.durationsSec.length > 0
    && finiteIn(r.pacingMse, 0, 1e6)));
export function strictOptimiseSceneDurations(params: unknown): StrictResult<{
  result: ReturnType<typeof optimiseSceneDurations>;
}> {
  if (!allocGate(params)) {
    return block(['allocation corrupt/NaN/Infinity/huge — owner throws RangeError on NaN total, reads 0-scene feasible, huge totals allocate unbounded DP']);
  }
  const result = tryOwner(() => optimiseSceneDurations(params as never));
  if (!allocOutOk(result) || !outGate(result, 50_000)) {
    return block(['allocation failed/non-finite — durations unmeasured']);
  }
  return pass({ result: result as never },
    result?.feasible ? ['duration plan only — approval gate on']
      : ['infeasible constraints — no durations claimed']);
}
export function strictEqualSplitBaseline(params: unknown): StrictResult<{
  result: ReturnType<typeof equalSplitBaseline>;
}> {
  if (!allocGate(params)) {
    return block(['baseline corrupt/NaN/Infinity — owner reads Infinity/0-scene feasible with NaN pacing']);
  }
  const result = tryOwner(() => equalSplitBaseline(params as never));
  if (!allocOutOk(result) || !outGate(result, 50_000)) {
    return block(['baseline failed/non-finite — unmeasured']);
  }
  return pass({ result: result as never }, ['baseline only — not a pacing claim']);
}

// 6. uxNav — mutable tables, unknown sub-tab silently
// defaults, plainError/setup echo, null throws.
const SUBTAB_IDS = ['batch', 'upload', 'agency', 'modes',
  'reframe', 'brand', 'schedule'];
export function strictProductionSubTab(params: unknown): StrictResult<{
  tab: ReturnType<typeof productionSubTab>;
}> {
  if (!isRec(params) || !SUBTAB_IDS.includes(params.id as string)) {
    return block(['sub-tab id corrupt/unknown — owner silently defaults to upload and returns the mutable table row']);
  }
  const tab = tryOwner(() => productionSubTab(params.id as never));
  if (!tab || !outGate(tab, 10_000)) return block(['sub-tab failed — navigation unmeasured']);
  return pass({ tab: { ...tab } }, ['copy returned — shared nav table not handed out']);
}
export function strictCountDraftsWaiting(params: unknown): StrictResult<{
  result: ReturnType<typeof countDraftsWaiting>;
}> {
  const arr = (v: unknown): boolean => v === undefined
    || (Array.isArray(v) && v.length <= 10_000
      && v.every((r) => isRec(r)
        && (r.approvalStatus === undefined || textGate(r.approvalStatus, 80))
        && (r.status === undefined || textGate(r.status, 80))));
  if (!isRec(params) || !arr(params.reelRuns)
    || !arr(params.uploadReels) || !arr(params.agencyClipDrafts)) {
    return block(['draft queues corrupt/oversize — owner throws on null workspace']);
  }
  const result = tryOwner(() => countDraftsWaiting(params as never));
  if (!result || !outGate(result, 10_000)) return block(['draft count failed — queue unmeasured']);
  return pass({ result }, ['queue count only — nothing approved by counting']);
}
export function strictPlainError(params: unknown): StrictResult<{ text: string }> {
  if (!isRec(params) || !textGate(params.message, 2000)) {
    return block(['error corrupt/sensitive/guarantee — owner echoes phone error text verbatim, throws on null']);
  }
  const text = tryOwner(() => plainError(params.message as string));
  if (!text || !outGate(text, 10_000)) return block(['plain error failed/sensitive — withheld']);
  return pass({ text });
}
export function strictPlainSetupSummary(params: unknown): StrictResult<{
  groups: ReturnType<typeof plainSetupSummary>;
}> {
  if (!isRec(params) || !Array.isArray(params.checks)
    || params.checks.length > 200
    || params.checks.some((c) => !isRec(c)
      || !['model', 'media', 'platform', 'tools', 'local_tool']
        .includes(c.category as string)
      || !['Working', 'Needs key', 'Failed', 'Unavailable']
        .includes(c.status as string)
      || !textGate(c.name, 200) || !optText(c.missingRequirement, 300))) {
    return block(['setup checks corrupt/garbage-status/sensitive — owner echoes phone name/missingRequirement and reads garbage status as optional, throws on null']);
  }
  const groups = tryOwner(() => plainSetupSummary(params.checks as never));
  if (!groups || !outGate(groups, 50_000)) {
    return block(['setup summary failed/sensitive — withheld']);
  }
  return pass({ groups }, ['secret names only — values never shown']);
}
export function strictNavSteps(params: unknown): StrictResult<{
  upload: ReturnType<typeof uploadStep>;
  agency: ReturnType<typeof agencyStep>;
}> {
  if (!isRec(params) || typeof params.hasFile !== 'boolean'
    || typeof params.hasDraft !== 'boolean'
    || !intIn(params.clientCount, 0, 100_000)
    || !intIn(params.libraryCount, 0, 100_000)
    || !intIn(params.clipCount, 0, 100_000)) {
    return block(['step inputs corrupt/NaN/truthy — step unmeasured']);
  }
  const upload = tryOwner(() => uploadStep(params as never));
  const agency = tryOwner(() => agencyStep(params as never));
  if (!upload || !agency) return block(['step failed — unmeasured']);
  return pass({ upload, agency });
}

// 7. uploadChecksum — hardened shape checks, but
// complete ignores duplicate/whole=chunk warnings and
// forged digests; sha256Hex throws on null (async, not
// wrapped here — guard validates shape/size binding).
const manifestGate = (m: unknown): boolean => isRec(m)
  && intIn(m.chunkSize, 1, 64 * 1024 * 1024)
  && intIn(m.totalChunks, 1, 10_000)
  && Array.isArray(m.chunkSha256)
  && m.chunkSha256.length === m.totalChunks
  && m.chunkSha256.every((d) => d === null || isValidSha256Hex(d))
  && (m.wholeFileSha256 === null || isValidSha256Hex(m.wholeFileSha256));
export function strictManifestComplete(params: unknown): StrictResult<{
  complete: boolean; warnings: string[];
}> {
  if (!isRec(params) || !manifestGate(params.manifest)
    || !intIn(params.sizeBytes, 1, 3 * 1024 * 1024 * 1024)) {
    return block(['manifest corrupt/oversize/size-unbound — completeness unmeasured, never complete on shape alone']);
  }
  const warnings = tryOwner(() => checksumManifestWarnings(params.manifest as never));
  const complete = tryOwner(() => manifestComplete(
    params.manifest as never, params.sizeBytes as number));
  if (complete === null || !warnings) return block(['manifest check failed — unmeasured']);
  if (complete && warnings.length) {
    return block(['manifest complete withheld — owner ignores duplicate/whole-equals-chunk warnings; verify parts are not spliced copies']);
  }
  return pass({ complete, warnings },
    complete ? ['digest shape/size bound only — bytes still verified on assembly']
      : ['manifest incomplete — re-send missing chunks']);
}
export function strictEmptyChecksumManifest(params: unknown): StrictResult<{
  manifest: ReturnType<typeof emptyChecksumManifest>;
}> {
  if (!isRec(params) || !intIn(params.sizeBytes, 1, 3 * 1024 * 1024 * 1024)
    || !intIn(params.chunkSize, 1, 64 * 1024 * 1024)
    || Math.ceil((params.sizeBytes as number)
      / (params.chunkSize as number)) > 10_000
    || (params.wholeFileSha256 !== undefined
      && params.wholeFileSha256 !== null
      && !isValidSha256Hex(params.wholeFileSha256))) {
    return block(['manifest plan corrupt/NaN/huge — no digest array allocated']);
  }
  const manifest = tryOwner(() => emptyChecksumManifest(
    params.sizeBytes as number, params.chunkSize as number,
    params.wholeFileSha256 as string | null | undefined));
  if (!manifest || manifest.totalChunks < 1) {
    return block(['manifest plan failed — unmeasured']);
  }
  return pass({ manifest }, ['plan only — no chunk verified yet']);
}
export function strictChunksNeedingResend(params: unknown): StrictResult<{
  indices: number[];
}> {
  if (!isRec(params) || !manifestGate(params.manifest)) {
    return block(['manifest corrupt — owner returns [] which reads as nothing missing; resend list unmeasured']);
  }
  const indices = tryOwner(() => chunksNeedingResend(params.manifest as never));
  if (!indices) return block(['resend list failed — unmeasured']);
  return pass({ indices },
    indices.length ? ['re-send listed chunks only'] : []);
}
export function strictVerifyChecksumHex(params: unknown): StrictResult<{
  match: boolean;
}> {
  if (!isRec(params) || !isValidSha256Hex(params.actualHex)
    || !isValidSha256Hex(params.expectedHex)) {
    return block(['digests corrupt/malformed — match unmeasured, never a pass']);
  }
  const match = tryOwner(() => verifyChecksumHex(
    params.actualHex, params.expectedHex));
  if (match === null) return block(['digest compare failed — unmeasured']);
  return pass({ match },
    match ? [] : ['digest mismatch — re-send, do not assemble']);
}

export const BATCH64_OWNER_FIXES: string[] = [
  '1. reviewFixRound2: exportQaGate/assetRightsGate must fail closed on empty/garbage-status/guarantee/clearance/spaced-non-commercial inputs instead of ok:true, and never throw on null checks/entries/licence; approvalLicenceGate must screen guarantee/clearance/invisible-split notes; deep-freeze PROFILE_COUNTS (as const is runtime-mutable).',
  '2. allSpheres: knowledgeConfidence must bound n/sources and never grant hardRuleAllowed on Infinity/forged counts without verified provenance; generationPreflight must reject NaN/Infinity durations and sensitive/guarantee hook/scene text instead of ok:true; readinessScorecard must screen signal label/detail echo; none may throw on null.',
  '3. v13Review: licenceStateFrom must not read guarantee/clearance/CC-BY-NC as recorded (and not throw on non-string); evidenceChip/receiptRows must bound sampleSize (Measured n=Infinity today); preRunCost/receiptRows must screen provider/repairs echo and NaN/Infinity/negative money; watchedGate must reject over-duration/NaN/garbage mode.',
  '4. reworkPlanner: planRework must require integer attempt 0..2 — NaN/negative/fractional attempts allow unbounded rework today — screen lintFailures echo into fixes, and not throw on null.',
  '5. editGrammarOptimiser: validate total/scene/target/beats/weights at source — NaN total throws RangeError, 0-scene and Infinity read feasible with NaN pacingMse, huge totals allocate an unbounded DP grid.',
  '6. uxNav: deep-freeze NAV_TABS/PRODUCTION_SUBTABS/HOME_ACTIONS and return copies; productionSubTab must not silently default unknown ids; plainError/plainSetupSummary must screen sensitive echo and garbage statuses; countDraftsWaiting/plainError/plainSetupSummary must not throw on null.',
  '7. uploadChecksum: residual — manifestComplete must incorporate checksumManifestWarnings (duplicate/whole-equals-chunk digests read complete today) and require size binding; sha256Hex must degrade definedly on non-Uint8Array instead of throwing; chunksNeedingResend corrupt [] must be distinguishable from nothing-missing.',
];

export type Batch64QuotaLane = 'critique' | 'stt';
export interface Batch64QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch64QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch64QuotaLane[], licenceNote: string): Batch64QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH64_HUNT_QUALITY_SPECS: Batch64QualitySpec[] = [
  spec('harbour-crane-hook-lift-reveal', 'hook/creator material',
    ['critique'], 'creator-owned harbour footage; any stock licence verbatim, never cleared'),
  spec('theatre-fly-tower-drop-reveal', 'retention/sound-off',
    ['stt', 'critique'], 'creator-owned theatre footage; any stock licence verbatim, never cleared'),
  spec('apiary-frame-lift-reveal', 'originality/saveability',
    ['critique'], 'creator-owned apiary footage; any stock licence verbatim, never cleared'),
  spec('glacier-crevasse-bridge-cross-reveal', 'hook/retention',
    ['critique'], 'creator-owned glacier footage; any stock licence verbatim, never cleared'),
];
