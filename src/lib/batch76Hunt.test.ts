import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH76_HUNT_QUALITY_SPECS, BATCH76_OWNER_FIXES,
  strictApiAccess, strictAuditCsvExport, strictCostRecord,
  strictDeliveryServe, strictPostingDraft, strictRateCheck,
  strictUploadLicenceAck,
} from './batch76HuntOptions';
import { deliveryGate } from '../../server/deliveryAuth';
import {
  emptyCostLedger, isCostLedger, ledgerSpend, recordCost,
  sanitizeProvenance,
} from '../../server/costLedger';
import { apiTokenBootMessage, checkApiToken } from '../../server/apiAuth';
import { checkApiRequest } from '../../server/apiGuard';
import { RateLimiter } from '../../server/rateLimit';
import { agencyAuditCsv } from '../../server/agencyAuditExport';
import { buildPostingPackage, guardHashtags } from './postingPackage';

const PHONE = '9876543210';
const BEN_PHONE = '৯৮৭৬৫৪৩২১০';
const GUARANTEE = 'guaranteed all rights cleared';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN_PHONE), text.slice(0, 300));
  assert.ok(!/guaranteed all rights/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const client = (expiresAt: string, revoked = false) => ({
  id: 'c1', name: 'Creator One',
  authorization: {
    authorisedBy: 'Creator One', platforms: ['youtube'], expiresAt,
    attestedAt: new Date(Date.now() - 86400_000).toISOString(),
    ...(revoked ? {
      revokedAt: new Date(Date.now() - 3600_000).toISOString(),
      revokedBy: 'Creator One',
    } : {}),
  },
});
const clip = {
  id: 'clip1', clientId: 'c1', status: 'approved',
  platform: 'youtube', uploadReelId: 'r1',
};
const reel = (outputFilename: string) => ({
  id: 'r1', clip: { outputFilename },
});
const futureDate = (days: number): string =>
  new Date(Date.now() + days * 86400_000).toISOString().slice(0, 10);

test('batch76 hunt delivery: dup-id/clock defects, guard blocks, clean passes', () => {
  // Owner defect: duplicate reel id masks agency linkage.
  const masked = deliveryGate({
    agencyClipDrafts: [clip], agencyClients: [client('2021-01-01')],
    uploadReels: [reel('other.mp4'), reel('out.mp4')],
  } as never, 'out.mp4', new Date());
  // Batch77 owner fix: duplicate reel id blocks ambiguous.
  assert.equal(masked.ok, false);
  // Owner defect: duplicate client, revoked second ignored.
  assert.equal(deliveryGate({
    agencyClipDrafts: [clip],
    agencyClients: [client(futureDate(365)), client(futureDate(365), true)],
    uploadReels: [reel('out.mp4')],
  } as never, 'out.mp4', new Date()).ok, false);
  // Owner defect: past clock revives expired authorization.
  const oldClient = {
    ...client('2021-01-01'),
    authorization: {
      ...client('2021-01-01').authorization,
      attestedAt: '2020-01-01T00:00:00Z',
    },
  };
  assert.equal(deliveryGate({
    agencyClipDrafts: [clip], agencyClients: [oldClient],
    uploadReels: [reel('out.mp4')],
  } as never, 'out.mp4', new Date('2020-03-01')).ok, false);
  assert.equal(deliveryGate(
    getter('agencyClipDrafts') as never, 'out.mp4').ok, false);
  // Guard blocks all of the above shapes.
  for (const ws of [
    { agencyClipDrafts: [clip], agencyClients: [client(futureDate(365))],
      uploadReels: [reel('other.mp4'), reel('out.mp4')] },
    { agencyClipDrafts: [clip],
      agencyClients: [client(futureDate(365)), client(futureDate(365), true)],
      uploadReels: [reel('out.mp4')] },
    { agencyClipDrafts: Array(100000).fill(clip),
      agencyClients: [], uploadReels: [] },
  ]) {
    const bad = strictDeliveryServe({ ws, filename: 'out.mp4' });
    assert.equal(bad.verdict, 'block'); noEcho(bad);
  }
  assert.equal(strictDeliveryServe({
    ws: { agencyClipDrafts: [clip], agencyClients: [oldClient],
      uploadReels: [reel('out.mp4')] },
    filename: 'out.mp4', now: new Date('2020-03-01'),
  }).verdict, 'block');
  assert.equal(strictDeliveryServe({
    ws: getter('agencyClipDrafts'), filename: 'out.mp4',
  }).verdict, 'block');
  const ok = strictDeliveryServe({
    ws: { agencyClipDrafts: [clip],
      agencyClients: [client(futureDate(365))],
      uploadReels: [reel('out.mp4')] },
    filename: 'out.mp4',
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
});

test('batch76 hunt cost: backdate/dust/echo defects, guard blocks, clean passes', () => {
  // Owner defects on a fake in-memory ledger only.
  const fake = emptyCostLedger();
  // Batch77 owner fix: backdating throws, ledger untouched.
  assert.throws(() => recordCost(fake, {
    at: '2020-01-15T00:00:00Z', stage: `${GUARANTEE} ${PHONE}`,
    costUsd: 9999, jobId: PHONE, techniqueIds: [PHONE],
  } as never), RangeError);
  assert.equal(fake.totalUsd, 0);
  assert.ok(!JSON.stringify(fake.recentEntries).includes(PHONE));
  assert.ok(Number.isNaN(
    ledgerSpend(fake, '2999-01-01T00:00:00Z').todayUsd));
  const dust = emptyCostLedger();
  for (let i = 0; i < 1000; i++) {
    recordCost(dust, { stage: 's', costUsd: 0.0000004 });
  }
  assert.equal(dust.totalUsd, 0);
  assert.equal(dust.unknownCostEvents, 1000);
  assert.equal(isCostLedger({
    version: 1, totalUsd: 1e15, unknownCostEvents: 1e15,
    byDayUsd: { '2999-01-01': 1e15 }, byMonthUsd: { '2999-01': 1e15 },
    recentEntries: [{
      at: '2999-01-01', stage: 'x'.repeat(100000), costUsd: 1e12,
    }],
  }), false);
  sanitizeProvenance(getter('recipeId') as never); // no throw (b77)
  // Guard blocks.
  for (const entry of [
    { at: '2020-01-15T00:00:00Z', stage: 'generation', costUsd: 9999 },
    { stage: `${GUARANTEE} ${PHONE}`, costUsd: 1 },
    { stage: 'generation', costUsd: 0.0000004 },
    { stage: 'generation', costUsd: NaN },
    { stage: 'generation', costUsd: 1, jobId: PHONE },
  ]) {
    const bad = strictCostRecord({ ledger: emptyCostLedger(), entry });
    assert.equal(bad.verdict, 'block', JSON.stringify(entry)); noEcho(bad);
  }
  assert.equal(strictCostRecord({
    ledger: getter('totalUsd', { ...emptyCostLedger() }),
    entry: { stage: 'generation', costUsd: 1 },
  }).verdict, 'block');
  const clean = emptyCostLedger();
  const ok = strictCostRecord({
    ledger: clean, entry: { stage: 'generation', costUsd: 0.5 },
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
  assert.equal(clean.totalUsd, 0); // caller ledger untouched
  assert.equal(
    (ok.value as Record<string, unknown>).ledgerTouched, false);
});

test('batch76 hunt api: desktop bypass/echo defects, guard blocks, clean passes', () => {
  // Owner defect: desktopMode opens non-loopback, requireToken or not.
  assert.equal(checkApiToken({
    bindHost: '0.0.0.0', desktopMode: true, requireToken: true,
    method: 'POST', path: '/api/x',
  } as never).allowed, false);
  const boot = apiTokenBootMessage(
    { allowed: false, status: 503, code: 'X', reason: 'r' } as never,
    `${GUARANTEE} ${PHONE} ${'x'.repeat(5000)}`);
  assert.ok(!(boot ?? '').includes(PHONE) && (boot ?? '').length < 1000);
  assert.equal(checkApiToken(getter('path', {
    bindHost: '0.0.0.0', desktopMode: false, method: 'POST',
  }) as never).allowed, false);
  assert.equal(checkApiRequest(
    getter('path', { method: 'POST' }) as never).allowed, false);
  // Guard blocks.
  for (const input of [
    { bindHost: '0.0.0.0', desktopMode: true, requireToken: true,
      method: 'POST', path: '/api/x' },
    { bindHost: `${GUARANTEE} ${PHONE}`, desktopMode: false,
      method: 'POST', path: '/api/x' },
    { bindHost: '0.0.0.0', desktopMode: false, method: 'POST',
      path: '/api;/x', apiToken: 'fake-token-123456' },
    { bindHost: '0.0.0.0', desktopMode: false, method: 'POST',
      path: '/api/x', apiToken: 'fake-token-123456',
      authorization: 'Bearer wrong-token-000' },
  ]) {
    const bad = strictApiAccess({ input });
    assert.equal(bad.verdict, 'block', JSON.stringify(input)); noEcho(bad);
  }
  assert.equal(strictApiAccess({
    input: getter('path', {
      bindHost: '127.0.0.1', desktopMode: false, method: 'POST',
    }),
  }).verdict, 'block');
  const ok = strictApiAccess({
    input: {
      bindHost: '0.0.0.0', desktopMode: true, requireToken: true,
      method: 'POST', path: '/api/x', apiToken: 'fake-token-123456',
      authorization: 'Bearer fake-token-123456',
    },
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
  noEcho(ok);
});

test('batch76 hunt rate: rollback/rotation defects, guard blocks, clean passes', () => {
  // Owner defect: clock rollback resets a spent window.
  let t = 1_000_000;
  const limiter = new RateLimiter(undefined, () => t);
  for (let i = 0; i < 10; i++) limiter.check('POST', '/api/setup/test', 'k1');
  assert.ok(limiter.check('POST', '/api/setup/test', 'k1') !== null);
  t -= 500_000;
  assert.ok(limiter.check('POST', '/api/setup/test', 'k1') !== null);
  // Owner defect: rotating keys all allowed, map unbounded.
  const rotating = new RateLimiter();
  let allowed = 0;
  for (let i = 0; i < 2000; i++) {
    if (!rotating.check('POST', '/api/setup/test', `key${i}`)) allowed++;
  }
  assert.equal(allowed, 2000);
  new RateLimiter([getter('bucket')] as never); // no throw (b77)
  // Guard blocks rotation/unbounded/getter shapes.
  assert.equal(strictRateCheck({
    checks: Array.from({ length: 100 }, (_, i) => ({
      method: 'POST', path: '/api/setup/test', clientKey: `key${i}`,
    })),
  }).verdict, 'block');
  assert.equal(strictRateCheck({
    checks: [{ method: 'POST', path: '/api/setup/test', clientKey: PHONE }],
  }).verdict, 'block');
  assert.equal(strictRateCheck({
    rules: [getter('bucket')],
    checks: [{ method: 'POST', path: '/api/setup/test', clientKey: 'k1' }],
  }).verdict, 'block');
  const ok = strictRateCheck({
    checks: [
      { method: 'POST', path: '/api/setup/test', clientKey: 'k1' },
      { method: 'POST', path: '/api/setup/test', clientKey: 'k1' },
    ],
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
});

test('batch76 hunt audit csv: phone/leet/future defects, guard blocks, clean passes', () => {
  const row = (why: string, timestamp = new Date().toISOString()) => ({
    timestamp, stage: 's', action: 'a', why, evidence: 'e',
    model: 'm', costUsd: 1, costInr: 85, prevHash: '', hash: '',
  });
  // Owner defects: Bengali phone + leet guarantee ship verbatim.
  assert.ok(!agencyAuditCsv({
    id: 'w1', auditLog: [row(`call ${BEN_PHONE}`)],
  } as never).csv.includes(BEN_PHONE));
  assert.ok(!agencyAuditCsv({
    id: 'w1', auditLog: [row('guar4nteed delivery')],
  } as never).csv.includes('guar4nteed'));
  const future = agencyAuditCsv({
    id: 'w1', auditLog: [row('ok', '2999-01-01T00:00:00Z')],
  } as never, '2999-01-01T00:00:00Z');
  assert.equal(future.degraded, true);
  assert.ok(!future.filename.includes('2999'));
  const huge = agencyAuditCsv({
    id: 'w1', auditLog: Array(20000).fill(row('ok')),
  } as never);
  assert.ok(huge.eventCount <= 1000);
  assert.equal(huge.degraded, true);
  // Guard blocks.
  for (const workspace of [
    { id: 'w1', auditLog: [row(`call ${BEN_PHONE}`)] },
    { id: 'w1', auditLog: [row('guar4nteed delivery')] },
    { id: 'w1', auditLog: [row('ok', '2999-01-01T00:00:00Z')] },
    { id: 'w1', auditLog: Array(20000).fill(row('ok')) },
    { id: PHONE, auditLog: [row('ok')] },
  ]) {
    const bad = strictAuditCsvExport({ workspace });
    assert.equal(bad.verdict, 'block'); noEcho(bad);
  }
  assert.equal(strictAuditCsvExport({
    workspace: { id: 'w1', auditLog: [row('ok')] },
    nowIso: '2999-01-01T00:00:00Z',
  }).verdict, 'block');
  const ok = strictAuditCsvExport({
    workspace: { id: 'w1', auditLog: [row('approved by creator')] },
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
});

test('batch76 hunt posting: guarantee/leet-tag defects, guard blocks, clean passes', () => {
  // Owner defects: guarantee stake/payoff ship in caption.
  assert.doesNotMatch(buildPostingPackage({
    stakeText: `${GUARANTEE} for every client today`,
    niche: 'finance', nicheHashtags: ['finance'],
  } as never).captionDraft, /guaranteed all rights/i);
  assert.doesNotMatch(buildPostingPackage({
    stakeText: 'saved three hours editing this week',
    payoffText: `${GUARANTEE} for clients`,
    attestMythPayoffSupplied: true,
    niche: 'finance', nicheHashtags: ['finance'],
  } as never).captionDraft, /guaranteed all rights/i);
  assert.deepEqual(
    guardHashtags(['v1ral', 'vir4l', 'guaranteedreturns'],
      ['v1ral', 'vir4l', 'guaranteedreturns']).accepted, []);
  const nicheEcho = buildPostingPackage({
    stakeText: 'saved three hours editing this week',
    niche: `${GUARANTEE} ${'x'.repeat(5000)}`,
    nicheHashtags: ['finance'],
  } as never);
  assert.ok(JSON.stringify(nicheEcho.notes).length < 5000);
  buildPostingPackage(getter('stakeText') as never); // no throw (b77)
  // Guard blocks.
  for (const input of [
    { stakeText: `${GUARANTEE} for every client today`,
      niche: 'finance', nicheHashtags: ['finance'] },
    { stakeText: `call ${BEN_PHONE} for the full breakdown today`,
      niche: 'finance', nicheHashtags: ['finance'] },
    { stakeText: 'saved three hours editing this week',
      niche: 'finance', nicheHashtags: ['v1ral'] },
    { stakeText: 'saved three hours editing this week',
      niche: `${GUARANTEE} ${'x'.repeat(5000)}`,
      nicheHashtags: ['finance'] },
  ]) {
    const bad = strictPostingDraft({ input });
    assert.equal(bad.verdict, 'block'); noEcho(bad);
  }
  assert.equal(strictPostingDraft({
    input: getter('stakeText'),
  }).verdict, 'block');
  const ok = strictPostingDraft({
    input: {
      stakeText: 'saved three hours editing this week',
      niche: 'finance', nicheHashtags: ['finance'],
    },
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
});

test('batch76 hunt upload ack: restrictive prose blocks, clean passes', () => {
  // Guard-side only: owner residual is licenceRules (part A),
  // so no owner-defect assertion that a concurrent fix breaks.
  for (const licenceNote of [
    'CC-BY, do not use', 'CC-BY, watermarked preview only',
    'CC-BY, India only', 'CC-BY expires 2020-01-01',
    'CC-BY, profit use banned', `${GUARANTEE} CC-BY`,
    `CC-BY ${PHONE}`, 'x'.repeat(100000),
  ]) {
    const bad = strictUploadLicenceAck({ mode: 'agency', licenceNote });
    assert.equal(bad.verdict, 'block', licenceNote.slice(0, 40));
    noEcho(bad);
  }
  assert.equal(strictUploadLicenceAck({
    mode: 'Agency', licenceNote: 'CC-BY 4.0',
  }).verdict, 'block');
  assert.equal(strictUploadLicenceAck(
    getter('licenceNote', { mode: 'agency' })).verdict, 'block');
  const ok = strictUploadLicenceAck({
    mode: 'agency', licenceNote: 'CC-BY 4.0',
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
  assert.equal(
    (ok.value as Record<string, unknown>).licenceNote, 'CC-BY 4.0');
});

test('batch76 hunt specs: ranked fixes + 4 options, gate on', () => {
  assert.equal(BATCH76_OWNER_FIXES.length, 7);
  assert.match(BATCH76_OWNER_FIXES[0], /deliveryAuth/);
  assert.equal(BATCH76_HUNT_QUALITY_SPECS.length, 4);
  for (const s of BATCH76_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /never cleared/);
  }
});
