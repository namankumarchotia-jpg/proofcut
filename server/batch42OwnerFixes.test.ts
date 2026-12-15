// Batch 42 part B — owner fixes for batch41 hunt items 5-7:
// sourcingDeadline, setupChecks, providerCapabilities. Pure /
// in-memory only; setupChecks env is set and restored in-process,
// values are obvious test strings, never real keys.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  capTimeoutMs, createSourcingBudget, hostClassForUrl,
  HOST_CLASS_YOUTUBE_DOWNLOAD, isDownloadTimeoutError,
  raceWithBudget, SOURCING_MAX_BUDGET_MS,
} from './sourcingDeadline';
import { envValueUsable, getStaticIntegrationChecks } from './setupChecks';
import { capableProviders, PROVIDER_CAPABILITIES } from './providerCapabilities';

describe('batch42 sourcingDeadline owner', () => {
  test('corrupt budgetMs fails closed exhausted; huge asks clamp bounded', () => {
    for (const bad of [Number.NaN, Infinity, -Infinity, -5, 0]) {
      const b = createSourcingBudget({ budgetMs: bad, now: () => 1000 });
      expect(b.exhausted()).toBe(true);
      expect(b.remainingMs()).toBe(0);
      expect(b.capTimeoutMs(5000)).toBe(0);
      expect(Number.isFinite(b.deadlineAtMs)).toBe(true);
    }
    const huge = createSourcingBudget({ budgetMs: 1e15, now: () => 1000 });
    expect(huge.budgetMs).toBe(SOURCING_MAX_BUDGET_MS);
    expect(huge.remainingMs()).toBe(SOURCING_MAX_BUDGET_MS);
    const ok = createSourcingBudget({ budgetMs: 60_000, now: () => 1000 });
    expect(ok.exhausted()).toBe(false);
    expect(ok.capTimeoutMs(180_000)).toBe(60_000);
    expect(createSourcingBudget({ now: () => 1000 }).budgetMs).toBe(240_000);
  });
  test('corrupt minAttemptMs never disables exhaustion; scaled-down honoured', async () => {
    let now = 1000;
    for (const bad of [Number.NaN, -5, 0, Infinity]) {
      const b = createSourcingBudget({ budgetMs: 5000, minAttemptMs: bad, now: () => now });
      expect(b.minAttemptMs).toBeGreaterThanOrEqual(1);
      expect(b.minAttemptMs).toBeLessThanOrEqual(1000);
      now = 1000 + 6000; // past the deadline
      expect(b.exhausted()).toBe(true);
      now = 1000;
    }
    // Live 500ms budget with minAttempt scaled to 1ms races fine.
    await expect(raceWithBudget(Promise.resolve(42),
      createSourcingBudget({ budgetMs: 500, minAttemptMs: 1 }), 'x')).resolves.toBe(42);
    // Default 1s guard still refuses a 500ms budget.
    await expect(raceWithBudget(Promise.resolve(42),
      createSourcingBudget({ budgetMs: 500 }), 'x')).rejects.toThrow();
    // Child budgets: corrupt child is exhausted, huge child parent-clamped.
    const parent = createSourcingBudget({ budgetMs: 60_000, now: () => 1000 });
    expect(parent.child(Number.NaN, 'c').exhausted()).toBe(true);
    expect(parent.child(Infinity, 'c').exhausted()).toBe(true);
    expect(parent.child(1e15, 'c').remainingMs()).toBe(60_000);
    expect(parent.child(90_000, 'premise').budgetMs).toBe(60_000);
  });
  test('capTimeout Infinity/NaN/non-positive refused, legit caps kept', () => {
    expect(capTimeoutMs(undefined, Infinity)).toBe(0);
    expect(capTimeoutMs(undefined, Number.NaN)).toBe(0);
    expect(capTimeoutMs(undefined, 0)).toBe(0);
    expect(capTimeoutMs(undefined, -100)).toBe(0);
    expect(capTimeoutMs(undefined, 180_000)).toBe(180_000);
    const b = createSourcingBudget({ budgetMs: 10_000, now: () => 1000 });
    expect(capTimeoutMs(b, Infinity)).toBe(0);
    expect(b.capTimeoutMs(Infinity)).toBe(0);
    expect(capTimeoutMs(b, 18_000)).toBe(10_000);
  });
  test('hostClass dot-boundary, exact provider, co.uk and IP classes', () => {
    expect(hostClassForUrl('https://rr1---sn.googlevideo.com/videoplayback'))
      .toBe(HOST_CLASS_YOUTUBE_DOWNLOAD);
    expect(hostClassForUrl('https://www.youtube.com/watch?v=x'))
      .toBe(HOST_CLASS_YOUTUBE_DOWNLOAD);
    expect(hostClassForUrl('https://evilgooglevideo.com/x')).toBe('evilgooglevideo.com');
    expect(hostClassForUrl('https://notyoutube.com/x')).toBe('notyoutube.com');
    expect(hostClassForUrl('https://example.com/x', 'notyoutube')).toBe('example.com');
    expect(hostClassForUrl('https://example.com/x', 'PixabayEvil')).toBe('example.com');
    expect(hostClassForUrl('https://cdn.pixabay.com/v.mp4', 'Pixabay Video'))
      .toBe('pixabay (cdn.pixabay.com)');
    expect(hostClassForUrl('https://videos.pexels.com/v.mp4', 'Pexels Video'))
      .toBe('pexels (videos.pexels.com)');
    expect(hostClassForUrl('https://example.com/x', 'YouTube Video'))
      .toBe(HOST_CLASS_YOUTUBE_DOWNLOAD);
    expect(hostClassForUrl('https://a.b.co.uk/x')).toBe('b.co.uk');
    expect(hostClassForUrl('https://shop.example.co.in/x')).toBe('example.co.in');
    expect(hostClassForUrl('https://127.0.0.1/x')).toBe('127.0.0.1');
    expect(hostClassForUrl('https://[::1]/x')).toBe('::1');
    expect(hostClassForUrl('not a url', 'notyoutube')).toBe('unknown host');
    expect(hostClassForUrl('https://live.staticflickr.com/a.jpg', 'Openverse Image'))
      .toBe('staticflickr.com');
  });
  test('timeout classification requires a real Error', () => {
    expect(isDownloadTimeoutError({ name: 'TimeoutError' })).toBe(false);
    expect(isDownloadTimeoutError({ name: 'AbortError', code: 'ETIMEDOUT' })).toBe(false);
    expect(isDownloadTimeoutError('timed out')).toBe(false);
    expect(isDownloadTimeoutError(null)).toBe(false);
    const t = new Error('x'); t.name = 'TimeoutError';
    expect(isDownloadTimeoutError(t)).toBe(true);
    expect(isDownloadTimeoutError(new DOMException('t', 'TimeoutError'))).toBe(true);
    expect(isDownloadTimeoutError(Object.assign(new Error('x'), { code: 'ETIMEDOUT' }))).toBe(true);
    expect(isDownloadTimeoutError(new Error('HTTP 500 timeout'))).toBe(false);
    expect(isDownloadTimeoutError(new Error('socket hang up'))).toBe(false);
  });
});

