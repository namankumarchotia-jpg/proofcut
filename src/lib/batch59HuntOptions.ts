// Batch 59 hunt — guards + new quality option names.
// Hunted fresh: mediaSourcing, multiReferenceBlend,
// critiqueRules, goldenSet, llmResilience,
// panelFixtureSampler, reelRecipe. Probes in-memory only,
// fake numbers; no ledger/store/data, no provider/network.
// Guards only: owners NOT edited; BATCH59_OWNER_FIXES ranks
// source fixes. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim, approval gate untouched.
// Options NAMES ONLY (batch60 builds them).
import {
  computeMusicDuckingGain, extractVisualSearchKeywords,
  formatAssetSourceAndLicence, isVideoMediaUrl,
  normalizeLicenceLabel, resolveArrangeDuckEnvelopeGain,
} from './mediaSourcing';
import {
  BLEND_DIMENSIONS, MULTI_REFERENCE_BLEND_VERSION, auditBlendPlan,
  blendReferenceStructures,
  planBlendedRecreation,
} from './multiReferenceBlend';
import {
  CRITIQUE_CALIBRATION_FIXTURES, buildTechnicalChecks,
  classifyCritiqueOutcome, evaluateStrangerCritique,
  runCritiqueCalibration, stanceBelowFloorBlockReason,
} from './critiqueRules';
import {
  GOLDEN_SET_CASES, buildAgreementReport, evaluateGoldenCase,
  runGoldenSet,
} from './goldenSet';
import {
  classifyError, computeBackoffMsDetailed, describeStageRecord,
  parseProviderError, runStageWithFallbackChain, summarizeAttempts,
} from './llmResilience';
import {
  sampleFixtureFromRun, samplePanelFixtures,
} from './panelFixtureSampler';
import {
  CAPTION_STYLE_MOODS, KEN_BURNS_MOODS, MOOD_TAG_WORDS,
  RECIPE_PRESET_IDS, RECIPE_PRESET_LABELS, TRANSITION_MOODS,
  createRecipe, overrideRecipe, suggestRecipePreset, validateRecipe,
} from './reelRecipe';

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
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const jsonGate = (v: unknown, max: number): string | null => {
  const text = tryOwner(() => JSON.stringify(v));
  return text && text.length <= max && !INVISIBLE.test(text)
    && !sensitiveHit(text) && !INJECTION.test(text)
    && !GUARANTEE.test(text) && !CLEARANCE.test(text) ? text : null;
};
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

// 1. critiqueRules — WORST: buildTechnicalChecks returns
// overallPassed:true and music-beat-sync 'pass' with a phone
// title/credit and clearance-prose licence, echoing phone
// caption/music verbatim; evaluateStrangerCritique PASSes a
// guarantee/clearance summary verbatim; stance reason quotes
// a phone note; stance/technical throw on null;
// CRITIQUE_CALIBRATION_FIXTURES is mutable.
const FIXTURE_SNAPSHOT = JSON.stringify(CRITIQUE_CALIBRATION_FIXTURES);
const fixturesIntact = (): boolean =>
  JSON.stringify(CRITIQUE_CALIBRATION_FIXTURES) === FIXTURE_SNAPSHOT;
