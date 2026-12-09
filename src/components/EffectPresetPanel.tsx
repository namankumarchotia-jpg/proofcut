import { useMemo, useState } from 'react';
import { EDITING_TECHNIQUES, TECHNIQUE_BY_ID, type TechniqueDomain } from '../data/editingTaxonomy';
import {
  manualControlsToTechniqueNode,
  techniqueNodeToManualControls,
  type ManualControl,
} from '../lib/editPlanConversion';
import type { TechniqueNode } from '../lib/editPlan';

/**
 * Manual technique controls, generated from the editing taxonomy.
 *
 * Every one of the 44 taxonomy techniques is selectable; its sliders /
 * selects / toggles come from `techniqueNodeToManualControls` (param specs
 * in src/data/editingTaxonomy.ts) and convert back losslessly via
 * `manualControlsToTechniqueNode` — the same {techniqueId, params} node the
 * code method emits in the edit-plan DSL. Evidence (with sample size) and
 * execution status are shown per technique: a "missing" technique is
 * labelled as not yet executable, never presented as applied. Wiring the
 * chosen node into serverRender is the remaining integration step; this
 * panel records the choice and shows the exact recipe node.
 */

export type { TechniqueNode };
// Preset contract lives in lib (parity bridge imports it); re-exported for compatibility.
export { EFFECT_PRESETS, presetToRecipe, recipeToPresetState } from '../lib/effectPresets';
export type { CaptionParams, EffectPreset, SpeedRampParams, TechniqueId, TechniqueParams, TechniqueRecipeStep, TransitionParams, ZoomParams } from '../lib/effectPresets';

const DOMAIN_LABELS: Record<TechniqueDomain, string> = {
  cuts: 'Cuts',
  transitions: 'Transitions',
  pacing: 'Pacing',
  framing: 'Framing',
  'captions-typography': 'Captions & typography',
  'motion-graphics': 'Motion graphics',
  'effects-animation': 'Effects & animation',
  colour: 'Colour',
  'audio-music-sfx': 'Audio, music & sound effects',
  'overlays-broll': 'Overlays & B-roll',
  'safe-zones': 'Safe zones',
  export: 'Export',
};

const EXECUTION_LABELS = {
  implemented: 'Works in ProofCut today',
  partial: 'Partly works today — see note',
  missing: 'Not yet executable — choice is recorded only',
} as const;

function evidenceLabel(id: string): string {
  const t = TECHNIQUE_BY_ID.get(id);
  if (!t) return '';
  if (t.evidence.kind === 'distilled47') return `Measured in the 47 analysed profiles. ${t.evidence.detail}`;
  if (t.evidence.kind === 'ave-shot') return `Dataset evidence (licence unknown). ${t.evidence.detail}`;
  return `General editing practice — no metric claimed. ${t.evidence.detail}`;
}

export function techniqueSummary(node: TechniqueNode): string {
  const t = TECHNIQUE_BY_ID.get(node.techniqueId);
  const name = t?.name ?? node.techniqueId;
  const params = Object.entries(node.params)
    .map(([k, v]) => `${k}: ${v}`)
    .join(' · ');
  return params ? `${name} (${params})` : `${name} (default settings)`;
}

