// Batch 46 part C — problem hunt guards + new dry quality options.
// Hunted fresh (not in batch44/45, whose seven are being fixed in
// parallel): assBuilder, editingEffects, effectPresets,
// captionRules, framePixelSampling, canvasEffectsRenderer,
// layoutSafeZones. Probes were in-memory/temp only with fake
// numbers; no real ledger/store/data touched, no provider calls.
// Guards only: owners are NOT edited here; BATCH46_OWNER_FIXES
// ranks the source fixes. Dry, fail-closed, providerCalls 0,
// publishes false, licence verbatim never cleared, approval gate
// untouched.
import {
  buildAssSubtitleForRun, captionLayoutForFrame, escapeAssText,
} from '../src/lib/assBuilder';
import {
  CAPTION_ANIMATION_IDS, KEN_BURNS_PRESETS, SCENE_TRANSITIONS,
  assignEditingCraftToScenes, computeKenBurnsTransform,
  computeTransitionState, transformTextForAnimation,
} from '../src/lib/editingEffects';
import {
  EFFECT_PRESETS, presetToRecipe, recipeToPresetState,
} from '../src/lib/effectPresets';
import {
  assessCaptionFragment, guardCaptionRepair, lintCreatorCaption,
  normalizeAndLintCaption,
} from '../src/lib/captionRules';
import {
  PIXEL_TEXT_ZONES, auditPixelGeometry, luminanceStats,
  pixelGridFromRgbBytes,
} from '../src/lib/framePixelSampling';
import {
  arcCaptionChunks, fitCanvasCaptionLines, karaokeHighlightState,
  usableAlignedTimings, wrapCanvasText,
} from '../src/lib/canvasEffectsRenderer';
import {
  COVER_BAND, TEXT_SAFE_INSETS, auditLayoutOverlaps,
  planCardSceneSequencing, safeTextBox, subtractTimeWindows,
} from '../src/lib/layoutSafeZones';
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

// 1. assBuilder — WORST: a phone caption is burned verbatim and,
// via number_count_up, morphed through invented phone-like numbers
// in the ASS events; garbage karaokeStyle/null throws; 1e9 frame
// lays out fontSizePx 1.5e12; U+E0001 tag chars survive escaping.
const KARAOKE_STYLES_OK = ['quiet_11pm', 'minimal', 'hinglish', 'bold_pop'];
function validateAssRun(run: unknown): string[] {
  if (!isRec(run) || !Array.isArray(run.scenes)
    || run.scenes.length === 0 || run.scenes.length > 30) {
    return ['run/scenes missing/empty/over 30 — ASS unmeasured and bounded'];
  }
  if (run.title !== undefined && !cleanText(run.title, 200)) {
    return ['title corrupt/invisible — withheld, never spliced into the header'];
  }
  if (typeof run.title === 'string' && sensitiveHit(run.title)) {
    return ['title carries a sensitive identifier pattern — never burned into ASS'];
  }
  for (const [i, sc] of run.scenes.entries()) {
    if (!isRec(sc) || !cleanText(sc.onScreenCaption, 300)
      || PLACEHOLDER.test(sc.onScreenCaption)) {
      return [`scene ${i + 1} caption missing/corrupt/invisible/placeholder — withheld`];
    }
    if (sensitiveHit(sc.onScreenCaption)
      || (typeof sc.voiceoverLine === 'string' && sensitiveHit(sc.voiceoverLine))) {
      return [`scene ${i + 1} caption/voice carries a sensitive identifier pattern — never burned into ASS events (count-up would morph it through invented numbers)`];
    }
    if (!fin(sc.durationSec) || sc.durationSec < 0.1 || sc.durationSec > 60) {
      return [`scene ${i + 1} duration corrupt/out of 0.1..60 — timing unmeasured`];
    }
    if (sc.captionAnimation !== undefined
      && !(CAPTION_ANIMATION_IDS as readonly string[]).includes(sc.captionAnimation as string)) {
      return [`scene ${i + 1} captionAnimation unknown — garbage never silently rendered`];
    }
  }
  if (run.karaokeStyle !== undefined
    && !KARAOKE_STYLES_OK.includes(run.karaokeStyle as string)) {
    return ['run karaokeStyle unknown — owner would throw on spec.fontSizePx'];
  }
  return [];
}
export function strictAssBuild(params: unknown): StrictResult<{
  ass: string; dialogueCount: number;
}> {
  if (!isRec(params)) return block(['params corrupt — ASS unmeasured, never a throw']);
  const runErr = validateAssRun(params.run);
  if (runErr.length) return block(runErr);
  if (params.karaokeStyle !== undefined
    && !KARAOKE_STYLES_OK.includes(params.karaokeStyle as string)) {
    return block(['karaokeStyle unknown — owner would throw on spec.fontSizePx']);
  }
  if (params.captionAnimationOverride !== undefined
    && !(CAPTION_ANIMATION_IDS as readonly string[]).includes(params.captionAnimationOverride as string)) {
    return block(['captionAnimationOverride unknown — garbage never silently rendered']);
  }
  for (const f of ['playResX', 'playResY'] as const) {
    if (params[f] !== undefined
      && (!Number.isInteger(params[f]) || (params[f] as number) < 16
        || (params[f] as number) > 7680)) {
      return block([`${f} corrupt/outside integer 16..7680 — geometry unmeasured, never a billion-pixel layout`]);
    }
  }
  if (params.wordMarks !== undefined
    && (!Array.isArray(params.wordMarks) || params.wordMarks.length > 2000)) {
    return block(['wordMarks corrupt/over 2000 — karaoke timing bounded']);
  }
  let ass: string;
  try {
    ass = buildAssSubtitleForRun(params as never);
  } catch {
    return block(['owner ASS build failed on supplied run — withheld, never a partial file']);
  }
  if (sensitiveHit(ass) || INVISIBLE.test(ass)) {
    return block(['built ASS carries sensitive/invisible text — withheld whole']);
  }
  const dialogueCount = ass.split('\n').filter((l) => l.startsWith('Dialogue:')).length;
  if (!dialogueCount) return block(['built ASS has no dialogue events — captions unmeasured, not passed']);
  return pass({ ass, dialogueCount },
    ['ASS text only; render/legibility not measured dry, human approves before shipping']);
}
export function strictAssLayout(params: unknown): StrictResult<{
  layout: ReturnType<typeof captionLayoutForFrame>;
}> {
  if (!isRec(params)
    || !Number.isInteger(params.playResX) || !Number.isInteger(params.playResY)
    || (params.playResX as number) < 16 || (params.playResX as number) > 7680
    || (params.playResY as number) < 16 || (params.playResY as number) > 7680
    || !fin(params.baseFontSizePx)
    || params.baseFontSizePx < 8 || params.baseFontSizePx > 200) {
    return block(['frame/font corrupt or out of range — layout unmeasured, never a trillion-px font']);
  }
  if (params.uppercase !== undefined && typeof params.uppercase !== 'boolean') {
    return block(['uppercase must be an exact boolean — "false" never uppercases']);
  }
  if (params.extraMargin !== undefined && typeof params.extraMargin !== 'boolean') {
    return block(['extraMargin must be an exact boolean']);
  }
  if (params.captionMode !== undefined
    && !['standard', 'rapid_list'].includes(params.captionMode as string)) {
    return block(['captionMode unknown — garbage never silently standard']);
  }
  const layout = captionLayoutForFrame(params as never);
  if (!Object.values(layout).every((v) => typeof v !== 'number' || Number.isFinite(v))) {
    return block(['layout geometry non-finite — withheld']);
  }
  return pass({ layout });
}
export function strictEscapeAssText(text: unknown): StrictResult<{ text: string }> {
  if (!cleanText(text, 500) || PLACEHOLDER.test(text) || sensitiveHit(text)) {
    return block(['text corrupt/invisible (incl. tag chars)/placeholder/sensitive — never escaped into an ASS line']);
  }
  return pass({ text: escapeAssText(text) });
}

