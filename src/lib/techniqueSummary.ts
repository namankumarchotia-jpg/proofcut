/**
 * Plain-form summary of a manual technique recipe node. Lives in lib
 * (not EffectPresetPanel) so Studio can show the chosen technique in a
 * collapsed-panel summary without statically importing the whole panel —
 * the panel itself is lazy-loaded (v4 bundle split).
 */
import { TECHNIQUE_BY_ID } from '../data/editingTaxonomy';
import type { TechniqueNode } from './editPlan';

export function techniqueSummary(node: TechniqueNode): string {
  const t = TECHNIQUE_BY_ID.get(node.techniqueId);
  const name = t?.name ?? node.techniqueId;
  const params = Object.entries(node.params)
    .map(([k, v]) => `${k}: ${v}`)
    .join(' · ');
  return params ? `${name} (${params})` : `${name} (default settings)`;
}
