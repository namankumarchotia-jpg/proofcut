/** Manual effect presets — shared contract between the manual panel (W3) and the edit-plan parity bridge (W7). Moved from EffectPresetPanel in Round 3 integration so lib code does not import a component. */

export type TechniqueId = 'zoom_keyframes' | 'caption_style' | 'transition' | 'speed_ramp';

export interface ZoomParams {
  fromScale: number; // 1 = no zoom
  toScale: number;
  easing: 'linear' | 'ease_in' | 'ease_out' | 'ease_in_out';
  anchor: 'centre' | 'subject';
}
export interface CaptionParams {
  style: 'karaoke_word' | 'line_by_line' | 'static';
  wordsPerLine: number;
  position: 'bottom_safe' | 'centre';
  highlightColour: 'indigo' | 'white';
}
export interface TransitionParams {
  kind: 'cut' | 'crossfade' | 'whip' | 'zoom_through';
  durationMs: number;
  onBeat: boolean;
}
export interface SpeedRampParams {
  startSpeed: number; // 1 = normal
  endSpeed: number;
  rampAt: 'start' | 'middle' | 'end';
}

export type TechniqueParams = ZoomParams | CaptionParams | TransitionParams | SpeedRampParams;

/** Declarative recipe step — identical shape for manual and code methods. */
export interface TechniqueRecipeStep {
  techniqueId: TechniqueId;
  params: TechniqueParams;
  source: 'manual' | 'code';
}

export interface EffectPreset {
  id: string;
  label: string;
  detail: string;
  step: Omit<TechniqueRecipeStep, 'source'>;
}

/* Batch 47 source fix (batch46 item 3): presets are canonical and
   deep-frozen — mutating a preset must not redefine every match. */
export const EFFECT_PRESETS: readonly EffectPreset[] = [
  {
    id: 'slow-push-in',
    label: 'Slow push-in',
    detail: 'Gentle zoom toward the subject across the scene.',
    step: { techniqueId: 'zoom_keyframes', params: { fromScale: 1, toScale: 1.15, easing: 'ease_in_out', anchor: 'subject' } },
  },
  {
    id: 'punch-in',
    label: 'Punch-in on the hook',
    detail: 'Quick zoom for emphasis on a key line.',
    step: { techniqueId: 'zoom_keyframes', params: { fromScale: 1, toScale: 1.35, easing: 'ease_out', anchor: 'centre' } },
  },
  {
    id: 'karaoke-captions',
    label: 'Karaoke captions',
    detail: 'Words highlight as they are spoken. Captions stay separate from voiceover.',
    step: { techniqueId: 'caption_style', params: { style: 'karaoke_word', wordsPerLine: 4, position: 'bottom_safe', highlightColour: 'indigo' } },
  },
  {
    id: 'beat-cut',
    label: 'Cut on the beat',
    detail: 'Hard cut timed to the music beat. No fade.',
    step: { techniqueId: 'transition', params: { kind: 'cut', durationMs: 0, onBeat: true } },
  },
  {
    id: 'soft-crossfade',
    label: 'Soft crossfade',
    detail: 'Short fade between calmer scenes.',
    step: { techniqueId: 'transition', params: { kind: 'crossfade', durationMs: 250, onBeat: false } },
  },
  {
    id: 'speed-ramp-in',
    label: 'Speed ramp in',
    detail: 'Start fast, settle to normal speed.',
    step: { techniqueId: 'speed_ramp', params: { startSpeed: 1.8, endSpeed: 1, rampAt: 'start' } },
  },
];

for (const preset of EFFECT_PRESETS) {
  Object.freeze(preset.step.params);
  Object.freeze(preset.step);
  Object.freeze(preset);
}
Object.freeze(EFFECT_PRESETS);

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const exactKeys = (p: Record<string, unknown>, keys: string[]): boolean =>
  Object.keys(p).length === keys.length && keys.every((k) => k in p);

/**
 * Params must belong to the named technique and carry in-range,
 * exactly-typed values (batch 47 / batch46 item 3): caption params
 * must not ride a zoom preset, and negative speed/duration, garbage
 * rampAt or onBeat:"false" must never become a manual recipe.
 */