// 2. editingEffects — number_count_up invents figures (rent 5000
// shows 750 at progress 0; a phone morphs through fake numbers);
// NaN progress/elapsed yield NaN scale/alphas; unknown preset/
// transition silently default; assign passes garbage animation,
// negative punch-ins, empty cycles; SCENE_TRANSITIONS mutable.
const TRANSITIONS_SNAPSHOT = JSON.stringify(SCENE_TRANSITIONS);
function editingTablesIntact(): boolean {
  return JSON.stringify(SCENE_TRANSITIONS) === TRANSITIONS_SNAPSHOT;
}
export function strictEditingTransform(params: unknown): StrictResult<{
  result: ReturnType<typeof transformTextForAnimation>;
}> {
  if (!isRec(params)
    || !(CAPTION_ANIMATION_IDS as readonly string[]).includes(params.animation as string)) {
    return block(['animation unknown — garbage never silently rendered as plain text']);
  }
  if (!cleanText(params.text, 300) || PLACEHOLDER.test(params.text)
    || sensitiveHit(params.text)) {
    return block(['text corrupt/invisible/placeholder/sensitive — withheld']);
  }
  if (!fin(params.sceneProgress) || params.sceneProgress < 0 || params.sceneProgress > 1) {
    return block(['sceneProgress corrupt/outside 0..1 — reveal unmeasured']);
  }
  if (params.animation === 'number_count_up' && figures(params.text).length) {
    return block(['number_count_up would display invented intermediate figures not in the supplied text — figure honesty blocks it; show the supplied figure verbatim']);
  }
  const result = transformTextForAnimation(params as never);
  if (!fin(result.revealRatio) || sensitiveHit(result.displayText)
    || INVISIBLE.test(result.displayText)) {
    return block(['transform output corrupt/sensitive — withheld']);
  }
  return pass({ result });
}
export function strictKenBurns(params: unknown): StrictResult<{
  transform: ReturnType<typeof computeKenBurnsTransform>;
}> {
  if (!isRec(params) || !fin(params.sceneProgress)
    || params.sceneProgress < 0 || params.sceneProgress > 1
    || !fin(params.sceneElapsedSec) || params.sceneElapsedSec < 0
    || params.sceneElapsedSec > 600) {
    return block(['progress/elapsed corrupt — transform unmeasured, never NaN scale']);
  }
  if (params.preset !== undefined
    && !(KEN_BURNS_PRESETS as readonly string[]).includes(params.preset as string)) {
    return block(['preset unknown — garbage never silently zoom_in_center']);
  }
  if (params.punchInAtSec !== undefined && params.punchInAtSec !== null
    && (!fin(params.punchInAtSec) || params.punchInAtSec < 0)) {
    return block(['punchInAtSec corrupt — punch timing unmeasured']);
  }
  const transform = computeKenBurnsTransform(params as never);
  if (![transform.scale, transform.offsetXFrac, transform.offsetYFrac].every(fin)
    || transform.scale < 1 || transform.scale > 1.5) {
    return block(['transform out of range — withheld']);
  }
  return pass({ transform });
}
export function strictTransitionState(
  type: unknown, sceneElapsedSec: unknown,
): StrictResult<{ state: ReturnType<typeof computeTransitionState> }> {
  if (!editingTablesIntact()) {
    return block(['SCENE_TRANSITIONS differ from canonical — mutated durations never re-time a transition']);
  }
  if (!(SCENE_TRANSITIONS as ReadonlyArray<{ id: string }>).some((s) => s.id === type)) {
    return block(['transition type unknown — garbage never silently crossfade']);
  }
  if (!fin(sceneElapsedSec) || sceneElapsedSec < 0 || sceneElapsedSec > 600) {
    return block(['sceneElapsedSec corrupt — blend unmeasured, never NaN alphas']);
  }
  const state = computeTransitionState(type as never, sceneElapsedSec);
  if (![state.progress, state.outgoingAlpha, state.incomingAlpha].every(fin)) {
    return block(['transition state non-finite — withheld']);
  }
  return pass({ state });
}
export function strictAssignEditingCraft(params: unknown): StrictResult<{
  scenes: ReturnType<typeof assignEditingCraftToScenes>;
}> {
  if (!isRec(params) || !Array.isArray(params.scenes)
    || params.scenes.length === 0 || params.scenes.length > 30) {
    return block(['scenes missing/empty/over 30 — craft assignment bounded']);
  }
  if (!KARAOKE_STYLES_OK.includes(params.karaokeStyle as string)) {
    return block(['karaokeStyle unknown — garbage never silently bold_pop']);
  }
  if (params.captionAnimationOverride !== undefined
    && !(CAPTION_ANIMATION_IDS as readonly string[]).includes(params.captionAnimationOverride as string)) {
    return block(['captionAnimationOverride unknown — garbage never assigned to scenes']);
  }
  if (params.preferredTransition !== undefined
    && !(SCENE_TRANSITIONS as ReadonlyArray<{ id: string }>)
      .some((s) => s.id === params.preferredTransition)) {
    return block(['preferredTransition unknown — garbage never assigned']);
  }
  if (params.midPointInterrupts !== undefined
    && typeof params.midPointInterrupts !== 'boolean') {
    return block(['midPointInterrupts must be an exact boolean — "false" never punches in']);
  }
  for (const [i, sc] of params.scenes.entries()) {
    if (!isRec(sc) || !cleanText(sc.onScreenCaption, 300)
      || sensitiveHit(sc.onScreenCaption) || PLACEHOLDER.test(sc.onScreenCaption)
      || !fin(sc.durationSec) || sc.durationSec < 0.5 || sc.durationSec > 60) {
      return block([`scene ${i + 1} caption/duration corrupt — assignment withheld, never a negative punch-in`]);
    }
    if (sc.captionAnimation !== undefined
      && !(CAPTION_ANIMATION_IDS as readonly string[]).includes(sc.captionAnimation as string)) {
      return block([`scene ${i + 1} captionAnimation unknown — garbage never kept`]);
    }
    if (sc.punchInAtSec !== undefined && sc.punchInAtSec !== null
      && (!fin(sc.punchInAtSec) || sc.punchInAtSec < 0
        || sc.punchInAtSec > (sc.durationSec as number))) {
      return block([`scene ${i + 1} punchInAtSec outside its scene — withheld`]);
    }
  }
  if (params.recipe !== undefined) {
    const r = params.recipe as Record<string, unknown>;
    const edit = isRec(r) && isRec(r.edit) ? r.edit : null;
    const caption = isRec(r) && isRec(r.caption) ? r.caption : null;
    if (!edit || !caption
      || !Array.isArray(edit.transitionSet) || edit.transitionSet.length === 0
      || edit.transitionSet.some((t) => !(SCENE_TRANSITIONS as ReadonlyArray<{ id: string }>).some((s) => s.id === t))
      || !Array.isArray(edit.kenBurns) || edit.kenBurns.length === 0
      || edit.kenBurns.some((k) => !(KEN_BURNS_PRESETS as readonly string[]).includes(k as string))
      || typeof edit.punchIns !== 'boolean'
      || !(CAPTION_ANIMATION_IDS as readonly string[]).includes(caption.style as string)) {
      return block(['recipe corrupt/empty-cycle/garbage — empty cycles assign undefined craft today; withheld']);
    }
  }
  const scenes = assignEditingCraftToScenes(params as never);
  if (scenes.some((s) => !(CAPTION_ANIMATION_IDS as readonly string[]).includes(s.captionAnimation as string)
    || (s.punchInAtSec !== null && s.punchInAtSec !== undefined
      && (!fin(s.punchInAtSec) || s.punchInAtSec < 0)))) {
    return block(['assigned craft corrupt — withheld']);
  }
  return pass({ scenes });
}

