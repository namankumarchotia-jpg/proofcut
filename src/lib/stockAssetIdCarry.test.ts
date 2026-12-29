import test from 'node:test';
import assert from 'node:assert/strict';
import { assignEditingCraftToScenes } from './editingEffects';
import { buildStockLicencePicks } from './stockLicenceRecord';
import { buildLintInputs } from './lintInputs';
import { buildTechnicalChecks } from './critiqueRules';
import type { AssetProvenance, ReelScene } from '../types/studio';

/**
 * 18 Dec 2026 panel regression: both cells sourced one Wikimedia
 * stock scene, downloaded + verified the file, then lost the
 * scene's visualAssetId in assignEditingCraftToScenes (the prose
 * phone screen read the id's epoch-ms timestamp as a phone number).
 * The run recorded licence unknown / assetId null and render
 * refused 422 "missing a verified visual file" for a file that was
 * on disk. These fixtures mirror the two panel picks verbatim
 * (ids + licence labels from the workspace registry that day).
 */

function stockScene(overrides: Partial<ReelScene>): ReelScene {
  return {
    sceneNumber: 3,
    durationSec: 2.72,
    visualSourceType: 'licensed_stock',
    visualDescription: 'Person looking at a mobile banking app',
    onScreenCaption: 'year and earned one thousand',
    voiceoverLine: 'a year and earned one thousand six hundred rupees interest.',
    soundCue: 'Track',
    safeZoneNote: 'Keep caption in bottom third',
    visualIntent: 'literal',
    fallbackRung: 'candidate',
    ...overrides,
  };
}

function asset(overrides: Partial<AssetProvenance>): AssetProvenance {
  return {
    id: 'mat-stock-1797556060829-n04x',
    title: 'Mobile phone app everywhere',
    origin: 'licensed_stock',
    licence: 'CC0',
    commercialAllowed: true,
    mediaUrl: '/api/creators/creator_workspace/media/mat-stock-1797556060829-n04x.jpg',
    mediaKind: 'image',
    source: 'Wikimedia Image (https://commons.wikimedia.org/wiki/File:Mobile_phone_app_everywhere.jpg)',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Mobile_phone_app_everywhere.jpg',
    creatorCredit: 'Post-industrial Artefact',
    ...overrides,
  } as AssetProvenance;
}

test('finance panel pick: timestamp stock id + CC0 licence survive craft assignment verbatim', () => {
  const scene = stockScene({ visualAssetId: 'mat-stock-1797556060829-n04x' });
  const [out] = assignEditingCraftToScenes({ scenes: [scene], karaokeStyle: 'quiet_11pm' });
  assert.equal(out.visualAssetId, 'mat-stock-1797556060829-n04x');
  assert.equal(out.visualSourceType, 'licensed_stock');
  assert.equal(out.fallbackRung, 'candidate');

  const picks = buildStockLicencePicks({ scenes: [out], assets: [asset({})] });
  assert.equal(picks.length, 1);
  assert.equal(picks[0].assetId, 'mat-stock-1797556060829-n04x');
  assert.equal(picks[0].licence, 'CC0');
  assert.equal(picks[0].licenceUnknown, false);
  assert.equal(picks[0].commercialAllowed, true);
  assert.equal(picks[0].creatorCredit, 'Post-industrial Artefact');
});

test('fitness panel pick: timestamp stock id + CC BY-SA 2.0 licence survive craft assignment verbatim', () => {
  const scene = stockScene({
    sceneNumber: 2,
    visualAssetId: 'mat-stock-1797556300656-9icj',
    onScreenCaption: 'Stop lifting',
    voiceoverLine: 'Stop lifting your heels.',
    visualDescription: 'Beginner athlete heels lifting off the ground.',
  });
  const [out] = assignEditingCraftToScenes({ scenes: [scene], karaokeStyle: 'quiet_11pm' });
  assert.equal(out.visualAssetId, 'mat-stock-1797556300656-9icj');
  assert.equal(out.visualSourceType, 'licensed_stock');

  const picks = buildStockLicencePicks({
    scenes: [out],
    assets: [asset({
      id: 'mat-stock-1797556300656-9icj',
      licence: 'CC BY-SA 2.0',
      mediaUrl: '/api/creators/creator_workspace/media/mat-stock-1797556300656-9icj.jpg',
    })],
  });
  assert.equal(picks.length, 1);
  assert.equal(picks[0].assetId, 'mat-stock-1797556300656-9icj');
  assert.equal(picks[0].licence, 'CC BY-SA 2.0');
  assert.equal(picks[0].licenceUnknown, false);
});

