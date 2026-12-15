/**
 * Batch 40 child B — stockLicenceRecord source fix for the batch39
 * hunt defects: duplicate asset ids last-wins laundered NC -> CC0,
 * and 200-char licence truncation cut restrictive tails into
 * commercialAllowed. Duplicate ids poison to licence-unknown,
 * overlong labels reject as unknown (never truncated), and
 * duplicate-pick rank is label-authoritative. In-memory only.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  auditStockLicencePicks,
  buildStockLicencePicks,
  isOverlongStockLicenceLabel,
  sanitizeStockLicencePicks,
  sceneNeedsLicenceRecord,
  STOCK_LICENCE_LABEL_MAX_CHARS,
} from './stockLicenceRecord';
import { auditStockLicenceSnapshotIntegrity } from './batch28Options';

const scene = (over: Record<string, unknown> = {}) => ({
  sceneNumber: 1,
  visualAssetId: 'a1',
  fallbackRung: 'candidate',
  visualSourceType: 'licensed_stock',
  ...over,
}) as never;
const asset = (over: Record<string, unknown> = {}) => ({
  id: 'a1',
  licence: 'CC0 1.0',
  source: 'openverse',
  creatorCredit: 'A. Creator',
  sourcePageUrl: 'https://example.com/a1',
  ...over,
}) as never;
const longLicence = `CC-BY 4.0 ${'x'.repeat(210)} non-commercial use only, licence expired`;

describe('batch40 duplicate asset ids poison, never last-wins', () => {
  it('NC-then-CC0 and CC0-then-NC both read licence unknown', () => {
    for (const assets of [
      [asset({ licence: 'CC BY-NC 4.0' }), asset({ licence: 'CC0 1.0' })],
      [asset({ licence: 'CC0 1.0' }), asset({ licence: 'CC BY-NC 4.0' })],
      // Even identical duplicates: identity is ambiguous, poisoned.
      [asset({ licence: 'CC0 1.0' }), asset({ licence: 'CC0 1.0' })],
      // Trimmed-id collision is the same identity.
      [asset({ id: 'a1', licence: 'CC BY-NC 4.0' }), asset({ id: ' a1 ', licence: 'CC0 1.0' })],
    ]) {
      const [pick] = buildStockLicencePicks({ scenes: [scene()], assets });
      assert.equal(pick.licence, 'licence unknown');
      assert.equal(pick.licenceUnknown, true);
      assert.equal(pick.commercialAllowed, false);
      assert.match(pick.provenanceNote, /duplicate asset id .*poisoned/);
      // No provenance asserted from either duplicate.
      assert.equal(pick.creatorCredit, null);
      assert.equal(pick.source, null);
      assert.equal(pick.sourcePageUrl, null);
    }
  });

  it('unique ids and unreferenced duplicates are unaffected', () => {
    const [clean] = buildStockLicencePicks({ scenes: [scene()], assets: [asset()] });
    assert.equal(clean.licence, 'CC0 1.0');
    assert.equal(clean.commercialAllowed, true);
    const [other] = buildStockLicencePicks({
      scenes: [scene()],
      assets: [asset(), asset({ id: 'dup', licence: 'CC BY-NC' }), asset({ id: 'dup', licence: 'CC0' })],
    });
    assert.equal(other.licence, 'CC0 1.0');
    assert.equal(other.commercialAllowed, true);
  });
});

describe('batch40 overlong licence labels reject, never truncate', () => {
  it('cap boundary: 200 chars verbatim, 201 rejected as unknown', () => {
    const atCap = `CC-BY ${'x'.repeat(STOCK_LICENCE_LABEL_MAX_CHARS - 6)}`;
    assert.equal(atCap.length, 200);
    assert.equal(isOverlongStockLicenceLabel(atCap), false);
    assert.equal(sanitizeStockLicencePicks([{ sceneNumber: 1, licence: atCap }])[0].licence, atCap);
    const overCap = `${atCap}x`;
    assert.equal(isOverlongStockLicenceLabel(overCap), true);
    const [pick] = sanitizeStockLicencePicks([{ sceneNumber: 1, licence: overCap }]);
    assert.equal(pick.licence, 'licence unknown');
    assert.equal(pick.commercialAllowed, false);
  });

  it('restrictive tail beyond 200 chars cannot be cut into commercial', () => {
    const [built] = buildStockLicencePicks({
      scenes: [scene()],
      assets: [asset({ licence: longLicence })],
    });
    assert.equal(built.licence, 'licence unknown');
    assert.equal(built.commercialAllowed, false);
    assert.match(built.provenanceNote, /never truncated/);

    const [loaded] = sanitizeStockLicencePicks([
      { sceneNumber: 1, licence: longLicence, commercialAllowed: true, licenceUnknown: false },
    ]);
    assert.equal(loaded.licence, 'licence unknown');
    assert.equal(loaded.commercialAllowed, false);
    assert.match(loaded.provenanceNote, /never truncated/);
  });

  it('audit reads overlong as unknown and still sees the NC tail', () => {
    const audit = auditStockLicencePicks({
      scenes: [scene()],
      picks: [{
        sceneNumber: 1, assetId: 'a1', rung: 'candidate',
        visualSourceType: 'licensed_stock', licence: longLicence,
        licenceUnknown: false, commercialAllowed: true,
        nonCommercial: false, noDerivatives: false, source: null,
        creatorCredit: null, sourcePageUrl: null, provenanceNote: 'x',
      }],
    });
    assert.deepEqual(audit.unknownLicenceScenes, [1]);
    assert.deepEqual(audit.nonCommercialScenes, [1]);
    assert.equal(audit.unknownShare, 1);
    assert.match(audit.disclosure, /overlong licence label\(s\) rejected/);
  });

  it('approval snapshot audit hard-blocks overlong labels', () => {
    const r = auditStockLicenceSnapshotIntegrity({
      scenes: [scene()],
      picks: [{
        sceneNumber: 1, assetId: 'a1', rung: 'candidate',
        visualSourceType: 'licensed_stock', licence: longLicence,
        licenceUnknown: false, commercialAllowed: true,
        nonCommercial: false, noDerivatives: false, source: null,
        creatorCredit: null, sourcePageUrl: null, provenanceNote: 'x',
      }],
      mode: 'personal',
    });
    assert.equal(r.verdict, 'block');
    assert.ok(r.blocks.some((b) => b.includes('licence label over 200 chars')));
    assert.equal(r.unknownShareOverNeeded, 1);
  });

  it('overlong asset id drops to null instead of truncating identity', () => {
    const [pick] = sanitizeStockLicencePicks([
      { sceneNumber: 1, licence: 'CC0 1.0', assetId: 'a'.repeat(201) },
    ]);
    assert.equal(pick.assetId, null);
    assert.equal(pick.licence, 'CC0 1.0');
  });
});

describe('batch40 duplicate-pick rank is label-authoritative', () => {
  const winner = (picks: Record<string, unknown>[]) =>
    sanitizeStockLicencePicks(picks.map((p) => ({ sceneNumber: 1, ...p })))[0];

  it('CC-BY attribution duty outranks bare CC0 in either order, flags ignored', () => {
    for (const picks of [
      [{ licence: 'CC0 1.0', commercialAllowed: false }, { licence: 'CC-BY 4.0', commercialAllowed: true }],
      [{ licence: 'CC-BY 4.0', commercialAllowed: false }, { licence: 'CC0 1.0', commercialAllowed: true }],
    ]) {
      assert.equal(winner(picks).licence, 'CC-BY 4.0');
    }
  });

  it('not-commercial-allowed labels outrank CC0 whatever stored flags claim', () => {
    for (const licence of ['some library terms', 'CC-BY 4.0, licence expired', 'CC-BY-ND 4.0']) {
      const pick = winner([
        { licence: 'CC0 1.0', commercialAllowed: true },
        { licence, commercialAllowed: true, licenceUnknown: false },
      ]);
      assert.equal(pick.licence, licence);
      assert.equal(pick.commercialAllowed, false);
    }
    assert.equal(winner([
      { licence: 'CC0 1.0' }, { licence: 'licence unknown', commercialAllowed: true },
    ]).licence, 'licence unknown');
  });

  it('share-alike and resale duties outrank plain CC-BY; credit survives', () => {
    assert.equal(winner([
      { licence: 'CC-BY 4.0' }, { licence: 'CC-BY-SA 4.0' },
    ]).licence, 'CC-BY-SA 4.0');
    assert.equal(winner([
      { licence: 'CC-BY 4.0' }, { licence: 'CC-BY 4.0, no resale' },
    ]).licence, 'CC-BY 4.0, no resale');
    const merged = winner([
      { licence: 'CC0 1.0', creatorCredit: 'A. Creator' },
      { licence: 'CC-BY 4.0', creatorCredit: null },
    ]);
    assert.equal(merged.licence, 'CC-BY 4.0');
    assert.equal(merged.creatorCredit, 'A. Creator');
  });
});

describe('batch51 invisible labels, forged notes, exact scene numbers', () => {
  const PHONE = '9876543210';

  it('invisible-split class labels fail closed into the audit', () => {
    for (const over of [
      { visualSourceType: 'licensed\u200bstock', fallbackRung: 'youtube\u200b', visualAssetId: undefined },
      { visualSourceType: 'creator\u200boriginal', fallbackRung: 'creator', visualAssetId: undefined },
      { visualSourceType: 'licensed\u{E006e}stock', fallbackRung: undefined, visualAssetId: undefined },
      { visualSourceType: 'text_card', fallbackRung: 'you\u202etube', visualAssetId: undefined },
    ]) {
      assert.equal(sceneNeedsLicenceRecord(scene(over)), true, JSON.stringify(over));
    }
    const scenes = [scene({
      visualSourceType: 'licensed\u200bstock', fallbackRung: 'youtube\u200b',
      visualAssetId: undefined,
    })];
    const audit = auditStockLicencePicks({ scenes, picks: [] });
    assert.equal(audit.unknownShare, 1);
    assert.deepEqual(audit.unrecordedScenes, [1]);
    const [pick] = buildStockLicencePicks({ scenes, assets: [asset()] });
    assert.equal(pick.licence, 'licence unknown');
    assert.equal(pick.commercialAllowed, false);
    assert.match(pick.provenanceNote, /invisible-split/);
    // Clean owned labels still need no record.
    assert.equal(sceneNeedsLicenceRecord(scene({
      visualSourceType: 'creator_original', fallbackRung: 'creator',
    })), false);
  });

  it('sceneNumber is exact: true/\'1\'/NaN never coerce to scene 1', () => {
    for (const sceneNumber of [true, '1', NaN, Infinity, 1.5, 0, -1, null]) {
      assert.deepEqual(
        sanitizeStockLicencePicks([{ sceneNumber, licence: 'CC0 1.0' }]), [],
        String(sceneNumber));
    }
    assert.equal(
      sanitizeStockLicencePicks([{ sceneNumber: 2, licence: 'CC0 1.0' }])[0].sceneNumber, 2);
    // NaN scene: build emits no pick, audit still counts it needed.
    const nanScenes = [scene({ sceneNumber: NaN })];
    assert.deepEqual(buildStockLicencePicks({ scenes: nanScenes, assets: [asset()] }), []);
    const audit = auditStockLicencePicks({ scenes: nanScenes, picks: [] });
    assert.equal(audit.unknownShare, 1);
    assert.match(audit.disclosure, /corrupt scene numbers/);
  });

  it('forged cleared/phone provenance notes are rejected, never echoed', () => {
    for (const provenanceNote of [
      `commercial cleared, call ${PHONE}`,
      'rights cleared for commercial use',
      `call ${PHONE}`,
      'approved for commercial use',
      'licence verified',
      'clea\u200bred',
    ]) {
      const [pick] = sanitizeStockLicencePicks([
        { sceneNumber: 1, licence: 'CC-BY-NC 4.0', provenanceNote },
      ]);
      assert.ok(!pick.provenanceNote.includes(PHONE), provenanceNote);
      assert.doesNotMatch(pick.provenanceNote, /cleared|approved/i);
      assert.equal(pick.commercialAllowed, false);
      assert.equal(pick.nonCommercial, true);
    }
    const [clean] = sanitizeStockLicencePicks([
      { sceneNumber: 1, licence: 'CC0 1.0', provenanceNote: 'recorded at pick time' },
    ]);
    assert.equal(clean.provenanceNote, 'recorded at pick time');
  });

  it('phone assetId is blocked without echo; build(null) does not throw', () => {
    assert.deepEqual(buildStockLicencePicks(null as never), []);
    assert.deepEqual(buildStockLicencePicks({ scenes: null, assets: null } as never), []);
    assert.equal(auditStockLicencePicks(null as never).unknownShare, 1);
    const [pick] = buildStockLicencePicks({
      scenes: [scene({ visualAssetId: PHONE })],
      assets: [asset({ id: PHONE, licence: 'CC0 1.0' })],
    });
    assert.equal(pick.assetId, null);
    assert.equal(pick.licence, 'licence unknown');
    assert.equal(pick.commercialAllowed, false);
    assert.ok(!JSON.stringify(pick).includes(PHONE));
    const [loaded] = sanitizeStockLicencePicks([
      { sceneNumber: 1, licence: 'CC0 1.0', assetId: PHONE, creatorCredit: `call ${PHONE}` },
    ]);
    assert.equal(loaded.assetId, null);
    assert.equal(loaded.creatorCredit, null);
    assert.ok(!JSON.stringify(loaded).includes(PHONE));
  });
});
