// Batch 67 hunt guards — rewired in batch 68 to assert the FIXED
// owner behaviour. Hunted fresh (not batches 63-66): timelineEditor,
// powerhouse, videoLearning, uiV2, reelFinishOptions,
// sampledPanelScoring, typeScale. Batch 68 fixed every ranked item
// at source: screened/withheld sensitive+guarantee+clearance+
// injection text (NFKC/invisible/separator-normalised, no echo),
// deep-frozen tables, fail-closed no-throw corrupt handling, bounded
// inputs. These guards stay stricter defence-in-depth (they block
// inputs the owners now also withhold) and their intact checks now
// assert the frozen tables. Dry, providerCalls 0, publishes false,
// licence verbatim, approval gate untouched. Options NAMES ONLY.
import {
  EXPORT_PRESETS, exportPreset, hookVariants, totalDurationSec,
  sceneStartsSec, splitTextAtFraction, captionWindowSec,
} from './timelineEditor';
import {
  CREATIVE_ARCHETYPES, historyFromRuns, noveltyScore,
  parseInstructions,
} from './powerhouse';
import {
  LEARNED_PATTERN_KEYS, buildLearnedStylePromptBlock,
  buildVideoAnalysisPrompt, isLearnedEditingStyle,
  parseVideoAnalysis,
} from './videoLearning';
import {
  CREATE_STEPS, MOBILE_TABS, PLAIN_COPY, SHORTCUTS,
  checkBeforeGenerate, nextQueueIndex, stateCopy,
} from './uiV2';
import {
  CAPTION_A11Y, CLIFF_WEIGHTS, PLATFORM_PRESETS,
  auditCaptionAccessibility, auditCommentEnding, compareVersions,
  planPlatformExports, predictRetentionCliffs,
} from './reelFinishOptions';
import {
  formatAuthoredVsSampledReport, runSampledPanel,
} from './sampledPanelScoring';
import {
  TYPE_SCALE_PRESETS, deriveTypeScale, suggestTypeScalePreset,
  typeScaleSize,
} from './typeScale';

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
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted)\b/i;
// Batch 68: guard screening matches the owners — NFKC fold,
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
  // Batch 68: a phone-shaped slug blocks in the guard itself now
  // that the owner withholds it (no echo left for outGate to catch).
  && !sensitiveHit(v) && !GUARANTEE.test(folded(v))
  && !CLEARANCE.test(folded(v));

// 1. timelineEditor — WORST: phone hook templated verbatim.
const exportPresetsIntact = (): boolean =>
  Object.isFrozen(EXPORT_PRESETS)
  && EXPORT_PRESETS.every((preset) => Object.isFrozen(preset))
  && EXPORT_PRESETS.length === 3
  && EXPORT_PRESETS[0].id === 'vertical_9_16'
  && EXPORT_PRESETS[0].width === 1080 && EXPORT_PRESETS[0].height === 1920
  && EXPORT_PRESETS[1].id === 'square_1_1'
  && EXPORT_PRESETS[2].id === 'landscape_16_9'
  && EXPORT_PRESETS[2].width === 1920;
