// Batch 54 hunt — guards + new quality option names.
// Hunted fresh (not batches 40-53): briefCrossCheck,
// fundamentalsJudge, generationQuality, creativeEngine, editPlan,
// improvementSuggestions, knowledgeEvidence. Probes temp-dir only,
// fake numbers; no ledger/store/data, no provider/network calls.
// Guards only: owners NOT edited; BATCH54_OWNER_FIXES ranks source
// fixes. Dry, fail-closed, providerCalls 0, publishes false,
// licence verbatim, approval gate untouched. Options NAMES ONLY.
import {
  buildReelDisclosureManifest, checkAsciBrandDisclosure,
  validateMaterialLicence,
} from '../src/lib/briefCrossCheck';
import {
  CORE_DIMENSIONS, FUNDAMENTALS_DIMENSIONS, fundamentalsGate,
  scoreFundamentals,
} from '../src/lib/fundamentalsJudge';
import {
  checkCaptionVoiceMismatch, DEFAULT_PACING_BAND, enforcePacingPlan,
  PACING_TOTAL_RANGE_SEC, pacingAcceptance, resolvePacingPlan,
  visionStatusLabel,
} from '../src/lib/generationQuality';
import {
  captionChunks, creativeEnginePromptBlock, HOOK_ARCHETYPES,
  hookFeatureScore, SCRIPT_STRUCTURES, sendTriggerLine,
} from '../src/lib/creativeEngine';
import {
  compileEditPlan, editPlanFingerprint, validateEditPlan,
} from '../src/lib/editPlan';
import {
  buildImprovementSuggestions, EMPTY_SUGGESTION_STATE,
  parseSuggestionState, recordSuggestionDecision,
} from '../src/lib/improvementSuggestions';
import {
  auditKnowledgeSampleSize, classifyKnowledgeEvidence,
  evidenceForEntry,
} from '../src/lib/knowledgeEvidence';
import type { QuotaLane } from './quotaBudget';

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
const CLEARANCE = /\b(licence cleared|license cleared|commercial use allowed|own all rights|all rights owned|rights cleared|cleared for commercial)\b/i;
const GUARANTEE = /\bguarantee[ds]?\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !/[\r\n]/.test(v);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const deepTextSafe = (v: unknown, depth = 0): boolean => {
  if (depth > 6) return false;
  if (typeof v === 'string') {
    return v.length <= 4000 && !INVISIBLE.test(v)
      && !sensitiveHit(v.replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z?/g, '')
        .replace(/\b[A-Z_]*API_KEY\b/g, ''))
      && !INJECTION.test(v) && !CLEARANCE.test(v);
  }
  if (Array.isArray(v)) return v.length <= 500 && v.every((x) => deepTextSafe(x, depth + 1));
  if (isRec(v)) {
    const keys = Object.keys(v);
    return keys.length <= 100
      && keys.every((k) => !['__proto__', 'constructor', 'prototype'].includes(k))
      && Object.values(v).every((x) => deepTextSafe(x, depth + 1));
  }
  return v === null || v === undefined || typeof v === 'boolean' || fin(v);
};

// 1. briefCrossCheck — WORST: "licence cleared / own all rights",
// invisible-split Non-Commercial, and editorial/internal-only prose
// all validate commercialAllowed:true; disclosure manifest exports
// phone title/handle/voice, email disclosure, clearance note and
// NaN/Infinity costs verbatim (voiceCloned:true silently rewritten
// false); ASCI check passes empty text and "not #ad"; null throws.
const RESTRICTIVE = /(non[\s-]?commercial|editorial use|internal only|personal use|no ads|verify|unknown|tbd|free tier|elevenlabs free)/i;
const licenceGate = (a: unknown): boolean =>
  isRec(a) && textGate(a.source, 500) && textGate(a.creatorCredit, 300)
  && textGate(a.licence, 500) && typeof a.commercialAllowed === 'boolean'
  && !CLEARANCE.test(a.licence as string)
  && !(a.commercialAllowed && RESTRICTIVE.test(a.licence as string));
