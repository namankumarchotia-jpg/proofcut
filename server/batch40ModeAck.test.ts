// Batch 40 child A — batch39 hunt #1 fixed at source:
// personalMode/uploadLicenceAck exact-mode + verifiable ack.
// In-memory only; no real ledger/store/data touched.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import {
  approvalLicenceGateForMode, assetRightsGateForMode, exactProofCutMode,
  isTypedLicenceAck, modePolicy, qualityGateForMode, resolveServerMode,
} from '../src/lib/personalMode';
import { resolveUploadLicenceAck, uploadLicenceAckPlan } from '../src/lib/uploadLicenceAck';
import { LICENCE_ACK_PHRASE } from '../src/lib/reviewFixRound2';

const CORRUPT_MODES = [
  'Agency', 'AGENCY', 'agency ', ' agency', 'Personal', 'PERSONAL',
  'personal ', '', 'commercial', null, undefined, 0, 1, true, false, {}, [],
] as never[];

describe('batch40 exact mode: corrupt/case-variant never downgrades', () => {
  test('approval/quality/ack/policy all read agency-strict', () => {
    for (const mode of CORRUPT_MODES) {
      expect(exactProofCutMode(mode)).toBe('agency');
      expect(approvalLicenceGateForMode(mode, 'CC BY-NC').ok).toBe(false);
      expect(approvalLicenceGateForMode(mode, 'CC BY-NC').attestationRecorded).toBe(false);
      expect(qualityGateForMode(mode, ['lint failed']).ok).toBe(false);
      const plan = uploadLicenceAckPlan(mode, 'CC BY-NC');
      expect(plan).toMatchObject({ mode: 'agency', needsAckPrompt: true, blockedUntilAck: true, warnOnly: false });
      expect(plan.gateWithoutAck.ok).toBe(false);
      expect(resolveUploadLicenceAck(plan, null).proceed).toBe(false);
      expect(modePolicy(mode)).toMatchObject({
        mode: 'agency', rightsBlocking: true, humanApprovalRequired: true,
        qualityBlocking: true, autoPublish: false,
      });
      expect(assetRightsGateForMode(mode, null as never, true).ok).toBe(false);
    }
  });

  test('exact personal/agency legit lanes unchanged', () => {
    expect(approvalLicenceGateForMode('personal', 'CC BY-NC').ok).toBe(true);
    expect(approvalLicenceGateForMode('agency', 'CC BY-NC').ok).toBe(false);
    expect(approvalLicenceGateForMode('agency', 'CC0').ok).toBe(true);
    expect(qualityGateForMode('personal', ['lint']).ok).toBe(true);
    expect(qualityGateForMode('agency', []).ok).toBe(true);
    expect(modePolicy('personal')).toMatchObject({ mode: 'personal', rightsBlocking: false, autoPublish: false });
  });
});