export function strictHookVariants(params: unknown): StrictResult<{
  variants: ReturnType<typeof hookVariants>;
}> {
  if (!isRec(params) || !textGate(params.hook, 200)
    || !optText(params.title, 200) || !optText(params.topic, 200)) {
    return block(['hook variants corrupt/sensitive/guarantee — owner now withholds such hooks, guard blocks first']);
  }
  const variants = tryOwner(() => hookVariants(params as never));
  if (!variants || !outGate(variants, 20_000)
    || variants.some((v) => GUARANTEE.test(v.text))) {
    return block(['hook variants failed/sensitive — withheld']);
  }
  return pass({ variants }, ['template variants only — creator picks, approval resets']);
}
export function strictTimelineTotals(params: unknown): StrictResult<{
  totalSec: number; startsSec: number[];
}> {
  const scenes = isRec(params) ? params.scenes : null;
  if (!Array.isArray(scenes) || scenes.length < 1 || scenes.length > 200
    || scenes.some((s) => !isRec(s) || !finiteIn(s.durationSec, 0.1, 600))) {
    return block(['timeline scenes corrupt/NaN/Infinity/unbounded — owner now reads unmeasured, guard blocks first']);
  }
  const totalSec = tryOwner(() => totalDurationSec(scenes as never));
  const startsSec = tryOwner(() => sceneStartsSec(scenes as never));
  if (totalSec === null || startsSec === null
    || !Number.isFinite(totalSec) || totalSec > 3600) {
    return block(['timeline totals unmeasured — withheld']);
  }
  return pass({ totalSec, startsSec });
}
export function strictSplitCaptionWindow(params: unknown): StrictResult<{
  parts: [string, string];
  window: ReturnType<typeof captionWindowSec>;
}> {
  const scene = isRec(params) ? params.scene : null;
  if (!isRec(params) || !textGate(params.text, 2000)
    || !finiteIn(params.fraction, 0.01, 0.99)
    || !isRec(scene) || !finiteIn(scene.durationSec, 0.1, 600)
    || (scene.captionOffsetSec !== undefined
      && !finiteIn(scene.captionOffsetSec, 0, 600))
    || (scene.captionDurationSec !== undefined
      && !finiteIn(scene.captionDurationSec, 0.1, 600))) {
    return block(['split/caption window corrupt/NaN/Infinity/sensitive — owner now withholds, guard blocks first']);
  }
  const parts = tryOwner(() => splitTextAtFraction(
    params.text as string, params.fraction as number));
  const window = tryOwner(() => captionWindowSec(scene as never));
  if (!parts || !window || !outGate({ parts, window }, 20_000)) {
    return block(['split/caption window failed — withheld']);
  }
  return pass({ parts, window });
}
export function strictExportPreset(params: unknown): StrictResult<{
  preset: ReturnType<typeof exportPreset>;
}> {
  if (!isRec(params) || !exportPresetsIntact()
    || !['vertical_9_16', 'square_1_1', 'landscape_16_9']
      .includes(params.id as string)) {
    return block(['export preset unknown/mutated — owner now refuses unknown ids and EXPORT_PRESETS is deep-frozen']);
  }
  const preset = exportPreset(params.id as string);
  if (!preset) return block(['export preset refused by owner — withheld']);
  return pass({ preset: { ...preset } },
    ['preset copy only — export still approval-gated']);
}

// 2. powerhouse — phone instructions/history echoed, mutable.
const archetypesIntact = (): boolean =>
  Object.isFrozen(CREATIVE_ARCHETYPES)
  && CREATIVE_ARCHETYPES.every((a) => Object.isFrozen(a))
  && CREATIVE_ARCHETYPES.length === 12
  && CREATIVE_ARCHETYPES[0].id === 'story'
  && CREATIVE_ARCHETYPES.every((a) => typeof a.hook === 'function'
    && finiteIn(a.pacingMultiplier, 0.1, 5));
export function strictParseInstructions(params: unknown): StrictResult<{
  result: ReturnType<typeof parseInstructions>;
}> {
  if (!isRec(params) || !archetypesIntact()
    || (params.raw !== undefined && params.raw !== null
      && !textGate(params.raw, 2000))) {
    return block(['instructions corrupt/sensitive/guarantee/mutated-archetypes — owner now withholds such instructions, archetypes deep-frozen']);
  }
  const result = tryOwner(() => parseInstructions(
    (params.raw ?? null) as string | null));
  if (!result || !outGate(result, 20_000)) {
    return block(['instructions failed/sensitive — withheld']);
  }
  return pass({ result }, ['creative constraint only — honesty/approval gates stay']);
}
const shapeOk = (c: unknown): boolean => isRec(c)
  && textGate(c.niche, 120) && textGate(c.topic, 300)
  && textGate(c.hook, 300) && textGate(c.archetype, 80)
  && textGate(c.formatId, 80) && textGate(c.structure, 300)
  && finiteIn(c.pacingSecondsPerScene, 0.1, 60)
  && textGate(c.visualGrammar, 300) && textGate(c.captionStyle, 300)
  && textGate(c.musicDirection, 300);
