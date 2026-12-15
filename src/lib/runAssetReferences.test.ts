import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  creatorOwnedMaterials,
  referencedAssetIdsForRun,
  sanitizedClaimedCreatorMaterialIds,
  selectUsedMaterialsForRun,
} from './runAssetReferences';

const materials = [
  { id: 'creator-note', origin: 'creator_original' },
  { id: 'stale-nc-stock', origin: 'licensed_stock' },
  { id: 'scene-stock', origin: 'licensed_stock' },
  { id: 'meme-card', origin: 'third_party_reference' },
  { id: 'music', origin: 'licensed_audio' },
] as const;

describe('run asset references', () => {
  test('only creator-original material is offered as creator-owned', () => {
    assert.deepEqual(
      creatorOwnedMaterials(materials).map((material) => material.id),
      ['creator-note'],
    );
  });

  test('model-claimed stale stock ids are not trusted as creator material', () => {
    assert.deepEqual(
      sanitizedClaimedCreatorMaterialIds(
        ['creator-note', 'stale-nc-stock', 'missing', 'creator-note'],
        materials,
      ),
      ['creator-note'],
    );
  });

  test('manifest references come from actual scenes, cards, music and creator material', () => {
    const run = {
      scenes: [{ visualAssetId: 'scene-stock' }, { visualAssetId: undefined }],
      rapidList: {
        points: [
          { cardAssetId: 'meme-card' },
          { cardAssetId: 'scene-stock' },
          { cardAssetId: undefined },
        ],
      },
      licensedMusicAssetId: 'music',
      musicTrack: { assetId: 'music' },
      // Regression from the 12 Dec re-test: an NC asset from an earlier run
      // was claimed again even though no scene/card/music referenced it.
      usedCreatorMaterialIds: ['creator-note', 'stale-nc-stock'],
    } as never;

    assert.deepEqual(referencedAssetIdsForRun(run, materials), [
      'scene-stock',
      'meme-card',
      'music',
      'creator-note',
    ]);
    assert.deepEqual(
      selectUsedMaterialsForRun(run, materials).map((material) => material.id),
      ['creator-note', 'scene-stock', 'meme-card', 'music'],
    );
  });

  test('direct references remain visible to rights gates even without a material record', () => {
    const run = {
      scenes: [{ visualAssetId: 'missing-scene-asset' }],
      rapidList: { points: [{ cardAssetId: 'missing-card-asset' }] },
      usedCreatorMaterialIds: ['missing-claimed-creator-asset'],
    } as never;

    assert.deepEqual(referencedAssetIdsForRun(run, []), [
      'missing-scene-asset',
      'missing-card-asset',
    ]);
  });
});
