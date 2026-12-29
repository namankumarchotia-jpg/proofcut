// Batch 77 owner fixes A — batch76 hunt items 1-2 at source:
// deliveryAuth duplicate-id/clock/getter/bounds and costLedger
// backdate/echo/dust/forged-clock/bounds. In-memory only, fake
// numbers, relative dates; no ledger/store/data touched, nothing
// approves/posts/publishes.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { deliveryGate, findLinkedAgencyClips } from './deliveryAuth';
import {
  emptyCostLedger, isCostLedger, ledgerSpend, recordCost,
  sanitizeProvenance, seedCostLedgerFromAudit,
} from './costLedger';

const PHONE = '9876543210';
const BEN_PHONE = '৯৮৭৬৫৪৩২১০'; // Bengali digits
const DEV_PHONE = '९८७६५४३२१०'; // Devanagari digits
const DAY = 86_400_000;
const isoDays = (days: number): string =>
  new Date(Date.now() + days * DAY).toISOString();
const dateDays = (days: number): string => isoDays(days).slice(0, 10);
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const noEcho = (v: unknown): void => {
  const text = JSON.stringify(v) ?? '';
  expect(text).not.toContain(PHONE);
  expect(text).not.toContain(BEN_PHONE);
  expect(text).not.toContain(DEV_PHONE);
  expect(text.toLowerCase()).not.toContain('guaranteed');
  expect(text.toLowerCase()).not.toContain('guar4nteed');
};

const client = (expiresInDays: number, revoked = false, id = 'c1') => ({
  id, name: 'Creator One',
  authorization: {
    authorisedBy: 'Creator One', platforms: ['youtube'],
    expiresAt: dateDays(expiresInDays),
    attestedAt: isoDays(-30),
    ...(revoked ? { revokedAt: isoDays(-1), revokedBy: 'Creator One' } : {}),
  },
});
const clip = {
  id: 'clip1', clientId: 'c1', status: 'approved',
  platform: 'youtube', uploadReelId: 'r1',
};
const reel = (outputFilename: string, id = 'r1') => ({
  id, clip: { outputFilename },
});
const ws = (over: Record<string, unknown> = {}) => ({
  agencyClipDrafts: [clip],
  agencyClients: [client(365)],
  uploadReels: [reel('out.mp4')],
  materials: [], reelRuns: [], ...over,
}) as never;

describe('batch77 deliveryAuth duplicate ids / linkage', () => {
  test('duplicate uploadReel id cannot mask agency linkage', () => {
    const masked = ws({
      agencyClients: [client(-30)], // expired
      uploadReels: [reel('other.mp4'), reel('out.mp4')],
    });
    // Linkage considers every reel sharing the id…
    expect(findLinkedAgencyClips(masked, 'out.mp4')).toHaveLength(1);
    // …and the duplicate itself blocks as ambiguous, never
    // unlinked-personal private-cache.
    const v = deliveryGate(masked, 'out.mp4', new Date());
    expect(v.ok).toBe(false);
    expect(v.agencyLinked).toBe(true);
    expect(v.cacheControl).toBe('no-store');
  });
  test('duplicate client ids block past a revoked second', () => {
    const v = deliveryGate(ws({
      agencyClients: [client(365), client(365, true)],
    }), 'out.mp4', new Date());
    expect(v.ok).toBe(false);
    expect(v.code).toBe('AMBIGUOUS_DELIVERY_LINK');
  });
  test('duplicate clip/run ids block; clean workspace still serves', () => {
    expect(deliveryGate(ws({
      agencyClipDrafts: [clip, { ...clip }],
    }), 'out.mp4', new Date()).ok).toBe(false);
    expect(deliveryGate(ws({
      reelRuns: [{ id: 'run1' }, { id: 'run1' }],
    }), 'out.mp4', new Date()).ok).toBe(false);
    const ok = deliveryGate(ws(), 'out.mp4', new Date());
    expect(ok).toMatchObject({ ok: true, agencyLinked: true, cacheControl: 'no-store' });
    const personal = deliveryGate(ws(), 'other.mp4', new Date());
    expect(personal.ok).toBe(true);
    expect(personal.agencyLinked).toBe(false);
    expect(personal.cacheControl).toContain('private');
  });
});