export function strictPowerhouseHistory(params: unknown): StrictResult<{
  history: ReturnType<typeof historyFromRuns>;
}> {
  const runs = isRec(params) ? params.runs : null;
  const runOk = (r: unknown): boolean => isRec(r)
    && optText(r.title, 300) && optText(r.hook, 300)
    && optText(r.niche, 120) && optText(r.recommendedFormat, 80)
    && optText(r.karaokeStyle, 300) && optText(r.audioTrackNote, 300)
    && (r.targetPacingSec === undefined
      || finiteIn(r.targetPacingSec, 0.1, 60))
    && (r.powerhouse === undefined || (isRec(r.powerhouse)
      && optText(r.powerhouse.archetype, 80)
      && optText(r.powerhouse.archetypeName, 120)
      && optText(r.powerhouse.structure, 300)
      && optText(r.powerhouse.visualGrammar, 300)));
  if (!Array.isArray(runs) || runs.length > 30
    || runs.some((r) => !runOk(r))) {
    return block(['powerhouse history corrupt/sensitive/guarantee/unbounded — owner now drops such runs, guard blocks first']);
  }
  const history = tryOwner(() => historyFromRuns(runs as never));
  if (!history || !outGate(history, 100_000)) {
    return block(['powerhouse history failed/sensitive — withheld']);
  }
  return pass({ history }, ['diversity memory only — not an engagement claim']);
}
export function strictNoveltyScore(params: unknown): StrictResult<{
  score: number;
}> {
  const history = isRec(params) ? params.history : null;
  if (!isRec(params) || !shapeOk(params.candidate)
    || !Array.isArray(history) || history.length > 30
    || history.some((h) => !shapeOk(h)
      || !isRec(h) || !slug(h.fingerprint, 40))) {
    return block(['novelty input corrupt/forged/sensitive — owner now reads NaN unmeasured, guard blocks first']);
  }
  const score = tryOwner(() => noveltyScore(
    params.candidate as never, history as never));
  if (score === null || !finiteIn(score, 0, 100)) {
    return block(['novelty unmeasured — no score quoted']);
  }
  return pass({ score }, ['internal diversity score only — not engagement']);
}

// 3. videoLearning — prompt quotes label, forged style throws.
const patternKeysIntact = (): boolean =>
  Object.isFrozen(LEARNED_PATTERN_KEYS)
  && LEARNED_PATTERN_KEYS.length === 13
  && LEARNED_PATTERN_KEYS[0] === 'avgShotLengthSec'
  && LEARNED_PATTERN_KEYS[12] === 'replicate';
