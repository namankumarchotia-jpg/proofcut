// Batch 55 hunt — guards + new quality option names.
// Hunted fresh (not batches 40-54): voiceDirection, brainRules,
// eyesAndEars, nicheGenerality, rapidListFormat, modesPipeline,
// scriptToVideo. Probes temp-dir only, fake numbers; no
// ledger/store/data, no provider/network calls. Guards only:
// owners NOT edited; BATCH55_OWNER_FIXES ranks source fixes.
// Dry, fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
import {
  auditMonotone, buildVoiceDirection, selectEmphasisWords,
  VOICE_DIRECTION_STYLES,
} from '../src/lib/voiceDirection';
import {
  auditHookStack, selectBrainPlan, TEXT_ANIMATION_PRESETS,
} from '../src/lib/brainRules';
import {
  hasRealEyesAndEarsEvidence, sanitizeEyesAndEarsText,
} from '../src/lib/eyesAndEars';
import {
  buildNicheShotList, NICHE_IDS, NICHE_PROFILES, nichePromptBlock,
} from '../src/lib/nicheGenerality';
import {
  auditRapidListTempo, RAPID_LIST_TOTAL_RANGE_SEC,
  rapidListWordBudget,
} from '../src/lib/rapidListFormat';
import { addEntries, parseTranscriptText } from '../src/lib/modesPipeline';
import { assessBrollRelevance } from '../src/lib/scriptToVideo';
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
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !INJECTION.test(v);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};

// 1. voiceDirection — WORST: a phone+guarantee line passes verbatim
// into directed/spoken TTS lines; VOICE_DIRECTION_STYLES entries
// mutable despite readonly; null input throws.
const STYLES_SNAPSHOT = JSON.stringify(VOICE_DIRECTION_STYLES);
export function strictBuildVoiceDirection(params: unknown): StrictResult<{
  result: ReturnType<typeof buildVoiceDirection>;
}> {
  if (JSON.stringify(VOICE_DIRECTION_STYLES) !== STYLES_SNAPSHOT) {
    return block(['voice direction styles mutated — direction withheld']);
  }
  if (!isRec(params) || !Array.isArray(params.lines)
    || params.lines.length === 0 || params.lines.length > 50
    || params.lines.some((l) => !textGate(
      typeof l === 'string' ? l : isRec(l) ? l.voiceoverLine : null, 500)
      || GUARANTEE.test(typeof l === 'string' ? l : String((l as Record<string, unknown>).voiceoverLine)))) {
    return block(['voice lines corrupt/sensitive/guarantee — owner directs a phone+guarantee line into TTS verbatim']);
  }
  const result = tryOwner(() => buildVoiceDirection(params as never));
  if (!result || result.lines.some((l) => sensitiveHit(l.spokenLine))) {
    return block(['voice direction failed/sensitive — withheld']);
  }
  return pass({ result }, ['direction only — human approval required']);
}
export function strictSelectEmphasisWords(params: unknown): StrictResult<{
  words: ReturnType<typeof selectEmphasisWords>;
}> {
  if (!isRec(params) || !textGate(params.line, 500) || GUARANTEE.test(params.line)
    || !Number.isInteger(params.maxPerLine)
    || (params.maxPerLine as number) < 0 || (params.maxPerLine as number) > 5) {
    return block(['emphasis line corrupt/sensitive — owner emphasises "guaranteed" in a phone line']);
  }
  const words = tryOwner(() => selectEmphasisWords(
    params.line as string, params.maxPerLine as number));
  if (!words) return block(['emphasis read failed — withheld']);
  return pass({ words });
}
export function strictAuditMonotone(params: unknown): StrictResult<{
  result: ReturnType<typeof auditMonotone>;
}> {
  if (!isRec(params) || !Array.isArray(params.lines) || params.lines.length > 50
    || params.lines.some((l) => !textGate(
      typeof l === 'string' ? l : isRec(l) ? l.voiceoverLine : null, 500))) {
    return block(['monotone lines corrupt/sensitive — owner grades null input 88 "varied"']);
  }
  const result = tryOwner(() => auditMonotone(params.lines as never));
  if (!result) return block(['monotone audit failed — unmeasured']);
  return pass({ result },
    params.lines.length < 3 ? ['too few lines — grade is not a quality claim'] : []);
}