const SCORE_FIELDS = [
  'hook2SecScore', 'soundOffReadabilityScore', 'voiceAuthenticityScore',
  'originalityVsSlopScore', 'audioMatchScore', 'nightComfortScore',
] as const;
export function strictEvaluateStrangerCritique(params: unknown): StrictResult<{
  result: ReturnType<typeof evaluateStrangerCritique>;
}> {
  if (!isRec(params)
    || SCORE_FIELDS.some((f) => !finiteIn(params[f], 1, 10))
    || ['strangerSummary', 'pictureReview', 'soundReview', 'suggestedFix',
      'reviewerModel', 'singleProviderNotice']
      .some((f) => !textGate(params[f], 2000))) {
    return block(['critique corrupt/sensitive/guarantee/clearance — owner PASSes a guarantee/clearance summary verbatim']);
  }
  const result = tryOwner(() => evaluateStrangerCritique(params as never));
  if (!result || !jsonGate(result, 50_000)) {
    return block(['critique failed/sensitive — withheld']);
  }
  return pass({ result },
    result.verdict === 'PASS' ? ['critique pass only — human approval gate on']
      : ['critique FAIL — not approvable']);
}
export function strictBuildTechnicalChecks(params: unknown): StrictResult<{
  result: ReturnType<typeof buildTechnicalChecks>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length === 0 || params.scenes.length > 100
    || params.scenes.some((s) => !isRec(s)
      || !finiteIn(s.durationSec, 0.01, 600)
      || !textGate(s.onScreenCaption, 500)
      || (s.voiceoverLine !== undefined && s.voiceoverLine !== ''
        && !textGate(s.voiceoverLine, 1000)))
    || typeof params.hasLicensedMusic !== 'boolean'
    || !Array.isArray(params.usedMaterials) || params.usedMaterials.length > 100
    || !jsonGate(params, 200_000)) {
    return block(['technical-check inputs corrupt/sensitive/guarantee/clearance — owner passes phone music + clearance licence and throws on null']);
  }
  const result = tryOwner(() => buildTechnicalChecks(params as never));
  if (!result || !jsonGate(result, 200_000)) {
    return block(['technical checks failed/sensitive — withheld']);
  }
  return pass({ result },
    result.overallPassed ? ['technical pass only — licence verbatim, approval gate on']
      : ['technical checks failing — not approvable']);
}
export function strictStanceBelowFloorBlockReason(params: unknown): StrictResult<{
  reason: string | null;
}> {
  if (!isRec(params) || !jsonGate(params, 100_000)) {
    return block(['stance record corrupt/sensitive/guarantee — owner quotes a phone note and throws on null run']);
  }
  const reason = tryOwner(() => stanceBelowFloorBlockReason(params as never));
  if (reason === null && !isRec((params as Record<string, unknown>).rapidList)) {
    return pass({ reason: null });
  }
  if (reason === undefined || (reason !== null
    && (sensitiveHit(reason) || GUARANTEE.test(reason)))) {
    return block(['stance read failed/sensitive — withheld']);
  }
  return pass({ reason }, reason ? ['stance floor blocks approval'] : []);
}
export function strictClassifyCritiqueOutcome(params: unknown): StrictResult<{
  outcome: ReturnType<typeof classifyCritiqueOutcome>;
}> {
  if (!isRec(params) || !jsonGate(params, 50_000)
    || (params.verdict !== 'PASS' && params.verdict !== 'FAIL')
    || !finiteIn(params.overallScore, 0, 10)
    || SCORE_FIELDS.some((f) => !finiteIn(params[f], 0, 10))) {
    return block(['critique outcome inputs corrupt/sensitive/guarantee — withheld']);
  }
  const outcome = tryOwner(() => classifyCritiqueOutcome(params as never));
  if (!outcome) return block(['critique classification failed — unmeasured']);
  return pass({ outcome },
    outcome === 'pass' ? ['pass band only — human approval gate on']
      : ['not in pass band — approval blocked']);
}
export function strictRunCritiqueCalibration(): StrictResult<{
  result: ReturnType<typeof runCritiqueCalibration>;
}> {
  if (!fixturesIntact()) {
    return block(['calibration fixtures mutated — calibration withheld']);
  }
  const result = tryOwner(() => runCritiqueCalibration());
  if (!result || result.some((r) => !r.matched)) {
    return block(['calibration drift — gate not trusted']);
  }
  return pass({ result }, ['fixture calibration only — not a live score']);
}

// 2. multiReferenceBlend — auditBlendPlan([]) verdict 'pass'
// blocked:false (forged pass, nothing audited); phone
// id/label/sourceUrl/creatorHandle blend ok:true verbatim;
// forged minimal structure throws; targetDurationSec 1e9
// ok:true; BLEND_DIMENSIONS mutable.
const DIM_SNAPSHOT = [...BLEND_DIMENSIONS].join('\n');
const dimsIntact = (): boolean => [...BLEND_DIMENSIONS].join('\n') === DIM_SNAPSHOT;
// Owner version stamp carries a date whose digits trip the
// phone-shaped sensitive scan; strip that exact constant only.
const blendJsonGate = (v: unknown, max: number): boolean => {
  const text = tryOwner(() => JSON.stringify(v)
    ?.split(MULTI_REFERENCE_BLEND_VERSION).join('blend-version'));
  return !!text && text.length <= max && !INVISIBLE.test(text)
    && !sensitiveHit(text) && !INJECTION.test(text)
    && !GUARANTEE.test(text) && !CLEARANCE.test(text);
};
const blendSourcesGate = (sources: unknown): boolean =>
  Array.isArray(sources) && sources.length >= 2 && sources.length <= 3
  && sources.every((s) => isRec(s) && textGate(s.id, 100)
    && (s.label === undefined || textGate(s.label, 200))
    && (s.weight === undefined || finiteIn(s.weight, 0, 100))
    && isRec(s.structure) && s.structure.ok === true
    && Number.isInteger(s.structure.sceneCount)
    && (s.structure.sceneCount as number) >= 1
    && (s.structure.sceneCount as number) <= 200
    && finiteIn(s.structure.totalDurationSec, 0.01, 600)
    && Array.isArray(s.structure.scenes)
    && s.structure.scenes.length >= 1 && s.structure.scenes.length <= 200
    && s.structure.scenes.every((sc) => isRec(sc)
      && finiteIn(sc.durationSec, 0.01, 600))
    && isRec(s.structure.cutRhythm) && isRec(s.structure.captionStyle)
    && isRec(s.structure.hookShape) && isRec(s.structure.bgm)
    && Array.isArray(s.structure.textZones)
    && Array.isArray(s.structure.missingSignals)
    && isRec(s.structure.source))
  && jsonGate(sources, 500_000) !== null;