describe('batch40 verifiable ack: forged boolean/object/array never acks', () => {
  test('approval gate ack shapes', () => {
    for (const ack of [true, 1, [LICENCE_ACK_PHRASE], { ack: LICENCE_ACK_PHRASE },
      { toString: () => LICENCE_ACK_PHRASE }, 'yes', 'i accept the licence risk',
      `${LICENCE_ACK_PHRASE}!`, null, undefined] as never[]) {
      const gate = approvalLicenceGateForMode('agency', 'CC BY-NC', ack);
      expect(gate.ok).toBe(false);
      expect(gate.attestationRecorded).toBe(false);
      expect(isTypedLicenceAck(ack)).toBe(false);
    }
    for (const ack of [LICENCE_ACK_PHRASE, `  ${LICENCE_ACK_PHRASE}  `]) {
      const gate = approvalLicenceGateForMode('agency', 'CC BY-NC', ack);
      expect(gate.ok).toBe(true);
      expect(gate.attestationRecorded).toBe(true);
      expect(gate.warnings.join(' ')).toMatch(/Rights are not cleared/);
    }
    // Personal: forged ack claims no attestation, warn-only stands.
    const personal = approvalLicenceGateForMode('personal', 'CC BY-NC', true as never);
    expect(personal.ok).toBe(true);
    expect(personal.attestationRecorded).toBe(false);
  });

  test('resolve: forged/spread/serialized/mutated plans withheld', () => {
    const plan = uploadLicenceAckPlan('agency', 'CC BY-NC');
    const forged = [
      { ...plan, blockedUntilAck: false },
      { ...plan, needsAckPrompt: false },
      { needsAckPrompt: false, disclosure: 'ok' },
      JSON.parse(JSON.stringify(plan)),
      true, null, undefined, LICENCE_ACK_PHRASE, [],
    ] as never[];
    for (const bad of forged) {
      expect(resolveUploadLicenceAck(bad, null).proceed).toBe(false);
      // Even the exact phrase cannot redeem an unverifiable plan.
      expect(resolveUploadLicenceAck(bad, LICENCE_ACK_PHRASE).proceed).toBe(false);
      expect(resolveUploadLicenceAck(bad, LICENCE_ACK_PHRASE).attestationRecorded).toBe(false);
    }
    // Batch 53 owner fix: nested fields of an issued plan are
    // deep-frozen — mutation throws (was: silently mutable, only
    // resolve's recompute saved it); resolve still recomputes
    // from the registered snapshot.
    expect(Object.isFrozen(plan.classification)).toBe(true);
    expect(Object.isFrozen(plan.gateWithoutAck)).toBe(true);
    expect(() => {
      (plan.classification as { state: string }).state = 'clear';
    }).toThrow();
    expect(plan.classification.state).not.toBe('clear');
    expect(resolveUploadLicenceAck(plan, null).proceed).toBe(false);
    expect(resolveUploadLicenceAck(plan, LICENCE_ACK_PHRASE)).toMatchObject({
      proceed: true, licenceAck: LICENCE_ACK_PHRASE, attestationRecorded: true,
    });
    for (const typed of [true, [LICENCE_ACK_PHRASE], { ack: true }] as never[]) {
      expect(resolveUploadLicenceAck(plan, typed).proceed).toBe(false);
    }
  });

  test('legit ack lane: agency exact phrase, personal warn/attest, clear no prompt', () => {
    const agency = uploadLicenceAckPlan('agency', 'CC BY-NC 4.0 — non-commercial use only.');
    expect(resolveUploadLicenceAck(agency, null).proceed).toBe(false);
    expect(resolveUploadLicenceAck(agency, 'yes').proceed).toBe(false);
    expect(resolveUploadLicenceAck(agency, LICENCE_ACK_PHRASE).proceed).toBe(true);

    const personal = uploadLicenceAckPlan('personal', 'CC BY-NC');
    expect(resolveUploadLicenceAck(personal, null)).toMatchObject({ proceed: true, attestationRecorded: false });
    expect(resolveUploadLicenceAck(personal, true as never)).toMatchObject({ proceed: true, attestationRecorded: false });
    expect(resolveUploadLicenceAck(personal, LICENCE_ACK_PHRASE)).toMatchObject({ proceed: true, attestationRecorded: true });

    const clear = uploadLicenceAckPlan('agency', 'CC0 public domain.');
    expect(clear.needsAckPrompt).toBe(false);
    expect(resolveUploadLicenceAck(clear, null).proceed).toBe(true);
  });
});

describe('batch40 resolveServerMode exact booleans/workspace', () => {
  const base = {
    requestedMode: 'personal', workspaceId: 'owner', ownerWorkspaceId: 'owner',
    isLoopback: true, desktopAuthenticated: false, apiAuthenticated: false,
  };
  test('truthy non-booleans and corrupt workspace refuse personal', () => {
    for (const flag of ['false', 'true', 1, {}, []] as never[]) {
      expect(resolveServerMode({ ...base, isLoopback: flag }).mode).toBe('agency');
      expect(resolveServerMode({ ...base, isLoopback: false, desktopAuthenticated: flag }).mode).toBe('agency');
      expect(resolveServerMode({ ...base, isLoopback: false, apiAuthenticated: flag }).mode).toBe('agency');
    }
    for (const ws of ['', '   ', ' owner', 'owner ', 'a/b', 'a\\b', 'ow\u200bner', null, 42, {}] as never[]) {
      expect(resolveServerMode({ ...base, workspaceId: ws }).mode).toBe('agency');
    }
    for (const owner of [42, {}, 'a/b'] as never[]) {
      expect(resolveServerMode({ ...base, ownerWorkspaceId: owner }).mode).toBe('agency');
    }
    expect(resolveServerMode(null as never).mode).toBe('agency');
    expect(resolveServerMode({ ...base, requestedMode: 'Personal' }).mode).toBe('agency');
    expect(resolveServerMode({ ...base, workspaceId: 'victim' }).mode).toBe('agency');
  });
  test('legit owner contexts still grant personal', () => {
    expect(resolveServerMode(base).mode).toBe('personal');
    expect(resolveServerMode({ ...base, ownerWorkspaceId: null }).mode).toBe('personal');
    expect(resolveServerMode({ ...base, isLoopback: false, apiAuthenticated: true }).mode).toBe('personal');
    expect(resolveServerMode({ ...base, ownerWorkspaceId: null, isLoopback: false, apiAuthenticated: true }).mode).toBe('agency');
    expect(resolveServerMode({ ...base, requestedMode: 'agency' }).mode).toBe('agency');
  });
});

