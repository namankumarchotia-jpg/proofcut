/**
 * Manual <-> code conversion for edit-plan technique nodes.
 *
 * The same technique+params must be representable as (a) manual control
 * state — the sliders/selects/toggles a Studio panel would render, with
 * ranges/defaults from the taxonomy param specs — and (b) a recipe node
 * in the edit-plan DSL. Conversion is lossless and round-trip tested for
 * every technique that has params; techniques without params convert to
 * an empty control set (presence is the control).
 */
import { TECHNIQUE_BY_ID, type TechniqueParam } from '../data/editingTaxonomy';
import type { TechniqueNode } from './editPlan';

export interface ManualControl {
  techniqueId: string;
  param: string;
  widget: TechniqueParam['control'];
  value: number | string | boolean;
  min?: number;
  max?: number;
  unit?: string;
  options?: string[];
  /** True when the value came from the taxonomy default, not the node. */
  isDefault: boolean;
}

export function techniqueNodeToManualControls(node: TechniqueNode): ManualControl[] {
  const tech = TECHNIQUE_BY_ID.get(node.techniqueId);
  if (!tech) throw new Error(`Unknown technique "${node.techniqueId}"`);
  return tech.params.map((spec) => ({
    techniqueId: tech.id,
    param: spec.name,
    widget: spec.control,
    value: node.params[spec.name] ?? spec.default,
    min: spec.min,
    max: spec.max,
    unit: spec.unit,
    options: spec.options,
    isDefault: !(spec.name in node.params),
  }));
}

/**
 * Inverse: manual controls back to a recipe node. Values equal to the
 * taxonomy default are omitted, so a node authored in code with explicit
 * defaults and the same node authored via untouched manual controls
 * canonicalise identically (important for approval hash-binding).
 * Out-of-range slider values are clamped, as a real slider would.
 */
export function manualControlsToTechniqueNode(
  techniqueId: string,
  controls: ManualControl[]
): TechniqueNode {
  const tech = TECHNIQUE_BY_ID.get(techniqueId);
  if (!tech) throw new Error(`Unknown technique "${techniqueId}"`);
  const params: TechniqueNode['params'] = {};
  for (const spec of tech.params) {
    const control = controls.find((c) => c.param === spec.name);
    if (!control) continue;
    let value = control.value;
    if (spec.type === 'number' && typeof value === 'number') {
      if (spec.min !== undefined) value = Math.max(spec.min, value);
      if (spec.max !== undefined) value = Math.min(spec.max, value);
    }
    if (value !== spec.default) params[spec.name] = value;
  }
  return { techniqueId, params };
}

/** Node with explicit defaults stripped — the canonical authored form. */
export function normalizeTechniqueNode(node: TechniqueNode): TechniqueNode {
  return manualControlsToTechniqueNode(node.techniqueId, techniqueNodeToManualControls(node));
}