const styleTextOk = (s: unknown): boolean => {
  if (!isLearnedEditingStyle(s)) return false;
  const rec = s as unknown as Record<string, unknown>;
  const p = rec.patterns as Record<string, unknown>;
  const list = (v: unknown): boolean => Array.isArray(v) && v.length <= 50
    && v.every((x) => optText(x, 500));
  return slug(rec.id, 120) && textGate(rec.sourceLabel, 200)
    && optText(rec.sourceUrl, 500) && textGate(rec.model, 120)
    && finiteIn(p.avgShotLengthSec, 0.01, 3600)
    && finiteIn(p.cutsPerMinute, 0, 10000)
    && list(p.transitions) && list(p.effects) && list(p.structure)
    && list(p.strengths) && list(p.replicate)
    && optText(p.captionStyle, 500) && optText(p.captionAnimation, 500)
    && optText(p.colorLook, 500) && optText(p.hookStyle, 500);
};
export function strictVideoAnalysisPrompt(params: unknown): StrictResult<{
  prompt: string;
}> {
  if (!isRec(params) || !patternKeysIntact()
    || !textGate(params.sourceLabel, 200)) {
    return block(['analysis prompt label corrupt/sensitive/guarantee/mutated-keys — owner now withholds such labels, pattern keys frozen']);
  }
  const prompt = buildVideoAnalysisPrompt(params.sourceLabel as string);
  if (!outGate(prompt, 50_000)) return block(['analysis prompt withheld']);
  return pass({ prompt }, ['prompt only — no provider call by guard']);
}
export function strictLearnedStyleBlock(params: unknown): StrictResult<{
  blockText: string;
}> {
  if (!isRec(params) || !styleTextOk(params.style)) {
    return block(['learned style corrupt/forged/sensitive/guarantee/unbounded — owner now withholds forged styles, guard blocks first']);
  }
  const blockText = tryOwner(() => buildLearnedStylePromptBlock(
    params.style as never));
  if (!blockText || !outGate(blockText, 50_000)
    || GUARANTEE.test(blockText)) {
    return block(['learned style block withheld']);
  }
  return pass({ blockText },
    ['editing craft only — source licence unknown, never cleared']);
}
export function strictParseVideoAnalysis(params: unknown): StrictResult<{
  style: ReturnType<typeof parseVideoAnalysis>;
}> {
  const meta = isRec(params) && isRec(params.meta) ? params.meta : {};
  if (!isRec(params) || typeof params.text !== 'string'
    || params.text.length < 2 || params.text.length > 50_000
    || INVISIBLE.test(params.text) || sensitiveHit(params.text)
    || GUARANTEE.test(params.text) || CLEARANCE.test(params.text)
    || INJECTION.test(params.text)
    || !optText(meta.sourceLabel, 200) || !optText(meta.sourceUrl, 500)
    || !optText(meta.model, 120)) {
    return block(['video analysis corrupt/sensitive/guarantee/unbounded — owner parse now bounded/screened, guard blocks first']);
  }
  const style = tryOwner(() => parseVideoAnalysis(
    params.text as string, meta as never));
  if (!style || !styleTextOk(style) || !outGate(style, 100_000)) {
    return block(['video analysis unusable/sensitive — withheld']);
  }
  return pass({ style }, ['learned style only — approval gate on']);
}

// 4. uiV2 — mutable tables, phone topic ok, undefined copy.
const uiTablesIntact = (): boolean =>
  Object.isFrozen(SHORTCUTS) && SHORTCUTS.every((x) => Object.isFrozen(x))
  && Object.isFrozen(MOBILE_TABS) && MOBILE_TABS.every((x) => Object.isFrozen(x))
  && Object.isFrozen(PLAIN_COPY) && Object.isFrozen(CREATE_STEPS)
  && SHORTCUTS.length === 6 && SHORTCUTS[0].keys === 'Ctrl/⌘ K'
  && MOBILE_TABS.length === 4 && MOBILE_TABS[0].id === 'overview'
  && typeof PLAIN_COPY.voice === 'string' && PLAIN_COPY.voice.length > 0
  && CREATE_STEPS.length === 3;
