// Batch 69 hunt — guards + new quality option names.
// Hunted fresh (not batches 56-68): stanceRepair, distillation,
// hookVisualMatch, engineRegistry, audioProcessing,
// guidedRecording, eyesAndEars. Probes temp-dir only, fake
// numbers; no ledger/store/data, no provider/network. Guards
// only: owners NOT edited; BATCH69_OWNER_FIXES ranks source
// fixes. Dry, fail-closed, providerCalls 0, publishes false,
// licence verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects: stanceRepair buildStanceRepairPrompt /
// stanceDensityPromptBlock quote phone/guarantee/injection
// buyerDetail, points and rejections into the provider prompt
// with NaN/Infinity word budgets and unbounded pointCount,
// NICHE_STANCE_GRAMMAR runtime-mutable, buyerVerbatimAnchors
// returns a phone anchor verbatim, classifyStanceRejection and
// salvageOverBudgetCta throw on null; distillation
// sanitizeDistillationText keeps phone/guarantee/injection text
// (unbounded maxLength), formatCitation/insufficientDataReason
// echo phone source/category/models and n=NaN,
// videoIdentityKey/slugifyLabel/profileFileNameFor embed a
// phone/guarantee label, addFailureToManifest echoes phone
// label/url/error and throws on a null manifest, countValues
// throws on null and processes unbounded lists, aggregateStyles
// echoes phone source/category; hookVisualMatch wrapHookLines
// echoes phone/guarantee text unbounded (20k words -> 6667
// lines), buildHookCardPlan puts guarantee/clearance hook and
// reason verbatim on the card, hookCardLayout throws on NaN
// geometry, decideHookVisualMatch(null) silently reads keep;
// engineRegistry all four tables runtime-mutable,
// buildEngineRegistrySnapshot throws on null and echoes a phone
// ffmpegVersion/filter list, resolveEditEngineRoute throws on
// forged operation/null engines and processes unbounded engine
// lists; audioProcessing GEMINI_TTS_VOICES and its name Set
// runtime-mutable, sanitizeGeminiVoiceName silently defaults
// forged names to Charon, parseWavPcm16/encodeWavPcm16/
// normalizeWavBase64/alignScenesToBeatGrid throw on null,
// encodeWavPcm16 writes a header for a NaN sample rate,
// alignScenesToBeatGrid preserves a phone voiceover line and a
// NaN duration; guidedRecording mostly hardened (phone lines
// withheld) but guarantee/injection lines are planned verbatim
// to be read aloud, NaN pause/durations silently default, and
// countdown/retake forged inputs silently default;
// eyesAndEars hardened (sanitiser withholds phone/guarantee/
// injection, forged reports read unavailable) but
// analyzeAudioSegmentsFromPcm16 throws echoing a NaN sample
// rate instead of returning an unmeasured read.
import {
  NICHE_STANCE_GRAMMAR, buildStanceRepairPrompt,
  buyerVerbatimAnchors, classifyStanceRejection,
  resolveStanceNiche, salvageOverBudgetCta,
  stanceDensityPromptBlock,
} from './stanceRepair';
import {
  addFailureToManifest, aggregateStyles, countValues,
  createEmptyManifest, formatCitation, insufficientDataReason,
  profileFileNameFor, sanitizeDistillationText, slugifyLabel,
  videoIdentityKey,
} from './distillation';
import {
  buildHookCardPlan, decideHookVisualMatch, hookCardLayout,
  hookStakeFigure, wrapHookLines,
} from './hookVisualMatch';
import {
  PLUGIN_MANAGED_INTEGRATIONS, PORTABLE_MCP_SPECS,
  PORTABLE_SKILL_PATHS, PROOFCUT_WORKFLOW_BENCHMARKS,
  buildEngineRegistrySnapshot, resolveEditEngineRoute,
} from './engineRegistry';
import {
  GEMINI_TTS_VOICES, VALID_GEMINI_TTS_VOICE_NAMES,
  alignScenesToBeatGrid, encodeWavPcm16, isSafeRemoteMediaUrl,
  measurePcm16Loudness, parseWavPcm16, sanitizeGeminiVoiceName,
} from './audioProcessing';
import {
  assessGuidedTakeAlignment, buildGuidedRecordingPlan,
  guidedCountdownState, guidedReadiness, guidedRetakeGuidance,
} from './guidedRecording';
import {
  analyzeAudioSegmentsFromPcm16, eyesAndEarsSummaryForCritique,
  hasRealEyesAndEarsEvidence, sanitizeEyesAndEarsText,
} from './eyesAndEars';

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
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v);
const wordBudget = (v: unknown): boolean => isRec(v)
  && intIn(v.min, 1, 60) && intIn(v.max, 1, 80)
  && (v.min as number) <= (v.max as number);