// 3. effectPresets — presetToRecipe accepts params for a different
// technique and garbage values (negative speed/duration, onBeat
// "false") as a manual recipe; EFFECT_PRESETS mutable (mutating a
// preset redefines every match); key order defeats exact match;
// null throws.
const PRESETS_SNAPSHOT = JSON.stringify(EFFECT_PRESETS);
function validateTechniqueParams(techniqueId: unknown, p: unknown): string[] {
  if (!isRec(p)) return ['params corrupt — recipe unmeasured'];
  const bad = (m: string) => [`${String(techniqueId)} params ${m} — garbage never becomes a manual recipe`];
  switch (techniqueId) {
    case 'zoom_keyframes':
      if (!fin(p.fromScale) || p.fromScale < 0.8 || p.fromScale > 2
        || !fin(p.toScale) || p.toScale < 0.8 || p.toScale > 2
        || !['linear', 'ease_in', 'ease_out', 'ease_in_out'].includes(p.easing as string)
        || !['centre', 'subject'].includes(p.anchor as string)) return bad('scale/easing/anchor corrupt');
      return [];
    case 'caption_style':
      if (!['karaoke_word', 'line_by_line', 'static'].includes(p.style as string)
        || !Number.isInteger(p.wordsPerLine) || (p.wordsPerLine as number) < 1
        || (p.wordsPerLine as number) > 12
        || !['bottom_safe', 'centre'].includes(p.position as string)
        || !['indigo', 'white'].includes(p.highlightColour as string)) return bad('style/words/position/colour corrupt');
      return [];
    case 'transition':
      if (!['cut', 'crossfade', 'whip', 'zoom_through'].includes(p.kind as string)
        || !fin(p.durationMs) || p.durationMs < 0 || p.durationMs > 2000
        || typeof p.onBeat !== 'boolean'
        || (p.kind === 'cut' && p.durationMs !== 0)) return bad('kind/duration/onBeat corrupt (onBeat exact boolean, cut is 0ms)');
      return [];
    case 'speed_ramp':
      if (!fin(p.startSpeed) || p.startSpeed < 0.25 || p.startSpeed > 4
        || !fin(p.endSpeed) || p.endSpeed < 0.25 || p.endSpeed > 4
        || !['start', 'middle', 'end'].includes(p.rampAt as string)) return bad('speed/rampAt corrupt');
      return [];
    default:
      return ['techniqueId unknown — garbage never becomes a recipe step'];
  }
}
export function strictPresetToRecipe(preset: unknown, params: unknown): StrictResult<{
  step: ReturnType<typeof presetToRecipe>;
}> {
  if (JSON.stringify(EFFECT_PRESETS) !== PRESETS_SNAPSHOT) {
    return block(['EFFECT_PRESETS differ from canonical — mutated presets never redefine a recipe']);
  }
  if (!isRec(preset) || !isRec(preset.step)
    || !EFFECT_PRESETS.some((p) => p.id === preset.id
      && p.step.techniqueId === (preset.step as Record<string, unknown>).techniqueId)) {
    return block(['preset unknown/forged — only canonical presets become recipes']);
  }
  const err = validateTechniqueParams(
    (preset.step as Record<string, unknown>).techniqueId, params);
  if (err.length) return block(err);
  return pass({ step: presetToRecipe(preset as never, params as never) });
}
export function strictRecipeToPresetState(step: unknown): StrictResult<{
  state: ReturnType<typeof recipeToPresetState>;
}> {
  if (JSON.stringify(EFFECT_PRESETS) !== PRESETS_SNAPSHOT) {
    return block(['EFFECT_PRESETS differ from canonical — mutated presets never match']);
  }
  if (!isRec(step)) return block(['step corrupt — preset state unmeasured, never a throw']);
  const err = validateTechniqueParams(step.techniqueId, step.params);
  if (err.length) return block(err);
  if (step.source !== undefined && !['manual', 'code'].includes(step.source as string)) {
    return block(['source unknown — provenance never invented']);
  }
  // Order-insensitive exact match (owner JSON.stringify is key-order
  // sensitive); recompute the preset id here, trust nothing supplied.
  const canonical = (v: unknown): string => isRec(v)
    ? `{${Object.keys(v).sort().map((k) => `${k}:${canonical(v[k])}`).join(',')}}`
    : JSON.stringify(v);
  const match = EFFECT_PRESETS.find((p) => p.step.techniqueId === step.techniqueId
    && canonical(p.step.params) === canonical(step.params));
  return pass({
    state: { presetId: match?.id ?? null, params: step.params as never },
  }, match ? [] : ['no canonical preset matches exactly — custom params, not a preset']);
}