export function strictCheckBeforeGenerate(params: unknown): StrictResult<{
  rows: ReturnType<typeof checkBeforeGenerate>;
}> {
  if (!isRec(params) || !uiTablesIntact()
    || !textGate(params.topic, 300)
    || typeof params.themeConfirmed !== 'boolean'
    || typeof params.systemPaused !== 'boolean'
    || !textGate(params.generateHint, 500)) {
    return block(['check-before-generate corrupt/sensitive/guarantee/mutated-tables — owner now withholds phone topics and UI tables are deep-frozen']);
  }
  const rows = tryOwner(() => checkBeforeGenerate(params as never));
  if (!rows || !outGate(rows, 20_000)) {
    return block(['check rows failed/sensitive — withheld']);
  }
  return pass({ rows }, ['check rows only — draft waits for approval']);
}
export function strictStateCopy(params: unknown): StrictResult<{
  copy: ReturnType<typeof stateCopy>;
}> {
  if (!isRec(params) || !uiTablesIntact()
    || !['empty', 'filtered', 'error', 'loading', 'no-permission',
      'offline', 'blocked'].includes(params.kind as string)
    || (params.subject !== undefined && !textGate(params.subject, 80))) {
    return block(['state copy corrupt/forged-kind/sensitive-subject — owner now returns honest unknown-state copy, guard blocks first']);
  }
  const copy = tryOwner(() => stateCopy(params.kind as never,
    (params.subject ?? 'drafts') as string));
  if (!copy || !outGate(copy, 10_000)) return block(['state copy withheld']);
  return pass({ copy });
}
export function strictQueueIndex(params: unknown): StrictResult<{
  index: number;
}> {
  if (!isRec(params) || !intIn(params.count, 1, 10000)
    || !intIn(params.current, 0, (params.count as number) - 1)
    || (params.key !== 'j' && params.key !== 'k'
      && params.key !== 'J' && params.key !== 'K')) {
    return block(['queue index corrupt/NaN/Infinity/out-of-range — owner now clamps bounded, guard blocks first']);
  }
  const index = nextQueueIndex(params.current as number,
    params.key as string, params.count as number);
  if (!intIn(index, 0, (params.count as number) - 1)) {
    return block(['queue index unmeasured']);
  }
  return pass({ index });
}

// 5. reelFinishOptions — mutable tables, forged diff/exports.
const finishTablesIntact = (): boolean =>
  Object.isFrozen(CLIFF_WEIGHTS) && Object.isFrozen(CAPTION_A11Y)
  && Object.isFrozen(PLATFORM_PRESETS)
  && Object.values(PLATFORM_PRESETS).every(
    (preset) => Object.isFrozen(preset) && Object.isFrozen(preset.insets)
      && Object.isFrozen(preset.recutChecklist))
  && CLIFF_WEIGHTS.secondsSinceDevice === 0.35
  && CAPTION_A11Y.failCps === 20
  && PLATFORM_PRESETS.instagram_reels.width === 1080
  && PLATFORM_PRESETS.tiktok.captionCenterYFrac === 0.58
  && PLATFORM_PRESETS.youtube_shorts.height === 1920;