describe('batch40 note/asset corrupt shapes fail closed, echo capped', () => {
  test('non-string/oversized/invisible notes restrictive, never throw/echo raw', () => {
    for (const note of [123, true, {}, []] as never[]) {
      const plan = uploadLicenceAckPlan('agency', note);
      expect(plan).toMatchObject({ needsAckPrompt: true, blockedUntilAck: true });
      expect(plan.promptText).not.toContain('[object Object]');
      expect(approvalLicenceGateForMode('agency', note).ok).toBe(false);
      expect(approvalLicenceGateForMode('agency', note, LICENCE_ACK_PHRASE).ok).toBe(true);
    }
    const longClear = uploadLicenceAckPlan('agency', `CC0 ${'x'.repeat(5000)}\u202e`);
    expect(longClear.classification.state).toBe('restrictive');
    expect(longClear.blockedUntilAck).toBe(true);
    expect(longClear.promptText!.length).toBeLessThan(1200);
    expect(longClear.promptText).not.toContain('\u202e');
    const personalLong = approvalLicenceGateForMode('personal', `CC BY-NC ${'y'.repeat(5000)}\u200b`);
    expect(personalLong.ok).toBe(true);
    expect(personalLong.warnings[0].length).toBeLessThan(900);
    expect(personalLong.warnings[0]).not.toContain('\u200b');
  });

  test('asset rights: corrupt commercial/flag/credit never lenient', () => {
    const nc = [{ id: 'a', title: 'Clip', licence: 'CC BY-NC', commercialAllowed: false, flags: [] }] as never[];
    for (const commercial of [0, '', null, undefined] as never[]) {
      expect(assetRightsGateForMode('agency', nc, commercial).ok).toBe(false);
    }
    expect(assetRightsGateForMode('agency', nc, false).ok).toBe(true); // exact non-commercial discloses
    expect(assetRightsGateForMode('personal', nc, true).ok).toBe(true);
    const forgedFlag = [{ id: 'a', title: 'Clip', licence: 'CC0', commercialAllowed: 'false', flags: [] }] as never[];
    expect(assetRightsGateForMode('agency', forgedFlag, true).ok).toBe(false);
    const badCredit = [{ id: 'a', title: 'Clip', licence: 'CC BY 4.0', commercialAllowed: true, creditName: 42, flags: [] }] as never[];
    expect(assetRightsGateForMode('agency', badCredit, true).ok).toBe(false);
    const credited = [{ id: 'a', title: 'Clip', licence: 'CC BY 4.0', commercialAllowed: true, creditName: 'Creator', flags: [] }] as never[];
    expect(assetRightsGateForMode('agency', credited, true).ok).toBe(true);
    expect(qualityGateForMode('agency', null as never).ok).toBe(false);
    expect(qualityGateForMode('agency', [42] as never).ok).toBe(false);
  });

  test('server wiring pin: licenceAck never String()-coerced', () => {
    const server = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
    expect(server).toContain("typeof req.body?.licenceAck === 'string'");
    expect(server).not.toContain('String(req.body?.licenceAck');
    expect(server).toContain('approvalLicenceGateForMode(mode, record.licenceNote, licenceAck)');
  });
});