// 4. captionRules — sensitive/placeholder captions pass lint;
// homoglyph banned words and Devanagari numbered lists pass;
// repair:"false" (string) rewrites user copy; guard disclosure
// echoes sensitive fallback verbatim; Hindi complete phrases read
// as fragments (English-only verb list) — disclosed, not passed.
const HOMOGLYPH = /[\u0430-\u044f\u0410-\u042f\u03b1-\u03c9]/;
function captionTextGate(text: unknown): string[] {
  if (!cleanText(text, 2000)) return ['caption corrupt/invisible (incl. tag chars) — lint unmeasured'];
  if (sensitiveHit(text)) return ['caption carries a sensitive identifier pattern — never lint-passed or echoed'];
  if (PLACEHOLDER.test(text)) return ['caption is a placeholder — withheld'];
  if (HOMOGLYPH.test(text)) return ['caption carries homoglyph letters — banned-word lint is evadable by script swap; withheld for human read'];
  if (/(?:^|\n)\s*[\u0966-\u096f]+[.)]\s+/m.test(normalizeDigits(text))
    && /[\u0966-\u096f]/.test(text)) {
    return ['caption carries a Devanagari numbered list — owner lint only reads ASCII digits; withheld'];
  }
  return [];
}
export function strictCaptionLint(text: unknown): StrictResult<{
  lint: ReturnType<typeof lintCreatorCaption>;
}> {
  const err = captionTextGate(text);
  if (err.length) return block(err);
  const lint = lintCreatorCaption(text as string);
  if (!lint.passed) return block(lint.issues);
  return pass({ lint });
}
export function strictNormalizeCaption(
  id: unknown, style: unknown, label: unknown, rawText: unknown, opts: unknown,
): StrictResult<{ caption: ReturnType<typeof normalizeAndLintCaption> }> {
  if (!cleanText(id, 80) || !cleanText(style, 40) || !cleanText(label, 120)
    || sensitiveHit(id) || sensitiveHit(label)) {
    return block(['id/style/label corrupt/sensitive — caption option withheld']);
  }
  const err = captionTextGate(rawText);
  if (err.length) return block(err);
  if (opts !== undefined && (!isRec(opts)
    || (opts.repair !== undefined && typeof opts.repair !== 'boolean'))) {
    return block(['repair must be an exact boolean — "false" the string rewrites user copy today']);
  }
  const caption = normalizeAndLintCaption(
    id, style as never, label, rawText as string, opts as never);
  if (sensitiveHit(caption.text) || INVISIBLE.test(caption.text)) {
    return block(['normalised caption corrupt/sensitive — withheld']);
  }
  if (!caption.lintPassed) return block(caption.lintIssues);
  return pass({ caption },
    caption.repairNotes?.length ? caption.repairNotes : []);
}
export function strictGuardCaptionRepair(args: unknown): StrictResult<{
  result: ReturnType<typeof guardCaptionRepair>;
}> {
  if (!isRec(args)) return block(['args corrupt — repair unmeasured']);
  for (const f of ['original', 'repaired', 'sceneLabel'] as const) {
    const v = args[f];
    if (v !== undefined && v !== null && v !== ''
      && (!cleanText(v, 300) || sensitiveHit(v) || PLACEHOLDER.test(v))) {
      return block([`${f} corrupt/sensitive/placeholder — owner disclosure would echo it verbatim; withheld`]);
    }
  }
  const result = guardCaptionRepair(args as never);
  if (!result.caption) {
    return block(['no complete caption survives the fragment guard — nothing ships']);
  }
  if (sensitiveHit(result.caption)
    || (result.disclosure && sensitiveHit(result.disclosure))) {
    return block(['guarded caption/disclosure sensitive — withheld']);
  }
  return pass({ result },
    result.disclosure ? [result.disclosure] : []);
}
export function strictCaptionFragment(text: unknown): StrictResult<{
  assessment: ReturnType<typeof assessCaptionFragment>;
}> {
  const err = captionTextGate(text);
  if (err.length) return block(err);
  if (/[\u0900-\u097f]/.test(text as string)) {
    return block(['Indic-script caption — owner fragment verb list is English-only and misreads complete Hindi phrases as fragments; completeness unmeasured, human read required']);
  }
  const assessment = assessCaptionFragment(text as string);
  if (!assessment.complete) return block(assessment.reasons);
  return pass({ assessment });
}

