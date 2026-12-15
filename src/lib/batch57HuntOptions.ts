// Batch 57 hunt — guards + new quality option names.
// Hunted fresh (not batches 50-56): hookGuard, stakeIntake,
// captionLint, proofCard, assBuilder, costCalculator,
// layoutSafeZones. Probes temp-dir only, fake numbers; no
// ledger/store/data, no provider/network calls.
// Guards only: owners NOT edited; BATCH57_OWNER_FIXES ranks
// source fixes. Dry, fail-closed, providerCalls 0, publishes
// false, licence verbatim, approval gate untouched.
// Options NAMES ONLY (batch58 builds them).
import {
  BANNED_HOOK_OPENERS, buildTopicPromptSection, checkHookQuality,
  fallbackHookFromTopic, repairHook,
} from './hookGuard';
import { assessStakeIntake, buildStakeIntakePlan } from './stakeIntake';
import { captionIsSharp, lintAndRepairCaptions, lintCaption } from './captionLint';
import {
  isProofCardScene, planProofCard, proofAssColour, proofRowRevealSec,
} from './proofCard';
import { escapeAssText, hexToAssColor, wrapCaptionLines } from './assBuilder';
import { summarizeRunModels } from './costCalculator';
import { auditLayoutOverlaps, coverSafeViolations } from './layoutSafeZones';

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
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v)
  && !GUARANTEE.test(v);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};

// 1. hookGuard — WORST: checkHookQuality returns [] for a
// phone+guarantee hook, fallbackHookFromTopic embeds the phone
// in the hook itself, buildTopicPromptSection quotes phone +
// injection topic/exemplars verbatim, repairHook's note echoes
// the rejected phone hook, BANNED_HOOK_OPENERS is mutable.
const BANNED_SNAPSHOT = [...BANNED_HOOK_OPENERS].join('\n');
const bannedIntact = (): boolean =>
  [...BANNED_HOOK_OPENERS].join('\n') === BANNED_SNAPSHOT;
export function strictCheckHookQuality(params: unknown): StrictResult<{
  problems: string[];
}> {
  if (!bannedIntact()) return block(['banned hook openers mutated — hook check withheld']);
  if (!isRec(params) || !textGate(params.hook, 300)) {
    return block(['hook corrupt/sensitive/guarantee — owner check returns no problems for a phone+guarantee hook']);
  }
  const problems = tryOwner(() => checkHookQuality(params.hook as string));
  if (!problems) return block(['hook check failed — unmeasured']);
  return pass({ problems });
}
export function strictFallbackHookFromTopic(params: unknown): StrictResult<{
  hook: string;
}> {
  if (!bannedIntact()) return block(['banned hook openers mutated — fallback withheld']);
  if (!isRec(params) || !textGate(params.topic, 200)
    || (params.exemplars !== undefined
      && (!Array.isArray(params.exemplars) || params.exemplars.length > 20
        || params.exemplars.some((e) => !textGate(e, 300))))) {
    return block(['topic/exemplars corrupt/sensitive — owner embeds a phone topic in the fallback hook']);
  }
  const hook = tryOwner(() => fallbackHookFromTopic(
    params.topic as string, (params.exemplars as string[] | undefined) ?? []));
  if (!hook || sensitiveHit(hook) || GUARANTEE.test(hook)) {
    return block(['fallback hook failed/sensitive — withheld']);
  }
  return pass({ hook }, ['template hook only — human approval required']);
}
export function strictBuildTopicPromptSection(params: unknown): StrictResult<{
  section: string;
}> {
  if (!isRec(params) || !textGate(params.topic, 200)
    || !Array.isArray(params.exemplars) || params.exemplars.length > 20
    || params.exemplars.some((e) => !textGate(e, 300))) {
    return block(['topic/exemplars corrupt/sensitive/injection — owner quotes them verbatim into the prompt']);
  }
  const section = tryOwner(() => buildTopicPromptSection(
    params.topic as string, params.exemplars as string[]));
  if (!section || sensitiveHit(section) || INJECTION.test(section)) {
    return block(['topic prompt section failed/sensitive — withheld']);
  }
  return pass({ section });
}
export function strictRepairHook(params: unknown): StrictResult<{
  result: ReturnType<typeof repairHook>;
}> {
  if (!bannedIntact()) return block(['banned hook openers mutated — repair withheld']);
  if (!isRec(params) || !textGate(params.hook, 300) || !textGate(params.topic, 200)
    || !Array.isArray(params.exemplars) || params.exemplars.length > 20
    || params.exemplars.some((e) => !textGate(e, 300))) {
    return block(['hook/topic corrupt/sensitive — owner note echoes the rejected phone hook verbatim']);
  }
  const result = tryOwner(() => repairHook(
    params.hook as string, params.exemplars as string[], params.topic as string));
  if (!result || sensitiveHit(result.hook)
    || (result.note !== undefined && sensitiveHit(result.note))) {
    return block(['hook repair failed/sensitive — withheld']);
  }
  return pass({ result });
}

