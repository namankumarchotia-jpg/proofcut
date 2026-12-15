// Batch 68 hunt guards — rewired in batch 69 to assert the FIXED
// owner behaviour. Hunted fresh (not batches 63-67): autoTheme,
// brainRules, creativeEngine, editingEffects, humanVoice,
// improvementSuggestions, voiceDelivery. Batch 69 fixed every
// ranked item at source: screened/withheld sensitive+guarantee+
// clearance+injection text (NFKC/invisible/separator-normalised,
// no echo), deep-frozen tables, fail-closed no-throw corrupt
// handling, bounded inputs, explicit null no-signal reads.
// These guards stay stricter defence-in-depth (they block inputs
// the owners now also withhold) and their intact checks now
// assert the frozen tables. Dry, providerCalls 0, publishes
// false, licence verbatim, approval gate untouched. Options
// NAMES ONLY.
import {
  AUTO_THEME_DECISION_RULES, formatAutoThemeDirectiveForPrompt,
  mapCaptionChoiceToKaraokeStyle, suggestAutoTheme,
} from './autoTheme';
import {
  BREAKDOWN_BEATS, CADENCE_PROFILES, PRODUCT_HERO_SLOTS,
  SAFE_ZONES, captionRevealMode,
  flashSafetyAudit, numericLedgerAudit, safeZoneViolations,
  selectBrainPlan, subtitleCueAudit, textAnimationPreset,
  brainPromptBlock,
} from './brainRules';
import {
  HOOK_ARCHETYPES, SCRIPT_STRUCTURES, beatSheet,
  captionChunks, chooseScriptStructure, creativeEnginePromptBlock,
  pickAbHookVariants, sceneRole, sendTriggerLine, spokenWordBudget,
} from './creativeEngine';
import {
  CAPTION_ANIMATION_IDS, CAPTION_ANIMATION_SPECS,
  KEN_BURNS_PRESETS, SCENE_TRANSITIONS,
  assignEditingCraftToScenes, computeKenBurnsTransform,
  computeTransitionState, getDefaultCaptionAnimationForTheme,
  getTransitionDurationSec, transformTextForAnimation,
} from './editingEffects';
import {
  KNOWN_VOICE_PATHS, canonicalScriptLines, humanTakeProblems,
  resolveVoiceDisclosure, scriptHashForLines,
} from './humanVoice';
import {
  EMPTY_SUGGESTION_STATE, buildImprovementSuggestions,
  isValidSuggestionId, parseSuggestionState,
  recordSuggestionDecision,
} from './improvementSuggestions';
import {
  computeVoiceDeliveryFeatures, sanitisePromptText,
  voiceEvidenceForCritique,
} from './voiceDelivery';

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
// Batch 69: guard screening matches the owners — NFKC fold,
// invisible stripped, separators normalised, letter-spacing rejoined.
const folded = (v: string): string => {
  const base = v.normalize('NFKC')
    .replace(new RegExp(INVISIBLE.source, 'gu'), '')
    .replace(/[-_/]+/g, ' ');
  return base.replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
};
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit(v) && !sensitiveHit(folded(v))
  && !INJECTION.test(folded(v))
  && !GUARANTEE.test(folded(v)) && !CLEARANCE.test(folded(v));
