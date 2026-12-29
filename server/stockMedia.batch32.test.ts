/**
 * Batch 32 piece C — stockMedia diff-review regression pins.
 *
 * Batch 31 splice-deleted ~450 lines of stockMedia.ts; it was
 * restored from the tsx cache + reconstructed typed. The compiled
 * pre-incident cache (12:22) vs the restored compile (12:54) diff
 * shows only the intended batch-31 hunks (DNS-pinned transport,
 * ffprobe gate, disclosure plumbing). These tests pin the edge
 * behaviours that had no coverage, so a future splice cannot change
 * them silently: search key gating, licence honesty, download error
 * precedence, sniff-after-download, path safety, export surface.
 * Mock only: injected fetch/resolver/connector/runner, zero quota.
 */
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import * as stockMedia from './stockMedia';
import {
  buildVerifiedSceneRecord,
  downloadAndCacheStockAsset,
  localAssetFileExists,
  resolveMediaPath,
  searchOpenverseImages,
  searchPexelsVideos,
  searchPixabayImages,
  searchPixabayVideos,
  stockProviderStatus,
  verifyAssetOnDisk,
  type StockCandidate,
} from './stockMedia';
import type { FfprobeRunner } from './ffprobeVerify';

const creatorId = `batch32-stock-${Date.now()}`;
const mediaDir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'media');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'batch32-stock-'));
// Hermetic Pixabay cache: mock searches must never read/write the
// operator's real data/cache/pixabay_search_cache.json (a fresh 24h
// entry would cache-hit past the mock, and test queries fill its
// 200-entry cap). Restored in afterAll; bun test shares one process.
const pixabayCacheFile = path.join(tmp, 'pixabay_search_cache.json');
const savedPixabayCacheEnv = process.env.PROOFCUT_PIXABAY_CACHE_FILE;
process.env.PROOFCUT_PIXABAY_CACHE_FILE = pixabayCacheFile;
afterAll(() => {
  if (savedPixabayCacheEnv === undefined) delete process.env.PROOFCUT_PIXABAY_CACHE_FILE;
  else process.env.PROOFCUT_PIXABAY_CACHE_FILE = savedPixabayCacheEnv;
  fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
  fs.rmSync(tmp, { recursive: true, force: true });
});

const PNG = Buffer.alloc(2048, 3);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(PNG, 0);
// Batch 89: structural tail required — header-only PNG no longer verifies.
PNG.write('IEND', PNG.length - 8);

function candidate(extra: Partial<StockCandidate> = {}): StockCandidate {
  return {
    id: 'cand-1',
    title: 'Candidate',
    mediaUrl: 'https://cdn.example.com/clip.png',
    sourcePageUrl: 'https://example.com/page',
    creatorCredit: 'Creator',
    provider: 'Pixabay Photo',
    mediaType: 'image',
    licence: 'Pixabay Content License (Free Commercial Use)',
    tags: ['city'],
    ...extra,
  };
}

function fakeResponse(init: {
  status?: number;
  url?: string;
  headers?: Record<string, string>;
  body?: Buffer;
  json?: unknown;
  onArrayBuffer?: () => void;
}): Response {
  const headers = new Map(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    status: init.status ?? 200,
    ok: (init.status ?? 200) >= 200 && (init.status ?? 200) < 300,
    url: init.url ?? '',
    headers: { get: (name: string) => headers.get(name.toLowerCase()) ?? null },
    arrayBuffer: async () => {
      init.onArrayBuffer?.();
      const b = init.body ?? Buffer.alloc(0);
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    },
    json: async () => init.json,
  } as unknown as Response;
}

/**
 * Unique Pixabay query that survives cleanStockQuery screening.
 * A numeric suffix (Date.now()/Math.random()) is phone-shaped, so
 * screenedOwnerText withholds the whole query and the search falls
 * back to 'city night' — every test search then shares one cache
 * key, and in a clean cache the second search cache-hits past the
 * mock fetch (the dirty real cache masked this: full at its
 * 200-entry cap, the 'city night' write was sliced off on save).
 * Letters only: no digit run for the phone screen to trip on.
 */