// 2. stakeIntake — assessStakeIntake withholds the sendable
// detail but echoes the raw phone-bearing buyerDetail verbatim
// in its `detail` field.
export function strictAssessStakeIntake(params: unknown): StrictResult<{
  result: ReturnType<typeof assessStakeIntake>;
}> {
  if (!isRec(params) || !textGate(params.buyerDetail, 600)
    || (params.topic !== undefined && !textGate(params.topic, 200))) {
    return block(['stake detail corrupt/sensitive/guarantee — owner echoes the raw phone detail in `detail` while withholding sendableDetail']);
  }
  const result = tryOwner(() => assessStakeIntake(params as never));
  if (!result || sensitiveHit(result.detail) || sensitiveHit(result.sendableDetail)) {
    return block(['stake assessment failed/sensitive — withheld']);
  }
  return pass({ result },
    result.bindingReady ? [] : ['not binding-ready — no stake claim']);
}
export function strictBuildStakeIntakePlan(params: unknown): StrictResult<{
  result: ReturnType<typeof buildStakeIntakePlan>;
}> {
  if (!isRec(params)
    || (params.topic !== undefined && !textGate(params.topic, 200))
    || (params.buyerDetail !== undefined && params.buyerDetail !== ''
      && !textGate(params.buyerDetail, 600))) {
    return block(['stake plan inputs corrupt/sensitive — withheld']);
  }
  const result = tryOwner(() => buildStakeIntakePlan(params as never));
  if (!result || sensitiveHit(result.instruction)) {
    return block(['stake plan failed/sensitive — withheld']);
  }
  return pass({ result });
}

// 3. captionLint — a guarantee caption lints clean (null) and
// captionIsSharp reads a phone caption sharp; repair redacts
// the phone but keeps "guaranteed" in the returned scene.
const sceneGate = (s: unknown): boolean => isRec(s)
  && Number.isInteger(s.sceneNumber) && (s.sceneNumber as number) >= 1
  && textGate(s.onScreenCaption, 500) && textGate(s.voiceoverLine, 1000);
export function strictLintCaption(params: unknown): StrictResult<{
  result: ReturnType<typeof lintCaption>;
}> {
  if (!isRec(params) || !sceneGate(params.scene)) {
    return block(['caption scene corrupt/sensitive/guarantee — owner lints a guarantee caption clean']);
  }
  const result = tryOwner(() => lintCaption(params.scene as never));
  if (result === null) return pass({ result }, ['lint clean only — approval gate on']);
  if (!result || sensitiveHit(result.caption) || GUARANTEE.test(result.caption)) {
    return block(['caption lint failed/sensitive — withheld']);
  }
  return pass({ result });
}
export function strictLintAndRepairCaptions(params: unknown): StrictResult<{
  result: ReturnType<typeof lintAndRepairCaptions>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length === 0 || params.scenes.length > 50
    || !params.scenes.every(sceneGate)) {
    return block(['caption scenes corrupt/sensitive/guarantee — owner repair keeps "guaranteed" in the returned scene']);
  }
  const result = tryOwner(() => lintAndRepairCaptions(params.scenes as never));
  if (!result || result.scenes.some((s) => sensitiveHit(String(s.onScreenCaption ?? ''))
    || GUARANTEE.test(String(s.onScreenCaption ?? '')))) {
    return block(['caption repair failed/sensitive — withheld']);
  }
  return pass({ result });
}
export function strictCaptionIsSharp(params: unknown): StrictResult<{
  sharp: boolean;
}> {
  if (!isRec(params) || !textGate(params.caption, 500)) {
    return block(['caption corrupt/sensitive — owner reads a phone caption sharp']);
  }
  const sharp = tryOwner(() => captionIsSharp(params.caption as string));
  if (sharp === null) return block(['sharpness read failed — unmeasured']);
  return pass({ sharp });
}

