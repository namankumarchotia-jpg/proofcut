// Batch 60 hunt — guards + new quality option names.
// Hunted fresh (not batch59's mediaSourcing/multiReferenceBlend/
// critiqueRules/goldenSet/llmResilience/panelFixtureSampler/
// reelRecipe): scriptAuditGate, ttsEarsHarness, ffmpegFilters,
// canvasEffectsRenderer, soundPlanAudit, proofSlate,
// textCardTreatment. Probes temp-dir only, fake numbers; no
// ledger/store/data, no provider/network. Guards only: owners
// NOT edited; BATCH60_OWNER_FIXES ranks source fixes. Dry,
// fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
import {
  auditScriptGate, refreshScriptAudit, repairScenesScriptDry,
  scriptGateBlockReason,
} from './scriptAuditGate';
import {
  EARS_QUOTA_LANE_SPEC, TTS_EARS_HARNESS_SPEC, TTS_EARS_TOLERANCES,
  diffScriptAgainstHeard, fingerprintVoiceDirectionPlan,
  planEarsQuotaSpend, sanitizeEarsWordMarks, verifyTtsRenderAgainstPlan,
} from './ttsEarsHarness';
import {
  EXPRESSION_VARS, XFADE_TRANSITIONS, buildFocalCropScale,
  buildKeyframedZoom, buildSpeedRamp, buildXfadeStep, easingExpr,
  xfadeTotalDuration,
} from './ffmpegFilters';
import {
  alignedCaptionTimingsForScene, arcCaptionChunks, canvasCaptionColumn,
  fitCanvasCaptionLines, karaokeHighlightState, usableAlignedTimings,
  wrapCanvasText,
} from './canvasEffectsRenderer';
import { auditDuckingPlan, auditSoundPlan } from './soundPlanAudit';
import {
  PROOF_SLATE_TOKENS, contrastRatio, pacingTickCount, proofSealLabel,
  slateStripText,
} from './proofSlate';
import {
  ffmpegColor, isTextCardScene, planTextCardBeats, textCardLayout,
  textCardNightComfort, textCardScaledLayout, textCardTreatmentState,
} from './textCardTreatment';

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
  // Strip decimal fractions before the phone scan: rubric/progress
  // floats (0.333…) are measurements, not phone numbers.
  const scan = text?.replace(/\d+\.\d+/g, '0');
  return text && scan && text.length <= max && !INVISIBLE.test(text)
    && !sensitiveHit(scan) && !INJECTION.test(text)
    && !GUARANTEE.test(text) && !CLEARANCE.test(text) ? text : null;
};
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

// 1. scriptAuditGate — WORST: refreshScriptAudit preserves a
// forged repair record verbatim (phone/guarantee detail,
// rounds 999); audit echoes phone/guarantee/clearance/injection
// niche/topic and the phone as a promised figure; repair
// rewrites the phone into spoken words + caption and echoes it
// in disclosures. This gate feeds approval.
const scenesGate = (scenes: unknown): boolean =>
  Array.isArray(scenes) && scenes.length >= 1 && scenes.length <= 30
  && scenes.every((s) => isRec(s) && textGate(s.voiceoverLine, 1000)
    && textGate(s.onScreenCaption, 500)
    && optText(s.visualDescription, 500)
    && (s.durationSec === undefined || finiteIn(s.durationSec, 0.01, 600))
    && (s.sceneNumber === undefined || intIn(s.sceneNumber, 1, 100)));
// Owner constant disclosure (billion=1000000000) and version date
// trip the phone scan; strip those exact constants only.
const scriptResultGate = (v: unknown): boolean => {
  const text = tryOwner(() => JSON.stringify(v)
    ?.split('1000000000').join('1b')
    .split('script-audit-v2-2026-12-14-batch25').join('script-audit'));
  return !!text && jsonGate(text, 200_000) !== null;
};
const scriptInputGate = (p: Record<string, unknown>): boolean =>
  textGate(p.hook, 500) && scenesGate(p.scenes)
  && optText(p.buyerDetail, 1000) && optText(p.niche, 100)
  && optText(p.topic, 300)
  && (p.pointCount === undefined || intIn(p.pointCount, 1, 20))
  && jsonGate(p, 200_000) !== null;
