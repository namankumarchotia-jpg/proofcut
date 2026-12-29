/**
 * Manual <-> code conversion for edit-plan technique nodes.
 *
 * The same technique+params must be representable as (a) manual control
 * state — the sliders/selects/toggles a Studio panel would render, with
 * ranges/defaults from the taxonomy param specs — and (b) a recipe node
 * in the edit-plan DSL. Conversion is lossless and round-trip tested for
 * every technique that has params; techniques without params convert to
 * an empty control set (presence is the control).
 *
 * Batch 75 owner fix (batch74 hunt #3): param values are validated
 * against the taxonomy at source — NaN/Infinity, a guarantee phone
 * string for a number param, forged enum/boolean values and unknown
 * param keys throw a generic error that never echoes the forged
 * technique id or value. Finite out-of-range slider values still
 * clamp, controls are bounded, and throwing getters fail closed
 * with the same generic error.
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

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
// Generic on purpose: the forged id/value is never echoed.
const invalid = (): Error => new Error('Unknown or invalid technique');

/**
 * Validate one value against its taxonomy spec. Finite numbers
 * clamp into range (slider semantics); anything else forged —
 * NaN, Infinity, a string for a number param, an unknown enum,
 * a non-boolean toggle — is invalid.
 */
function validatedValue(
  spec: TechniqueParam,
  value: unknown,
): number | string | boolean | null {
  if (spec.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    let v = value;
    if (spec.min !== undefined) v = Math.max(spec.min, v);
    if (spec.max !== undefined) v = Math.min(spec.max, v);
    return v;
  }
  if (spec.type === 'boolean') {
    return typeof value === 'boolean' ? value : null;
  }
  return typeof value === 'string' && (spec.options ?? []).includes(value)
    ? value : null;
}

export function techniqueNodeToManualControls(node: TechniqueNode): ManualControl[] {
  try {
    if (!isRec(node) || typeof node.techniqueId !== 'string'
      || !isRec(node.params) || Object.keys(node.params).length > 20) {
      throw invalid();
    }
    const tech = TECHNIQUE_BY_ID.get(node.techniqueId);
    if (!tech) throw invalid();
    const known = new Set(tech.params.map((p) => p.name));
    if (Object.keys(node.params).some((k) => !known.has(k))) throw invalid();
    return tech.params.map((spec) => {
      const present = spec.name in node.params;
      const raw = present ? node.params[spec.name] : spec.default;
      const value = validatedValue(spec, raw);
      if (value === null) throw invalid();
      return {
        techniqueId: tech.id,
        param: spec.name,
        widget: spec.control,
        value,
        min: spec.min,
        max: spec.max,
        unit: spec.unit,
        options: spec.options,
        isDefault: !present,
      };
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'Unknown or invalid technique') throw err;
    throw invalid();
  }
}

/**
 * Inverse: manual controls back to a recipe node. Values equal to the
 * taxonomy default are omitted, so a node authored in code with explicit
 * defaults and the same node authored via untouched manual controls
 * canonicalise identically (important for approval hash-binding).
 * Out-of-range slider values are clamped, as a real slider would.
 * Forged values (NaN, a string for a number param, unknown enum)
 * throw generically instead of being kept by a clamp no-op.
 */
export function manualControlsToTechniqueNode(
  techniqueId: string,
  controls: ManualControl[]
): TechniqueNode {
  try {
    if (typeof techniqueId !== 'string' || !Array.isArray(controls)
      || controls.length > 50) {
      throw invalid();
    }
    const tech = TECHNIQUE_BY_ID.get(techniqueId);
    if (!tech) throw invalid();
    const params: TechniqueNode['params'] = {};
    for (const spec of tech.params) {
      const control = controls.find((c) => isRec(c) && c.param === spec.name);
      if (!control) continue;
      const value = validatedValue(spec, control.value);
      if (value === null) throw invalid();
      if (value !== spec.default) params[spec.name] = value;
    }
    return { techniqueId, params };
  } catch (err) {
    if (err instanceof Error && err.message === 'Unknown or invalid technique') throw err;
    throw invalid();
  }
}

/** Node with explicit defaults stripped — the canonical authored form. */
export function normalizeTechniqueNode(node: TechniqueNode): TechniqueNode {
  try {
    if (!isRec(node) || typeof node.techniqueId !== 'string') throw invalid();
    return manualControlsToTechniqueNode(node.techniqueId, techniqueNodeToManualControls(node));
  } catch (err) {
    if (err instanceof Error && err.message === 'Unknown or invalid technique') throw err;
    throw invalid();
  }
}