const blendOptionsGate = (o: unknown): boolean =>
  o === undefined || (isRec(o)
    && (o.targetDurationSec === undefined
      || finiteIn(o.targetDurationSec, 1, 600))
    && (o.targetSceneCount === undefined
      || (Number.isInteger(o.targetSceneCount)
        && (o.targetSceneCount as number) >= 1
        && (o.targetSceneCount as number) <= 60)));
export function strictBlendReferenceStructures(params: unknown): StrictResult<{
  result: ReturnType<typeof blendReferenceStructures>;
}> {
  if (!dimsIntact()) return block(['blend dimensions mutated — blend withheld']);
  if (!isRec(params) || !blendSourcesGate(params.sources)
    || !blendOptionsGate(params.options)) {
    return block(['blend sources/options corrupt/sensitive/guarantee/huge — owner blends phone provenance ok:true, throws on forged structure, accepts 1e9s target']);
  }
  const result = tryOwner(() => blendReferenceStructures(
    params.sources as never, params.options as never));
  if (!result || !blendJsonGate(result, 500_000)) {
    return block(['blend failed/sensitive — withheld']);
  }
  return pass({ result },
    ['structure only — third-party licence unknown, approval gate on']);
}
export function strictAuditBlendPlan(params: unknown): StrictResult<{
  result: ReturnType<typeof auditBlendPlan>;
}> {
  if (!isRec(params) || !blendSourcesGate(params.sources)
    || !isRec(params.plan) || !jsonGate(params.plan, 500_000)
    || (params.buyerDetail !== undefined && params.buyerDetail !== ''
      && !textGate(params.buyerDetail, 600))) {
    return block(['blend audit inputs corrupt/sensitive — owner returns verdict pass with zero sources audited']);
  }
  const result = tryOwner(() => auditBlendPlan(
    params.sources as never, params.plan as never,
    params.buyerDetail as string | undefined));
  if (!result || !blendJsonGate(result, 500_000)) {
    return block(['blend audit failed/sensitive — withheld']);
  }
  return pass({ result },
    result.blocked ? ['blend plan blocked — copying a source']
      : ['audit pass only — human approval required']);
}
export function strictPlanBlendedRecreation(params: unknown): StrictResult<{
  result: ReturnType<typeof planBlendedRecreation>;
}> {
  if (!dimsIntact()) return block(['blend dimensions mutated — plan withheld']);
  if (!isRec(params) || !blendSourcesGate(params.sources)
    || !blendOptionsGate(params.options) || !isRec(params.buyer)
    || !textGate(params.buyer.topic, 300)
    || (params.buyer.detail !== undefined && params.buyer.detail !== ''
      && !textGate(params.buyer.detail, 600))
    || !jsonGate(params.buyer, 200_000)) {
    return block(['blended plan inputs corrupt/sensitive/guarantee — withheld']);
  }
  const result = tryOwner(() => planBlendedRecreation(
    params.sources as never, params.buyer as never, params.options as never));
  if (!result || !blendJsonGate(result, 500_000)) {
    return block(['blended plan failed/sensitive — withheld']);
  }
  return pass({ result },
    result.blocked ? ['blended plan blocked'] : ['approval gate pending — autoPublish false']);
}

// 3. panelFixtureSampler — phone/guarantee hook, buyerDetail,
// topic, scene text and run id sample into a fixture
// verbatim; samplePanelFixtures throws on a null spec.
const runGate = (run: unknown): boolean => isRec(run)
  && textGate(run.id, 100) && textGate(run.createdAt, 60)
  && textGate(run.hook, 300) && textGate(run.buyerDetail, 600)
  && Array.isArray(run.scenes) && run.scenes.length >= 1
  && run.scenes.length <= 100
  && run.scenes.every((s) => isRec(s)
    && Number.isInteger(s.sceneNumber) && (s.sceneNumber as number) >= 1
    && finiteIn(s.durationSec, 0.01, 600))
  && jsonGate(run, 500_000) !== null;