// 5. framePixelSampling — fractional width builds a 5-cell grid
// for a 2.5x2 frame; bytesPerPixel 5 accepted; provenance echoed
// verbatim (phone rides the grid); fully transparent white reads
// luminance 1; coverage 3.0 "measured"; forged grid audits
// measured; PIXEL_TEXT_ZONES mutable; null frames throw.
const ZONES_SNAPSHOT = JSON.stringify(PIXEL_TEXT_ZONES);
export function strictPixelGrid(params: unknown): StrictResult<{
  grid: ReturnType<typeof pixelGridFromRgbBytes>;
}> {
  if (!isRec(params)
    || !Number.isInteger(params.width) || !Number.isInteger(params.height)
    || (params.width as number) < 1 || (params.width as number) > 7680
    || (params.height as number) < 1 || (params.height as number) > 7680
    || !(params.bytes instanceof Uint8Array)) {
    return block(['width/height/bytes corrupt — grid unmeasured, never fractional geometry']);
  }
  const bpp = params.bytesPerPixel ?? 3;
  if (bpp !== 3 && bpp !== 4) {
    return block(['bytesPerPixel must be 3 or 4 — garbage stride never sampled']);
  }
  if (!cleanText(params.provenance, 200) || sensitiveHit(params.provenance)) {
    return block(['provenance corrupt/sensitive — never echoed into the grid record']);
  }
  const expected = (params.width as number) * (params.height as number) * bpp;
  if (params.bytes.length !== expected) {
    return block([`bytes length ${params.bytes.length} != width*height*bpp ${expected} — frame evidence unmeasured, never partial/extra`]);
  }
  if (bpp === 4) {
    for (let i = 3; i < params.bytes.length; i += 4) {
      if (params.bytes[i] < 250) {
        return block(['alpha channel not opaque — transparent pixels read as their RGB today; luminance unmeasured until composited']);
      }
    }
  }
  const grid = pixelGridFromRgbBytes(params as never);
  if (grid.luminance.length !== (params.width as number) * (params.height as number)
    || grid.luminance.some((v) => v === null || !fin(v) || v < 0 || v > 1)) {
    return block(['grid luminance corrupt — withheld']);
  }
  return pass({ grid },
    ['luminance from supplied bytes only; provenance is declared, not verified']);
}
export function strictLuminanceStats(
  values: unknown, totalPixels: unknown,
): StrictResult<{ stats: ReturnType<typeof luminanceStats> }> {
  if (!Array.isArray(values) || values.length === 0 || values.length > 100000
    || values.some((v) => v !== null && (!fin(v) || v < 0 || v > 1))) {
    return block(['values corrupt/empty/over 100k — stats unmeasured']);
  }
  const total = totalPixels ?? values.length;
  if (!Number.isInteger(total) || (total as number) < values.length) {
    return block(['totalPixels corrupt/below value count — coverage over 1.0 never reads measured']);
  }
  const stats = luminanceStats(values as never, total as number);
  if (!stats.measured || stats.coverage > 1) {
    return block([stats.disclosure || 'luminance unmeasured']);
  }
  return pass({ stats });
}
export function strictPixelGeometryAudit(grid: unknown): StrictResult<{
  audit: ReturnType<typeof auditPixelGeometry>;
}> {
  if (JSON.stringify(PIXEL_TEXT_ZONES) !== ZONES_SNAPSHOT) {
    return block(['PIXEL_TEXT_ZONES differ from canonical — mutated zones never re-audit geometry']);
  }
  if (!isRec(grid)
    || !Number.isInteger(grid.width) || !Number.isInteger(grid.height)
    || (grid.width as number) < 16 || (grid.width as number) > 7680
    || (grid.height as number) < 16 || (grid.height as number) > 7680
    || !Array.isArray(grid.luminance)
    || grid.luminance.length !== (grid.width as number) * (grid.height as number)
    || grid.luminance.some((v) => v !== null && (!fin(v) || v < 0 || v > 1))
    || !cleanText(grid.provenance, 200) || sensitiveHit(grid.provenance)) {
    return block(['grid corrupt/forged-shape/sensitive provenance — geometry unmeasured, never measured on trust']);
  }
  const audit = auditPixelGeometry(grid as never);
  if (!audit.measured) return block(audit.issues);
  if (audit.verdict !== 'pass') return block(audit.issues.length ? audit.issues : ['pixel geometry verdict is not pass']);
  return pass({ audit },
    ['pixel geometry from supplied grid only; provenance declared, not verified']);
}

