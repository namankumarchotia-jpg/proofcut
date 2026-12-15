import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportQa, exportPreset } from './timelineEditor';
import { toRegistryEntry } from './assetRegistry';
import { PROFILE_COUNTS, exportQaGate, assetRightsGate, stateCoverage } from './reviewFixRound2';
import { issueApprovalToken, verifyApprovalToken } from '../../server/agencyApprovalToken';
import { checkAuthorization } from './agencyClients';
import { DISTILLED_PROFILE_DATA } from '../data/distilledProfiles';

describe('profile count reconciliation', () => {
  it('in-repo count matches bundled data; 89 is local-only', () => {
    assert.equal(DISTILLED_PROFILE_DATA.length, PROFILE_COUNTS.inRepo);
    assert.equal(PROFILE_COUNTS.measuredLocally, 89);
    assert.match(PROFILE_COUNTS.note, /do not claim 89 in-repo/);
  });
});

describe('export QA hard gate', () => {
  it('measured correct export passes', () => {
    const qa = exportQa({ preset: exportPreset('vertical_9_16'), measuredWidth: 1080, measuredHeight: 1920, measuredDurationSec: 25, sceneTotalSec: 25, sceneCount: 9, measuredLufs: -14.1, sizeBytes: 5_000_000 });
    assert.equal(exportQaGate(qa).ok, true);
  });
  it('wrong dimensions and unmeasured render block', () => {
    const wrong = exportQa({ preset: exportPreset('vertical_9_16'), measuredWidth: 720, measuredHeight: 1280, sceneTotalSec: 25, sceneCount: 9, sizeBytes: 1000 });
    assert.equal(exportQaGate(wrong).ok, false);
    const unmeasured = exportQa({ preset: exportPreset('vertical_9_16'), sceneTotalSec: 25, sceneCount: 9 });
    const v = exportQaGate(unmeasured);
    assert.equal(v.ok, false);
    assert.ok(v.blockedReasons.some((r) => r.includes('not measured')));
  });
});

describe('asset rights enforcement', () => {
  it('unknown licence blocks commercial, not personal', () => {
    const e = [toRegistryEntry({ id: 'a', title: 'Clip', licence: 'licence unknown', commercialAllowed: true })];
    assert.equal(assetRightsGate(e, true).ok, false);
    assert.equal(assetRightsGate(e, false).ok, true);
  });
  it('CC-BY needs credit; CC0 passes; CC-BY-NC blocks', () => {
    const noCredit = [toRegistryEntry({ id: 'b', title: 'Photo', licence: 'CC BY 4.0', commercialAllowed: true })];
    assert.match(assetRightsGate(noCredit, true).blockedReasons.join(' '), /attribution/);
    const credited = [toRegistryEntry({ id: 'b', title: 'Photo', licence: 'CC BY 4.0', commercialAllowed: true, creatorCredit: 'Jane' })];
    assert.equal(assetRightsGate(credited, true).ok, true);
    const cc0 = [toRegistryEntry({ id: 'c', title: 'Stock', licence: 'CC0', commercialAllowed: true })];
    assert.equal(assetRightsGate(cc0, true).ok, true);
    const nc = [toRegistryEntry({ id: 'd', title: 'Song', licence: 'CC BY-NC 4.0', commercialAllowed: true, creatorCredit: 'X' })];
    assert.equal(assetRightsGate(nc, true).ok, false);
  });
});

describe('agency token expiry/revocation', () => {
  it('expired token rejected; fresh token accepted once', () => {
    // Batch76 flip: issue clock must be near real time; expiry is
    // simulated by backdating the stored record, not the clock.
    const { token, record } = issueApprovalToken({ clientId: 'c1', clipId: 'k1' });
    const expired = { ...record, expiresAt: new Date(Date.now() - 3600_000).toISOString() };
    assert.equal(verifyApprovalToken(expired, token, { clientId: 'c1', clipId: 'k1' }).ok, false);
    const fresh = issueApprovalToken({ clientId: 'c1', clipId: 'k1' });
    assert.equal(verifyApprovalToken(fresh.record, fresh.token, { clientId: 'c1', clipId: 'k1' }).ok, true);
    assert.equal(verifyApprovalToken({ ...fresh.record, usedAt: new Date().toISOString() }, fresh.token, { clientId: 'c1', clipId: 'k1' }).ok, false);
  });
  it('revoked authorization blocks even before expiry', () => {
    const v = checkAuthorization({ name: 'Creator', authorization: { authorisedBy: 'Creator', platforms: ['youtube'], expiresAt: '2099-01-01', revokedAt: '2026-12-11T00:00:00Z', revokedBy: 'Creator' } } as never, 'youtube');
    assert.equal(v.ok, false);
    assert.equal(v.state, 'revoked');
  });
});

describe('state-driven UI audit', () => {
  it('key surfaces expose loading/empty/error states', () => {
    for (const f of ['src/components/OverviewView.tsx', 'src/components/AgencyClientsView.tsx', 'src/components/KnowledgeBookPanel.tsx']) {
      const cov = stateCoverage(readFileSync(f, 'utf8'));
      assert.ok(cov.empty || cov.error, `${f} lacks empty/error state copy`);
    }
  });
});

describe('unknown-licence approval gate', () => {
  it('blocks without typed ack, passes with exact phrase', async () => {
    const { approvalLicenceGate, LICENCE_ACK_PHRASE } = await import('./reviewFixRound2');
    assert.equal(approvalLicenceGate('licence unknown').ok, false);
    assert.equal(approvalLicenceGate('licence unknown', 'yes').ok, false);
    assert.equal(approvalLicenceGate('licence unknown', LICENCE_ACK_PHRASE).ok, true);
    assert.equal(approvalLicenceGate('CC0').ok, true);
  });
});

describe('workspace isolation', () => {
  it('path traversal ids are invalid; normal ids valid', async () => {
    const { isValidCreatorId } = await import('../../server/store');
    for (const bad of ['../etc', '..', 'a/b', 'a\\b', '', 'a b', '.hidden']) {
      assert.equal(isValidCreatorId(bad), false, bad);
    }
    assert.equal(isValidCreatorId('creator_workspace'), true);
    assert.equal(isValidCreatorId('agency-1'), true);
  });
});