describe('batch42 setupChecks owner', () => {
  const KEYS = ['INSTAGRAM_ACCESS_TOKEN', 'YOUTUBE_CLIENT_ID',
    'PEXELS_API_KEY', 'PIXABAY_API_KEY', 'ELEVENLABS_API_KEY', 'OPENAI_API_KEY'];
  const IDS = ['second-llm-provider', 'instagram-api', 'youtube-api',
    'pexels-api', 'pixabay-api', 'elevenlabs-api'];
  function withEnv(value: string | undefined, fn: () => void) {
    const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
    try {
      for (const k of KEYS) {
        if (value === undefined) delete process.env[k];
        else process.env[k] = value;
      }
      fn();
    } finally {
      for (const k of KEYS) {
        if (saved[k] === undefined) delete process.env[k];
        else process.env[k] = saved[k];
      }
    }
  }
  test('placeholder/whitespace env never Working/Waiting', () => {
    for (const bad of ['false', 'TODO', 'changeme', '   ', 'your-key-here', '']) {
      withEnv(bad, () => {
        const checks = getStaticIntegrationChecks();
        for (const id of IDS) {
          const status = checks.find((c) => c.id === id)?.status;
          expect(status).not.toBe('Working');
          expect(status).not.toBe('Waiting');
        }
      });
    }
    expect(envValueUsable('false')).toBe(false);
    expect(envValueUsable('   ')).toBe(false);
    expect(envValueUsable(undefined)).toBe(false);
    expect(envValueUsable('test-value-123456')).toBe(true);
  });
  test('presence is Waiting, never Working (second provider included)', () => {
    withEnv('test-value-123456', () => {
      const checks = getStaticIntegrationChecks();
      for (const id of IDS) {
        expect(checks.find((c) => c.id === id)?.status).toBe('Waiting');
      }
      // No env value is ever echoed into a check row.
      expect(JSON.stringify(checks)).not.toContain('test-value-123456');
    });
  });
});

