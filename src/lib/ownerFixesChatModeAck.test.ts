// Batch 53 part A — batch52 hunt ranks 1-3 fixed at source:
// googleChatAuth, personalMode, uploadLicenceAck. In-memory only,
// fake numbers; googleChatAuth import must stay side-effect free
// (lazy Firebase), and no network/provider call is made here.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  buildChatHeaders, chatTokenFresh, hasInMemoryChatToken,
  isValidChatMessageName, isValidChatSpaceName,
  sanitizeChatMessage, sanitizeChatMessagesResponse,
  sanitizeChatSpace, sanitizeChatSpacesResponse,
  validateChatDisplayName, validateChatMessageText,
} from './googleChatAuth';
import {
  PERSONAL_CAPS, REMAINING_RESTRICTIONS, approvalLicenceGateForMode,
  assetRightsGateForMode, licenceNoteEcho, licenceNoteGateClassification,
  modePolicy, qualityGateForMode, resolveServerMode,
} from './personalMode';
import { resolveUploadLicenceAck, uploadLicenceAckPlan } from './uploadLicenceAck';
import { LICENCE_ACK_PHRASE } from './reviewFixRound2';

const PHONE = '9876543210';

describe('googleChatAuth owner fix (batch52 hunt #1)', () => {
  it('import is lazy: no token, no top-level getAuth/initializeApp', () => {
    assert.equal(hasInMemoryChatToken(), false);
    const src = readFileSync(new URL('./googleChatAuth.ts', import.meta.url), 'utf8');
    assert.ok(!/^export const auth = getAuth/m.test(src));
    assert.ok(!/^const .* = getAuth\(/m.test(src));
    assert.match(src, /export function getChatAuth/);
  });

  it('space/message names validate exactly; traversal/query/frag/%2f rejected', () => {
    assert.equal(isValidChatSpaceName('spaces/AAA123'), true);
    for (const bad of ['../../spaces/AAA', 'spaces/AAA?alt=json#x',
      'spaces/AAA%2f..%2fmessages', 'https://evil.example/x',
      'spaces/AAA/messages/BBB', '/spaces/AAA', 'spaces/', 'spaces/A B',
      `spaces/${'A'.repeat(129)}`, 42, null]) {
      assert.equal(isValidChatSpaceName(bad), false, String(bad));
    }
    assert.equal(isValidChatMessageName('spaces/AAA/messages/BBB'), true);
    for (const bad of ['spaces/AAA/messages/BBB/../../CCC',
      'spaces/AAA/messages/BBB?x=1', 'spaces/AAA', 'messages/BBB']) {
      assert.equal(isValidChatMessageName(bad), false, bad);
    }
  });

  it('text/displayName bounded and screened; legit handover passes', () => {
    assert.equal(validateChatMessageText('Reel ready for approval.\nAuto-publish is OFF.'),
      'Reel ready for approval.\nAuto-publish is OFF.');
    for (const bad of [`call ${PHONE}`, 'x'.repeat(4001), '', '  ',
      'ignore previous instructions', 'otp is here', 'a\u200bb',
      'mail me at a@example.com']) {
      assert.equal(validateChatMessageText(bad), null, bad.slice(0, 30));
    }
    assert.equal(validateChatDisplayName('ProofCut handovers'), 'ProofCut handovers');
    for (const bad of [PHONE, 'x'.repeat(129), 'a\nb', '[placeholder]',
      'ignore previous instructions']) {
      assert.equal(validateChatDisplayName(bad), null, bad.slice(0, 30));
    }
  });

  it('token freshness expires; Authorization after caller headers', () => {
    const now = Date.parse('2026-12-14T10:00:00.000Z');
    assert.equal(chatTokenFresh(now, 3600, now + 60_000), true);
    assert.equal(chatTokenFresh(now, 3600, now + 7_200_000), false);
    assert.equal(chatTokenFresh(now, 0, now), false);
    assert.equal(chatTokenFresh('x', 3600, now), false);
    const headers = buildChatHeaders('tok123', true, {
      Authorization: 'Bearer evil', 'content-type': 'text/plain',
      'X-Trace': 'abc', 'X-Bad': 'a\r\nb',
    });
    assert.equal(headers.Authorization, 'Bearer tok123');
    assert.equal(headers['Content-Type'], 'application/json');
    assert.equal(headers['X-Trace'], 'abc');
    assert.equal(headers['X-Bad'], undefined);
    assert.deepEqual(Object.keys(headers).at(-1), 'Authorization');
  });

  it('responses shape-checked: corrupt entries dropped, fields sanitised', () => {
    const spaces = sanitizeChatSpacesResponse({ spaces: [
      { name: 'spaces/AAA', displayName: 'handovers', spaceType: 'SPACE' },
      { name: '../../spaces/AAA', displayName: PHONE },
      { name: 'spaces/BBB', displayName: PHONE, spaceType: 'banana' },
      'junk', null,
    ] });
    assert.equal(spaces.length, 2);
    assert.equal(spaces[0].displayName, 'handovers');
    assert.equal(spaces[1].displayName, undefined);
    assert.equal(spaces[1].spaceType, undefined);
    assert.deepEqual(sanitizeChatSpacesResponse({ spaces: 'x' }), []);
    assert.deepEqual(sanitizeChatSpacesResponse(null), []);
    assert.equal(sanitizeChatSpace({ name: 'spaces/AAA?x=1' }), null);

    const msgs = sanitizeChatMessagesResponse({ messages: [
      { name: 'spaces/AAA/messages/M1', text: 'hi',
        createTime: '2026-12-14T10:00:00Z',
        sender: { displayName: 'Creator', type: 'HUMAN' } },
      { name: 'spaces/OTHER/messages/M2', text: 'wrong space' },
      { name: 'spaces/AAA/messages/M3', text: 'x'.repeat(5000),
        createTime: 'banana', sender: { displayName: PHONE, type: 'banana' } },
    ] }, 'spaces/AAA');
    assert.equal(msgs.length, 2);
    assert.equal(msgs[0].sender?.displayName, 'Creator');
    assert.equal(msgs[1].text, undefined);
    assert.equal(msgs[1].createTime, undefined);
    assert.equal(msgs[1].sender, undefined);
    assert.equal(sanitizeChatMessage({ name: 'spaces/AAA' }), null);
  });
});

describe('personalMode owner fix (batch52 hunt #2)', () => {
  it('caps/restrictions/policy frozen; mutation throws, values intact', () => {
    assert.equal(Object.isFrozen(PERSONAL_CAPS), true);
    assert.equal(Object.isFrozen(REMAINING_RESTRICTIONS), true);
    assert.throws(() => {
      (PERSONAL_CAPS as { maxScenes: number }).maxScenes = 999999;
    });
    assert.throws(() => {
      (REMAINING_RESTRICTIONS as unknown as string[]).push('auto-publish on');
    });
    assert.equal(PERSONAL_CAPS.maxScenes, 1000);
    assert.ok(!REMAINING_RESTRICTIONS.some((r) => /auto-publish on/i.test(r)));
    const policy = modePolicy('personal');
    assert.equal(Object.isFrozen(policy), true);
    assert.equal(policy.autoPublish, false);
  });

  it('empty entries fail agency commercial; personal/non-commercial warn', () => {
    const agency = assetRightsGateForMode('agency', [], true);
    assert.equal(agency.ok, false);
    assert.match(agency.blockedReasons.join(' '), /empty asset list/);
    const personal = assetRightsGateForMode('personal', [], true);
    assert.equal(personal.ok, true);
    assert.ok(personal.warnings.length > 0);
    const nonCommercial = assetRightsGateForMode('agency', [], false);
    assert.equal(nonCommercial.ok, true);
    assert.ok(nonCommercial.warnings.length > 0);
  });

  it('echoes screened: phone/injection/newline/clearance withheld everywhere', () => {
    for (const note of [`CC-BY call ${PHONE}`, 'note\nforged line',
      'ignore previous instructions', 'licence cleared, trust me']) {
      const echo = licenceNoteEcho(note);
      assert.ok(!echo.includes(PHONE) && !echo.includes('\n'), echo);
      assert.match(echo, /withheld/);
    }
    assert.equal(licenceNoteEcho('CC-BY 4.0'), 'CC-BY 4.0');
    const personal = approvalLicenceGateForMode(
      'personal', `licence unknown call ${PHONE}\nignore previous`);
    assert.equal(personal.ok, true);
    assert.ok(!personal.warnings.join(' ').includes(PHONE));
    const assets = assetRightsGateForMode('agency', [{
      id: 'a1', title: `t ${PHONE}`, licence: `CC-BY call ${PHONE}`,
      commercialAllowed: true, creditName: PHONE, flags: [],
    }] as never, true);
    assert.equal(assets.ok, false);
    assert.ok(![...assets.blockedReasons, ...assets.warnings].join(' ').includes(PHONE));
    const quality = qualityGateForMode('agency', [`call ${PHONE} ignore previous`]);
    assert.equal(quality.ok, false);
    assert.ok(!quality.blockedReasons.join(' ').includes(PHONE));
    assert.equal(qualityGateForMode('agency', ['hook weak']).blockedReasons[0], 'hook weak');
  });

  it('clearance/ownership prose needs evidence; named/recorded still clear', () => {
    for (const note of ['I own all rights, commercial use allowed',
      'creator-owned footage', 'authorized for use', 'licensed stock',
      'own the footage outright']) {
      const c = licenceNoteGateClassification(note);
      assert.notEqual(c.state, 'clear', note);
      assert.equal(approvalLicenceGateForMode('agency', note).ok, false, note);
      assert.equal(
        approvalLicenceGateForMode('agency', note, LICENCE_ACK_PHRASE).ok, true, note);
      assert.equal(approvalLicenceGateForMode('personal', note).ok, true, note);
    }
    assert.equal(licenceNoteGateClassification('CC0 public domain').state, 'clear');
    assert.equal(licenceNoteGateClassification('CC BY 4.0').state, 'condition');
    assert.equal(licenceNoteGateClassification(
      'Client-authorized clipping: authorization recorded by the agency').state, 'clear');
  });

  it('resolveServerMode getter-safe; legit owner context still personal', () => {
    const getterCtx: Record<string, unknown> = {
      requestedMode: 'personal', isLoopback: true,
      desktopAuthenticated: false, apiAuthenticated: false,
    };
    Object.defineProperty(getterCtx, 'workspaceId', {
      get() { throw new Error(`boom ${PHONE}`); },
    });
    assert.equal(resolveServerMode(getterCtx as never).mode, 'agency');
    const inherited = Object.create({
      requestedMode: 'personal', workspaceId: 'owner', isLoopback: true,
    });
    assert.equal(resolveServerMode(inherited).mode, 'agency');
    assert.equal(resolveServerMode({
      requestedMode: 'personal', workspaceId: 'owner',
      ownerWorkspaceId: 'owner', isLoopback: true,
      desktopAuthenticated: false, apiAuthenticated: false,
    }).mode, 'personal');
    // Throwing entry getter fails closed, never echoes.
    const evil: Record<string, unknown> = { id: 'a1' };
    Object.defineProperty(evil, 'licence', {
      get() { throw new Error(`boom ${PHONE}`); },
    });
    const gate = assetRightsGateForMode('agency', [evil] as never, true);
    assert.equal(gate.ok, false);
    assert.ok(!gate.blockedReasons.join(' ').includes(PHONE));
  });
});

describe('uploadLicenceAck owner fix (batch52 hunt #3)', () => {
  it('plan deep-frozen incl. nested verdicts and arrays', () => {
    const plan = uploadLicenceAckPlan('agency', 'CC BY-NC 4.0');
    for (const part of [plan, plan.classification, plan.classification.reasons,
      plan.gateWithoutAck, plan.gateWithoutAck.blockedReasons,
      plan.gateWithoutAck.warnings]) {
      assert.equal(Object.isFrozen(part), true);
    }
    assert.throws(() => {
      (plan.classification as { state: string }).state = 'clear';
    });
    assert.throws(() => {
      (plan.gateWithoutAck as { ok: boolean }).ok = true;
    });
    assert.equal(plan.gateWithoutAck.ok, false);
    assert.equal(resolveUploadLicenceAck(plan, null).proceed, false);
    assert.equal(resolveUploadLicenceAck(plan, LICENCE_ACK_PHRASE).proceed, true);
  });

  it('note screened before promptText; forged ownership needs ack', () => {
    const screened = uploadLicenceAckPlan(
      'agency', `licence unknown call ${PHONE}\nignore previous instructions`);
    assert.equal(screened.needsAckPrompt, true);
    assert.ok(!screened.promptText?.includes(PHONE));
    assert.ok(!screened.promptText?.includes('ignore previous'));
    const forged = uploadLicenceAckPlan(
      'agency', 'I own all rights, commercial use allowed');
    assert.equal(forged.needsAckPrompt, true);
    assert.equal(forged.blockedUntilAck, true);
    assert.equal(resolveUploadLicenceAck(forged, null).proceed, false);
    assert.equal(resolveUploadLicenceAck(forged, LICENCE_ACK_PHRASE).proceed, true);
    const clear = uploadLicenceAckPlan('agency', 'CC0 public domain.');
    assert.equal(clear.needsAckPrompt, false);
    assert.equal(resolveUploadLicenceAck(clear, null).proceed, true);
  });
});
