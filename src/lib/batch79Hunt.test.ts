import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH79_HUNT_QUALITY_SPECS, BATCH79_OWNER_FIXES,
  strictApplyProviderVerification, strictPinnedDownload,
  strictPlanPinnedFetch, strictSerializeMakeReelJob,
} from './batch79HuntOptions';
import { planPinnedFetch, ipv6PinBlockReason } from '../../server/dnsPin';
import { fetchPinnedDownload } from '../../server/pinnedDownloadFetch';
import { MakeReelJobStore, serializeMakeReelJob } from '../../server/makeReelJobs';
import {
  applyProviderVerifications, isVerificationStale,
} from '../../server/providerVerification';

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

test('batch79 hunt pinnedDownloadFetch: FIXED batch80 — key headers/query strip cross-host, label/throw screened, caps bounded, guard blocks', async () => {
  const calls: Array<[string, Record<string, string>]> = [];
  const fetchImpl = async (url: string, init: { headers: Record<string, string> }) => {
    calls.push([url, init.headers]);
    if (calls.length === 1) {
      return {
        status: 302, ok: false,
        headers: { get: (n: string) => (n === 'location'
          ? 'https://other.example/y?auth=SECRET123&sig=SIG123' : null) },
      };
    }
    return {
      status: 200, ok: true, headers: { get: () => null },
      arrayBuffer: async () => new TextEncoder().encode('hi').buffer,
    };
  };
  // Unbounded timeout/maxBytes now refuse before any fetch.
  await assert.rejects(
    fetchPinnedDownload('https://example.com/x', {
      label: `guaranteed ${BEN}`, timeoutMs: 1e12, maxBytes: 1e15,
      fetchImpl: fetchImpl as never,
    }),
    (e: Error) => !e.message.includes(BEN) && /sane bound/.test(e.message),
  );
  assert.equal(calls.length, 0);
  const r = await fetchPinnedDownload('https://example.com/x', {
    label: `guaranteed ${BEN}`, timeoutMs: 5000, maxBytes: 100_000,
    fetchImpl: fetchImpl as never,
    headers: {
      'x-goog-api-key': 'SECRET123', 'x-rapidapi-key': 'SECRET123',
      authorization: 'Bearer SECRET123',
    },
  });
  assert.ok(!r.disclosure.includes(BEN));
  assert.ok(!/guaranteed/i.test(r.disclosure));
  assert.equal(calls[0][1]['x-goog-api-key'], 'SECRET123');
  assert.equal(calls[1][1]['x-goog-api-key'], undefined);
  assert.equal(calls[1][1]['x-rapidapi-key'], undefined);
  assert.equal(calls[1][1].authorization, undefined);
  assert.ok(!calls[1][0].includes('auth=SECRET123'));
  assert.ok(!calls[1][0].includes('sig=SIG123'));
  await assert.rejects(
    fetchPinnedDownload('https://example.com/x', {
      label: 'x', timeoutMs: 1000, maxBytes: 1000,
      fetchImpl: (async () => {
        throw new Error(`guaranteed ${BEN} Bearer SECRET123`);
      }) as never,
    }),
    (e: Error) => !e.message.includes(BEN)
      && !e.message.includes('SECRET123')
      && !/guaranteed/i.test(e.message),
  );
  const base = {
    url: 'https://example.com/x', label: 'BGM download',
    timeoutMs: 5000, maxBytes: 100_000, headerNames: ['accept'],
  };
  for (const bad of [
    { ...base, label: `guaranteed ${BEN}` },
    { ...base, url: `https://example.com/x?auth=SECRET123` },
    { ...base, headerNames: ['x-goog-api-key'] },
    { ...base, timeoutMs: 1e12 },
    { ...base, maxBytes: 1e15 },
    getter('label', { ...base }),
  ]) {
    const g = await strictPinnedDownload(bad);
    assert.equal(g.verdict, 'block'); noEcho(g);
  }
  const ok = await strictPinnedDownload(base);
  assert.notEqual(ok.verdict, 'block'); noEcho(ok);
});

