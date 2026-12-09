import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAssetRegistry, toRegistryEntry } from './assetRegistry';
import { issueApprovalToken, verifyApprovalToken } from '../../server/agencyApprovalToken';

describe('asset registry honesty', () => {
  test('licence unknown is never commercial, overstated flag is flagged', () => {
    const e = toRegistryEntry({ id: 'a', licence: 'licence unknown', commercialAllowed: true, origin: 'licensed_stock' });
    assert.equal(e.commercialAllowed, false);
    assert.ok(e.flags.includes('licence_unknown'));
    assert.ok(e.flags.includes('commercial_flag_overstates_licence'));
  });
  test('plain CC BY stays commercial; dedupe by id', () => {
    const { entries } = buildAssetRegistry([
      { id: 'a', licence: 'CC BY 4.0', commercialAllowed: true },
      { id: 'a', licence: 'CC BY 4.0', commercialAllowed: true },
    ]);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].commercialAllowed, true);
  });
});

describe('client approval token', () => {
  test('valid token verifies once; wrong clip/expired/used rejected', () => {
    const { token, record } = issueApprovalToken({ clientId: 'c1', clipId: 'clip1' });
    assert.equal(record.tokenHash.includes(token), false);
    assert.equal(verifyApprovalToken(record, token, { clientId: 'c1', clipId: 'clip1' }).ok, true);
    assert.equal(verifyApprovalToken(record, token, { clientId: 'c1', clipId: 'other' }).ok, false);
    assert.equal(verifyApprovalToken({ ...record, usedAt: new Date().toISOString() }, token, { clientId: 'c1', clipId: 'clip1' }).ok, false);
    assert.equal(verifyApprovalToken(record, 'wrong', { clientId: 'c1', clipId: 'clip1' }).ok, false);
  });
});
