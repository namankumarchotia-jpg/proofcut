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

export const EFFECT_PRESETS: EffectPreset[] = [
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

export function presetToRecipe(preset: EffectPreset, params: TechniqueParams): TechniqueRecipeStep {
  return { techniqueId: preset.step.techniqueId, params, source: 'manual' };
}

/** Code-method step -> manual panel state (preset match if one fits exactly). */
export function recipeToPresetState(step: TechniqueRecipeStep): { presetId: string | null; params: TechniqueParams } {
  const match = EFFECT_PRESETS.find(
    (p) => p.step.techniqueId === step.techniqueId && JSON.stringify(p.step.params) === JSON.stringify(step.params),
  );
  return { presetId: match?.id ?? null, params: step.params };
}
