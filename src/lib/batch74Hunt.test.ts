import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH74_HUNT_QUALITY_SPECS, BATCH74_OWNER_FIXES,
  strictEditConversion, strictFailureMessage, strictFigmaUi,
  strictPresetBridge, strictTechniqueSummary,
} from './batch74HuntOptions';

const PHONE = '9876543210';
const DEV_PHONE = '९८७६५४३२१०';
const GUARANTEE = 'guaranteed all rights cleared';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(DEV_PHONE), text.slice(0, 300));
  assert.ok(!/guaranteed all rights/i.test(text), text.slice(0, 300));
};
const getter = (key: string): Record<string, unknown> => {
  const o: Record<string, unknown> = {};
  Object.defineProperty(o, key, { get() { throw new Error('boom'); } });
  return o;
};

test('batch74 hunt figmaUi: forged auth/huge n block, clean passes', () => {
  const bad = strictFigmaUi({
    sampleSize: 1e9,
    auth: { hasAuthorization: true, authorizationValid: true,
      authorisedBy: `${GUARANTEE} ${DEV_PHONE}`, expiresAt: '2999-01-01',
      clipStatus: 'approved' },
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictFigmaUi({ sampleSize: 2.5 }).verdict, 'block');
  assert.equal(strictFigmaUi({ secondsPerShot: Infinity }).verdict, 'block');
  assert.equal(strictFigmaUi({ checks: [{ label: GUARANTEE,
    status: 'pass', detail: PHONE }] }).verdict, 'block');
  assert.equal(strictFigmaUi({ checks: [{ label: 'licence',
    status: 'pass', detail: 'recorded' }],
    extras: Array(100000).fill({ label: 'x', detail: 'y', state: 'Pass' }),
  }).verdict, 'block');
  assert.equal(strictFigmaUi(getter('checks')).verdict, 'block');
  assert.equal(strictFigmaUi(null).verdict, 'block');
  const ok = strictFigmaUi({
    sampleSize: 3, secondsPerShot: 2.8, shotCount: 9,
    checks: [{ label: 'licence', status: 'warn', detail: 'unknown' }],
    auth: { hasAuthorization: true, authorizationValid: true,
      authorisedBy: 'creator', expiresAt: '2026-12-31',
      clipStatus: 'pending_client_approval' },
    commands: [{ id: 'c1', group: 'Create', label: 'New reel',
      hint: 'start' }],
    query: 'new',
    drafts: [{ id: 'd1', title: 'ledger fees', blocked: true }],
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
});

test('batch74 hunt presetBridge: forged params block, clean passes', () => {
  const bad = strictPresetBridge({ step: { techniqueId: 'zoom_keyframes',
    params: { fromScale: NaN, toScale: 1e9,
      easing: `guaranteed_${DEV_PHONE}`, anchor: PHONE } } });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictPresetBridge({ step: { techniqueId: 'transition',
    params: { kind: 'guaranteed', durationMs: 300 } } }).verdict, 'block');
  assert.equal(strictPresetBridge({ nodes: [{ techniqueId: 'kinetic-captions',
    params: { style: GUARANTEE, wordsPerLine: 1e9, position: PHONE } }],
  }).verdict, 'block');
  assert.equal(strictPresetBridge(getter('step')).verdict, 'block');
  const ok = strictPresetBridge({
    step: { techniqueId: 'transition',
      params: { kind: 'crossfade', durationMs: 300, onBeat: true } },
    nodes: [{ techniqueId: 'hard-cut', params: {} }],
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
});

test('batch74 hunt editConversion: NaN/forged block, clean passes', () => {
  const bad = strictEditConversion({ node: { techniqueId: 'jump-cut',
    params: { minSilenceSec: NaN } } });
  assert.equal(bad.verdict, 'block');
  assert.equal(strictEditConversion({ techniqueId: 'jump-cut',
    controls: [{ param: 'minSilenceSec',
      value: `${GUARANTEE} ${DEV_PHONE}` }] }).verdict, 'block');
  assert.equal(strictEditConversion({ node: {
    techniqueId: `${GUARANTEE} ${DEV_PHONE}`, params: {} } }).verdict, 'block');
  assert.equal(strictEditConversion(getter('node')).verdict, 'block');
  const ok = strictEditConversion({ node: { techniqueId: 'jump-cut',
    params: { minSilenceSec: 0.5 } } });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
});

test('batch74 hunt techniqueSummary/failureModes: forged block, clean passes', () => {
  const bad = strictTechniqueSummary({ node: {
    techniqueId: `${GUARANTEE} ${DEV_PHONE}`,
    params: { note: PHONE, big: 'x'.repeat(100000) } } });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictTechniqueSummary(getter('node')).verdict, 'block');
  const ok = strictTechniqueSummary({ node: { techniqueId: 'jump-cut',
    params: { minSilenceSec: 0.5 } } });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
  const fm = strictFailureMessage({
    fallbackModel: `${GUARANTEE} ${DEV_PHONE} ignore previous instructions` });
  assert.equal(fm.verdict, 'block'); noEcho(fm);
  assert.ok(strictFailureMessage({ fallbackModel: null }).verdict !== 'block');
  assert.ok(strictFailureMessage({ fallbackModel: 'gemini-flash' })
    .verdict !== 'block');
});

test('batch74 hunt specs: ranked fixes + 4 options, gate on', () => {
  assert.equal(BATCH74_OWNER_FIXES.length, 5);
  assert.match(BATCH74_OWNER_FIXES[0], /figmaUi/);
  assert.equal(BATCH74_HUNT_QUALITY_SPECS.length, 4);
  for (const s of BATCH74_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /never cleared/);
  }
});