const specGate = (spec: unknown): boolean => isRec(spec)
  && textGate(spec.cellId, 100) && textGate(spec.niche, 100)
  && textGate(spec.format, 100) && textGate(spec.topic, 300)
  && (spec.runId === undefined || textGate(spec.runId, 100));
export function strictSampleFixtureFromRun(params: unknown): StrictResult<{
  result: ReturnType<typeof sampleFixtureFromRun>;
}> {
  if (!isRec(params) || !runGate(params.run) || !specGate(params.spec)) {
    return block(['run/spec corrupt/sensitive/guarantee — owner samples phone hook/buyerDetail/scene text into a fixture verbatim']);
  }
  const result = tryOwner(() => sampleFixtureFromRun(
    params.run as never, params.spec as never));
  if (!result || !jsonGate(result, 500_000)) {
    return block(['fixture sampling failed/sensitive — withheld']);
  }
  return pass({ result },
    'fixture' in result
      ? ['sampled fixture — measurement only, never ships']
      : ['run rejected as fixture — fail-closed']);
}
export function strictSamplePanelFixtures(params: unknown): StrictResult<{
  result: ReturnType<typeof samplePanelFixtures>;
}> {
  if (!isRec(params) || !Array.isArray(params.runs)
    || params.runs.length > 200 || !params.runs.every(runGate)
    || !Array.isArray(params.specs) || params.specs.length === 0
    || params.specs.length > 100 || !params.specs.every(specGate)) {
    return block(['panel runs/specs corrupt/sensitive/guarantee — owner throws on a null spec and samples phone fixtures']);
  }
  const result = tryOwner(() => samplePanelFixtures(
    params.runs as never, params.specs as never));
  if (!result || !jsonGate(result, 1_000_000)) {
    return block(['panel sampling failed/sensitive — withheld']);
  }
  return pass({ result }, ['sampled fixtures — measurement only, never ship']);
}

