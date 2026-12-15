// Batch 79 track A owner fixes (batch78 hunt): searchApiFetch,
// providerHealth, jobDeadline, sourcingDeadline. In-memory only,
// fake numbers/strings; no network, nothing publishes/approves.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { redactSearchSecrets, REDACT_SEARCH_MAX_CHARS } from './searchApiFetch';
import {
  ProviderHealthRegistry, isValidProviderId, isValidModelId,
  describeDeadSkip, MAX_PROVIDER_SEATS,
} from './providerHealth';
import { stageBudgetNote } from './jobDeadline';
import {
  createSourcingBudget, SourcingDeadlineError,
  SOURCING_MAX_NOTES, SOURCING_MAX_TRIPPED,
  HOST_CLASS_YOUTUBE_DOWNLOAD,
} from './sourcingDeadline';

const BEN = '৯৮৭৬৫৪৩২১০১'; // Bengali-digit phone-shaped run
const PHONE = '9876543210';
const TOK = 'FAKEBEARERTOKEN123456';
const SPELLED = 'nine eight seven six five four three two one zero';
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const clean = (v: unknown): void => {
  const text = JSON.stringify(v) ?? '';
  expect(text).not.toContain(PHONE);
  expect(text).not.toContain(BEN);
  expect(text).not.toContain(TOK);
  expect(/guaranteed/i.test(text)).toBe(false);
};

describe('batch79 searchApiFetch redactSearchSecrets', () => {
  test('bearer token itself redacted: header, bare, quoted, equals', () => {
    for (const input of [
      `Authorization: Bearer ${TOK}`,
      `authorization=Bearer ${TOK} retry`,
      `Authorization: "${TOK}"`,
      `upstream said Bearer ${TOK} expired`,
      `Bearer: ${TOK}`,
    ]) {
      const out = redactSearchSecrets(input);
      expect(out).not.toContain(TOK);
      expect(out).toContain('[redacted]');
    }
  });
  test('query/header/JSON secrets redacted, legit text kept', () => {
    const out = redactSearchSecrets(
      `GET /search?key=${TOK}&q=city stall`);
    expect(out).not.toContain(TOK);
    expect(out).toContain('q=city');
    expect(redactSearchSecrets(`x-api-key: ${TOK} denied`))
      .not.toContain(TOK);
    expect(redactSearchSecrets(`{"api_key":"${TOK}","error":"quota"}`))
      .not.toContain(TOK);
    expect(redactSearchSecrets('search blocked: host not allowed'))
      .toBe('search blocked: host not allowed');
    // Valid IPv4 in pinned-transport detail is not a phone;
    // a dotted phone (octet > 255) still withholds.
    expect(redactSearchSecrets('connected address 93.184.216.34 did not attest'))
      .toContain('did not attest');
    expect(redactSearchSecrets('call 987.654.3210')).toContain('withheld');
  });
  test('guarantee/clearance/phone any script/spelled/email withheld whole', () => {
    for (const input of [
      `guaranteed rights cleared call ${BEN}`,
      'all rights cleared for commercial use',
      `call ${PHONE} now`,
      `call ${BEN} now`,
      `call ${SPELLED}`,
      'contact maker@example.test for access',
      `guaran\u200bteed ${BEN}`, // invisible-split still screened
    ]) {
      const out = redactSearchSecrets(input);
      clean(out);
      expect(out).toContain('withheld');
    }
  });
  test('non-string/getter-shaped input fails closed, never throws', () => {
    for (const bad of [null, undefined, 42, {}, [], { toString() { throw new Error(PHONE); } }]) {
      let out = '';
      expect(() => { out = redactSearchSecrets(bad as never); }).not.toThrow();
      expect(out).toContain('withheld');
      clean(out);
    }
  });
  test('input bounded with truncation marker', () => {
    const out = redactSearchSecrets('x'.repeat(50_000));
    expect(out.length).toBeLessThanOrEqual(REDACT_SEARCH_MAX_CHARS + 20);
    expect(out).toContain('[truncated]');
  });
});