function ControlRow({
  control,
  onChange,
}: {
  control: ManualControl;
  onChange: (value: number | string | boolean) => void;
}) {
  const id = `fx-${control.techniqueId}-${control.param}`;
  const label = `${control.param}${control.unit ? ` (${control.unit})` : ''}${control.isDefault ? ' — default' : ''}`;
  if (control.widget === 'toggle') {
    return (
      <label htmlFor={id} className="flex min-h-11 items-center gap-2 text-sm font-medium text-[#111827]">
        <input
          id={id}
          type="checkbox"
          checked={Boolean(control.value)}
          onChange={(e) => onChange(e.target.checked)}
          className="h-5 w-5"
        />
        {label}
      </label>
    );
  }
  if (control.widget === 'select') {
    return (
      <div className="space-y-1">
        <label htmlFor={id} className="block text-sm font-medium text-[#111827]">{label}</label>
        <select
          id={id}
          value={String(control.value)}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 w-full border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827]"
        >
          {(control.options ?? []).map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
      </div>
    );
  }
  const min = control.min ?? 0;
  const max = control.max ?? 1;
  const step = max - min <= 2 ? 0.05 : max - min <= 20 ? 0.1 : 1;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-[#111827]">
        {label}:{' '}
        <span className="tabular-nums text-[#4F46E5]">
          {control.value}
          {control.unit && control.unit !== '0-1' ? control.unit : ''}
        </span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={Number(control.value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-h-11 w-full"
      />
    </div>
  );
}

export function EffectPresetPanel({
  initialNode,
  onRecipeChange,
}: {
  initialNode?: TechniqueNode | null;
  onRecipeChange?: (node: TechniqueNode) => void;
}) {
  const [techniqueId, setTechniqueId] = useState(
    initialNode && TECHNIQUE_BY_ID.has(initialNode.techniqueId) ? initialNode.techniqueId : 'zoom-transition',
  );
  const [controls, setControls] = useState<ManualControl[]>(() =>
    techniqueNodeToManualControls(
      initialNode && TECHNIQUE_BY_ID.has(initialNode.techniqueId)
        ? initialNode
        : { techniqueId: 'zoom-transition', params: {} },
    ),
  );
  const technique = TECHNIQUE_BY_ID.get(techniqueId)!;
  const node = useMemo(
    () => manualControlsToTechniqueNode(techniqueId, controls),
    [techniqueId, controls],
  );

  function pickTechnique(id: string) {
    setTechniqueId(id);
    const next = techniqueNodeToManualControls({ techniqueId: id, params: {} });
    setControls(next);
    onRecipeChange?.(manualControlsToTechniqueNode(id, next));
  }
  function updateControl(param: string, value: number | string | boolean) {
    const next = controls.map((c) =>
      c.param === param ? { ...c, value, isDefault: false } : c,
    );
    setControls(next);
    onRecipeChange?.(manualControlsToTechniqueNode(techniqueId, next));
  }

  const domains = useMemo(() => {
    const grouped = new Map<TechniqueDomain, typeof EDITING_TECHNIQUES>();
    for (const t of EDITING_TECHNIQUES) {
      grouped.set(t.domain, [...(grouped.get(t.domain) ?? []), t]);
    }
    return [...grouped.entries()];
  }, []);

  return (
    <div className="space-y-4">
      <h3 className="text-base font-semibold text-[#111827]">Technique you control by hand</h3>
      <p className="text-sm text-[#4B5563]">
        Pick any of the {EDITING_TECHNIQUES.length} editing techniques and adjust it the way you
        would in a video editor. Your settings become the exact recipe node the code method uses
        ({'{'}techniqueId, params{'}'}), shown below. Techniques marked “not yet executable” are
        recorded only — ProofCut cannot render them yet, and it will not pretend otherwise.
      </p>
      <div className="space-y-1">
        <label htmlFor="fx-technique" className="block text-sm font-medium text-[#111827]">
          Technique
        </label>
        <select
          id="fx-technique"
          value={techniqueId}
          onChange={(e) => pickTechnique(e.target.value)}
          className="min-h-11 w-full border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-sm text-[#111827]"
        >
          {domains.map(([domain, techniques]) => (
            <optgroup key={domain} label={DOMAIN_LABELS[domain]}>
              {techniques.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.execution.status === 'missing' ? ' (not yet executable)' : ''}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="space-y-1 border border-[#E5E7EB] bg-[#F7F7F8] p-3 text-sm text-[#4B5563]">
        <p>
          <strong className="text-[#111827]">{technique.name}.</strong> {technique.what}{' '}
          {technique.whenProsUseIt}
        </p>
        <p>
          <strong className="text-[#111827]">Evidence:</strong> {evidenceLabel(techniqueId)}
        </p>
        <p>
          <strong className="text-[#111827]">{EXECUTION_LABELS[technique.execution.status]}:</strong>{' '}
          {technique.execution.via}
        </p>
      </div>

      {controls.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {controls.map((c) => (
            <ControlRow key={c.param} control={c} onChange={(v) => updateControl(c.param, v)} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-[#4B5563]">
          This technique has no settings — choosing it is the whole control.
        </p>
      )}

      <div className="border border-[#E5E7EB] bg-[#F7F7F8] px-3 py-2">
        <p className="text-sm font-medium text-[#111827]">
          Your recipe step: <span className="text-[#4F46E5]">{techniqueSummary(node)}</span>
        </p>
        <details>
          <summary className="min-h-11 cursor-pointer text-sm font-medium text-[#111827]">
            Exact recipe node (for checking)
          </summary>
          <pre className="overflow-x-auto pb-2 text-xs text-[#4B5563]">
            {JSON.stringify(node, null, 2)}
          </pre>
        </details>
      </div>
      <p className="text-xs text-[#4B5563]">
        Techniques never change approval: you still approve every reel, captions stay separate
        from voiceover, and nothing posts automatically.
      </p>
    </div>
  );
}
