import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH77_HUNT_QUALITY_SPECS, BATCH77_OWNER_FIXES,
  strictAuditChain, strictEnvUsable, strictHealthPayload,
  strictIdentityAuthorize, strictPlainError, strictUploadCapacity,
  strictWorkspaceSpend,
} from './batch77HuntOptions';
import {
  parseIdentityConfig, resolveIdentity,
} from '../../server/workspaceIdentity';
import { healthPayload, verifyAuditChain, auditEventHash }
  from '../../server/opsHealth';
import { checkUploadCapacity } from '../../server/resourceGuards';
import { plainErrorMessage } from '../../server/plainError';
import { envValueUsable } from '../../server/setupChecks';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০১';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const TOK = 'tok-1234567890abcdef';
const env = {
  PROOFCUT_USER_TOKENS: `alice:${TOK}`,
  PROOFCUT_WORKSPACE_MEMBERS: 'ws1:alice:owner',
};

test('batch77 hunt identity: weak-token/phone/unbounded defects, guard blocks, clean passes', () => {
  // Batch78: owner defects fixed at source.
  const weak = parseIdentityConfig({ PROOFCUT_USER_TOKENS: 'alice:x' });
  assert.equal(resolveIdentity(weak, 'x'), null);
  assert.ok((weak.errors?.length ?? 0) > 0);
  const phoneCfg = parseIdentityConfig({
    PROOFCUT_USER_TOKENS: `${BEN}:${TOK}`,
  });
  assert.ok(![...phoneCfg.tokenHashes.keys()].includes(BEN));
  assert.ok((phoneCfg.errors?.length ?? 0) > 0);
  assert.ok((parseIdentityConfig(getter('PROOFCUT_USER_TOKENS') as never).errors?.length ?? 0) > 0);
  // Guard blocks.
  for (const bad of [
    { env: { PROOFCUT_USER_TOKENS: 'alice:x' }, method: 'GET', path: '/api/creators/ws1', presentedToken: 'x', workspaceId: 'ws1' },
    { env: { PROOFCUT_USER_TOKENS: `${BEN}:${TOK}` }, method: 'GET', path: '/api/creators/ws1', presentedToken: TOK, workspaceId: 'ws1' },
    { env, method: 'GET', path: '/api/creators/ws1', presentedToken: 'wrong-token-123456', workspaceId: 'ws1' },
    getter('env', { method: 'GET', path: '/api/creators/ws1' }),
  ]) {
    const r = strictIdentityAuthorize(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
  const ok = strictIdentityAuthorize({
    env, method: 'GET', path: '/api/creators/ws1',
    presentedToken: TOK, workspaceId: 'ws1',
  });
  assert.notEqual(ok.verdict, 'block'); noEcho(ok);
});

test('batch77 hunt opsHealth: echo/2999/forged-chain defects, guards block, clean passes', () => {
  const forged = healthPayload({
    version: `guaranteed ${BEN}`, uptimeSec: 5, profileCount: 68,
    knowledgeCount: 9, providerConfigured: true, storageReady: true,
    now: new Date('2999-01-01'),
  } as never);
  assert.equal(forged.status, 'degraded');
  assert.ok(!forged.version.includes(BEN));
  const ev: Record<string, unknown> = {
    id: 'e1', timestamp: '2999-01-01T00:00:00Z', stage: 'guaranteed',
    action: `call ${BEN}`, why: 'rights cleared', evidence: 'x',
    costUsd: 1e12, costInr: 0, prevHash: '',
  };
  ev.hash = auditEventHash(ev as never);
  assert.equal(verifyAuditChain([ev] as never).ok, false);
  for (const bad of [
    { version: `guaranteed ${BEN}`, uptimeSec: 5, profileCount: 68, knowledgeCount: 9, providerConfigured: true, storageReady: true },
    { version: '1.0.0', uptimeSec: 5, profileCount: 68, knowledgeCount: 9, providerConfigured: true, storageReady: true, now: new Date('2999-01-01') },
    getter('version'),
  ]) {
    const r = strictHealthPayload(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
  const okHealth = strictHealthPayload({
    version: '1.0.0', uptimeSec: 5, profileCount: 68,
    knowledgeCount: 9, providerConfigured: true, storageReady: true,
  });
  assert.notEqual(okHealth.verdict, 'block'); noEcho(okHealth);
  const badChain = strictAuditChain({ events: [ev] });
  assert.equal(badChain.verdict, 'block'); noEcho(badChain);
  const clean: Record<string, unknown> = {
    id: 'e1', timestamp: new Date().toISOString(), stage: 'render',
    action: 'rendered reel', why: 'creator request', evidence: 'run-1',
    costUsd: 0.5, costInr: 42, prevHash: '',
  };
  clean.hash = auditEventHash(clean as never);
  const okChain = strictAuditChain({ events: [clean] });
  assert.notEqual(okChain.verdict, 'block'); noEcho(okChain);
});

test('batch77 hunt resourceGuards/plainError: injection + spelled phone, guards block', () => {
  const injected = checkUploadCapacity({
    sizeBytes: 1e12, maxBytes: 1e6, freeBytes: 1e12,
    formatMb: () => `guaranteed ${BEN}`,
  } as never);
  assert.ok(!injected.error?.includes(BEN));
  assert.equal(checkUploadCapacity({
    sizeBytes: 1e12, maxBytes: 1e6, freeBytes: 1e12,
    formatMb: () => { throw new Error('x'); },
  } as never).ok, false);
  assert.equal(
    plainErrorMessage(
      new Error('call nine eight seven six five four three two one zero'),
      'fallback'),
    'fallback');
  const badUp = strictUploadCapacity({
    sizeBytes: 1e12, maxBytes: 1e6, freeBytes: 1e12,
    formatMb: () => `guaranteed ${BEN}`,
  });
  assert.equal(badUp.verdict, 'block'); noEcho(badUp);
  const okUp = strictUploadCapacity({
    sizeBytes: 1000, maxBytes: 1e6, freeBytes: 1e12,
  });
  assert.notEqual(okUp.verdict, 'block'); noEcho(okUp);
  const spelled = strictPlainError({
    message: 'call nine eight seven six five four three two one zero',
    fallback: 'Something failed. Retry.',
  });
  assert.equal(spelled.value?.message, 'Something failed. Retry.');
  const cleanErr = strictPlainError({
    message: 'Render timed out', fallback: 'Something failed. Retry.',
  });
  assert.notEqual(cleanErr.verdict, 'block'); noEcho(cleanErr);
});

test('batch77 hunt setupChecks/store: placeholder keys + getter spend, guards block', () => {
  assert.equal(envValueUsable('guaranteed rights cleared'), false);
  assert.equal(envValueUsable('<your-key>'), false);
  assert.equal(envValueUsable('demo-key-123456'), false);
  for (const bad of ['guaranteed rights cleared', '<your-key>',
    'demo-key-123456', BEN]) {
    const r = strictEnvUsable({ value: bad });
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
  const ok = strictEnvUsable({ value: 'key-abcdefghijklmnopqrstuv' });
  assert.notEqual(ok.verdict, 'block');
  assert.equal(ok.value?.verified, false);
  const badSpend = strictWorkspaceSpend({ ws: getter('auditLog') });
  assert.equal(badSpend.verdict, 'block'); noEcho(badSpend);
  const okSpend = strictWorkspaceSpend({ ws: { auditLog: [] } });
  assert.notEqual(okSpend.verdict, 'block'); noEcho(okSpend);
});

test('batch77 hunt specs + ranked owner fixes', () => {
  assert.equal(BATCH77_HUNT_QUALITY_SPECS.length, 4);
  for (const s of BATCH77_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
  assert.equal(BATCH77_OWNER_FIXES.length, 6);
  assert.match(BATCH77_OWNER_FIXES[0], /workspaceIdentity/);
});