// 4. reelRecipe — validateRecipe forged valid:true with
// licenceRequired:false, NaN bpm/beats, arbitrary effects,
// phone reason; createRecipe/suggestRecipePreset echo phone
// reason/theme; unknown preset and null inputs throw; mood
// tables / preset ids / labels mutable.
const RECIPE_SNAPSHOT = JSON.stringify({
  CAPTION_STYLE_MOODS, TRANSITION_MOODS, KEN_BURNS_MOODS,
  MOOD_TAG_WORDS, RECIPE_PRESET_IDS, RECIPE_PRESET_LABELS,
});
const recipeIntact = (): boolean => JSON.stringify({
  CAPTION_STYLE_MOODS, TRANSITION_MOODS, KEN_BURNS_MOODS,
  MOOD_TAG_WORDS, RECIPE_PRESET_IDS, RECIPE_PRESET_LABELS,
}) === RECIPE_SNAPSHOT;
const EFFECT_ALLOWLIST = ['ken_burns', 'zoom_punch_in', 'caption_animation', 'beat_snap'];
export function strictCreateRecipe(params: unknown): StrictResult<{
  recipe: ReturnType<typeof createRecipe>;
}> {
  if (!recipeIntact()) return block(['recipe tables mutated — recipe withheld']);
  if (!isRec(params) || typeof params.presetId !== 'string'
    || !(RECIPE_PRESET_IDS as string[]).includes(params.presetId)
    || (params.chosenBy !== 'auto' && params.chosenBy !== 'human')
    || !textGate(params.reason, 300)) {
    return block(['recipe inputs corrupt/sensitive/guarantee — owner echoes phone reason and throws on unknown preset']);
  }
  const recipe = tryOwner(() => createRecipe(
    params.presetId as never, params.chosenBy as never, params.reason as string));
  if (!recipe || !jsonGate(recipe, 50_000)) {
    return block(['recipe create failed/sensitive — withheld']);
  }
  return pass({ recipe }, ['licence required — approval gate on']);
}
export function strictValidateRecipe(params: unknown): StrictResult<{
  result: ReturnType<typeof validateRecipe>;
}> {
  if (!recipeIntact()) return block(['recipe tables mutated — validation withheld']);
  const r = isRec(params) ? params.recipe : null;
  if (!isRec(r) || !jsonGate(r, 50_000) || !textGate(r.reason, 300)
    || !isRec(r.music) || r.music.licenceRequired !== true
    || !Array.isArray(r.music.bpmRange) || r.music.bpmRange.length !== 2
    || !finiteIn(r.music.bpmRange[0], 30, 240)
    || !finiteIn(r.music.bpmRange[1], 30, 240)
    || (r.music.bpmRange[0] as number) > (r.music.bpmRange[1] as number)
    || !isRec(r.edit) || !finiteIn(r.edit.beatsPerCut, 0.5, 16)
    || !isRec(r.effects) || !Array.isArray(r.effects.set)
    || r.effects.set.length === 0 || r.effects.set.length > 8
    || r.effects.set.some((e) => !EFFECT_ALLOWLIST.includes(e as string))
    || !isRec(r.caption) || !textGate(r.caption.onscreenTextRule, 300)) {
    return block(['recipe corrupt/forged/sensitive — owner validates licenceRequired:false + NaN bpm/beats + arbitrary effects as valid:true and throws on null']);
  }
  const result = tryOwner(() => validateRecipe(r as never));
  if (!result) return block(['recipe validation failed — unmeasured']);
  return pass({ result }, result.valid ? [] : ['recipe invalid by owner']);
}
export function strictSuggestRecipePreset(params: unknown): StrictResult<{
  result: ReturnType<typeof suggestRecipePreset>;
}> {
  if (!recipeIntact()) return block(['recipe tables mutated — suggestion withheld']);
  if (!isRec(params)
    || (params.themeId !== undefined && params.themeId !== null
      && !textGate(params.themeId, 100))
    || (params.musicMood !== undefined && params.musicMood !== null
      && !textGate(params.musicMood, 100))
    || (params.pacingSecondsPerScene !== undefined
      && params.pacingSecondsPerScene !== null
      && !finiteIn(params.pacingSecondsPerScene, 0.1, 60))) {
    return block(['recipe signals corrupt/sensitive/guarantee — owner echoes phone theme in reason and throws on null']);
  }
  const result = tryOwner(() => suggestRecipePreset(params as never));
  if (!result || sensitiveHit(result.reason) || GUARANTEE.test(result.reason)) {
    return block(['recipe suggestion failed/sensitive — withheld']);
  }
  return pass({ result });
}
export function strictOverrideRecipe(params: unknown): StrictResult<{
  recipe: ReturnType<typeof overrideRecipe>;
}> {
  if (!recipeIntact()) return block(['recipe tables mutated — override withheld']);
  if (!isRec(params) || !isRec(params.recipe)
    || !jsonGate(params.recipe, 50_000)
    || typeof params.presetId !== 'string'
    || !(RECIPE_PRESET_IDS as string[]).includes(params.presetId)
    || !textGate(params.reason, 300)) {
    return block(['recipe override corrupt/sensitive/guarantee — withheld']);
  }
  const recipe = tryOwner(() => overrideRecipe(
    params.recipe as never, params.presetId as never, params.reason as string));
  if (!recipe || !jsonGate(recipe, 50_000)) {
    return block(['recipe override failed/sensitive — withheld']);
  }
  return pass({ recipe }, ['human override logged — licence required']);
}