export function strictAuditScriptGate(params: unknown): StrictResult<{
  result: ReturnType<typeof auditScriptGate>;
}> {
  if (!isRec(params) || !scriptInputGate(params)
    || (params.mode !== undefined && params.mode !== 'agency'
      && params.mode !== 'personal')
    || (params.repair !== undefined && !jsonGate(params.repair, 50_000))) {
    return block(['script gate inputs corrupt/sensitive/guarantee/clearance/injection — owner echoes phone niche/topic/figure into the approval record']);
  }
  const result = tryOwner(() => auditScriptGate(
    params as never, (params.mode as never) ?? 'agency',
    params.repair as never));
  if (!result || !scriptResultGate(result)) {
    return block(['script gate failed/sensitive — withheld']);
  }
  return pass({ result },
    result.blockedReasons.length
      ? ['script gate blocks — not approvable']
      : ['script gate only — human approval gate on']);
}
export function strictScriptGateBlockReason(params: unknown): StrictResult<{
  reason: string | null;
}> {
  if (!isRec(params) || !textGate(params.hook, 500)
    || !scenesGate(params.scenes) || optText(params.buyerDetail, 1000) === false
    || !jsonGate(params, 200_000)) {
    return block(['run corrupt/sensitive/guarantee — block reason withheld']);
  }
  const reason = tryOwner(() => scriptGateBlockReason(params as never));
  if (reason === undefined || (reason !== null
    && (sensitiveHit(reason) || GUARANTEE.test(reason) || CLEARANCE.test(reason)))) {
    return block(['block reason failed/sensitive — withheld']);
  }
  return pass({ reason }, reason ? ['script gate blocks approval'] : []);
}
export function strictRefreshScriptAudit(params: unknown): StrictResult<{
  result: ReturnType<typeof refreshScriptAudit>;
}> {
  if (!isRec(params) || !textGate(params.hook, 500)
    || !scenesGate(params.scenes) || !jsonGate(params, 200_000)) {
    return block(['refresh inputs corrupt/sensitive/guarantee — owner preserves a forged repair record (phone detail, rounds 999) verbatim']);
  }
  const result = tryOwner(() => refreshScriptAudit(params as never));
  if (!result || !scriptResultGate(result)) {
    return block(['script audit refresh failed/sensitive — withheld']);
  }
  return pass({ result }, ['recomputed audit only — approval gate on']);
}
export function strictRepairScenesScriptDry(params: unknown): StrictResult<{
  result: ReturnType<typeof repairScenesScriptDry>;
}> {
  if (!isRec(params) || !scriptInputGate(params)
    || (params.opts !== undefined && (!isRec(params.opts)
      || (params.opts.maxRounds !== undefined
        && !intIn(params.opts.maxRounds, 0, 3))
      || (params.opts.maxSpokenWords !== undefined
        && !intIn(params.opts.maxSpokenWords, 1, 200))
      || (params.opts.maxCaptionWords !== undefined
        && !intIn(params.opts.maxCaptionWords, 1, 100))
      || (params.opts.hookLocked !== undefined
        && typeof params.opts.hookLocked !== 'boolean')))) {
    return block(['repair inputs corrupt/sensitive/guarantee/unbounded — owner spells the phone into voice/caption and echoes it in disclosures']);
  }
  const result = tryOwner(() => repairScenesScriptDry(
    params as never, (params.opts as never) ?? {}));
  if (!result || !scriptResultGate(result)) {
    return block(['script repair failed/sensitive — withheld']);
  }
  return pass({ result }, ['dry repair disclosed — approval gate on']);
}

// 2. ttsEarsHarness — verify echoes phone/guarantee/clearance
// disclosure + quotaDisclosure verbatim; quota allows negative
// spentToday and a 1e9 cap (quota burn); quota/diff/fingerprint
// throw on null; word marks keep phone/guarantee words; spec /
// tolerances / quota-lane objects are mutable.
const TTS_SNAPSHOT = JSON.stringify({
  TTS_EARS_TOLERANCES, EARS_QUOTA_LANE_SPEC, TTS_EARS_HARNESS_SPEC,
});
const ttsIntact = (): boolean => JSON.stringify({
  TTS_EARS_TOLERANCES, EARS_QUOTA_LANE_SPEC, TTS_EARS_HARNESS_SPEC,
}) === TTS_SNAPSHOT;
export function strictPlanEarsQuotaSpend(params: unknown): StrictResult<{
  result: ReturnType<typeof planEarsQuotaSpend>;
}> {
  if (!ttsIntact()) return block(['ears spec/tolerances mutated — quota withheld']);
  if (!isRec(params) || !intIn(params.spentToday, 0, 1000)
    || (params.dailyCap !== undefined && !intIn(params.dailyCap, 1, 100))
    || (params.blockedBy429 !== undefined
      && typeof params.blockedBy429 !== 'boolean')) {
    return block(['quota state corrupt/negative/huge — owner allows spentToday -999 and cap 1e9, throws on null']);
  }
  const result = tryOwner(() => planEarsQuotaSpend(params as never));
  if (!result) return block(['quota plan failed — unmeasured']);
  return pass({ result },
    result.allowed ? ['one STT call reserved — 429 still burns it']
      : ['ears unavailable — beats unknown, no retry']);
}
const marksGate = (marks: unknown): boolean =>
  Array.isArray(marks) && marks.length <= 4000
  && marks.every((m) => isRec(m) && textGate(m.word, 100)
    && finiteIn(m.startSec, 0, 3600) && finiteIn(m.endSec, 0, 3600)
    && (m.endSec as number) > (m.startSec as number));