export function strictCompareVersions(params: unknown): StrictResult<{
  diff: ReturnType<typeof compareVersions>;
}> {
  const sceneOk = (s: unknown): boolean => isRec(s) && slug(s.id, 80)
    && optText(s.spokenLine, 2000) && optText(s.captionText, 2000)
    && optText(s.visualDescription, 2000)
    && (s.durationSec === undefined || finiteIn(s.durationSec, 0.1, 600))
    && optText(s.licenceLabel, 500) && optText(s.stakeText, 2000);
  const before = isRec(params) ? params.before : null;
  const after = isRec(params) ? params.after : null;
  const ids = (xs: unknown[]): string[] =>
    xs.map((s) => (s as Record<string, unknown>).id as string);
  if (!Array.isArray(before) || !Array.isArray(after)
    || before.length > 200 || after.length > 200
    || before.some((s) => !sceneOk(s)) || after.some((s) => !sceneOk(s))
    || new Set(ids(before)).size !== before.length
    || new Set(ids(after)).size !== after.length) {
    return block(['version diff corrupt/duplicate/sensitive/guarantee — owner now forces reapproval, guard blocks first']);
  }
  const diff = tryOwner(() => compareVersions(before as never, after as never));
  if (!diff || !outGate(diff, 100_000)) return block(['version diff withheld']);
  return pass({ diff }, ['diff only — material change forces fresh approval']);
}
export function strictRetentionCliffs(params: unknown): StrictResult<{
  result: ReturnType<typeof predictRetentionCliffs>;
}> {
  const beats = isRec(params) ? params.beats : null;
  if (!finishTablesIntact() || !Array.isArray(beats)
    || beats.length < 1 || beats.length > 200
    || beats.some((b) => !isRec(b) || !slug(b.id, 80)
      || !finiteIn(b.startSec, 0, 3600) || !finiteIn(b.endSec, 0, 3600)
      || (b.endSec as number) <= (b.startSec as number)
      || (b.spokenWords !== undefined && !intIn(b.spokenWords, 0, 10000))
      || ['hasRetentionDevice', 'deliversPayoff', 'isSetupOnly']
        .some((k) => b[k] !== undefined && typeof b[k] !== 'boolean'))) {
    return block(['retention beats corrupt/NaN/Infinity/mutated-weights — owner weights frozen and corrupt beats read unmeasured-cliff']);
  }
  const result = tryOwner(() => predictRetentionCliffs(beats as never));
  if (!result || !outGate(result, 100_000)) return block(['cliff read withheld']);
  return pass({ result }, ['heuristic only — not measured retention']);
}
export function strictCaptionA11y(params: unknown): StrictResult<{
  result: ReturnType<typeof auditCaptionAccessibility>;
}> {
  const cues = isRec(params) ? params.cues : null;
  const hex = (v: unknown): boolean => v === undefined
    || (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v));
  if (!finishTablesIntact() || !Array.isArray(cues)
    || cues.length < 1 || cues.length > 500
    || cues.some((c) => !isRec(c) || !slug(c.id, 80)
      || !finiteIn(c.startSec, 0, 3600) || !finiteIn(c.endSec, 0, 3600)
      || (c.endSec as number) <= (c.startSec as number)
      || !textGate(c.text, 500) || !hex(c.textHex) || !hex(c.backgroundHex)
      || (c.largeText !== undefined && typeof c.largeText !== 'boolean'))) {
    return block(['caption cues corrupt/NaN/Infinity/sensitive/mutated-thresholds — owner now fails corrupt cues with NaN chars/s, thresholds frozen']);
  }
  const result = tryOwner(() => auditCaptionAccessibility(cues as never));
  if (!result || !outGate(result, 200_000)) return block(['caption audit withheld']);
  return pass({ result }, ['dry audit only — not a WCAG claim']);
}
export function strictPlatformExports(params: unknown): StrictResult<{
  result: ReturnType<typeof planPlatformExports>;
}> {
  if (!isRec(params) || !finishTablesIntact()
    || !slug(params.slug, 80)
    || !Array.isArray(params.platforms) || params.platforms.length < 1
    || params.platforms.length > 3
    || params.platforms.some((p) => !['instagram_reels', 'tiktok',
      'youtube_shorts'].includes(p as string))
    || new Set(params.platforms).size !== params.platforms.length
    || typeof params.licenceLedgerComplete !== 'boolean'
    || typeof params.approved !== 'boolean') {
    return block(['platform exports corrupt/forged/sensitive-slug/mutated-presets — owner now blocks forged input and withholds phone slugs, presets deep-frozen']);
  }
  const result = tryOwner(() => planPlatformExports(params as never));
  if (!result || !outGate(result, 100_000)) return block(['export plan withheld']);
  return pass({
    result: {
      ...result,
      exports: result.exports.map((e) => ({
        ...e, preset: JSON.parse(JSON.stringify(e.preset)) as typeof e.preset,
      })),
    },
  }, ['export plan only — approval + licence ledger gate shipping']);
}
export function strictEndingAudit(params: unknown): StrictResult<{
  result: ReturnType<typeof auditCommentEnding>;
}> {
  if (!isRec(params) || !textGate(params.endingLine, 500)
    || !optText(params.topicNoun, 120)) {
    return block(['ending line corrupt/sensitive/guarantee — unmeasured, never echoed']);
  }
  const result = tryOwner(() => auditCommentEnding(params as never));
  if (!result || !outGate(result, 20_000)) return block(['ending audit withheld']);
  return pass({ result }, ['heuristic only — not a comment-rate claim']);
}

