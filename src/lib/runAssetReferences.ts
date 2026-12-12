import type { AssetProvenance, ReelRun } from '../types/studio';

/**
 * The single derivation for assets a reel actually uses.
 *
 * `usedCreatorMaterialIds` is model-authored during generation and can be
 * stale on older persisted runs. It is therefore only trusted for material
 * that is genuinely creator-owned. Scene visuals, rapid-list cards and music
 * are direct run references and are always included, even when their licence
 * is unknown or non-commercial: rights gates must see them and fail closed.
 */
export type RunAssetReferenceSource = Pick<
  ReelRun,
  'scenes' | 'usedCreatorMaterialIds' | 'licensedMusicAssetId' | 'musicTrack' | 'rapidList'
>;

export function creatorOwnedMaterials<T extends Pick<AssetProvenance, 'origin'>>(
  materials: readonly T[],
): T[] {
  return materials.filter((material) => material.origin === 'creator_original');
}

export function sanitizedClaimedCreatorMaterialIds(
  claimedIds: readonly string[] | null | undefined,
  materials: readonly Pick<AssetProvenance, 'id' | 'origin'>[],
): string[] {
  const creatorIds = new Set(
    materials
      .filter((material) => material.origin === 'creator_original')
      .map((material) => material.id),
  );
  return [...new Set((claimedIds ?? []).filter((id) => creatorIds.has(id)))];
}

export function referencedAssetIdsForRun(
  run: Partial<RunAssetReferenceSource> | null | undefined,
  materials: readonly Pick<AssetProvenance, 'id' | 'origin'>[] = [],
): string[] {
  if (!run) return [];

  const ids: Array<string | null | undefined> = [
    ...(run.scenes ?? []).map((scene) => scene.visualAssetId),
    ...(run.rapidList?.points ?? []).map((point) => point.cardAssetId),
    run.licensedMusicAssetId,
    run.musicTrack?.assetId,
    ...sanitizedClaimedCreatorMaterialIds(run.usedCreatorMaterialIds, materials),
  ];

  return [...new Set(ids.filter((id): id is string => Boolean(id)))];
}

export function selectUsedMaterialsForRun<T extends Pick<AssetProvenance, 'id' | 'origin'>>(
  run: Partial<RunAssetReferenceSource> | null | undefined,
  materials: readonly T[],
): T[] {
  const referenced = new Set(referencedAssetIdsForRun(run, materials));
  return materials.filter((material) => referenced.has(material.id));
}
