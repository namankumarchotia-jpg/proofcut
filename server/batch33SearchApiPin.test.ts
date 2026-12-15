/**
 * Batch 33 lane D — search-API DNS pinning.
 * Pixabay/Pexels/Openverse (stockMedia), YouTube (videoSourcing) and
 * Openverse Audio (bgmSourcing) searches take the pinned transport
 * batch 31 gave downloads. Injected fetch = disclosed unpinned,
 * fetchReady false. Redirect hops re-validated; sensitive headers
 * stripped cross-host; query-string keys never reach a note.
 * Mock only: injected resolver/connector/fetch, zero network/quota.
 */
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fetchSearchApi, redactSearchSecrets } from './searchApiFetch';
import type { DnsResolver, PinnedConnector } from './dnsPin';
import {
  searchOpenverseImages,
  searchPexelsVideos,
  searchPixabayVideos,
} from './stockMedia';
import { searchYouTubeCandidates } from './videoSourcing';
import { searchOpenverseAudio } from './bgmSourcing';

// Hermetic Pixabay cache: the pinned Pixabay search below must never
// read/write the operator's real data/cache/pixabay_search_cache.json
// (a fresh 24h entry would cache-hit past the pinned connector and
// the DNS-pinned note would never fire; test queries also fill its
// 200-entry cap). Restored in afterAll; bun test shares one process.
const pixabayCacheTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'batch33-pixabay-cache-'));
const savedPixabayCacheEnv = process.env.PROOFCUT_PIXABAY_CACHE_FILE;
process.env.PROOFCUT_PIXABAY_CACHE_FILE = path.join(pixabayCacheTmp, 'pixabay_search_cache.json');
afterAll(() => {
  if (savedPixabayCacheEnv === undefined) delete process.env.PROOFCUT_PIXABAY_CACHE_FILE;
  else process.env.PROOFCUT_PIXABAY_CACHE_FILE = savedPixabayCacheEnv;
  fs.rmSync(pixabayCacheTmp, { recursive: true, force: true });
});

const publicResolver: DnsResolver = async () => [
  { address: '93.184.216.34', family: 4, ttlSec: 120 },
];

const jsonConnector = (
  payload: unknown,
  seen?: Array<{ host: string; path: string; headers: Record<string, string> }>,
): PinnedConnector => async (req) => {
  seen?.push({ host: req.sniServername, path: req.path, headers: { ...req.headers } });
  return {
    status: 200,
    headers: { 'content-type': 'application/json' },
    body: new TextEncoder().encode(JSON.stringify(payload)),
    connectedAddress: req.pinnedAddress,
    tlsServernameUsed: req.sniServername,
  };
};

/**
 * Unique Pixabay query that survives cleanStockQuery screening.
 * A numeric suffix (Date.now()/Math.random()) is phone-shaped, so
 * screenedOwnerText withholds the whole query and the search falls
 * back to 'city night' — one shared cache key, and in a clean
 * cache a repeat search cache-hits past the pinned connector (the
 * dirty real cache masked this: full at its 200-entry cap, the
 * 'city night' write was sliced off on save). Letters only.
 */