export function strictSanitizeEarsWordMarks(params: unknown): StrictResult<{
  marks: ReturnType<typeof sanitizeEarsWordMarks>;
}> {
  if (!isRec(params) || !marksGate(params.marks)) {
    return block(['word marks corrupt/sensitive/guarantee — owner keeps phone/guarantee marks verbatim']);
  }
  const marks = tryOwner(() => sanitizeEarsWordMarks(params.marks));
  if (!marks || !jsonGate(marks, 500_000)) {
    return block(['word-mark sanitize failed/sensitive — withheld']);
  }
  return pass({ marks });
}
export function strictDiffScriptAgainstHeard(params: unknown): StrictResult<{
  result: ReturnType<typeof diffScriptAgainstHeard>;
}> {
  if (!isRec(params) || !Array.isArray(params.scriptLines)
    || params.scriptLines.length === 0 || params.scriptLines.length > 100
    || params.scriptLines.some((l) => !textGate(l, 1000))
    || (params.transcript !== null && !jsonGate(params.transcript, 500_000))) {
    return block(['script/heard corrupt/sensitive/guarantee — owner throws on null and diffs phone words as matched']);
  }
  const result = tryOwner(() => diffScriptAgainstHeard(params as never));
  if (!result || !jsonGate(result, 500_000)) {
    return block(['script-vs-heard diff failed/sensitive — withheld']);
  }
  return pass({ result },
    result.status === 'matched' ? ['word match only — not a judge score']
      : ['heard diverges/unknown — no measured relabel']);
}
const planGate = (plan: unknown): boolean => isRec(plan)
  && textGate(plan.directedText, 5000) && textGate(plan.styleDirection, 1000)
  && Array.isArray(plan.lines) && plan.lines.length >= 1
  && plan.lines.length <= 100
  && plan.lines.every((l) => isRec(l) && textGate(l.spokenLine, 1000)
    && finiteIn(l.paceWpm, 30, 400)
    && finiteIn(l.pauseBeforeSec, 0, 10) && finiteIn(l.pauseAfterSec, 0, 10)
    && Array.isArray(l.emphasis));
export function strictFingerprintVoiceDirectionPlan(params: unknown): StrictResult<{
  fingerprint: string;
}> {
  if (!isRec(params) || !planGate(params.plan)) {
    return block(['voice plan corrupt/sensitive/guarantee — owner throws on null plan']);
  }
  const fingerprint = tryOwner(() =>
    fingerprintVoiceDirectionPlan(params.plan as never));
  if (!fingerprint) return block(['plan fingerprint failed — unmeasured']);
  return pass({ fingerprint });
}
export function strictVerifyTtsRenderAgainstPlan(params: unknown): StrictResult<{
  result: ReturnType<typeof verifyTtsRenderAgainstPlan>;
}> {
  if (!ttsIntact()) return block(['ears spec/tolerances mutated — verification withheld']);
  if (!isRec(params) || !isRec(params.artefact) || !planGate(params.plan)
    || !textGate(params.artefact.voicePath, 100)
    || (params.artefact.disclosure !== undefined
      && !textGate(params.artefact.disclosure, 1000))
    || (params.artefact.tempoFactor !== undefined
      && !finiteIn(params.artefact.tempoFactor, 0.25, 4))
    || (params.artefact.durationSec !== undefined
      && !finiteIn(params.artefact.durationSec, 0.01, 3600))
    || (params.transcript !== null && !jsonGate(params.transcript, 500_000))
    || !optText(params.earsUnavailableReason, 500)
    || !optText(params.quotaDisclosure, 500)
    || !jsonGate(params, 1_000_000)) {
    return block(['ears inputs corrupt/sensitive/guarantee/clearance — owner echoes phone disclosure/quota prose verbatim']);
  }
  const result = tryOwner(() => verifyTtsRenderAgainstPlan(params as never));
  if (!result || !jsonGate(result, 500_000)) {
    return block(['ears verification failed/sensitive — withheld']);
  }
  return pass({ result }, ['ears proxy only — not a judge score, approval gate on']);
}

// 3. ffmpegFilters — zoom/focal emit 1e9x1e9 frames and
// d=6e10 frames (render DoS), xfade accepts 5e8s steps,
// speed-ramp renders audio on hasAudio:'false', empty xfade
// totals 0, error messages echo phone/injection verbatim.
const keyframesGate = (k: unknown, lo: number, hi: number): boolean =>
  Array.isArray(k) && k.length >= 1 && k.length <= 100
  && k.every((f) => isRec(f) && finiteIn(f.tSec, 0, 600)
    && finiteIn(f.value, lo, hi));
const frameDim = (v: unknown): boolean =>
  intIn(v, 16, 7680) && (v as number) % 2 === 0;