// 6. canvasEffectsRenderer — maxWidth 0 shreds text to single
// letters; NaN measure passes text unwrapped; NaN base font fits
// at NaN; arc maxChars NaN drops ALL text ([]); unsorted/inverted
// karaoke timings silently highlight nothing; zero-span duplicate
// timings read usable; garbage safe-zone preset defaults silently.
function measureGate(measure: unknown): ((s: string) => number) | null {
  if (typeof measure !== 'function') return null;
  const probe = (measure as (s: string) => unknown)('stall');
  return fin(probe) && probe > 0 ? measure as (s: string) => number : null;
}
export function strictCanvasWrap(
  measure: unknown, text: unknown, maxWidth: unknown,
): StrictResult<{ lines: string[] }> {
  const m = measureGate(measure);
  if (!m) return block(['measure function corrupt/NaN — wrap unmeasured, never unwrapped on trust']);
  if (!cleanText(text, 500) || sensitiveHit(text) || PLACEHOLDER.test(text)) {
    return block(['text corrupt/sensitive/placeholder — withheld']);
  }
  if (!fin(maxWidth) || maxWidth < 40 || maxWidth > 7680) {
    return block(['maxWidth corrupt/outside 40..7680 — owner shreds text to single letters at 0']);
  }
  const lines = wrapCanvasText(
    { measureText: (s: string) => ({ width: m(s) }) as TextMetrics },
    text, maxWidth);
  if (!lines.length || lines.join(' ').replace(/\s+/g, ' ')
    !== text.trim().replace(/\s+/g, ' ')) {
    // Hard-broken long words rejoin without spaces; compare letters.
    if (lines.join('').replace(/\s+/g, '') !== text.replace(/\s+/g, '')) {
      return block(['wrapped lines do not preserve the supplied text — withheld']);
    }
  }
  return pass({ lines });
}
export function strictCanvasFit(params: unknown): StrictResult<{
  fit: ReturnType<typeof fitCanvasCaptionLines>;
}> {
  if (!isRec(params) || !cleanText(params.text, 500)
    || sensitiveHit(params.text) || PLACEHOLDER.test(params.text)
    || !fin(params.maxWidth) || params.maxWidth < 40 || params.maxWidth > 7680
    || !fin(params.baseFontPx) || params.baseFontPx < 12 || params.baseFontPx > 200
    || !Number.isInteger(params.maxLines) || (params.maxLines as number) < 1
    || (params.maxLines as number) > 6
    || typeof params.measureAt !== 'function') {
    return block(['fit params corrupt — caption fit unmeasured, never NaN font']);
  }
  const measureAt = params.measureAt as (px: number) => unknown;
  if (!measureGate(measureAt(params.baseFontPx as number))) {
    return block(['measureAt corrupt/NaN at base size — fit unmeasured']);
  }
  const fit = fitCanvasCaptionLines(params as never);
  if (!fin(fit.fontPx) || !fit.lines.length) {
    return block(['fit result corrupt — withheld']);
  }
  if (!fit.fitsBudget) {
    return block([`caption needs ${fit.lines.length} lines over the ${String(params.maxLines)}-line budget even at floor size — shorten the caption, never shrink below readable`]);
  }
  return pass({ fit });
}
export function strictArcChunks(
  text: unknown, maxChars: unknown,
): StrictResult<{ chunks: string[] }> {
  if (!cleanText(text, 500) || sensitiveHit(text) || PLACEHOLDER.test(text)) {
    return block(['text corrupt/sensitive/placeholder — withheld']);
  }
  const max = maxChars ?? 38;
  if (!Number.isInteger(max) || (max as number) < 8 || (max as number) > 200) {
    return block(['maxChars corrupt/outside integer 8..200 — owner drops all text at NaN']);
  }
  const chunks = arcCaptionChunks(text, max as number);
  if (!chunks.length
    || chunks.join('').replace(/\s+/g, '') !== text.replace(/\s+/g, '')) {
    return block(['arc chunks do not preserve the supplied text — withheld']);
  }
  return pass({ chunks });
}
function validateTimings(timings: unknown): string[] {
  if (!Array.isArray(timings) || timings.length === 0 || timings.length > 500) {
    return ['timings missing/empty/over 500 — karaoke unmeasured'];
  }
  for (const [i, t] of timings.entries()) {
    if (!isRec(t) || !fin(t.startSec) || !fin(t.endSec)
      || t.startSec < 0 || t.endSec <= t.startSec || t.endSec > 600) {
      return [`timing ${i + 1} corrupt/inverted/zero-span — highlight unmeasured`];
    }
    const prevEnd = i > 0 && isRec(timings[i - 1])
      ? (timings[i - 1] as Record<string, unknown>).endSec : 0;
    if (i > 0 && fin(prevEnd) && (t.startSec as number) < prevEnd) {
      return ['timings unsorted/overlapping — owner silently highlights nothing; withheld'];
    }
  }
  return [];
}
export function strictKaraokeHighlight(
  timings: unknown, timeSec: unknown,
): StrictResult<{ state: ReturnType<typeof karaokeHighlightState> }> {
  const err = validateTimings(timings);
  if (err.length) return block(err);
  if (!fin(timeSec) || timeSec < 0 || timeSec > 600) {
    return block(['timeSec corrupt — highlight unmeasured']);
  }
  const state = karaokeHighlightState(timings as never, timeSec);
  if (!fin(state.wordProgress)) return block(['highlight state corrupt — withheld']);
  return pass({ state });
}
export function strictUsableAlignedTimings(
  aligned: unknown, captionText: unknown,
): StrictResult<{ timings: NonNullable<ReturnType<typeof usableAlignedTimings>> }> {
  if (!cleanText(captionText, 500) || sensitiveHit(captionText)) {
    return block(['caption corrupt/sensitive — alignment unmeasured']);
  }
  if (!Array.isArray(aligned)) return block(['aligned timings missing — estimated spread must be disclosed, not aligned']);
  const err = validateTimings(aligned);
  if (err.length) return block(err);
  for (const t of aligned) {
    if (!cleanText((t as Record<string, unknown>).word, 60)) {
      return block(['aligned word corrupt — alignment unmeasured']);
    }
  }
  const timings = usableAlignedTimings(aligned as never, captionText);
  if (!timings) {
    return block(['aligned timings do not match the caption words — alignment unmeasured, disclose estimated spread']);
  }
  return pass({ timings });
}

