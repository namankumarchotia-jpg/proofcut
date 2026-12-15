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
  test('plain CC BY with credit stays commercial; dedupe by id', () => {
    const { entries } = buildAssetRegistry([
      { id: 'a', licence: 'CC BY 4.0', commercialAllowed: true, creatorCredit: 'Jane' },
      { id: 'a', licence: 'CC BY 4.0', commercialAllowed: true, creatorCredit: 'Jane' },
    ]);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].commercialAllowed, true);
    assert.ok(entries[0].flags.includes('attribution_required'));
  });
  test('batch30: licence-regex bypasses fail closed via licenceRules', () => {
    for (const licence of ['CC BY_NC', 'CC BY / NC', 'not CC0', 'CC0 revoked', 'Pixabay editorial only']) {
      const e = toRegistryEntry({ id: 'x', licence, commercialAllowed: true, creatorCredit: 'Jane' });
      assert.equal(e.commercialAllowed, false, licence);
    }
  });
  test('batch30: Unknown identity, javascript: URL, BY credit / BY-SA obligations', () => {
    const unknown = toRegistryEntry({ id: 'Unknown', licence: 'CC0', commercialAllowed: true });
    assert.equal(unknown.id, 'unknown');
    assert.equal(unknown.commercialAllowed, false);
    assert.ok(unknown.flags.includes('asset_identity_missing'));
    const js = toRegistryEntry({ id: 'x', licence: 'CC0', sourcePageUrl: 'javascript:alert(1)' });
    assert.equal(js.sourceUrl, undefined);
    assert.equal(js.commercialAllowed, false);
    assert.ok(js.flags.includes('source_url_unsafe'));
    const noCredit = toRegistryEntry({ id: 'x', licence: 'CC BY 4.0', commercialAllowed: true });
    assert.equal(noCredit.commercialAllowed, false);
    assert.ok(noCredit.flags.includes('attribution_credit_missing'));
    const sa = toRegistryEntry({ id: 'x', licence: 'CC BY-SA 4.0', commercialAllowed: true, creatorCredit: 'Jane' });
    assert.equal(sa.commercialAllowed, true);
    assert.ok(sa.flags.includes('share_alike_obligation'));
    assert.ok(sa.flags.includes('attribution_required'));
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

describe('batch42 assetRegistry owner fixes', () => {
  test('restrictive/unknown prose caps commercial even with CC0', () => {
    for (const licence of ['CC0, do not sell this',
      'CC0 with model release unknown', 'CC0, resale prohibited',
      'CC BY 4.0, no resale']) {
      const e = toRegistryEntry({
        id: 'a', licence, commercialAllowed: true, creatorCredit: 'Jane',
      });
      assert.equal(e.commercialAllowed, false, licence);
    }
    const clean = toRegistryEntry({ id: 'a', licence: 'CC0', commercialAllowed: true });
    assert.equal(clean.commercialAllowed, true);
  });
  test('bidi credit, credential/http URLs refused; non-string degrades', () => {
    const bidi = toRegistryEntry({
      id: 'a', licence: 'CC BY 4.0', creatorCredit: '\u202eFake',
    });
    assert.equal(bidi.commercialAllowed, false);
    assert.ok(bidi.flags.includes('invisible_or_bidi_text'));
    for (const sourcePageUrl of ['https://user:pass@example.com/x',
      'http://example.com/x']) {
      const e = toRegistryEntry({ id: 'a', licence: 'CC0', sourcePageUrl });
      assert.equal(e.sourceUrl, undefined, sourcePageUrl);
      assert.equal(e.commercialAllowed, false, sourcePageUrl);
    }
    const ok = toRegistryEntry({
      id: 'a', licence: 'CC0', sourcePageUrl: 'https://example.com/x',
    });
    assert.equal(ok.commercialAllowed, true);
    assert.doesNotThrow(() =>
      toRegistryEntry({ id: 'a', licence: 123 } as never));
    assert.equal(toRegistryEntry(
      { id: 'a', licence: 'CC0', commercialAllowed: 'false' } as never,
    ).commercialAllowed, false);
  });
  test('case-variant duplicates ambiguous; empty registry unmeasured', () => {
    const dup = buildAssetRegistry([
      { id: 'A', licence: 'CC0' }, { id: 'a', licence: 'CC0' },
    ]);
    assert.equal(dup.entries.length, 2);
    assert.ok(dup.entries.every((e) => !e.commercialAllowed
      && e.flags.includes('asset_identity_conflict')));
    assert.equal(buildAssetRegistry([]).unmeasured, true);
    assert.equal(buildAssetRegistry(null as never).unmeasured, true);
    assert.equal(buildAssetRegistry([{ id: 'a', licence: 'CC0' }]).unmeasured, false);
  });
});
