// Batch 80 owner fix 1 (batch79 hunt WORST): pinnedDownloadFetch
// credential headers/query strip cross-host by shape (same-host
// kept), label/throw echo screened, timeout/maxBytes bounded.
// In-memory only, fake secrets; no network, nothing publishes.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  fetchPinnedDownload, isCredentialHeader, isSensitiveQueryParam,
  PINNED_DOWNLOAD_MAX_BYTES, PINNED_DOWNLOAD_MAX_TIMEOUT_MS,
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
  expect(/guaranteed/i.test(text)).toBe(false);
  expect(text).not.toContain('maker@example.test');
};

const CRED_HEADERS: Record<string, string> = {
  'x-goog-api-key': TOK, 'x-rapidapi-key': TOK, 'xi-api-key': TOK,
  'x-api-key': TOK, 'api-key': TOK, authorization: `Bearer ${TOK}`,
  'proxy-authorization': `Basic ${TOK}`, cookie: `session=${TOK}`,
  'x-auth-token': TOK, 'x-amz-security-token': TOK,
  'ocp-apim-subscription-key': TOK, 'x-session-id': TOK,
  'x-signature': TOK, 'x-client-secret': TOK,
  'x-custom-thing': `Bearer ${TOK}`, // credential by value shape
};
const SAFE_HEADERS: Record<string, string> = {
  accept: 'application/json', 'user-agent': 'creator-studio-local/1.0',
  'x-rapidapi-host': 'api.example.com', 'x-request-id': 'req-1',
  'content-type': 'application/json', 'x-goog-user-project': 'proj-1',
};

type Call = { url: string; headers: Record<string, string> };
const redirectFetch = (location: string, calls: Call[]) =>
  (async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url, headers: { ...init.headers } });
    if (calls.length === 1) {
      return {
        status: 302, ok: false,
        headers: { get: (n: string) => (n === 'location' ? location : null) },
      };
    }
    return {
      status: 200, ok: true, headers: { get: () => null },
      arrayBuffer: async () => new TextEncoder().encode('hi').buffer,
    };
  }) as never;

describe('batch80 pinnedDownloadFetch credential shape matching', () => {
  test('header/query names matched by shape, legit names kept', () => {
    for (const name of Object.keys(CRED_HEADERS)) {
      expect(isCredentialHeader(name, CRED_HEADERS[name])).toBe(true);
    }
    for (const name of Object.keys(SAFE_HEADERS)) {
      expect(isCredentialHeader(name, SAFE_HEADERS[name])).toBe(false);
    }
    for (const param of ['auth', 'sig', 'signature', 'key', 'apiKey',
      'api_key', 'accessToken', 'access_token', 'client_secret',
      'password', 'token', 'X-Amz-Signature', 'X-Amz-Credential',
      'authkey', 'sessionId']) {
      expect(isSensitiveQueryParam(param)).toBe(true);
    }
    for (const param of ['q', 'author', 'monkey', 'keyboard', 'page',
      'expires', 'tokenize', 'format']) {
      expect(isSensitiveQueryParam(param)).toBe(false);
    }
  });

  test('injected cross-host: credential headers + query/fragment strip, safe ride', async () => {
    const calls: Call[] = [];
    const r = await fetchPinnedDownload(
      `https://api.example.com/x?key=${TOK}&q=city`,
      {
        label: 'Probe', timeoutMs: 5_000, maxBytes: 100_000,
        headers: { ...CRED_HEADERS, ...SAFE_HEADERS },
        fetchImpl: redirectFetch(
          `https://cdn.other.example/y?auth=${TOK}&sig=${TOK}`
          + `&signature=${TOK}&apiKey=${TOK}&q=city&author=ada`
          + `#access_token=${TOK}&view=full`,
          calls,
        ),
      },
    );
    expect(r.ok).toBe(true);
    expect(calls.length).toBe(2);
    // First hop is the intended recipient: credentials present.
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
    clean(r.disclosure);
  });

  test('injected same-host redirect keeps credentials + query', async () => {
    const calls: Call[] = [];
    const r = await fetchPinnedDownload('https://api.example.com/x', {
      label: 'Probe', timeoutMs: 5_000, maxBytes: 100_000,
      headers: { ...CRED_HEADERS, ...SAFE_HEADERS },
      fetchImpl: redirectFetch(
        `https://api.example.com/y?auth=${TOK}&sig=${TOK}&q=city`, calls,
      ),
    });
    expect(r.ok).toBe(true);
    expect(calls[1].headers['x-goog-api-key']).toBe(TOK);
    expect(calls[1].headers['x-rapidapi-key']).toBe(TOK);
    expect(calls[1].url).toContain(`auth=${TOK}`);
    expect(calls[1].url).toContain(`sig=${TOK}`);
  });

  test('cross-host then back: credentials never re-attach', async () => {
    const calls: Call[] = [];
    const locations = [
      'https://cdn.other.example/y',
      'https://api.example.com/z',
    ];
    const fetchImpl = (async (
      url: string, init: { headers: Record<string, string> },
    ) => {
      calls.push({ url, headers: { ...init.headers } });
      const location = locations[calls.length - 1];
      if (location) {
        return {
          status: 302, ok: false,
          headers: { get: (n: string) => (n === 'location' ? location : null) },
        };
      }
      return {
        status: 200, ok: true, headers: { get: () => null },
        arrayBuffer: async () => new TextEncoder().encode('hi').buffer,
      };
    }) as never;
    await fetchPinnedDownload('https://api.example.com/x', {
      label: 'Probe', timeoutMs: 5_000, maxBytes: 100_000,
      headers: { 'x-goog-api-key': TOK, accept: 'application/json' },
      fetchImpl,
    });
    expect(calls.length).toBe(3);
    expect(calls[1].headers['x-goog-api-key']).toBeUndefined();
    expect(calls[2].headers['x-goog-api-key']).toBeUndefined();
    expect(calls[2].headers.accept).toBe('application/json');
  });
});

