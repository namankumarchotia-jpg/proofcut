// Authoritative per-export manifest (PR58, hardened PR59).
//
// PR59 changes, closing the ChatGPT audit gaps:
// - Built BEFORE rendering from the assets the run actually references
//   (usedCreatorMaterialIds + scene visualAssetIds), not every
//   material in the workspace — an unused restricted item no longer
//   false-blocks, and a used-but-unregistered item is recorded as
//   missing and blocks agency export (fail closed).
// - Persisted on the run (pendingExportManifest pre-render,
//   lastExport.manifest after) with output filename + SHA-256 of the
//   rendered file, so delivery can re-verify exactly what was made.
// - Delivery recheck (manifestGate + fingerprint + file hash): if an
//   asset's identity changed after the manifest was sealed, or the
//   file bytes differ, agency delivery blocks. Personal warns.
import { createHash } from 'node:crypto';
import { assetRightsGateForMode } from '../src/lib/personalMode';
import { exportQaGate } from '../src/lib/reviewFixRound2';
import type { ExportQaCheck } from '../src/lib/timelineEditor';
import type { RegistryEntry } from '../src/lib/assetRegistry';
import type { ProofCutMode } from '../src/lib/personalMode';

export interface ExportManifestAsset {
  id: string;
  licence: string;
  attribution?: string;
  commercialAllowed: boolean;
  identityHash: string;
  /** SHA-256 of canonical identity record. */
  identitySha256: string;
  flags: string[];
}

export interface ExportManifest {
  version: 2;
  createdAt: string;
  mode: ProofCutMode;
  assets: ExportManifestAsset[];
  /** Referenced asset ids with no registry entry — fail closed. */
  missingAssetIds: string[];
  qaChecks: ExportQaCheck[];
  fingerprint: string;
  outputFilename?: string;
  outputSha256?: string;
  finalizedAt?: string;
}

function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

function fingerprintOf(m: Omit<ExportManifest, 'fingerprint'>): string {
  return sha256(JSON.stringify({
    v: m.version, mode: m.mode, assets: m.assets,
    missing: m.missingAssetIds, qa: m.qaChecks,
    out: m.outputFilename ?? null, outHash: m.outputSha256 ?? null,
  }));
}

export function buildExportManifest(input: {
  mode: ProofCutMode;
  entries: RegistryEntry[];
  /** Assets this export actually uses. Omit = all entries (legacy). */
  referencedAssetIds?: string[];
  qaChecks: ExportQaCheck[];
  now?: Date;
}): ExportManifest {
  const byId = new Map(input.entries.map((e) => [e.id, e]));
  const referenced = input.referencedAssetIds
    ? [...new Set(input.referencedAssetIds.filter(Boolean))]
    : input.entries.map((e) => e.id);
  const assets: ExportManifestAsset[] = [];
  const missingAssetIds: string[] = [];
  for (const id of referenced) {
    const e = byId.get(id);
    if (!e) { missingAssetIds.push(id); continue; }
    assets.push({
      id: e.id,
      licence: e.licence,
      attribution: e.creditName ?? undefined,
      commercialAllowed: e.commercialAllowed,
      identityHash: e.identityHash ?? '',
      identitySha256: sha256(JSON.stringify({
        id: e.id, origin: e.origin, source: e.source, licence: e.licence,
        credit: e.creditName ?? null, sourceUrl: e.sourceUrl ?? null,
      })),
      flags: [...(e.flags ?? [])],
    });
  }
  const base: Omit<ExportManifest, 'fingerprint'> = {
    version: 2,
    createdAt: (input.now ?? new Date()).toISOString(),
    mode: input.mode,
    assets,
    missingAssetIds,
    qaChecks: input.qaChecks,
  };
  return { ...base, fingerprint: fingerprintOf(base) };
}

/** Seal the manifest with measured QA + output identity after render. */
export function finalizeExportManifest(
  manifest: ExportManifest,
  input: { outputFilename: string; outputSha256: string; qaChecks: ExportQaCheck[]; now?: Date },
): ExportManifest {
  const base: Omit<ExportManifest, 'fingerprint'> = {
    ...manifest,
    qaChecks: input.qaChecks,
    outputFilename: input.outputFilename,
    outputSha256: input.outputSha256,
    finalizedAt: (input.now ?? new Date()).toISOString(),
  };
  return { ...base, fingerprint: fingerprintOf(base) };
}

export function verifyManifestFingerprint(manifest: ExportManifest): boolean {
  if (!manifest || manifest.version !== 2 || !manifest.fingerprint) return false;
  const { fingerprint, ...rest } = manifest;
  return fingerprintOf(rest as Omit<ExportManifest, 'fingerprint'>) === fingerprint;
}

export function manifestGate(
  manifest: ExportManifest,
  currentEntries: RegistryEntry[],
  opts: { fileSha256?: string } = {},
): { ok: boolean; blockedReasons: string[]; warnings: string[] } {
  const blocked: string[] = [];
  const warnings: string[] = [];
  const agency = manifest.mode === 'agency';
  const fail = (reason: string) => (agency ? blocked : warnings).push(reason);

  if (!verifyManifestFingerprint(manifest)) fail('Export manifest fingerprint does not verify — manifest was altered after sealing.');
  for (const id of manifest.missingAssetIds ?? []) {
    fail(`Referenced asset "${id}" has no registry identity — blocked until rights/identity are recorded.`);
  }
  // Identity drift: asset mutated or deleted after manifest sealed.
  const current = new Map(currentEntries.map((e) => [e.id, e]));
  for (const asset of manifest.assets) {
    const nowEntry = current.get(asset.id);
    if (!nowEntry) { fail(`Asset "${asset.id}" was removed after the export manifest was sealed.`); continue; }
    if ((nowEntry.identityHash ?? '') !== asset.identityHash) {
      fail(`Asset "${asset.id}" identity changed after the export manifest was sealed (licence/source/credit edited). Re-export to reseal.`);
    }
  }
  if (manifest.outputSha256 && opts.fileSha256 && manifest.outputSha256 !== opts.fileSha256) {
    fail('Delivered file bytes do not match the export manifest SHA-256.');
  }
  const qa = exportQaGate(manifest.qaChecks);
  const rights = assetRightsGateForMode(
    manifest.mode,
    manifest.assets.map((a) => ({
      id: a.id, title: a.id, origin: '', source: '', licence: a.licence,
      commercialAllowed: a.commercialAllowed, creditName: a.attribution,
      identityHash: a.identityHash, flags: a.flags,
    })),
    true,
  );
  blocked.push(...(agency ? qa.blockedReasons : []), ...rights.blockedReasons);
  warnings.push(...(agency ? [] : qa.blockedReasons), ...(rights.warnings ?? []));
  return { ok: blocked.length === 0, blockedReasons: blocked, warnings };
}