// 6. sampledPanelScoring — format throws on forged report.
export function strictSampledPanel(params: unknown): StrictResult<{
  report: ReturnType<typeof runSampledPanel>;
}> {
  const specs = isRec(params) ? params.specs : null;
  if (!isRec(params) || !Array.isArray(params.runs)
    || params.runs.length !== 0
    || !Array.isArray(specs) || specs.length < 1 || specs.length > 8
    || specs.some((s) => !isRec(s) || !slug(s.cellId, 60)
      || !optText(s.niche, 120) || !optText(s.format, 120))
    || new Set(specs.map((s) => (s as Record<string, unknown>).cellId)).size
      !== specs.length) {
    return block(['sampled panel corrupt/forged/duplicate — guard samples empty runs only; forged run records stay unmeasured']);
  }
  const report = tryOwner(() => runSampledPanel([], specs as never));
  if (!report || report.isLive !== false || !outGate(report, 500_000)) {
    return block(['sampled panel failed/sensitive — no average quoted']);
  }
  return pass({ report },
    ['SAMPLED DRY PROXY only — never blended, not a live verdict']);
}
export function strictAuthoredVsSampledReport(params: unknown): StrictResult<{
  text: string;
}> {
  const r = isRec(params) ? params.report : null;
  const sideOk = (v: unknown, kind: string): boolean => isRec(v)
    && v.kind === kind && v.isLive === false
    && Array.isArray(v.cells) && v.cells.length <= 16
    && isRec(v.stats)
    && (v.stats.average === null || finiteIn(v.stats.average, 0, 10))
    && intIn(v.stats.completeCells, 0, 16);
  if (!isRec(r) || !textGate(r.disclosure, 2000)
    || !sideOk(r.authored, 'dry_proxy')
    || !sideOk(r.sampled, 'sampled_dry_proxy')) {
    return block(['authored-vs-sampled report corrupt/forged — owner format now withholds forged reports, guard blocks first']);
  }
  const text = tryOwner(() => formatAuthoredVsSampledReport(r as never));
  if (!text || !outGate(text, 1_000_000)) {
    return block(['authored-vs-sampled report withheld — no average quoted']);
  }
  return pass({ text }, ['dry proxies side by side — never blended']);
}

// 7. typeScale — hardened/frozen; pin measured-only reads.
export function strictTypeScale(params: unknown): StrictResult<{
  result: ReturnType<typeof deriveTypeScale>;
}> {
  if (!isRec(params) || !Object.isFrozen(TYPE_SCALE_PRESETS)
    || !finiteIn(params.basePx, 8, 200)
    || (params.preset !== undefined
      && !['minor_third', 'major_third', 'perfect_fourth', 'silver',
        'perfect_fifth', 'golden'].includes(params.preset as string))
    || (params.ratio !== undefined && !finiteIn(params.ratio, 1.05, 2))
    || (params.safeWidthPx !== undefined
      && !finiteIn(params.safeWidthPx, 100, 7680))
    || !optText(params.titleText, 200)) {
    return block(['type scale corrupt/NaN/Infinity/sensitive — owner NaN sizes stay measured:false; guard quotes measured scales only']);
  }
  const result = tryOwner(() => deriveTypeScale(params as never));
  if (!result || result.measured !== true
    || Object.values(result.sizes).some((v) => !Number.isFinite(v))
    || !outGate(result, 20_000)) {
    return block(['type scale unmeasured — no sizes quoted']);
  }
  return pass({ result: JSON.parse(JSON.stringify(result)) as typeof result });
}
export function strictSuggestTypeScale(params: unknown): StrictResult<{
  result: ReturnType<typeof suggestTypeScalePreset>;
}> {
  if (!isRec(params) || !textGate(params.text, 500)
    || !/\b(luxury|premium|logo|hero|wealth|brand film|high-end|elegan|tech|ui|grid|software|app|saas|gadget|device|editorial|magazine|news|journal|refined|minimal design|publishing|calm|soft|gentle|wellness|sleep|slow|body text|bold|display|poster|headline|loud|punchy)\b/i
      .test(params.text as string)) {
    return block(['type-scale suggestion corrupt/sensitive/no-signal — owner now returns explicit hasSignal:false; guard requires a real signal']);
  }
  const result = suggestTypeScalePreset(params.text as string);
  if (!result.hasSignal || !outGate(result, 10_000)) {
    return block(['suggestion no-signal — owner withholds, guard quotes nothing']);
  }
  return pass({ result }, ['suggestion only — creator can override']);
}
export function strictTypeScaleSize(params: unknown): StrictResult<{
  sizePx: number;
}> {
  if (!isRec(params) || !finiteIn(params.basePx, 1, 1000)
    || !finiteIn(params.ratio, 1.05, 2)
    || !intIn(params.level, -2, 6)) {
    return block(['type-scale size corrupt/NaN/Infinity/out-of-range — unmeasured, never quoted']);
  }
  const sizePx = typeScaleSize(params.basePx as number,
    params.ratio as number, params.level as number);
  if (!Number.isFinite(sizePx)) return block(['type-scale size unmeasured']);
  return pass({ sizePx });
}