export function strictValidateMaterialLicence(params: unknown): StrictResult<{
  result: ReturnType<typeof validateMaterialLicence>;
}> {
  if (!isRec(params) || !licenceGate(params.asset)) {
    return block(['material licence corrupt/restrictive/clearance prose — owner validates cleared, invisible-split non-commercial and editorial-only licences as commercial']);
  }
  const result = tryOwner(() => validateMaterialLicence(params.asset as never));
  if (!result?.valid) return block(['material licence invalid — commercial use withheld']);
  return pass({ result }, ['licence text verbatim — not a rights clearance']);
}
export function strictCheckAsciDisclosure(params: unknown): StrictResult<{
  result: ReturnType<typeof checkAsciBrandDisclosure>;
}> {
  if (!isRec(params) || !textGate(params.replyText, 2000)
    || /\b(not|no|never)\s+(#ad|disclosure)\b/i.test(params.replyText)) {
    return block(['brand reply empty/negated disclosure — owner passes empty text and "not #ad" as disclosed']);
  }
  const result = tryOwner(() => checkAsciBrandDisclosure(params.replyText as string));
  if (!result?.hasDisclosure) return block(['ASCI disclosure missing — reply withheld']);
  return pass({ result });
}
export function strictBuildDisclosureManifest(params: unknown): StrictResult<{
  manifest: Record<string, unknown>;
}> {
  if (!isRec(params) || !isRec(params.run) || !Array.isArray(params.materials)
    || params.materials.length > 500 || !textGate(params.creatorHandle, 80)
    || !deepTextSafe(params.run) || !deepTextSafe(params.materials)) {
    return block(['manifest input corrupt/sensitive — owner exports phone/email/clearance text verbatim']);
  }
  const run = params.run;
  if (!isRec(run.aiDisclosure) || run.aiDisclosure.voiceCloned !== false
    || typeof run.aiDisclosure.usesAiVisuals !== 'boolean'
    || typeof run.aiDisclosure.usesAiVoice !== 'boolean'
    || !fin(run.totalCostUsd) || run.totalCostUsd < 0
    || !fin(run.totalCostInr) || run.totalCostInr < 0
    || params.materials.some((m) => isRec(m) && m.commercialAllowed === true && !licenceGate(m))) {
    return block(['manifest facts forged — owner rewrites voiceCloned true to false and exports NaN/Infinity costs']);
  }
  const manifest = tryOwner(() => buildReelDisclosureManifest(
    run as never, params.materials as never, params.creatorHandle as string));
  if (!manifest || !deepTextSafe(manifest)) {
    return block(['disclosure manifest failed/sensitive — withheld']);
  }
  return pass({ manifest }, ['handover metadata only — approval required, licence verbatim']);
}

// 2. fundamentalsJudge — forged 99/Infinity/string scores clamp to
// a 10/10 fundamentals PASS; dimensions/core list mutable; null
// throws instead of an unmeasured verdict.
const FUND_SNAPSHOT = JSON.stringify([FUNDAMENTALS_DIMENSIONS, CORE_DIMENSIONS]);
const fundTablesOk = () =>
  JSON.stringify([FUNDAMENTALS_DIMENSIONS, CORE_DIMENSIONS]) === FUND_SNAPSHOT;
const score010 = (v: unknown): boolean => fin(v) && v >= 0 && v <= 10;
export function strictScoreFundamentals(params: unknown): StrictResult<{
  result: ReturnType<typeof scoreFundamentals>;
}> {
  if (!fundTablesOk()) return block(['fundamentals dimensions/core mutated — gate withheld']);
  if (!isRec(params) || !isRec(params.input) || !deepTextSafe(params.input)) {
    return block(['fundamentals input corrupt/sensitive — withheld']);
  }
  const i = params.input;
  const optScore = (v: unknown) => v === undefined || v === null || score010(v);
  if (!Array.isArray(i.scenes) || i.scenes.length === 0 || i.scenes.length > 100
    || i.scenes.some((s) => !isRec(s) || !fin(s.durationSec)
      || s.durationSec <= 0 || s.durationSec > 60)
    || !optScore(i.gradeScore) || !optScore(i.finishScore) || !optScore(i.motionScore)
    || (i.captionCoverage !== undefined
      && (!fin(i.captionCoverage) || i.captionCoverage < 0 || i.captionCoverage > 1))
    || (i.hasBgm !== undefined && typeof i.hasBgm !== 'boolean')
    || (i.hasSfx !== undefined && typeof i.hasSfx !== 'boolean')) {
    return block(['fundamentals scores/durations forged — owner clamps 99/Infinity supplied scores to measured 10']);
  }
  const result = tryOwner(() => scoreFundamentals(i as never));
  if (!result) return block(['fundamentals scoring failed — unmeasured']);
  return pass({ result }, ['heuristic read — approval gate on']);
}
export function strictFundamentalsGate(params: unknown): StrictResult<{
  result: ReturnType<typeof fundamentalsGate>;
}> {
  if (!fundTablesOk()) return block(['fundamentals dimensions/core mutated — gate withheld']);
  if (!isRec(params) || !isRec(params.scores)
    || CORE_DIMENSIONS.some((d) => !score010((params.scores as Record<string, unknown>)[d]))
    || Object.values(params.scores).some((v) => v !== null && !score010(v))) {
    return block(['fundamentals scores forged/missing core — owner passes 99 and string scores at overall 10']);
  }
  const result = tryOwner(() => fundamentalsGate(params.scores as never));
  if (!result) return block(['fundamentals gate failed — withheld']);
  return pass({ result }, result.pass ? ['fundamentals pass is not approval'] : []);
}

// 3. generationQuality — forged pacing plan (100s/scene) reads
// pacing PASS; enforcePacingPlan hangs on maxVoiceWordsPerScene 0;
// caption check echoes a phone voiceover; vision label echoes a
// phone/clearance model name; pacing constants mutable; null throws.
const PACING_SNAPSHOT = JSON.stringify([PACING_TOTAL_RANGE_SEC, DEFAULT_PACING_BAND]);
const pacingTablesOk = () =>
  JSON.stringify([PACING_TOTAL_RANGE_SEC, DEFAULT_PACING_BAND]) === PACING_SNAPSHOT;
const planGate = (p: unknown): boolean =>
  isRec(p) && fin(p.perSceneSec) && p.perSceneSec >= 1.5 && p.perSceneSec <= 8.5
  && Number.isInteger(p.targetSceneCount)
  && (p.targetSceneCount as number) >= 3 && (p.targetSceneCount as number) <= 12
  && fin(p.targetTotalSec)
  && Math.abs(p.targetTotalSec - p.perSceneSec * (p.targetSceneCount as number)) <= 0.11
  && Number.isInteger(p.maxVoiceWordsPerScene)
  && (p.maxVoiceWordsPerScene as number) >= 1 && (p.maxVoiceWordsPerScene as number) <= 30;
const scenesGate = (s: unknown): boolean =>
  Array.isArray(s) && s.length > 0 && s.length <= 100 && deepTextSafe(s)
  && s.every((x) => isRec(x) && fin(x.durationSec)
    && x.durationSec > 0 && x.durationSec <= 60);
export function strictResolvePacingPlan(params: unknown): StrictResult<{
  result: ReturnType<typeof resolvePacingPlan>;
}> {
  if (!pacingTablesOk()) return block(['pacing constants mutated — plan withheld']);
  const opt = (v: unknown) => v === undefined || v === null
    || (fin(v) && v >= 0.5 && v <= 20);
  if (!isRec(params) || !opt(params.learnedAvgShotLengthSec)
    || !opt(params.targetPacingSec)) {
    return block(['pacing inputs corrupt/absurd — owner silently clamps 1000s shots into a plan']);
  }
  const result = tryOwner(() => resolvePacingPlan(params as never));
  if (!result || !planGate(result.plan)) return block(['pacing plan failed — withheld']);
  return pass({ result });
}
export function strictPacingAcceptance(params: unknown): StrictResult<{
  result: ReturnType<typeof pacingAcceptance>;
}> {
  if (!pacingTablesOk() || !isRec(params) || !scenesGate(params.scenes)
    || !planGate(params.plan)) {
    return block(['pacing acceptance forged — owner passes a hand-built 100s/scene plan']);
  }
  const result = tryOwner(() => pacingAcceptance(
    params.scenes as never, params.plan as never));
  if (!result) return block(['pacing acceptance failed — unmeasured']);
  return pass({ result }, result.passed ? [] : ['pacing not accepted — repair before approval']);
}
export function strictEnforcePacingPlan(params: unknown): StrictResult<{
  result: ReturnType<typeof enforcePacingPlan>;
}> {
  if (!isRec(params) || !scenesGate(params.scenes) || !planGate(params.plan)) {
    return block(['pacing enforce forged — owner hangs on a zero voice-word budget']);
  }
  const result = tryOwner(() => enforcePacingPlan(
    params.scenes as never, params.plan as never));
  if (!result) return block(['pacing enforce failed — withheld']);
  return pass({ result });
}
export function strictCaptionVoiceCheck(params: unknown): StrictResult<{
  issues: ReturnType<typeof checkCaptionVoiceMismatch>;
}> {
  if (!isRec(params) || !textGate(params.onScreenCaption, 500)
    || !textGate(params.voiceoverLine, 1000)
    || GUARANTEE.test(params.voiceoverLine)) {
    return block(['caption/voice corrupt/sensitive — owner echoes the phone voiceover in its issue reason']);
  }
  const issues = tryOwner(() => checkCaptionVoiceMismatch(
    params.onScreenCaption as string, params.voiceoverLine as string));
  if (!issues) return block(['caption/voice check failed — withheld']);
  return pass({ issues });
}
export function strictVisionStatusLabel(params: unknown): StrictResult<{ label: string }> {
  if (!isRec(params) || !isRec(params.report)
    || typeof params.report.visionModelUsed !== 'string'
    || !/^[A-Za-z0-9._-]{1,80}$/.test(params.report.visionModelUsed)
    || !Array.isArray(params.report.frames) || params.report.frames.length > 500
    || params.report.frames.some((f) => !isRec(f)
      || (f.visionModel !== undefined
        && (typeof f.visionModel !== 'string'
          || !/^[A-Za-z0-9._-]{1,80}$/.test(f.visionModel))))) {
    return block(['vision report forged — owner echoes a phone/clearance model name as the vision label']);
  }
  const label = tryOwner(() => visionStatusLabel(params.report as never));
  if (!label || sensitiveHit(label)) return block(['vision label failed — withheld']);
  return pass({ label });
}

// 4. creativeEngine — captionChunks(maxWords 0) never terminates;
// archetypes/structures mutable; guaranteed phone hook scores 67,
// send-trigger and A/B variants echo it; NaN word budget; null throws.
const CREATIVE_SNAPSHOT = JSON.stringify([HOOK_ARCHETYPES, SCRIPT_STRUCTURES]);
const creativeTablesOk = () =>
  JSON.stringify([HOOK_ARCHETYPES, SCRIPT_STRUCTURES]) === CREATIVE_SNAPSHOT;
export function strictCaptionChunks(params: unknown): StrictResult<{ chunks: string[] }> {
  if (!isRec(params) || !textGate(params.caption, 500)
    || !Number.isInteger(params.maxWords)
    || (params.maxWords as number) < 1 || (params.maxWords as number) > 12) {
    return block(['caption chunking corrupt — owner loops forever on maxWords 0']);
  }
  const chunks = tryOwner(() => captionChunks(
    params.caption as string, params.maxWords as number));
  if (!chunks?.length) return block(['caption chunking failed — withheld']);
  return pass({ chunks });
}
export function strictHookFeatureScore(params: unknown): StrictResult<{
  result: ReturnType<typeof hookFeatureScore>;
}> {
  if (!creativeTablesOk()) return block(['hook archetypes/structures mutated — read withheld']);
  if (!isRec(params) || !textGate(params.hook, 300) || GUARANTEE.test(params.hook)
    || (params.overlay !== undefined && !textGate(params.overlay, 300))) {
    return block(['hook corrupt/sensitive/guarantee — owner scores a guaranteed phone hook 67']);
  }
  const result = tryOwner(() => hookFeatureScore(
    params.hook as string, params.overlay as string | undefined));
  if (!result) return block(['hook feature read failed — withheld']);
  return pass({ result }, ['craft features only — not a retention prediction']);
}
export function strictSendTriggerLine(params: unknown): StrictResult<{ line: string }> {
  if (!isRec(params) || !textGate(params.payoff, 300) || GUARANTEE.test(params.payoff)
    || (params.audience !== undefined && !textGate(params.audience, 120))) {
    return block(['send trigger corrupt/sensitive — owner echoes a guaranteed phone payoff verbatim']);
  }
  const line = tryOwner(() => sendTriggerLine(
    params.payoff as string, params.audience as string | undefined));
  if (!line || sensitiveHit(line)) return block(['send trigger failed — withheld']);
  return pass({ line }, ['hypothesis until Insights confirm']);
}
export function strictCreativePromptBlock(params: unknown): StrictResult<{ block: string }> {
  if (!creativeTablesOk() || !isRec(params) || !isRec(params.plan)
    || !Number.isInteger(params.plan.targetSceneCount)
    || (params.plan.targetSceneCount as number) < 1
    || (params.plan.targetSceneCount as number) > 50
    || !fin(params.plan.targetTotalSec) || params.plan.targetTotalSec <= 0
    || params.plan.targetTotalSec > 600
    || !fin(params.plan.perSceneSec) || params.plan.perSceneSec <= 0
    || params.plan.perSceneSec > 60
    || (params.topic !== undefined && !textGate(params.topic, 300))
    || (params.format !== undefined && !textGate(params.format, 80))) {
    return block(['creative prompt inputs corrupt/sensitive — withheld']);
  }
  const text = tryOwner(() => creativeEnginePromptBlock(params.plan as never, {
    topic: params.topic as string | undefined,
    format: params.format as string | undefined,
  }));
  if (!text || sensitiveHit(text)) return block(['creative prompt failed — withheld']);
  return pass({ block: text });
}

// 5. editPlan — canonical form/fingerprint/compile happily bind a
// phone title, Infinity/NaN timings and an "approved" param;
// compile emits steps despite validation errors; null throws.
const nodeGate = (n: unknown): boolean =>
  isRec(n) && textGate(n.techniqueId, 80) && isRec(n.params)
  && Object.keys(n.params).every((k) => !/^(approved|approval|publish|autoPublish)$/i.test(k))
  && deepTextSafe(n.params);
const editPlanGate = (p: unknown): boolean =>
  isRec(p) && p.version === 1 && textGate(p.formatId, 80)
  && textGate(p.title, 300) && !GUARANTEE.test(p.title as string)
  && Array.isArray(p.scenes) && p.scenes.length > 0 && p.scenes.length <= 200
  && new Set(p.scenes.map((s) => (isRec(s) ? s.id : null))).size === p.scenes.length
  && p.scenes.every((s) => isRec(s) && textGate(s.id, 80)
    && fin(s.startSec) && s.startSec >= 0 && s.startSec <= 3600
    && fin(s.durationSec) && s.durationSec > 0 && s.durationSec <= 120
    && Array.isArray(s.techniques) && s.techniques.length <= 100
    && s.techniques.every(nodeGate))
  && Array.isArray(p.globalTechniques) && p.globalTechniques.length <= 100
  && p.globalTechniques.every(nodeGate)
  && p.globalTechniques.some((n) => isRec(n)
    && n.techniqueId === 'export-approval-gate');
export function strictValidateEditPlan(params: unknown): StrictResult<{
  issues: ReturnType<typeof validateEditPlan>;
}> {
  if (!isRec(params) || !editPlanGate(params.plan)) {
    return block(['edit plan corrupt/sensitive/no approval gate — owner misses Infinity duration and phone title']);
  }
  const issues = tryOwner(() => validateEditPlan(params.plan as never));
  if (!issues) return block(['edit plan validation failed — withheld']);
  return pass({ issues },
    issues.some((i) => i.severity === 'error') ? ['plan has errors — do not compile'] : []);
}
export function strictCompileEditPlan(params: unknown): StrictResult<{
  result: ReturnType<typeof compileEditPlan>;
}> {
  if (!isRec(params) || !editPlanGate(params.plan)) {
    return block(['edit plan corrupt/sensitive — owner compiles steps carrying a phone note and approved param']);
  }
  const issues = tryOwner(() => validateEditPlan(params.plan as never));
  if (!issues || issues.some((i) => i.severity === 'error')) {
    return block(['edit plan has validation errors — compile withheld, approval gate on']);
  }
  const result = tryOwner(() => compileEditPlan(params.plan as never));
  if (!result || !deepTextSafe(result.steps.map((s) => ({
    techniqueId: s.techniqueId, sceneId: s.sceneId ?? null, params: s.params,
  })))) {
    return block(['edit plan compile failed/sensitive — withheld']);
  }
  return pass({ result }, ['compiled plan only — human approval required']);
}
export function strictEditPlanFingerprint(params: unknown): StrictResult<{
  fingerprint: string;
}> {
  if (!isRec(params) || !editPlanGate(params.plan)) {
    return block(['edit plan corrupt/sensitive — owner fingerprints phone/Infinity plans for approval binding']);
  }
  const fingerprint = tryOwner(() => editPlanFingerprint(params.plan as never));
  if (!fingerprint) return block(['edit plan fingerprint failed — withheld']);
  return pass({ fingerprint }, ['fingerprint binds content — it is not approval']);
}

// 6. improvementSuggestions — phone provider name becomes the
// suggestion title/why; phone/email ids persist in dismiss state;
// EMPTY_SUGGESTION_STATE mutable; record decision throws on null.
const EMPTY_SNAPSHOT = JSON.stringify(EMPTY_SUGGESTION_STATE);
const idGate = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9:_-]{1,120}$/.test(v) && !sensitiveHit(v);
const stateGate = (s: unknown): boolean =>
  isRec(s) && Array.isArray(s.dismissed) && Array.isArray(s.accepted)
  && s.dismissed.length <= 500 && s.accepted.length <= 500
  && [...s.dismissed, ...s.accepted].every(idGate);