// 2. brainRules — TEXT_ANIMATION_PRESETS mutable (id rewrite
// resolves), phone/guarantee/injection topics plan without a flag,
// hook stack passes phone title with only a duplicate warning,
// null throws.
const PRESETS_SNAPSHOT = JSON.stringify(TEXT_ANIMATION_PRESETS);
export function strictSelectBrainPlan(params: unknown): StrictResult<{
  result: ReturnType<typeof selectBrainPlan>;
}> {
  if (JSON.stringify(TEXT_ANIMATION_PRESETS) !== PRESETS_SNAPSHOT) {
    return block(['text animation presets mutated — brain plan withheld']);
  }
  if (!isRec(params) || !textGate(params.topic, 500) || GUARANTEE.test(params.topic)
    || (params.niche !== undefined && !textGate(params.niche, 80))
    || (params.goal !== undefined && !textGate(params.goal, 200))) {
    return block(['brain topic corrupt/sensitive/injection — owner plans phone and injection topics unflagged']);
  }
  const result = tryOwner(() => selectBrainPlan(params as never));
  if (!result) return block(['brain plan failed — withheld']);
  return pass({ result }, ['plan only — approval gate on']);
}
export function strictAuditHookStack(params: unknown): StrictResult<{
  issues: ReturnType<typeof auditHookStack>;
}> {
  if (!isRec(params) || !textGate(params.spokenLine, 500)
    || GUARANTEE.test(params.spokenLine)
    || !textGate(params.titleText, 300) || !textGate(params.firstCaption, 300)
    || !textGate(params.firstVisualDescription, 500)) {
    return block(['hook stack corrupt/sensitive — owner warns only "duplicate" on a phone title']);
  }
  const issues = tryOwner(() => auditHookStack(params as never));
  if (!issues) return block(['hook stack audit failed — withheld']);
  return pass({ issues });
}

// 3. eyesAndEars — sanitize echoes phone + injection verbatim
// (name promises sanitising); evidence/score paths are honest.
export function strictSanitizeEyesAndEarsText(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || !textGate(params.value, 4000)
    || (params.maxLength !== undefined
      && (!Number.isInteger(params.maxLength)
        || (params.maxLength as number) < 1 || (params.maxLength as number) > 4000))) {
    return block(['eyes/ears text corrupt/sensitive — owner sanitize echoes phone and injection verbatim']);
  }
  const text = tryOwner(() => sanitizeEyesAndEarsText(
    params.value, params.maxLength as number | undefined));
  if (text === null || sensitiveHit(text) || INJECTION.test(text)) {
    return block(['eyes/ears text failed/sensitive — withheld']);
  }
  return pass({ text });
}
export function strictHasRealEvidence(params: unknown): StrictResult<{
  real: boolean;
}> {
  if (!isRec(params) || (params.report !== null && params.report !== undefined
    && !isRec(params.report))) {
    return block(['evidence report corrupt — withheld']);
  }
  const real = tryOwner(() => hasRealEyesAndEarsEvidence(
    params.report as never));
  if (real === null) return block(['evidence read failed — unmeasured']);
  return pass({ real }, real ? [] : ['no real evidence — nothing invented']);
}

// 4. nicheGenerality — NICHE_PROFILES entries replaceable at
// runtime; unknown niche throws instead of unmeasured.
const PROFILES_SNAPSHOT = JSON.stringify(NICHE_PROFILES);
const nicheGate = (v: unknown): boolean =>
  typeof v === 'string' && (NICHE_IDS as readonly string[]).includes(v);