describe('batch42 providerCapabilities owner', () => {
  test('table and rows frozen; returned rows are copies', () => {
    expect(Object.isFrozen(PROVIDER_CAPABILITIES)).toBe(true);
    expect(PROVIDER_CAPABILITIES.every((r) => Object.isFrozen(r))).toBe(true);
    // Batch 97 flip: default capable = confirmed free only
    // (paid meta-model-api and unconfirmed cloudflare excluded
    // unless explicitly opted in); table still holds all 5.
    const rows = capableProviders({});
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(PROVIDER_CAPABILITIES).not.toContain(row);
    rows[0].free = false;
    rows.push({ id: 'forged', free: true, vision: true, longContext: true,
      privacyTier: 'local', confirmed: true, note: 'forged' });
    expect(PROVIDER_CAPABILITIES).toHaveLength(5);
    expect(PROVIDER_CAPABILITIES[0].free).toBe(true);
    expect(capableProviders({ vision: true, freeOnly: true }).map((p) => p.id))
      .toEqual(['gemini-flash-lite']);
  });
  test('exact need validation: corrupt needs return none, never throw/paid', () => {
    for (const bad of [null, undefined, 'vision', 42, [], { vision: 'yes' },
      { freeOnly: 1 }, { vision: true, bogus: true }]) {
      expect(capableProviders(bad as never)).toEqual([]);
    }
    expect(capableProviders({ freeOnly: true }).every((p) => p.free)).toBe(true);
    // Batch 97 flip: paid seat opt-in only, never by default.
    expect(capableProviders({}).map((p) => p.id)).not.toContain('meta-model-api');
    expect(capableProviders({ includePaid: true }).map((p) => p.id))
      .toContain('meta-model-api');
  });
  test('cloudflare-workers-ai confirmed:false machine-readable', () => {
    // Batch 97 flip: unconfirmed seat excluded from capable by
    // default; explicit includeUnconfirmed surfaces it flagged.
    expect(capableProviders({ freeOnly: true })
      .find((p) => p.id === 'cloudflare-workers-ai')).toBeUndefined();
    const cf = capableProviders({ freeOnly: true, includeUnconfirmed: true })
      .find((p) => p.id === 'cloudflare-workers-ai');
    expect(cf?.confirmed).toBe(false);
    expect(capableProviders({}).filter((p) => !p.confirmed)).toEqual([]);
    expect(PROVIDER_CAPABILITIES.filter((p) => !p.confirmed).map((p) => p.id))
      .toEqual(['cloudflare-workers-ai']);
  });
});
