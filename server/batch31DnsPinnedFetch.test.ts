// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  fetchPinnedHttps,
  type DnsResolver,
  type PinnedConnector,
} from './dnsPin';

const publicResolver: DnsResolver = async () => [
  { address: '93.184.216.34', family: 4, ttlSec: 120 },
];
const okConnector: PinnedConnector = async (req) => ({
  status: 200,
  headers: { 'content-type': 'video/mp4' },
  body: new TextEncoder().encode('media-bytes'),
  connectedAddress: req.pinnedAddress,
  tlsServernameUsed: req.sniServername,
});

describe('batch31 DNS pinned fetch (injected resolver/connector, zero network)', () => {
  test('connects pinned IP with Host/SNI hostname; fetchReady only on attestation', async () => {
    const seen: string[] = [];
    const connector: PinnedConnector = async (req) => {
      seen.push(`${req.pinnedAddress}|${req.hostHeader}|${req.sniServername}|${req.path}`);
      return okConnector(req);
    };
    const r = await fetchPinnedHttps({
      url: 'https://cdn.example.com/clips/a.mp4?x=1',
      resolver: publicResolver, connector,
    });
    expect(r.ok).toBe(true); expect(r.fetchReady).toBe(true);
    expect(seen).toEqual(['93.184.216.34|cdn.example.com|cdn.example.com|/clips/a.mp4?x=1']);
    expect(new TextDecoder().decode(r.body!)).toBe('media-bytes');
    expect(r.autoPublish).toBe(false);
  });

  test('connector that re-resolves / wrong SNI cannot mint fetchReady; body refused', async () => {
    const lying: PinnedConnector = async () => ({
      status: 200, headers: {}, body: new TextEncoder().encode('evil'),
      connectedAddress: '10.0.0.5', tlsServernameUsed: 'cdn.example.com',
    });
    const r = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: publicResolver, connector: lying,
    });
    expect(r.ok).toBe(false); expect(r.fetchReady).toBe(false); expect(r.body).toBeNull();
    expect(r.blocks.join(' ')).toContain('did not attest');
    const silent: PinnedConnector = async () => ({
      status: 200, headers: {}, body: new TextEncoder().encode('evil'),
    });
    const r2 = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: publicResolver, connector: silent,
    });
    expect(r2.fetchReady).toBe(false); expect(r2.body).toBeNull();
  });

  test('mixed public+private DNS answers fail closed before connect', async () => {
    let connected = false;
    const r = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4',
      resolver: async () => [
        { address: '93.184.216.34', family: 4, ttlSec: 60 },
        { address: '169.254.169.254', family: 4, ttlSec: 60 },
      ],
      connector: async (req) => { connected = true; return okConnector(req); },
    });
    expect(connected).toBe(false);
    expect(r.fetchReady).toBe(false); expect(r.body).toBeNull();
    expect(r.blocks.join(' ')).toContain('blocked before connect');
  });

  test('redirect hops re-plan: private hop and https downgrade block, loop blocks', async () => {
    const byHost: DnsResolver = async (host) => host === 'evil.example.com'
      ? [{ address: '192.168.1.10', family: 4, ttlSec: 60 }]
      : [{ address: '93.184.216.34', family: 4, ttlSec: 60 }];
    const redirectTo = (location: string): PinnedConnector => async (req) => ({
      status: 302, headers: { location }, body: new Uint8Array(0),
      connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername,
    });
    const priv = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: byHost,
      connector: redirectTo('https://evil.example.com/b.mp4'),
    });
    expect(priv.fetchReady).toBe(false); expect(priv.body).toBeNull();
    expect(priv.hops.length).toBe(2);
    const down = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: byHost,
      connector: redirectTo('http://cdn.example.com/b.mp4'),
    });
    expect(down.blocks.join(' ')).toContain('downgrades');
    const loop = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: byHost,
      connector: redirectTo('https://cdn.example.com/a.mp4'),
    });
    expect(loop.blocks.join(' ')).toContain('loop');
    // Relative redirect to a public path succeeds after re-plan.
    let calls = 0;
    const rel: PinnedConnector = async (req) => {
      calls++;
      if (calls === 1) return redirectTo('/b.mp4')(req);
      return okConnector(req);
    };
    const ok = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: byHost, connector: rel,
    });
    expect(ok.ok).toBe(true); expect(ok.finalUrl).toBe('https://cdn.example.com/b.mp4');
    expect(ok.hops.length).toBe(2);
  });

  test('expired pin re-plans instead of connecting stale; second expiry blocks', async () => {
    // Clock advances 10s per read: TTL 5s pin is expired by connect check.
    let tick = 0;
    const nowFn = () => new Date(Date.parse('2026-12-14T00:00:00Z') + (tick++) * 10_000);
    let resolves = 0;
    const r = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4',
      resolver: async () => { resolves++; return [{ address: '93.184.216.34', family: 4, ttlSec: 5 }]; },
      connector: okConnector, nowFn,
    });
    expect(resolves).toBe(2); // planned, expired, re-planned
    expect(r.ok).toBe(false);
    expect(r.blocks.join(' ')).toContain('stale pin');
  });

  test('body cap and connector timeout fail closed', async () => {
    const big: PinnedConnector = async (req) => ({
      status: 200, headers: {}, body: new Uint8Array(2048),
      connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername,
    });
    const capped = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: publicResolver, connector: big, maxBytes: 1024,
    });
    expect(capped.body).toBeNull(); expect(capped.blocks.join(' ')).toContain('cap');
    const hang: PinnedConnector = () => new Promise(() => {});
    const timed = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: publicResolver, connector: hang, timeoutMs: 20,
    });
    expect(timed.body).toBeNull(); expect(timed.blocks.join(' ')).toContain('timed out');
  });
});
