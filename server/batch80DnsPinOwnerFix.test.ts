// Batch 80 owner fix 2 (batch79 hunt #2): dnsPin non-global IPv6,
// plan-display screening, forged-clock fail-closed. Injected
// resolver/connector only; fake numbers; zero network/quota.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  fetchPinnedHttps, ipv6PinBlockReason, planPinnedFetch,
  planPinnedRedirectChain, type DnsResolver, type PinnedConnector,
} from './dnsPin';

const BEN = '৯৮৭৬৫৪৩২১০১'; // Bengali-digit phone-shaped run
const PHONE = '9876543210';
const TOK = 'SECRET123';
const publicV4: DnsResolver = async () => [
  { address: '93.184.216.34', family: 4, ttlSec: 60 },
];
const clean = (v: unknown): void => {
  const text = JSON.stringify(v) ?? '';
  expect(text).not.toContain(PHONE);
  expect(text).not.toContain(BEN);
  expect(text).not.toContain(TOK);
  expect(/guaranteed/i.test(text)).toBe(false);
};

describe('batch80 dnsPin IPv6 non-global ranges', () => {
  test('site-local/ORCHID/benchmark/doc/SRv6/outside-2000::/3 block', () => {
    for (const ip of [
      'fec0::1', 'feff::1', 'fec1:db8::1', // fec0::/10 site-local
      '2001::1', // Teredo 2001::/32
      '2001:2::1', '2001:2:0:1::1', // benchmarking 2001:2::/48
      '2001:10::1', '2001:1f::1', // ORCHID 2001:10::/28
      '2001:20::1', '2001:2f::1', // ORCHIDv2 2001:20::/28
      '2001:30::1', '2001:3::1', '2001:4:112::1', '2001:5::1',
      '2001:1::1', '2001:db8::1', '2002::1',
      '3fff::1', '3fff:0fff::1', // documentation 3fff::/20
      '5f00::1', '64:ff9b:1::1', '100::1',
      '2620:4f:8000::1',
      '4000::1', '6000::1', '8000::1', 'a000::1', 'c000::1', 'e000::1',
    ]) {
      expect(ipv6PinBlockReason(ip)).not.toBeNull();
    }
    expect(ipv6PinBlockReason('fec0::1')).toContain('site-local');
    expect(ipv6PinBlockReason('2001:20::1')).toContain('ORCHID');
    expect(ipv6PinBlockReason('2001:2::1')).toContain('benchmarking');
    expect(ipv6PinBlockReason('3fff::1')).toContain('documentation');
  });
  test('global unicast still passes, incl. 2001 allocations past /23', () => {
    for (const ip of [
      '2606:2800:220:1:248:1893:25c8:1946',
      '2001:4860:4860::8888', '2001:200::1', '2001:db9::1',
      '3fff:1000::1', '2400::1', '2a00::1',
    ]) {
      expect(ipv6PinBlockReason(ip)).toBeNull();
    }
  });
  test('non-global answer fails the whole plan closed, mixed too', async () => {
    for (const address of ['fec0::1', '2001:20::1', '2001:2::1', '3fff::1']) {
      const plan = await planPinnedFetch({
        url: 'https://cdn.example.com/x.mp4',
        resolver: async () => [{ address, family: 6, ttlSec: 60 }],
      });
      expect(plan.planReady).toBe(false);
      expect(plan.pinnedAddress).toBeNull();
    }
    const mixed = await planPinnedFetch({
      url: 'https://cdn.example.com/x.mp4',
      resolver: async () => [
        { address: '2606:2800::1', family: 6, ttlSec: 60 },
        { address: 'fec0::1', family: 6, ttlSec: 60 },
      ],
    });
    expect(mixed.planReady).toBe(false);
    expect(mixed.validatedAddresses).toEqual([]);
  });
});

