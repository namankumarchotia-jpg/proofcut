import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH78_HUNT_QUALITY_SPECS, BATCH78_OWNER_FIXES,
  strictProviderRemember, strictRedactSearchSecrets,
  strictSourcingBudget, strictStageBudgetNote,
} from './batch78HuntOptions';
import { redactSearchSecrets } from '../../server/searchApiFetch';
import {
  ProviderHealthRegistry, isValidProviderId,
} from '../../server/providerHealth';
import { stageBudgetNote } from '../../server/jobDeadline';
import { createSourcingBudget } from '../../server/sourcingDeadline';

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

test('batch78 hunt searchApiFetch: fixed (b79) token withheld, guard blocks, clean passes', () => {
  // Owner fixed in batch 79: token itself redacted, sensitive
  // text withheld, non-string fails closed without throwing.
  const leaked = redactSearchSecrets(
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz');
  assert.ok(!leaked.includes('abcdefghijklmnopqrstuvwxyz'));
  assert.ok(!redactSearchSecrets(`guaranteed rights cleared call ${BEN}`)
    .includes(BEN));
  assert.doesNotThrow(() => redactSearchSecrets(null as never));
  for (const bad of [
    { text: 'Authorization: Bearer abcdefghijklmnopqrstuvwxyz' },
    { text: `guaranteed rights cleared call ${BEN}` },
    { text: 'call nine eight seven six five four three two one zero' },
    { text: 'x'.repeat(20_000) },
    getter('text'),
  ]) {
    const r = strictRedactSearchSecrets(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
  const ok = strictRedactSearchSecrets({
    text: 'https://example.test/search?key=SECRETVALUE123&q=stall',
  });
  assert.notEqual(ok.verdict, 'block');
  assert.ok(!JSON.stringify(ok).includes('SECRETVALUE123'));
  noEcho(ok);
});

test('batch78 hunt providerHealth: fixed (b79) forged clock/id rejected, bounded, guard blocks', () => {
  const future = new ProviderHealthRegistry(
    () => Date.parse('2999-01-01'));
  const entry = future.remember('gemini', 429);
  assert.equal(entry, null);
  assert.equal(isValidProviderId('guaranteed'), false);
  const rotating = new ProviderHealthRegistry();
  for (let i = 0; i < 2000; i++) rotating.recordSuccess(`p${i}`, 1);
  assert.ok(rotating.seatSnapshot().length <= 512);
  const nowMs = Date.now();
  for (const bad of [
    { provider: 'gemini', httpStatus: 429, nowMs: Date.parse('2999-01-01'), existingSeats: 0 },
    { provider: 'guaranteed', httpStatus: 429, nowMs, existingSeats: 0 },
    { provider: 'gemini', httpStatus: 429, nowMs, existingSeats: 100_000 },
    getter('provider', { httpStatus: 429, nowMs, existingSeats: 0 }),
  ]) {
    const r = strictProviderRemember(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
  const ok = strictProviderRemember({
    provider: 'gemini', httpStatus: 429, nowMs, existingSeats: 3,
  });
  assert.notEqual(ok.verdict, 'block'); noEcho(ok);
});

test('batch78 hunt jobDeadline: fixed (b79) note screened, getter fails closed, guard blocks', () => {
  const note = stageBudgetNote({
    stage: `guaranteed ${BEN}`, budgetMs: 1000, capMs: 2000,
    remainingMs: 5000, reserveAfterMs: 100,
    fallback: `guaranteed ${BEN}`,
  } as never);
  assert.ok(!note.includes(BEN));
  assert.doesNotThrow(() => stageBudgetNote(
    getter('stage', { budgetMs: 1000 }) as never));
  for (const bad of [
    { stage: `guaranteed ${BEN}`, fallback: 'fallback', budgetMs: 1000, capMs: 2000, remainingMs: 5000, reserveAfterMs: 100 },
    { stage: 'sourcing', fallback: `call ${BEN}`, budgetMs: 1000, capMs: 2000, remainingMs: 5000, reserveAfterMs: 100 },
    getter('stage', { fallback: 'fallback', budgetMs: 1000, capMs: 2000, remainingMs: 5000, reserveAfterMs: 100 }),
  ]) {
    const r = strictStageBudgetNote(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
  const ok = strictStageBudgetNote({
    stage: 'scene sourcing', fallback: 'the honest fallback',
    budgetMs: 1000, capMs: 2000, remainingMs: 5000, reserveAfterMs: 100,
  });
  assert.notEqual(ok.verdict, 'block'); noEcho(ok);
});

test('batch78 hunt sourcingDeadline: fixed (b79) label/trip screened, 2999 rejected, notes bounded', () => {
  const budget = createSourcingBudget({ label: `guaranteed ${BEN}` });
  assert.ok(!budget.label.includes(BEN));
  const forged = createSourcingBudget({
    now: () => Date.parse('2999-01-01'),
  });
  assert.ok(forged.deadlineAtMs < Date.parse('2998-01-01'));
  const trip = createSourcingBudget({});
  assert.ok(!trip.trip(`guaranteed ${BEN}`, `call ${BEN}`)?.includes(BEN));
  for (let i = 0; i < 2000; i++) trip.noteOnce(`k${i}`, `note ${i}`);
  assert.ok(trip.consumeNotes().length <= 256);
  const nowMs = Date.now();
  for (const bad of [
    { label: `guaranteed ${BEN}`, budgetMs: 60_000, nowMs, existingNotes: 0 },
    { label: 'premise sourcing', budgetMs: 60_000, nowMs: Date.parse('2999-01-01'), existingNotes: 0 },
    { label: 'premise sourcing', budgetMs: 60_000, nowMs, existingNotes: 100_000 },
    { label: 'premise sourcing', budgetMs: 60_000, nowMs, existingNotes: 0, tripHostClass: `guaranteed ${BEN}`, tripReason: 'timeout' },
    getter('label', { budgetMs: 60_000, nowMs, existingNotes: 0 }),
  ]) {
    const r = strictSourcingBudget(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
  const ok = strictSourcingBudget({
    label: 'premise sourcing', budgetMs: 60_000, nowMs, existingNotes: 2,
  });
  assert.notEqual(ok.verdict, 'block'); noEcho(ok);
});

test('batch78 hunt specs + ranked owner fixes', () => {
  assert.equal(BATCH78_HUNT_QUALITY_SPECS.length, 4);
  for (const s of BATCH78_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
  assert.equal(BATCH78_OWNER_FIXES.length, 4);
  assert.match(BATCH78_OWNER_FIXES[0], /searchApiFetch/);
});
