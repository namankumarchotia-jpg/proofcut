/**
 * 15 Dec 2026 sourcing fix: operator-proxy fake-IP egress fallback,
 * media-URL asset-ID screening, Wikimedia rung, ytsearch fallback.
 * Mock only: injected resolver/fetch/spawn, zero network/quota.
 */
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  operatorProxyConfigured,
  fakeIpPinBlock,
  proxyHopBlock,
  fetchViaOperatorProxy,
} from './proxyEgress';
import { fetchSearchApi } from './searchApiFetch';
import { fetchPinnedDownload } from './pinnedDownloadFetch';
import {
  KEYLESS_SEARCH_USER_AGENT,
  mediaUrlTextUnsafe,
  searchWikimediaImages,
  searchOpenverseImages,
} from './stockMedia';
import { searchYouTubeViaYtDlp } from './videoSourcing';
import type { DnsResolver } from './dnsPin';

const fakeIpResolver: DnsResolver = async () => [
  { address: '198.18.86.109', family: 4, ttlSec: 60 },
];
const privateResolver: DnsResolver = async () => [
  { address: '10.0.0.5', family: 4, ttlSec: 60 },
];
const proxyEnv = { HTTPS_PROXY: 'http://proxy.invalid:8080' } as NodeJS.ProcessEnv;

const jsonFetch = (payload: unknown, seen?: string[]): typeof fetch =>
  (async (url: string) => {
    seen?.push(String(url));
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

describe('proxyEgress eligibility', () => {
  test('proxy env detection, value never needed', () => {
    expect(operatorProxyConfigured(proxyEnv)).toBe(true);
    expect(operatorProxyConfigured({} as NodeJS.ProcessEnv)).toBe(false);
    expect(operatorProxyConfigured({ HTTPS_PROXY: '  ' } as NodeJS.ProcessEnv)).toBe(false);
  });
  test('only fake-IP blocks are eligible', () => {
    expect(fakeIpPinBlock([
      'hop 0 (api.openverse.org) blocked before connect: DNS answer 198.18.86.109 is in the benchmarking 198.18/15 — mixed/rebinding answers fail closed, no answer is usable',
    ])).toBe(true);
    expect(fakeIpPinBlock(['DNS answer 100.64.1.1 is in the CGNAT shared-address 100.64/10'])).toBe(true);
    expect(fakeIpPinBlock(['DNS answer 10.0.0.5 is in the private 10/8'])).toBe(false);
    expect(fakeIpPinBlock([
      'DNS answer 198.18.1.1 is in the benchmarking 198.18/15',
      'DNS answer 127.0.0.1 is in the loopback 127/8',
    ])).toBe(false);
    expect(fakeIpPinBlock([])).toBe(false);
  });
  test('hop validation blocks local/private/http', () => {
    expect(proxyHopBlock('https://api.openverse.org/v1/images/')).toBeNull();
    expect(proxyHopBlock('http://api.openverse.org/')).not.toBeNull();
    expect(proxyHopBlock('https://localhost/x')).not.toBeNull();
    expect(proxyHopBlock('https://10.0.0.5/x')).not.toBeNull();
    expect(proxyHopBlock('https://user:pass@example.com/x')).not.toBeNull();
  });
  test('cross-host redirect strips credential headers latched', async () => {
    const seenHeaders: Array<Record<string, string>> = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seenHeaders.push({ ...(init?.headers as Record<string, string>) });
      if (String(url).includes('a.example.com')) {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://b.example.com/final?key=SECRET&q=money' },
        });
      }
      return new Response('ok', { status: 200 });
    }) as typeof fetch;
    const r = await fetchViaOperatorProxy({
      url: 'https://a.example.com/start',
      label: 'Test',
      headers: { Authorization: 'Bearer SECRET', 'User-Agent': 'x' },
      timeoutMs: 5_000,
      maxBytes: 1024,
      fetchImpl,
    });
    expect(r.status).toBe(200);
    expect(r.finalHost).toBe('b.example.com');
    expect(seenHeaders[1].Authorization).toBeUndefined();
    expect(r.disclosure).toContain('fetchReady false');
  });
});

