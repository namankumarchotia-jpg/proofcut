import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  applyProviderVerifications,
  isVerificationStale,
  loadProviderVerifications,
  MAX_PROVIDER_VERIFICATION_ENTRIES,
  recordProviderVerification,
} from './providerVerification';
import type { ProviderProbeResult } from '../src/types/studio';

function row(overrides: Partial<ProviderProbeResult> = {}): ProviderProbeResult {
  return {
    id: 'groq', name: 'Groq', category: 'llm', status: 'Not connected yet',
    envVar: 'GROQ_API_KEY', configured: true, maskedKey: 'Present in server env (value hidden)',
    commercialNote: 'Free', detail: 'Key detected.', checkedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('provider verification memory', () => {
  it('persists seat/timestamp/latency only and restores Working after restart', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-health-'));
    const file = path.join(dir, 'verifications.json');
    try {
      const verifiedAt = new Date(Date.now() - 60_000).toISOString();
      recordProviderVerification(row({ status: 'Working', checkedAt: verifiedAt, latencyMs: 163, httpStatus: 200 }), file);
      const raw = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(raw, /maskedKey|GROQ_API_KEY|value hidden/);
      // Simulate restart: fresh load from disk.
      const loaded = loadProviderVerifications(file);
      const [merged] = applyProviderVerifications([row()], loaded);
      assert.equal(merged.status, 'Working');
      assert.equal(merged.lastVerifiedAt, verifiedAt);
      assert.equal(merged.verificationStale, false);
      assert.equal(merged.latencyMs, 163);
      assert.match(merged.detail, /Last verified/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('stale verification is labelled stale, never currently working', () => {
    const old = new Date(Date.now() - 8 * 24 * 60 * 60_000).toISOString();
    assert.equal(isVerificationStale(old), true);
    const verifications = new Map([['groq', {
      providerId: 'groq', verifiedAt: old, latencyMs: 163, httpStatus: 200, configured: true,
    }]]);
    const [merged] = applyProviderVerifications([row({ status: 'Working' })], verifications);
    assert.equal(merged.status, 'Not connected yet');
    assert.equal(merged.verificationStale, true);
    assert.match(merged.detail, /stale, click Test to re-verify/);
  });

  it('failed probes are not recorded; config change drops the memory', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-health-'));
    const file = path.join(dir, 'verifications.json');
    try {
      assert.equal(recordProviderVerification(row({ status: 'Failed' }), file), null);
      assert.equal(loadProviderVerifications(file).size, 0);
      const verifications = new Map([['groq', {
        providerId: 'groq', verifiedAt: new Date().toISOString(), latencyMs: 1, httpStatus: 200, configured: true,
      }]]);
      const [merged] = applyProviderVerifications([row({ configured: false })], verifications);
      assert.equal(merged.status, 'Not connected yet');
      assert.equal(merged.lastVerifiedAt, undefined);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('batch38 providerVerification owner fix: fail closed', () => {
  const NOW = Date.parse('2026-12-14T12:00:00Z');
  const fresh = '2026-12-13T12:00:00Z';
  const forged = (over: object = {}) => new Map([['gemini', {
    providerId: 'gemini', verifiedAt: fresh, latencyMs: 10,
    httpStatus: 200, configured: true, ...over,
  } as never]]);

  it('future verifiedAt never shows Working (load, apply, stale)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-health-'));
    const file = path.join(dir, 'verifications.json');
    try {
      fs.writeFileSync(file, JSON.stringify([{
        providerId: 'gemini', verifiedAt: '2999-01-01T00:00:00Z',
        latencyMs: null, httpStatus: 200, configured: true,
      }]));
      assert.equal(loadProviderVerifications(file, NOW).size, 0);
      const [merged] = applyProviderVerifications(
        [row({ id: 'gemini' })],
        forged({ verifiedAt: '2999-01-01T00:00:00Z', httpStatus: 999 }),
        NOW,
      );
      assert.notEqual(merged.status, 'Working');
      assert.equal(merged.lastVerifiedAt, undefined);
      assert.equal(isVerificationStale('2999-01-01T00:00:00Z', NOW), true);
      assert.equal(isVerificationStale(fresh, NaN), true);
      assert.equal(isVerificationStale('garbage', NOW), true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('configured "false" (string) is corrupt, never parsed true', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-health-'));
    const file = path.join(dir, 'verifications.json');
    try {
      fs.writeFileSync(file, JSON.stringify([
        { providerId: 'gemini', verifiedAt: fresh, latencyMs: 1, httpStatus: 200, configured: 'false' },
        { providerId: 'groq', verifiedAt: fresh, latencyMs: 1, httpStatus: 200, configured: true },
      ]));
      const loaded = loadProviderVerifications(file, NOW);
      assert.equal(loaded.has('gemini'), false);
      assert.equal(loaded.has('groq'), true);
      const [merged] = applyProviderVerifications(
        [row({ id: 'gemini', configured: true })], forged({ configured: 'false' }), NOW);
      assert.notEqual(merged.status, 'Working');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('duplicate rows poison the provider; bounds enforced on load', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-health-'));
    const file = path.join(dir, 'verifications.json');
    try {
      fs.writeFileSync(file, JSON.stringify([
        { providerId: 'gemini', verifiedAt: fresh, latencyMs: 1, httpStatus: 402, configured: true },
        { providerId: 'gemini', verifiedAt: fresh, latencyMs: 1, httpStatus: 999, configured: true },
        { providerId: 'groq', verifiedAt: fresh, latencyMs: -5, httpStatus: 200, configured: true },
        { providerId: 'openai', verifiedAt: fresh, latencyMs: 1, httpStatus: 99, configured: true },
      ]));
      assert.equal(loadProviderVerifications(file, NOW).size, 0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('record rejects traversal id, garbage/future checkedAt, bad bounds', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-health-'));
    const file = path.join(dir, 'verifications.json');
    try {
      const base = row({ status: 'Working', checkedAt: fresh, latencyMs: 10, httpStatus: 200 });
      assert.equal(recordProviderVerification({ ...base, id: '../../etc' }, file, NOW), null);
      assert.equal(recordProviderVerification({ ...base, checkedAt: 'garbage' }, file, NOW), null);
      assert.equal(
        recordProviderVerification({ ...base, checkedAt: '2999-01-01T00:00:00Z' }, file, NOW), null);
      assert.equal(
        recordProviderVerification({ ...base, latencyMs: Infinity }, file, NOW), null);
      assert.equal(
        recordProviderVerification({ ...base, httpStatus: 999 }, file, NOW), null);
      assert.equal(
        recordProviderVerification({ ...base, configured: 'false' as never }, file, NOW), null);
      assert.equal(
        recordProviderVerification({ ...base, configured: false }, file, NOW), null);
      const [unconfigured] = applyProviderVerifications(
        [row({ id: 'gemini', configured: false })], forged({ configured: false }), NOW);
      assert.notEqual(unconfigured.status, 'Working');
      assert.equal(fs.existsSync(file), false);
      // Honest row still records and restores.
      assert.ok(recordProviderVerification(base, file, NOW));
      const [merged] = applyProviderVerifications([row()], loadProviderVerifications(file, NOW), NOW);
      assert.equal(merged.status, 'Working');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('batch80 providerVerification owner fix: sensitive id, forged clock, bound, getters', () => {
  const NOW = Date.parse('2026-12-14T12:00:00Z');
  const fresh = '2026-12-13T12:00:00.000Z';
  const PHONE = '9876543210';
  const BEN = '৯৮৭৬৫৪৩২১০১';
  const clean = (v: unknown): void => {
    const text = JSON.stringify(v);
    assert.ok(!text.includes(PHONE), text.slice(0, 300));
    assert.ok(!text.includes(BEN), text.slice(0, 300));
    assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
  };
  const entryFor = (providerId: string) => new Map([[providerId, {
    providerId, verifiedAt: fresh, latencyMs: 10, httpStatus: 200, configured: true,
  }]]);

  it('phone/guarantee provider ids never verify or read Working (load/record/apply)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-b80-'));
    const file = path.join(dir, 'verifications.json');
    try {
      const badIds = [
        PHONE, '987-654-3210', 'provider-987654321', BEN,
        'guaranteed', 'guarantee-provider', 'guar4nteed', 'clearance-x',
      ];
      fs.writeFileSync(file, JSON.stringify(badIds.map((providerId) => ({
        providerId, verifiedAt: fresh, latencyMs: 1, httpStatus: 200, configured: true,
      }))));
      assert.equal(loadProviderVerifications(file, NOW).size, 0);
      for (const id of badIds) {
        assert.equal(recordProviderVerification(
          row({ id, status: 'Working', checkedAt: fresh, latencyMs: 1, httpStatus: 200 }),
          path.join(dir, 'record.json'), NOW), null, id);
        const applied = applyProviderVerifications(
          [row({ id, status: 'Working', detail: `guaranteed ${BEN}` })],
          entryFor(id), NOW);
        assert.notEqual(applied[0].status, 'Working', id);
        assert.equal(applied[0].lastVerifiedAt, undefined, id);
        clean(applied);
      }
      assert.equal(fs.existsSync(path.join(dir, 'record.json')), false);
      // Legit seat ids still restore Working on a fresh entry.
      for (const id of ['groq', 'gemini-tts', 'elevenlabs', 'provider-123']) {
        const [merged] = applyProviderVerifications([row({ id })], entryFor(id), NOW);
        assert.equal(merged.status, 'Working', id);
        assert.equal(merged.verificationStale, false, id);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('guarantee/phone detail is withheld generic; clean detail kept', () => {
    for (const detail of [
      `guaranteed ${BEN}`, `call ${PHONE}`, 'mail me at a@example.com',
      'nine eight seven six five four three two one zero',
    ]) {
      const [merged] = applyProviderVerifications(
        [row({ detail })], entryFor('groq'), NOW);
      assert.equal(merged.status, 'Working');
      assert.match(merged.detail, /withheld/);
      assert.match(merged.detail, /Last verified 2026-12-13/);
      clean(merged);
    }
    const [kept] = applyProviderVerifications(
      [row({ detail: 'Key detected at 93.184.216.34.' })], entryFor('groq'), NOW);
    assert.match(kept.detail, /93\.184\.216\.34/);
    assert.match(kept.detail, /Last verified 2026-12-13/);
  });

  it('2099/future clock is stale and restores nothing; past test clock still works', () => {
    const clock2099 = Date.parse('2099-01-01T00:00:00Z');
    assert.equal(isVerificationStale('2098-12-31T00:00:00Z', clock2099), true);
    assert.equal(
      isVerificationStale(new Date().toISOString(), Date.now() + 24 * 60 * 60_000), true);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-b80-'));
    const file = path.join(dir, 'verifications.json');
    try {
      fs.writeFileSync(file, JSON.stringify([{
        providerId: 'groq', verifiedAt: '2098-12-31T00:00:00Z',
        latencyMs: 1, httpStatus: 200, configured: true,
      }]));
      assert.equal(loadProviderVerifications(file, clock2099).size, 0);
      assert.equal(recordProviderVerification(
        row({ status: 'Working', checkedAt: '2098-12-31T00:00:00Z', latencyMs: 1, httpStatus: 200 }),
        path.join(dir, 'record.json'), clock2099), null);
      const [merged] = applyProviderVerifications(
        [row({ status: 'Working' })],
        new Map([['groq', {
          providerId: 'groq', verifiedAt: '2098-12-31T00:00:00Z',
          latencyMs: 1, httpStatus: 200, configured: true,
        }]]),
        clock2099);
      assert.notEqual(merged.status, 'Working');
      assert.equal(merged.lastVerifiedAt, undefined);
      // Honest past injected clock: fresh entry still restores.
      const [honest] = applyProviderVerifications([row()], entryFor('groq'), NOW);
      assert.equal(honest.status, 'Working');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('apply/load/record bounded at cap, refuse-new, known seats still update', () => {
    const cap = MAX_PROVIDER_VERIFICATION_ENTRIES;
    const many = applyProviderVerifications(
      Array.from({ length: 2000 }, (_, i) => row({ id: `p${i}` })),
      new Map(), NOW);
    assert.equal(many.length, cap);
    assert.equal(many[cap - 1].id, `p${cap - 1}`);
    assert.ok(!many.some((p) => p.id === `p${cap}`));

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-b80-'));
    const file = path.join(dir, 'verifications.json');
    try {
      const rows = Array.from({ length: cap + 88 }, (_, i) => ({
        providerId: `p${i}`, verifiedAt: fresh, latencyMs: 1,
        httpStatus: 200, configured: true,
      }));
      fs.writeFileSync(file, JSON.stringify(rows));
      const loaded = loadProviderVerifications(file, NOW);
      assert.equal(loaded.size, cap);
      assert.ok(loaded.has('p0'));
      assert.ok(!loaded.has(`p${cap}`));
      // New seat at cap refused without evicting; known seat updates.
      assert.equal(recordProviderVerification(
        row({ id: 'new-seat', status: 'Working', checkedAt: fresh, latencyMs: 1, httpStatus: 200 }),
        file, NOW), null);
      assert.equal(loadProviderVerifications(file, NOW).size, cap);
      assert.ok(recordProviderVerification(
        row({ id: 'p0', status: 'Working', checkedAt: fresh, latencyMs: 42, httpStatus: 200 }),
        file, NOW));
      assert.equal(loadProviderVerifications(file, NOW).get('p0')?.latencyMs, 42);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('getter params fail closed, never throw, never echo', () => {
    const getter = (key: string, base: Record<string, unknown> = {}) => {
      Object.defineProperty(base, key, {
        enumerable: true,
        get() { throw new Error(`boom guaranteed ${BEN}`); },
      });
      return base;
    };
    // Getter provider id: identity unreadable, never Working.
    let getterId: ReturnType<typeof applyProviderVerifications> = [];
    assert.doesNotThrow(() => {
      getterId = applyProviderVerifications(
        [getter('id', { configured: true, status: 'Working' })] as never,
        entryFor('groq'), NOW);
    });
    assert.notEqual(getterId[0].status, 'Working');
    clean(getterId);
    // Getter detail: detail withheld generic, verified seat stands.
    let getterDetail: ReturnType<typeof applyProviderVerifications> = [];
    assert.doesNotThrow(() => {
      getterDetail = applyProviderVerifications(
        [getter('detail', { id: 'groq', configured: true, status: 'Working' })] as never,
        entryFor('groq'), NOW);
    });
    assert.equal(getterDetail[0].status, 'Working');
    assert.match(getterDetail[0].detail, /withheld/);
    clean(getterDetail);
    // Getter element in the providers array.
    const arr: unknown[] = [row()];
    Object.defineProperty(arr, '0', {
      get() { throw new Error(`boom ${PHONE}`); },
    });
    let fromArr: ReturnType<typeof applyProviderVerifications> = [];
    assert.doesNotThrow(() => {
      fromArr = applyProviderVerifications(arr as never, new Map(), NOW);
    });
    assert.notEqual(fromArr[0].status, 'Working');
    clean(fromArr);
    // Getter verification entry and a Map whose get throws.
    const [getterEntry] = applyProviderVerifications(
      [row()], new Map([['groq', getter('verifiedAt', {
        providerId: 'groq', latencyMs: 1, httpStatus: 200, configured: true,
      }) as never]]), NOW);
    assert.notEqual(getterEntry.status, 'Working');
    class ThrowingMap extends Map<string, never> {
      override get(): never { throw new Error(`boom ${PHONE}`); }
    }
    let fromMap: ReturnType<typeof applyProviderVerifications> = [];
    assert.doesNotThrow(() => {
      fromMap = applyProviderVerifications(
        [row({ status: 'Working' })], new ThrowingMap() as never, NOW);
    });
    assert.notEqual(fromMap[0].status, 'Working');
    clean(fromMap);
    // Getter record result: nothing stored, no throw.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-b80-'));
    try {
      const file = path.join(dir, 'verifications.json');
      let recorded: unknown = 'unset';
      assert.doesNotThrow(() => {
        recorded = recordProviderVerification(
          getter('status', { id: 'groq', configured: true }) as never, file, NOW);
      });
      assert.equal(recorded, null);
      assert.equal(fs.existsSync(file), false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    assert.equal(isVerificationStale(getter('x') as never, NOW), true);
  });

  it('corrupt merge inputs fail closed: non-Map, string configured, forged claim stripped', () => {
    const [nonMap] = applyProviderVerifications(
      [row({ status: 'Working' })], null as never, NOW);
    assert.notEqual(nonMap.status, 'Working');
    const [stringConfigured] = applyProviderVerifications(
      [row({ status: 'Working', configured: 'false' as never })],
      entryFor('groq'), NOW);
    assert.notEqual(stringConfigured.status, 'Working');
    assert.equal(stringConfigured.configured, false);
    const [forgedClaim] = applyProviderVerifications(
      [row({
        status: 'Not connected yet',
        lastVerifiedAt: '2098-12-31T00:00:00Z', verificationStale: false,
      })],
      new Map(), NOW);
    assert.equal(forgedClaim.lastVerifiedAt, undefined);
    assert.equal(forgedClaim.verificationStale, undefined);
  });
});
