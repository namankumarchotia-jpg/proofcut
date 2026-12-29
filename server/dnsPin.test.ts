// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  expandIpv6, ipv4PinBlockReason, ipv6PinBlockReason,
  planPinnedFetch, planPinnedRedirectChain, type DnsResolver,
} from './dnsPin';

const resolver = (answers: Awaited<ReturnType<DnsResolver>>): DnsResolver => async () => answers;
const NOW = '2026-12-14T00:00:00.000Z';

describe('dnsPin (batch30 dry, injected resolver, zero network)', () => {
  test('public answers pin with Host/SNI plan; fetchReady stays false', async () => {
    const r = await planPinnedFetch({
      url: 'https://cdn.example.com/clip.mp4', nowISO: NOW,
      resolver: resolver([{ address: '93.184.216.34', family: 4, ttlSec: 120 }]),
    });
    expect(r.planReady).toBe(true); expect(r.fetchReady).toBe(false);
    expect(r.pinnedAddress).toBe('93.184.216.34');
    expect(r.hostHeader).toBe('cdn.example.com'); expect(r.sniServername).toBe('cdn.example.com');
    expect(r.pinTtlSec).toBe(120); expect(r.pinExpiresAtISO).toBe('2026-12-14T00:02:00.000Z');
    expect(r.disclosure).toContain('fetchReady stays FALSE');
  });
  test('mixed public+private answers fail closed, nothing pinned', async () => {
    const r = await planPinnedFetch({
      url: 'https://cdn.example.com/x.mp4', nowISO: NOW,
      resolver: resolver([
        { address: '93.184.216.34', family: 4, ttlSec: 60 },
        { address: '169.254.169.254', family: 4, ttlSec: 60 },
      ]),
    });
    expect(r.planReady).toBe(false); expect(r.pinnedAddress).toBeNull();
    expect(r.validatedAddresses).toEqual([]);
    expect(r.blocks.join(' ')).toContain('cloud-metadata');
  });
  test('private/reserved v4 ranges mirror the URL guard', () => {
    for (const ip of ['10.0.0.1', '172.16.0.1', '192.168.1.1', '127.0.0.1', '100.64.0.1',
      '224.0.0.1', '255.255.255.255', '0.1.2.3', '198.18.0.1', '192.0.2.1', '010.0.0.1', '999.1.1.1']) {
      expect(ipv4PinBlockReason(ip)).not.toBeNull();
    }
    expect(ipv4PinBlockReason('93.184.216.34')).toBeNull();
  });
  test('IPv6: loopback/ULA/link-local/mapped/NAT64 block, public passes', () => {
    for (const ip of ['::1', '::', 'fe80::1', 'fd00::1', 'ff02::1', '::ffff:127.0.0.1',
      '::ffff:93.184.216.34', '64:ff9b::a9fe:a9fe', '2001:db8::1', 'not-an-ip']) {
      expect(ipv6PinBlockReason(ip)).not.toBeNull();
    }
    expect(ipv6PinBlockReason('2606:2800:220:1:248:1893:25c8:1946')).toBeNull();
    expect(expandIpv6('::ffff:127.0.0.1')).toEqual([0, 0, 0, 0, 0, 0xffff, 0x7f00, 1]);
    expect(expandIpv6('1::2::3')).toBeNull();
  });
  test('resolver failure / empty / malformed / timeout fail closed', async () => {
    const boom: DnsResolver = async () => { throw new Error('NXDOMAIN'); };
    expect((await planPinnedFetch({ url: 'https://x.example.com/a', resolver: boom })).planReady).toBe(false);
    expect((await planPinnedFetch({ url: 'https://x.example.com/a', resolver: resolver([]) })).planReady).toBe(false);
    expect((await planPinnedFetch({ url: 'https://x.example.com/a', resolver: resolver([{ address: 'bogus', family: 4 }]) })).planReady).toBe(false);
    const hang: DnsResolver = () => new Promise(() => {});
    const r = await planPinnedFetch({ url: 'https://x.example.com/a', resolver: hang, timeoutMs: 20 });
    expect(r.planReady).toBe(false); expect(r.blocks.join(' ')).toContain('timed out');
  });
  test('URL text blocks before resolution; literal private IP blocks without resolver', async () => {
    let called = false;
    const spy: DnsResolver = async () => { called = true; return [{ address: '93.184.216.34', family: 4 }]; };
    expect((await planPinnedFetch({ url: 'http://cdn.example.com/x', resolver: spy })).planReady).toBe(false);
    expect((await planPinnedFetch({ url: 'https://foo.localhost/x', resolver: spy })).planReady).toBe(false);
    expect((await planPinnedFetch({ url: 'https://127.0.0.1/x', resolver: spy })).planReady).toBe(false);
    expect(called).toBe(false);
    const lit = await planPinnedFetch({ url: 'https://93.184.216.34/x.mp4', resolver: spy, nowISO: NOW });
    expect(lit.planReady).toBe(true); expect(called).toBe(false);
  });
  test('TTL cap + no-TTL disclosure (rebinding window named)', async () => {
    const capped = await planPinnedFetch({ url: 'https://cdn.example.com/x', nowISO: NOW,
      resolver: resolver([{ address: '93.184.216.34', family: 4, ttlSec: 86400 }]) });
    expect(capped.pinTtlSec).toBe(300);
    const noTtl = await planPinnedFetch({ url: 'https://cdn.example.com/x', nowISO: NOW,
      resolver: resolver([{ address: '93.184.216.34', family: 4 }]) });
    expect(noTtl.warnings.join(' ')).toContain('rebinding window');
  });
  test('redirect chain re-validates every hop; downgrade/loop/private hop block', async () => {
    const byHost: DnsResolver = async (h) => h === 'evil.example.com'
      ? [{ address: '10.0.0.5', family: 4, ttlSec: 60 }]
      : [{ address: '93.184.216.34', family: 4, ttlSec: 60 }];
    const ok = await planPinnedRedirectChain({ urls: ['https://a.example.com/x', 'https://b.example.com/y'], resolver: byHost, nowISO: NOW });
    expect(ok.planReady).toBe(true); expect(ok.fetchReady).toBe(false); expect(ok.hops.length).toBe(2);
    const priv = await planPinnedRedirectChain({ urls: ['https://a.example.com/x', 'https://evil.example.com/y'], resolver: byHost });
    expect(priv.planReady).toBe(false); expect(priv.blocks.join(' ')).toContain('hop 1');
    const down = await planPinnedRedirectChain({ urls: ['https://a.example.com/x', 'http://b.example.com/y'], resolver: byHost });
    expect(down.planReady).toBe(false);
    const loop = await planPinnedRedirectChain({ urls: ['https://a.example.com/x', 'https://a.example.com/x'], resolver: byHost });
    expect(loop.planReady).toBe(false);
  });
});
