import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMode, modePolicy, approvalLicenceGateForMode, assetRightsGateForMode, PERSONAL_LABEL } from './personalMode';
import { LICENCE_ACK_PHRASE } from './reviewFixRound2';
import { toRegistryEntry } from './assetRegistry';

describe('personal mode', () => {
  test('parse defaults to agency (safe), personal only when explicit', () => {
    assert.equal(parseMode('personal'), 'personal');
    assert.equal(parseMode('agency'), 'agency');
    assert.equal(parseMode(undefined), 'agency');
    assert.equal(parseMode('anything'), 'agency');
  });
  test('policy: personal warns, agency blocks; approval+no auto-publish both', () => {
    const p = modePolicy('personal'); const a = modePolicy('agency');
    assert.equal(p.rightsBlocking, false); assert.equal(a.rightsBlocking, true);
    assert.equal(a.clientTokenRequired, true); assert.equal(a.authFailClosed, true);
    assert.equal(p.approvalOptional, true); assert.equal(a.humanApprovalRequired, true);
    for (const m of [p, a]) assert.equal(m.autoPublish, false);
    assert.match(p.label, /rights not verified/);
  });
  test('approval: personal unknown licence warns + attestation recorded', () => {
    const noAck = approvalLicenceGateForMode('personal', 'licence unknown');
    assert.equal(noAck.ok, true); // warning only, no restriction assert.match(noAck.warnings[0], new RegExp(PERSONAL_LABEL.split(' —')[0]));
    const ack = approvalLicenceGateForMode('personal', 'licence unknown', LICENCE_ACK_PHRASE);
    assert.equal(ack.ok, true); assert.equal(ack.attestationRecorded, true); assert.ok(ack.warnings.length > 0);
    assert.equal(approvalLicenceGateForMode('personal', 'CC BY 4.0').ok, true);
  });
  test('approval: agency gate unchanged (hard block without exact phrase)', () => {
    assert.equal(approvalLicenceGateForMode('agency', 'licence unknown').ok, false);
    assert.equal(approvalLicenceGateForMode('agency', 'licence unknown', 'yes').ok, false);
    assert.equal(approvalLicenceGateForMode('agency', 'licence unknown', LICENCE_ACK_PHRASE).ok, true);
  });
  test('export rights: personal warns not blocks, agency commercial blocks', () => {
    const entries = [toRegistryEntry({ id: 'a', title: 'Clip', licence: 'licence unknown', commercialAllowed: true })];
    const p = assetRightsGateForMode('personal', entries, true);
    assert.equal(p.ok, true); assert.ok(p.warnings.length > 0);
    const a = assetRightsGateForMode('agency', entries, true);
    assert.equal(a.ok, false); assert.ok(a.blockedReasons.length > 0);
  });
});

import { resolveServerMode } from './personalMode';
test('server mode: body personal alone never bypasses gates', () => {
  const base = { requestedMode: 'personal', workspaceId: 'ws1', ownerWorkspaceId: 'owner', isLoopback: false, desktopAuthenticated: false, apiAuthenticated: false };
  assert.equal(resolveServerMode(base).mode, 'agency');
  assert.equal(resolveServerMode({ ...base, workspaceId: 'owner' }).mode, 'agency');
  assert.equal(resolveServerMode({ ...base, workspaceId: 'owner', apiAuthenticated: true }).mode, 'personal');
  assert.equal(resolveServerMode({ ...base, ownerWorkspaceId: null, isLoopback: true }).mode, 'personal');
  assert.equal(resolveServerMode({ ...base, ownerWorkspaceId: null, apiAuthenticated: true }).mode, 'agency');
  assert.equal(resolveServerMode({ ...base, requestedMode: 'agency', workspaceId: 'owner', isLoopback: true }).mode, 'agency');
});

describe('batch32 licence gate: agency-block / personal-warn consistently', () => {
  test('restrictive/missing notes block agency, warn personal, ack recorded', () => {
    for (const note of [undefined, '', 'CC BY-NC 4.0', 'editorial only',
      'all rights reserved', 'licence expired', 'no licence']) {
      const agency = approvalLicenceGateForMode('agency', note);
      assert.equal(agency.ok, false, String(note));
      assert.ok(agency.blockedReasons[0].includes(LICENCE_ACK_PHRASE));
      const acked = approvalLicenceGateForMode('agency', note, LICENCE_ACK_PHRASE);
      assert.equal(acked.ok, true, String(note));
      assert.equal(acked.attestationRecorded, true);
      assert.ok(acked.warnings.length > 0);
      const personal = approvalLicenceGateForMode('personal', note);
      assert.equal(personal.ok, true, String(note));
      assert.ok(personal.warnings.length > 0, String(note));
      assert.equal(
        approvalLicenceGateForMode('personal', note, LICENCE_ACK_PHRASE).attestationRecorded,
        true
      );
    }
  });

  test('clear passes both; condition warns both without blocking', () => {
    assert.equal(approvalLicenceGateForMode('agency', 'CC0').ok, true);
    assert.equal(approvalLicenceGateForMode('agency', 'CC0').warnings.length, 0);
    const cond = approvalLicenceGateForMode('agency', 'CC BY 4.0');
    assert.equal(cond.ok, true);
    assert.ok(cond.warnings.join(' ').includes('attribution'));
    assert.ok(approvalLicenceGateForMode('personal', 'CC BY 4.0').warnings.length > 0);
  });

  test('export rights: NC/prose/editorial block agency commercial, warn personal', () => {
    for (const licence of ['CC BY-NC 4.0', 'CC-BY 4.0, no commercial use',
      'Pixabay License - editorial use only', 'licence unknown']) {
      const entries = [toRegistryEntry({ id: 'a', title: 'Clip', licence, commercialAllowed: true })];
      assert.equal(assetRightsGateForMode('agency', entries, true).ok, false, licence);
      const personal = assetRightsGateForMode('personal', entries, true);
      assert.equal(personal.ok, true, licence);
      assert.ok(personal.warnings.length > 0, licence);
      // Non-commercial agency export discloses instead of blocking.
      const nonCommercial = assetRightsGateForMode('agency', entries, false);
      assert.equal(nonCommercial.ok, true, licence);
      assert.ok(nonCommercial.warnings.length > 0, licence);
    }
    const credited = [toRegistryEntry({
      id: 'b', title: 'Clip', licence: 'CC BY 4.0', commercialAllowed: true, creatorCredit: 'Creator',
    })];
    const okGate = assetRightsGateForMode('agency', credited, true);
    assert.equal(okGate.ok, true);
    assert.ok(okGate.warnings.join(' ').includes('attribution'));
  });
});