describe('search/download proxy fallback', () => {
  test('fake-IP block + proxy env -> proxy_unpinned, fetchReady false', async () => {
    const seen: string[] = [];
    const r = await fetchSearchApi('https://api.openverse.org/v1/images/?q=money', {
      label: 'Openverse Image',
      timeoutMs: 5_000,
      pinnedResolver: fakeIpResolver,
      proxyEnv,
      proxyFetchImpl: jsonFetch({ results: [] }, seen),
    });
    expect(r.ok).toBe(true);
    expect(r.transport).toBe('proxy_unpinned');
    expect(r.fetchReady).toBe(false);
    expect(seen.length).toBe(1);
  });
  test('private answer never falls back', async () => {
    let proxyCalled = false;
    await expect(fetchSearchApi('https://api.openverse.org/v1/images/?q=money', {
      label: 'Openverse Image',
      timeoutMs: 5_000,
      pinnedResolver: privateResolver,
      proxyEnv,
      proxyFetchImpl: (async () => { proxyCalled = true; return new Response('{}'); }) as typeof fetch,
    })).rejects.toThrow(/DNS-pinned transport/);
    expect(proxyCalled).toBe(false);
  });
  test('fake-IP block without proxy env still blocks', async () => {
    await expect(fetchSearchApi('https://api.openverse.org/v1/images/?q=money', {
      label: 'Openverse Image',
      timeoutMs: 5_000,
      pinnedResolver: fakeIpResolver,
      proxyEnv: {} as NodeJS.ProcessEnv,
      proxyFetchImpl: jsonFetch({ results: [] }),
    })).rejects.toThrow(/DNS-pinned transport/);
  });
  test('download fallback returns bytes, fetchReady false', async () => {
    const r = await fetchPinnedDownload('https://live.staticflickr.com/1/2_b.jpg', {
      label: 'Openverse Image download',
      timeoutMs: 5_000,
      maxBytes: 1024,
      pinnedResolver: fakeIpResolver,
      proxyEnv,
      proxyFetchImpl: (async () =>
        new Response(new Uint8Array([1, 2, 3]), { status: 200 })) as typeof fetch,
    });
    expect(r.ok).toBe(true);
    expect(r.transport).toBe('proxy_unpinned');
    expect(r.fetchReady).toBe(false);
    expect(r.body.byteLength).toBe(3);
  });
});

describe('media URL asset-ID screening', () => {
  test('CDN asset IDs pass, pure-digit phone tokens block', () => {
    expect(mediaUrlTextUnsafe(
      'https://live.staticflickr.com/5195/5857581720_6882e1f38c_b.jpg')).toBe(false);
    // Pure-digit path segments stay phone-screened; the page URL
    // falls back to the media URL and the candidate still survives.
    expect(mediaUrlTextUnsafe(
      'https://www.flickr.com/photos/126278138@N03/17123251389')).toBe(true);
    expect(mediaUrlTextUnsafe('https://example.com/9876543210')).toBe(true);
    expect(mediaUrlTextUnsafe('https://example.com/x.jpg?key=123456789')).toBe(true);
    expect(mediaUrlTextUnsafe('https://example.com/guaranteed-cleared.jpg')).toBe(true);
  });
  test('Openverse flickr hits survive screening with licence verbatim', async () => {
    const payload = {
      results: [{
        id: 'abc',
        title: 'Coins in Piggy Bank',
        url: 'https://live.staticflickr.com/2730/5857022761_3723cd08c9_b.jpg',
        foreign_landing_url: 'https://www.flickr.com/photos/12345678@N00/5857022761',
        creator: 'Someone',
        license: 'by',
        license_version: '2.0',
        tags: [{ name: 'money' }],
      }],
    };
    const items = await searchOpenverseImages('money', {
      fetchImpl: jsonFetch(payload),
    });
    expect(items.length).toBe(1);
    expect(items[0].provider).toBe('Openverse Image');
    expect(items[0].licence).toContain('CC-BY');
  });
});