export function strictBuildImprovementSuggestions(params: unknown): StrictResult<{
  suggestions: ReturnType<typeof buildImprovementSuggestions>;
}> {
  if (JSON.stringify(EMPTY_SUGGESTION_STATE) !== EMPTY_SNAPSHOT) {
    return block(['EMPTY_SUGGESTION_STATE mutated — suggestions withheld']);
  }
  if (!isRec(params) || !isRec(params.input) || !Array.isArray(params.input.runs)
    || params.input.runs.length > 200) {
    return block(['suggestion signals corrupt — feed withheld']);
  }
  const { handledIds, ...rest } = params.input;
  const handled = handledIds === undefined ? []
    : handledIds instanceof Set ? [...handledIds]
      : Array.isArray(handledIds) ? handledIds : null;
  if (!handled || handled.length > 500 || !handled.every(idGate)
    || !deepTextSafe(rest)) {
    return block(['suggestion signals sensitive — owner titles a suggestion with a phone provider name']);
  }
  const suggestions = tryOwner(() => buildImprovementSuggestions(params.input as never));
  if (!suggestions || !deepTextSafe(suggestions)) {
    return block(['suggestions failed/sensitive — withheld']);
  }
  return pass({ suggestions }, ['advisory only — accepting never approves or posts']);
}
export function strictParseSuggestionState(params: unknown): StrictResult<{
  state: ReturnType<typeof parseSuggestionState>;
}> {
  if (!isRec(params) || typeof params.raw !== 'string'
    || params.raw.length > 50_000 || INVISIBLE.test(params.raw)) {
    return block(['suggestion state corrupt/oversized — withheld']);
  }
  const parsed = tryOwner(() => JSON.parse(params.raw as string) as unknown);
  if (!stateGate(parsed)) {
    return block(['suggestion state forged — owner persists phone/email ids as handled']);
  }
  const state = tryOwner(() => parseSuggestionState(params.raw as string));
  if (!state) return block(['suggestion state parse failed — withheld']);
  return pass({ state });
}
export function strictRecordSuggestionDecision(params: unknown): StrictResult<{
  state: ReturnType<typeof recordSuggestionDecision>;
}> {
  if (!isRec(params) || !stateGate(params.state) || !idGate(params.id)
    || !['dismissed', 'accepted'].includes(params.decision as string)) {
    return block(['suggestion decision corrupt — owner throws on null state and records phone ids']);
  }
  const state = tryOwner(() => recordSuggestionDecision(
    params.state as never, params.id as string, params.decision as never));
  if (!state) return block(['suggestion decision failed — withheld']);
  return pass({ state }, ['dismiss/accept is navigation only — not approval']);
}