// 5. llmResilience — parseProviderError echoes guarantee/
// clearance prose; summarizeAttempts/describeStageRecord
// echo phone step/reason/stage; computeBackoffMs throws on
// null opts; summarizeAttempts throws on null;
// runStageWithFallbackChain accepts unbounded maxRetries /
// NaN deadline (retry hang, quota burn).
export function strictParseProviderError(params: unknown): StrictResult<{
  result: ReturnType<typeof parseProviderError>;
}> {
  const message = params instanceof Error ? params.message
    : isRec(params) ? params.message : params;
  if (!textGate(message, 2000)
    || (isRec(params) && params.status !== undefined
      && !(Number.isInteger(params.status)
        && (params.status as number) >= 100 && (params.status as number) <= 599))) {
    return block(['provider error corrupt/sensitive/guarantee/clearance — owner echoes guarantee/clearance prose verbatim']);
  }
  const result = tryOwner(() => parseProviderError(params));
  if (!result || sensitiveHit(result.detail) || GUARANTEE.test(result.detail)
    || CLEARANCE.test(result.detail)) {
    return block(['provider error parse failed/sensitive — withheld']);
  }
  return pass({ result });
}
export function strictClassifyError(params: unknown): StrictResult<{
  errorClass: ReturnType<typeof classifyError>;
}> {
  if (!isRec(params)
    || !(Number.isInteger(params.status)
      && (params.status as number) >= 100 && (params.status as number) <= 599)
    || (params.code !== undefined && params.code !== ''
      && !textGate(params.code, 64))
    || (params.message !== undefined && params.message !== ''
      && !textGate(params.message, 500))) {
    return block(['error info corrupt/sensitive/guarantee — classification withheld']);
  }
  const errorClass = tryOwner(() => classifyError(params as never));
  if (!errorClass) return block(['error classification failed — unmeasured']);
  return pass({ errorClass });
}
export function strictComputeBackoff(params: unknown): StrictResult<{
  result: ReturnType<typeof computeBackoffMsDetailed>;
}> {
  if (!isRec(params) || !finiteIn(params.retryNumber, 1, 10)
    || (params.opts !== undefined && (!isRec(params.opts)
      || ['baseMs', 'maxMs', 'floorMs', 'retryAfterSec'].some((f) =>
        (params.opts as Record<string, unknown>)[f] !== undefined
        && !finiteIn((params.opts as Record<string, unknown>)[f], 0, 3_600_000))
      || ((params.opts as Record<string, unknown>).rng !== undefined
        && typeof (params.opts as Record<string, unknown>).rng !== 'function')))) {
    return block(['backoff inputs corrupt — owner throws on null opts']);
  }
  const result = tryOwner(() => computeBackoffMsDetailed(
    params.retryNumber as number, params.opts as never));
  if (!result || !Number.isFinite(result.ms) || result.ms < 50) {
    return block(['backoff failed — unmeasured']);
  }
  return pass({ result });
}
export function strictSummarizeAttempts(params: unknown): StrictResult<{
  lines: string[];
}> {
  if (!isRec(params) || !jsonGate(params, 200_000)
    || !Array.isArray(params.attempts) || params.attempts.length > 100
    || !Array.isArray(params.skipped) || params.skipped.length > 100) {
    return block(['attempt record corrupt/sensitive/guarantee — owner echoes phone step/reason and throws on null']);
  }
  const lines = tryOwner(() => summarizeAttempts(params as never));
  if (!lines || lines.some((l) => sensitiveHit(l) || GUARANTEE.test(l))) {
    return block(['attempt summary failed/sensitive — withheld']);
  }
  return pass({ lines });
}
export function strictDescribeStageRecord(params: unknown): StrictResult<{
  line: string;
}> {
  if (!isRec(params) || !jsonGate(params, 200_000)
    || !textGate(params.stage, 100)
    || (params.outcome !== 'ok' && params.outcome !== 'failed')
    || !Array.isArray(params.attempts)) {
    return block(['stage record corrupt/sensitive/guarantee — owner echoes phone stage/fallback reason']);
  }
  const line = tryOwner(() => describeStageRecord(params as never));
  if (!line || sensitiveHit(line) || GUARANTEE.test(line)) {
    return block(['stage description failed/sensitive — withheld']);
  }
  return pass({ line });
}
export async function strictRunStageWithFallbackChain(
  params: unknown,
): Promise<StrictResult<{ result: unknown; record: unknown }>> {
  if (!isRec(params) || !textGate(params.stage, 100)
    || !Array.isArray(params.steps) || params.steps.length === 0
    || params.steps.length > 10
    || params.steps.some((s) => !isRec(s) || !textGate(s.id, 100)
      || !textGate(s.provider, 100) || !textGate(s.model, 100)
      || typeof s.invoke !== 'function')
    || !finiteIn(params.deadlineMs, 1500, 120_000)
    || !finiteIn(params.attemptTimeoutMs, 100, 60_000)
    || (params.maxRetries !== undefined
      && !(Number.isInteger(params.maxRetries)
        && (params.maxRetries as number) >= 0
        && (params.maxRetries as number) <= 5))) {
    return block(['chain inputs corrupt/sensitive/unbounded — owner accepts Infinity maxRetries / NaN deadline (retry hang, quota burn)']);
  }
  try {
    const out = await runStageWithFallbackChain(params as never);
    if (!jsonGate(out.record, 200_000)) {
      return block(['chain record sensitive/guarantee — withheld']);
    }
    return pass({ result: out.result, record: out.record },
      ['chain record only — approval gate on']);
  } catch {
    return block(['chain failed — record withheld, no pass claimed']);
  }
}