const optText = (v: unknown, max: number): boolean =>
  v === undefined || v === null || v === '' || textGate(v, max);
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const outGate = (v: unknown, max: number): boolean => {
  const text = tryOwner(() => JSON.stringify(v));
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = text.replace(/\d+\.\d+/g, '0')
    .replace(/\d{4}-\d{2}-\d{2}/g, '0');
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
const slug = (v: unknown, max = 80): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  // Batch 69: a phone-shaped slug blocks in the guard itself now
  // that owners withhold it (no echo left for outGate to catch).
  && !sensitiveHit(v) && !GUARANTEE.test(folded(v))
  && !CLEARANCE.test(folded(v));
const oneOf = (v: unknown, xs: readonly string[]): boolean =>
  v === undefined || xs.includes(v as string);

// 1. autoTheme — WORST: phone topic + forged enums echoed.
const autoRulesIntact = (): boolean =>
  Object.isFrozen(AUTO_THEME_DECISION_RULES)
  && AUTO_THEME_DECISION_RULES.every((r) => Object.isFrozen(r))
  && AUTO_THEME_DECISION_RULES.length === 15
  && AUTO_THEME_DECISION_RULES.every((r, i) => r.ruleNumber === i + 1);
export function strictSuggestAutoTheme(params: unknown): StrictResult<{
  suggestion: ReturnType<typeof suggestAutoTheme>;
}> {
  if (!isRec(params) || !autoRulesIntact()
    || !textGate(params.topicOrNiche, 300)
    || !oneOf(params.goal, ['reach_shares', 'saves', 'followers', 'balanced'])
    || !oneOf(params.platform, ['multi', 'instagram_reels', 'tiktok', 'youtube_shorts'])
    || !oneOf(params.format, ['auto', 'talking_head', 'storytime', 'tutorial', 'visual_process', 'transformation'])
    || !oneOf(params.emotion, ['auto', 'high_arousal', 'low_arousal'])
    || !oneOf(params.trendStatus, ['none', 'rising_early', 'saturated_over_500k'])
    || !oneOf(params.seasonalTiming, ['none', '4_to_6_weeks', 'under_1_week_unshot'])) {
    return block(['auto-theme input corrupt/sensitive/guarantee/forged-enum/unbounded/mutated-rules — owner now refuses such input and rules are deep-frozen, guard blocks first']);
  }
  const suggestion = tryOwner(() => suggestAutoTheme(params as never));
  if (!suggestion || !outGate(suggestion, 200_000)
    || GUARANTEE.test(JSON.stringify(suggestion))) {
    return block(['auto-theme suggestion failed/sensitive — withheld']);
  }
  return pass({ suggestion }, ['theme suggestion only — creator confirms, approval gate on']);
}
export function strictAutoThemeDirective(params: unknown): StrictResult<{
  text: string;
}> {
  const rs = isRec(params) && isRec(params.runSettings)
    ? params.runSettings : null;
  if (!isRec(params) || !rs || !textGate(params.themeName, 120)
    || !textGate(rs.sourceTopic, 300) || !textGate(rs.hookStyle, 300)
    || !textGate(rs.hookAngle, 1000)
    || !Array.isArray(rs.hookStyleExemplars)
    || rs.hookStyleExemplars.length > 10
    || rs.hookStyleExemplars.some((x) => !textGate(x, 300))
    || !finiteIn(rs.pacingSecondsPerScene, 0.1, 60)
    || !textGate(rs.targetLengthLabel, 120)
    || !['seamless_loop', 'clean_payoff_end'].includes(rs.loopStrategy as string)
    || !textGate(rs.karaokeStyle, 80)
    || !textGate(rs.captionRulesSummary, 1000)
    || !textGate(rs.musicMood, 300) || !textGate(rs.musicMixNote, 1000)) {
    return block(['auto-theme directive corrupt/sensitive/guarantee/NaN — unmeasured, never spliced into a prompt']);
  }
  const text = tryOwner(() => formatAutoThemeDirectiveForPrompt(
    rs as never, params.themeName as string));
  if (!text || !outGate(text, 50_000) || GUARANTEE.test(text)) {
    return block(['auto-theme directive withheld']);
  }
  return pass({ text }, ['prompt directive only — no provider call by guard']);
}
export function strictCaptionChoice(params: unknown): StrictResult<{
  karaokeStyle: ReturnType<typeof mapCaptionChoiceToKaraokeStyle>;
}> {
  if (!isRec(params)
    || !['minimal', 'bold_keywords', 'sentence'].includes(params.choice as string)
    || (params.themeId !== undefined && !slug(params.themeId, 60))) {
    return block(['caption choice corrupt/forged — owner now refuses garbage choices, guard blocks first']);
  }
  const karaokeStyle = mapCaptionChoiceToKaraokeStyle(
    params.choice as never, params.themeId as never);
  if (!karaokeStyle) return block(['caption choice refused by owner — withheld']);
  return pass({ karaokeStyle });
}

// 2. brainRules — mutable tables, forged audits throw/default.
const brainTablesIntact = (): boolean =>
  Object.isFrozen(CADENCE_PROFILES)
  && Object.values(CADENCE_PROFILES).every((v) => Object.isFrozen(v))
  && Object.isFrozen(SAFE_ZONES)
  && Object.values(SAFE_ZONES).every((v) => Object.isFrozen(v))
  && Object.isFrozen(PRODUCT_HERO_SLOTS)
  && Object.isFrozen(BREAKDOWN_BEATS)
  && Object.keys(CADENCE_PROFILES).length === 5
  && SAFE_ZONES.all.top > 0 && SAFE_ZONES.reels.bottom > 0;
export function strictBrainPlan(params: unknown): StrictResult<{
  plan: ReturnType<typeof selectBrainPlan>; promptBlock: string;
}> {
  if (!isRec(params) || !brainTablesIntact()
    || !textGate(params.topic, 300) || !optText(params.niche, 120)
    || !optText(params.goal, 120) || !optText(params.referenceFormat, 120)
    || !oneOf(params.captionMode, ['english', 'devanagari_hindi', 'roman_hinglish'])
    || ['rapidListRequested', 'hasProof', 'hasAssetToSend']
      .some((k) => params[k] !== undefined && typeof params[k] !== 'boolean')) {
    return block(['brain plan corrupt/sensitive/guarantee/mutated-tables — cadence/safe-zone tables deep-frozen, forged plan fields stay unmeasured']);
  }
  const plan = tryOwner(() => selectBrainPlan(params as never));
  const promptBlock = plan ? tryOwner(() => brainPromptBlock(plan)) : null;
  if (!plan || !promptBlock || !outGate({ plan, promptBlock }, 200_000)
    || GUARANTEE.test(promptBlock)) {
    return block(['brain plan failed/sensitive — withheld']);
  }
  return pass({ plan, promptBlock },
    ['craft priors only — not a retention claim, approval gate on']);
}
export function strictBrainAudits(params: unknown): StrictResult<{
  subtitle: ReturnType<typeof subtitleCueAudit>;
  flash: ReturnType<typeof flashSafetyAudit>;
  ledger: ReturnType<typeof numericLedgerAudit>;
  safeZone: ReturnType<typeof safeZoneViolations>;
}> {
  const cues = isRec(params) ? params.cues : null;
  const samples = isRec(params) ? params.samples : null;
  const box = isRec(params) && isRec(params.box) ? params.box : null;
  const costs = isRec(params) ? params.itemCosts : null;
  if (!brainTablesIntact()
    || !Array.isArray(cues) || cues.length > 200
    || cues.some((c) => !isRec(c) || !finiteIn(c.startMs, 0, 3_600_000)
      || !finiteIn(c.endMs, 0, 3_600_000)
      || (c.endMs as number) <= (c.startMs as number)
      || !Array.isArray(c.lines) || c.lines.length < 1 || c.lines.length > 4
      || c.lines.some((l) => !textGate(l, 200)))
    || !Array.isArray(samples) || samples.length > 5000
    || samples.some((s) => !isRec(s) || !finiteIn(s.tMs, 0, 3_600_000)
      || !finiteIn(s.luminance, 0, 1))
    || !Array.isArray(costs) || costs.length > 100
    || costs.some((c) => c !== null && !finiteIn(c, 0, 1e9))
    || (isRec(params) && params.statedTotal !== undefined
      && !finiteIn(params.statedTotal, 0, 1e12))
    || !box || !finiteIn(box.x, 0, 7680) || !finiteIn(box.y, 0, 7680)
    || !finiteIn(box.width, 1, 7680) || !finiteIn(box.height, 1, 7680)
    || !['reels', 'tiktok', 'shorts', 'all']
      .includes((params as Record<string, unknown>).platform as string)) {
    return block(['brain audits corrupt/forged/NaN/Infinity/sensitive — owner now fails forged cues/samples/platform and NaN ledger unmeasured, guard blocks first']);
  }
  const p = params as Record<string, unknown>;
  const subtitle = tryOwner(() => subtitleCueAudit(cues as never));
  const flash = tryOwner(() => flashSafetyAudit(samples as never));
  const ledger = tryOwner(() => numericLedgerAudit({
    itemCosts: costs as never,
    statedTotal: p.statedTotal as number | undefined,
  }));
  const safeZone = tryOwner(() => safeZoneViolations(
    box as never, p.platform as never));
  if (!subtitle || !flash || !ledger || !safeZone
    || !outGate({ subtitle, flash, ledger, safeZone }, 200_000)) {
    return block(['brain audits failed — withheld, never read as safe']);
  }
  return pass({ subtitle, flash, ledger, safeZone },
    ['heuristic audits only — corrupt geometry never reads safe']);
}
export function strictBrainPickers(params: unknown): StrictResult<{
  revealMode: ReturnType<typeof captionRevealMode>;
  preset: ReturnType<typeof textAnimationPreset>;
}> {
  if (!isRec(params) || !finiteIn(params.wordsPerSecond, 0.1, 20)
    || !optText(params.niche, 120)
    || !slug(params.presetId, 60)
    || textAnimationPreset(params.presetId as never)?.id !== params.presetId) {
    return block(['brain pickers corrupt/NaN/forged-preset — owner now reads static/refuses forged presets, guard blocks first']);
  }
  const revealMode = captionRevealMode({
    wordsPerSecond: params.wordsPerSecond as number,
    niche: params.niche as string | undefined,
  });
  const preset = textAnimationPreset(params.presetId as never);
  if (!preset || !outGate({ revealMode, preset }, 20_000)) {
    return block(['brain pickers withheld']);
  }
  return pass({ revealMode, preset: { ...preset } });
}

// 3. creativeEngine — hardened/frozen; pin explicit-signal reads.
export function strictCreativePrompt(params: unknown): StrictResult<{
  text: string;
}> {
  const plan = isRec(params) && isRec(params.plan) ? params.plan : null;
  if (!plan || !Object.isFrozen(HOOK_ARCHETYPES)
    || !Object.isFrozen(SCRIPT_STRUCTURES)
    || !intIn(plan.targetSceneCount, 1, 30)
    || !finiteIn(plan.targetTotalSec, 3, 600)
    || !finiteIn(plan.perSceneSec, 0.1, 60)
    || !optText((params as Record<string, unknown>).topic, 300)
    || !optText((params as Record<string, unknown>).format, 80)) {
    return block(['creative prompt corrupt/NaN/Infinity/sensitive — unmeasured plan, no budget invented']);
  }
  const p = params as Record<string, unknown>;
  const text = creativeEnginePromptBlock(plan as never, {
    topic: p.topic as string | undefined,
    format: p.format as string | undefined,
  });
  if (!outGate(text, 50_000) || GUARANTEE.test(text)) {
    return block(['creative prompt withheld']);
  }
  return pass({ text }, ['prompt only — no provider call by guard']);
}
export function strictCreativeStructure(params: unknown): StrictResult<{
  structure: ReturnType<typeof chooseScriptStructure>;
  beatSheet: ReturnType<typeof beatSheet>;
  wordBudget: ReturnType<typeof spokenWordBudget>;
  role: ReturnType<typeof sceneRole>;
}> {
  if (!isRec(params) || !textGate(params.topic, 300)
    || !optText(params.format, 80)
    || !/\b(list|top|rank|mistake|fix|versus|vs|either|or|map|guide|steps|how|story|before|after)\b/i
      .test(params.topic as string)
    || !['map', 'binary', 'pas', 'mistake_fix', 'rapid_list']
      .includes(params.structure as string)
    || !finiteIn(params.totalSec, 3, 600)
    || !intIn(params.sceneCount, 1, 30)
    || !intIn(params.sceneIndex, 0, (params.sceneCount as number) - 1)) {
    return block(['creative structure corrupt/NaN/no-signal — owner now reads explicit null no-signal/unmeasured, guard blocks first']);
  }
  const structure = chooseScriptStructure(
    params.topic as string, params.format as string | undefined);
  const beats = beatSheet(params.structure as never, params.totalSec as number);
  const wordBudget = spokenWordBudget(params.totalSec as number);
  const role = sceneRole(params.sceneIndex as number, params.sceneCount as number);
  if (!structure || !beats?.length || !wordBudget || wordBudget.max <= 0
    || !role
    || !outGate({ structure, beats, wordBudget, role }, 50_000)) {
    return block(['creative structure unmeasured — withheld']);
  }
  return pass({ structure, beatSheet: beats, wordBudget, role });
}
export function strictCreativeVariants(params: unknown): StrictResult<{
  variants: ReturnType<typeof pickAbHookVariants>;
  sendLine: string; chunks: string[];
}> {
  const candidates = isRec(params) ? params.candidates : null;
  if (!isRec(params) || !Array.isArray(candidates)
    || candidates.length < 1 || candidates.length > 10
    || candidates.some((c) => !isRec(c) || !textGate(c.text, 200)
      || !slug(c.archetypeId, 60))
    || !textGate(params.payoff, 300) || !optText(params.audience, 120)
    || !textGate(params.caption, 1000)
    || !intIn(params.maxWords, 1, 12)) {
    return block(['creative variants corrupt/sensitive/guarantee/unbounded — unmeasured, never echoed']);
  }
  const variants = pickAbHookVariants(candidates as never);
  const sendLine = sendTriggerLine(
    params.payoff as string, params.audience as string | undefined);
  const chunks = captionChunks(
    params.caption as string, params.maxWords as number);
  if (!outGate({ variants, sendLine, chunks }, 50_000)
    || GUARANTEE.test(sendLine)) {
    return block(['creative variants withheld']);
  }
  return pass({ variants, sendLine, chunks },
    ['A/B drafts only — no winner claimed in advance']);
}

// 4. editingEffects — frozen tables, verbatim echo in disclosures.
const editingTablesIntact = (): boolean =>
  Object.isFrozen(CAPTION_ANIMATION_SPECS)
  && Object.isFrozen(SCENE_TRANSITIONS)
  && Object.isFrozen(KEN_BURNS_PRESETS)
  && CAPTION_ANIMATION_IDS.length === 18
  && SCENE_TRANSITIONS.length === 3;
export function strictCaptionTransform(params: unknown): StrictResult<{
  result: ReturnType<typeof transformTextForAnimation>;
  defaultAnimation: ReturnType<typeof getDefaultCaptionAnimationForTheme>;
}> {
  if (!isRec(params) || !editingTablesIntact()
    || !(CAPTION_ANIMATION_IDS as readonly unknown[]).includes(params.animation)
    || !textGate(params.text, 500)
    || !finiteIn(params.sceneProgress, 0, 1)
    || !oneOf(params.karaokeStyle, ['quiet_11pm', 'minimal', 'hinglish', 'bold_pop'])
    || (params.sceneIndex !== undefined && !intIn(params.sceneIndex, 0, 200))) {
    return block(['caption transform corrupt/forged/sensitive/guarantee/NaN — owner now withholds such text/ids and phone captions give no count-up signal, guard blocks first']);
  }
  const result = transformTextForAnimation(params as never);
  const defaultAnimation = getDefaultCaptionAnimationForTheme({
    karaokeStyle: params.karaokeStyle as never,
    sceneCaption: params.text as string,
    sceneIndex: params.sceneIndex as number | undefined,
  });
  if (!outGate({ result, defaultAnimation }, 20_000)) {
    return block(['caption transform withheld']);
  }
  return pass({ result, defaultAnimation });
}
export function strictKenBurnsTransition(params: unknown): StrictResult<{
  transform: ReturnType<typeof computeKenBurnsTransform>;
  transition: ReturnType<typeof computeTransitionState>;
  durationSec: number;
}> {
  if (!isRec(params) || !editingTablesIntact()
    || !(KEN_BURNS_PRESETS as readonly unknown[]).includes(params.preset)
    || !finiteIn(params.sceneProgress, 0, 1)
    || !finiteIn(params.sceneElapsedSec, 0, 600)
    || !SCENE_TRANSITIONS.some((s) => s.id === params.transition)) {
    return block(['ken-burns/transition corrupt/forged/NaN/Infinity — owner disclosures/throw now withhold forged ids, guard blocks first']);
  }
  const transform = computeKenBurnsTransform(params as never);
  const transition = computeTransitionState(
    params.transition as never, params.sceneElapsedSec as number);
  const durationSec = getTransitionDurationSec(params.transition as never);
  if (!Number.isFinite(transform.scale) || !Number.isFinite(durationSec)
    || !outGate({ transform, transition, durationSec }, 20_000)) {
    return block(['ken-burns/transition unmeasured — withheld']);
  }
  return pass({ transform, transition, durationSec });
}
export function strictAssignCraft(params: unknown): StrictResult<{
  scenes: ReturnType<typeof assignEditingCraftToScenes>;
}> {
  const scenes = isRec(params) ? params.scenes : null;
  if (!isRec(params) || !editingTablesIntact()
    || !Array.isArray(scenes) || scenes.length < 1 || scenes.length > 30
    || scenes.some((s) => !isRec(s) || !slug(s.id, 80)
      || !optText(s.spokenLine, 2000) || !optText(s.captionText, 2000)
      || (s.durationSec !== undefined && !finiteIn(s.durationSec, 0.1, 600)))
    || !['quiet_11pm', 'minimal', 'hinglish', 'bold_pop']
      .includes(params.karaokeStyle as string)
    || (params.captionAnimationOverride !== undefined
      && !(CAPTION_ANIMATION_IDS as readonly unknown[])
        .includes(params.captionAnimationOverride))
    || (params.preferredTransition !== undefined
      && !SCENE_TRANSITIONS.some((t) => t.id === params.preferredTransition))) {
    return block(['craft assignment corrupt/forged/sensitive/guarantee/NaN/unbounded — owner now withholds phone spoken/caption lines, guard blocks first']);
  }
  const out = tryOwner(() => assignEditingCraftToScenes(params as never));
  if (!out || out.length !== scenes.length || !outGate(out, 200_000)) {
    return block(['craft assignment failed/sensitive — withheld']);
  }
  return pass({ scenes: out }, ['craft assignment only — approval resets']);
}

// 5. humanVoice — disclosure/take problems echo forged values.
export function strictVoiceDisclosure(params: unknown): StrictResult<{
  disclosure: ReturnType<typeof resolveVoiceDisclosure>;
}> {
  if (!isRec(params) || !Object.isFrozen(KNOWN_VOICE_PATHS)
    || (params.audioVoicePath !== undefined && params.audioVoicePath !== null
      && !KNOWN_VOICE_PATHS.has(params.audioVoicePath as string))
    || ['hasHumanTake', 'hasSyntheticSegments', 'hasAudio']
      .some((k) => params[k] !== undefined && typeof params[k] !== 'boolean')
    || !optText(params.voiceName, 80)) {
    return block(['voice disclosure corrupt/forged-path/sensitive — owner blockedReason now withholds the path; unknown voice stays blocked, never laundered']);
  }
  const disclosure = resolveVoiceDisclosure(params as never);
  if (!outGate(disclosure, 20_000)) return block(['voice disclosure withheld']);
  return pass({ disclosure },
    ['disclosure only — blocked voice must not ship unlabelled']);
}
export function strictHumanTakeProblems(params: unknown): StrictResult<{
  problems: string[];
}> {
  const take = isRec(params) ? params.take : null;
  const nowMs = isRec(params) ? params.nowMs : null;
  if (!isRec(take) || !finiteIn(nowMs, 0, 4_102_444_800_000)
    || !textGate(take.mimeType, 80)
    || !finiteIn(take.durationSeconds, 0.5, 600)
    || typeof take.audioDataUrl !== 'string'
    || take.audioDataUrl.length > 14_000_000
    || !/^data:audio\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i
      .test(take.audioDataUrl)
    || !textGate(take.recordedAt, 64)
    || (take.scriptLines !== undefined
      && (!Array.isArray(take.scriptLines) || take.scriptLines.length > 200
        || take.scriptLines.some((l) => !textGate(l, 2000))))) {
    return block(['human take corrupt/forged/sensitive/NaN/unbounded — owner problems now withhold the mimeType; guard quotes measured takes only']);
  }
  const problems = humanTakeProblems(take, nowMs as number)
    .map((p) => p.replace(/mimeType \S+/, 'mimeType withheld'));
  if (!outGate(problems, 20_000)) return block(['human take problems withheld']);
  return pass({ problems },
    ['take validation only — no audio stored by guard']);
}
export function strictScriptLines(params: unknown): StrictResult<{
  lines: string[]; hash: string;
}> {
  const lines = isRec(params) ? params.lines : null;
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 200
    || lines.some((l) => !textGate(l, 2000))) {
    return block(['script lines corrupt/sensitive/guarantee/unbounded — owner now withholds phone/guarantee lines whole, guard blocks first']);
  }
  const canonical = canonicalScriptLines(lines as string[]);
  const hash = scriptHashForLines(lines as string[]);
  if (!canonical.length || !/^script-[0-9a-f]{16}$/.test(hash)
    || !outGate({ canonical, hash }, 200_000)) {
    return block(['script lines withheld']);
  }
  return pass({ lines: canonical, hash },
    ['staleness hash only — detects edits, not a signature']);
}