export const BATCH67_OWNER_FIXES: string[] = [
  '1. timelineEditor: screen hook/title/topic in hookVariants (today a phone/guarantee hook is templated verbatim into variants), freeze EXPORT_PRESETS and refuse unknown preset ids instead of silently defaulting, and fail closed instead of throwing in totalDurationSec/sceneStartsSec/splitTextAtFraction/captionWindowSec on NaN/Infinity durations.',
  '2. powerhouse: screen/bound parseInstructions and historyFromRuns (today phone/guarantee instructions echo raw and a phone hook enters diversity memory verbatim), validate candidate/history in noveltyScore/assessRepetition instead of throwing on forged shapes, and freeze CREATIVE_ARCHETYPES.',
  '3. videoLearning: screen the source label in buildVideoAnalysisPrompt (today a phone label is quoted into the prompt), validate/screen learned styles in buildLearnedStylePromptBlock/parseVideoAnalysis/isLearnedEditingStyle (today forged styles throw and guarantee pattern text would quote), bound analysis text, and freeze LEARNED_PATTERN_KEYS.',
  '4. uiV2: freeze SHORTCUTS/MOBILE_TABS/MOBILE_MORE_TABS/PLAIN_COPY/CREATE_STEPS, screen topic/hint in checkBeforeGenerate (today a phone topic reads ok:true and a missing hint renders "undefined"), return honest copy for forged stateCopy kinds without echoing the subject, and bound nextQueueIndex/shortcutAction against NaN/Infinity.',
  '5. reelFinishOptions: freeze CLIFF_WEIGHTS/CAPTION_A11Y/PLATFORM_PRESETS/ENDING_WEIGHTS, validate compareVersions scenes (today forged/duplicate scenes read no-reapproval), bound/screen beats and caption cues (today Infinity chars/s), and validate planPlatformExports slug/platforms/booleans instead of throwing or landing phone digits in filenames.',
  '6. sampledPanelScoring: fail closed in formatAuthoredVsSampledReport on null/forged reports instead of throwing, validate sampled fixture/report shapes before quoting any average, and keep authored/sampled populations unblended with cell counts.',
  '7. typeScale: residual only — presets are frozen and deriveTypeScale already fails closed measured:false; stop suggestTypeScalePreset defaulting on garbage/sensitive text (return an explicit no-signal read) and keep NaN sizes out of any quoted result.',
];

export type Batch67QuotaLane = 'critique' | 'stt';
export interface Batch67QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch67QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch67QuotaLane[], licenceNote: string): Batch67QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH67_HUNT_QUALITY_SPECS: Batch67QualitySpec[] = [
  spec('carousel-horse-pole-rise-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned carousel footage; any stock licence verbatim, never cleared'),
  spec('clock-pendulum-swing-reveal', 'retention/creator material',
    ['stt', 'critique'], 'creator-owned clock footage; any stock licence verbatim, never cleared'),
  spec('loom-shuttle-pass-reveal', 'originality/saveability',
    ['critique'], 'creator-owned loom footage; any stock licence verbatim, never cleared'),
  spec('pottery-wheel-centre-reveal', 'hook/retention',
    ['critique'], 'creator-owned pottery footage; any stock licence verbatim, never cleared'),
];