test('batch79 hunt dnsPin: FIXED batch80 — non-global v6 blocked, display screened, 2999 not ready, guard blocks', async () => {
  assert.notEqual(ipv6PinBlockReason('fec0::1'), null);
  assert.notEqual(ipv6PinBlockReason('2001:20::1'), null);
  assert.notEqual(ipv6PinBlockReason('2001:2::1'), null);
  assert.notEqual(ipv6PinBlockReason('3fff::1'), null);
  const plan = await planPinnedFetch({
    url: `https://example.com/x?key=SECRET123&n=guaranteed${BEN}`,
    resolver: async () => [{ address: '93.184.216.34', family: 4, ttlSec: 60 }],
    nowISO: '2999-01-01T00:00:00Z',
  });
  assert.equal(plan.planReady, false);
  assert.equal(plan.pinExpiresAtISO, null);
  assert.ok(!JSON.stringify(plan).includes('SECRET123'));
  noEcho(plan);
  const errPlan = await planPinnedFetch({
    url: 'https://example.com/x',
    resolver: async () => { throw new Error(`guaranteed call ${BEN}`); },
  });
  assert.equal(errPlan.planReady, false);
  noEcho(errPlan);
  const nowMs = Date.now();
  const base = {
    url: 'https://example.com/x', nowMs,
    answerAddress: '93.184.216.34', answerFamily: 4, ttlSec: 60,
  };
  for (const bad of [
    { ...base, answerAddress: 'fec0::1', answerFamily: 6 },
    { ...base, answerAddress: '2001:20::1', answerFamily: 6 },
    { ...base, url: 'https://example.com/x?key=SECRET123' },
    { ...base, nowMs: Date.parse('2999-01-01') },
    getter('url', { ...base }),
  ]) {
    const g = await strictPlanPinnedFetch(bad);
    assert.equal(g.verdict, 'block'); noEcho(g);
  }
  const ok = await strictPlanPinnedFetch(base);
  assert.notEqual(ok.verdict, 'block'); noEcho(ok);
});

test('batch79 hunt makeReelJobs: fixed (batch80) creator/key rejected, 2999 clamped, serialize bounded/screened, getter safe', async () => {
  const store = new MakeReelJobStore({ now: () => Date.parse('2999-01-01') });
  let runs = 0;
  const exec = async () => { runs += 1; return { statusCode: 200, body: {} }; };
  // Guarantee/phone creator and idempotency key are rejected with
  // a generic error: no echo, executor never runs, nothing stored.
  for (const badStart of [
    () => store.start(`guaranteed-${BEN}`, exec),
    () => store.start('creator-a', exec,
      { idempotencyKey: `guaranteed ${BEN}` }),
    () => store.start(PHONE, exec),
    () => store.start('creator-a', exec, { idempotencyKey: PHONE }),
  ]) {
    assert.throws(badStart, (e: Error) => {
      noEcho(e.message);
      return e instanceof TypeError;
    });
  }
  assert.equal(runs, 0);
  // A 2999 store clock clamps to server time, disclosed on the job
  // and in the poll payload — createdAt is never 2999.
  const job = store.start('creator-a', exec,
    { idempotencyKey: 'click-123' });
  assert.ok(job.createdAt <= Date.now() + 5 * 60_000);
  assert.ok(job.createdAt < Date.parse('2998-01-01'));
  assert.equal(job.clockClamped, true);
  assert.equal(job.idempotencyKey, 'click-123');
  const clampedPayload = serializeMakeReelJob(job);
  assert.equal(clampedPayload.clockClamped, true);
  assert.match(String(clampedPayload.clockNote), /clamped/);
  const ser = serializeMakeReelJob({
    id: 'job-1', creatorId: 'c', status: 'done', createdAt: Date.now(),
    progress: {
      stage: `guaranteed ${BEN}`, progress: 50,
      message: `call ${BEN}`, updatedAt: Date.now(),
    },
    providerAttempts: Array.from({ length: 2000 }, () => ({
      stage: 's', provider: `guaranteed${BEN}`, model: 'm',
      status: 'ok', ms: 1,
    })),
    events: Array.from({ length: 2000 }, () => ({ kind: 'stage' })),
    kind: 'generation',
    result: { statusCode: 200, body: { note: `guaranteed ${BEN}` } },
  } as never);
  noEcho(ser);
  assert.ok((ser.providerAttempts as unknown[]).length <= 50);
  assert.ok((ser.processEvents as unknown[]).length <= 200);
  // Getter job records fail closed, never throw foreign text.
  let getterPayload: Record<string, unknown> | undefined;
  assert.doesNotThrow(() => {
    getterPayload = serializeMakeReelJob(getter('result') as never);
  });
  assert.equal(getterPayload?.status, 'error');
  noEcho(getterPayload);
  const nowMs = Date.now();
  const base = {
    creatorId: 'creator-a', stage: 'script', message: 'writing hook',
    bodyNote: 'draft ready', attemptProvider: 'gemini',
    attemptCount: 2, eventCount: 3, nowMs, createdAtMs: nowMs,
  };
  for (const bad of [
    { ...base, creatorId: `guaranteed-${BEN}` },
    { ...base, idempotencyKey: `guaranteed ${BEN}` },
    { ...base, message: `call nine eight seven six five four three two one zero` },
    { ...base, attemptCount: 2000 },
    { ...base, eventCount: 2000 },
    { ...base, nowMs: Date.parse('2999-01-01') },
    getter('stage', { ...base }),
  ]) {
    const g = await strictSerializeMakeReelJob(bad);
    assert.equal(g.verdict, 'block'); noEcho(g);
  }
  const ok = await strictSerializeMakeReelJob(base);
  assert.notEqual(ok.verdict, 'block'); noEcho(ok);
});

