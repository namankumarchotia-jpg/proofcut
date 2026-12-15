// Batch 81 child B owner fixes: groundingStore/GroundingState
// (batch80 hunt #2) + searchApiFetch pinned/injected credential
// strip widened to the pinnedDownloadFetch name-shape matching.
// Temp-dir / in-memory only, fake secrets; no network, no real
// store, nothing publishes.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  GroundingState, buildGroundingTopicKey, createMemoryGroundingStore,
  decideGroundingFromProbe, GROUNDING_MAX_PROBES,
  GROUNDING_MAX_CACHED_PAYLOAD_CHARS,
} from '../src/lib/groundingPolicy';
import {
  fetchSearchApi, isCredentialHeader, isSensitiveQueryParam,
} from './searchApiFetch';
import {
  isCredentialHeader as pinnedIsCredentialHeader,
} from './pinnedDownloadFetch';
import type { DnsResolver, PinnedConnector } from './dnsPin';

const BEN = '৯৮৭৬৫৪৩২১০১'; // Bengali-digit phone-shaped run
const PHONE = '9876543210';
const TOK = 'FAKESECRET123456';
const SPELLED = 'nine eight seven six five four three two one zero';
const clean = (v: unknown): void => {
  const text = JSON.stringify(v) ?? '';
  expect(text).not.toContain(BEN);
  expect(text).not.toContain(PHONE);
  expect(text).not.toContain(TOK);
  expect(text).not.toContain('SECRET123');
  expect(/guaranteed/i.test(text)).toBe(false);
  expect(text).not.toContain('2999');
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom guaranteed ${BEN}`); },
  });
  return base;
};
const memStore = () => {
  let blob: string | null = null;
  return {
    read: () => blob,
    write: (t: string) => { blob = t; },
    blob: () => blob ?? '',
  };
};

describe('batch81 groundingStore: screen before disk write', () => {
  test('guarantee/phone/Bearer detail + sensitive keyId + 2999 retry never persist; clamp disclosed', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'batch81-grounding-'));
    try {
      const file = path.join(dir, 'grounding-state.json');
      const store = {
        read: () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null),
        write: (t: string) => fs.writeFileSync(file, t),
      };
      const now = Date.now();
      const state = new GroundingState(store, () => now);
      state.recordProbe(`guaranteed-${BEN}`, {
        status: 'rate_limited_now',
        probedAt: new Date(now).toISOString(),
        retryNotBefore: '2999-01-01T00:00:00Z',
        detail: `guaranteed rights cleared call ${BEN} ${SPELLED} Bearer SECRET123`,
      });
      const persisted = fs.readFileSync(file, 'utf8');
      clean(persisted);
      expect(persisted).toContain('redacted:');
      expect(persisted).toContain('withheld');
      expect(persisted).toContain('clamped to sane horizon');
      // Same sensitive key id still finds the probe: no re-spend.
      const decision = state.decide(`guaranteed-${BEN}`, { callsThisRun: 0 });
      expect(decision.useGrounding).toBe(false);
      clean(decision);
      clean(state.getProbe(`guaranteed-${BEN}`));
      // Clean legit flow unchanged.
      state.recordProbe('platform', {
        status: 'available', probedAt: new Date(now).toISOString(),
        detail: 'A grounded call succeeded.',
      });
      expect(state.decide('platform', { callsThisRun: 0 }).useGrounding).toBe(true);
      expect(fs.readFileSync(file, 'utf8')).toContain('"platform"');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('forged 2999 clock clamps disclosed: decide cannot re-spend, recordOutcome never stamps 2999', () => {
    const store = memStore();
    const now = Date.now();
    const state = new GroundingState(store, () => now);
    state.recordOutcome('platform', {
      ok: false,
      verdict: { kind: 'per_minute', retryAfterSec: 60, reason: 'x' },
      detail: 'per-minute limit',
    });
    const forged = new GroundingState(store, () => Date.parse('2999-01-01'));
    const decision = forged.decide('platform', { callsThisRun: 0 });
    expect(decision.useGrounding).toBe(false);
    expect(decision.clockClamped).toBe(true);
    expect(decision.reason).toContain('clamped to server time');
    const outcome = forged.recordOutcome(PHONE, {
      ok: false,
      verdict: { kind: 'per_minute', retryAfterSec: 60, reason: 'x' },
      detail: `guaranteed ${BEN} Bearer SECRET123`,
    });
    clean(outcome);
    expect(outcome.detail).toContain('clamped to server time');
    clean(store.blob());
    // Pure decision: 2999 retry + forged now both fail closed.
    const pure = decideGroundingFromProbe({
      callsThisRun: 0,
      nowMs: Date.parse('2999-01-01'),
      probe: {
        status: 'rate_limited_now',
        probedAt: new Date(now).toISOString(),
        retryNotBefore: '2999-01-01T00:00:00Z',
        detail: `guaranteed ${BEN}`,
      },
    });
    expect(pure.useGrounding).toBe(false);
    expect(pure.clockClamped).toBe(true);
    clean(pure.reason);
    expect(pure.probe?.detail).toContain('clamped to sane horizon');
  });

  test('cached payload: clean round-trips, sensitive/oversize/circular/getter withheld whole', () => {
    const store = memStore();
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    const state = new GroundingState(store, () => now);
    const key = buildGroundingTopicKey({
      creatorId: 'creator-1', day, focus: 'savings habits',
    });
    const payload = [{ id: 't1', topic: 'index funds', sourceUrl: 'https://example.test/a' }];
    state.setCachedResult(key, payload);
    expect(state.getCachedResult(key)).toEqual(payload);

    for (const bad of [
      { note: `guaranteed ${BEN}` },
      { note: `call ${SPELLED}` },
      { note: `Bearer SECRET123` },
      { big: 'x'.repeat(GROUNDING_MAX_CACHED_PAYLOAD_CHARS + 1) },
      { big: 'x'.repeat(200_000) },
    ]) {
      const badKey = `creator-2|${day}|focus-${Math.random()}`;
      state.setCachedResult(badKey, bad);
      expect(state.getCachedResult(badKey)).toBeNull();
    }
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    state.setCachedResult(`creator-3|${day}|x`, circular);
    expect(state.getCachedResult(`creator-3|${day}|x`)).toBeNull();
    state.setCachedResult(`creator-4|${day}|x`, getter('note', {}));
    expect(state.getCachedResult(`creator-4|${day}|x`)).toBeNull();
    clean(store.blob());

    // Sensitive topic segment: fingerprinted on set+get, clean
    // payload still round-trips, raw segment never persists.
    const sensitiveKey = `guaranteed-${BEN}|${day}|x`;
    state.setCachedResult(sensitiveKey, { note: 'clean note' });
    expect(state.getCachedResult(sensitiveKey)).toEqual({ note: 'clean note' });
    clean(store.blob());
    // Forged/other day never persists.
    state.setCachedResult('creator-1|2999-01-01|x', { note: 'clean' });
    expect(state.getCachedResult('creator-1|2999-01-01|x')).toBeNull();
    clean(store.blob());
  });

  test('topic key: guarantee/spelled/Bearer/Bengali fingerprinted, clean legacy, getter safe', () => {
    const day = '2026-12-14';
    expect(buildGroundingTopicKey({
      creatorId: 'creator-1', day, focus: 'savings habits',
    })).toBe('creator-1|2026-12-14|savings%20habits');
    for (const v of [
      'guaranteed rights cleared', SPELLED, `Bearer SECRET123`,
      BEN, `call ${PHONE}`, 'all rights cleared for commercial use',
    ]) {
      for (const key of [
        buildGroundingTopicKey({ creatorId: v, day, focus: 'savings' }),
        buildGroundingTopicKey({ creatorId: 'c1', day, focus: v }),
      ]) {
        clean(key);
        expect(key.split('|')[1]).toBe(day);
        expect(key).toContain('redacted:');
      }
    }
    expect(() => buildGroundingTopicKey(getter('creatorId', { day }) as never))
      .not.toThrow();
    clean(buildGroundingTopicKey(getter('creatorId', { day }) as never));
  });

  test('counts/load bounded + poisoned file sanitised, next save purges', () => {
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    // 100 planted probes: truncated state fails closed.
    const many: Record<string, unknown> = {};
    for (let i = 0; i < 100; i += 1) {
      many[`k${i}`] = {
        status: 'available', probedAt: new Date(now).toISOString(), detail: 'ok',
      };
    }
    const store = memStore();
    store.write(JSON.stringify({ probes: many, results: {} }));
    const state = new GroundingState(store, () => now);
    expect(state.decide('k99', { callsThisRun: 0 }).useGrounding).toBe(false);
    state.recordProbe('platform', {
      status: 'quota_zero_or_exhausted',
      probedAt: new Date(now).toISOString(), detail: 'quota',
    });
    const saved = JSON.parse(store.blob()) as { probes: Record<string, unknown> };
    expect(Object.keys(saved.probes).length).toBeLessThanOrEqual(GROUNDING_MAX_PROBES);

    // Oversized blob: fail closed, never spend.
    const big = memStore();
    big.write('x'.repeat(2_000_000));
    expect(new GroundingState(big, () => now)
      .decide('platform', { callsThisRun: 0 }).useGrounding).toBe(false);

    // Poisoned pre-existing entries never echo; next save purges.
    const poisoned = memStore();
    poisoned.write(JSON.stringify({
      probes: {
        [`guaranteed-${BEN}`]: {
          status: 'rate_limited_now',
          probedAt: new Date(now).toISOString(),
          retryNotBefore: '2999-01-01T00:00:00Z',
          detail: `guaranteed ${BEN} Bearer SECRET123`,
        },
      },
      results: {
        [`creator-1|${day}|x`]: {
          cachedAt: new Date(now).toISOString(),
          payload: { note: `guaranteed ${BEN}`, big: 'x'.repeat(100_000) },
        },
      },
    }));
    const pState = new GroundingState(poisoned, () => now);
    clean(pState.decide(`guaranteed-${BEN}`, { callsThisRun: 0 }));
    expect(pState.decide(`guaranteed-${BEN}`, { callsThisRun: 0 }).useGrounding)
      .toBe(false);
    expect(pState.getCachedResult(`creator-1|${day}|x`)).toBeNull();
    pState.recordProbe('platform', {
      status: 'available', probedAt: new Date(now).toISOString(), detail: 'ok',
    });
    clean(poisoned.blob());
  });

  test('getter inputs fail closed without throwing or echoing', () => {
    const store = memStore();
    const now = Date.now();
    const state = new GroundingState(store, () => now);
    // Throwing detail: quota probe still persists, detail withheld.
    state.recordProbe('platform', getter('detail', {
      status: 'quota_zero_or_exhausted',
      probedAt: new Date(now).toISOString(),
    }) as never);
    expect(state.decide('platform', { callsThisRun: 0 }).useGrounding).toBe(false);
    clean(store.blob());
    // Throwing outcome/opts/clock.
    const outcome = state.recordOutcome('user_env', getter('ok', {}) as never);
    expect(outcome.status).toBe('quota_zero_or_exhausted');
    clean(outcome);
    expect(state.decide('platform', getter('callsThisRun', {}) as never)
      .useGrounding).toBe(false);
    const throwingClock = new GroundingState(store, () => {
      throw new Error(`boom guaranteed ${BEN}`);
    });
    const d = throwingClock.decide('platform', { callsThisRun: 0 });
    expect(d.useGrounding).toBe(false);
    clean(d);
    expect(createMemoryGroundingStore().read()).toBeNull();
  });
});

const CRED_HEADERS: Record<string, string> = {
  'x-goog-api-key': TOK, 'x-rapidapi-key': TOK, 'xi-api-key': TOK,
  'x-api-key': TOK, authorization: `Bearer ${TOK}`,
  'proxy-authorization': `Basic ${TOK}`, cookie: `session=${TOK}`,
  'x-auth-token': TOK, 'x-amz-security-token': TOK,
  'ocp-apim-subscription-key': TOK, 'x-session-id': TOK,
  'x-signature': TOK, 'x-client-secret': TOK,
  'x-custom-thing': `Bearer ${TOK}`,
  'x-other-thing': `Basic ${TOK}`,
  'x-third-thing': `Digest username="u", response="${TOK}"`,
};
const SAFE_HEADERS: Record<string, string> = {
  accept: 'application/json', 'user-agent': 'creator-studio-local/1.0',
  'x-rapidapi-host': 'api.example.com', 'x-request-id': 'req-1',
};
const SENSITIVE_PARAMS = [
  'auth', 'sig', 'signature', 'key', 'apiKey', 'api_key', 'accessToken',
  'client_secret', 'password', 'token', 'session', 'sessionId',
  'X-Amz-Signature', 'X-Amz-Credential', 'authkey', 'refresh_token',
];

type Call = { url: string; headers: Record<string, string> };
const redirectFetch = (locations: Array<string | null>, calls: Call[]) =>
  (async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url, headers: { ...init.headers } });
    const location = locations[calls.length - 1];
    if (location) {
      return {
        status: 302, ok: false,
        headers: { get: (n: string) => (n === 'location' ? location : null) },
        text: async () => '',
      };
    }
    return {
      status: 200, ok: true, headers: { get: () => null },
      text: async () => '{"ok":true}',
    };
  }) as never;

describe('batch81 searchApiFetch credential shape strip', () => {
  test('shape matching shared with pinnedDownloadFetch, legit names kept', () => {
    expect(pinnedIsCredentialHeader).toBe(isCredentialHeader);
    for (const [name, value] of Object.entries(CRED_HEADERS)) {
      expect(isCredentialHeader(name, value)).toBe(true);
    }
    for (const [name, value] of Object.entries(SAFE_HEADERS)) {
      expect(isCredentialHeader(name, value)).toBe(false);
    }
    for (const param of SENSITIVE_PARAMS) {
      expect(isSensitiveQueryParam(param)).toBe(true);
    }
    for (const param of ['q', 'author', 'monkey', 'keyboard', 'page', 'format']) {
      expect(isSensitiveQueryParam(param)).toBe(false);
    }
  });

  test('injected cross-host: credential headers + query/fragment strip, safe ride', async () => {
    const calls: Call[] = [];
    const query = SENSITIVE_PARAMS.map((p) => `${p}=${TOK}`).join('&');
    const r = await fetchSearchApi(`https://api.example.com/x?key=${TOK}&q=city`, {
      label: 'Search', timeoutMs: 5_000,
      headers: { ...CRED_HEADERS, ...SAFE_HEADERS },
      fetchImpl: redirectFetch([
        `https://cdn.other.example/y?${query}&q=city&author=ada`
        + `#access_token=${TOK}&view=full`,
        null,
      ], calls),
    });
    expect(r.ok).toBe(true);
    expect(calls[0].headers['x-goog-api-key']).toBe(TOK);
    for (const name of Object.keys(CRED_HEADERS)) {
      expect(calls[1].headers[name]).toBeUndefined();
    }
    for (const [name, value] of Object.entries(SAFE_HEADERS)) {
      expect(calls[1].headers[name]).toBe(value);
    }
    expect(calls[1].url).not.toContain(TOK);
    expect(calls[1].url).toContain('q=city');
    expect(calls[1].url).toContain('author=ada');
    expect(calls[1].url).toContain('view=full');
  });

  test('injected same-host keeps credentials; A->B->A and A->B->B never re-attach', async () => {
    const same: Call[] = [];
    await fetchSearchApi('https://api.example.com/x', {
      label: 'Search', timeoutMs: 5_000,
      headers: { ...CRED_HEADERS, ...SAFE_HEADERS },
      fetchImpl: redirectFetch([
        `https://api.example.com/y?auth=${TOK}&sig=${TOK}&q=city`, null,
      ], same),
    });
    expect(same[1].headers['x-goog-api-key']).toBe(TOK);
    expect(same[1].url).toContain(`auth=${TOK}`);

    for (const locations of [
      // Back to the original host: still stripped.
      ['https://cdn.other.example/y', `https://api.example.com/z?auth=${TOK}&q=city`, null],
      // Same host as B after crossing: latched strip.
      ['https://cdn.other.example/y', `https://cdn.other.example/z?sig=${TOK}&q=city`, null],
    ]) {
      const calls: Call[] = [];
      await fetchSearchApi('https://api.example.com/x', {
        label: 'Search', timeoutMs: 5_000,
        headers: { ...CRED_HEADERS, ...SAFE_HEADERS },
        fetchImpl: redirectFetch(locations, calls),
      });
      expect(calls.length).toBe(3);
      for (const name of Object.keys(CRED_HEADERS)) {
        expect(calls[1].headers[name]).toBeUndefined();
        expect(calls[2].headers[name]).toBeUndefined();
      }
      expect(calls[2].url).not.toContain(TOK);
      expect(calls[2].url).toContain('q=city');
      expect(calls[2].headers.accept).toBe('application/json');
    }
  });
});