// 6. mediaSourcing — mostly hardened (batch 52), but a
// guarantee word survives into stock-search keywords,
// computeMusicDuckingGain('false') ducks (truthy string),
// and a phone-named URL reads as measured video.
export function strictExtractVisualSearchKeywords(params: unknown): StrictResult<{
  keywords: string;
}> {
  if (!isRec(params)
    || (params.visualDescription !== undefined
      && !textGate(params.visualDescription, 500))
    || (params.reelTitle !== undefined && !textGate(params.reelTitle, 300))
    || (params.visualDescription === undefined && params.reelTitle === undefined)) {
    return block(['visual description corrupt/sensitive/guarantee/injection — owner keeps guaranteed as a stock-search keyword']);
  }
  const keywords = tryOwner(() => extractVisualSearchKeywords(
    params.visualDescription as string | undefined,
    params.reelTitle as string | undefined));
  if (!keywords || sensitiveHit(keywords) || GUARANTEE.test(keywords)) {
    return block(['keyword extraction failed/sensitive — withheld']);
  }
  return pass({ keywords });
}
export function strictNormalizeLicenceLabel(params: unknown): StrictResult<{
  label: string;
}> {
  if (!isRec(params) || !textGate(params.rawLicence, 200)
    || (params.licenseVersion !== undefined && params.licenseVersion !== null
      && (typeof params.licenseVersion !== 'string'
        || !/^\d+(\.\d+)?$/.test(params.licenseVersion)))) {
    return block(['licence corrupt/sensitive/guarantee/clearance — label withheld, never cleared']);
  }
  const label = tryOwner(() => normalizeLicenceLabel(
    params.rawLicence as string, params.licenseVersion as string | undefined));
  if (!label || sensitiveHit(label) || CLEARANCE.test(label)) {
    return block(['licence label failed/sensitive — withheld']);
  }
  return pass({ label }, ['licence verbatim — never cleared']);
}
export function strictFormatAssetSourceAndLicence(params: unknown): StrictResult<{
  line: string;
}> {
  if (!isRec(params) || !isRec(params.asset)
    || !jsonGate(params.asset, 50_000)) {
    return block(['asset provenance corrupt/sensitive/guarantee/clearance — withheld']);
  }
  const line = tryOwner(() => formatAssetSourceAndLicence(params.asset as never));
  if (!line || sensitiveHit(line) || GUARANTEE.test(line)
    || CLEARANCE.test(line)) {
    return block(['provenance line failed/sensitive — withheld']);
  }
  return pass({ line }, ['source + licence verbatim — never cleared']);
}
export function strictComputeMusicDuckingGain(params: unknown): StrictResult<{
  gain: number;
}> {
  if (!isRec(params) || typeof params.hasVoice !== 'boolean') {
    return block(['voice flag corrupt — owner ducks on the truthy string false']);
  }
  const gain = tryOwner(() => computeMusicDuckingGain(params.hasVoice as boolean));
  if (gain === null || !finiteIn(gain, 0.01, 1)) {
    return block(['ducking gain failed — unmeasured']);
  }
  return pass({ gain });
}
export function strictResolveArrangeDuckEnvelopeGain(params: unknown): StrictResult<{
  result: ReturnType<typeof resolveArrangeDuckEnvelopeGain>;
}> {
  if (!isRec(params) || typeof params.hasVoice !== 'boolean'
    || (params.renderGain !== undefined && params.renderGain !== null
      && !finiteIn(params.renderGain, 0.01, 1))
    || (params.targetEffectiveGain !== undefined
      && !finiteIn(params.targetEffectiveGain, 0.01, 1))) {
    return block(['ducking inputs corrupt — resolution withheld']);
  }
  const result = tryOwner(() => resolveArrangeDuckEnvelopeGain(params as never));
  if (!result) return block(['ducking resolution failed — unmeasured']);
  return pass({ result },
    result.inRange === false ? ['effective gain out of range — audit will flag'] : []);
}
export function strictIsVideoMediaUrl(params: unknown): StrictResult<{
  isVideo: boolean;
}> {
  if (!isRec(params) || !textGate(params.mediaUrl, 500)
    || !/^https:\/\//.test(params.mediaUrl as string)
    || (params.mimeType !== undefined && params.mimeType !== null
      && (typeof params.mimeType !== 'string'
        || !/^[a-z]+\/[a-z0-9.+-]+$/i.test(params.mimeType)))) {
    return block(['media URL corrupt/sensitive — owner reads a phone-named URL as measured video']);
  }
  const isVideo = tryOwner(() => isVideoMediaUrl(
    params.mediaUrl as string, params.mimeType as string | undefined));
  if (isVideo === null) return block(['media check failed — unmeasured']);
  return pass({ isVideo });
}

