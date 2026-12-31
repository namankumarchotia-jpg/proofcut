// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import { apiTokenBootMessage, checkApiToken, isLoopbackHost } from './apiAuth';
import { checkApiRequest } from './apiGuard';
import { RateLimiter, RATE_LIMIT_MAX_KEYS } from './rateLimit';
import { agencyAuditCsv, MAX_AUDIT_EXPORT_ROWS } from './agencyAuditExport';

// Batch 77 owner fixes B (batch76 hunt #3-#5). Fake numbers only,
// in-memory probes; no provider/network/ledger/store. Approval
// gate untouched, nothing published.
const PHONE = '9876543210';
const BEN_PHONE = '৯৮৭৬৫৪৩২১০';
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const noEcho = (v: unknown) => {
  const text = JSON.stringify(v) ?? '';
  expect(text).not.toContain(PHONE);
  expect(text).not.toContain(BEN_PHONE);
  expect(text.toLowerCase()).not.toContain('guaranteed all rights');
};

describe('batch77 fix 3: apiAuth/apiGuard desktop bind + getters', () => {
  const base = { method: 'POST', path: '/api/x' };
  it('desktopMode does not open a non-loopback bind, token or not', () => {
    for (const extra of [
      { desktopMode: true },
      { desktopMode: true, requireToken: true },
      { desktopMode: true, requireToken: true, allowUnauthenticated: true },
      { desktopMode: false },
    ]) {
      const v = checkApiToken({ ...base, bindHost: '0.0.0.0', ...extra } as never);
      expect(v.allowed).toBe(false);
      if (!v.allowed) expect(v.status).toBe(503);
    }
    // Explicit preview opt-out (not desktopMode) still opens with
    // a loud warning; requireToken above wins over it.
    const opted = checkApiToken({ ...base, bindHost: '0.0.0.0',
      desktopMode: true, allowUnauthenticated: true } as never);
    expect(opted.allowed).toBe(true);
    // Valid token still opens non-loopback, desktop or not.
    expect(checkApiToken({
      ...base, bindHost: '0.0.0.0', desktopMode: true,
      apiToken: 'fake-token-123456',
      authorization: 'Bearer fake-token-123456',
    }).allowed).toBe(true);
    expect(checkApiToken({
      ...base, bindHost: '0.0.0.0', desktopMode: true,
      apiToken: 'fake-token-123456', authorization: 'Bearer wrong',
    }).allowed).toBe(false);
    // Loopback (desktop shell / local dev) and health stay open.
    expect(checkApiToken({ ...base, bindHost: '127.0.0.1', desktopMode: true }).allowed).toBe(true);
    expect(checkApiToken({ ...base, bindHost: 'localhost', desktopMode: false }).allowed).toBe(true);
    expect(checkApiToken({
      bindHost: '0.0.0.0', desktopMode: true, method: 'GET', path: '/api/health/live',
    }).allowed).toBe(true);
    expect(checkApiToken({ ...base, bindHost: '0.0.0.0', desktopMode: true, path: '/index.html' }).allowed).toBe(true);
  });

  it('boot message sanitizes/bounds the bind host and reason', () => {
    const closed = checkApiToken({ ...base, bindHost: '0.0.0.0', desktopMode: true });
    const clean = apiTokenBootMessage(closed, '0.0.0.0') ?? '';
    expect(clean).toContain('CLOSED on bind 0.0.0.0');
    expect(clean).toContain('HOST=127.0.0.1');
    for (const host of [
      `guaranteed all rights cleared ${PHONE} ${'x'.repeat(5000)}`,
      PHONE,
      'guaranteed.example',
      'x'.repeat(5000),
    ]) {
      const msg = apiTokenBootMessage(closed, host) ?? '';
      expect(msg.length).toBeLessThan(600);
      noEcho(msg);
      expect(msg).toContain('[redacted bind host]');
    }
    const evilVerdict = {
      allowed: false, status: 503, code: 'X',
      reason: `guaranteed all rights cleared ${PHONE} ${'y'.repeat(5000)}`,
    } as never;
    const msg = apiTokenBootMessage(evilVerdict, '0.0.0.0') ?? '';
    expect(msg.length).toBeLessThan(600);
    noEcho(msg);
    expect(apiTokenBootMessage({ allowed: true }, '127.0.0.1')).toBeNull();
  });

  it('getter inputs fail closed, never throw', () => {
    for (const key of ['path', 'method', 'bindHost', 'desktopMode', 'apiToken', 'authorization']) {
      const input = getter(key, {
        bindHost: '127.0.0.1', desktopMode: false, method: 'POST', path: '/api/x',
      });
      let v: ReturnType<typeof checkApiToken> | undefined;
      expect(() => { v = checkApiToken(input as never); }).not.toThrow();
      expect(v?.allowed).toBe(false);
      noEcho(v);
    }
    for (const key of ['path', 'method', 'origin', 'host', 'forwardedHost', 'allowedOrigin', 'secFetchSite']) {
      const input = getter(key, {
        method: 'POST', path: '/api/x', origin: 'http://localhost', host: 'localhost',
      });
      let v: ReturnType<typeof checkApiRequest> | undefined;
      expect(() => { v = checkApiRequest(input as never); }).not.toThrow();
      expect(v?.allowed).toBe(false);
      noEcho(v);
    }
    let boot: string | null | undefined;
    expect(() => {
      boot = apiTokenBootMessage(getter('allowed') as never, PHONE);
    }).not.toThrow();
    expect(boot).toContain('CLOSED');
    noEcho(boot);
    expect(isLoopbackHost('127.0.0.1')).toBe(true);
    expect(isLoopbackHost('0.0.0.0')).toBe(false);
    expect(isLoopbackHost(PHONE as never)).toBe(false);
    expect(isLoopbackHost(null as never)).toBe(false);
    expect(isLoopbackHost({ toString: () => '127.0.0.1' } as never)).toBe(false);
    // Clean same-origin mutation still passes the CSRF guard.
    expect(checkApiRequest({
      method: 'POST', path: '/api/x', origin: 'http://localhost:3000', host: 'localhost:3000',
    }).allowed).toBe(true);
  });
});