function uniqueStockQuery(prefix: string): string {
  const letters = Array.from({ length: 10 }, () =>
    'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('');
  return `${prefix} ${letters}`;
}

async function withEnv<T>(env: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const saved = new Map<string, string | undefined>();
  for (const [k, v] of Object.entries(env)) {
    saved.set(k, process.env[k]);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const [k, v] of saved) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

describe('batch32 stockMedia export surface (restored file)', () => {
  test('exports are exactly the pre-incident set plus intentional additions', () => {
    expect(Object.keys(stockMedia).sort()).toEqual([
      'INSTAGRAM_PULL_FRESH_MS',
      'KEYLESS_SEARCH_USER_AGENT', // 21 Dec 2026 sourcing fix: descriptive UA for keyless providers (Wikimedia UA policy)
      'MAX_STOCK_HITS', // batch89 bounds
      'MAX_STOCK_TAGS',
      'buildVerifiedSceneRecord',
      'downloadAndCacheStockAsset',
      'localAssetFileExists',
      'mediaUrlTextUnsafe', // 15 Dec 2026 sourcing fix
      'resolveMediaPath',
      'searchOpenverseImages',
      'searchPexelsVideos',
      'searchPixabayImages',
      'searchPixabayVideos',
      'searchWikimediaImages', // 15 Dec 2026 sourcing fix
      'sourceRealVisualsForScenes',
      'stockProviderStatus',
      'verifyAssetOnDisk',
      'verifyAssetRecord',
    ]);
    expect(stockMedia.INSTAGRAM_PULL_FRESH_MS).toBe(24 * 60 * 60 * 1000);
  });
});

describe('batch32 stock search key gating + licence labels', () => {
  test('missing/placeholder Pixabay and Pexels keys: no fetch, disclosed skip', async () => {
    for (const key of [undefined, 'MY_PIXABAY_API_KEY', '  ']) {
      await withEnv({ PIXABAY_API_KEY: key, PEXELS_API_KEY: key }, async () => {
        let fetches = 0;
        const fetchImpl = (async () => { fetches += 1; return fakeResponse({ json: {} }); }) as unknown as typeof fetch;
        const notes: string[] = [];
        const onNote = (n: string) => notes.push(n);
        expect(await searchPixabayVideos('city', { fetchImpl, onNote })).toEqual([]);
        expect(await searchPixabayImages('city', { fetchImpl, onNote })).toEqual([]);
        expect(await searchPexelsVideos('city', { fetchImpl, onNote })).toEqual([]);
        expect(fetches).toBe(0);
        expect(notes.join(' ')).toContain('PIXABAY_API_KEY is not set');
        expect(notes.join(' ')).toContain('PEXELS_API_KEY is not set');
        expect(stockProviderStatus()).toEqual({
          pixabay: 'needs_key', openverse: 'keyless', wikimedia: 'keyless', pexels: 'needs_key',
        });
      });
    }
  });

  test('Pixabay video: unsafe clip URLs filtered, licence label fixed, HTTP failure disclosed', async () => {
    await withEnv({ PIXABAY_API_KEY: 'test-key' }, async () => {
      // Unique per run: the temp cache above is per-file, so an
      // in-process rerun must not cache-hit past the mock fetch.
      const q = uniqueStockQuery('batchthirtytwo city');
      const fetchImpl = (async () => fakeResponse({
        json: {
          hits: [
            { id: 1, tags: 'city, night', pageURL: 'https://pixabay.com/videos/1', user: 'Ann',
              videos: { large: { url: 'https://cdn.pixabay.com/video/1.mp4' } } },
            { id: 2, tags: 'evil', videos: { large: { url: 'http://127.0.0.1/evil.mp4' } } },
          ],
        },
      })) as unknown as typeof fetch;
      const items = await searchPixabayVideos(q, { fetchImpl });
      expect(items.length).toBe(1);
      // Batch 89: no per-hit licence => licence unknown, never cleared.
      expect(items[0].licence).toBe('licence unknown');
      expect(items[0].creatorCredit).toBe('Ann');

      const notes: string[] = [];
      const failing = (async () => fakeResponse({ status: 500 })) as unknown as typeof fetch;
      expect(await searchPixabayVideos(`${q}-fail`, { fetchImpl: failing, onNote: (n) => notes.push(n) })).toEqual([]);
      expect(notes.join(' ')).toContain('HTTP 500');
    });
  });

  test('Pixabay cache is hermetic: writes land in the injected temp file, repeat query cache-hits there', async () => {
    await withEnv({ PIXABAY_API_KEY: 'test-key' }, async () => {
      const q = uniqueStockQuery('batchthirtytwo hermetic city');
      let fetches = 0;
      const fetchImpl = (async () => {
        fetches += 1;
        return fakeResponse({
          json: {
            hits: [{ id: 7, tags: 'city, night', pageURL: 'https://pixabay.com/videos/7', user: 'Ann',
              videos: { large: { url: 'https://cdn.pixabay.com/video/7.mp4' } } }],
          },
        });
      }) as unknown as typeof fetch;
      expect((await searchPixabayVideos(q, { fetchImpl })).length).toBe(1);
      expect(fetches).toBe(1);
      // The write went to the injected temp file, keyed by the query.
      const onDisk = JSON.parse(fs.readFileSync(pixabayCacheFile, 'utf8')) as Record<string, unknown>;
      expect(onDisk[`video:${q.toLowerCase()}`]).toBeDefined();
      const notes: string[] = [];
      expect((await searchPixabayVideos(q, { fetchImpl, onNote: (n) => notes.push(n) })).length).toBe(1);
      expect(fetches).toBe(1); // second call served from the temp cache
      expect(notes.join(' ')).toContain('24h cache');
    });
  });

  test('Openverse: commercial filter param, SVG skipped, unknown/NC licences never relabelled', async () => {
    const urls: string[] = [];
    const fetchImpl = (async (url: string) => {
      urls.push(String(url));
      return fakeResponse({
        json: {
          results: [
            { id: 'a', title: 'A', url: 'https://images.example.com/a.jpg', license: null, creator: 'X' },
            { id: 'b', title: 'B', url: 'https://images.example.com/b.svg', license: 'cc0' },
            { id: 'c', title: 'C', url: 'https://images.example.com/c.jpg', license: 'by-nc', license_version: '4.0' },
          ],
        },
      });
    }) as unknown as typeof fetch;
    const items = await searchOpenverseImages('city', { fetchImpl, commercialOnly: true });
    expect(urls[0]).toContain('license_type=commercial');
    expect(items.map((i) => i.id)).toEqual(['ovi-a', 'ovi-c']);
    expect(items[0].licence).toBe('licence unknown');
    expect(items[1].licence).toContain('NC');
  });

  test('Pexels: key sent as Authorization, mid-width file chosen, licence label fixed', async () => {
    await withEnv({ PEXELS_API_KEY: 'pexels-key' }, async () => {
      let auth = '';
      const fetchImpl = (async (_url: string, init: { headers: Record<string, string> }) => {
        auth = init.headers.Authorization;
        return fakeResponse({
          json: {
            videos: [{
              id: 9, url: 'https://www.pexels.com/video/9', user: { name: 'Pat' },
              video_files: [
                { link: 'https://videos.pexels.com/small.mp4', width: 360 },
                { link: 'https://videos.pexels.com/mid.mp4', width: 1280 },
              ],
            }],
          },
        });
      }) as unknown as typeof fetch;
      const items = await searchPexelsVideos('city', { fetchImpl });
      expect(auth).toBe('pexels-key');
      expect(items[0].mediaUrl).toBe('https://videos.pexels.com/mid.mp4');
      expect(items[0].licence).toBe('licence unknown'); // batch89, as above
    });
  });
});

describe('batch32 stockMedia path safety + on-disk sniff', () => {
  test('creatorId traversal fails closed; basename traversal refused (batch43)', () => {
    expect(resolveMediaPath('../etc', '/api/creators/../etc/media/x.png')).toBeNull();
    expect(resolveMediaPath('a/b', '/api/creators/a/b/media/x.png')).toBeNull();
    expect(localAssetFileExists('..', '/api/creators/../media/x.png')).toBe(false);
    const resolved = resolveMediaPath(creatorId, `/api/creators/${creatorId}/media/../../secret.png`);
    expect(resolved).toBeNull();
    expect(resolveMediaPath(creatorId, 'data:image/png;base64,AAAA')).toBeNull();
    expect(resolveMediaPath(creatorId, '/../../etc/passwd')).toBeNull();
    // images/ prefix (batch 9) still resolves.
    expect(resolveMediaPath(creatorId, `/api/creators/${creatorId}/images/pic.jpg`))
      .toBe(path.resolve(process.cwd(), 'data', 'creators', creatorId, 'images', 'pic.jpg'));
  });

  test('verifyAssetOnDisk: missing/empty/wrong-kind fail, PNG and GIF pass (batch43)', () => {
    expect(verifyAssetOnDisk(path.join(tmp, 'nope.png'), 'image').reason).toBe('missing');
    const empty = path.join(tmp, 'empty.png');
    fs.writeFileSync(empty, Buffer.alloc(0));
    expect(verifyAssetOnDisk(empty, 'image').reason).toBe('size_0');
    const png = path.join(tmp, 'ok.png');
    fs.writeFileSync(png, PNG);
    expect(verifyAssetOnDisk(png, 'image').ok).toBe(true);
    expect(verifyAssetOnDisk(png, 'video').ok).toBe(false); // sniff is kind-strict
    const gif = path.join(tmp, 'anim.gif');
    fs.writeFileSync(gif, Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(1024, 1), Buffer.from([0x3b])]));
    // Batch43: GIF is a real image brand, verified honestly.
    expect(verifyAssetOnDisk(gif, 'image').ok).toBe(true);
  });

  test('buildVerifiedSceneRecord carries licence/author/page through verbatim', () => {
    const record = buildVerifiedSceneRecord({
      sceneIndex: 2,
      asset: {
        id: 'a1', title: 't', kind: 'stock_fallback', origin: 'licensed_stock',
        source: 's', creatorCredit: 'Ann', licence: 'CC-BY-NC 4.0',
        commercialAllowed: false, addedAt: new Date().toISOString(),
        mediaUrl: '/api/creators/x/media/a1.mp4', mediaKind: 'video',
        sourcePageUrl: 'https://example.com/p', tags: [],
      },
      verification: { ok: true, bytes: 123, kind: 'video', reason: 'ok', checkedAt: 'now', decodeChecked: true },
    });
    expect(record.licence).toBe('CC-BY-NC 4.0');
    expect(record.author).toBe('Ann');
    expect(record.pageUrl).toBe('https://example.com/p');
    // Batch 89: recomputed from disk; caller claim never self-verifies.
    expect(record.bytes).toBe(0);
    expect(record.verifiedAt).toBe('');
  });
});