// 7. goldenSet — canonical/frozen core is strong, but the
// agreement basis accepts guarantee/clearance/injection
// prose and echoes it; evaluateGoldenCase throws on null.
export function strictEvaluateGoldenCase(params: unknown): StrictResult<{
  result: ReturnType<typeof evaluateGoldenCase>;
}> {
  const canonical = isRec(params) && typeof params.id === 'string'
    ? GOLDEN_SET_CASES.find((c) => c.id === params.id) : undefined;
  if (!canonical) {
    return block(['golden case missing/forged — owner throws on null; only canonical cases evaluate']);
  }
  const result = tryOwner(() => evaluateGoldenCase(canonical));
  if (!result) return block(['golden evaluation failed — unmeasured']);
  return pass({ result }, ['fixture case only — not a measured reel']);
}
export function strictRunGoldenSet(): StrictResult<{
  result: ReturnType<typeof runGoldenSet>;
}> {
  const result = tryOwner(() => runGoldenSet());
  if (!result || result.length !== GOLDEN_SET_CASES.length) {
    return block(['golden run failed — unmeasured']);
  }
  return pass({ result }, ['fixture set only — not live agreement']);
}
export function strictBuildAgreementReport(params: unknown): StrictResult<{
  result: ReturnType<typeof buildAgreementReport>;
}> {
  const basis = isRec(params) ? params.basis : undefined;
  if (basis !== undefined && (!textGate(basis, 200) || !/fixture/i.test(basis))) {
    return block(['agreement basis corrupt/sensitive/guarantee/clearance/injection — owner echoes guarantee/clearance/injection basis prose verbatim']);
  }
  const results = tryOwner(() => runGoldenSet());
  if (!results) return block(['golden run failed — agreement withheld']);
  const result = tryOwner(() => buildAgreementReport(
    results, basis as string | undefined));
  if (!result || sensitiveHit(result.basis) || GUARANTEE.test(result.basis)
    || CLEARANCE.test(result.basis) || INJECTION.test(result.basis)) {
    return block(['agreement report failed/sensitive — withheld']);
  }
  return pass({ result }, ['fixture agreement only — not live critic accuracy']);
}

export const BATCH59_OWNER_FIXES: string[] = [
  '1. critiqueRules: buildTechnicalChecks must not pass phone music/clearance licence or echo phone caption (overallPassed:true + music pass today), evaluateStrangerCritique must withhold guarantee/clearance review text (PASS verbatim today), stance reason must not quote phone notes, null stance/technical inputs must not throw, freeze CRITIQUE_CALIBRATION_FIXTURES.',
  '2. multiReferenceBlend: auditBlendPlan with zero sources must not verdict pass (forged pass today), phone id/label/sourceUrl/creatorHandle must not blend ok:true verbatim, forged minimal structures must error not throw, cap targetDurationSec (1e9s ok today), freeze BLEND_DIMENSIONS.',
  '3. panelFixtureSampler: phone/guarantee hook, buyerDetail, topic, scene text and run id must reject instead of sampling into a fixture verbatim; samplePanelFixtures must not throw on a null spec.',
  '4. reelRecipe: validateRecipe must reject licenceRequired:false, NaN bpm/beats, arbitrary effects and sensitive reason (forged valid:true today), createRecipe/suggestRecipePreset must withhold sensitive reason/theme, unknown preset/null must not throw, freeze mood tables/preset ids/labels.',
  '5. llmResilience: parseProviderError must withhold guarantee/clearance prose, summarizeAttempts/describeStageRecord must not echo phone step/reason/stage, computeBackoffMs null opts and summarizeAttempts null must not throw, runStageWithFallbackChain must bound maxRetries/deadlineMs (Infinity/NaN retry hang today).',
  '6. mediaSourcing: guarantee words must not survive into stock-search keywords, computeMusicDuckingGain must reject non-boolean hasVoice (string false ducks today), sensitive-named URLs must not read as measured video.',
  '7. goldenSet: buildAgreementReport basis must reject guarantee/clearance/injection prose (echoed verbatim today) and evaluateGoldenCase null must error cleanly instead of throwing; canonical/frozen core otherwise holds.',
];

export type Batch59QuotaLane = 'critique' | 'stt';
export interface Batch59QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch59QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch59QuotaLane[], licenceNote: string): Batch59QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH59_HUNT_QUALITY_SPECS: Batch59QualitySpec[] = [
  spec('washing-machine-door-swing-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned washing-machine footage; any stock licence verbatim, never cleared'),
  spec('umbrella-canopy-pop-open-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned umbrella footage; any stock licence verbatim, never cleared'),
  spec('toolbox-latch-flip-reveal', 'originality/saveability',
    ['critique'], 'creator-owned toolbox footage; any stock licence verbatim, never cleared'),
  spec('greenhouse-vent-crank-open-reveal', 'hook/creator material',
    ['critique'], 'creator-owned greenhouse footage; any stock licence verbatim, never cleared'),
];