export function strictBuildKeyframedZoom(params: unknown): StrictResult<{
  filter: string;
}> {
  if (!isRec(params) || !keyframesGate(params.keyframes, 1, 3)
    || !finiteIn(params.durationSec, 0.01, 600)
    || (params.fps !== undefined && !finiteIn(params.fps, 1, 60))
    || (params.outWidth !== undefined && !frameDim(params.outWidth))
    || (params.outHeight !== undefined && !frameDim(params.outHeight))
    || (params.focalXNorm !== undefined && !finiteIn(params.focalXNorm, 0, 1))
    || (params.focalYNorm !== undefined && !finiteIn(params.focalYNorm, 0, 1))) {
    return block(['zoom inputs corrupt/huge — owner emits 1e9x1e9, d=6e10 frames']);
  }
  const filter = tryOwner(() => buildKeyframedZoom(params as never));
  if (!filter || sensitiveHit(filter)) {
    return block(['zoom filter failed/sensitive — withheld']);
  }
  return pass({ filter });
}
export function strictBuildXfadeStep(params: unknown): StrictResult<{
  result: ReturnType<typeof buildXfadeStep>;
}> {
  if (!isRec(params) || typeof params.transition !== 'string'
    || !(XFADE_TRANSITIONS as readonly string[]).includes(params.transition)
    || !finiteIn(params.accumulatedSec, 0.01, 600)
    || !finiteIn(params.nextClipSec, 0.01, 600)
    || (params.durationSec !== undefined
      && !finiteIn(params.durationSec, 0.01, 10))) {
    return block(['xfade inputs corrupt/sensitive/huge — owner accepts 5e8s steps and echoes phone transitions in errors']);
  }
  const result = tryOwner(() => buildXfadeStep(params as never));
  if (!result) return block(['xfade step failed — unmeasured']);
  return pass({ result });
}
export function strictXfadeTotalDuration(params: unknown): StrictResult<{
  totalSec: number;
}> {
  if (!isRec(params) || !Array.isArray(params.clipSecs)
    || params.clipSecs.length === 0 || params.clipSecs.length > 100
    || params.clipSecs.some((s) => !finiteIn(s, 0.01, 600))
    || !Array.isArray(params.transitionSecs)
    || params.transitionSecs.length > 100
    || params.transitionSecs.some((s) => !finiteIn(s, 0, 10))) {
    return block(['xfade durations corrupt/empty/NaN/Infinity — owner totals empty arrays as 0']);
  }
  const totalSec = tryOwner(() => xfadeTotalDuration(
    params.clipSecs as number[], params.transitionSecs as number[]));
  if (totalSec === null || !finiteIn(totalSec, 0, 60_000)) {
    return block(['xfade total failed — unmeasured']);
  }
  return pass({ totalSec });
}
export function strictBuildSpeedRamp(params: unknown): StrictResult<{
  result: ReturnType<typeof buildSpeedRamp>;
}> {
  if (!isRec(params) || typeof params.hasAudio !== 'boolean'
    || !Array.isArray(params.segments) || params.segments.length === 0
    || params.segments.length > 100
    || params.segments.some((s) => !isRec(s)
      || !finiteIn(s.startSec, 0, 600) || !finiteIn(s.endSec, 0, 600)
      || (s.endSec as number) <= (s.startSec as number)
      || !finiteIn(s.speed, 0.25, 4))
    || (params.fps !== undefined && !finiteIn(params.fps, 1, 60))) {
    return block(['speed-ramp inputs corrupt — owner renders audio on hasAudio string false']);
  }
  const result = tryOwner(() => buildSpeedRamp(params as never));
  if (!result || sensitiveHit(result.filterComplex)) {
    return block(['speed ramp failed/sensitive — withheld']);
  }
  return pass({ result });
}
export function strictBuildFocalCropScale(params: unknown): StrictResult<{
  filter: string;
}> {
  if (!isRec(params) || !intIn(params.srcWidth, 16, 7680)
    || !intIn(params.srcHeight, 16, 7680)
    || (params.outWidth !== undefined && !frameDim(params.outWidth))
    || (params.outHeight !== undefined && !frameDim(params.outHeight))
    || (params.focalXNorm !== undefined && !finiteIn(params.focalXNorm, 0, 1))
    || (params.focalYNorm !== undefined && !finiteIn(params.focalYNorm, 0, 1))) {
    return block(['focal-crop inputs corrupt/huge — owner scales to 1e9x1e9']);
  }
  const filter = tryOwner(() => buildFocalCropScale(params as never));
  if (!filter || sensitiveHit(filter)) {
    return block(['focal crop failed/sensitive — withheld']);
  }
  return pass({ filter });
}
export function strictEasingExpr(params: unknown): StrictResult<{
  expr: string;
}> {
  if (!isRec(params)
    || !['linear', 'ease_in', 'ease_out', 'ease_in_out'].includes(params.easing as string)
    || (params.p !== undefined
      && !(EXPRESSION_VARS as readonly string[]).includes(params.p as string))) {
    return block(['easing inputs corrupt/sensitive — owner echoes phone variable in errors']);
  }
  const expr = tryOwner(() => easingExpr(
    params.easing as never, (params.p as string | undefined) ?? 'p'));
  if (!expr) return block(['easing expression failed — unmeasured']);
  return pass({ expr });
}

