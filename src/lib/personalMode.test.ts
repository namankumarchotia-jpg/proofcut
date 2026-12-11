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