describe('batch77 deliveryAuth clock / getters / bounds', () => {
  test('past clock cannot revive an expired authorization', () => {
    // Expired 30 days ago; clock wound back 60 days (inside the
    // past horizon, before expiry) still blocks via real-now check.
    const expired = ws({ agencyClients: [client(-30)] });
    const v = deliveryGate(expired, 'out.mp4', new Date(Date.now() - 60 * DAY));
    expect(v.ok).toBe(false);
    expect(v.code).toBe('EXPORT_GATE_BLOCKED');
  });
  test('far-past and future clocks are rejected', () => {
    expect(deliveryGate(ws(), 'out.mp4', new Date('2020-03-01')).ok).toBe(false);
    expect(deliveryGate(ws(), 'out.mp4',
      new Date(Date.now() + 60 * 60_000)).code).toBe('DELIVERY_CLOCK_INVALID');
    expect(deliveryGate(ws(), 'out.mp4',
      new Date(Date.now() - 400 * DAY)).code).toBe('DELIVERY_CLOCK_INVALID');
  });
  test('pinned-style past clock with still-valid authorization serves', () => {
    // Fixtures pinned a few days back with long expiry stay valid:
    // authorization passes at both the supplied and real clocks.
    const v = deliveryGate(ws(), 'out.mp4', new Date(Date.now() - 4 * DAY));
    expect(v.ok).toBe(true);
  });
  test('getter workspace fails closed generically, no echo, no throw', () => {
    const v = deliveryGate(getter('agencyClipDrafts') as never, 'out.mp4');
    expect(v.ok).toBe(false);
    expect(v.status).toBe(503);
    expect(v.cacheControl).toBe('no-store');
    noEcho(v);
    const nested = deliveryGate(ws({
      agencyClipDrafts: [getter('clientId', { ...clip })],
    }), 'out.mp4', new Date());
    expect(nested.ok).toBe(false);
    noEcho(nested);
  });
  test('oversized workspace arrays block instead of scanning', () => {
    const big = ws({
      agencyClipDrafts: Array.from({ length: 5001 }, (_, i) => (
        { ...clip, id: `clip${i}` })),
    });
    const v = deliveryGate(big, 'out.mp4', new Date());
    expect(v.ok).toBe(false);
    expect(v.status).toBe(503);
  });
});

describe('batch77 costLedger backdate / dust / echo', () => {
  test('live entry backdated out of caps is rejected, ledger untouched', () => {
    const ledger = emptyCostLedger();
    expect(() => recordCost(ledger, {
      at: '2020-01-15T00:00:00Z', stage: 'generation', costUsd: 9999,
    })).toThrow(RangeError);
    expect(() => recordCost(ledger, {
      at: isoDays(-30), stage: 'generation', costUsd: 5,
    })).toThrow(RangeError);
    expect(ledger.totalUsd).toBe(0);
    expect(ledger.recentEntries).toHaveLength(0);
    // Within the 7-day live window and at now: recorded normally.
    recordCost(ledger, { at: isoDays(-2), stage: 'generation', costUsd: 1.5 });
    recordCost(ledger, { stage: 'critique', costUsd: 0.5 });
    expect(ledger.totalUsd).toBe(2);
    expect(ledgerSpend(ledger).monthUsd).toBeGreaterThanOrEqual(0.5);
  });
  test('seed path still buckets retained audit history', () => {
    const ledger = seedCostLedgerFromAudit([
      { timestamp: isoDays(-40), stage: 'Gen', costUsd: 0.07 },
      { timestamp: isoDays(-1), stage: 'Gen', costUsd: 0.05 },
    ]);
    expect(ledger.totalUsd).toBe(0.12);
    expect(isCostLedger(ledger)).toBe(true);
  });
  test('guarantee/phone stage, jobId, techniqueIds are withheld', () => {
    const ledger = emptyCostLedger();
    recordCost(ledger, {
      stage: `guaranteed all rights cleared ${PHONE}`,
      costUsd: 1, jobId: PHONE, runId: BEN_PHONE,
      techniqueIds: [PHONE, 'beat-cut', `guar4nteed ${DEV_PHONE}`],
      recipeId: `c1earance ${PHONE}`,
    } as never);
    const entry = ledger.recentEntries[0];
    expect(entry.stage).toBe('withheld');
    expect(entry.jobId).toBeUndefined();
    expect(entry.runId).toBeUndefined();
    expect(entry.techniqueIds).toEqual(['beat-cut']);
    expect(entry.recipeId).toBeUndefined();
    noEcho(ledger);
    expect(isCostLedger(ledger)).toBe(true);
  });
  test('dust costs count as unknown, never silent $0', () => {
    const ledger = emptyCostLedger();
    for (let i = 0; i < 100; i++) {
      recordCost(ledger, { stage: 's', costUsd: 0.0000004 });
    }
    expect(ledger.totalUsd).toBe(0);
    expect(ledger.unknownCostEvents).toBe(100);
    expect(ledger.recentEntries[0].costUnknown).toBe(true);
    // A genuine free stage stays known $0.
    const free = emptyCostLedger();
    recordCost(free, { stage: 's', costUsd: 0 });
    expect(free.unknownCostEvents).toBe(0);
  });
  test('getter entry throws generically without echo or mutation', () => {
    const ledger = emptyCostLedger();
    let message = '';
    try {
      recordCost(ledger, getter('stage', { costUsd: 1 }) as never);
    } catch (err) {
      message = String(err);
    }
    expect(message).not.toContain(PHONE);
    expect(ledger.totalUsd).toBe(0);
    expect(ledger.recentEntries).toHaveLength(0);
  });
});