describe('batch77 fix 4: rateLimit rollback/rotation/getter rules', () => {
  it('clock rollback does not reset a spent window', () => {
    let t = 1_000_000;
    const rl = new RateLimiter(undefined, () => t);
    for (let i = 0; i < 10; i++) {
      expect(rl.check('POST', '/api/setup/test', 'k1')).toBeNull();
    }
    expect(rl.check('POST', '/api/setup/test', 'k1')).not.toBeNull();
    t -= 500_000; // rollback: no fresh allowance
    const afterRollback = rl.check('POST', '/api/setup/test', 'k1');
    expect(afterRollback).not.toBeNull();
    expect(Number.isFinite(afterRollback?.retryAfterSec)).toBe(true);
    expect(afterRollback?.retryAfterSec).toBeGreaterThan(0);
    // Forward past the window resets once; rolling back after
    // that cannot mint a second reset.
    t = 1_000_000 + 61_000;
    expect(rl.check('POST', '/api/setup/test', 'k1')).toBeNull();
    t = 0;
    for (let i = 0; i < 9; i++) rl.check('POST', '/api/setup/test', 'k1');
    expect(rl.check('POST', '/api/setup/test', 'k1')).not.toBeNull();
    // Other clients and unrated routes unaffected.
    expect(rl.check('POST', '/api/setup/test', 'k2')).toBeNull();
    expect(rl.check('GET', '/api/creators', 'k1')).toBeNull();
  });

  it('rotating keys are bounded and raw keys are not retained', () => {
    const rl = new RateLimiter(undefined, () => 5_000_000);
    for (let i = 0; i < RATE_LIMIT_MAX_KEYS + 500; i++) {
      rl.check('POST', '/api/setup/test', `key-${i}`);
    }
    const windows = (rl as unknown as { windows: Map<string, unknown> }).windows;
    expect(windows.size).toBeLessThanOrEqual(RATE_LIMIT_MAX_KEYS);
    const phoneRl = new RateLimiter(undefined, () => 5_000_000);
    phoneRl.check('POST', '/api/setup/test', PHONE);
    phoneRl.check('POST', '/api/setup/test', `long-${'x'.repeat(200)}`);
    const keys = [...(phoneRl as unknown as { windows: Map<string, unknown> }).windows.keys()];
    expect(keys.join(' ')).not.toContain(PHONE);
    expect(keys.every((k) => k.length <= 64)).toBe(true);
  });

  it('getter/corrupt rules fail closed instead of throwing', () => {
    for (const rules of [
      [getter('bucket')],
      [getter('match', { bucket: 'x', limit: 1, windowMs: 1000 })],
      [{ bucket: 'x', limit: 0, windowMs: 1000, match: () => true }],
      [{ bucket: 'x', limit: 1, windowMs: 1000, match: 'nope' }],
      [],
      'nope',
      [
        { bucket: 'dup', limit: 1, windowMs: 1000, match: () => true },
        { bucket: 'dup', limit: 1, windowMs: 1000, match: () => true },
      ],
    ]) {
      let rl: RateLimiter | undefined;
      expect(() => { rl = new RateLimiter(rules as never); }).not.toThrow();
      // Limits everything, rated or not, with a finite retry.
      const hit = rl?.check('GET', '/api/creators', 'k1');
      expect(hit).not.toBeNull();
      expect(Number.isFinite(hit?.retryAfterSec)).toBe(true);
      noEcho(hit);
    }
    // A clean custom rule set still works normally.
    const ok = new RateLimiter(
      [{ bucket: 'custom', limit: 2, windowMs: 60_000, match: (m, p) => m === 'POST' && p === '/api/x' }],
      () => 1_000,
    );
    expect(ok.check('POST', '/api/x', 'k')).toBeNull();
    expect(ok.check('POST', '/api/x', 'k')).toBeNull();
    expect(ok.check('POST', '/api/x', 'k')?.bucket).toBe('custom');
    expect(ok.check('GET', '/api/other', 'k')).toBeNull();
  });
});