const publicResolver: DnsResolver = async () => [
  { address: '93.184.216.34', family: 4, ttlSec: 120 },
];
const pinnedConnector = (
  location: string | null,
  seen: Array<{ host: string; path: string; headers: Record<string, string> }>,
): PinnedConnector => async (req) => {
  seen.push({
    host: req.sniServername, path: req.path, headers: { ...req.headers },
  });
  const redirect = location !== null && seen.length === 1;
  const headers: Record<string, string> = redirect
    ? { location: location as string }
    : { 'content-type': 'application/json' };
  return {
    status: redirect ? 302 : 200,
    headers,
    body: new TextEncoder().encode(redirect ? '' : '{"ok":true}'),
    connectedAddress: req.pinnedAddress,
    tlsServernameUsed: req.sniServername,
  };
};

describe('batch80 pinnedDownloadFetch pinned transport strip', () => {
  test('pinned cross-host: x-goog/x-rapidapi + auth/sig strip, safe ride', async () => {
    const seen: Array<{ host: string; path: string; headers: Record<string, string> }> = [];
    const r = await fetchPinnedDownload(
      `https://api.example.com/probe?key=${TOK}&q=x`,
      {
        label: 'Probe', timeoutMs: 5_000, maxBytes: 100_000,
        headers: { ...CRED_HEADERS, ...SAFE_HEADERS },
        pinnedResolver: publicResolver,
        pinnedConnector: pinnedConnector(
          `https://cdn.other.example/probe?auth=${TOK}&sig=${TOK}&q=x`,
          seen,
        ),
      },
    );
    expect(r.ok).toBe(true);
    expect(r.fetchReady).toBe(true);
    expect(seen.length).toBe(2);
    expect(seen[0].headers['x-goog-api-key']).toBe(TOK);
    for (const name of Object.keys(CRED_HEADERS)) {
      expect(seen[1].headers[name]).toBeUndefined();
    }
    expect(seen[1].headers['x-rapidapi-host']).toBe('api.example.com');
    expect(seen[1].path).not.toContain(TOK);
    expect(seen[1].path).toContain('q=x');
    clean(r.disclosure);
  });

  test('pinned same-host redirect keeps credentials + query', async () => {
    const seen: Array<{ host: string; path: string; headers: Record<string, string> }> = [];
    const r = await fetchPinnedDownload('https://api.example.com/probe', {
      label: 'Probe', timeoutMs: 5_000, maxBytes: 100_000,
      headers: { 'x-goog-api-key': TOK, accept: 'application/json' },
      pinnedResolver: publicResolver,
      pinnedConnector: pinnedConnector(
        `https://api.example.com/other?auth=${TOK}&q=x`, seen,
      ),
    });
    expect(r.ok).toBe(true);
    expect(seen[1].headers['x-goog-api-key']).toBe(TOK);
    expect(seen[1].path).toContain(`auth=${TOK}`);
  });
});