describe('batch80 dnsPin plan display screening', () => {
  test('?key=/auth=/sig= secrets and guarantee-phone never echo; plan still ready', async () => {
    const plan = await planPinnedFetch({
      url: `https://cdn.example.com/clips/guaranteed-${BEN}.mp4?key=${TOK}&auth=${TOK}&sig=${TOK}&n=guaranteed${BEN}&q=city`,
      resolver: publicV4,
    });
    expect(plan.planReady).toBe(true);
    expect(plan.url).toContain('key=redacted');
    expect(plan.url).toContain('q=city');
    expect(plan.url).toContain('.mp4');
    clean(plan);
  });
  test('clean URL/host display byte-identical; credentials/fragment dropped', async () => {
    const plan = await planPinnedFetch({
      url: 'https://cdn.example.com/clips/a.mp4?x=1&y=a%20b',
      resolver: publicV4,
    });
    expect(plan.url).toBe('https://cdn.example.com/clips/a.mp4?x=1&y=a%20b');
    expect(plan.hostname).toBe('cdn.example.com');
    expect(plan.hostHeader).toBe('cdn.example.com');
    expect(plan.sniServername).toBe('cdn.example.com');
    const cred = await planPinnedFetch({
      url: `https://user:${TOK}@cdn.example.com/a.mp4#${TOK}`,
      resolver: publicV4,
    });
    expect(cred.planReady).toBe(false); // credentials block, as before
    clean(cred);
  });
  test('sensitive host withheld in display (hashed), spelled phone path too', async () => {
    const plan = await planPinnedFetch({
      url: `https://guaranteed${PHONE}.example.com/nine-eight-seven-six-five-four-three-two-one-zero/a.mp4`,
      resolver: publicV4,
    });
    expect(plan.planReady).toBe(true);
    expect(plan.hostname).toContain('withheld-host#');
    expect(plan.hostHeader).toContain('withheld-host#');
    expect(plan.sniServername).toContain('withheld-host#');
    clean(plan);
    expect(JSON.stringify(plan)).not.toContain('nine-eight');
  });
  test('resolver/connector error text withheld; known codes kept', async () => {
    const err = await planPinnedFetch({
      url: 'https://cdn.example.com/x',
      resolver: async () => { throw new Error(`guaranteed call ${BEN} key=${TOK}`); },
    });
    expect(err.planReady).toBe(false);
    expect(err.blocks.join(' ')).toContain('withheld');
    clean(err);
    const nx = await planPinnedFetch({
      url: 'https://cdn.example.com/x',
      resolver: async () => { throw new Error('getaddrinfo ENOTFOUND cdn.example.com'); },
    });
    expect(nx.blocks.join(' ')).toContain('ENOTFOUND');
    const malformed = await planPinnedFetch({
      url: 'https://cdn.example.com/x',
      resolver: async () => [{ address: `guaranteed${BEN}`, family: 6, ttlSec: 60 }],
    });
    expect(malformed.planReady).toBe(false);
    clean(malformed);
  });
  test('getter input/answer fails closed without throwing or echo', async () => {
    const bad: Record<string, unknown> = {};
    Object.defineProperty(bad, 'url', {
      get() { throw new Error(`boom ${PHONE}`); },
    });
    const plan = await planPinnedFetch(bad as never);
    expect(plan.planReady).toBe(false);
    clean(plan);
    const answer: Record<string, unknown> = { family: 4 };
    Object.defineProperty(answer, 'address', {
      get() { throw new Error(`boom ${PHONE}`); },
    });
    const plan2 = await planPinnedFetch({
      url: 'https://cdn.example.com/x',
      resolver: async () => [answer] as never,
    });
    expect(plan2.planReady).toBe(false);
    clean(plan2);
  });
});