// 7. layoutSafeZones — TEXT_SAFE_INSETS mutable (zeroing left
// redefines the safe box); 1e9 frame scales a "safe" box;
// sensitive rect labels echoed in disclosures; duplicate element
// ids/labels make sequencing ambiguous; requireLayoutBox passes
// a forged NaN box; rect/window lists unbounded (quadratic audit).
function layoutTablesIntact(): boolean {
  return TEXT_SAFE_INSETS.top === 288 && TEXT_SAFE_INSETS.bottom === 672
    && TEXT_SAFE_INSETS.left === 120 && TEXT_SAFE_INSETS.right === 192
    && COVER_BAND.top === 480 && COVER_BAND.bottom === 1640;
}
function validateRect(rect: unknown): string[] {
  if (!isRec(rect) || !cleanText(rect.label, 80) || sensitiveHit(rect.label)
    || ![rect.x, rect.y, rect.w, rect.h].every(fin)
    || (rect.w as number) <= 0 || (rect.h as number) <= 0
    || (rect.x as number) < -7680 || (rect.y as number) < -7680
    || (rect.x as number) > 7680 || (rect.y as number) > 7680
    || (rect.w as number) > 7680 || (rect.h as number) > 7680) {
    return ['rect corrupt/sensitive-labelled/out of range — layout unmeasured, label never echoed'];
  }
  return [];
}
export function strictSafeTextBox(
  width: unknown, height: unknown,
): StrictResult<{ box: NonNullable<ReturnType<typeof safeTextBox>> }> {
  if (!layoutTablesIntact()) {
    return block(['TEXT_SAFE_INSETS/COVER_BAND differ from canonical — mutated insets never redefine the safe box']);
  }
  if (!Number.isInteger(width) || !Number.isInteger(height)
    || (width as number) < 16 || (width as number) > 7680
    || (height as number) < 16 || (height as number) > 7680) {
    return block(['frame size corrupt/outside integer 16..7680 — safe box unmeasured']);
  }
  const box = safeTextBox(width as number, height as number);
  if (!box || !Object.values(box).every(fin) || box.w <= 0 || box.h <= 0) {
    return block(['no positive safe box at this frame size — layout unmeasured']);
  }
  return pass({ box });
}
export function strictLayoutOverlapAudit(rects: unknown): StrictResult<{
  overlaps: ReturnType<typeof auditLayoutOverlaps>;
}> {
  if (!Array.isArray(rects) || rects.length === 0 || rects.length > 100) {
    return block(['rects missing/empty/over 100 — overlap audit bounded (quadratic)']);
  }
  const labels = new Set<string>();
  for (const r of rects) {
    const err = validateRect(r);
    if (err.length) return block(err);
    const label = (r as Record<string, unknown>).label as string;
    if (labels.has(label)) return block([`duplicate rect label "${label}" — overlaps untraceable`]);
    labels.add(label);
  }
  const overlaps = auditLayoutOverlaps(rects as never);
  if (overlaps.length) {
    return block(overlaps.map((o) => o.disclosure
      ?? `rects "${o.a}" and "${o.b}" overlap — must not render together`));
  }
  return pass({ overlaps });
}
export function strictCardSequencing(params: unknown): StrictResult<{
  plan: ReturnType<typeof planCardSceneSequencing>;
}> {
  if (!isRec(params) || !cleanText(params.cardLabel, 80)
    || sensitiveHit(params.cardLabel)
    || !Array.isArray(params.elements) || params.elements.length > 100) {
    return block(['card label/elements corrupt/over 100 — sequencing unmeasured']);
  }
  const cardErr = validateRect(params.cardRect);
  if (cardErr.length) return block(cardErr);
  const ids = new Set<string>();
  const labels = new Set<string>([(params.cardRect as Record<string, unknown>).label as string]);
  for (const e of params.elements) {
    if (!isRec(e) || !cleanText(e.id, 80) || sensitiveHit(e.id)) {
      return block(['element id corrupt/sensitive — sequencing untraceable']);
    }
    if (ids.has(e.id)) return block([`duplicate element id "${e.id}" — suppression ambiguous`]);
    ids.add(e.id);
    const err = validateRect(e.rect);
    if (err.length) return block(err);
    const label = (e.rect as Record<string, unknown>).label as string;
    if (labels.has(label)) {
      return block([`element rect label "${label}" collides with card/another element — owner matches overlaps by label, so sequencing is ambiguous`]);
    }
    labels.add(label);
  }
  const plan = planCardSceneSequencing(params as never);
  if (plan.disclosures.some((d) => sensitiveHit(d) || INVISIBLE.test(d))) {
    return block(['sequencing disclosures sensitive/invisible — withheld']);
  }
  return pass({ plan }, plan.disclosures);
}
export function strictSubtractWindows(
  startSec: unknown, endSec: unknown, blockedWindows: unknown,
): StrictResult<{ segments: ReturnType<typeof subtractTimeWindows> }> {
  if (!fin(startSec) || !fin(endSec) || startSec < 0
    || endSec <= startSec || endSec > 600) {
    return block(['window corrupt/outside 0..600 — clear segments unmeasured']);
  }
  if (!Array.isArray(blockedWindows) || blockedWindows.length > 200
    || blockedWindows.some((b) => !isRec(b) || !fin(b.startSec) || !fin(b.endSec)
      || b.startSec < 0 || b.endSec <= b.startSec || b.endSec > 600)) {
    return block(['blocked windows corrupt/over 200 — no segment proven clear']);
  }
  const segments = subtractTimeWindows(startSec, endSec, blockedWindows as never);
  if (segments.some((s) => !fin(s.startSec) || !fin(s.endSec) || s.endSec <= s.startSec)) {
    return block(['segment geometry corrupt — withheld']);
  }
  return pass({ segments },
    segments.length ? [] : ['no clear segment remains — disclosed, not passed as clear']);
}