function uniqueStockQuery(prefix: string): string {
  const letters = Array.from({ length: 10 }, () =>
    'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('');
  return `${prefix} ${letters}`;
}

async function withEnv<T>(env: Record<string, string>, fn: () => Promise<T>): Promise<T> {
  const saved = new Map<string, string | undefined>();
  for (const [k, v] of Object.entries(env)) { saved.set(k, process.env[k]); process.env[k] = v; }
  try { return await fn(); } finally {
    for (const [k, v] of saved) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
}

describe('batch33 fetchSearchApi pinned transport', () => {
  test('attested pin: fetchReady true, disclosure host-only, key never disclosed', async () => {
    const notes: string[] = [];
    const seen: Array<{ host: string; path: string; headers: Record<string, string> }> = [];
    const r = await fetchSearchApi('https://pixabay.com/api/videos/?key=SECRETKEY&q=city', {
      label: 'Pixabay Video', timeoutMs: 5_000,
      pinnedResolver: publicResolver,
      pinnedConnector: jsonConnector({ hits: [] }, seen),
      onDisclosure: (n) => notes.push(n),
    });
    expect(r.ok).toBe(true);
    expect(r.fetchReady).toBe(true);
    expect(r.transport).toBe('dns_pinned');
    expect(r.finalHost).toBe('pixabay.com');
    expect(seen[0].host).toBe('pixabay.com');
    expect(notes.join(' ')).toContain('DNS-pinned');
    expect(notes.join(' ')).not.toContain('SECRETKEY');
    expect(r.disclosure).not.toContain('SECRETKEY');
  });

  test('mixed public+private answers block before connect; error carries no key', async () => {
    let connected = false;
    const err = await fetchSearchApi('https://www.googleapis.com/youtube/v3/search?key=SECRETKEY&q=x', {
      label: 'YouTube', timeoutMs: 5_000,
      pinnedResolver: async () => [
        { address: '93.184.216.34', family: 4, ttlSec: 60 },
        { address: '169.254.169.254', family: 4, ttlSec: 60 },
      ],
      pinnedConnector: async (req) => { connected = true; return jsonConnector({})(req); },
    }).catch((e: Error) => e);
    expect(connected).toBe(false);
    expect(String(err)).toContain('blocked by DNS-pinned transport');
    expect(String(err)).not.toContain('SECRETKEY');
  });

  test('cross-host redirect: hop re-resolved, Authorization stripped', async () => {
    const resolvedHosts: string[] = [];
    const resolver: DnsResolver = async (host) => {
      resolvedHosts.push(host);
      return [{ address: '93.184.216.34', family: 4, ttlSec: 120 }];
    };
    const seen: Array<{ host: string; headers: Record<string, string> }> = [];
    let calls = 0;
    const connector: PinnedConnector = async (req) => {
      calls += 1;
      seen.push({ host: req.sniServername, headers: { ...req.headers } });
      if (calls === 1) {
        return {
          status: 302, headers: { location: 'https://api2.pexels.com/videos/search' },
          body: new Uint8Array(0),
          connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername,
        };
      }
      return jsonConnector({ videos: [] })(req);
    };
    const r = await fetchSearchApi('https://api.pexels.com/videos/search?query=city', {
      label: 'Pexels Video', timeoutMs: 5_000,
      headers: { Authorization: 'PEXELS-SECRET' },
      pinnedResolver: resolver, pinnedConnector: connector,
    });
    expect(r.fetchReady).toBe(true);
    expect(r.hops).toBe(2);
    expect(resolvedHosts).toEqual(['api.pexels.com', 'api2.pexels.com']);
    expect(seen[0].headers.Authorization).toBe('PEXELS-SECRET');
    expect(seen[1].headers.Authorization).toBeUndefined();
  });

  test('redirect to a private-resolving host and https downgrade both block', async () => {
    const byHost: DnsResolver = async (host) => host === 'evil.example.com'
      ? [{ address: '192.168.1.10', family: 4, ttlSec: 60 }]
      : [{ address: '93.184.216.34', family: 4, ttlSec: 60 }];
    const redirectTo = (location: string): PinnedConnector => async (req) => ({
      status: 302, headers: { location }, body: new Uint8Array(0),
      connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername,
    });
    await expect(fetchSearchApi('https://api.openverse.org/v1/images/?q=x', {
      label: 'Openverse Image', timeoutMs: 5_000,
      pinnedResolver: byHost, pinnedConnector: redirectTo('https://evil.example.com/x'),
    })).rejects.toThrow(/blocked by DNS-pinned transport/);
    await expect(fetchSearchApi('https://api.openverse.org/v1/images/?q=x', {
      label: 'Openverse Image', timeoutMs: 5_000,
      pinnedResolver: byHost, pinnedConnector: redirectTo('http://api.openverse.org/v1/images/'),
    })).rejects.toThrow(/downgrades/);
  });

  test('unattested connector cannot mint fetchReady for a search', async () => {
    await expect(fetchSearchApi('https://api.openverse.org/v1/audio/?q=x', {
      label: 'Openverse Audio', timeoutMs: 5_000,
      pinnedResolver: publicResolver,
      pinnedConnector: async () => ({
        status: 200, headers: {}, body: new TextEncoder().encode('{"results":[]}'),
        connectedAddress: '10.0.0.5', tlsServernameUsed: 'api.openverse.org',
      }),
    })).rejects.toThrow(/did not attest/);
  });
});

describe('batch33 fetchSearchApi injected transport (disclosed unpinned)', () => {
  test('fetchReady false + unpinned disclosure; signal carried', async () => {
    const notes: string[] = [];
    let sawSignal = false;
    let sawManual = false;
    const fetchImpl = (async (_url: string, init: { signal?: AbortSignal; redirect?: string }) => {
      sawSignal = Boolean(init.signal);
      sawManual = init.redirect === 'manual';
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await fetchSearchApi('https://api.openverse.org/v1/images/?q=x', {
      label: 'Openverse Image', timeoutMs: 5_000, fetchImpl,
      onDisclosure: (n) => notes.push(n),
    });
    expect(r.fetchReady).toBe(false);
    expect(r.transport).toBe('injected_unpinned');
    expect(sawSignal).toBe(true);
    expect(sawManual).toBe(true);
    expect(notes.join(' ')).toContain('unpinned');
    expect(notes.join(' ')).toContain('fetchReady false');
  });

  test('redirect hops re-validated: http, localhost and private literal block', async () => {
    const redirectFetch = (location: string) => (async () =>
      new Response('', { status: 302, headers: { location } })) as unknown as typeof fetch;
    for (const location of [
      'http://api.openverse.org/v1/images/',
      'https://localhost/admin',
      'https://169.254.169.254/latest/meta-data/',
      'https://[::1]/admin',
    ]) {
      await expect(fetchSearchApi('https://api.openverse.org/v1/images/?q=x', {
        label: 'Openverse Image', timeoutMs: 5_000, fetchImpl: redirectFetch(location),
      })).rejects.toThrow(/redirect hop 1 blocked/);
    }
  });

  test('cross-host injected redirect strips Authorization; loop blocks', async () => {
    const seenAuth: Array<string | undefined> = [];
    let calls = 0;
    const fetchImpl = (async (_url: string, init: { headers: Record<string, string> }) => {
      calls += 1;
      seenAuth.push(init.headers.Authorization);
      if (calls === 1) {
        return new Response('', { status: 302, headers: { location: 'https://other.example.com/search' } });
      }
      return new Response(JSON.stringify({ videos: [] }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await fetchSearchApi('https://api.pexels.com/videos/search?query=city', {
      label: 'Pexels Video', timeoutMs: 5_000,
      headers: { Authorization: 'PEXELS-SECRET' }, fetchImpl,
    });
    expect(r.hops).toBe(2);
    expect(seenAuth).toEqual(['PEXELS-SECRET', undefined]);

    const loopFetch = (async () => new Response('', {
      status: 302, headers: { location: 'https://api.pexels.com/videos/search?query=city' },
    })) as unknown as typeof fetch;
    await expect(fetchSearchApi('https://api.pexels.com/videos/search?query=city', {
      label: 'Pexels Video', timeoutMs: 5_000, fetchImpl: loopFetch,
    })).rejects.toThrow(/redirect loop/);
  });

  test('over-cap body refused, not truncated; redact helper covers key params', async () => {
    const bigFetch = (async () =>
      new Response('x'.repeat(4096), { status: 200 })) as unknown as typeof fetch;
    await expect(fetchSearchApi('https://api.openverse.org/v1/images/?q=x', {
      label: 'Openverse Image', timeoutMs: 5_000, maxBytes: 1024, fetchImpl: bigFetch,
    })).rejects.toThrow(/exceeds 1024-byte cap/);
    expect(redactSearchSecrets('GET /search?key=abc123&q=city&token=zzz'))
      .toBe('GET /search?key=[redacted]&q=city&token=[redacted]');
  });
});

describe('batch33 search call sites take the pinned route', () => {
  test('Pexels search pinned: Authorization reaches connector, note says DNS-pinned', async () => {
    await withEnv({ PEXELS_API_KEY: 'pexels-test-key' }, async () => {
      const seen: Array<{ host: string; path: string; headers: Record<string, string> }> = [];
      const notes: string[] = [];
      const items = await searchPexelsVideos('city', {
        pinnedResolver: publicResolver,
        pinnedConnector: jsonConnector({
          videos: [{
            id: 9, url: 'https://www.pexels.com/video/9', user: { name: 'Pat' },
            video_files: [{ link: 'https://videos.pexels.com/mid.mp4', width: 1280 }],
          }],
        }, seen),
        onNote: (n) => notes.push(n),
      });
      expect(items.length).toBe(1);
      expect(seen[0].host).toBe('api.pexels.com');
      expect(seen[0].headers.Authorization).toBe('pexels-test-key');
      expect(notes.join(' ')).toContain('Pexels Video search DNS-pinned');
      expect(notes.join(' ')).not.toContain('pexels-test-key');
    });
  });

  test('Pixabay + Openverse image searches pinned; injected stock search disclosed unpinned', async () => {
    await withEnv({ PIXABAY_API_KEY: 'pixabay-test-key' }, async () => {
      const notes: string[] = [];
      // Unique per run: the temp cache above is per-file, so an
      // in-process rerun must not cache-hit past the pinned connector.
      const q = uniqueStockQuery('batchthirtythree city');
      const items = await searchPixabayVideos(q, {
        pinnedResolver: publicResolver,
        pinnedConnector: jsonConnector({
          hits: [{
            id: 1, tags: 'city, night', pageURL: 'https://pixabay.com/videos/1', user: 'Ann',
            videos: { large: { url: 'https://cdn.pixabay.com/video/1.mp4' } },
          }],
        }),
        onNote: (n) => notes.push(n),
      });
      expect(items.length).toBe(1);
      expect(notes.join(' ')).toContain('Pixabay Video search DNS-pinned');
      expect(notes.join(' ')).not.toContain('pixabay-test-key');
    });

    const pinnedNotes: string[] = [];
    const ov = await searchOpenverseImages('city', {
      pinnedResolver: publicResolver,
      pinnedConnector: jsonConnector({
        results: [{ id: 'a', title: 'A', url: 'https://images.example.com/a.jpg', license: 'cc0', creator: 'X' }],
      }),
      onNote: (n) => pinnedNotes.push(n),
    });
    expect(ov.length).toBe(1);
    expect(pinnedNotes.join(' ')).toContain('Openverse Image search DNS-pinned');

    const injectedNotes: string[] = [];
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ results: [] }), { status: 200 })) as unknown as typeof fetch;
    await searchOpenverseImages('city', { fetchImpl, onNote: (n) => injectedNotes.push(n) });
    expect(injectedNotes.join(' ')).toContain('unpinned');
  });

  test('YouTube search pinned: fetchReady true, disclosure carries no key; injected false', async () => {
    const pinned = await searchYouTubeCandidates({
      query: 'cash', apiKey: 'YT-SECRET-KEY',
      pinnedResolver: publicResolver,
      pinnedConnector: jsonConnector({
        items: [{ id: { videoId: 'vid1' }, snippet: { title: 'Clip', channelTitle: 'Chan' } }],
      }),
    });
    expect(pinned.candidates.length).toBe(1);
    expect(pinned.fetchReady).toBe(true);
    expect(pinned.transportDisclosure).toContain('YouTube search DNS-pinned');
    expect(pinned.transportDisclosure).not.toContain('YT-SECRET-KEY');

    const injected = await searchYouTubeCandidates({
      query: 'cash', apiKey: 'YT-SECRET-KEY',
      fetchImpl: (async () =>
        new Response(JSON.stringify({ items: [] }), { status: 200 })) as unknown as typeof fetch,
    });
    expect(injected.fetchReady).toBe(false);
    expect(injected.transportDisclosure).toContain('unpinned');
  });

  test('Openverse Audio (BGM) search pinned; injected disclosed unpinned', async () => {
    const notes: string[] = [];
    const results = await searchOpenverseAudio('upbeat instrumental', {
      mode: 'agency',
      pinnedResolver: publicResolver,
      pinnedConnector: jsonConnector({
        results: [{
          id: 't1', title: 'Track', creator: 'Maker', license: 'cc0', license_version: '1.0',
          foreign_landing_url: 'https://example.com/track', url: 'https://cdn.example.com/track.mp3',
          provider: 'jamendo', category: 'music', filetype: 'mp3', duration: 120_000,
        }],
      }),
      onDisclosure: (n) => notes.push(n),
    });
    expect(results.length).toBe(1);
    expect(notes.join(' ')).toContain('Openverse Audio search DNS-pinned');

    const injectedNotes: string[] = [];
    await searchOpenverseAudio('x', {
      fetchFn: async () => new Response(JSON.stringify({ results: [] }), { status: 200 }),
      onDisclosure: (n) => injectedNotes.push(n),
    });
    expect(injectedNotes.join(' ')).toContain('unpinned');
  });
});