describe('batch32 downloadAndCacheStockAsset precedence + licence honesty', () => {
  test('HTTP error judged before body read (pre-batch31 precedence restored)', async () => {
    let bodyRead = false;
    const fetchImpl = (async () => fakeResponse({
      status: 500,
      headers: { 'content-type': 'text/html', 'content-length': String(99 * 1024 * 1024) },
      body: PNG,
      onArrayBuffer: () => { bodyRead = true; },
    })) as unknown as typeof fetch;
    await expect(downloadAndCacheStockAsset({
      creatorId, candidate: candidate(), sceneNumber: 1, fetchImpl,
    })).rejects.toThrow('download returned HTTP 500');
    expect(bodyRead).toBe(false);
  });

  test('unsafe candidate URL and unsafe creatorId never reach fetch', async () => {
    let fetches = 0;
    const fetchImpl = (async () => { fetches += 1; return fakeResponse({ body: PNG }); }) as unknown as typeof fetch;
    await expect(downloadAndCacheStockAsset({
      creatorId, candidate: candidate({ mediaUrl: 'http://127.0.0.1/x.png' }), sceneNumber: 1, fetchImpl,
    })).rejects.toThrow('Blocked unsafe media URL');
    await expect(downloadAndCacheStockAsset({
      creatorId: '../escape', candidate: candidate(), sceneNumber: 1, fetchImpl,
    })).rejects.toThrow('Blocked unsafe creator id');
    expect(fetches).toBe(0);
  });

  test('unsafe redirect, HTML content-type, tiny body, sniff mismatch all reject; mismatch deletes file', async () => {
    const cases: Array<{ fetchImpl: typeof fetch; message: string }> = [
      {
        fetchImpl: (async () => fakeResponse({
          url: 'http://127.0.0.1/evil.png', headers: { 'content-type': 'image/png' }, body: PNG,
        })) as unknown as typeof fetch,
        message: 'Blocked unsafe redirect target',
      },
      {
        fetchImpl: (async () => fakeResponse({
          headers: { 'content-type': 'text/html' }, body: PNG,
        })) as unknown as typeof fetch,
        message: 'Unexpected Content-Type',
      },
      {
        fetchImpl: (async () => fakeResponse({
          headers: { 'content-type': 'image/png' }, body: PNG.subarray(0, 100),
        })) as unknown as typeof fetch,
        message: 'empty or truncated',
      },
      {
        // Declared image, bytes are not any sniffed image kind.
        fetchImpl: (async () => fakeResponse({
          headers: { 'content-type': 'image/png' }, body: Buffer.alloc(2048, 9),
        })) as unknown as typeof fetch,
        message: 'failed on-disk verification',
      },
    ];
    for (const c of cases) {
      await expect(downloadAndCacheStockAsset({
        creatorId, candidate: candidate(), sceneNumber: 3, fetchImpl: c.fetchImpl,
      })).rejects.toThrow(c.message);
    }
    const leftovers = fs.existsSync(mediaDir) ? fs.readdirSync(mediaDir) : [];
    expect(leftovers).toEqual([]);
  });

  test('unknown and NC licences record commercialAllowed=false; origin and disclosures honest', async () => {
    for (const licence of ['', 'CC-BY-NC 4.0', 'licence unknown']) {
      const disclosures: string[] = [];
      const fetchImpl = (async () => fakeResponse({
        headers: { 'content-type': 'image/png' }, body: PNG,
      })) as unknown as typeof fetch;
      const asset = await downloadAndCacheStockAsset({
        creatorId,
        candidate: candidate({ licence, provider: 'Imgflip Meme' }),
        sceneNumber: 4,
        origin: 'third_party_reference',
        fetchImpl,
        onDisclosure: (n) => disclosures.push(n),
      });
      expect(asset.commercialAllowed).toBe(false);
      expect(asset.licence).toBe(licence || 'licence unknown');
      expect(asset.origin).toBe('third_party_reference');
      expect(disclosures.join(' ')).toContain('unpinned transport');
      expect(disclosures.join(' ')).toContain('NOT probe-verified');
      fs.rmSync(path.join(mediaDir, path.basename(asset.mediaUrl!)), { force: true });
    }
  });

  test('pinned HTTP failure and probe-block emit no DNS-pinned success disclosure', async () => {
    const resolver = async () => [{ address: '93.184.216.34', family: 4 as const, ttlSec: 120 }];
    const disclosures: string[] = [];
    await expect(downloadAndCacheStockAsset({
      creatorId, candidate: candidate(), sceneNumber: 5, mode: 'agency',
      pinnedResolver: resolver,
      pinnedConnector: async (req) => ({
        status: 500, headers: { 'content-type': 'image/png' }, body: PNG,
        connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername,
      }),
      onDisclosure: (n) => disclosures.push(n),
    })).rejects.toThrow('download returned HTTP 500');
    expect(disclosures.join(' ')).not.toContain('DNS-pinned');

    const blockedRunner: FfprobeRunner = async () => ({ stdout: '', exitCode: 1, stderr: 'Invalid data' });
    await expect(downloadAndCacheStockAsset({
      creatorId, candidate: candidate(), sceneNumber: 6, mode: 'agency',
      pinnedResolver: resolver,
      pinnedConnector: async (req) => ({
        status: 200, headers: { 'content-type': 'image/png' }, body: PNG,
        connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername,
      }),
      probeRunner: blockedRunner,
      onDisclosure: (n) => disclosures.push(n),
    })).rejects.toThrow('ffprobe gate');
    expect(disclosures.join(' ')).not.toContain('DNS-pinned');
    const leftovers = fs.existsSync(mediaDir) ? fs.readdirSync(mediaDir) : [];
    expect(leftovers).toEqual([]);
  });
});
