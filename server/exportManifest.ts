// Per-export rights/QA manifest (PR58). The manifest records exactly
// which assets an export used, their licence/attribution state, and
// the measured QA at render time. Delivery re-checks the manifest so
// rights/QA are enforced at the commercial boundary, not only render.
import { createHash } from 'node:crypto';
import { assetRightsGateForMode } from '../src/lib/personalMode';
import { exportQaGate } from '../src/lib/reviewFixRound2';
import type { ExportQaCheck } from '../src/lib/timelineEditor';
import type { RegistryEntry } from '../src/lib/assetRegistry';
import type { ProofCutMode } from '../src/lib/personalMode';

export interface ExportManifest {
  version: 1;
  createdAt: string;
  mode: ProofCutMode;
  assets: Array<{ id: string; licence: string; attribution?: string; commercialAllowed: boolean }>;
  qaChecks: ExportQaCheck[];
  fingerprint: string;
}

export function buildExportManifest(input: {
  mode: ProofCutMode;
  entries: RegistryEntry[];
  qaChecks: ExportQaCheck[];
  now?: Date;
}): ExportManifest {
  const assets = input.entries.map((e: any) => ({
    id: String(e.id ?? e.assetId ?? 'unknown'),
    licence: String(e.licence ?? e.license ?? 'unknown'),
    attribution: e.creditName ?? undefined,
    commercialAllowed: e.commercialAllowed !== false && !/unknown|non.?commercial|nc\b/i.test(String(e.licence ?? '')),
  }));
  const fingerprint = createHash('sha256')
    .update(JSON.stringify({ mode: input.mode, assets, qa: input.qaChecks }))
    .digest('hex');
  return {
    version: 1,
    createdAt: (input.now ?? new Date()).toISOString(),
    mode: input.mode,
    assets,
    qaChecks: input.qaChecks,
    fingerprint,
  };
}

export function manifestGate(manifest: ExportManifest, entries: RegistryEntry[]): { ok: boolean; blockedReasons: string[]; warnings: string[] } {
  const qa = exportQaGate(manifest.qaChecks);
  const rights = assetRightsGateForMode(manifest.mode, entries, true);
  const blocked = [...(manifest.mode === 'agency' ? qa.blockedReasons : []), ...rights.blockedReasons];
  const warnings = [...(manifest.mode === 'personal' ? qa.blockedReasons : []), ...(rights.warnings ?? [])];
  return { ok: blocked.length === 0, blockedReasons: blocked, warnings };
}