// 4. canvasEffectsRenderer — wrap/arc/usable-timings return
// phone/guarantee/clearance caption text verbatim for render,
// preset errors echo phone/injection, karaoke NaN/Infinity
// time silently reads as no highlight.
const measureGate = (fn: unknown): boolean => typeof fn === 'function';
export function strictWrapCanvasText(params: unknown): StrictResult<{
  lines: string[];
}> {
  if (!isRec(params) || !textGate(params.text, 1000)
    || !finiteIn(params.maxWidth, 10, 4000)
    || !isRec(params.ctx) || !measureGate(params.ctx.measureText)) {
    return block(['caption wrap inputs corrupt/sensitive/guarantee — owner wraps phone caption verbatim']);
  }
  const lines = tryOwner(() => wrapCanvasText(
    params.ctx as never, params.text as string, params.maxWidth as number));
  if (!lines || lines.some((l) => sensitiveHit(l) || GUARANTEE.test(l))) {
    return block(['caption wrap failed/sensitive — withheld']);
  }
  return pass({ lines });
}
export function strictFitCanvasCaptionLines(params: unknown): StrictResult<{
  result: ReturnType<typeof fitCanvasCaptionLines>;
}> {
  if (!isRec(params) || !textGate(params.text, 1000)
    || !finiteIn(params.maxWidth, 10, 4000)
    || !finiteIn(params.baseFontPx, 8, 400)
    || !intIn(params.maxLines, 1, 10) || !measureGate(params.measureAt)) {
    return block(['caption fit inputs corrupt/sensitive/guarantee/NaN — withheld']);
  }
  const result = tryOwner(() => fitCanvasCaptionLines(params as never));
  if (!result || !Number.isFinite(result.fontPx)
    || result.lines.some((l) => sensitiveHit(l) || GUARANTEE.test(l))) {
    return block(['caption fit failed/sensitive — withheld']);
  }
  return pass({ result },
    result.fitsBudget ? [] : ['caption does not fit budget — shrink/rewrite']);
}
export function strictArcCaptionChunks(params: unknown): StrictResult<{
  chunks: string[];
}> {
  if (!isRec(params) || !textGate(params.text, 1000)
    || (params.maxChars !== undefined && !intIn(params.maxChars, 8, 200))) {
    return block(['arc caption corrupt/sensitive/guarantee — owner chunks phone caption verbatim']);
  }
  const chunks = tryOwner(() => arcCaptionChunks(
    params.text as string, (params.maxChars as number | undefined) ?? 38));
  if (!chunks || chunks.some((c) => sensitiveHit(c) || GUARANTEE.test(c))) {
    return block(['arc chunks failed/sensitive — withheld']);
  }
  return pass({ chunks });
}
const timingsGate = (t: unknown): boolean =>
  Array.isArray(t) && t.length >= 1 && t.length <= 4000
  && t.every((w) => isRec(w) && finiteIn(w.startSec, 0, 3600)
    && finiteIn(w.endSec, 0, 3600)
    && (w.endSec as number) > (w.startSec as number));
export function strictKaraokeHighlightState(params: unknown): StrictResult<{
  result: ReturnType<typeof karaokeHighlightState>;
}> {
  if (!isRec(params) || !timingsGate(params.timings)
    || !finiteIn(params.timeSec, 0, 3600)) {
    return block(['karaoke inputs corrupt/NaN/Infinity — owner silently reads corrupt time as no highlight']);
  }
  const result = tryOwner(() => karaokeHighlightState(
    params.timings as never, params.timeSec as number));
  if (!result || !Number.isFinite(result.wordProgress)) {
    return block(['karaoke state failed — unmeasured']);
  }
  return pass({ result });
}
export function strictUsableAlignedTimings(params: unknown): StrictResult<{
  timings: ReturnType<typeof usableAlignedTimings>;
}> {
  if (!isRec(params) || !textGate(params.captionText, 1000)
    || !Array.isArray(params.aligned) || !marksGate(params.aligned)) {
    return block(['aligned timings corrupt/sensitive/guarantee — owner reads phone-word timings as usable sync']);
  }
  const timings = tryOwner(() => usableAlignedTimings(
    params.aligned as never, params.captionText as string));
  if (timings === undefined) return block(['aligned timing check failed — unmeasured']);
  return pass({ timings },
    timings ? [] : ['timings unusable — estimated spread, never fake sync']);
}
export function strictAlignedCaptionTimingsForScene(params: unknown): StrictResult<{
  result: ReturnType<typeof alignedCaptionTimingsForScene>;
}> {
  if (!isRec(params) || !textGate(params.captionText, 1000)
    || !finiteIn(params.sceneStartSec, 0, 3600)
    || !finiteIn(params.sceneDurationSec, 0.01, 600)
    || !optText(params.sttEngine, 100)
    || (params.wordMarks !== undefined && !marksGate(params.wordMarks))
    || (params.transcriptLines !== undefined
      && (!Array.isArray(params.transcriptLines)
        || !jsonGate(params.transcriptLines, 200_000)))) {
    return block(['scene caption timing corrupt/sensitive/guarantee/NaN/Infinity — withheld']);
  }
  const result = tryOwner(() => alignedCaptionTimingsForScene(params as never));
  if (!result || !jsonGate(result, 200_000)) {
    return block(['scene caption timing failed/sensitive — withheld']);
  }
  return pass({ result },
    result.source === 'estimated_spread'
      ? ['estimated spread — not measured sync'] : []);
}
export function strictCanvasCaptionColumn(params: unknown): StrictResult<{
  result: ReturnType<typeof canvasCaptionColumn>;
}> {
  if (!isRec(params)
    || (params.safeZonePreset !== 'instagram_reels_standard'
      && params.safeZonePreset !== 'extra_margin_night')) {
    return block(['safe-zone preset corrupt/sensitive — owner echoes phone preset in errors']);
  }
  const result = tryOwner(() => canvasCaptionColumn(params.safeZonePreset as never));
  if (!result) return block(['caption column failed — unmeasured']);
  return pass({ result });
}

