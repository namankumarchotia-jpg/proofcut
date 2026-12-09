// Unified asset-registry view (Round 3, Worker 6 area): one honest list over
// materials / media sources / scene assets, with licence + attestation flags.
// Unknown licence is never commercial-allowed; credit is not permission.
import { commercialAllowedForLicence } from './rightsAttestation';

export interface RegistryEntry {
  id: string;
  title: string;
  origin: string;
  source: string;
  licence: string;
  commercialAllowed: boolean;
  creditName?: string;
  sourceUrl?: string;
  flags: string[];
}

interface LooseAsset {
  id?: string; title?: string; origin?: string; source?: string; licence?: string;
  commercialAllowed?: boolean; creatorCredit?: string; sourcePageUrl?: string;
  contentText?: string; tags?: string[];
}

export function toRegistryEntry(asset: LooseAsset): RegistryEntry {
  const licence = (asset.licence ?? '').trim() || 'licence unknown';
  const flags: string[] = [];
  const allowedByLicence = commercialAllowedForLicence(licence);
  if (licence.toLowerCase().includes('unknown')) flags.push('licence_unknown');
  if (asset.commercialAllowed === true && !allowedByLicence) flags.push('commercial_flag_overstates_licence');
  if (!(asset.contentText ?? '').includes('Rights:') && (asset.tags ?? []).some((t) => t.startsWith('rights_')) === false
      && ['licensed_stock'].includes(asset.origin ?? '')) flags.push('no_attestation_record');
  return {
    id: asset.id ?? 'unknown',
    title: asset.title ?? 'Untitled asset',
    origin: asset.origin ?? 'unknown',
    source: asset.source ?? 'unknown source',
    licence,
    // Registry never upgrades a licence: commercial only if licence says so.
    commercialAllowed: allowedByLicence && asset.commercialAllowed !== false,
    creditName: asset.creatorCredit,
    sourceUrl: asset.sourcePageUrl,
    flags,
  };
}

export function buildAssetRegistry(assets: LooseAsset[]): { entries: RegistryEntry[]; flagged: number } {
  const seen = new Set<string>();
  const entries: RegistryEntry[] = [];
  for (const asset of assets) {
    const entry = toRegistryEntry(asset);
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    entries.push(entry);
  }
  return { entries, flagged: entries.filter((e) => e.flags.length > 0).length };
}