export const BATCH46_OWNER_FIXES: string[] = [
  '1. assBuilder: sensitive caption/voice/title text must block before ASS emission — today a phone caption is burned verbatim and number_count_up morphs it through invented phone-like numbers across dialogue events; garbage karaokeStyle and null params throw instead of degrading; frame/font geometry bounded (1e9x1e9 lays out fontSizePx 1.5e12 today); escapeAssText strips tag characters U+E0000-U+E007F (U+E0001 survives today); scenes/wordMarks bounded, unknown captionAnimation named not rendered.',
  '2. editingEffects: number_count_up must not display invented intermediate figures (rent 5000 reads 750 at progress 0, a phone morphs through fake numbers) — show the supplied figure verbatim or disclose the roll as decoration never as data; NaN progress/elapsed degrade instead of NaN scale/alphas; unknown preset/transition/animation named, never silently defaulted/crossfade; assignEditingCraftToScenes validates scenes/durations/overrides/recipe (garbage animation kept, negative punch-ins, empty cycles assign undefined, midPointInterrupts exact-boolean, null degrades); SCENE_TRANSITIONS/CAPTION_ANIMATION_SPECS frozen.',
  '3. effectPresets: presetToRecipe must validate params against the preset technique — today caption params ride a zoom preset and negative speed/duration, garbage rampAt and onBeat:"false" become a manual recipe verbatim; EFFECT_PRESETS frozen (mutating a preset redefines every match today); recipeToPresetState matches order-insensitively (key order defeats the exact match today) and degrades on null instead of throwing.',
  '4. captionRules: sensitive/placeholder captions must not lint-pass (phone+email and "[rent figure] is gone" pass today); homoglyph banned words and Devanagari numbered lists detected or disclosed unmeasured; repair exact-boolean (repair:"false" rewrites user copy today, deleting banned phrase/hashtags); guardCaptionRepair never echoes sensitive repaired/fallback text in caption or disclosure; fragment guard discloses Indic-script captions unmeasured instead of misreading complete Hindi phrases as fragments.',
  '5. framePixelSampling: width/height integers and bytes length exact (2.5x2 builds a 5-cell grid, bytesPerPixel 5 accepted today); provenance validated, never echoed sensitive (a phone rides the grid record today); alpha composited or disclosed (fully transparent white reads luminance 1 today); luminanceStats coverage capped at 1 (3 values over total 1 reads coverage 3, measured); auditPixelGeometry validates grid shape/provenance instead of auditing a forged grid as measured; PIXEL_TEXT_ZONES frozen; null frames degrade.',
  '6. canvasEffectsRenderer: wrap/fit/arc inputs validated — maxWidth 0 shreds text to single letters, NaN measure passes text unwrapped, NaN base font "fits" at NaN, arcCaptionChunks maxChars NaN drops all text ([]); karaoke timings sorted/non-overlapping/positive-span (unsorted/inverted silently highlight nothing, zero-span duplicates read usable today); garbage safe-zone preset named, never silently default column; measure functions probed finite before trust.',
  '7. layoutSafeZones: TEXT_SAFE_INSETS/COVER_BAND frozen (zeroing left redefines the safe box today); frame sizes bounded integers (1e9 frame scales a "safe" box); rect labels validated and never echoed sensitive in disclosures; duplicate element ids/rect labels rejected in sequencing (owner matches overlaps by label, so collisions suppress the wrong element); requireLayoutBox revalidates the box (a forged NaN/negative box passes today); rect/blocked-window lists bounded (quadratic audit).',
];

// New dry quality options (advisory only, licence honest).
export interface Batch46QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch46QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH46_HUNT_QUALITY_SPECS: Batch46QualitySpec[] = [
  spec('desk-lamp-click-glow', 'hook/creator material',
    ['creator clicks the supplied desk lamp once, glow fills the desk, supplied caption lands in the light', '<=2 takes, <=10s, figures from buyerDetail only, other labels declared non-sensitive'],
    ['critique'], 'creator-owned lamp/desk footage; any stock licence verbatim, never cleared'),
  spec('notebook-spiral-close', 'sound-off/originality',
    ['hands-only notebook closes on the supplied desk, supplied caption, cover settles on the payoff line', 'no faces/plates/address visible, declared by creator'],
    ['critique'], 'creator-owned notebook/desk footage; any stock licence verbatim, never cleared'),
  spec('mug-steam-rise-check', 'originality/saveability',
    ['steam rises from the supplied mug, supplied caption over the steam, payoff line lands as it clears', 'figures from buyerDetail only, other labels declared non-sensitive'],
    ['stt', 'critique'], 'creator-owned mug/kitchen footage; any stock licence verbatim, never cleared'),
  spec('backpack-zip-close-check', 'creator material/hook',
    ['creator zips the supplied backpack shut once, supplied caption over the zip line', '<=2 takes, <=10s, no faces/plates/address visible as declared'],
    ['critique'], 'creator-owned backpack/room footage; any stock licence verbatim, never cleared'),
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
): StrictResult<{ spec: Batch46QualitySpec; steps: string[] }> {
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
  return pass({ spec: BATCH46_HUNT_QUALITY_SPECS[idx], steps: build(v, stake.value) });
}
export const planDeskLampClickGlow = (input: unknown) =>
  planQuality(0, input, ['captionText'], (v, s) => [
    `Desk lamp clicked once, glow fills the desk (<=2 takes, <=10s); caption verbatim in the light: ${v.captionText}`,
    `Stake verbatim: ${s}; other labels declared non-sensitive by creator.`,
  ]);
export const planNotebookSpiralClose = (input: unknown) =>
  planQuality(1, input, ['captionText', 'payoffLine'], (v, s) => [
    `Hands-only notebook closes; caption verbatim: ${v.captionText}`,
    `Cover settles on supplied payoff line: ${v.payoffLine}`,
    `Stake verbatim: ${s}; no faces/plates/address visible, as declared by creator.`,
  ]);
export const planMugSteamRiseCheck = (input: unknown) =>
  planQuality(2, input, ['captionText', 'payoffLine'], (v, s) => [
    `Steam rises from the mug; caption verbatim over the steam: ${v.captionText}`,
    `Payoff line lands as the steam clears: ${v.payoffLine}`,
    `Stake verbatim: ${s}; other labels declared non-sensitive by creator.`,
  ]);
export const planBackpackZipCloseCheck = (input: unknown) =>
  planQuality(3, input, ['captionText'], (v, s) => [
    `Backpack zipped shut once (<=2 takes, <=10s); caption verbatim: ${v.captionText}`,
    `Stake verbatim: ${s}; no faces/plates/address visible, as declared by creator.`,
  ]);