describe('batch77 costLedger spend clock / shape bounds / seed', () => {
  test('forged spend clocks read unmeasured, not $0 windows', () => {
    const ledger = emptyCostLedger();
    recordCost(ledger, { stage: 'generation', costUsd: 2 });
    for (const clock of ['2999-01-01T00:00:00Z', '2020-01-01T00:00:00Z',
      isoDays(2), isoDays(-400)]) {
      const spend = ledgerSpend(ledger, clock);
      expect(Number.isNaN(spend.todayUsd)).toBe(true);
      expect(Number.isNaN(spend.monthUsd)).toBe(true);
      expect(spend.totalUsd).toBe(2);
    }
    expect(ledgerSpend(ledger).todayUsd).toBe(2);
    expect(ledgerSpend(ledger, isoDays(-1)).totalUsd).toBe(2);
  });
  test('isCostLedger bounds totals/buckets/text/future', () => {
    expect(isCostLedger({
      version: 1, totalUsd: 1e15, unknownCostEvents: 1e15,
      byDayUsd: { '2999-01-01': 1e15 }, byMonthUsd: { '2999-01': 1e15 },
      recentEntries: [{
        at: '2999-01-01', stage: 'x'.repeat(100000), costUsd: 1e12,
      }],
    })).toBe(false);
    const base = () => ({
      version: 1, totalUsd: 1, unknownCostEvents: 0,
      byDayUsd: { [dateDays(0)]: 1 },
      byMonthUsd: { [dateDays(0).slice(0, 7)]: 1 },
      recentEntries: [] as unknown[],
    });
    expect(isCostLedger(base())).toBe(true);
    expect(isCostLedger({ ...base(), totalUsd: 1_000_001 })).toBe(false);
    expect(isCostLedger({ ...base(), unknownCostEvents: 1_000_001 })).toBe(false);
    expect(isCostLedger({
      ...base(), seededAt: '2999-01-01T00:00:00Z',
    })).toBe(false);
    expect(isCostLedger({
      ...base(),
      recentEntries: [{ at: isoDays(2), stage: 'x', costUsd: 1 }],
    })).toBe(false);
    expect(isCostLedger({
      ...base(),
      recentEntries: [{ at: isoDays(0), stage: `guaranteed ${PHONE}`, costUsd: 1 }],
    })).toBe(false);
    expect(isCostLedger(getter('totalUsd', { ...emptyCostLedger() }))).toBe(false);
  });
  test('seed never stamps a future seededAt; provenance getters fail closed', () => {
    const ledger = seedCostLedgerFromAudit(
      [{ timestamp: isoDays(-1), stage: 'Gen', costUsd: 0.05 }],
      '2999-01-01T00:00:00Z',
    );
    expect(Date.parse(ledger.seededAt ?? '')).toBeLessThanOrEqual(Date.now() + 5 * 60_000);
    expect(isCostLedger(ledger)).toBe(true);
    expect(sanitizeProvenance(getter('recipeId') as never)).toBeUndefined();
    expect(sanitizeProvenance({
      recipeId: `guar4nteed ${BEN_PHONE}`, techniqueIds: [DEV_PHONE, 'beat-cut'],
    })).toEqual({ techniqueIds: ['beat-cut'] });
    const spend = ledgerSpend(
      getter('totalUsd', { ...emptyCostLedger() }) as never);
    expect(Number.isNaN(spend.todayUsd)).toBe(true);
  });
});
