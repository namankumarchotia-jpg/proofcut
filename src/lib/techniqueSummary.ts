/**
 * Plain-form summary of a manual technique recipe node. Lives in lib
 * (not EffectPresetPanel) so Studio can show the chosen technique in a
 * collapsed-panel summary without statically importing the whole panel —
 * the panel itself is lazy-loaded (v4 bundle split).
 *
 * Batch 75 owner fix (batch74 hunt #4): only a known technique with
 * validated, bounded params is summarised. A forged guarantee
 * clearance id, phone param, unknown key, NaN/out-of-range value
 * or 100k-char value yields a generic withheld summary — nothing
 * forged is ever echoed. Throwing getters fail closed the same way.
 */
import { TECHNIQUE_BY_ID } from '../data/editingTaxonomy';
import type { TechniqueNode } from './editPlan';

const WITHHELD = 'Technique summary withheld — approval is still required';
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function techniqueSummary(node: TechniqueNode): string {
  try {
    if (!isRec(node) || typeof node.techniqueId !== 'string'
      || !isRec(node.params) || Object.keys(node.params).length > 20) {
      return WITHHELD;
    }
    const tech = TECHNIQUE_BY_ID.get(node.techniqueId);
    if (!tech) return WITHHELD;
    const parts: string[] = [];
    for (const [key, value] of Object.entries(node.params)) {
      const spec = tech.params.find((p) => p.name === key);
      if (!spec) return WITHHELD;
      if (spec.type === 'number') {
        if (typeof value !== 'number' || !Number.isFinite(value)
          || value < (spec.min ?? -1e6) || value > (spec.max ?? 1e6)) {
          return WITHHELD;
        }
      } else if (spec.type === 'boolean') {
        if (typeof value !== 'boolean') return WITHHELD;
      } else if (typeof value !== 'string'
        || !(spec.options ?? []).includes(value)) {
        return WITHHELD;
      }
      parts.push(`${key}: ${value}`);
    }
    const summary = parts.length
      ? `${tech.name} (${parts.join(' · ')})`
      : `${tech.name} (default settings)`;
    return summary.length <= 500 ? summary : WITHHELD;
  } catch {
    return WITHHELD;
  }
}