const NICHE_IDS = ['finance', 'fitness', 'food', 'tech',
  'education', 'comedy', 'business', 'travel'];

// 1. stanceRepair — WORST: phone buyer detail quoted to provider.
const stanceGrammarIntact = (): boolean =>
  Object.keys(NICHE_STANCE_GRAMMAR).length === 8
  && NICHE_IDS.every((id) => id in NICHE_STANCE_GRAMMAR);
export function strictStanceRepairPrompt(params: unknown): StrictResult<{
  text: string;
}> {
  const points = isRec(params) ? params.pointsToRewrite : null;
  const keep = isRec(params) ? params.keepPoints : null;
  const pointOk = (p: unknown): boolean => isRec(p)
    && intIn(p.index, 1, 100)
    && ['point', 'cta'].includes(p.kind as string)
    && textGate(p.voiceoverLine, 500) && textGate(p.onScreenCaption, 300)
    && textGate(p.directive, 500);
  const keepOk = (p: unknown): boolean => isRec(p)
    && intIn(p.index, 1, 100)
    && textGate(p.voiceoverLine, 500) && textGate(p.onScreenCaption, 300);
  if (!isRec(params) || !stanceGrammarIntact()
    || !slug(params.variant, 60)
    || !['spoken', 'caption'].includes(params.surface as string)
    || !wordBudget(params.spokenWords) || !wordBudget(params.captionWords)
    || !Array.isArray(points) || points.length < 1 || points.length > 30
    || points.some((p) => !pointOk(p))
    || !Array.isArray(keep) || keep.length > 30
    || keep.some((p) => !keepOk(p))
    || !optText(params.buyerDetail, 600)
    || (params.previousRejections !== undefined
      && (!Array.isArray(params.previousRejections)
        || params.previousRejections.length > 20
        || params.previousRejections.some((r) => !textGate(r, 500))))
    || (params.niche !== undefined && !NICHE_IDS.includes(params.niche as string))
    || (params.strategy !== undefined
      && !['standard', 'escalated_single_shape'].includes(params.strategy as string))) {
    return block(['stance repair prompt corrupt/sensitive/guarantee/injection/NaN/unbounded/mutated-grammar — owner quotes phone buyer detail, points and rejections into the provider prompt with NaN budgets']);
  }
  const text = tryOwner(() => buildStanceRepairPrompt(params as never));
  if (!text || !outGate(text, 100_000) || GUARANTEE.test(text)) {
    return block(['stance repair prompt withheld — never sent']);
  }
  return pass({ text }, ['prompt only — no provider call by guard, approval gate on']);
}
export function strictStanceDensity(params: unknown): StrictResult<{
  text: string; niche: ReturnType<typeof resolveStanceNiche>;
}> {
  if (!isRec(params) || !stanceGrammarIntact()
    || !optText(params.niche, 120)
    || !intIn(params.pointCount, 1, 30)
    || (params.spokenWords !== undefined && !wordBudget(params.spokenWords))
    || (params.surface !== undefined
      && !['spoken', 'caption'].includes(params.surface as string))) {
    return block(['stance density corrupt/NaN/Infinity/unbounded/forged-surface — owner writes NaN/Infinity budgets and a phone surface into the prompt, pointCount unbounded']);
  }
  const text = stanceDensityPromptBlock(params as never);
  const niche = resolveStanceNiche(params.niche as string | undefined);
  if (!outGate({ text, niche }, 50_000) || GUARANTEE.test(text)) {
    return block(['stance density prompt withheld']);
  }
  return pass({ text, niche }, ['prompt only — no provider call by guard']);
}
export function strictStanceAnchors(params: unknown): StrictResult<{
  anchors: string[];
  categories: ReturnType<typeof classifyStanceRejection>;
  salvage: ReturnType<typeof salvageOverBudgetCta>;
}> {
  const reasons = isRec(params) ? params.reasons : null;
  if (!isRec(params) || !textGate(params.buyerDetail, 600)
    || !textGate(params.originalText, 2000)
    || !Array.isArray(reasons) || reasons.length > 50
    || reasons.some((r) => !textGate(r, 500))
    || !textGate(params.spoken, 1000)
    || !intIn(params.minWords, 1, 60) || !intIn(params.maxWords, 1, 80)
    || (params.minWords as number) > (params.maxWords as number)) {
    return block(['stance anchors corrupt/sensitive/guarantee — owner returns a phone anchor verbatim and throws on null reasons/spoken']);
  }
  const anchors = buyerVerbatimAnchors(
    params.buyerDetail as string, params.originalText as string);
  const categories = classifyStanceRejection(reasons as string[]);
  const salvage = salvageOverBudgetCta({
    spoken: params.spoken as string,
    minWords: params.minWords as number,
    maxWords: params.maxWords as number,
  });
  if (!outGate({ anchors, categories, salvage }, 50_000)) {
    return block(['stance anchors withheld']);
  }
  return pass({ anchors, categories, salvage },
    ['anchors only — buyer figures preserved, never invented']);
}