// 5. proofSlate — Approved seal accepts guarantee/clearance
// detail ('Approved · guaranteed all rights cleared') and the
// slate strip prints guarantee/cleared fields; pacing clamps
// absurd values instead of reading unmeasured.
const TOKEN_SNAPSHOT = JSON.stringify(PROOF_SLATE_TOKENS);
export function strictProofSealLabel(params: unknown): StrictResult<{
  label: string;
}> {
  if (JSON.stringify(PROOF_SLATE_TOKENS) !== TOKEN_SNAPSHOT) {
    return block(['slate tokens mutated — seal withheld']);
  }
  if (!isRec(params)
    || !['decision', 'approved', 'blocked', 'evidence', 'hypothesis']
      .includes(params.variant as string)
    || !optText(params.detail, 80)
    || (params.variant === 'approved'
      && params.humanApprovalAttested !== true)) {
    return block(['seal inputs corrupt/sensitive/guarantee/clearance/forged — owner prints Approved with guarantee/clearance detail']);
  }
  const label = tryOwner(() => proofSealLabel(
    params.variant as never, params.detail as string | undefined,
    { humanApprovalAttested: params.humanApprovalAttested as boolean }));
  if (!label || GUARANTEE.test(label) || CLEARANCE.test(label)) {
    return block(['seal label failed/sensitive — withheld']);
  }
  return pass({ label },
    params.variant === 'approved'
      ? ['human-attested approval only — seal is not the gate'] : []);
}
export function strictSlateStripText(params: unknown): StrictResult<{
  line: string;
}> {
  if (!isRec(params) || !Array.isArray(params.fields)
    || params.fields.length === 0 || params.fields.length > 8
    || params.fields.some((f) => !Array.isArray(f) || f.length !== 2
      || !textGate(f[0], 20) || !textGate(f[1], 80))) {
    return block(['slate fields corrupt/sensitive/guarantee/clearance — owner prints guaranteed/cleared strip fields']);
  }
  const line = tryOwner(() => slateStripText(params.fields as never));
  if (!line || sensitiveHit(line) || GUARANTEE.test(line) || CLEARANCE.test(line)) {
    return block(['slate strip failed/sensitive — withheld']);
  }
  return pass({ line });
}
export function strictContrastRatio(params: unknown): StrictResult<{
  ratio: number;
}> {
  const hex = (v: unknown): boolean =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
  if (!isRec(params) || !hex(params.a) || !hex(params.b)) {
    return block(['contrast colours corrupt/sensitive — ratio unmeasured']);
  }
  const ratio = tryOwner(() => contrastRatio(params.a as string, params.b as string));
  if (ratio === null || !finiteIn(ratio, 1, 21)) {
    return block(['contrast ratio failed — unmeasured']);
  }
  return pass({ ratio });
}
export function strictPacingTickCount(params: unknown): StrictResult<{
  ticks: number;
}> {
  if (!isRec(params) || !finiteIn(params.secondsPerShot, 0.1, 60)
    || (params.targetSeconds !== undefined
      && !finiteIn(params.targetSeconds, 1, 600))) {
    return block(['pacing corrupt/NaN/Infinity/absurd — owner clamps 1e-9s pacing to a legible tick count']);
  }
  const ticks = tryOwner(() => pacingTickCount(
    params.secondsPerShot as number,
    (params.targetSeconds as number | undefined) ?? 30));
  if (ticks === null || !intIn(ticks, 3, 24)) {
    return block(['pacing ticks failed — unmeasured']);
  }
  return pass({ ticks });
}