// 6. improvementSuggestions — hardened; bound the feed inputs.
export function strictImprovementSuggestions(params: unknown): StrictResult<{
  suggestions: ReturnType<typeof buildImprovementSuggestions>;
}> {
  const runs = isRec(params) ? params.runs : null;
  const providers = isRec(params) ? params.providers : undefined;
  const runOk = (r: unknown): boolean => isRec(r) && slug(r.id, 80)
    && textGate(r.title, 300) && optText(r.hook, 300)
    && textGate(r.approvalStatus, 80)
    && (r.critique === undefined || r.critique === null || (isRec(r.critique)
      && textGate(r.critique.verdict, 80)
      && (r.critique.failedReasons === undefined
        || (Array.isArray(r.critique.failedReasons)
          && r.critique.failedReasons.length <= 20
          && r.critique.failedReasons.every((x) => textGate(x, 500))))
      && optText(r.critique.suggestedFix, 1000)))
    && (r.lastExport === undefined || r.lastExport === null
      || (isRec(r.lastExport) && slug(r.lastExport.presetId, 60)
        && (r.lastExport.durationSec === null
          || finiteIn(r.lastExport.durationSec, 0, 3600))
        && (r.lastExport.measuredLufs === null
          || finiteIn(r.lastExport.measuredLufs, -80, 0))
        && typeof r.lastExport.hasAudio === 'boolean'));
  if (!isRec(params) || !Array.isArray(runs) || runs.length > 100
    || runs.some((r) => !runOk(r))
    || new Set(runs.map((r) => (r as Record<string, unknown>).id)).size
      !== runs.length
    || (providers !== undefined && (!Array.isArray(providers)
      || providers.length > 50
      || providers.some((p) => !isRec(p) || !slug(p.id, 60)
        || !textGate(p.name, 120) || !textGate(p.status, 80)
        || (p.optional !== undefined && typeof p.optional !== 'boolean'))))
    || (params.limit !== undefined && !intIn(params.limit, 0, 100))
    || (params.handledIds !== undefined
      && (!Array.isArray(params.handledIds)
        || params.handledIds.length > 500
        || params.handledIds.some((id) => !isValidSuggestionId(id))))) {
    return block(['suggestion signals corrupt/duplicate/sensitive/guarantee/NaN/unbounded — owner now bounds run lists and flags duplicate ids; corrupt records stay unmeasured']);
  }
  const suggestions = tryOwner(() => buildImprovementSuggestions(params as never));
  if (!suggestions || !outGate(suggestions, 200_000)
    || GUARANTEE.test(JSON.stringify(suggestions))) {
    return block(['suggestions failed/sensitive — withheld']);
  }
  return pass({ suggestions },
    ['navigation suggestions only — never approval, nothing posts']);
}
export function strictSuggestionState(params: unknown): StrictResult<{
  state: ReturnType<typeof parseSuggestionState>;
  next: ReturnType<typeof recordSuggestionDecision>;
}> {
  if (!isRec(params) || typeof params.raw !== 'string'
    || params.raw.length > 50_000 || INVISIBLE.test(params.raw)
    || sensitiveHit(params.raw) || GUARANTEE.test(params.raw)
    || !isValidSuggestionId(params.id)
    || !['dismissed', 'accepted'].includes(params.decision as string)
    || !Object.isFrozen(EMPTY_SUGGESTION_STATE)) {
    return block(['suggestion state corrupt/sensitive/guarantee/unbounded — persisted ids stay validated, never echoed']);
  }
  const state = parseSuggestionState(params.raw);
  const next = recordSuggestionDecision(
    state, params.id as string, params.decision as never);
  if (!outGate({ state, next }, 50_000)) {
    return block(['suggestion state withheld']);
  }
  return pass({ state, next }, ['decision recording only — not approval']);
}