// 4. proofCard — guarantee prose survives in plan sourceText, a
// forged guarantee proof scene reads renderable, proofAssColour
// turns garbage into a semicolon-bearing ASS colour, reveal
// seconds go negative/huge, null colour throws.
export function strictPlanProofCard(params: unknown): StrictResult<{
  result: ReturnType<typeof planProofCard>;
}> {
  if (!isRec(params) || !textGate(params.detail, 600)) {
    return block(['proof detail corrupt/sensitive/guarantee — owner keeps guarantee prose in sourceText']);
  }
  const result = tryOwner(() => planProofCard(params.detail as string));
  if (!result) return pass({ result }, ['no proof card — nothing invented']);
  if (sensitiveHit(result.sourceText) || GUARANTEE.test(result.sourceText)) {
    return block(['proof card failed/sensitive — withheld']);
  }
  return pass({ result }, ['buyer figures only — approval gate on']);
}
export function strictProofAssColour(params: unknown): StrictResult<{
  colour: string;
}> {
  if (!isRec(params) || typeof params.cssHex !== 'string'
    || !/^#[0-9a-fA-F]{6}$/.test(params.cssHex)) {
    return block(['colour corrupt — owner emits a semicolon-bearing ASS colour for garbage and throws on null']);
  }
  const colour = tryOwner(() => proofAssColour(params.cssHex as string));
  if (!colour || !/^&H[0-9A-F]{8}&$/.test(colour)) {
    return block(['proof colour failed — withheld']);
  }
  return pass({ colour });
}
export function strictProofRowRevealSec(params: unknown): StrictResult<{
  revealSec: number;
}> {
  if (!isRec(params) || !Number.isInteger(params.index)
    || (params.index as number) < 0 || (params.index as number) > 3) {
    return block(['row index corrupt/out of range — owner reveal goes negative or hundreds of seconds']);
  }
  const revealSec = tryOwner(() => proofRowRevealSec(params.index as number));
  if (revealSec === null || !Number.isFinite(revealSec) || revealSec < 0) {
    return block(['reveal read failed — unmeasured']);
  }
  return pass({ revealSec });
}
export function strictIsProofCardScene(params: unknown): StrictResult<{
  renderable: boolean;
}> {
  const scene = isRec(params) ? params.scene : null;
  const lines = isRec(scene) && isRec(scene.proofCard)
    ? scene.proofCard.lines : null;
  if (!isRec(scene) || !Array.isArray(lines) || lines.length === 0
    || lines.length > 4
    || lines.some((l) => !isRec(l) || !textGate(l.label, 100)
      || !textGate(l.display, 100))) {
    return block(['proof scene corrupt/guarantee — owner reads a forged guarantee scene renderable']);
  }
  const renderable = tryOwner(() => isProofCardScene(scene as never));
  if (renderable === null) return block(['proof scene read failed — unmeasured']);
  return pass({ renderable });
}

// 5. assBuilder — escapeAssText/wrapCaptionLines retain phone +
// guarantee + injection text verbatim (escaping is not
// screening); hexToAssColor throws echoing the bad value.
export function strictEscapeAssText(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || !textGate(params.text, 1000)) {
    return block(['ASS text corrupt/sensitive/guarantee/injection — owner escaping retains it verbatim']);
  }
  const text = tryOwner(() => escapeAssText(params.text as string));
  if (!text || sensitiveHit(text) || GUARANTEE.test(text)) {
    return block(['ASS escape failed/sensitive — withheld']);
  }
  return pass({ text });
}
export function strictWrapCaptionLines(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || !textGate(params.text, 1000)
    || !Number.isInteger(params.maxCharsPerLine)
    || (params.maxCharsPerLine as number) < 4
    || (params.maxCharsPerLine as number) > 200) {
    return block(['caption wrap inputs corrupt/sensitive — owner wraps phone+guarantee text verbatim']);
  }
  const text = tryOwner(() => wrapCaptionLines(
    params.text as string, params.maxCharsPerLine as number));
  if (!text || sensitiveHit(text)) return block(['caption wrap failed/sensitive — withheld']);
  return pass({ text });
}
export function strictHexToAssColor(params: unknown): StrictResult<{
  colour: string;
}> {
  if (!isRec(params) || typeof params.hex !== 'string'
    || !/^#[0-9a-fA-F]{6}$/.test(params.hex)) {
    return block(['hex colour corrupt — owner throws echoing the bad value']);
  }
  const colour = tryOwner(() => hexToAssColor(params.hex as string));
  if (!colour) return block(['ASS colour failed — withheld']);
  return pass({ colour });
}

// 6. costCalculator — summarizeRunModels echoes a phone +
// guarantee + injection model string verbatim.
const MODEL_GATE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/;
export function strictSummarizeRunModels(params: unknown): StrictResult<{
  summary: string;
}> {
  if (!isRec(params) || !Array.isArray(params.costBreakdown)
    || params.costBreakdown.length > 100
    || params.costBreakdown.some((e) => !isRec(e)
      || typeof e.model !== 'string' || !MODEL_GATE.test(e.model)
      || sensitiveHit(e.model))) {
    return block(['cost breakdown corrupt/sensitive — owner echoes phone+guarantee+injection model text verbatim']);
  }
  const summary = tryOwner(() => summarizeRunModels(params.costBreakdown as never));
  if (!summary || sensitiveHit(summary) || GUARANTEE.test(summary)) {
    return block(['model summary failed/sensitive — withheld']);
  }
  return pass({ summary });
}