describe('batch79 providerHealth', () => {
  test('forged 2999 clock benches nothing; past test clock still works', () => {
    const forged = new ProviderHealthRegistry(() => Date.parse('2999-01-01'));
    expect(forged.remember('gemini', 429)).toBeNull();
    expect(forged.snapshot()).toEqual([]);
    expect(forged.plainSummary()).toEqual([]);
    let now = 1000;
    const reg = new ProviderHealthRegistry(() => now);
    expect(reg.remember('meta', 402)).not.toBeNull();
    expect(reg.isDead('meta')).toBe(true);
    now += 31 * 60_000;
    expect(reg.isDead('meta')).toBe(false);
  });
  test('guarantee/clearance/phone provider ids invalid, legit ids kept', () => {
    for (const bad of ['guaranteed', 'GuaranteeAI', 'clearance-co', PHONE,
      'nine eight seven six five four']) {
      expect(isValidProviderId(bad)).toBe(false);
    }
    for (const ok of ['gemini', 'gemini:Google Key #1', 'openrouter']) {
      expect(isValidProviderId(ok)).toBe(true);
    }
    expect(isValidModelId('openai/gpt-oss-120b')).toBe(true);
    expect(isValidModelId('qwen3-235b-a22b-2507')).toBe(true);
    expect(isValidModelId('guaranteed-model')).toBe(false);
    const reg = new ProviderHealthRegistry(() => 1000);
    expect(reg.remember('guaranteed', 402)).toBeNull();
    reg.recordSuccess('guaranteed', 5);
    expect(reg.seatSnapshot()).toEqual([]);
  });
  test('rotating ids bounded at cap, refuse-new, known seats still update', () => {
    const reg = new ProviderHealthRegistry(() => 1000);
    for (let i = 0; i < 2000; i++) reg.recordSuccess(`p${i}`, 1);
    expect(reg.seatSnapshot().length).toBe(MAX_PROVIDER_SEATS);
    expect(reg.plainSummary().length).toBeLessThanOrEqual(2 * MAX_PROVIDER_SEATS);
    // Known seat still records at the cap; a new id is refused.
    reg.recordSuccess('p0', 3);
    expect(reg.seatSnapshot().find((s) => s.provider === 'p0')?.successes).toBe(2);
    reg.recordSuccess('brand-new-provider', 3);
    expect(reg.seatSnapshot().some((s) => s.provider === 'brand-new-provider'))
      .toBe(false);

    const bench = new ProviderHealthRegistry(() => 1000);
    for (let i = 0; i < 2000; i++) bench.remember(`b${i}`, 402);
    expect(bench.snapshot().length).toBe(MAX_PROVIDER_SEATS);
    expect(bench.isDead('b0')).toBe(true); // flood did not evict it
    expect(bench.remember('brand-new-provider', 402)).toBeNull();
    expect(bench.remember('b0', 402)).not.toBeNull(); // re-arm known seat
    expect(bench.plainSummary().length).toBeLessThanOrEqual(2 * MAX_PROVIDER_SEATS);
    clean(bench.plainSummary());
  });
  test('describeDeadSkip bounds forged retry/status and getters', () => {
    const forged = describeDeadSkip({
      provider: 'gemini', httpStatus: 402, rememberedAt: 0,
      retryAt: Date.parse('2999-01-01'),
    });
    expect(forged).toContain('unmeasured');
    expect(forged).not.toContain('2999');
    const getterEntry = getter('retryAt', { httpStatus: 402 });
    expect(() => describeDeadSkip(getterEntry as never)).not.toThrow();
    clean(describeDeadSkip(getterEntry as never));
  });
});

describe('batch79 jobDeadline stageBudgetNote', () => {
  const base = {
    stage: 'scene sourcing', budgetMs: 1000, capMs: 2000,
    remainingMs: 5000, reserveAfterMs: 100,
    fallback: 'the honest fallback',
  };
  test('legit note unchanged in shape', () => {
    const note = stageBudgetNote(base);
    expect(note).toContain('scene sourcing');
    expect(note).toContain('the honest fallback');
    expect(note).toContain('no budget is invented past the watchdog');
  });
  test('guarantee/phone/spelled stage and fallback withheld generic', () => {
    for (const bad of [
      { ...base, stage: `guaranteed ${BEN}` },
      { ...base, fallback: `call ${BEN}` },
      { ...base, stage: `call ${SPELLED}` },
      { ...base, fallback: 'rights cleared, ship it' },
    ]) {
      const note = stageBudgetNote(bad as never);
      clean(note);
      expect(note).toContain('Job-deadline budget');
    }
  });
  test('getter/null params fail closed, huge numbers unmeasured', () => {
    let note = '';
    expect(() => {
      note = stageBudgetNote(getter('stage', { budgetMs: 1000 }) as never);
    }).not.toThrow();
    clean(note);
    expect(stageBudgetNote(null as never)).toContain('unmeasured');
    const huge = stageBudgetNote({
      ...base, budgetMs: 1e15, capMs: 1e15, remainingMs: 1e15,
    } as never);
    expect(huge).toContain('unmeasured');
    expect(huge).not.toContain('1000000000000');
  });
});