describe('batch80 dnsPin clock', () => {
  test('2999/future nowISO: not ready, no pin, resolver never called', async () => {
    let called = false;
    const spy: DnsResolver = async () => {
      called = true;
      return [{ address: '93.184.216.34', family: 4, ttlSec: 60 }];
    };
    for (const nowISO of [
      '2999-01-01T00:00:00Z',
      new Date(Date.now() + 60 * 60_000).toISOString(),
    ]) {
      const plan = await planPinnedFetch({
        url: 'https://cdn.example.com/x.mp4', resolver: spy, nowISO,
      });
      expect(plan.planReady).toBe(false);
      expect(plan.pinnedAddress).toBeNull();
      expect(plan.pinExpiresAtISO).toBeNull();
      expect(plan.resolvedAtISO.startsWith('2999')).toBe(false);
      expect(plan.blocks.join(' ')).toContain('future');
    }
    expect(called).toBe(false);
  });
  test('small skew and past test clocks honoured disclosed; invalid falls back disclosed', async () => {
    const skew = await planPinnedFetch({
      url: 'https://cdn.example.com/x.mp4', resolver: publicV4,
      nowISO: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(skew.planReady).toBe(true);
    const past = await planPinnedFetch({
      url: 'https://cdn.example.com/x.mp4', resolver: publicV4,
      nowISO: '2026-12-14T00:00:00.000Z',
    });
    expect(past.planReady).toBe(true);
    expect(past.pinExpiresAtISO).toBe('2026-12-14T00:01:00.000Z');
    expect(past.warnings.join(' ')).toContain('past');
    const invalid = await planPinnedFetch({
      url: 'https://cdn.example.com/x.mp4', resolver: publicV4,
      nowISO: 'not-a-date',
    });
    expect(invalid.planReady).toBe(true);
    expect(invalid.warnings.join(' ')).toContain('fell back');
  });
  test('fetch with 2999/throwing clock connects nothing', async () => {
    let connected = false;
    const connector: PinnedConnector = async (req) => {
      connected = true;
      return {
        status: 200, headers: {}, body: new TextEncoder().encode('x'),
        connectedAddress: req.pinnedAddress,
        tlsServernameUsed: req.sniServername,
      };
    };
    const future = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: publicV4, connector,
      nowFn: () => new Date('2999-01-01T00:00:00Z'),
    });
    expect(future.ok).toBe(false);
    expect(future.fetchReady).toBe(false);
    expect(future.body).toBeNull();
    const throwing = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: publicV4, connector,
      nowFn: () => { throw new Error(`boom ${PHONE}`); },
    });
    expect(throwing.ok).toBe(false);
    clean(throwing);
    expect(connected).toBe(false);
  });
});

describe('batch80 dnsPin fetch display + functional host', () => {
  test('sensitive host still fetches pinned with real SNI; result display clean', async () => {
    const seen: string[] = [];
    const connector: PinnedConnector = async (req) => {
      seen.push(`${req.hostHeader}|${req.sniServername}|${req.path}`);
      return {
        status: 200, headers: { 'content-type': 'video/mp4' },
        body: new TextEncoder().encode('media'),
        connectedAddress: req.pinnedAddress,
        tlsServernameUsed: req.sniServername,
      };
    };
    const host = `guaranteed${PHONE}.example.com`;
    const r = await fetchPinnedHttps({
      url: `https://${host}/a.mp4?key=${TOK}`,
      resolver: publicV4, connector,
    });
    expect(r.ok).toBe(true);
    expect(r.fetchReady).toBe(true);
    // Functional identity is the real host/path internally...
    expect(seen[0]).toContain(host);
    expect(seen[0]).toContain(`key=${TOK}`);
    // ...but nothing recorded/displayed echoes it.
    expect(r.finalUrl).toContain('key=redacted');
    clean({ ...r, body: undefined });
  });
  test('connector throw + lying attestation text withheld', async () => {
    const boom: PinnedConnector = async () => {
      throw new Error(`guaranteed ${BEN} Bearer ${TOK}`);
    };
    const r = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: publicV4, connector: boom,
    });
    expect(r.ok).toBe(false);
    clean(r);
    const lying: PinnedConnector = async () => ({
      status: 200, headers: {}, body: new TextEncoder().encode('evil'),
      connectedAddress: `guaranteed${PHONE}`,
      tlsServernameUsed: `guaranteed${PHONE}.example.com`,
    });
    const r2 = await fetchPinnedHttps({
      url: 'https://cdn.example.com/a.mp4', resolver: publicV4, connector: lying,
    });
    expect(r2.fetchReady).toBe(false);
    expect(r2.body).toBeNull();
    clean(r2);
  });
  test('redirect chain with secret URL: hops/blocks clean, loop host screened', async () => {
    const chain = await planPinnedRedirectChain({
      urls: [
        `https://cdn.example.com/a.mp4?key=${TOK}`,
        `https://cdn.example.com/a.mp4?key=${TOK}`,
      ],
      resolver: publicV4,
    });
    expect(chain.planReady).toBe(false);
    expect(chain.blocks.join(' ')).toContain('loop');
    clean(chain);
  });
});