// 6. textCardTreatment — scaledLayout/rule/scale return NaN
// geometry on NaN/Infinity progress, a forged text_card tag
// reads as honest-text scene, ffmpegColor errors echo phone.
export function strictFfmpegColor(params: unknown): StrictResult<{
  color: string;
}> {
  if (!isRec(params) || typeof params.cssHex !== 'string'
    || !/^#[0-9a-fA-F]{6}$/.test(params.cssHex)) {
    return block(['colour corrupt/sensitive — owner echoes phone colour in errors']);
  }
  const color = tryOwner(() => ffmpegColor(params.cssHex as string));
  if (!color) return block(['ffmpeg colour failed — unmeasured']);
  return pass({ color });
}
export function strictPlanTextCardBeats(params: unknown): StrictResult<{
  result: ReturnType<typeof planTextCardBeats>;
}> {
  if (!isRec(params) || !finiteIn(params.durationSec, 0.01, 600)) {
    return block(['text-card duration corrupt/NaN/Infinity — beat plan withheld']);
  }
  const result = tryOwner(() => planTextCardBeats(params.durationSec as number));
  if (!result) return block(['text-card beats failed — unmeasured']);
  return pass({ result });
}
export function strictTextCardLayout(params: unknown): StrictResult<{
  result: ReturnType<typeof textCardLayout>;
}> {
  if (!isRec(params) || !frameDim(params.width) || !frameDim(params.height)) {
    return block(['text-card frame corrupt/huge/NaN — layout withheld']);
  }
  const result = tryOwner(() => textCardLayout(
    params.width as number, params.height as number));
  if (!result || !jsonGate(result, 10_000)) {
    return block(['text-card layout failed — unmeasured']);
  }
  return pass({ result });
}
export function strictTextCardScaledLayout(params: unknown): StrictResult<{
  result: ReturnType<typeof textCardScaledLayout>;
}> {
  if (!isRec(params) || !frameDim(params.width) || !frameDim(params.height)
    || !finiteIn(params.progress, 0, 1)) {
    return block(['scaled layout corrupt/NaN/Infinity — owner returns NaN geometry']);
  }
  const result = tryOwner(() => textCardScaledLayout(
    params.width as number, params.height as number, params.progress as number));
  if (!result || !Number.isFinite(result.scale)
    || !Number.isFinite(result.panel.x) || !Number.isFinite(result.panel.w)) {
    return block(['scaled layout failed/NaN — withheld']);
  }
  return pass({ result });
}
export function strictTextCardTreatmentState(params: unknown): StrictResult<{
  result: ReturnType<typeof textCardTreatmentState>;
}> {
  if (!isRec(params) || !finiteIn(params.durationSec, 0.01, 600)
    || !finiteIn(params.elapsedSec, 0, 600)
    || !frameDim(params.width) || !frameDim(params.height)) {
    return block(['text-card state corrupt/NaN/Infinity — withheld']);
  }
  const result = tryOwner(() => textCardTreatmentState(params as never));
  if (!result || !jsonGate(result, 50_000)) {
    return block(['text-card state failed — unmeasured']);
  }
  return pass({ result });
}
export function strictIsTextCardScene(params: unknown): StrictResult<{
  isTextCard: boolean;
}> {
  if (!isRec(params) || !isRec(params.scene)
    || !jsonGate(params.scene, 50_000)) {
    return block(['scene corrupt/sensitive/guarantee — honest-text read withheld']);
  }
  const isTextCard = tryOwner(() => isTextCardScene(params.scene as never));
  if (isTextCard === null) return block(['text-card scene check failed — unmeasured']);
  return pass({ isTextCard },
    isTextCard ? ['tag only — honest-text claim needs human approval'] : []);
}
export function strictTextCardNightComfort(): StrictResult<{
  result: ReturnType<typeof textCardNightComfort>;
}> {
  const result = tryOwner(() => textCardNightComfort());
  if (!result || !Number.isFinite(result.whiteTypeContrastOnPanel)) {
    return block(['night comfort failed — unmeasured']);
  }
  return pass({ result });
}

