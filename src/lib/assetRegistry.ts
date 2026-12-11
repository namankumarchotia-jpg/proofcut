// Unified asset-registry view (Round 3, Worker 6 area): one honest list over
// materials / scene assets, with licence flags.
// Unknown licence is never commercial-allowed.
//
// PR59 immutable asset identity, fail-closed: an asset's identity is
// (id + origin + source + licence + credit + sourceUrl). Missing id,
// the placeholder id "unknown", or two assets claiming one id with
// different identity all flag the entry and force commercialAllowed
// false — identity ambiguity can never upgrade rights. identityHash
// is a stable non-cryptographic fingerprint of the identity fields
// (server manifests additionally SHA-256 the canonical record).

export interface RegistryEntry {
  id: string;
  title: string;
  origin: string;
  source: string;
  licence: string;
  commercialAllowed: boolean;
  creditName?: string;
  sourceUrl?: string;
  identityHash: string;
  flags: string[];
}

interface LooseAsset {
  id?: string; title?: string; origin?: string; source?: string; licence?: string;
  commercialAllowed?: boolean; creatorCredit?: string; sourcePageUrl?: string;
  contentText?: string; tags?: string[];
}

export function assetIdentityHash(asset: LooseAsset): string {
  const canonical = [
    asset.id ?? '', asset.origin ?? '', asset.source ?? '',
    (asset.licence ?? '').trim().toLowerCase(), asset.creatorCredit ?? '',
    asset.sourcePageUrl ?? '',
  ].join('\u0000');
  // FNV-1a 64-bit (two 32-bit lanes) — stable across client/server.
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i++) {
    const c = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x811c9dc5) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function toRegistryEntry(asset: LooseAsset): RegistryEntry {
  const licence = (asset.licence ?? '').trim() || 'licence unknown';
  const flags: string[] = [];
  const id = (asset.id ?? '').trim();
  const identityOk = id.length > 0 && id !== 'unknown';
  if (!identityOk) flags.push('asset_identity_missing');
  const allowedByLicence = /cc0|cc[-\s]by(?![-\s](nc|nd))|pixabay|pexels/i.test(licence);
  if (licence.toLowerCase().includes('unknown')) flags.push('licence_unknown');
  if (asset.commercialAllowed === true && !allowedByLicence) flags.push('commercial_flag_overstates_licence');
  return {
    id: identityOk ? id : 'unknown',
    title: asset.title ?? 'Untitled asset',
    origin: asset.origin ?? 'unknown',
    source: asset.source ?? 'unknown source',
    licence,
    // Registry never upgrades a licence, and never trusts an
    // unidentified asset: commercial only if licence says so AND
    // identity is present.
    commercialAllowed: identityOk && allowedByLicence && asset.commercialAllowed !== false,
    creditName: asset.creatorCredit,
    sourceUrl: asset.sourcePageUrl,
    identityHash: assetIdentityHash(asset),
    flags,
  };
}

export function buildAssetRegistry(assets: LooseAsset[]): { entries: RegistryEntry[]; flagged: number } {
  const byId = new Map<string, RegistryEntry>();
  const entries: RegistryEntry[] = [];
  for (const asset of assets) {
    const entry = toRegistryEntry(asset);
    const prior = byId.get(entry.id);
    if (prior) {
      // Same id claimed twice: identical identity dedupes; differing
      // identity is ambiguity — flag and fail closed, never merge.
      if (prior.identityHash !== entry.identityHash) {
        if (!prior.flags.includes('asset_identity_conflict')) prior.flags.push('asset_identity_conflict');
        prior.commercialAllowed = false;
      }
      continue;
    }
    byId.set(entry.id, entry);
    entries.push(entry);
  }
  return { entries, flagged: entries.filter((e) => e.flags.length > 0).length };
}
