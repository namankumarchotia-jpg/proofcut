// Batch 78 owner fixes (batch77 hunt): workspaceIdentity,
// opsHealth, resourceGuards, plainError, setupChecks, store.
// In-memory only; nothing approves/posts/publishes/spends.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  authorizeIdentity, identityConfigured, parseIdentityConfig,
  resolveIdentity, roleFor, workspacesFor,
} from './workspaceIdentity';
import {
  auditEventHash, healthPayload, verifyAuditChain,
} from './opsHealth';
import { checkUploadCapacity } from './resourceGuards';
import { plainErrorMessage, plainErrorSensitiveHit } from './plainError';
import { envValueUsable } from './setupChecks';
import {
  computeWorkspaceDaySpendUsd, computeWorkspaceSpendSummary,
} from './store';

const BEN = '৯৮৭৬৫৪৩২১০১';
const TOK = 'tok-1234567890abcdef';
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error('boom 9876543210'); },
  });
  return base;
};

describe('batch78 workspaceIdentity owner', () => {
  test('weak token, phone id, unbounded and getter config fail closed', () => {
    const weak = parseIdentityConfig({ PROOFCUT_USER_TOKENS: 'alice:x' });
    expect(resolveIdentity(weak, 'x')).toBeNull();
    expect(weak.errors?.length).toBeGreaterThan(0);
    expect(identityConfigured(weak)).toBe(true);
    const phone = parseIdentityConfig({
      PROOFCUT_USER_TOKENS: `${BEN}:${TOK}`,
      PROOFCUT_WORKSPACE_MEMBERS: `ws1:${BEN}:owner`,
    });
    expect(phone.tokenHashes.size).toBe(0);
    expect(JSON.stringify(phone.errors)).not.toContain(BEN);
    const many = Array.from({ length: 500 }, (_, i) => `u${i}:${TOK}${i}`).join(',');
    const big = parseIdentityConfig({ PROOFCUT_USER_TOKENS: many });
    expect(big.errors?.length).toBeGreaterThan(0);
    expect(big.tokenHashes.size).toBe(0);
    const g = parseIdentityConfig(getter('PROOFCUT_USER_TOKENS') as never);
    expect(g.errors?.length).toBeGreaterThan(0);
    expect(authorizeIdentity({
      cfg: g, presentedToken: TOK, method: 'GET',
      path: '/api/creators/ws1', workspaceId: 'ws1',
    }).allowed).toBe(false);
    expect(authorizeIdentity({
      cfg: undefined as never, method: 'GET',
      path: '/api/creators/ws1', workspaceId: 'ws1',
    }).allowed).toBe(false);
    expect(authorizeIdentity({
      cfg: undefined as never, method: 'GET',
      path: '/api/health/live', workspaceId: null,
    }).allowed).toBe(true);
    expect(resolveIdentity(undefined as never, TOK)).toBeNull();
    expect(roleFor(undefined as never, 'ws1', 'alice')).toBeNull();
    expect(workspacesFor(undefined as never, 'alice')).toEqual([]);
    const clean = parseIdentityConfig({
      PROOFCUT_USER_TOKENS: `alice:${TOK}`,
      PROOFCUT_WORKSPACE_MEMBERS: 'ws1:alice:owner',
    });
    expect(clean.errors).toEqual([]);
    expect(resolveIdentity(clean, TOK)).toBe('alice');
    expect(roleFor(clean, 'ws1', 'alice')).toBe('owner');
    expect(workspacesFor(clean, 'alice')).toEqual(['ws1']);
  });
});

describe('batch78 opsHealth owner', () => {
  test('version echo, forged clock, forged chain, getters fail closed', () => {
    const forged = healthPayload({
      version: `guaranteed ${BEN}`, uptimeSec: 5, profileCount: 68,
      knowledgeCount: 9, providerConfigured: true, storageReady: true,
      now: new Date('2999-01-01'),
    } as never);
    expect(forged.status).toBe('degraded');
    expect(forged.version).toBe('unknown');
    expect(JSON.stringify(forged)).not.toContain(BEN);
    const ok = healthPayload({
      version: '0.1.0', uptimeSec: 5, profileCount: 68,
      knowledgeCount: 9, providerConfigured: true, storageReady: true,
    });
    expect(ok.status).toBe('ready');
    expect(healthPayload(getter('version') as never).status).toBe('degraded');
    const ev: Record<string, unknown> = {
      id: 'e1', timestamp: '2999-01-01T00:00:00Z', stage: 'guaranteed',
      action: `call ${BEN}`, why: 'rights cleared', evidence: 'x',
      costUsd: 1e12, costInr: 0, prevHash: '',
    };
    ev.hash = auditEventHash(ev as never);
    const verdict = verifyAuditChain([ev] as never);
    expect(verdict.ok).toBe(false);
    expect(JSON.stringify(verdict)).not.toContain(BEN);
    const clean: Record<string, unknown> = {
      id: 'e1', timestamp: new Date().toISOString(), stage: 'render',
      action: 'rendered reel', why: 'creator request', evidence: 'run-1',
      costUsd: 0.5, costInr: 42, prevHash: '',
    };
    clean.hash = auditEventHash(clean as never);
    expect(verifyAuditChain([clean] as never).ok).toBe(true);
    expect(verifyAuditChain([getter('id')] as never).ok).toBe(false);
    const dup = verifyAuditChain([clean, clean] as never);
    expect(dup.ok).toBe(false);
    expect(dup.reason).not.toContain('e1');
  });
});

describe('batch78 resourceGuards/plainError owner', () => {
  test('formatMb injection ignored, getters fail closed, spelled phone withheld', () => {
    const injected = checkUploadCapacity({
      sizeBytes: 1e12, maxBytes: 1e6, freeBytes: 1e12,
      formatMb: () => `guaranteed ${BEN}`,
    } as never);
    expect(injected.ok).toBe(false);
    expect(injected.error).not.toContain(BEN);
    expect(checkUploadCapacity(getter('sizeBytes') as never).ok).toBe(false);
    expect(checkUploadCapacity({
      sizeBytes: 1000, maxBytes: 1e6, freeBytes: 1e12,
    }).ok).toBe(true);
    expect(plainErrorSensitiveHit(
      'call nine eight seven six five four three two one zero')).toBe(true);
    expect(plainErrorMessage(
      new Error('call nine eight seven six five four three two one zero'),
      'fallback')).toBe('fallback');
    expect(plainErrorMessage(
      new Error('guar4nteed returns for everyone today'), 'fallback'))
      .toBe('fallback');
    expect(plainErrorMessage(new Error('Render timed out'), 'fallback'))
      .toBe('Render timed out');
  });
});

describe('batch78 setupChecks/store owner', () => {
  test('placeholder/guarantee/phone keys unusable; getter spend unmeasured', () => {
    expect(envValueUsable('guaranteed rights cleared')).toBe(false);
    expect(envValueUsable('<your-key>')).toBe(false);
    expect(envValueUsable('demo-key-123456')).toBe(false);
    expect(envValueUsable(BEN)).toBe(false);
    expect(envValueUsable('key-abcdefghijklmnopqrstuv')).toBe(true);
    expect(envValueUsable('test-value-123456')).toBe(true);
    const bad = computeWorkspaceSpendSummary(getter('auditLog') as never);
    expect(Number.isNaN(bad.todayUsd)).toBe(true);
    expect(Number.isNaN(computeWorkspaceDaySpendUsd(
      getter('costLedger') as never))).toBe(true);
    const ok = computeWorkspaceSpendSummary({ auditLog: [] } as never);
    expect(ok.todayUsd).toBe(0);
  });
});