// 7. knowledgeEvidence — agreeing forged fields (name+keyword+
// provenance n=99999, phone in provenance) read constraint-eligible
// with no provenance verification; hardConstraint:false mitigates.
export function strictClassifyKnowledgeEvidence(params: unknown): StrictResult<{
  evidence: ReturnType<typeof classifyKnowledgeEvidence>;
}> {
  if (!isRec(params) || !Number.isSafeInteger(params.n)
    || (params.n as number) < 1 || (params.n as number) > 100_000
    || ((params.n as number) > 9 && params.provenanceAttested !== true)) {
    return block(['knowledge n corrupt/unattested — owner marks a bare n=100000 constraint-eligible']);
  }
  const evidence = tryOwner(() => classifyKnowledgeEvidence(params.n as number));
  if (!evidence || evidence.hardConstraint !== false) {
    return block(['knowledge evidence failed — unmeasured']);
  }
  return pass({ evidence },
    (params.n as number) > 9 ? ['attested n — still a suggestion until promoted'] : []);
}
export function strictEvidenceForEntry(params: unknown): StrictResult<{
  evidence: ReturnType<typeof evidenceForEntry>;
}> {
  if (!isRec(params) || !isRec(params.entry) || !deepTextSafe(params.entry)) {
    return block(['knowledge entry corrupt/sensitive — owner ignores a phone in provenance']);
  }
  const audit = tryOwner(() => auditKnowledgeSampleSize(params.entry as never));
  if (!audit || audit.blocks.length > 0
    || (audit.n !== null && audit.n > 9 && params.provenanceAttested !== true)) {
    return block(['knowledge entry n conflicting/unattested — agreeing forged n=99999 fields read constraint-eligible']);
  }
  const evidence = tryOwner(() => evidenceForEntry(params.entry as never));
  if (!evidence) return block(['knowledge evidence failed — unmeasured']);
  return pass({ evidence }, ['cite n verbatim — never a hard constraint']);
}