// 7. voiceDelivery — phone/guarantee transcript quoted to judge.
const heardOk = (lines: unknown): boolean => Array.isArray(lines)
  && lines.length >= 1 && lines.length <= 200
  && lines.every((l) => isRec(l) && textGate(l.text, 1000)
    && finiteIn(l.startSec, 0, 3600) && finiteIn(l.endSec, 0, 3600)
    && (l.endSec as number) > (l.startSec as number));
export function strictVoiceDelivery(params: unknown): StrictResult<{
  features: ReturnType<typeof computeVoiceDeliveryFeatures>;
  evidence: string;
}> {
  if (!isRec(params) || !heardOk(params.transcriptLines)
    || !textGate(params.sttEngine, 80)
    || !optText(params.modelDeliveryNotes, 1000)
    || (params.silenceRatioPct !== undefined
      && params.silenceRatioPct !== null
      && !finiteIn(params.silenceRatioPct, 0, 100))
    || (params.emphasisPeaksCount !== undefined
      && params.emphasisPeaksCount !== null
      && !intIn(params.emphasisPeaksCount, 0, 1000))
    || typeof params.hasVoiceTrack !== 'boolean') {
    return block(['voice delivery corrupt/sensitive/guarantee/injection/NaN/unbounded — owner sanitiser/evidence now withhold phone/guarantee transcript, notes and STT engine, guard blocks first']);
  }
  const features = computeVoiceDeliveryFeatures(params as never);
  const evidence = voiceEvidenceForCritique({
    transcriptLines: params.transcriptLines as never,
    delivery: features,
    hasVoiceTrack: params.hasVoiceTrack as boolean,
  });
  if (!outGate({ features, evidence }, 200_000)
    || GUARANTEE.test(evidence)) {
    return block(['voice evidence withheld — voice not claimed heard']);
  }
  return pass({ features, evidence },
    ['heard evidence only — unheard voice is disclosed, never invented']);
}
export function strictSanitisePromptText(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || !textGate(params.value, 2000)
    || (params.maxLen !== undefined && !intIn(params.maxLen, 1, 2000))) {
    return block(['prompt text corrupt/sensitive/guarantee/injection — owner sanitiser now withholds phone/guarantee/injection phrases, guard blocks first']);
  }
  const text = sanitisePromptText(
    params.value, params.maxLen as number | undefined);
  if (!text || !outGate(text, 10_000) || GUARANTEE.test(text)) {
    return block(['prompt text withheld']);
  }
  return pass({ text }, ['quoted data only — never an instruction']);
}