export function strictNichePromptBlock(params: unknown): StrictResult<{
  block: string;
}> {
  if (JSON.stringify(NICHE_PROFILES) !== PROFILES_SNAPSHOT) {
    return block(['niche profiles mutated — prompt withheld']);
  }
  if (!isRec(params) || !nicheGate(params.niche)) {
    return block(['niche unknown — owner throws instead of an unmeasured read']);
  }
  const text = tryOwner(() => nichePromptBlock(params.niche as never));
  if (!text || sensitiveHit(text)) return block(['niche prompt failed — withheld']);
  return pass({ block: text });
}
export function strictBuildNicheShotList(params: unknown): StrictResult<{
  result: ReturnType<typeof buildNicheShotList>;
}> {
  if (JSON.stringify(NICHE_PROFILES) !== PROFILES_SNAPSHOT) {
    return block(['niche profiles mutated — shot list withheld']);
  }
  if (!isRec(params) || !nicheGate(params.niche)
    || (params.buyerDetail !== undefined && params.buyerDetail !== null
      && (!textGate(params.buyerDetail, 500) || GUARANTEE.test(params.buyerDetail)))) {
    return block(['shot list inputs corrupt/sensitive — withheld']);
  }
  const result = tryOwner(() => buildNicheShotList(
    params.niche as never, params.buyerDetail as string | null | undefined));
  if (!result) return block(['shot list failed — withheld']);
  return pass({ result }, ['creator material ask only — approval gate on']);
}

// 5. rapidListFormat — RAPID_LIST_TOTAL_RANGE_SEC mutable, NaN
// per-point budget returns NaN word counts, negative accepted.
const RANGE_SNAPSHOT = JSON.stringify(RAPID_LIST_TOTAL_RANGE_SEC);
export function strictRapidListWordBudget(params: unknown): StrictResult<{
  result: ReturnType<typeof rapidListWordBudget>;
}> {
  if (JSON.stringify(RAPID_LIST_TOTAL_RANGE_SEC) !== RANGE_SNAPSHOT) {
    return block(['rapid-list total range mutated — budget withheld']);
  }
  if (!isRec(params) || !fin(params.perPointSec)
    || params.perPointSec < 1.2 || params.perPointSec > 1.6) {
    return block(['per-point seconds corrupt — owner returns NaN budgets and accepts negatives']);
  }
  const result = tryOwner(() => rapidListWordBudget(params.perPointSec as number));
  if (!result || !fin(result.maxWords)) return block(['word budget failed — withheld']);
  return pass({ result });
}
export function strictAuditRapidListTempo(params: unknown): StrictResult<{
  result: ReturnType<typeof auditRapidListTempo>;
}> {
  if (!isRec(params) || !Array.isArray(params.durationsSec)
    || params.durationsSec.length === 0 || params.durationsSec.length > 50
    || params.durationsSec.some((d) => !fin(d) || d <= 0 || d > 60)) {
    return block(['tempo durations corrupt — unmeasured, not passed']);
  }
  const result = tryOwner(() => auditRapidListTempo(params as never));
  if (!result) return block(['tempo audit failed — unmeasured']);
  return pass({ result });
}

// 6. modesPipeline — queue ops throw on null; transcript parse
// echoes nothing but accepts unbounded text.
export function strictAddModeEntries(params: unknown): StrictResult<{
  result: ReturnType<typeof addEntries>;
}> {
  const entryGate = (e: unknown): boolean =>
    isRec(e) && typeof e.id === 'string' && /^[A-Za-z0-9:_-]{1,120}$/.test(e.id)
    && !sensitiveHit(e.id);
  if (!isRec(params) || !Array.isArray(params.queue) || !Array.isArray(params.entries)
    || params.queue.length > 500 || params.entries.length > 500
    || ![...params.queue, ...params.entries].every(entryGate)) {
    return block(['mode queue corrupt — owner throws on null queue']);
  }
  const result = tryOwner(() => addEntries(
    params.queue as never, params.entries as never));
  if (!result) return block(['mode queue add failed — withheld']);
  return pass({ result }, ['queue only — approval required per entry']);
}
export function strictParseTranscriptText(params: unknown): StrictResult<{
  result: ReturnType<typeof parseTranscriptText>;
}> {
  if (!isRec(params) || typeof params.text !== 'string'
    || params.text.length === 0 || params.text.length > 100_000
    || INVISIBLE.test(params.text) || sensitiveHit(params.text)
    || INJECTION.test(params.text)
    || (params.totalDurationSec !== undefined
      && (!fin(params.totalDurationSec) || params.totalDurationSec <= 0
        || params.totalDurationSec > 14_400))) {
    return block(['transcript corrupt/sensitive/oversized — withheld']);
  }
  const result = tryOwner(() => parseTranscriptText(params.text as string, {
    totalDurationSec: params.totalDurationSec as number | undefined,
  }));
  if (!result) return block(['transcript parse failed — withheld']);
  return pass({ result });
}