// 7. soundPlanAudit — mostly hardened; residual: clearance-
// only licence note passes the floor for personal use and a
// guarantee/clearance note is echoed in issues/note (licence
// verbatim by design, licenceCleared stays false).
export function strictAuditSoundPlan(params: unknown): StrictResult<{
  result: ReturnType<typeof auditSoundPlan>;
}> {
  if (!isRec(params) || typeof params.hasBgm !== 'boolean'
    || typeof params.hasVoice !== 'boolean'
    || !intIn(params.sceneCount, 1, 100)
    || !intIn(params.soundCueCount, 0, 100)
    || (params.bpm !== undefined && params.bpm !== null
      && !finiteIn(params.bpm, 20, 300))
    || (params.mood !== undefined
      && !['calm', 'punchy', 'serious', 'playful'].includes(params.mood as string))
    || (params.duckGain !== undefined && !finiteIn(params.duckGain, 0.01, 1))
    || (params.arrangeEnvelopeGain !== undefined
      && params.arrangeEnvelopeGain !== null
      && !finiteIn(params.arrangeEnvelopeGain, 0.01, 1))
    || !optText(params.bgmLicenceNote, 300)
    || (params.bgmLicenceUse !== undefined
      && params.bgmLicenceUse !== 'agency' && params.bgmLicenceUse !== 'personal')
    || !jsonGate(params, 100_000)) {
    return block(['sound plan corrupt/sensitive/guarantee/clearance/NaN/Infinity — floor withheld, licence never cleared']);
  }
  const result = tryOwner(() => auditSoundPlan(params as never));
  if (!result || result.licenceCleared !== false
    || !jsonGate(result, 100_000)) {
    return block(['sound audit failed/sensitive — withheld']);
  }
  return pass({ result },
    result.pass ? ['sound floor only — licence verbatim, never cleared']
      : ['sound floor failing — not approvable']);
}
export function strictAuditDuckingPlan(params: unknown): StrictResult<{
  result: ReturnType<typeof auditDuckingPlan>;
}> {
  if (!isRec(params) || typeof params.hasBgm !== 'boolean'
    || typeof params.hasVoice !== 'boolean'
    || (params.renderGain !== undefined && params.renderGain !== null
      && !finiteIn(params.renderGain, 0.01, 1))
    || (params.arrangeEnvelopeGain !== undefined
      && params.arrangeEnvelopeGain !== null
      && !finiteIn(params.arrangeEnvelopeGain, 0.01, 1))
    || (params.rampMs !== undefined && !finiteIn(params.rampMs, 0, 1000))
    || (params.reelDurationSec !== undefined && params.reelDurationSec !== null
      && !finiteIn(params.reelDurationSec, 0.01, 600))
    || !jsonGate(params, 100_000)) {
    return block(['ducking plan corrupt/NaN/Infinity — withheld']);
  }
  const result = tryOwner(() => auditDuckingPlan(params as never));
  if (!result || !jsonGate(result, 100_000)) {
    return block(['ducking audit failed/sensitive — withheld']);
  }
  return pass({ result },
    result.verdict === 'pass' ? ['planned ducking only — not heard audio']
      : ['ducking not passing — approval blocked']);
}

export const BATCH60_OWNER_FIXES: string[] = [
  '1. scriptAuditGate: refreshScriptAudit must not preserve a forged repair record verbatim (phone/guarantee detail, rounds 999 today); audit must withhold sensitive/guarantee/clearance/injection niche/topic and phone figures; repair must not spell phone numbers into voice/caption or echo them in disclosures — this gate feeds approval.',
  '2. ttsEarsHarness: verify must withhold sensitive/guarantee/clearance disclosure/quota prose (echoed verbatim today); planEarsQuotaSpend must reject negative spentToday, fractional/huge caps and null (allowed:true at -999/1e9 today, quota burn); diff/fingerprint null must error cleanly; word marks must reject sensitive words; freeze spec/tolerances/quota-lane objects.',
  '3. ffmpegFilters: bound zoom/focal output dims and duration (1e9x1e9, d=6e10 frames today — render DoS), bound xfade step durations (5e8s today), speed-ramp hasAudio must be an exact boolean (string false renders audio today), empty xfade must not total 0, errors must not echo sensitive transition/variable text.',
  '4. canvasEffectsRenderer: wrap/arc/usable-timings must withhold sensitive/guarantee/clearance caption text instead of returning it for render, preset errors must not echo sensitive text, karaoke NaN/Infinity time must read unmeasured not silently no-highlight.',
  '5. proofSlate: proofSealLabel/slateStripText must reject guarantee/clearance detail and fields (Approved · guaranteed all rights cleared today); pacingTickCount must read unmeasured on absurd pacing instead of clamping to a legible count.',
  '6. textCardTreatment: textCardScaledLayout/rule/scale must error on NaN/Infinity progress instead of returning NaN geometry, isTextCardScene forged tags must not alone read as honest-text, ffmpegColor errors must not echo sensitive colour text.',
  '7. soundPlanAudit: clearance-only licence notes must not pass the floor even for personal use and guarantee/clearance notes should be withheld rather than echoed in issues/note; otherwise hardened (licenceCleared false, corrupt/NaN/Infinity fail closed).',
];

export type Batch60QuotaLane = 'critique' | 'stt';
export interface Batch60QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch60QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch60QuotaLane[], licenceNote: string): Batch60QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH60_HUNT_QUALITY_SPECS: Batch60QualitySpec[] = [
  spec('postbox-slot-flap-lift-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned postbox footage; any stock licence verbatim, never cleared'),
  spec('caravan-awning-crank-out-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned caravan footage; any stock licence verbatim, never cleared'),
  spec('kiln-door-brick-slide-reveal', 'originality/saveability',
    ['critique'], 'creator-owned kiln footage; any stock licence verbatim, never cleared'),
  spec('projector-screen-pull-down-reveal', 'hook/creator material',
    ['critique'], 'creator-owned projector footage; any stock licence verbatim, never cleared'),
];