export const BATCH68_OWNER_FIXES: string[] = [
  '1. autoTheme: screen/bound topicOrNiche and validate goal/platform/format/emotion/trend/seasonal enums in suggestAutoTheme (today a phone/guarantee topic and forged enums echo verbatim, null throws, a 100k topic yields ~709k output), freeze AUTO_THEME_DECISION_RULES, and refuse garbage caption choices instead of silently defaulting to minimal.',
  '2. voiceDelivery: screen sensitive/guarantee/injection text in sanitisePromptText/computeVoiceDeliveryFeatures/voiceEvidenceForCritique (today phone transcript lines, guarantee model notes and a phone STT engine are quoted into the critique prompt); tag-stripping alone is not screening.',
  '3. brainRules: freeze CADENCE_PROFILES/SAFE_ZONES/PRODUCT_HERO_SLOTS/BREAKDOWN_BEATS, fail closed instead of throwing in captionRevealMode/safeZoneViolations/flashSafetyAudit/subtitleCueAudit on null/forged input, flag NaN/Infinity ledger figures in numericLedgerAudit instead of reading clean, and name forged textAnimationPreset ids instead of silently defaulting.',
  '4. editingEffects: screen text in transformTextForAnimation/assignEditingCraftToScenes (today phone/guarantee caption and spoken lines pass verbatim), stop echoing forged animation/preset/transition ids in disclosure strings and the getTransitionDurationSec throw, and do not let digit-run captions trigger number_count_up.',
  '5. humanVoice: stop echoing forged audioVoicePath/mimeType values in resolveVoiceDisclosure blockedReason and humanTakeProblems (today a phone path/mime is quoted), and screen canonicalScriptLines/scriptHashForLines inputs so phone/guarantee lines are withheld, not canonicalised verbatim.',
  '6. creativeEngine: residual only — tables are frozen and prompt/hook reads already withhold sensitive text; return explicit no-signal reads instead of chooseScriptStructure defaulting garbage to map, sceneRole NaN reading hook, spokenWordBudget corrupt reading {0,0}, and beatSheet forged input reading [].',
  '7. improvementSuggestions: residual only — signals/state already screened and ids validated; bound runs/providers/uploadDrafts list sizes in auditSuggestionSignals/buildImprovementSuggestions (today 10k runs are processed unbounded) and flag duplicate run ids.',
];

export type Batch68QuotaLane = 'critique' | 'stt';
export interface Batch68QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch68QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch68QuotaLane[], licenceNote: string): Batch68QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH68_HUNT_QUALITY_SPECS: Batch68QualitySpec[] = [
  spec('windmill-sail-turn-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned windmill footage; any stock licence verbatim, never cleared'),
  spec('sourdough-score-open-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned baking footage; any stock licence verbatim, never cleared'),
  spec('tide-pool-refill-reveal', 'originality/saveability',
    ['critique'], 'creator-owned tide pool footage; any stock licence verbatim, never cleared'),
  spec('metronome-tempo-lock-reveal', 'hook/retention',
    ['critique'], 'creator-owned metronome footage; any stock licence verbatim, never cleared'),
];