// 2. distillation — sanitiser keeps phone/guarantee/injection.
export function strictDistillationText(params: unknown): StrictResult<{
  text: string; counts: ReturnType<typeof countValues>;
}> {
  const values = isRec(params) ? params.values : null;
  if (!isRec(params) || !textGate(params.value, 2000)
    || !intIn(params.maxLength, 1, 2000)
    || !Array.isArray(values) || values.length > 500
    || values.some((v) => !textGate(v, 300))
    || !intIn(params.topN, 1, 50)) {
    return block(['distillation text corrupt/sensitive/guarantee/injection/unbounded — owner sanitiser keeps phone/guarantee/injection text, maxLength unbounded, countValues throws on null']);
  }
  const text = sanitizeDistillationText(
    params.value, params.maxLength as number);
  const counts = countValues(values as string[], params.topN as number);
  if (!text || !outGate({ text, counts }, 50_000) || GUARANTEE.test(text)) {
    return block(['distillation text withheld']);
  }
  return pass({ text, counts }, ['pattern labels only — no rule minted by guard']);
}
export function strictDistillationCitation(params: unknown): StrictResult<{
  citation: string; insufficient: string | null;
  identityKey: string; slug: string; profileFileName: string;
}> {
  const agg = isRec(params) && isRec(params.aggregate)
    ? params.aggregate : null;
  if (!isRec(params) || !agg || !slug(agg.source, 80)
    || !slug(agg.category, 80) || !intIn(agg.n, 0, 100_000)
    || !Array.isArray(agg.models) || agg.models.length > 10
    || agg.models.some((m) => !textGate(m, 80))
    || !optText(params.sourceUrl, 500)
    || (typeof params.sourceUrl === 'string' && params.sourceUrl !== ''
      && !/^https:\/\//.test(params.sourceUrl))
    || !textGate(params.sourceLabel, 300)
    || !slug(params.fallbackId, 80)) {
    return block(['distillation citation corrupt/sensitive/guarantee/NaN — owner echoes phone source/category/models with n=NaN and embeds phone labels in identity keys, slugs and profile filenames']);
  }
  const citation = formatCitation(agg as never);
  const insufficient = insufficientDataReason(agg as never);
  const identityKey = videoIdentityKey(
    (params.sourceUrl as string) || undefined,
    params.fallbackId as string);
  const labelSlug = slugifyLabel(params.sourceLabel as string);
  const profileFileName = profileFileNameFor(
    (params.sourceUrl as string) || undefined,
    params.sourceLabel as string);
  const value = { citation, insufficient, identityKey, slug: labelSlug, profileFileName };
  if (!outGate(value, 20_000) || GUARANTEE.test(citation)) {
    return block(['distillation citation withheld']);
  }
  return pass(value, ['citation only — insufficient data never padded into a rule']);
}
export function strictDistillationFailure(params: unknown): StrictResult<{
  failure: ReturnType<typeof addFailureToManifest>;
  aggregateN: number;
}> {
  if (!isRec(params) || !slug(params.source, 80)
    || !slug(params.category, 80)
    || !textGate(params.sourceLabel, 300)
    || !optText(params.sourceUrl, 500)
    || (typeof params.sourceUrl === 'string' && params.sourceUrl !== ''
      && !/^https:\/\//.test(params.sourceUrl))
    || !textGate(params.error, 500)) {
    return block(['distillation failure corrupt/sensitive/guarantee/injection — owner echoes phone label/url/error into the manifest and throws on a null manifest; aggregate source/category echo likewise']);
  }
  const manifest = tryOwner(() => createEmptyManifest(
    params.source as string, params.category as string));
  const aggregate = tryOwner(() => aggregateStyles([], {
    source: params.source as string, category: params.category as string,
  }));
  if (!manifest || !aggregate) return block(['distillation failure withheld']);
  const failure = addFailureToManifest(manifest, {
    sourceLabel: params.sourceLabel as string,
    sourceUrl: (params.sourceUrl as string) || undefined,
  }, params.error as string);
  if (!outGate(failure, 20_000) || GUARANTEE.test(JSON.stringify(failure))) {
    return block(['distillation failure withheld — not persisted by guard']);
  }
  return pass({ failure, aggregateN: aggregate.n },
    ['guard-owned manifest only — nothing written to disk']);
}

// 3. hookVisualMatch — guarantee text verbatim on the card.
export function strictHookCard(params: unknown): StrictResult<{
  plan: ReturnType<typeof buildHookCardPlan>;
  lines: string[]; stakeFigure: string | null;
}> {
  if (!isRec(params) || !textGate(params.hookText, 1000)
    || !textGate(params.reason, 500)
    || (params.stakeLine !== undefined && params.stakeLine !== null
      && !textGate(params.stakeLine, 1000))
    || (params.maxChars !== undefined && !intIn(params.maxChars, 6, 200))
    || (params.maxLines !== undefined && !intIn(params.maxLines, 1, 10))) {
    return block(['hook card corrupt/sensitive/guarantee/clearance/unbounded — owner puts guarantee/clearance hook and reason verbatim on the card and wrapHookLines echoes phone text unbounded']);
  }
  const plan = buildHookCardPlan(
    params.hookText as string, params.reason as string,
    { stakeLine: params.stakeLine as string | null | undefined });
  const lines = wrapHookLines(params.hookText as string,
    params.maxChars as number | undefined,
    params.maxLines as number | undefined);
  const stakeFigure = hookStakeFigure(params.hookText as string);
  if (!outGate({ plan, lines, stakeFigure }, 50_000)
    || GUARANTEE.test(JSON.stringify(plan))) {
    return block(['hook card withheld — never rendered']);
  }
  return pass({ plan, lines, stakeFigure },
    ['designed card only — no stock/premise credit claimed']);
}
export function strictHookDecision(params: unknown): StrictResult<{
  decision: ReturnType<typeof decideHookVisualMatch>;
  layout: ReturnType<typeof hookCardLayout>;
}> {
  const scene1 = isRec(params) ? params.scene1 : undefined;
  if (!isRec(params) || !textGate(params.hookText, 1000)
    || typeof params.premiseAttempted !== 'boolean'
    || (scene1 !== undefined && scene1 !== null && (!isRec(scene1)
      || !optText(scene1.visualSourceType, 80)
      || !optText(scene1.fallbackRung, 80)
      || !optText(scene1.visualIntent, 80)
      || (scene1.visionRelevance !== undefined
        && !finiteIn(scene1.visionRelevance, 0, 1))))
    || (params.premiseRelevance !== undefined
      && params.premiseRelevance !== null
      && !finiteIn(params.premiseRelevance, 0, 1))
    || ['premiseVisionVerified', 'creatorMaterialDeclared',
      'proofCardDeclared', 'textCardDeclared']
      .some((k) => params[k] !== undefined && typeof params[k] !== 'boolean')
    || !intIn(params.width, 100, 7680) || !intIn(params.height, 100, 7680)) {
    return block(['hook decision corrupt/sensitive/guarantee/NaN — owner silently reads keep on null and hookCardLayout throws on NaN geometry']);
  }
  const decision = tryOwner(() => decideHookVisualMatch(params as never));
  const plan = buildHookCardPlan(params.hookText as string, 'guard layout check');
  const layout = tryOwner(() => hookCardLayout(
    params.width as number, params.height as number, plan));
  if (!decision || !layout || !outGate({ decision, layout }, 50_000)
    || GUARANTEE.test(JSON.stringify(decision))) {
    return block(['hook decision withheld — unknown is not a hook match']);
  }
  return pass({ decision, layout },
    ['scene-1 decision only — approval gate on']);
}

// 4. engineRegistry — mutable tables, forged route throws.
const engineTablesIntact = (): boolean =>
  PORTABLE_MCP_SPECS.length === 9
  && PORTABLE_SKILL_PATHS.length === 3
  && PLUGIN_MANAGED_INTEGRATIONS.length === 2
  && PROOFCUT_WORKFLOW_BENCHMARKS.length === 5;
const PROBE_BOOLEANS = ['edgeTtsAvailable', 'fasterWhisperAvailable',
  'openCvYuNetAvailable', 'numpyAvailable', 'remotionAvailable',
  'manimAvailable', 'hyperframesAvailable', 'zylcutMcpAvailable',
  'chatcutDesktopAvailable', 'capcutDetected', 'davinciDetected',
  'isAiStudioPreview'];
export function strictEngineSnapshot(params: unknown): StrictResult<{
  snapshot: ReturnType<typeof buildEngineRegistrySnapshot>;
}> {
  const versionOk = (v: unknown): boolean =>
    v === null || v === undefined || textGate(v, 200);
  if (!isRec(params) || !engineTablesIntact()
    || !versionOk(params.ffmpegVersion) || !versionOk(params.ffprobeVersion)
    || !versionOk(params.python3Version) || !versionOk(params.curlVersion)
    || PROBE_BOOLEANS.some((k) => typeof params[k] !== 'boolean')
    || (params.ffmpegActiveFilters !== undefined
      && (!Array.isArray(params.ffmpegActiveFilters)
        || params.ffmpegActiveFilters.length > 100
        || params.ffmpegActiveFilters.some((f) => !slug(f, 60))))) {
    return block(['engine snapshot corrupt/sensitive/guarantee/mutated-tables — owner throws on null and echoes a phone ffmpegVersion/filter list; registry tables runtime-mutable']);
  }
  const snapshot = tryOwner(() => buildEngineRegistrySnapshot(params as never));
  if (!snapshot || !outGate(snapshot, 200_000)
    || GUARANTEE.test(JSON.stringify(snapshot))) {
    return block(['engine snapshot withheld — availability unmeasured']);
  }
  return pass({ snapshot }, ['availability read only — no engine invoked by guard']);
}
export function strictEngineRoute(params: unknown): StrictResult<{
  decision: ReturnType<typeof resolveEditEngineRoute>;
}> {
  const engines = isRec(params) ? params.engines : null;
  if (!isRec(params) || !engineTablesIntact()
    || !['reframe', 'captions', 'beat_sync', 'colour', 'transitions', 'script_edit']
      .includes(params.operation as string)
    || !Array.isArray(engines) || engines.length > 100
    || engines.some((e) => !isRec(e) || !slug(e.id, 60)
      || !textGate(e.status, 80))
    || new Set(engines.map((e) => (e as Record<string, unknown>).id)).size
      !== engines.length) {
    return block(['engine route corrupt/forged/duplicate/unbounded — owner throws on forged operation/null engines and processes unbounded engine lists']);
  }
  const decision = tryOwner(() => resolveEditEngineRoute(
    params.operation as never, engines as never));
  if (!decision || !outGate(decision, 20_000)) {
    return block(['engine route withheld — no fallback invented']);
  }
  return pass({ decision }, ['routing read only — no engine invoked by guard']);
}

// 5. audioProcessing — mutable voices, null throws, NaN header.
const voicesIntact = (): boolean => GEMINI_TTS_VOICES.length === 6
  && VALID_GEMINI_TTS_VOICE_NAMES.size === 6;
export function strictAudioVoiceWav(params: unknown): StrictResult<{
  voiceName: string; wavByteLength: number;
  parsedSampleRate: number; loudness: ReturnType<typeof measurePcm16Loudness>;
}> {
  const samples = isRec(params) ? params.samples : null;
  if (!isRec(params) || !voicesIntact()
    || typeof params.voiceName !== 'string'
    || !VALID_GEMINI_TTS_VOICE_NAMES.has(params.voiceName)
    || !Array.isArray(samples) || samples.length < 1
    || samples.length > 480_000
    || samples.some((s) => !intIn(s, -32768, 32767))
    || !intIn(params.sampleRate, 8000, 192_000)
    || !intIn(params.channels, 1, 2)) {
    return block(['audio voice/wav corrupt/forged/NaN/unbounded/mutated-voices — owner silently defaults forged voices to Charon, throws on null, and writes a WAV header for a NaN sample rate']);
  }
  const pcm = new Int16Array(samples as number[]);
  const wav = tryOwner(() => encodeWavPcm16(
    pcm, params.sampleRate as number, params.channels as number));
  const parsed = wav ? tryOwner(() => parseWavPcm16(wav)) : null;
  const loudness = measurePcm16Loudness(
    pcm, params.sampleRate as number, params.channels as number);
  if (!wav || !parsed || parsed.sampleRate !== params.sampleRate
    || !outGate(loudness, 20_000)) {
    return block(['audio voice/wav withheld — loudness unmeasured']);
  }
  return pass({
    voiceName: sanitizeGeminiVoiceName(params.voiceName),
    wavByteLength: wav.length,
    parsedSampleRate: parsed.sampleRate,
    loudness,
  }, ['measured PCM only — no TTS/provider call by guard']);
}
export function strictAudioAlign(params: unknown): StrictResult<{
  result: ReturnType<typeof alignScenesToBeatGrid>; safeUrl: boolean;
}> {
  const scenes = isRec(params) ? params.scenes : null;
  const beats = isRec(params) ? params.beatTimestampsSec : undefined;
  if (!isRec(params) || !Array.isArray(scenes)
    || scenes.length < 1 || scenes.length > 30
    || scenes.some((s) => !isRec(s) || !slug(s.id, 80)
      || !textGate(s.voiceoverLine, 2000)
      || !finiteIn(s.durationSec, 0.1, 600))
    || (params.bpm !== undefined && params.bpm !== null
      && !finiteIn(params.bpm, 30, 300))
    || (beats !== undefined && (!Array.isArray(beats) || beats.length > 5000
      || beats.some((b) => !finiteIn(b, 0, 3600))))
    || typeof params.url !== 'string' || params.url.length > 2000
    || sensitiveHit(params.url) || INVISIBLE.test(params.url)) {
    return block(['audio align corrupt/sensitive/guarantee/NaN/unbounded — owner preserves a phone voiceover line and NaN duration and throws on null scenes']);
  }
  const result = tryOwner(() => alignScenesToBeatGrid(
    scenes as never, params.bpm as number | null | undefined,
    { beatTimestampsSec: beats as number[] | undefined }));
  const safeUrl = isSafeRemoteMediaUrl(params.url);
  if (!result || result.scenes.length !== scenes.length
    || !outGate(result, 200_000)) {
    return block(['audio align withheld — timed cuts not claimed beat-synced']);
  }
  return pass({ result, safeUrl },
    ['beat grid only — unsafe URLs stay unfetched']);
}

// 6. guidedRecording — hardened; guarantee/injection lines read.
export function strictGuidedPlan(params: unknown): StrictResult<{
  plan: ReturnType<typeof buildGuidedRecordingPlan>;
  readiness: ReturnType<typeof guidedReadiness>;
}> {
  const lines = isRec(params) ? params.lines : null;
  const durations = isRec(params) ? params.durationsSec : undefined;
  if (!isRec(params) || !Array.isArray(lines)
    || lines.length < 1 || lines.length > 100
    || lines.some((l) => !textGate(l, 500))
    || (durations !== undefined && (!Array.isArray(durations)
      || durations.length !== lines.length
      || durations.some((d) => !finiteIn(d, 0.1, 60))))
    || (params.pauseAfterSec !== undefined
      && !finiteIn(params.pauseAfterSec, 0, 10))
    || ['micBlocked', 'takeStale']
      .some((k) => params[k] !== undefined && typeof params[k] !== 'boolean')) {
    return block(['guided plan corrupt/sensitive/guarantee/injection/NaN/unbounded — owner withholds phone lines but plans guarantee/injection lines verbatim to be read aloud and silently defaults NaN pause/durations']);
  }
  const plan = buildGuidedRecordingPlan(params as never);
  const readiness = guidedReadiness(params as never);
  if (!plan.segments.length || plan.segments.length !== lines.length
    || !outGate({ plan, readiness }, 100_000)
    || GUARANTEE.test(JSON.stringify(plan))) {
    return block(['guided plan withheld — nothing to read yet']);
  }
  return pass({ plan, readiness },
    ['teleprompter plan only — creator records, approval gate on']);
}
export function strictGuidedAlignment(params: unknown): StrictResult<{
  alignment: ReturnType<typeof assessGuidedTakeAlignment>;
  countdown: ReturnType<typeof guidedCountdownState>;
  retake: ReturnType<typeof guidedRetakeGuidance>;
}> {
  const scenes = isRec(params) ? params.scenes : null;
  if (!isRec(params) || !Array.isArray(scenes)
    || scenes.length < 1 || scenes.length > 100
    || scenes.some((s) => !isRec(s) || !finiteIn(s.driftSec, -60, 60)
      || (s.trimmedSec !== undefined && !finiteIn(s.trimmedSec, 0, 60)))
    || !finiteIn(params.elapsedSincePressSec, 0, 3600)
    || (params.countdownSec !== undefined
      && !finiteIn(params.countdownSec, 0, 30))
    || !intIn(params.totalLines, 1, 100)
    || !intIn(params.currentIndex, 0, (params.totalLines as number) - 1)
    || (params.currentDriftSec !== null
      && !finiteIn(params.currentDriftSec, -60, 60))) {
    return block(['guided alignment corrupt/NaN/forged — owner silently defaults NaN countdown and forged retake indexes instead of reading unmeasured']);
  }
  const alignment = assessGuidedTakeAlignment(scenes as never);
  const countdown = guidedCountdownState(
    params.elapsedSincePressSec as number,
    params.countdownSec as number | undefined);
  const retake = guidedRetakeGuidance({
    currentIndex: params.currentIndex as number,
    totalLines: params.totalLines as number,
    currentDriftSec: params.currentDriftSec as number | null,
  });
  if (!outGate({ alignment, countdown, retake }, 20_000)) {
    return block(['guided alignment withheld — no within-target claim']);
  }
  return pass({ alignment, countdown, retake },
    ['drift read only — unmeasured drift never reads within target']);
}

// 7. eyesAndEars — hardened; analyse throws instead of unmeasured.
export function strictEyesAndEars(params: unknown): StrictResult<{
  text: string;
  analysis: ReturnType<typeof analyzeAudioSegmentsFromPcm16>;
}> {
  const samples = isRec(params) ? params.samples : null;
  if (!isRec(params) || !textGate(params.value, 2000)
    || !intIn(params.maxLength, 1, 4000)
    || !Array.isArray(samples) || samples.length < 1
    || samples.length > 480_000
    || samples.some((s) => !intIn(s, -32768, 32767))
    || !intIn(params.sampleRate, 8000, 192_000)) {
    return block(['eyes/ears corrupt/sensitive/guarantee/injection/NaN/unbounded — owner sanitiser withholds unsafe text but analyse throws echoing a NaN sample rate instead of reading unmeasured']);
  }
  const text = sanitizeEyesAndEarsText(
    params.value, params.maxLength as number);
  const analysis = tryOwner(() => analyzeAudioSegmentsFromPcm16(
    new Int16Array(samples as number[]), params.sampleRate as number));
  if (!text || !analysis || !outGate({ text, analysis }, 50_000)
    || GUARANTEE.test(text)) {
    return block(['eyes/ears withheld — evidence unmeasured, never invented']);
  }
  return pass({ text, analysis },
    ['measured evidence only — presence is not quality']);
}
export function strictEyesSummary(params: unknown): StrictResult<{
  summary: string; hasRealEvidence: boolean;
}> {
  const citations = isRec(params) ? params.scoreCitations : null;
  if (!isRec(params)
    || !optText(params.unavailableReason, 500)
    || (params.analysisStatus !== undefined
      && !['available', 'partial'].includes(params.analysisStatus as string))
    || !Array.isArray(params.frames) || params.frames.length > 100
    || !Array.isArray(params.transcriptLines)
    || params.transcriptLines.length > 200
    || !Array.isArray(params.nonSpeechSegments)
    || params.nonSpeechSegments.length > 200
    || !Array.isArray(citations) || citations.length > 50
    || citations.some((c) => !isRec(c) || !textGate(c.dimension, 120)
      || !optText(c.observedFact, 500)
      || !optText(c.unavailableReason, 200))) {
    return block(['eyes summary corrupt/sensitive/guarantee/unbounded — forged report text stays out of the critique prompt; unavailable evidence is disclosed, never scored']);
  }
  const summary = eyesAndEarsSummaryForCritique(params as never);
  const hasRealEvidence = hasRealEyesAndEarsEvidence(params as never);
  if (!outGate({ summary, hasRealEvidence }, 50_000)
    || GUARANTEE.test(summary)) {
    return block(['eyes summary withheld']);
  }
  return pass({ summary, hasRealEvidence },
    ['facts only, no scores — judge not anchored by guard']);
}

export const BATCH69_OWNER_FIXES: string[] = [
  '1. stanceRepair: screen sensitive/guarantee/injection text and validate word budgets/point counts in buildStanceRepairPrompt/stanceDensityPromptBlock (today phone buyerDetail, points, keepPoints and previousRejections are quoted into the provider prompt with NaN/Infinity budgets and unbounded pointCount), freeze NICHE_STANCE_GRAMMAR, withhold phone buyerVerbatimAnchors, and fail closed instead of throwing in classifyStanceRejection/salvageOverBudgetCta on null.',
  '2. distillation: screen sensitive/guarantee/injection text in sanitizeDistillationText/countValues/aggregateStyles (today phone/guarantee/injection labels survive sanitising and echo as source/category), bound maxLength and value lists, validate n/models in formatCitation/insufficientDataReason instead of echoing n=NaN, stop embedding phone labels in videoIdentityKey/slugifyLabel/profileFileNameFor, and withhold phone label/url/error in addFailureToManifest instead of echoing them and throwing on a null manifest.',
  '3. hookVisualMatch: screen guarantee/clearance text in buildHookCardPlan (today a guarantee hook and reason render verbatim on the card), bound and screen wrapHookLines (today phone text echoes unbounded, 20k words -> 6667 lines), return an unmeasured layout instead of throwing in hookCardLayout on NaN geometry, and read unmeasured instead of keep in decideHookVisualMatch on null.',
  '4. engineRegistry: freeze PORTABLE_MCP_SPECS/PORTABLE_SKILL_PATHS/PLUGIN_MANAGED_INTEGRATIONS/PROOFCUT_WORKFLOW_BENCHMARKS, fail closed instead of throwing in buildEngineRegistrySnapshot on null, screen version/filter strings instead of echoing a phone ffmpegVersion, and validate operation/engines in resolveEditEngineRoute instead of throwing on forged input and processing unbounded engine lists.',
  '5. audioProcessing: freeze GEMINI_TTS_VOICES and its name Set, name forged voices instead of silently defaulting to Charon in sanitizeGeminiVoiceName, fail closed instead of throwing in parseWavPcm16/encodeWavPcm16/normalizeWavBase64/alignScenesToBeatGrid on null, refuse a NaN sample rate in encodeWavPcm16 instead of writing a header, and screen scene lines/durations in alignScenesToBeatGrid instead of preserving a phone line and NaN duration.',
  '6. guidedRecording: residual only — phone lines are already withheld and alignment reads unmeasured on corrupt drift; also withhold guarantee/injection lines from buildGuidedRecordingPlan/guidedReadiness instead of planning them verbatim to be read aloud, and read unmeasured instead of silently defaulting NaN pause/durations, NaN countdown and forged retake indexes.',
  '7. eyesAndEars: residual only — sanitiser already withholds phone/guarantee/injection text and forged reports read unavailable; return an unmeasured read instead of throwing (echoing the NaN rate) in analyzeAudioSegmentsFromPcm16 on empty PCM or a corrupt sample rate.',
];

export type Batch69QuotaLane = 'critique' | 'stt';
export interface Batch69QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch69QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch69QuotaLane[], licenceNote: string): Batch69QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH69_HUNT_QUALITY_SPECS: Batch69QualitySpec[] = [
  spec('cable-car-gondola-dock-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned cable car footage; any stock licence verbatim, never cleared'),
  spec('drawbridge-counterweight-drop-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned drawbridge footage; any stock licence verbatim, never cleared'),
  spec('escalator-step-flatten-reveal', 'originality/saveability',
    ['critique'], 'creator-owned escalator footage; any stock licence verbatim, never cleared'),
  spec('folding-bicycle-frame-lock-reveal', 'hook/retention',
    ['critique'], 'creator-owned bicycle footage; any stock licence verbatim, never cleared'),
];