test('batch79 hunt providerVerification: fixed batch80 — phone id withheld, 2099 stale, apply bounded, getter safe', async () => {
  // Batch 80 owner fix flipped these pinned defects: a forged
  // 2099 clock reads stale, a phone id never restores Working
  // (id/detail withheld, no echo), apply caps entries
  // refuse-new, and getter rows fail closed without throwing.
  assert.equal(
    isVerificationStale('2098-12-31T00:00:00Z', Date.parse('2099-01-01')),
    true,
  );
  const applied = applyProviderVerifications(
    [{ id: PHONE, configured: true, status: 'Working',
      detail: `guaranteed ${BEN}` }] as never,
    new Map([[PHONE, {
      providerId: PHONE, verifiedAt: new Date().toISOString(),
      latencyMs: 1, httpStatus: 200, configured: true,
    }]]),
    Date.now(),
  );
  assert.notEqual(applied[0].status, 'Working');
  assert.equal(applied[0].lastVerifiedAt, undefined);
  noEcho(applied);
  const many = applyProviderVerifications(
    Array.from({ length: 2000 }, (_, i) => ({
      id: `p${i}`, configured: true, status: 'x', detail: '',
    })) as never,
    new Map(), Date.now(),
  );
  assert.equal(many.length, 512);
  assert.equal(many[511].id, 'p511');
  let getterApplied: ReturnType<typeof applyProviderVerifications> = [];
  assert.doesNotThrow(() => {
    getterApplied = applyProviderVerifications(
      [getter('id', { configured: true })] as never, new Map(), Date.now(),
    );
  });
  assert.notEqual(getterApplied[0].status, 'Working');
  noEcho(getterApplied);
  const nowMs = Date.now();
  const base = {
    providerId: 'gemini', detail: 'key set', nowMs,
    verifiedAtMs: nowMs - 60_000, providerCount: 3,
    latencyMs: 120, httpStatus: 200,
  };
  for (const bad of [
    { ...base, providerId: PHONE },
    { ...base, providerId: 'guaranteed' },
    { ...base, detail: `guaranteed ${BEN}` },
    { ...base, nowMs: Date.parse('2099-01-01'),
      verifiedAtMs: Date.parse('2098-12-31') },
    { ...base, providerCount: 2000 },
    getter('providerId', { ...base }),
  ]) {
    const g = await strictApplyProviderVerification(bad);
    assert.equal(g.verdict, 'block'); noEcho(g);
  }
  const ok = await strictApplyProviderVerification(base);
  assert.notEqual(ok.verdict, 'block'); noEcho(ok);
});

test('batch79 hunt specs + ranked owner fixes', () => {
  assert.equal(BATCH79_HUNT_QUALITY_SPECS.length, 4);
  for (const s of BATCH79_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
  assert.equal(BATCH79_OWNER_FIXES.length, 4);
  assert.match(BATCH79_OWNER_FIXES[0], /pinnedDownloadFetch/);
});