const publicResolver: DnsResolver = async () => [
  { address: '93.184.216.34', family: 4, ttlSec: 120 },
];
type Seen = { host: string; path: string; headers: Record<string, string> };
const pinnedConnector = (
  locations: Array<string | null>,
  seen: Seen[],
): PinnedConnector => async (req) => {
  seen.push({ host: req.sniServername, path: req.path, headers: { ...req.headers } });
  const location = locations[seen.length - 1];
  const headers: Record<string, string> = location
    ? { location }
    : { 'content-type': 'application/json' };
  return {
    status: location ? 302 : 200,
    headers,
    body: new TextEncoder().encode(location ? '' : '{"ok":true}'),
    connectedAddress: req.pinnedAddress,
    tlsServernameUsed: req.sniServername,
  };
};

describe('batch81 searchApiFetch pinned transport strip', () => {
  test('pinned cross-host: x-goog/x-rapidapi + auth/sig/session strip, safe ride', async () => {
    const seen: Seen[] = [];
    const query = SENSITIVE_PARAMS.map((p) => `${p}=${TOK}`).join('&');
    const r = await fetchSearchApi(`https://api.example.com/search?key=${TOK}&q=x`, {
      label: 'Search', timeoutMs: 5_000,
      headers: { ...CRED_HEADERS, ...SAFE_HEADERS },
      pinnedResolver: publicResolver,
      pinnedConnector: pinnedConnector([
        `https://cdn.other.example/search?${query}&q=x`, null,
      ], seen),
    });
    expect(r.ok).toBe(true);
    expect(r.fetchReady).toBe(true);
    expect(seen[0].headers['x-goog-api-key']).toBe(TOK);
    for (const name of Object.keys(CRED_HEADERS)) {
      expect(seen[1].headers[name]).toBeUndefined();
    }
    expect(seen[1].headers['x-rapidapi-host']).toBe('api.example.com');
    expect(seen[1].path).not.toContain(TOK);
    expect(seen[1].path).toContain('q=x');
  });

  test('pinned same-host keeps; A->B->A and A->B->B never re-attach', async () => {
    const same: Seen[] = [];
    await fetchSearchApi('https://api.example.com/search', {
      label: 'Search', timeoutMs: 5_000,
      headers: { 'x-goog-api-key': TOK, accept: 'application/json' },
      pinnedResolver: publicResolver,
      pinnedConnector: pinnedConnector([
        `https://api.example.com/other?auth=${TOK}&q=x`, null,
      ], same),
    });
    expect(same[1].headers['x-goog-api-key']).toBe(TOK);
    expect(same[1].path).toContain(`auth=${TOK}`);

    for (const locations of [
      ['https://cdn.other.example/y', `https://api.example.com/z?auth=${TOK}&q=x`, null],
      ['https://cdn.other.example/y', `https://cdn.other.example/z?sig=${TOK}&q=x`, null],
    ]) {
      const seen: Seen[] = [];
      const r = await fetchSearchApi('https://api.example.com/search', {
        label: 'Search', timeoutMs: 5_000,
        headers: { ...CRED_HEADERS, ...SAFE_HEADERS },
        pinnedResolver: publicResolver,
        pinnedConnector: pinnedConnector(locations, seen),
      });
      expect(r.ok).toBe(true);
      expect(seen.length).toBe(3);
      for (const name of Object.keys(CRED_HEADERS)) {
        expect(seen[1].headers[name]).toBeUndefined();
        expect(seen[2].headers[name]).toBeUndefined();
      }
      expect(seen[2].path).not.toContain(TOK);
      expect(seen[2].path).toContain('q=x');
      expect(seen[2].headers.accept).toBe('application/json');
    }
  });
});