describe('Wikimedia rung', () => {
  test('per-file licence verbatim, utm stripped, svg excluded', async () => {
    const payload = {
      query: {
        pages: {
          1: {
            pageid: 11,
            title: 'File:Money box.jpg',
            imageinfo: [{
              mime: 'image/jpeg',
              thumburl: 'https://upload.wikimedia.org/wikipedia/commons/6/6f/Money_box.jpg?utm_source=commons',
              descriptionurl: 'https://commons.wikimedia.org/wiki/File:Money_box.jpg',
              extmetadata: {
                LicenseShortName: { value: 'CC BY-SA 4.0' },
                Artist: { value: '<a href="#">Jane Doe</a>' },
              },
            }],
          },
          2: {
            pageid: 12,
            title: 'File:Icon.svg',
            imageinfo: [{
              mime: 'image/svg+xml',
              url: 'https://upload.wikimedia.org/icon.svg',
              extmetadata: {},
            }],
          },
        },
      },
    };
    const items = await searchWikimediaImages('money box', {
      fetchImpl: jsonFetch(payload),
    });
    expect(items.length).toBe(1);
    expect(items[0].provider).toBe('Wikimedia Image');
    expect(items[0].licence).toBe('CC BY-SA 4.0');
    expect(items[0].creatorCredit).toBe('Jane Doe');
    expect(items[0].mediaUrl).not.toContain('utm_');
  });
});

describe('Wikimedia zero reasons (21 Dec smoke fix)', () => {
  test('HTTP 200 API error (maxlag) is named, not a silent empty pool', async () => {
    const notes: string[] = [];
    const items = await searchWikimediaImages('inflation money', {
      fetchImpl: jsonFetch({
        error: { code: 'maxlag', info: 'Waiting for lagged servers' },
      }),
      onNote: (n) => notes.push(n),
    });
    expect(items).toEqual([]);
    expect(notes.join(' ')).toContain('API error maxlag');
  });

  test('raw pages all screened out is disclosed with counts', async () => {
    const notes: string[] = [];
    const items = await searchWikimediaImages('money', {
      fetchImpl: jsonFetch({
        query: { pages: { 1: {
          pageid: 1, title: 'File:Icon.svg',
          imageinfo: [{ mime: 'image/svg+xml', url: 'https://upload.wikimedia.org/i.svg', extmetadata: {} }],
        } } },
      }),
      onNote: (n) => notes.push(n),
    });
    expect(items).toEqual([]);
    expect(notes.join(' ')).toContain('1 raw page(s)');
    expect(notes.join(' ')).toContain('screened out');
  });

  test('descriptive keyless UA + 20-raw page on the wire', async () => {
    const seen: Array<{ url: string; ua: string }> = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seen.push({
        url: String(url),
        ua: String((init?.headers as Record<string, string>)?.['User-Agent'] ?? ''),
      });
      return new Response(JSON.stringify({ query: { pages: {} } }), {
        status: 200, headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;
    await searchWikimediaImages('piggy bank', { fetchImpl });
    expect(seen[0].ua).toBe(KEYLESS_SEARCH_USER_AGENT);
    expect(seen[0].ua).toContain('ProofCut');
    expect(seen[0].url).toContain('gsrlimit=20');
  });
});

describe('ytsearch fallback', () => {
  test('parses id/channel/title, screened', async () => {
    const spawnImpl = async (command: string, args: string[]) => {
      if (args.includes('--version')) {
        return { code: 0, stdout: '2026.12.12\n', stderr: '' };
      }
      expect(args[args.length - 1]).toStartWith('ytsearch5:');
      return {
        code: 0,
        stdout: 'abcDEF12345\tMoney Channel\tIndex Funds Explained\nbad id!\tX\tY\n',
        stderr: '',
      };
    };
    const { candidates, note } = await searchYouTubeViaYtDlp({
      query: 'index funds',
      maxResults: 5,
      spawnImpl: spawnImpl as never,
    });
    expect(candidates.length).toBe(1);
    expect(candidates[0].videoId).toBe('abcDEF12345');
    expect(candidates[0].url).toBe('https://www.youtube.com/watch?v=abcDEF12345');
    expect(note).toContain('ytsearch fallback');
  });
});