export function isValidTechniqueParams(
  techniqueId: unknown,
  params: unknown
): params is TechniqueParams {
  if (!isRec(params)) return false;
  switch (techniqueId) {
    case 'zoom_keyframes':
      return exactKeys(params, ['fromScale', 'toScale', 'easing', 'anchor'])
        && fin(params.fromScale) && params.fromScale >= 0.8 && params.fromScale <= 2
        && fin(params.toScale) && params.toScale >= 0.8 && params.toScale <= 2
        && ['linear', 'ease_in', 'ease_out', 'ease_in_out'].includes(params.easing as string)
        && ['centre', 'subject'].includes(params.anchor as string);
    case 'caption_style':
      return exactKeys(params, ['style', 'wordsPerLine', 'position', 'highlightColour'])
        && ['karaoke_word', 'line_by_line', 'static'].includes(params.style as string)
        && Number.isInteger(params.wordsPerLine)
        && (params.wordsPerLine as number) >= 1 && (params.wordsPerLine as number) <= 12
        && ['bottom_safe', 'centre'].includes(params.position as string)
        && ['indigo', 'white'].includes(params.highlightColour as string);
    case 'transition':
      return exactKeys(params, ['kind', 'durationMs', 'onBeat'])
        && ['cut', 'crossfade', 'whip', 'zoom_through'].includes(params.kind as string)
        && fin(params.durationMs) && params.durationMs >= 0 && params.durationMs <= 2000
        && typeof params.onBeat === 'boolean'
        && (params.kind !== 'cut' || params.durationMs === 0);
    case 'speed_ramp':
      return exactKeys(params, ['startSpeed', 'endSpeed', 'rampAt'])
        && fin(params.startSpeed) && params.startSpeed >= 0.25 && params.startSpeed <= 4
        && fin(params.endSpeed) && params.endSpeed >= 0.25 && params.endSpeed <= 4
        && ['start', 'middle', 'end'].includes(params.rampAt as string);
    default:
      return false;
  }
}

/**
 * Preset + tweaked params -> manual recipe step. Degrades to null
 * (never throws, never emits a garbage recipe) when the preset is
 * not canonical or the params do not validate against its technique.
 * Params are cloned so later caller mutation cannot rewrite the step.
 */
export function presetToRecipe(
  preset: EffectPreset,
  params: TechniqueParams
): TechniqueRecipeStep | null {
  // Batch 67 owner fix (batch66 hunt #7): extra top-level/step keys
  // and forged label/detail were silently dropped. Exact shape and
  // canonical label/detail/step only — anything else is null.
  if (!isRec(preset) || !isRec(preset.step)
    || !exactKeys(preset, ['id', 'label', 'detail', 'step'])
    || !exactKeys(preset.step, ['techniqueId', 'params'])) return null;
  const canonical = EFFECT_PRESETS.find((p) => p.id === preset.id);
  if (!canonical || canonical.label !== preset.label
    || canonical.detail !== preset.detail
    || canonical.step.techniqueId !== preset.step.techniqueId
    || !isValidTechniqueParams(canonical.step.techniqueId, preset.step.params)) return null;
  if (!isValidTechniqueParams(canonical.step.techniqueId, params)) return null;
  return {
    techniqueId: canonical.step.techniqueId,
    params: { ...params },
    source: 'manual',
  };
}

/** Order-insensitive exact params equality (key order is not identity). */
function paramsEqual(a: TechniqueParams, b: TechniqueParams): boolean {
  const canon = (v: Record<string, unknown>): string =>
    `{${Object.keys(v).sort().map((k) => `${k}:${JSON.stringify(v[k])}`).join(',')}}`;
  return canon(a as unknown as Record<string, unknown>)
    === canon(b as unknown as Record<string, unknown>);
}

/**
 * Code-method step -> manual panel state (preset match if one fits
 * exactly, regardless of params key order). Null/garbage steps
 * degrade to { presetId: null, params: null } instead of throwing
 * or echoing invalid params into panel state.
 */
export function recipeToPresetState(
  step: TechniqueRecipeStep
): { presetId: string | null; params: TechniqueParams | null } {
  if (!isRec(step)
    || !exactKeys(step, ['techniqueId', 'params', 'source'])
    || (step.source !== 'manual' && step.source !== 'code')
    || !isValidTechniqueParams(step.techniqueId, step.params)) {
    return { presetId: null, params: null };
  }
  const match = EFFECT_PRESETS.find(
    (p) => p.step.techniqueId === step.techniqueId && paramsEqual(p.step.params, step.params),
  );
  return { presetId: match?.id ?? null, params: { ...step.params } };
}