// 7. layoutSafeZones — guarantee/injection rect labels pass the
// label screen and echo in overlap disclosures; a guaranteed
// label inside the box reads no cover violation.
const rectGate = (r: unknown): boolean => isRec(r) && textGate(r.label, 80)
  && [r.x, r.y, r.w, r.h].every((n) => typeof n === 'number'
    && Number.isFinite(n) && Math.abs(n) <= 100_000)
  && (r.w as number) > 0 && (r.h as number) > 0;
export function strictAuditLayoutOverlaps(params: unknown): StrictResult<{
  result: ReturnType<typeof auditLayoutOverlaps>;
}> {
  if (!isRec(params) || !Array.isArray(params.rects)
    || params.rects.length > 100 || !params.rects.every(rectGate)) {
    return block(['layout rects corrupt/guarantee/injection label — owner echoes such labels in disclosures']);
  }
  const result = tryOwner(() => auditLayoutOverlaps(params.rects as never));
  if (!result || result.some((o) => sensitiveHit(o.disclosure)
    || GUARANTEE.test(o.disclosure) || INJECTION.test(o.disclosure))) {
    return block(['layout audit failed/sensitive — withheld']);
  }
  return pass({ result });
}
export function strictCoverSafeViolations(params: unknown): StrictResult<{
  violations: string[];
}> {
  if (!isRec(params) || !rectGate(params.rect)
    || !Number.isInteger(params.width) || !Number.isInteger(params.height)
    || (params.width as number) < 16 || (params.height as number) < 16
    || (params.width as number) > 100_000 || (params.height as number) > 100_000) {
    return block(['cover rect/frame corrupt/guarantee label — withheld']);
  }
  const violations = tryOwner(() => coverSafeViolations(
    params.rect as never, params.width as number, params.height as number));
  if (!violations || violations.some((v) => sensitiveHit(v) || GUARANTEE.test(v))) {
    return block(['cover check failed/sensitive — withheld']);
  }
  return pass({ violations });
}

export const BATCH57_OWNER_FIXES: string[] = [
  '1. hookGuard: sensitive/guarantee/injection hooks must fail checkHookQuality, never embed in fallbackHookFromTopic, never quote verbatim in buildTopicPromptSection or repairHook notes; freeze BANNED_HOOK_OPENERS (phone+guarantee hook reads clean and the phone lands in the fallback hook today).',
  '2. stakeIntake: assessStakeIntake must redact/withhold the raw `detail` echo like sendableDetail — a phone-bearing buyerDetail echoes verbatim today.',
  '3. captionLint: guarantee captions must flag (lint clean today), captionIsSharp must not read a phone caption sharp, repair must strip guarantee prose from returned scenes.',
  '4. proofCard: guarantee prose must not survive in sourceText, forged guarantee scenes must not read renderable, proofAssColour must validate #RRGGBB (garbage yields a semicolon ASS colour, null throws), proofRowRevealSec must bound its index (negative/hundreds of seconds today).',
  '5. assBuilder: escapeAssText/wrapCaptionLines callers need sensitive/guarantee screening at the owner seam (escaping retains phone+guarantee+injection verbatim); hexToAssColor errors must not echo the bad value.',
  '6. costCalculator: summarizeRunModels must validate/redact model strings — phone+guarantee+injection model text echoes verbatim today.',
  '7. layoutSafeZones: rect label screen must reject guarantee/injection labels before they echo in overlap disclosures or read cover-clean.',
];

export type Batch57QuotaLane = 'critique' | 'stt';
export interface Batch57QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch57QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch57QuotaLane[], licenceNote: string): Batch57QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH57_HUNT_QUALITY_SPECS: Batch57QualitySpec[] = [
  spec('fridge-door-seal-peel-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned fridge footage; any stock licence verbatim, never cleared'),
  spec('shower-curtain-ring-slide-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned shower footage; any stock licence verbatim, never cleared'),
  spec('record-sleeve-slide-out-reveal', 'originality/saveability',
    ['critique'], 'creator-owned record footage; any stock licence verbatim, never cleared'),
  spec('mailbox-flag-flip-up-reveal', 'hook/creator material',
    ['critique'], 'creator-owned mailbox footage; any stock licence verbatim, never cleared'),
];
