import { useState } from 'react';

/**
 * Manual effect/technique controls — the human-editor mirror of the
 * declarative recipe the code/ML method produces.
 *
 * Data shape is the contract: a technique is `{ techniqueId, params }`, so a
 * preset a person dials in here and a technique the code method emits are
 * the same object and convert losslessly (see presetToRecipe /
 * recipeToPresetState). This panel only edits that shape locally; wiring it
 * into generation/export is a coordinator step, and the panel says so —
 * it never pretends an effect was applied.
 */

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

const TECHNIQUE_LABELS: Record<TechniqueId, string> = {
  zoom_keyframes: 'Zoom',
  caption_style: 'Captions',
  transition: 'Transition between scenes',
  speed_ramp: 'Speed ramp',
};

function NumberControl(props: {
  id: string; label: string; value: number; min: number; max: number; step: number;
  format: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={props.id} className="block text-sm font-medium text-[#111827]">
        {props.label}: <span className="tabular-nums text-[#4F46E5]">{props.format(props.value)}</span>
      </label>
      <input
        id={props.id} type="range" min={props.min} max={props.max} step={props.step} value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="min-h-11 w-full"
      />
    </div>
  );
}

function SelectControl(props: {
  id: string; label: string; value: string;
  options: { value: string; label: string }[]; onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={props.id} className="block text-sm font-medium text-[#111827]">{props.label}</label>
      <select
        id={props.id} value={props.value} onChange={(e) => props.onChange(e.target.value)}
        className="min-h-11 w-full border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827]"
      >
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

export function EffectPresetPanel({
  onRecipeChange,
}: {
  onRecipeChange?: (step: TechniqueRecipeStep) => void;
}) {
  const [presetId, setPresetId] = useState(EFFECT_PRESETS[0].id);
  const [params, setParams] = useState<TechniqueParams>(EFFECT_PRESETS[0].step.params);
  const preset = EFFECT_PRESETS.find((p) => p.id === presetId) ?? EFFECT_PRESETS[0];

  function update(next: TechniqueParams) {
    setParams(next);
    onRecipeChange?.(presetToRecipe(preset, next));
  }
  function pickPreset(id: string) {
    const next = EFFECT_PRESETS.find((p) => p.id === id) ?? EFFECT_PRESETS[0];
    setPresetId(next.id);
    setParams(next.step.params);
    onRecipeChange?.(presetToRecipe(next, next.step.params));
  }

  const recipe = presetToRecipe(preset, params);

  return (
    <div className="space-y-4">
      <p className="text-sm text-[#4B5563]">
        Adjust one effect by hand, the way you would in a video editor. Your choice is kept as a
        recipe step (technique + settings) so it can be applied the same way code-chosen effects
        are. <strong className="text-[#111827]">Not yet applied to generation</strong> — this
        panel records the choice; it does not change your reel today.
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Effect presets">
        {EFFECT_PRESETS.map((p) => (
          <button
            key={p.id} type="button" aria-pressed={p.id === presetId} onClick={() => pickPreset(p.id)}
            className={`min-h-11 border px-3 py-2 text-sm font-medium ${
              p.id === presetId
                ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]'
                : 'border-[#D1D5DB] bg-[#FFFFFF] text-[#111827] hover:border-[#4F46E5]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-[#4B5563]">
        <strong className="text-[#111827]">{TECHNIQUE_LABELS[preset.step.techniqueId]}:</strong> {preset.detail}
      </p>

      {preset.step.techniqueId === 'zoom_keyframes' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <NumberControl id="fx-zoom-from" label="Zoom at scene start" value={(params as ZoomParams).fromScale} min={1} max={2} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => update({ ...(params as ZoomParams), fromScale: v })} />
          <NumberControl id="fx-zoom-to" label="Zoom at scene end" value={(params as ZoomParams).toScale} min={1} max={2} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => update({ ...(params as ZoomParams), toScale: v })} />
          <SelectControl id="fx-zoom-easing" label="Zoom movement" value={(params as ZoomParams).easing} onChange={(v) => update({ ...(params as ZoomParams), easing: v as ZoomParams['easing'] })}
            options={[{ value: 'linear', label: 'Steady' }, { value: 'ease_in', label: 'Starts slow' }, { value: 'ease_out', label: 'Ends slow' }, { value: 'ease_in_out', label: 'Slow at both ends' }]} />
          <SelectControl id="fx-zoom-anchor" label="Zoom toward" value={(params as ZoomParams).anchor} onChange={(v) => update({ ...(params as ZoomParams), anchor: v as ZoomParams['anchor'] })}
            options={[{ value: 'subject', label: 'The subject' }, { value: 'centre', label: 'Centre of frame' }]} />
        </div>
      )}
      {preset.step.techniqueId === 'caption_style' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectControl id="fx-cap-style" label="Caption style" value={(params as CaptionParams).style} onChange={(v) => update({ ...(params as CaptionParams), style: v as CaptionParams['style'] })}
            options={[{ value: 'karaoke_word', label: 'Highlight each word' }, { value: 'line_by_line', label: 'One line at a time' }, { value: 'static', label: 'Static text' }]} />
          <NumberControl id="fx-cap-words" label="Words per line" value={(params as CaptionParams).wordsPerLine} min={2} max={8} step={1} format={(v) => `${v}`} onChange={(v) => update({ ...(params as CaptionParams), wordsPerLine: v })} />
          <SelectControl id="fx-cap-pos" label="Caption position" value={(params as CaptionParams).position} onChange={(v) => update({ ...(params as CaptionParams), position: v as CaptionParams['position'] })}
            options={[{ value: 'bottom_safe', label: 'Bottom, clear of app buttons' }, { value: 'centre', label: 'Centre' }]} />
          <SelectControl id="fx-cap-colour" label="Highlight colour" value={(params as CaptionParams).highlightColour} onChange={(v) => update({ ...(params as CaptionParams), highlightColour: v as CaptionParams['highlightColour'] })}
            options={[{ value: 'indigo', label: 'Indigo' }, { value: 'white', label: 'White' }]} />
        </div>
      )}
      {preset.step.techniqueId === 'transition' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectControl id="fx-trans-kind" label="Transition" value={(params as TransitionParams).kind} onChange={(v) => update({ ...(params as TransitionParams), kind: v as TransitionParams['kind'] })}
            options={[{ value: 'cut', label: 'Hard cut' }, { value: 'crossfade', label: 'Crossfade' }, { value: 'whip', label: 'Whip pan' }, { value: 'zoom_through', label: 'Zoom through' }]} />
          <NumberControl id="fx-trans-ms" label="Transition length" value={(params as TransitionParams).durationMs} min={0} max={1000} step={50} format={(v) => `${v} ms`} onChange={(v) => update({ ...(params as TransitionParams), durationMs: v })} />
          <label htmlFor="fx-trans-beat" className="flex min-h-11 items-center gap-2 text-sm font-medium text-[#111827]">
            <input id="fx-trans-beat" type="checkbox" checked={(params as TransitionParams).onBeat}
              onChange={(e) => update({ ...(params as TransitionParams), onBeat: e.target.checked })} className="h-5 w-5" />
            Land the cut on a music beat
          </label>
        </div>
      )}
      {preset.step.techniqueId === 'speed_ramp' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <NumberControl id="fx-speed-start" label="Speed at start" value={(params as SpeedRampParams).startSpeed} min={0.25} max={3} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => update({ ...(params as SpeedRampParams), startSpeed: v })} />
          <NumberControl id="fx-speed-end" label="Speed at end" value={(params as SpeedRampParams).endSpeed} min={0.25} max={3} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => update({ ...(params as SpeedRampParams), endSpeed: v })} />
          <SelectControl id="fx-speed-at" label="Speed changes at" value={(params as SpeedRampParams).rampAt} onChange={(v) => update({ ...(params as SpeedRampParams), rampAt: v as SpeedRampParams['rampAt'] })}
            options={[{ value: 'start', label: 'Start of scene' }, { value: 'middle', label: 'Middle' }, { value: 'end', label: 'End of scene' }]} />
        </div>
      )}

      <details className="border border-[#E5E7EB] bg-[#F7F7F8] px-3 py-2">
        <summary className="min-h-11 cursor-pointer text-sm font-medium text-[#111827]">
          Recipe step this creates (for checking)
        </summary>
        <pre className="overflow-x-auto pb-2 text-xs text-[#4B5563]">{JSON.stringify(recipe, null, 2)}</pre>
      </details>
      <p className="text-xs text-[#4B5563]">
        Effects never change approval: you still approve every reel, and nothing posts automatically.
      </p>
    </div>
  );
}