test('creator/premise timestamp ids are carried, not phone-screened', () => {
  for (const id of ['asset-1797556060829-ab12cd34', 'mat-creator-1797556060829-abc12']) {
    const [out] = assignEditingCraftToScenes({
      scenes: [stockScene({ visualAssetId: id, visualSourceType: 'creator_original', fallbackRung: 'creator' })],
      karaokeStyle: 'quiet_11pm',
    });
    assert.equal(out.visualAssetId, id);
    assert.equal(out.visualSourceType, 'creator_original');
  }
});

test('licence unknown is preserved as unknown, never cleared, with the id carried', () => {
  const scene = stockScene({
    visualAssetId: 'mat-stock-1797556115609-a5tz',
    visualSourceType: 'third_party_reference' as ReelScene['visualSourceType'],
    fallbackRung: 'youtube',
  });
  const [out] = assignEditingCraftToScenes({ scenes: [scene], karaokeStyle: 'quiet_11pm' });
  assert.equal(out.visualAssetId, 'mat-stock-1797556115609-a5tz');

  const picks = buildStockLicencePicks({
    scenes: [out],
    assets: [asset({
      id: 'mat-stock-1797556115609-a5tz',
      origin: 'third_party_reference' as AssetProvenance['origin'],
      licence: 'licence unknown',
      commercialAllowed: false,
    })],
  });
  assert.equal(picks.length, 1);
  assert.equal(picks[0].assetId, 'mat-stock-1797556115609-a5tz');
  assert.equal(picks[0].licence, 'licence unknown');
  assert.equal(picks[0].licenceUnknown, true);
  assert.equal(picks[0].commercialAllowed, false);
});

test('malformed asset id is withheld and the scene demotes to a text card, never orphaned stock', () => {
  for (const bad of [
    '9876543210', // whole-id phone shape
    'someone@example.com',
    'mat-stock-1797556060829-n04x\u200b', // invisible split
    'guaranteed-cleared-asset',
    'has spaces in it',
    1234567890123 as unknown as string, // non-string
  ]) {
    const [out] = assignEditingCraftToScenes({
      scenes: [stockScene({ visualAssetId: bad })],
      karaokeStyle: 'quiet_11pm',
    });
    assert.equal(out.visualAssetId, undefined, String(bad));
    assert.equal(out.visualSourceType, 'text_card', String(bad));
    assert.equal(out.fallbackRung, 'text_card', String(bad));
    assert.equal(out.visualIntent, 'textCard', String(bad));
  }
});

test('lint inputs resolve the timestamp-id asset (tags carried, not phone-screened)', () => {
  const scene = stockScene({ visualAssetId: 'mat-stock-1797556060829-n04x' });
  const inputs = buildLintInputs({
    scenes: [scene],
    materials: [asset({ tags: ['phone', 'app'] } as Partial<AssetProvenance>)],
    recipe: { caption: { style: 'typewriter' } } as never,
    voiceTimingSource: 'none',
    hasVoiceTrack: false,
    isAssetVerified: () => true,
  });
  assert.equal(inputs.length, 1);
  assert.deepEqual(inputs[0].assetTags, ['phone', 'app']);
  assert.equal(inputs[0].assetVerified, true);
});

test('technical checks do not flag a sourced timestamp-id scene/material corrupt', () => {
  const scene = stockScene({ visualAssetId: 'mat-stock-1797556060829-n04x' });
  const tech = buildTechnicalChecks({
    scenes: [scene],
    hasLicensedMusic: false,
    usedMaterials: [asset({})],
  });
  const integrity = tech.checks.find((c) => c.id === 'input-integrity');
  assert.equal(integrity, undefined, JSON.stringify(tech.checks));
});

test('prose screen still withholds a phone caption while the stock id is carried', () => {
  const [out] = assignEditingCraftToScenes({
    scenes: [stockScene({
      visualAssetId: 'mat-stock-1797556060829-n04x',
      onScreenCaption: 'call 9876543210 now',
    })],
    karaokeStyle: 'quiet_11pm',
  });
  assert.equal(out.onScreenCaption, '');
  assert.equal(out.visualAssetId, 'mat-stock-1797556060829-n04x');
  assert.equal(out.visualSourceType, 'licensed_stock');
});