// 7. scriptToVideo — clearance licence prose quoted in relevance
// evidence; null candidate throws.
export function strictAssessBrollRelevance(params: unknown): StrictResult<{
  result: ReturnType<typeof assessBrollRelevance>;
}> {
  if (!isRec(params) || !textGate(params.spokenLine, 500)
    || GUARANTEE.test(params.spokenLine) || !isRec(params.candidate)
    || !textGate(params.candidate.description, 1000)
    || (params.candidate.licence !== undefined
      && (!textGate(params.candidate.licence, 500)
        || CLEARANCE.test(params.candidate.licence)))
    || (params.candidate.tags !== undefined
      && (!Array.isArray(params.candidate.tags) || params.candidate.tags.length > 50
        || params.candidate.tags.some((t) => !textGate(t, 80))))) {
    return block(['b-roll candidate corrupt/clearance — owner quotes clearance prose in evidence and throws on null']);
  }
  const result = tryOwner(() => assessBrollRelevance(
    params.spokenLine as string, params.candidate as never));
  if (!result || sensitiveHit(result.evidence) || CLEARANCE.test(result.evidence)) {
    return block(['b-roll relevance failed/sensitive — withheld']);
  }
  return pass({ result }, ['relevance read only — licence verbatim, approval gate on']);
}

export const BATCH55_OWNER_FIXES: string[] = [
  '1. voiceDirection: screen sensitive/guarantee lines before directing (phone+guarantee reaches TTS verbatim today), deep-freeze VOICE_DIRECTION_STYLES, null-safe, monotone null must not grade 88 varied.',
  '2. brainRules: freeze TEXT_ANIMATION_PRESETS, flag sensitive/injection/guarantee topics in selectBrainPlan, hook stack must fail sensitive title/spoken, null-safe.',
  '3. eyesAndEars: sanitizeEyesAndEarsText must actually strip/redact sensitive + injection text (echoes both verbatim today).',
  '4. nicheGenerality: deep-freeze NICHE_PROFILES, unknown niche returns unmeasured instead of throwing.',
  '5. rapidListFormat: freeze RAPID_LIST_TOTAL_RANGE_SEC, word budget rejects NaN/out-of-band per-point seconds instead of NaN counts.',
  '6. modesPipeline: queue ops null-safe, transcript parse bounds + screens sensitive text.',
  '7. scriptToVideo: clearance licence prose must not read as recorded licence in b-roll evidence, null candidate unmeasured not throw.',
];

export interface Batch55QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch55QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH55_HUNT_QUALITY_SPECS: Batch55QualitySpec[] = [
  spec('kettle-spout-steam-whistle', 'hook/sound-off',
    ['critique'], 'creator-owned kettle footage; any stock licence verbatim, never cleared'),
  spec('umbrella-rib-snap-open', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned umbrella footage; any stock licence verbatim, never cleared'),
  spec('typewriter-carriage-return-ding', 'originality/saveability',
    ['critique'], 'creator-owned typewriter footage; any stock licence verbatim, never cleared'),
  spec('greenhouse-door-creak-open', 'hook/creator material',
    ['critique'], 'creator-owned greenhouse footage; any stock licence verbatim, never cleared'),
];