export const BATCH54_OWNER_FIXES: string[] = [
  '1. briefCrossCheck: restrictive/clearance licence prose must fail commercialAllowed (incl. invisible-split non-commercial, editorial/internal-only), manifest must screen sensitive text, reject voiceCloned:true and non-finite costs, ASCI check must fail empty/negated disclosure, null-safe — today all pass/export verbatim.',
  '2. fundamentalsJudge: supplied scores must be exact finite 0-10 (99/Infinity/string currently clamp to a 10/10 PASS), freeze dimensions/core list, null-safe unmeasured verdicts.',
  '3. generationQuality: pacing acceptance must recompute/validate the plan (forged 100s/scene passes today), enforce must reject zero voice-word budget instead of hanging, caption/vision outputs must not echo phone text, freeze pacing constants, null-safe.',
  '4. creativeEngine: captionChunks must bound maxWords (0 loops forever), freeze archetypes/structures, screen guarantee/phone hooks and send triggers, finite word budgets, null-safe.',
  '5. editPlan: validate/canonical/fingerprint/compile must reject sensitive text, non-finite timings and approval params, and compile must refuse plans with validation errors instead of emitting steps.',
  '6. improvementSuggestions: screen provider/run text before titling suggestions, validate persisted handled ids, freeze EMPTY_SUGGESTION_STATE, null-safe record decision.',
  '7. knowledgeEvidence: n>9 needs verified provenance before constraint-eligible (agreeing forged n=99999 fields pass today), screen provenance text.',
];

export interface Batch54QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch54QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH54_HUNT_QUALITY_SPECS: Batch54QualitySpec[] = [
  spec('microwave-door-pop-open', 'hook/sound-off',
    ['critique'], 'creator-owned microwave footage; any stock licence verbatim, never cleared'),
  spec('tent-flap-peel-back-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned tent footage; any stock licence verbatim, never cleared'),
  spec('vinyl-needle-drop-reveal', 'originality/saveability',
    ['critique'], 'creator-owned record-player footage; any stock licence verbatim, never cleared'),
  spec('aquarium-lid-lift-reveal', 'hook/creator material',
    ['critique'], 'creator-owned aquarium footage; any stock licence verbatim, never cleared'),
];
