// Batch 45 part C — problem hunt guards + new dry quality options.
// Hunted fresh (not in batch44, whose seven are being fixed in
// parallel): beatSnappedRecut, colourCast, hookVisualMatch,
// duckingEnvelope, captionGrammar, hookScore, compositionScore.
// Probes were in-memory/temp only with fake numbers; no real
// ledger/store/data touched, no provider calls. Guards only:
// owners are NOT edited here; BATCH45_OWNER_FIXES ranks the source
// fixes. Dry, fail-closed, providerCalls 0, publishes false,
// licence verbatim never cleared, approval gate untouched.
import {
  applyBeatSnappedRecut, planBeatSnappedRecut,
} from '../src/lib/beatSnappedRecut';
import {
  castConsistencyAudit, complementaryCorrection, estimateCast,
} from '../src/lib/colourCast';
import {
  buildHookCardAssEvents, buildHookCardPlan, decideHookVisualMatch,
} from '../src/lib/hookVisualMatch';
import {
  auditDuckingEnvelopeForRun, buildDuckingEnvelopeRecord,
  duckingPlanFingerprint,
} from '../src/lib/duckingEnvelope';
import {
  CAPTION_GRAMMARS, auditCaptionGate, selectCaptionGrammarWithProvenance,
} from '../src/lib/captionGrammar';
import {
  buildThumbnailOptionsBlueprint, computeHookScore, computeRetentionRead,
  isUsableFrameEvidence, isUsableTranscriptLine,
} from '../src/lib/hookScore';
import {
  SPIRAL_POINTS, THIRDS_POINTS, frameInFrameLayout, scoreComposition,
  verticalCropWindow,
} from '../src/lib/compositionScore';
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
const DIGIT_RANGES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
const hasNonAsciiDigits = (s: string) => normalizeDigits(s) !== s;
const figures = (s: string) =>
  [...normalizeDigits(s).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalizeDigits(text).match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const cleanList = (v: unknown, maxItems: number, maxLen: number): v is string[] =>
  Array.isArray(v) && v.length <= maxItems
  && v.every((x) => cleanText(x, maxLen) && !sensitiveHit(x));
const cleanOptional = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === ''
  || (cleanText(v, max) && !sensitiveHit(v) && !PLACEHOLDER.test(v));

// 1. beatSnappedRecut — WORST: applyBeatSnappedRecut trusts a
// forged plan envelope: ok/applyable:true + matching fingerprint
// + proposed durations [-5, 100, 0.01] applies verbatim, claiming
// "total 9s preserved" (no revalidation of version, approval
// flags, boundaries, totals or durations). Fingerprint is
// delimiter-joined, so one scene id "a:3000|b" collides with two
// scenes a+b. source:'none' with a BPM still estimates a downbeat
// grid. lockedBoundaryAfter:"false" locks. Scenes/beats unbounded.
function validateRecutScenes(scenes: unknown): string[] {
  if (!Array.isArray(scenes) || scenes.length === 0 || scenes.length > 30) {
    return ['scenes empty/corrupt/over 30 — re-cut unmeasured and bounded'];
  }
  const seen = new Set<string>();
  let total = 0;
  for (const [i, s] of scenes.entries()) {
    if (!isRec(s) || !cleanText(s.id, 80) || /[|:]/.test(s.id)
      || sensitiveHit(s.id)) {
      return [`scene ${i + 1} id corrupt/invisible/sensitive/delimiter-bearing — fingerprint identity ambiguous, withheld`];
    }
    const key = s.id.trim().toLowerCase();
    if (seen.has(key)) return [`duplicate scene id "${s.id}" (case/padding variant) — boundaries untraceable`];
    seen.add(key);
    if (!fin(s.durationSec) || s.durationSec < 0.1 || s.durationSec > 60) {
      return [`scene ${i + 1} duration corrupt/out of range — timing unmeasured`];
    }
    total += s.durationSec;
    if (s.lockedBoundaryAfter !== undefined
      && typeof s.lockedBoundaryAfter !== 'boolean') {
      return [`scene ${i + 1} lockedBoundaryAfter must be an exact boolean — "false" the string never locks/unlocks`];
    }
  }
  if (total > 600) return ['total duration over 600s — re-cut bounded, split first'];
  return [];
}
export function strictBeatRecutPlan(
  scenes: unknown, beatMap: unknown, opts: unknown = {},
): StrictResult<{ plan: ReturnType<typeof planBeatSnappedRecut> }> {
  const sceneErr = validateRecutScenes(scenes);
  if (sceneErr.length) return block(sceneErr);
  const total = (scenes as Array<{ durationSec: number }>)
    .reduce((a, s) => a + s.durationSec, 0);
  if (!isRec(beatMap) || !['detected', 'declared', 'none'].includes(beatMap.source as string)) {
    return block(['beatMap/source missing or unknown — downbeat provenance untrusted']);
  }
  if (beatMap.bpm !== undefined && beatMap.bpm !== null
    && (!fin(beatMap.bpm) || beatMap.bpm < 40 || beatMap.bpm > 220)) {
    return block(['bpm corrupt/out of 40..220 — tempo unmeasured']);
  }
  for (const f of ['beatsSec', 'downbeatsSec'] as const) {
    const times = beatMap[f];
    if (times !== undefined
      && (!Array.isArray(times) || times.length > 1000
        || times.some((t, i) => !fin(t) || t < 0 || t > total
          || (i > 0 && t <= (times[i - 1] as number))))) {
      return block([`${f} corrupt/oversize/unsorted/duplicate/outside timeline — beat evidence untrusted, never silently dropped`]);
    }
  }
  if (beatMap.source === 'none'
    && (beatMap.bpm != null
      || (Array.isArray(beatMap.beatsSec) && beatMap.beatsSec.length > 0)
      || (Array.isArray(beatMap.downbeatsSec) && beatMap.downbeatsSec.length > 0))) {
    return block(['source "none" with BPM/beats/downbeats present — provenance contradiction; owner would still estimate a grid']);
  }
  if (!isRec(opts)) return block(['options corrupt']);
  const windowSec = opts.windowSec ?? 0.35;
  const minSceneSec = opts.minSceneSec ?? 0.8;
  const maxSceneSec = opts.maxSceneSec ?? 4;
  const hookHoldSec = opts.hookHoldSec ?? 2.5;
  if (!fin(windowSec) || windowSec <= 0 || windowSec > 1
    || !fin(minSceneSec) || minSceneSec < 0.1
    || !fin(maxSceneSec) || maxSceneSec < minSceneSec || maxSceneSec > 60
    || !fin(hookHoldSec) || hookHoldSec <= 0 || hookHoldSec > maxSceneSec) {
    return block(['window/min/max/hook-hold options corrupt — invariants unmeasured, hook hold never zeroed silently']);
  }
  const plan = planBeatSnappedRecut(scenes as never, beatMap as never, opts as never);
  if (!plan.ok || plan.errors.length) {
    return block(plan.errors.length ? plan.errors : ['re-cut plan not ok — withheld']);
  }
  if (plan.approvalRequired !== true || plan.autoApply !== false) {
    return block(['plan envelope is not approval-gated — withheld']);
  }
  if (!plan.applyable) {
    return block(plan.blocks.length ? plan.blocks : ['plan not applyable — original boundaries stand']);
  }
  const proposedTotal = plan.scenes.reduce((a, s) => a + s.proposedDurationSec, 0);
  if (Math.abs(proposedTotal - plan.totalDurationSec) > 0.001
    || plan.scenes.some((s) => !(s.proposedDurationSec > 0))
    || plan.boundaries.some((b) => Math.abs(b.deltaSec) > plan.windowSec + 0.001)) {
    return block(['plan invariants do not re-prove — withheld, never applied on trust']);
  }
  const warnings = ['gated plan only; explicit human approval required, auto-apply off'];
  if (plan.evidence === 'bpm_grid_estimated') {
    warnings.push('downbeats are a BPM-grid estimate anchored at 0s, not measured timestamps');
  }
  if (plan.snappedRatio !== null && plan.snappedRatio < 1) {
    warnings.push(`only ${plan.snappedCount}/${plan.boundaryCount} boundaries snapped — unsnapped ones are disclosed, not beat-synced`);
  }
  return pass({ plan }, warnings);
}
export function strictBeatRecutApply(
  scenes: unknown, plan: unknown, beatMap: unknown,
  opts: unknown, approved: unknown,
): StrictResult<{ result: ReturnType<typeof applyBeatSnappedRecut> }> {
  if (approved !== true) {
    return block(['approved must be exact true — boundaries unchanged (approval gate)']);
  }
  // Never trust the supplied plan: re-plan from scenes+evidence and
  // require the supplied envelope to match the fresh plan exactly.
  const fresh = strictBeatRecutPlan(scenes, beatMap, opts);
  if (fresh.verdict === 'block' || !fresh.value) return block(fresh.reasons);
  const f = fresh.value.plan;
  if (!isRec(plan) || plan.version !== f.version || plan.ok !== true
    || plan.applyable !== true || plan.approvalRequired !== true
    || plan.autoApply !== false
    || plan.inputFingerprint !== f.inputFingerprint
    || plan.snappedCount !== f.snappedCount
    || plan.boundaryCount !== f.boundaryCount
    || plan.totalDurationSec !== f.totalDurationSec
    || !Array.isArray(plan.scenes) || plan.scenes.length !== f.scenes.length
    || plan.scenes.some((s, i) => !isRec(s)
      || s.id !== f.scenes[i].id
      || s.proposedDurationSec !== f.scenes[i].proposedDurationSec)) {
    return block(['supplied plan does not match a fresh re-plan — forged/stale plan withheld, boundaries unchanged']);
  }
  const result = applyBeatSnappedRecut(scenes as never, f, { approved: true, beatMap: beatMap as never, planOptions: opts as never });
  if (!result.applied) return block([result.reason]);
  return pass({ result }, fresh.warnings);
}

// 2. colourCast — complementaryCorrection splices caller
// input/output labels verbatim into the ffmpeg filter graph
// ("0:v];evil[" breaks out of the label), and a forged cast
// direction throws on COMPLEMENT[direction].slice. Scale is
// guessed (any channel >1 means 0..255). Consistency threshold
// 1000 audits opposite casts clean; null scene list audits [].
const LABEL_RE = /^[A-Za-z0-9_:.-]{1,32}$/;
function validateMean(v: unknown): string[] {
  if (!isRec(v) || !isRec(v.mean)
    || (v.scale !== '0-1' && v.scale !== '0-255')) {
    return ['mean/scale missing — declare scale "0-1" or "0-255", never guessed'];
  }
  const max = v.scale === '0-1' ? 1 : 255;
  const channels = [v.mean.r, v.mean.g, v.mean.b];
  if (!channels.every((c) => fin(c) && c >= 0 && c <= max)) {
    return [`mean channels corrupt/outside declared ${v.scale} scale — cast unmeasured`];
  }
  if (v.scale === '0-255' && channels.every((c) => (c as number) <= 1)) {
    return ['mean declared 0-255 but every channel <=1 — scale ambiguous, owner would read it as 0-1; re-declare'];
  }
  return [];
}
export function strictCastCorrection(input: unknown): StrictResult<{
  cast: ReturnType<typeof estimateCast>;
  correction: ReturnType<typeof complementaryCorrection>;
}> {
  const err = validateMean(input);
  if (err.length) return block(err);
  const rec = input as Record<string, unknown>;
  for (const f of ['inputLabel', 'outputLabel'] as const) {
    if (rec[f] !== undefined
      && (typeof rec[f] !== 'string' || !LABEL_RE.test(rec[f] as string))) {
      return block([`${f} is not a plain ffmpeg label — labels are never spliced raw into a filter graph`]);
    }
  }
  if (rec.maxOpacity !== undefined
    && (!fin(rec.maxOpacity) || rec.maxOpacity < 0 || rec.maxOpacity > 0.35)) {
    return block(['maxOpacity corrupt/over the 0.35 cap — correction unmeasured']);
  }
  const cast = estimateCast(rec.mean as never, { scale: rec.scale as '0-1' | '0-255' });
  if (!cast.measured) return block(['cast unmeasured — no correction prescribed']);
  const correction = complementaryCorrection(cast, {
    inputLabel: rec.inputLabel as string | undefined,
    outputLabel: rec.outputLabel as string | undefined,
    maxOpacity: rec.maxOpacity as number | undefined,
  });
  return pass({ cast, correction },
    ['mean-colour heuristic only, not colour-managed; check by eye, human approves the render']);
}
export function strictCastConsistency(input: unknown): StrictResult<{
  issues: ReturnType<typeof castConsistencyAudit>;
}> {
  if (!isRec(input) || !Array.isArray(input.casts)
    || input.casts.length < 2 || input.casts.length > 30) {
    return block(['casts empty/single/corrupt/over 30 — consistency unmeasured, never clean-by-empty']);
  }
  for (const c of input.casts) {
    const err = validateMean(c);
    if (err.length) return block(err);
  }
  const threshold = input.divergenceThreshold ?? 0.22;
  if (!fin(threshold) || threshold < 0 || threshold > 0.5) {
    return block(['divergenceThreshold corrupt/over 0.5 — a huge threshold audits opposite casts clean']);
  }
  const issues = castConsistencyAudit(
    (input.casts as Array<Record<string, unknown>>).map((c) => ({
      ...(c.mean as Record<string, unknown>), scale: c.scale,
    })) as never,
    { divergenceThreshold: threshold },
  );
  const blocks = issues.filter((i) => i.severity === 'block');
  if (blocks.length) return block(blocks.map((i) => i.message));
  return pass({ issues }, issues.map((i) => i.message));
}

// 3. hookVisualMatch — premiseVisionVerified:"false" (string)
// keeps an unverified premise clip; visionRelevance:Infinity
// keeps stock ("scored Infinity"); a lone creator/proof/text
// marker string keeps footage with no declaration; the stake
// figure extractor returns a phone number as the figure, drops
// the sign of -5000, and reads no Devanagari figure; ASS
// styleName is spliced verbatim (newline = forged Dialogue line).
const KNOWN_VISUAL_TYPES = new Set(['creator_original', 'proof_card', 'text_card',
  'licensed_stock', 'stock', 'premise_youtube', 'generic_youtube', 'broll',
  'talking_head', 'screen_recording', 'ai_generated_reference']);
const KNOWN_RUNGS = new Set(['creator', 'proof_card', 'text_card',
  'premise_youtube', 'licensed_stock', 'generic_youtube', 'stock']);
export function strictHookVisualDecision(params: unknown): StrictResult<{
  decision: ReturnType<typeof decideHookVisualMatch>;
}> {
  if (!isRec(params) || !cleanText(params.hookText, 300)
    || PLACEHOLDER.test(params.hookText) || sensitiveHit(params.hookText)) {
    return block(['hookText missing/corrupt/invisible/placeholder/sensitive — scene-1 match unmeasured']);
  }
  if (hasNonAsciiDigits(params.hookText)
    || /-\s?\d/.test(params.hookText)
    || figures(params.hookText).some((f) => f.replace(/\D/g, '').length >= 9)) {
    return block(['hook figure is non-ASCII-digit, signed, or phone-length — owner figure extraction drops/misreads it; disclosed unmeasured, human judges the stake figure']);
  }
  if (typeof params.premiseAttempted !== 'boolean'
    || (params.premiseVisionVerified !== undefined
      && typeof params.premiseVisionVerified !== 'boolean')) {
    return block(['premiseAttempted/premiseVisionVerified must be exact booleans — "false" the string never verifies a clip']);
  }
  if (params.premiseRelevance !== undefined && params.premiseRelevance !== null
    && (!fin(params.premiseRelevance)
      || params.premiseRelevance < 0 || params.premiseRelevance > 1)) {
    return block(['premiseRelevance corrupt/outside 0..1 — relevance unmeasured']);
  }
  const sc = params.scene1;
  if (sc !== null && sc !== undefined && !isRec(sc)) {
    return block(['scene1 corrupt — visual match unmeasured']);
  }
  const scene = isRec(sc) ? sc : {};
  if (scene.visualSourceType != null
    && !KNOWN_VISUAL_TYPES.has(scene.visualSourceType as string)) {
    return block([`visualSourceType ${String(scene.visualSourceType)} unknown — human reviews, never kept on an unknown marker`]);
  }
  if (scene.fallbackRung != null
    && !KNOWN_RUNGS.has(scene.fallbackRung as string)) {
    return block([`fallbackRung ${String(scene.fallbackRung)} unknown — ladder position untrusted`]);
  }
  if (scene.visualIntent != null && scene.visualIntent !== 'textCard') {
    return block([`visualIntent ${String(scene.visualIntent)} unknown`]);
  }
  if (scene.visionRelevance !== undefined
    && (!fin(scene.visionRelevance)
      || scene.visionRelevance < 0 || scene.visionRelevance > 1)) {
    return block(['visionRelevance corrupt/outside 0..1 — Infinity never keeps stock']);
  }
  const isCreator = scene.visualSourceType === 'creator_original'
    || scene.fallbackRung === 'creator';
  const isProof = scene.visualSourceType === 'proof_card'
    || scene.fallbackRung === 'proof_card';
  const isText = scene.visualSourceType === 'text_card'
    || scene.fallbackRung === 'text_card' || scene.visualIntent === 'textCard';
  if (isCreator && params.creatorMaterialDeclared !== true) {
    return block(['creator marker without creatorMaterialDeclared:true — a marker string alone never keeps footage as creator material']);
  }
  if (isProof && params.proofCardDeclared !== true) {
    return block(['proof-card marker without proofCardDeclared:true — figures verbatim is declared, never assumed']);
  }
  if (isText && params.textCardDeclared !== true) {
    return block(['text-card marker without textCardDeclared:true — designed-card status is declared, never assumed']);
  }
  const decision = decideHookVisualMatch(params as never);
  if (decision.kind === 'keep' && decision.relevance !== null
    && (!fin(decision.relevance)
      || decision.relevance < 0 || decision.relevance > 1)) {
    return block(['keep decision carries corrupt relevance — withheld']);
  }
  return pass({ decision },
    decision.kind === 'keep' && decision.scoreSource === 'stock_vision'
      ? ['stock vision scores the scene need, not the hook stake directly — disclosed']
      : []);
}
export function strictHookCardAssEvents(params: unknown): StrictResult<{
  plan: ReturnType<typeof buildHookCardPlan>; events: string[];
}> {
  if (!isRec(params) || !cleanText(params.hookText, 300)
    || PLACEHOLDER.test(params.hookText) || sensitiveHit(params.hookText)
    || !cleanText(params.reason, 200) || sensitiveHit(params.reason)) {
    return block(['hookText/reason missing/corrupt/invisible/placeholder/sensitive — card withheld']);
  }
  if (params.stakeLine !== undefined && params.stakeLine !== null
    && (!cleanText(params.stakeLine, 300) || PLACEHOLDER.test(params.stakeLine)
      || sensitiveHit(params.stakeLine))) {
    return block(['stakeLine corrupt/invisible/placeholder/sensitive — withheld']);
  }
  if (params.styleName !== undefined
    && (typeof params.styleName !== 'string'
      || !/^[A-Za-z0-9 _-]{1,40}$/.test(params.styleName))) {
    return block(['styleName is not a plain ASS style name — style text is never spliced raw into Dialogue lines']);
  }
  if (!fin(params.startSec) || !fin(params.endSec)
    || params.startSec < 0 || params.endSec <= params.startSec
    || params.endSec > 600
    || !Number.isInteger(params.width) || !Number.isInteger(params.height)
    || (params.width as number) < 16 || (params.width as number) > 7680
    || (params.height as number) < 16 || (params.height as number) > 7680) {
    return block(['window/frame corrupt — card timing/geometry unmeasured']);
  }
  // Rebuild the plan from supplied text; a supplied plan's lines /
  // figure are never trusted.
  const plan = buildHookCardPlan(params.hookText, params.reason,
    { stakeLine: (params.stakeLine as string | null) ?? null });
  if (plan.stakeFigure && sensitiveHit(plan.stakeFigure)) {
    return block(['extracted stake figure is sensitive/phone-length — card withheld']);
  }
  const events = buildHookCardAssEvents({
    plan, startSec: params.startSec, endSec: params.endSec,
    width: params.width as number, height: params.height as number,
    styleName: params.styleName as string | undefined,
  });
  if (!events.length || events.some((e) => !e.startsWith('Dialogue:') || /[\r\n]/.test(e))) {
    return block(['ASS events corrupt/empty — card withheld']);
  }
  return pass({ plan, events },
    ['card text verbatim from supplied hook/stake only; human approves before render']);
}

// 4. duckingEnvelope — stripping planFingerprint to null bypasses
// the stale check: a swapped music track audits PASS. Build
// accepts garbage source (echoed with bidi+phone into the
// disclosure) and garbage recordedAt; hasVoice with zero voice
// windows passes with coverage null; gains of 0.00001 round to a
// 0-gain curve; fingerprint throws on a null scene; audit throws
// on a null run; sanitize preserves a bidi/phone fingerprint.
const DUCK_SOURCES = ['arranged_envelope', 'raw_track_fallback', 'no_voice_solo'];
function validateWindows(windows: unknown, reel: number): string[] {
  if (!Array.isArray(windows) || windows.length > 40) {
    return ['voiceWindows corrupt/over 40 — ducking coverage unmeasured'];
  }
  let prevEnd = -Infinity;
  for (const w of windows) {
    if (!isRec(w) || !fin(w.startSec) || !fin(w.endSec)
      || w.startSec < 0 || w.endSec <= w.startSec || w.endSec > reel + 0.001
      || w.startSec < prevEnd - 0.001) {
      return ['a voice window is corrupt/overlapping/outside the reel — coverage unmeasured'];
    }
    prevEnd = Math.max(prevEnd, w.endSec);
  }
  return [];
}
function validateDuckScenes(scenes: unknown): string[] {
  if (!Array.isArray(scenes) || scenes.length === 0 || scenes.length > 30
    || scenes.some((s) => !isRec(s) || !fin(s.durationSec)
      || s.durationSec <= 0 || s.durationSec > 60)) {
    return ['scenes empty/corrupt/over 30 — plan fingerprint unmeasured, never a throw'];
  }
  return [];
}
export function strictDuckingEnvelopeBuild(input: unknown): StrictResult<{
  record: NonNullable<ReturnType<typeof buildDuckingEnvelopeRecord>>;
}> {
  if (!isRec(input) || !DUCK_SOURCES.includes(input.source as string)
    || typeof input.hasBgm !== 'boolean' || typeof input.hasVoice !== 'boolean') {
    return block(['source/hasBgm/hasVoice corrupt — envelope unmeasured, garbage source never echoed into a disclosure']);
  }
  if (!fin(input.envelopeGain) || input.envelopeGain < 0.001 || input.envelopeGain > 1
    || !fin(input.renderGain) || input.renderGain < 0.001 || input.renderGain > 1
    || !fin(input.reelDurationSec) || input.reelDurationSec <= 0
    || input.reelDurationSec > 600
    || (input.rampMs !== undefined
      && (!fin(input.rampMs) || input.rampMs < 0 || input.rampMs > 1000))) {
    return block(['gains/ramp/reel corrupt — gains under 0.001 round to a 0-gain curve, never persisted as measured']);
  }
  const winErr = validateWindows(input.voiceWindows ?? [], input.reelDurationSec);
  if (winErr.length) return block(winErr);
  if (input.hasBgm && input.hasVoice
    && (!Array.isArray(input.voiceWindows) || input.voiceWindows.length === 0)) {
    return block(['hasVoice with zero voice windows — coverage unmeasured, never a pass with null coverage']);
  }
  if (input.recordedAt !== undefined
    && (!cleanText(input.recordedAt, 40)
      || Number.isNaN(Date.parse(input.recordedAt)))) {
    return block(['recordedAt corrupt — envelope dating untrusted']);
  }
  if (input.hasBgm) {
    const sceneErr = validateDuckScenes(input.scenes);
    if (sceneErr.length) return block(sceneErr);
    if (!cleanText(input.licensedMusicAssetId, 160)
      || sensitiveHit(input.licensedMusicAssetId)) {
      return block(['licensedMusicAssetId missing/corrupt/sensitive — fingerprint identity unmeasured']);
    }
  }
  const record = buildDuckingEnvelopeRecord(input as never);
  if (!record) return block(['envelope inputs corrupt — not persisted as measured']);
  if (input.hasBgm && !record.planFingerprint) {
    return block(['envelope has no plan fingerprint — staleness could never be judged, withheld']);
  }
  return pass({ record },
    ['plan arithmetic only; bed-vs-voice loudness in the rendered mix is unmeasured dry']);
}
export function strictDuckingEnvelopeAudit(run: unknown): StrictResult<{
  audit: ReturnType<typeof auditDuckingEnvelopeForRun>;
}> {
  if (!isRec(run)) return block(['run corrupt — ducking unmeasured, never a throw']);
  const sceneErr = validateDuckScenes(run.scenes);
  if (sceneErr.length) return block(sceneErr);
  if (!cleanText(run.licensedMusicAssetId, 160)
    || sensitiveHit(run.licensedMusicAssetId)
    || !isRec(run.musicTrack) || !fin(run.musicTrack.volumeRatio)
    || run.musicTrack.volumeRatio < 0.001 || run.musicTrack.volumeRatio > 1
    || typeof run.audioWavBase64 !== 'string' || !run.audioWavBase64.length) {
    return block(['music asset/gain/voice presence corrupt — ducking applicability unmeasured']);
  }
  const env = run.duckingEnvelope;
  if (!isRec(env) || !DUCK_SOURCES.includes(env.source as string)
    || !cleanText(env.recordedAt, 40) || Number.isNaN(Date.parse(env.recordedAt))
    || !fin(env.envelopeGain) || env.envelopeGain < 0.001
    || !fin(env.renderGain) || env.renderGain < 0.001
    || !fin(env.reelDurationSec) || env.reelDurationSec <= 0) {
    return block(['persisted envelope missing/corrupt — ducking unmeasured, not a pass']);
  }
  if (!cleanText(env.planFingerprint, 80) || sensitiveHit(env.planFingerprint)) {
    return block(['planFingerprint missing/corrupt/sensitive — a stripped fingerprint must never bypass the stale check']);
  }
  for (const f of ['method', 'disclosure'] as const) {
    if (env[f] !== undefined
      && (!cleanText(env[f], 600) || sensitiveHit(env[f] as string))) {
      return block([`envelope ${f} corrupt/invisible/sensitive — withheld`]);
    }
  }
  const winErr = validateWindows(env.voiceWindows, env.reelDurationSec);
  if (winErr.length) return block(winErr);
  if (!Array.isArray(env.voiceWindows) || env.voiceWindows.length === 0) {
    return block(['envelope has zero voice windows on a voiced run — coverage unmeasured']);
  }
  const current = duckingPlanFingerprint({
    scenes: run.scenes as never,
    licensedMusicAssetId: run.licensedMusicAssetId,
    renderGain: run.musicTrack.volumeRatio,
  });
  if (!current || env.planFingerprint !== current) {
    return block(['envelope fingerprint does not match the current scenes/track/gain — stale or tampered, ducking unmeasured']);
  }
  if (run.audioHookEvidence !== undefined && run.audioHookEvidence !== null) {
    if (!isRec(run.audioHookEvidence)
      || (run.audioHookEvidence.bgmGainApplied !== undefined
        && run.audioHookEvidence.bgmGainApplied !== null
        && !fin(run.audioHookEvidence.bgmGainApplied))) {
      return block(['audio-hook evidence corrupt — masking cross-check unmeasured']);
    }
  }
  const audit = auditDuckingEnvelopeForRun(run as never);
  if (audit.verdict !== 'pass' && audit.verdict !== 'warn') {
    return block([...audit.blocks, ...audit.warns, audit.disclosure]);
  }
  return pass({ audit }, audit.warns);
}

// 5. captionGrammar — a caption with NO duration passes with
// charsPerSec:null (reading speed unmeasured, passed-by-absence);
// maxCharsPerLine:Infinity disables the safe-zone wrap check; a
// forged grammar object (title_only, floors zeroed) passes an
// object-label caption at alignment 0; a phone-number caption
// aligned with the voice line passes; Devanagari digits tokenise
// to nothing, so "rent ५०००" aligns 1.0 against "rent 9000";
// isRapidList:"false" selects list_verdict; CAPTION_GRAMMARS is
// mutable; auditCaptionGate(null) throws.
const GRAMMAR_FIELDS = ['type', 'role', 'reveal', 'emphasis', 'maxWords',
  'maxCharsPerLine', 'maxLines', 'minAlignment', 'maxCharsPerSec', 'source',
  'allowObjectLabels', 'timingNote'] as const;
export function strictCaptionGate(input: unknown): StrictResult<{
  gate: ReturnType<typeof auditCaptionGate>;
}> {
  if (!isRec(input) || !cleanText(input.caption, 500)
    || PLACEHOLDER.test(input.caption) || sensitiveHit(input.caption)
    || !cleanText(input.voiceoverLine, 500)
    || PLACEHOLDER.test(input.voiceoverLine)
    || sensitiveHit(input.voiceoverLine)) {
    return block(['caption/voiceoverLine missing/corrupt/invisible/placeholder/sensitive — caption gate unmeasured, never a throw']);
  }
  if (hasNonAsciiDigits(input.caption) || hasNonAsciiDigits(input.voiceoverLine)) {
    return block(['caption/voice carries non-ASCII digits the owner tokeniser drops — figure alignment disclosed unmeasured, human judges']);
  }
  const grammar = input.grammar;
  if (!isRec(grammar) || !(grammar.type as string in CAPTION_GRAMMARS)) {
    return block(['grammar missing/unknown type — budgets untrusted']);
  }
  const canonical = CAPTION_GRAMMARS[grammar.type as keyof typeof CAPTION_GRAMMARS];
  if (GRAMMAR_FIELDS.some((f) => grammar[f] !== canonical[f])) {
    return block(['grammar object differs from the canonical grammar — forged budgets/floors never pass a caption']);
  }
  if (!fin(input.durationSec) || input.durationSec <= 0 || input.durationSec > 60) {
    return block(['durationSec missing/corrupt — reading speed unmeasured, never passed-by-absence']);
  }
  if (input.maxCharsPerLine !== undefined
    && (!Number.isInteger(input.maxCharsPerLine)
      || (input.maxCharsPerLine as number) < 8
      || (input.maxCharsPerLine as number) > 60)) {
    return block(['maxCharsPerLine corrupt/out of 8..60 — Infinity never disables the safe-zone wrap check']);
  }
  if (!cleanOptional(input.visualDescription, 500)) {
    return block(['visualDescription corrupt/invisible/sensitive']);
  }
  if (input.concreteNouns !== undefined
    && !cleanList(input.concreteNouns, 20, 80)) {
    return block(['concreteNouns corrupt/invisible/oversize']);
  }
  const gate = auditCaptionGate(input as never);
  if (!gate.passed) return block(gate.blocking, gate.warnings);
  return pass({ gate }, gate.warnings);
}
export function strictCaptionGrammarSelect(signals: unknown): StrictResult<{
  selection: ReturnType<typeof selectCaptionGrammarWithProvenance>;
}> {
  if (!isRec(signals)) return block(['signals corrupt — grammar selection unmeasured']);
  for (const f of ['niche', 'format', 'goal', 'topic'] as const) {
    if (!cleanOptional(signals[f], 200)) {
      return block([`${f} corrupt/invisible/sensitive`]);
    }
  }
  for (const f of ['isRapidList', 'hasVoiceover'] as const) {
    if (signals[f] !== undefined && typeof signals[f] !== 'boolean') {
      return block([`${f} must be an exact boolean — "false" the string never selects a grammar`]);
    }
  }
  const selection = selectCaptionGrammarWithProvenance(signals as never);
  return pass({ selection },
    selection.confidence === 'default_fallback' ? [selection.disclosure] : []);
}

// 6. hookScore — hook "stall rent 5000" over caption/voice
// "stall rent 9999" scores 9.7 with "appears directly" (4/5
// tokens; the figure itself never checked). A phone number in
// hook/caption scores 9.7 and rides screenSummary/audioSummary
// raw. Thumbnail blueprint with NO frames claims a frame was
// "checked for luminance contrast" / a "canvas scan" that never
// happened. Retention trusts a forged {score:9, appears:true}.
// first3HookOverlapSec counts "rent rent" as 2 hook hits.
// computeHookScore(null) throws; scenes/frames unbounded.
function validateHookScenes(scenes: unknown): string[] {
  if (!Array.isArray(scenes) || scenes.length === 0 || scenes.length > 30) {
    return ['scenes empty/corrupt/over 30 — hook score unmeasured and bounded'];
  }
  const seen = new Set<number>();
  for (const [i, s] of scenes.entries()) {
    if (!isRec(s) || !Number.isInteger(s.sceneNumber)
      || (s.sceneNumber as number) < 1 || seen.has(s.sceneNumber as number)
      || !fin(s.durationSec) || s.durationSec <= 0 || s.durationSec > 60) {
      return [`scene ${i + 1} number/duration corrupt/duplicate — timing unmeasured`];
    }
    seen.add(s.sceneNumber as number);
    for (const f of ['onScreenCaption', 'voiceoverLine', 'visualDescription', 'soundCue'] as const) {
      if (!cleanOptional(s[f], 500)) {
        return [`scene ${i + 1} ${f} corrupt/invisible/placeholder/sensitive — withheld`];
      }
    }
    if (s.beatSynced !== undefined && typeof s.beatSynced !== 'boolean') {
      return [`scene ${i + 1} beatSynced must be an exact boolean`];
    }
  }
  return [];
}
function validateEyes(eyes: unknown, total: number): string[] {
  if (eyes === undefined || eyes === null) return [];
  if (!isRec(eyes)) return ['eyesAndEars corrupt — evidence untrusted'];
  const frames = eyes.frames ?? [];
  const lines = eyes.transcriptLines ?? [];
  if (!Array.isArray(frames) || frames.length > 100
    || !Array.isArray(lines) || lines.length > 200) {
    return ['frames/transcript corrupt/oversize — evidence bounded'];
  }
  for (const f of frames) {
    if (!isUsableFrameEvidence(f, total)
      || !cleanOptional((f as unknown as Record<string, unknown>).onScreenText, 500)
      || !cleanOptional((f as unknown as Record<string, unknown>).action, 500)
      || sensitiveHit(String((f as unknown as Record<string, unknown>).visionModel))) {
      return ['a frame is unusable/corrupt/sensitive — frame evidence untrusted'];
    }
  }
  for (const l of lines) {
    if (!isUsableTranscriptLine(l, total)
      || sensitiveHit((l as unknown as Record<string, unknown>).text as string)
      || INVISIBLE.test((l as unknown as Record<string, unknown>).text as string)) {
      return ['a transcript line is unusable/corrupt/sensitive — transcript evidence untrusted'];
    }
  }
  return [];
}
function validateHookRun(input: unknown): string[] {
  if (!isRec(input) || !cleanText(input.hook, 300)
    || PLACEHOLDER.test(input.hook) || sensitiveHit(input.hook)) {
    return ['hook missing/corrupt/invisible/placeholder/sensitive — hook score unmeasured, never a throw'];
  }
  const sceneErr = validateHookScenes(input.scenes);
  if (sceneErr.length) return sceneErr;
  const total = (input.scenes as Array<{ durationSec: number }>)
    .reduce((a, s) => a + s.durationSec, 0);
  return validateEyes(input.eyesAndEars, total);
}
export function strictHookScore(input: unknown): StrictResult<{
  score: ReturnType<typeof computeHookScore>;
}> {
  const err = validateHookRun(input);
  if (err.length) return block(err);
  const rec = input as Record<string, unknown>;
  const scenes = rec.scenes as Array<Record<string, unknown>>;
  let cursor = 0;
  const first3Text: string[] = [];
  for (const s of scenes) {
    const start = cursor;
    cursor += s.durationSec as number;
    if (Math.min(cursor, 3) - start >= 0.5) {
      first3Text.push(String(s.onScreenCaption ?? ''), String(s.voiceoverLine ?? ''));
    }
  }
  const eyes = isRec(rec.eyesAndEars) ? rec.eyesAndEars : {};
  for (const f of (Array.isArray(eyes.frames) ? eyes.frames : []) as Array<Record<string, unknown>>) {
    if ((f.timestampSec as number) <= 3) first3Text.push(String(f.onScreenText ?? ''));
  }
  for (const l of (Array.isArray(eyes.transcriptLines) ? eyes.transcriptLines : []) as Array<Record<string, unknown>>) {
    if ((l.startSec as number) < 3) first3Text.push(String(l.text ?? ''));
  }
  const shown = figures(first3Text.join(' '));
  const missing = figures(rec.hook as string).filter((f) => !shown.includes(f));
  if (missing.length) {
    return block([`hook figure(s) ${missing.join(', ')} absent from first-3s caption/voice/frame text — token overlap never earns figure credit`]);
  }
  const score = computeHookScore(input as never);
  if (sensitiveHit(`${score.screenSummary} ${score.audioSummary}`)
    || INVISIBLE.test(`${score.screenSummary} ${score.audioSummary}`)) {
    return block(['score summaries carry sensitive/invisible text — withheld']);
  }
  return pass({ score },
    ['deterministic hook heuristic only — not a judge score, not measured retention']);
}
export function strictThumbnailBlueprint(run: unknown): StrictResult<{
  options: ReturnType<typeof buildThumbnailOptionsBlueprint>;
}> {
  const err = validateHookRun(run);
  if (err.length) return block(err);
  const rec = run as Record<string, unknown>;
  const total = (rec.scenes as Array<{ durationSec: number }>)
    .reduce((a, s) => a + s.durationSec, 0);
  const eyes = isRec(rec.eyesAndEars) ? rec.eyesAndEars : {};
  const frames = Array.isArray(eyes.frames) ? eyes.frames : [];
  if (!frames.some((f) => isUsableFrameEvidence(f, total))) {
    return block(['no usable sampled frame — owner blueprint would claim a luminance-contrast check/canvas scan that never happened; contrast unmeasured']);
  }
  const options = buildThumbnailOptionsBlueprint(run as never);
  if (options.length !== 3
    || options.some((o) => sensitiveHit(`${o.captionOverlay} ${o.reason}`)
      || INVISIBLE.test(`${o.captionOverlay} ${o.reason}`))) {
    return block(['thumbnail options corrupt/sensitive — withheld']);
  }
  return pass({ options },
    ['thumbnail specs only; contrast read is from supplied frame evidence, not a fresh scan']);
}
export function strictRetentionRead(
  scenes: unknown, hookInput: unknown,
): StrictResult<{ read: ReturnType<typeof computeRetentionRead> }> {
  const sceneErr = validateHookScenes(scenes);
  if (sceneErr.length) return block(sceneErr);
  if (!isRec(hookInput)) {
    return block(['hook evidence missing — retention hook risk unmeasured, a supplied score object is never trusted']);
  }
  const scored = strictHookScore({ ...hookInput, scenes });
  if (scored.verdict === 'block' || !scored.value) return block(scored.reasons);
  const read = computeRetentionRead(scenes as never, scored.value.score);
  return pass({ read },
    ['retention is an estimate from scene timing/hook evidence — not platform insights']);
}

// 7. compositionScore — frameInFrameLayout with a tall inner
// picture puts the caption band at y 0.94..1.04 (outside the
// frame, overlapping the inner picture it must stay clear of);
// position:"banana" silently reads upper; THIRDS/SPIRAL points
// are mutable (moving one re-scores every subject); a 1e9x10
// source with targetAspect 1000 crops "measured" at 10000x10;
// focalTargetFrac(NaN) invents a thirds/golden target;
// scoreComposition(null) throws.
const CANONICAL_THIRDS = [[1 / 3, 1 / 3], [2 / 3, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 2 / 3]];
const CANONICAL_SPIRAL = [[0.3819660112501051, 0.3819660112501051],
  [0.6180339887498949, 0.3819660112501051], [0.3819660112501051, 0.6180339887498949],
  [0.6180339887498949, 0.6180339887498949]];
function focalPointsIntact(): boolean {
  const intact = (pts: ReadonlyArray<{ x: number; y: number }>, canon: number[][]) =>
    pts.length === canon.length
    && pts.every((p, i) => Math.abs(p.x - canon[i][0]) < 1e-9
      && Math.abs(p.y - canon[i][1]) < 1e-9);
  return intact(THIRDS_POINTS, CANONICAL_THIRDS)
    && intact(SPIRAL_POINTS, CANONICAL_SPIRAL);
}
function validateBox(box: unknown): string[] {
  if (!isRec(box) || ![box.x, box.y, box.w, box.h].every(fin)
    || (box.w as number) <= 0 || (box.h as number) <= 0
    || (box.x as number) < 0 || (box.y as number) < 0
    || (box.x as number) + (box.w as number) > 1
    || (box.y as number) + (box.h as number) > 1) {
    return ['subject box corrupt/clipped/outside frame — composition unmeasured, never re-centred'];
  }
  return [];
}
export function strictCompositionScore(params: unknown): StrictResult<{
  score: ReturnType<typeof scoreComposition>;
}> {
  if (!isRec(params)) return block(['params corrupt — composition unmeasured, never a throw']);
  const boxErr = validateBox(params.subjectBox);
  if (boxErr.length) return block(boxErr);
  if (!fin(params.canvasAspect)
    || params.canvasAspect < 0.1 || params.canvasAspect > 10) {
    return block(['canvasAspect corrupt/outside 0.1..10 — composition unmeasured']);
  }
  if (!focalPointsIntact()) {
    return block(['THIRDS/SPIRAL focal points differ from canonical — mutated geometry never re-scores a subject']);
  }
  const score = scoreComposition(params as never);
  if (!score.measured || !fin(score.score)) {
    return block(score.reasons.length ? score.reasons : ['composition unmeasured']);
  }
  return pass({ score },
    ['composition heuristic only — no engagement metric is claimed for this score']);
}
export function strictFrameInFrameLayout(params: unknown): StrictResult<{
  layout: ReturnType<typeof frameInFrameLayout>;
}> {
  if (params !== undefined && !isRec(params)) {
    return block(['params corrupt — layout unmeasured']);
  }
  const p = isRec(params) ? params : {};
  if (p.position !== undefined
    && !['centre', 'upper', 'lower'].includes(p.position as string)) {
    return block([`position ${String(p.position)} unknown — garbage positions never silently read upper`]);
  }
  if (p.innerWidthFrac !== undefined
    && (!fin(p.innerWidthFrac) || p.innerWidthFrac < 0.4 || p.innerWidthFrac > 0.94)) {
    return block(['innerWidthFrac corrupt/outside 0.4..0.94 — layout unmeasured']);
  }
  for (const f of ['innerAspect', 'canvasAspect'] as const) {
    if (p[f] !== undefined && (!fin(p[f]) || (p[f] as number) < 0.1 || (p[f] as number) > 10)) {
      return block([`${f} corrupt/outside 0.1..10 — layout unmeasured`]);
    }
  }
  const layout = frameInFrameLayout(p as never);
  const inFrame = (r: { x: number; y: number; w: number; h: number }) =>
    r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0
    && r.x + r.w <= 1.001 && r.y + r.h <= 1.001;
  const band = layout.captionBand;
  const inner = layout.inner;
  const overlaps = band.y < inner.y + inner.h && inner.y < band.y + band.h;
  if (!inFrame(inner) || !inFrame(band) || overlaps) {
    return block(['frame-in-frame geometry puts the caption band outside the frame or over the inner picture — layout withheld, captions must stay clear']);
  }
  return pass({ layout });
}
export function strictVerticalCropWindow(params: unknown): StrictResult<{
  crop: ReturnType<typeof verticalCropWindow>;
}> {
  if (!isRec(params)
    || !Number.isInteger(params.sourceW) || !Number.isInteger(params.sourceH)
    || (params.sourceW as number) < 16 || (params.sourceW as number) > 7680
    || (params.sourceH as number) < 16 || (params.sourceH as number) > 7680) {
    return block(['source dimensions corrupt/outside 16..7680 — crop unmeasured, never a billion-pixel fallback']);
  }
  const boxErr = validateBox(params.subjectBox);
  if (boxErr.length) return block(boxErr);
  if (params.targetAspect !== undefined
    && (!fin(params.targetAspect)
      || params.targetAspect < 0.1 || params.targetAspect > 10)) {
    return block(['targetAspect corrupt/outside 0.1..10 — crop unmeasured']);
  }
  const crop = verticalCropWindow(params as never);
  if (!crop.measured || !crop.fits
    || crop.w < 2 || crop.h < 2 || crop.w % 2 !== 0 || crop.h % 2 !== 0
    || crop.x < 0 || crop.y < 0
    || crop.x + crop.w > (params.sourceW as number)
    || crop.y + crop.h > (params.sourceH as number)) {
    return block(['crop unmeasured, subject does not fit, or geometry out of frame — do not render from it']);
  }
  return pass({ crop });
}

export const BATCH45_OWNER_FIXES: string[] = [
  '1. beatSnappedRecut: applyBeatSnappedRecut must revalidate the plan it applies — today a forged {ok:true, applyable:true, matching fingerprint, proposed durations [-5,100,0.01]} applies verbatim while claiming the total is preserved; re-plan or re-prove version/approval flags/durations/boundaries/totals at apply. Fingerprint must be unambiguous (delimiter-joined ids collide: one scene "a:3000|b" equals scenes a+b; ms-rounding also merges distinct durations). source:"none" with a BPM must not estimate a downbeat grid; lockedBoundaryAfter exact-boolean ("false" locks today); scenes/beats/downbeats bounded (DP and downbeat-on-beat checks are quadratic unbounded); duplicate/case-variant ids and negative/out-of-timeline beats named, not dropped.',
  '2. colourCast: complementaryCorrection must validate input/output labels before splicing them into the ffmpeg filter graph — "0:v];evil[" breaks out of the label today (filter injection for any caller passing untrusted labels); forged/unknown cast direction must degrade, not throw on COMPLEMENT[direction].slice; mean-colour scale must be declared, not guessed from any channel >1; castConsistencyAudit threshold bounded (1000 audits opposite casts clean) and null/empty scene lists disclose unmeasured instead of []; cast estimates revalidated (strength/axes ranges) before a correction is prescribed.',
  '3. hookVisualMatch: premiseVisionVerified/premiseAttempted exact-boolean — "false" the string keeps an unverified premise clip today; visionRelevance/premiseRelevance must be finite 0..1 (Infinity keeps stock, note prints "scored Infinity"); creator/proof/text markers need a declaration, not a lone string; hookStakeFigure must refuse phone-length figures, keep the sign of -5000, and read or disclose Devanagari/spelled figures instead of returning null/a bare count; buildHookCardAssEvents styleName validated (newline splices a forged Dialogue line today); hook/stake/reason sensitive+invisible+placeholder checked before they ride the card/note; wrapHookLines maxChars finite (NaN wraps to []); isHookCardScene validates line types.',
  '4. duckingEnvelope: a stripped/null planFingerprint must read unmeasured — today it bypasses the stale check and a swapped music track audits PASS; fingerprint required and matched at audit. buildDuckingEnvelopeRecord validates source enum (garbage source with bidi+phone is echoed into the disclosure today), recordedAt parseability, and hasVoice-with-zero-windows (passes today with coverage null); gains floored above the 4dp rounding-to-zero point (0.00001 persists a 0-gain curve); duckingPlanFingerprint/auditDuckingEnvelopeForRun degrade on null scenes/run instead of throwing; sanitizeDuckingEnvelope refuses invisible/sensitive fingerprints; scenes/windows bounded.',
  '5. captionGrammar: missing durationSec must block/unmeasure — today the gate passes with charsPerSec:null (reading speed passed-by-absence); maxCharsPerLine finite-bounded (Infinity disables the safe-zone wrap check); grammar objects validated against the canonical CAPTION_GRAMMARS (a forged title_only grammar with zeroed floors passes an object-label caption at alignment 0) and the grammar table frozen (mutable today); sensitive/invisible caption+voice text blocks (a phone caption aligned with speech passes today); non-ASCII digits tokenise or disclose unmeasured ("rent ५०००" aligns 1.0 against "rent 9000" because the figure vanishes); isRapidList/hasVoiceover exact-boolean ("false" selects list_verdict); auditCaptionGate/select degrade on null instead of throwing.',
  '6. hookScore: the hook figure itself must appear in first-3s text — today "stall rent 5000" over "stall rent 9999" scores 9.7 and claims the hook "appears directly" on 4/5 token overlap; sensitive/invisible/placeholder hook+caption+voice blocks and summaries never echo them raw (a phone number scores 9.7 and rides screenSummary/audioSummary today); thumbnail blueprint must not claim a luminance-contrast check/canvas scan when no frame was sampled (invented measurement today); retention must not trust a supplied {score, hookAppears} object (forged 9/true reads low-risk) — recompute or disclose unmeasured; first3HookOverlapSec counts distinct hook terms ("rent rent" earns full overlap today); null input degrades, scenes/frames/transcript bounded.',
  '7. compositionScore: frameInFrameLayout caption band must stay in-frame and clear of the inner picture — a tall inner picture puts it at y 0.94..1.04 overlapping the inner rect today; position validated (garbage silently reads upper); THIRDS_POINTS/SPIRAL_POINTS frozen (mutating one re-scores every subject today); crop windows bound source dimensions/target aspect (1e9x10 at aspect 1000 crops "measured" 10000x10 today) and report fits honestly; focalTargetFrac validates its point (NaN invents a thirds/golden target); scoreComposition/crop entry points degrade on null instead of throwing.',
];

// New dry quality options (advisory only, licence honest).
export interface Batch45QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch45QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH45_HUNT_QUALITY_SPECS: Batch45QualitySpec[] = [
  spec('mirror-wipe-reveal', 'hook/creator material',
    ['creator wipes the supplied mirror once, reflection clears, supplied caption lands on the clear glass', '<=2 takes, <=10s, figures from buyerDetail only, no other faces/reflections sensitive as declared'],
    ['critique'], 'creator-owned mirror/room footage; any stock licence verbatim, never cleared'),
  spec('shoe-lace-tie-check', 'sound-off/originality',
    ['hands-only laces tie on the supplied shoe, supplied caption, knot pulls tight on the payoff line', 'no faces/plates/address visible, declared by creator'],
    ['critique'], 'creator-owned shoe/floor footage; any stock licence verbatim, never cleared'),
  spec('book-page-flip-payoff', 'originality/saveability',
    ['creator flips the supplied book page, supplied caption over the page, payoff line lands on the turned page', 'figures from buyerDetail only, other page text declared non-sensitive'],
    ['stt', 'critique'], 'creator-owned book/desk footage; any stock licence verbatim, never cleared'),
  spec('plant-water-pour-check', 'creator material/hook',
    ['creator pours water into the supplied plant pot, supplied caption over the leaves', '<=2 takes, <=10s, no faces/plates/address visible as declared'],
    ['critique'], 'creator-owned plant/room footage; any stock licence verbatim, never cleared'),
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
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|million|billion|percent|half|double|triple|dozen)\b/gi;
function inventedFigures(text: string, stake: string): string[] {
  const allowed = figures(stake);
  const allowedWords = new Set((stake.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase()));
  return [
    ...figures(text).filter((f) => !allowed.includes(f)),
    ...((text.match(NUMBER_WORDS) ?? []).map((w) => w.toLowerCase())
      .filter((w) => !allowedWords.has(w))),
    ...(/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(text)
      && !/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(stake) ? ['guarantee'] : []),
  ];
}
function planQuality(
  idx: number, input: unknown, fields: string[],
  build: (v: Record<string, string>, stake: string) => string[],
): StrictResult<{ spec: Batch45QualitySpec; steps: string[] }> {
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
  return pass({ spec: BATCH45_HUNT_QUALITY_SPECS[idx], steps: build(v, stake.value) });
}
export const planMirrorWipeReveal = (input: unknown) =>
  planQuality(0, input, ['captionText'], (v, s) => [
    `Mirror wiped once, reflection clears (<=2 takes, <=10s); caption verbatim on the clear glass: ${v.captionText}`,
    `Stake verbatim: ${s}; no other sensitive reflections, as declared by creator.`,
  ]);
export const planShoeLaceTieCheck = (input: unknown) =>
  planQuality(1, input, ['captionText', 'payoffLine'], (v, s) => [
    `Hands-only laces tie; caption verbatim: ${v.captionText}`,
    `Knot pulls tight on supplied payoff line: ${v.payoffLine}`,
    `Stake verbatim: ${s}; no faces/plates/address visible, as declared by creator.`,
  ]);
export const planBookPageFlipPayoff = (input: unknown) =>
  planQuality(2, input, ['captionText', 'payoffLine'], (v, s) => [
    `Book page flips; caption verbatim over the page: ${v.captionText}`,
    `Payoff line lands on the turned page: ${v.payoffLine}`,
    `Stake verbatim: ${s}; other page text declared non-sensitive by creator.`,
  ]);
export const planPlantWaterPourCheck = (input: unknown) =>
  planQuality(3, input, ['captionText'], (v, s) => [
    `Water poured into the plant pot (<=2 takes, <=10s); caption verbatim: ${v.captionText}`,
    `Stake verbatim: ${s}; no faces/plates/address visible, as declared by creator.`,
  ]);