describe('batch79 sourcingDeadline', () => {
  test('label screened, legit label kept, child label screened', () => {
    expect(createSourcingBudget({ label: 'premise sourcing' }).label)
      .toBe('premise sourcing');
    const bad = createSourcingBudget({ label: `guaranteed ${BEN}` });
    clean(bad.label);
    expect(bad.label).toBe('scene visual sourcing');
    clean(bad.child(1000, `call ${SPELLED}`).label);
    clean(bad.noteExhausted(`before calling ${BEN}`));
  });
  test('forged 2999 clock falls back to sane now, disclosed', () => {
    const before = Date.now();
    const forged = createSourcingBudget({
      budgetMs: 60_000, now: () => Date.parse('2999-01-01'),
    });
    expect(forged.deadlineAtMs).toBeGreaterThanOrEqual(before);
    expect(forged.deadlineAtMs).toBeLessThan(before + 120_000);
    expect(forged.exhausted()).toBe(false);
    expect(forged.remainingMs()).toBeLessThanOrEqual(60_000);
    const notes = forged.consumeNotes();
    expect(notes.some((n) => n.includes('implausible'))).toBe(true);
    clean(notes);
    // Past injected test clock still honoured.
    const fake = createSourcingBudget({ budgetMs: 60_000, now: () => 1000 });
    expect(fake.deadlineAtMs).toBe(61_000);
    expect(fake.consumeNotes()).toEqual([]);
  });
  test('trip hostClass/reason screened, breaker still consistent', () => {
    const budget = createSourcingBudget({});
    const note = budget.trip(`guaranteed ${BEN}`, `call ${BEN}`);
    clean(note);
    expect(note).toContain('withheld host class');
    expect(budget.isTripped(`guaranteed ${BEN}`)).toBe(true);
    expect(budget.trip(`guaranteed ${BEN}`, 'again')).toBeNull();
    // Legit class note unchanged in shape.
    const legit = budget.trip(HOST_CLASS_YOUTUBE_DOWNLOAD, 'hung');
    expect(legit).toContain(HOST_CLASS_YOUTUBE_DOWNLOAD);
    expect(budget.isTripped(HOST_CLASS_YOUTUBE_DOWNLOAD)).toBe(true);
    clean(budget.consumeNotes());
  });
  test('notes/noteKeys/tripped bounded under rotating keys', () => {
    const budget = createSourcingBudget({});
    for (let i = 0; i < 2000; i++) budget.noteOnce(`k${i}`, `note ${i}`);
    expect(budget.consumeNotes().length).toBeLessThanOrEqual(SOURCING_MAX_NOTES);
    expect(budget.noteOnce('one-more', 'note')).toBeNull();

    const trips = createSourcingBudget({});
    let returned = 0;
    for (let i = 0; i < 2000; i++) {
      if (trips.trip(`host-${i}.example`, 'timeout')) returned++;
    }
    expect(returned).toBeLessThanOrEqual(SOURCING_MAX_TRIPPED);
    expect(trips.isTripped('host-0.example')).toBe(true); // not evicted
    expect(trips.consumeNotes().length).toBeLessThanOrEqual(SOURCING_MAX_NOTES);
  });
  test('sensitive/oversized noteOnce note withheld or bounded', () => {
    const budget = createSourcingBudget({});
    const note = budget.noteOnce('k1', `guaranteed call ${BEN}`);
    clean(note);
    expect(note).toContain('withheld');
    const long = budget.noteOnce('k2', 'x'.repeat(5000));
    expect((long ?? '').length).toBeLessThanOrEqual(1000);
    // Same oversized/sensitive key dedupes via internal hash.
    const bigKey = `guaranteed-${'k'.repeat(500)}`;
    expect(budget.noteOnce(bigKey, 'first')).not.toBeNull();
    expect(budget.noteOnce(bigKey, 'second')).toBeNull();
    clean(budget.consumeNotes());
  });
  test('getter params fail closed exhausted, error label screened', () => {
    let budget: ReturnType<typeof createSourcingBudget> | undefined;
    expect(() => {
      budget = createSourcingBudget(getter('label', { budgetMs: 60_000 }) as never);
    }).not.toThrow();
    expect(budget?.exhausted()).toBe(true);
    clean(budget?.consumeNotes());
    const err = new SourcingDeadlineError(`guaranteed ${BEN}`);
    clean(err.message);
    expect(err.message).toContain('sourcing exceeded');
  });
});