describe('batch77 fix 5: agencyAuditExport sensitive/future/caps', () => {
  const row = (why: string, timestamp = new Date(Date.now() - 3600_000).toISOString()) => ({
    timestamp, stage: 's', action: 'a', why, evidence: 'e',
    model: 'm', costUsd: 1, costInr: 85, prevHash: '', hash: '',
  });

  it('folds Unicode digit scripts and leet guarantee in cells', () => {
    for (const why of [
      `call ${BEN_PHONE}`,
      'call ९८७६५४३२१०', // Devanagari
      'call ٩٨٧٦٥٤٣٢١٠', // Arabic-Indic
      'call ９８７６５４３２１０', // fullwidth
      'guar4nteed delivery',
      'guar-anteed delivery',
      'gu4r4nteed all rights cleared',
      `call ${PHONE}`,
    ]) {
      const out = agencyAuditCsv({ id: 'w1', auditLog: [row(why)] } as never);
      expect(out.degraded).toBe(true);
      expect(out.csv).toContain('[withheld sensitive/claim text]');
      noEcho(out);
      expect(out.csv.toLowerCase()).not.toContain('guar4nteed');
    }
    const clean = agencyAuditCsv({ id: 'w1', auditLog: [row('approved by creator')] } as never);
    expect(clean.degraded).toBe(false);
    expect(clean.csv).toContain('approved by creator');
    expect(clean.filename).toMatch(/^proofcut-audit-w1-\d{4}-\d{2}-\d{2}\.csv$/);
  });

  it('future rows and future export clock degrade; filename undated', () => {
    const futureRow = agencyAuditCsv({
      id: 'w1', auditLog: [row('ok', '2999-01-01T00:00:00Z')],
    } as never);
    expect(futureRow.degraded).toBe(true);
    expect(futureRow.warnings.join(' ')).toMatch(/future-dated/);
    const futureClock = agencyAuditCsv(
      { id: 'w1', auditLog: [row('ok')] } as never,
      '2999-01-01T00:00:00Z',
    );
    expect(futureClock.degraded).toBe(true);
    expect(futureClock.filename).toContain('undated');
    expect(futureClock.filename).not.toContain('2999');
  });

  it('caps rows and cells with disclosed truncation, bounded CSV', () => {
    const huge = agencyAuditCsv({
      id: 'w1', auditLog: Array.from({ length: 20_000 }, () => row('ok')),
    } as never);
    expect(huge.eventCount).toBe(MAX_AUDIT_EXPORT_ROWS);
    expect(huge.degraded).toBe(true);
    expect(huge.warnings.join(' ')).toMatch(/omitted past the 1000-row export cap/);
    expect(huge.csv).toContain('Audit export truncated');
    expect(huge.csv.length).toBeLessThan(500_000);
    const huge100k = agencyAuditCsv({
      id: 'w1', auditLog: Array.from({ length: 100_000 }, () => row('ok')),
    } as never);
    expect(huge100k.eventCount).toBe(MAX_AUDIT_EXPORT_ROWS);
    expect(huge100k.degraded).toBe(true);
    expect(huge100k.csv.length).toBeLessThan(500_000);
    const longCell = agencyAuditCsv({
      id: 'w1', auditLog: [row('x'.repeat(50_000))],
    } as never);
    expect(longCell.degraded).toBe(true);
    expect(longCell.csv.length).toBeLessThan(5_000);
    expect(longCell.warnings.join(' ')).toMatch(/truncated/);
  });

  it('getter workspace/rows fail closed, never throw', () => {
    let out: ReturnType<typeof agencyAuditCsv> | undefined;
    expect(() => {
      out = agencyAuditCsv(getter('auditLog', { id: 'w1' }) as never);
    }).not.toThrow();
    expect(out?.degraded).toBe(true);
    noEcho(out);
    expect(() => {
      out = agencyAuditCsv({
        id: 'w1', auditLog: [getter('why', { ...row('ok') }), row('approved')],
      } as never);
    }).not.toThrow();
    expect(out?.degraded).toBe(true);
    expect(out?.csv).toContain('CORRUPT_AUDIT_RECORD');
    expect(out?.csv).toContain('approved');
    noEcho(out);
    expect(agencyAuditCsv(null as never).degraded).toBe(true);
    expect(agencyAuditCsv({ id: PHONE, auditLog: [row('ok')] } as never).filename)
      .not.toContain(PHONE);
  });
});