describe('batch80 pinnedDownloadFetch label/throw screening + caps', () => {
  const okFetch = (async () => ({
    status: 200, ok: true, headers: { get: () => null },
    arrayBuffer: async () => new TextEncoder().encode('hi').buffer,
  })) as never;

  test('sensitive labels withheld to generic; legit label verbatim', async () => {
    for (const label of [
      `guaranteed ${BEN}`, 'all rights cleared for commercial use',
      `call ${PHONE}`, `call ${SPELLED}`, 'maker@example.test probe',
      `guaran\u200bteed probe`, `Bearer ${TOK}`, 'x'.repeat(500),
      '', 42 as never,
    ]) {
      const notes: string[] = [];
      const r = await fetchPinnedDownload('https://api.example.com/x', {
        label: label as string, timeoutMs: 5_000, maxBytes: 100_000,
        fetchImpl: okFetch, onDisclosure: (n) => notes.push(n),
      });
      expect(r.disclosure).toContain('Pinned download');
      clean(r.disclosure); clean(notes);
    }
    const r = await fetchPinnedDownload('https://api.example.com/x', {
      label: 'BGM download', timeoutMs: 5_000, maxBytes: 100_000,
      fetchImpl: okFetch,
    });
    expect(r.disclosure).toContain('BGM download');
  });

  test('foreign throws screened: guarantee/phone/spelled/email/Bearer', async () => {
    for (const message of [
      `guaranteed ${BEN} Bearer ${TOK}`,
      `call ${PHONE} or ${SPELLED}`,
      `contact maker@example.test Bearer ${TOK}`,
      'all rights cleared, clearance granted',
    ]) {
      let caught: Error | null = null;
      try {
        await fetchPinnedDownload('https://api.example.com/x', {
          label: 'Probe', timeoutMs: 5_000, maxBytes: 100_000,
          fetchImpl: (async () => { throw new Error(message); }) as never,
        });
      } catch (err) { caught = err as Error; }
      expect(caught).not.toBeNull();
      clean(caught?.message);
      expect(caught?.message).toContain('screened');
    }
    // Getter options fail closed with a screened message.
    const opts: Record<string, unknown> = {
      timeoutMs: 5_000, maxBytes: 100_000, fetchImpl: okFetch,
    };
    Object.defineProperty(opts, 'label', {
      get() { throw new Error(`boom guaranteed ${BEN}`); },
    });
    let caught: Error | null = null;
    try {
      await fetchPinnedDownload('https://api.example.com/x', opts as never);
    } catch (err) { caught = err as Error; }
    expect(caught).not.toBeNull();
    clean(caught?.message);
  });

  test('timeout/maxBytes bounded sane caps, boundary accepted, no fetch on refuse', async () => {
    let fetched = 0;
    const counting = (async () => {
      fetched += 1;
      return {
        status: 200, ok: true, headers: { get: () => null },
        arrayBuffer: async () => new TextEncoder().encode('hi').buffer,
      };
    }) as never;
    for (const bad of [
      { timeoutMs: 1e12, maxBytes: 1000 },
      { timeoutMs: PINNED_DOWNLOAD_MAX_TIMEOUT_MS + 1, maxBytes: 1000 },
      { timeoutMs: 0, maxBytes: 1000 },
      { timeoutMs: Number.NaN, maxBytes: 1000 },
      { timeoutMs: 5_000, maxBytes: 1e15 },
      { timeoutMs: 5_000, maxBytes: PINNED_DOWNLOAD_MAX_BYTES + 1 },
      { timeoutMs: 5_000, maxBytes: 0 },
      { timeoutMs: 5_000, maxBytes: 1.5 },
      { timeoutMs: `guaranteed ${BEN}` as never, maxBytes: 1000 },
    ]) {
      let caught: Error | null = null;
      try {
        await fetchPinnedDownload('https://api.example.com/x', {
          label: 'Probe', fetchImpl: counting, ...bad,
        });
      } catch (err) { caught = err as Error; }
      expect(caught?.message).toContain('sane bound');
      clean(caught?.message);
    }
    expect(fetched).toBe(0);
    // Boundary values fit real callers (120s; 256 MiB yt-dlp binary).
    const r = await fetchPinnedDownload('https://api.example.com/x', {
      label: 'yt-dlp release binary download',
      timeoutMs: PINNED_DOWNLOAD_MAX_TIMEOUT_MS,
      maxBytes: PINNED_DOWNLOAD_MAX_BYTES,
      fetchImpl: counting,
    });
    expect(r.ok).toBe(true);
    expect(fetched).toBe(1);
  });
});
