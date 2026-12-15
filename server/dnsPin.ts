/**
 * Batch 30 piece C — DNS resolve-and-pin plan (dry build).
 *
 * auditRemoteMediaUrl (batch 28) checks URL text only and honestly
 * returns fetchReady:false forever: a hostname check never proves
 * where a fetch lands. This module builds the missing server step as
 * a pure plan: resolve via an INJECTED resolver, validate EVERY
 * answer against the private/reserved ranges (same ranges as
 * audioProcessing.isSafeRemoteMediaUrl / batch28 ipv4BlockReason,
 * plus documentation/NAT64/Teredo ranges named below), and pin one
 * validated address with the Host/SNI identity the live fetch must
 * use. Mixed public+private answers fail CLOSED (rebinding shape).
 * Redirects are re-audited and re-resolved hop by hop.
 *
 * Honest limit: this returns a PLAN. `fetchReady` stays false until
 * the live fetch path actually connects to the pinned address with
 * certificate validation against the hostname (not the IP) and no
 * re-resolution at connect time. Tests inject resolvers — zero live
 * network, zero quota. Licence is untouched; approval gate applies.
 */
import { promises as dnsPromises } from 'dns';

export const DNS_PIN_VERSION = 'dns-pin-v1-2026-12-14-batch30';
export const DNS_MAX_ANSWERS = 32;
export const DNS_MAX_REDIRECTS = 5;
export const DNS_DEFAULT_TIMEOUT_MS = 5_000;
/** Pin lifetime cap (planning default): never trust a pin longer than this. */
export const DNS_MAX_PIN_TTL_SEC = 300;
/** Batch 80: supplied clocks further than this into the future are forged. */
export const DNS_CLOCK_SKEW_MS = 5 * 60_000;

/*
 * Batch 80 owner fix (batch79 hunt #2): plan display echoed the
 * full URL (query-string API keys, guarantee/phone text in path
 * or host), resolver/connector error text echoed into blocks, a
 * year-2999 nowISO minted a 2999 pin, and non-global IPv6 ranges
 * (fec0::/10 site-local, ORCHID, benchmarking, documentation,
 * SRv6, anything outside global-unicast 2000::/3) were allowed.
 * Display fields are now screened/hashed (the functional fetch
 * still uses the real host/path internally and never records
 * them), error detail is withheld behind a hash, future-forged
 * clocks fail closed with no pin minted, and only global-unicast
 * IPv6 outside the IANA special-purpose ranges can pin.
 */
const INVISIBLE80 = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/g;
const DIGIT_BASES80 = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits80 = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES80) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const hash80 = (text: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
};
/** Guarantee/clearance/phone (any digit script, spelled)/email/secret text. */
const sensitiveDisplay80 = (t: string): boolean => {
  const folded = foldDigits80(t);
  // Valid IPv4 dotted-quads are transport detail, not phones.
  const scan = folded.replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g,
    (m) => m.split('.').every((o) => Number(o) <= 255) ? '0' : m);
  return /guarante\w*|guar[a4]nte\w*/i.test(t)
    || /\bclearance\b|rights[-\s]cleared|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared/i.test(t)
    || /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i.test(t)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    || (scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(?:key|api[_-]?key|token|access[_-]?token|secret|password|auth|sig|signature|credential|session)\s*=/i.test(t)
    || /\bbearer\s+\S+/i.test(t);
};
/** Bounded screened block/warning text; sensitive -> withheld + hash. */
const screenDisplay80 = (t: string): string => {
  const stripped = t.slice(0, 4096).replace(INVISIBLE80, ' ').trim();
  if (!stripped || sensitiveDisplay80(stripped)) {
    return `detail withheld (sensitive text screened, #${hash80(t)})`;
  }
  return stripped.slice(0, 500);
};
/**
 * Batch 82: credential matching by NAME SHAPE — the single source
 * (batch81 searchApiFetch matching, moved to this lower layer so
 * dnsPin's own redirect strip, searchApiFetch and stockMedia all
 * share it; no circular import). A name is credential-shaped when
 * any [-_]-separated token (camelCase split too) is a credential
 * word, or the joined name ends in a credential compound. Legit
 * names survive (x-rapidapi-host, x-request-id, author, monkey);
 * x-goog-api-key, x-rapidapi-key, ocp-apim-subscription-key,
 * proxy-authorization, auth, sig, X-Amz-Credential strip.
 */
const CREDENTIAL_TOKENS82 = new Set([
  'auth', 'authorization', 'bearer', 'cookie', 'credential',
  'credentials', 'key', 'passwd', 'password', 'secret', 'session',
  'sig', 'signature', 'token',
]);
const CREDENTIAL_JOINED82 =
  /(apikey|authkey|accesskey|privatekey|secretkey|clientsecret|authtoken|accesstoken|refreshtoken|idtoken|sessionid|awsaccesskeyid|setcookie)$/;
export function credentialShapedName(name: string): boolean {
  if (typeof name !== 'string' || !name) return true; // fail closed
  const tokens = name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
    .split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.some((t) => CREDENTIAL_TOKENS82.has(t))
    || CREDENTIAL_JOINED82.test(tokens.join(''));
}
/** True when a header must not ride a cross-host redirect. */
export function isCredentialHeader(name: string, value?: unknown): boolean {
  return credentialShapedName(name)
    || (typeof value === 'string'
      && /^\s*(bearer|basic|digest)\s+\S/i.test(value));
}
/** True when a query/fragment param is credential-shaped. */
export function isSensitiveQueryParam(name: string): boolean {
  return credentialShapedName(name);
}
/** Copy of headers with every credential-shaped header removed. */
export function stripCredentialHeaders(
  headers: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    if (!isCredentialHeader(k, v)) out[k] = v;
  }
  return out;
}
/** Strip credential-shaped query + fragment params in place. */
export function stripSensitiveQueryParams(next: URL): number {
  let stripped = 0;
  for (const name of [...next.searchParams.keys()]) {
    if (isSensitiveQueryParam(name)) { next.searchParams.delete(name); stripped += 1; }
  }
  if (next.hash.includes('=')) {
    const frag = new URLSearchParams(next.hash.slice(1));
    let changed = false;
    for (const name of [...frag.keys()]) {
      if (isSensitiveQueryParam(name)) { frag.delete(name); changed = true; stripped += 1; }
    }
    if (changed) {
      const rest = frag.toString();
      next.hash = rest ? `#${rest}` : '';
    }
  }
  return stripped;
}
const SENSITIVE_PARAM80 =
  /(key|token|secret|password|passwd|auth|sig|signature|credential|session|cookie)/i;
/**
 * Display form of a URL: credentials/fragment dropped, sensitive
 * query names/values redacted, guarantee/phone path segments and
 * host withheld behind a hash. Never used to fetch.
 */
const displayUrl80 = (raw: string, bound: boolean): string => {
  let parsed: URL;
  try { parsed = new URL(raw); } catch { return `withheld-url#${hash80(String(raw))}`; }
  parsed.username = ''; parsed.password = ''; parsed.hash = '';
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  const hostIsIp = /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':');
  if (!hostIsIp && sensitiveDisplay80(host)) {
    parsed.hostname = 'withheld-host.invalid';
    parsed.hash = `withheld-${hash80(host)}`;
  }
  const segments = parsed.pathname.split('/').map((seg) => {
    let decoded = seg;
    try { decoded = decodeURIComponent(seg); } catch { /* keep raw */ }
    if (!sensitiveDisplay80(decoded)) return seg;
    const ext = decoded.match(/\.(mp4|mov|webm|jpg|jpeg|png|webp|gif|mp3|wav|m4a)$/i)?.[0] ?? '';
    return `withheld-${hash80(decoded)}${ext}`;
  });
  // Only rewrite parts that changed: clean URLs stay byte-identical.
  if (segments.join('/') !== parsed.pathname) parsed.pathname = segments.join('/');
  const params = new URLSearchParams();
  let paramsChanged = false;
  for (const [name, value] of parsed.searchParams) {
    if (SENSITIVE_PARAM80.test(name) || sensitiveDisplay80(name)) {
      params.append(sensitiveDisplay80(name) ? 'withheld' : name, 'redacted');
      paramsChanged = true;
    } else if (sensitiveDisplay80(value)) {
      params.append(name, 'redacted');
      paramsChanged = true;
    } else {
      params.append(name, value);
    }
  }
  if (paramsChanged) parsed.search = params.toString();
  const out = parsed.toString();
  if (bound && out.length > 1024) {
    return `${parsed.origin}/withheld-long-url#${hash80(out)}`;
  }
  return out;
};
const displayHost80 = (host: string): string => {
  if (!host) return host;
  const isIp = /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':');
  return !isIp && sensitiveDisplay80(host) ? `withheld-host#${hash80(host)}` : host;
};
/** Error detail for blocks: known DNS/connect codes only, else withheld. */
const errorDetail80 = (err: unknown): string => {
  let msg = '';
  try { msg = err instanceof Error ? err.message : String(err); } catch { msg = ''; }
  const timeout = msg.match(/timed out after \d+ms/);
  if (timeout) return timeout[0];
  const code = msg.match(/\b(ENOTFOUND|EAI_AGAIN|NXDOMAIN|SERVFAIL|REFUSED|ENODATA|EFORMERR|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|CERT_HAS_EXPIRED|DEPTH_ZERO_SELF_SIGNED_CERT|UNABLE_TO_VERIFY_LEAF_SIGNATURE)\b/);
  if (code) return code[1];
  return `detail withheld (#${hash80(msg)})`;
};

export interface DnsAnswer { address: string; family: 4 | 6; ttlSec?: number }
export type DnsResolver = (hostname: string) => Promise<DnsAnswer[]>;

/** Default resolver (live path only; never used in tests). */
export const defaultDnsResolver: DnsResolver = async (hostname) => {
  const [v4, v6] = await Promise.allSettled([
    dnsPromises.resolve4(hostname, { ttl: true }),
    dnsPromises.resolve6(hostname, { ttl: true }),
  ]);
  const out: DnsAnswer[] = [];
  if (v4.status === 'fulfilled') for (const r of v4.value) out.push({ address: r.address, family: 4, ttlSec: r.ttl });
  if (v6.status === 'fulfilled') for (const r of v6.value) out.push({ address: r.address, family: 6, ttlSec: r.ttl });
  if (out.length === 0) throw new Error(`DNS resolution returned no answers for ${hostname}`);
  return out;
};

/** IPv4 block reason — ranges mirror audioProcessing/batch28, plus TEST-NET. */
export function ipv4PinBlockReason(address: string): string | null {
  const m = typeof address === 'string' ? address.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/) : null;
  if (!m) return 'malformed IPv4 address';
  const [a, b, c, d] = m.slice(1).map(Number);
  if ([a, b, c, d].some((n) => n > 255)) return 'malformed IPv4 address (octet > 255)';
  if (m.slice(1).some((o) => o.length > 1 && o.startsWith('0'))) return 'leading-zero IPv4 octet (octal ambiguity)';
  if (a === 0) return '0.0.0.0/8 "this host" range';
  if (a === 10) return 'RFC1918 private 10/8';
  if (a === 127) return 'loopback 127/8';
  if (a === 169 && b === 254) return 'link-local / cloud-metadata 169.254/16';
  if (a === 172 && b >= 16 && b <= 31) return 'RFC1918 private 172.16/12';
  if (a === 192 && b === 168) return 'RFC1918 private 192.168/16';
  if (a === 100 && b >= 64 && b <= 127) return 'CGNAT shared-address 100.64/10';
  if (a === 192 && b === 0 && c === 0) return '192.0.0/24 special-purpose';
  if (a === 192 && b === 0 && c === 2) return 'TEST-NET-1 documentation 192.0.2/24';
  if (a === 198 && b === 51 && c === 100) return 'TEST-NET-2 documentation 198.51.100/24';
  if (a === 203 && b === 0 && c === 113) return 'TEST-NET-3 documentation 203.0.113/24';
  if (a === 198 && (b === 18 || b === 19)) return 'benchmarking 198.18/15';
  if (a === 192 && b === 88 && c === 99) return '6to4 relay anycast 192.88.99/24 (deprecated)';
  if (a >= 224 && a <= 239) return 'multicast 224/4';
  if (a >= 240) return 'reserved/broadcast 240/4';
  return null;
}

/** Expand an IPv6 literal to 8 hextets, or null when malformed. */
export function expandIpv6(address: string): number[] | null {
  if (typeof address !== 'string' || !address.includes(':') || address.includes('%')) return null;
  let addr = address.toLowerCase();
  const v4 = addr.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (v4) {
    if (ipv4PinBlockReason(v4[1]) === 'malformed IPv4 address' || v4[1].split('.').some((o) => Number(o) > 255)) return null;
    const [a, b, c, d] = v4[1].split('.').map(Number);
    addr = `${addr.slice(0, -v4[1].length)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = addr.split('::');
  if (halves.length > 2) return null;
  const parse = (s: string): number[] | null => {
    if (s === '') return [];
    const parts = s.split(':');
    if (parts.some((p) => !/^[0-9a-f]{1,4}$/.test(p))) return null;
    return parts.map((p) => parseInt(p, 16));
  };
  const head = parse(halves[0]); const tail = halves.length === 2 ? parse(halves[1]) : [];
  if (!head || !tail) return null;
  if (halves.length === 1) return head.length === 8 ? head : null;
  if (head.length + tail.length > 7) return null;
  return [...head, ...Array(8 - head.length - tail.length).fill(0), ...tail];
}

export function ipv6PinBlockReason(address: string): string | null {
  const h = expandIpv6(address);
  if (!h) return 'malformed IPv6 address';
  if (h.every((x) => x === 0)) return 'unspecified ::/128';
  if (h.slice(0, 7).every((x) => x === 0) && h[7] === 1) return 'loopback ::1/128';
  if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) {
    const v4 = `${h[6] >> 8}.${h[6] & 255}.${h[7] >> 8}.${h[7] & 255}`;
    return `IPv4-mapped IPv6 ::ffff:${v4} (pin the IPv4 form explicitly instead)${ipv4PinBlockReason(v4) ? ` — embedded address is ${ipv4PinBlockReason(v4)}` : ''}`;
  }
  if ((h[0] & 0xffc0) === 0xfe80) return 'link-local fe80::/10';
  if ((h[0] & 0xffc0) === 0xfec0) return 'site-local fec0::/10 (deprecated)';
  if ((h[0] & 0xfe00) === 0xfc00) return 'unique-local fc00::/7';
  if ((h[0] & 0xff00) === 0xff00) return 'multicast ff00::/8';
  if (h[0] === 0x0100 && (h[1] & 0xffc0) === 0) return 'discard-only 100::/64';
  if (h[0] === 0x0064 && h[1] === 0xff9b) return 'NAT64 64:ff9b::/96 (embeds an IPv4 endpoint)';
  if (h[0] === 0x5f00) return 'SRv6 SIDs 5f00::/16';
  // IANA special-purpose assignments inside global unicast.
  if (h[0] === 0x2001 && h[1] === 0x0000) return 'Teredo 2001::/32 (embeds an IPv4 endpoint)';
  if (h[0] === 0x2001 && h[1] === 0x0002 && h[2] === 0) return 'benchmarking 2001:2::/48';
  if (h[0] === 0x2001 && (h[1] & 0xfff0) === 0x0010) return 'ORCHID 2001:10::/28 (deprecated)';
  if (h[0] === 0x2001 && (h[1] & 0xfff0) === 0x0020) return 'ORCHIDv2 2001:20::/28';
  if (h[0] === 0x2001 && (h[1] & 0xfff0) === 0x0030) return 'Drone Remote ID / DET 2001:30::/28';
  if (h[0] === 0x2001 && h[1] < 0x0200) return 'IETF protocol assignments 2001::/23 (special-purpose)';
  if (h[0] === 0x2001 && h[1] === 0x0db8) return 'documentation 2001:db8::/32';
  if (h[0] === 0x2002) return '6to4 2002::/16 (embeds an IPv4 endpoint)';
  if (h[0] === 0x3fff && (h[1] & 0xf000) === 0) return 'documentation 3fff::/20';
  if (h[0] === 0x2620 && h[1] === 0x004f && h[2] === 0x8000) return 'AS112 direct delegation 2620:4f:8000::/48';
  // Only global unicast 2000::/3 can ever be a public origin;
  // everything else (reserved, unallocated, local) fails closed.
  if ((h[0] & 0xe000) !== 0x2000) return 'outside global unicast 2000::/3 (non-global/reserved)';
  return null;
}

export function ipPinBlockReason(address: string, family: 4 | 6): string | null {
  return family === 4 ? ipv4PinBlockReason(address) : ipv6PinBlockReason(address);
}

export interface PinnedFetchPlan {
  /** Plan is internally valid. NOT permission to fetch — see fetchReady. */
  planReady: boolean;
  /** Always false until the live fetch path adopts pinning (honest). */
  fetchReady: false;
  url: string; hostname: string; port: number;
  pinnedAddress: string | null; pinnedFamily: 4 | 6 | null;
  /** All validated answers (deduped); fetch may only use these. */
  validatedAddresses: DnsAnswer[];
  /** Identity the live fetch must present/validate regardless of pinned IP. */
  hostHeader: string; sniServername: string;
  resolvedAtISO: string; pinExpiresAtISO: string | null; pinTtlSec: number | null;
  blocks: string[]; warnings: string[];
  disclosure: string;
  approvalRequired: true; autoPublish: false;
}

const DISCLOSURE =
  'DNS pin plan only: fetchReady stays FALSE until the live fetch connects to the pinned address, ' +
  'validates the TLS certificate against the hostname (SNI/Host above, never the IP), and does not ' +
  're-resolve at connect time. Re-resolving reopens DNS-rebinding (TOCTOU) even with this plan. ' +
  'Pin expires at pinExpiresAtISO; after that, re-resolve and re-validate every answer.';

function auditUrlText(rawUrl: string): { parsed: URL | null; blocks: string[]; warnings: string[] } {
  const blocks: string[] = []; const warnings: string[] = [];
  let parsed: URL;
  try { parsed = new URL(rawUrl); } catch { return { parsed: null, blocks: ['unparseable URL'], warnings }; }
  if (parsed.protocol !== 'https:') blocks.push(`protocol "${parsed.protocol}" is not https`);
  if (parsed.username || parsed.password) blocks.push('URL carries credentials');
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host) blocks.push('empty host');
  if (host === 'localhost' || host.endsWith('.localhost')) blocks.push(`host "${displayHost80(host)}" is localhost`);
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home.arpa') || host === 'local' || host === 'internal') {
    blocks.push(`host "${displayHost80(host)}" is a local/internal name`);
  }
  if (host.includes('_')) blocks.push('underscore in hostname — not a valid DNS label');
  if (parsed.port && parsed.port !== '443') warnings.push(`non-standard port ${parsed.port} — confirm media origin, not an internal service`);
  return { parsed, blocks, warnings };
}

export async function planPinnedFetch(input: {
  url: string;
  resolver?: DnsResolver;
  nowISO?: string;
  timeoutMs?: number;
}): Promise<PinnedFetchPlan> {
  // Getter/corrupt input fails closed, never throws (batch 80).
  let rawUrl: unknown; let resolver: DnsResolver | undefined;
  let nowISO: unknown; let timeoutInput: unknown;
  try {
    rawUrl = input.url; resolver = input.resolver;
    nowISO = input.nowISO; timeoutInput = input.timeoutMs;
  } catch {
    return {
      planReady: false, fetchReady: false, url: 'withheld-url', hostname: '',
      port: 443, pinnedAddress: null, pinnedFamily: null, validatedAddresses: [],
      hostHeader: '', sniServername: '', resolvedAtISO: new Date().toISOString(),
      pinExpiresAtISO: null, pinTtlSec: null,
      blocks: ['pin plan input unreadable (fail-closed)'], warnings: [],
      disclosure: DISCLOSURE, approvalRequired: true, autoPublish: false,
    };
  }
  const url = typeof rawUrl === 'string' ? rawUrl : '';
  // Clock: future-forged readings (2999) mint no pin and are not
  // ready; invalid readings fall back to the real clock disclosed;
  // past injected test clocks are honoured disclosed.
  const realNowMs = Date.now();
  let now = new Date(realNowMs);
  let clockBlock: string | null = null;
  const clockWarnings: string[] = [];
  if (nowISO !== undefined) {
    const parsedMs = typeof nowISO === 'string' ? Date.parse(nowISO) : NaN;
    if (Number.isNaN(parsedMs)) {
      clockWarnings.push('nowISO invalid — fell back to the real clock (disclosed)');
    } else if (parsedMs > realNowMs + DNS_CLOCK_SKEW_MS) {
      clockBlock = 'nowISO is in the future beyond clock skew — forged clock, no pin minted (fail-closed)';
    } else {
      now = new Date(parsedMs);
      if (parsedMs < realNowMs - DNS_CLOCK_SKEW_MS) {
        clockWarnings.push('nowISO is in the past — pin times use the supplied clock and may already have expired in real time (disclosed)');
      }
    }
  }
  const { parsed, blocks, warnings } = auditUrlText(url);
  warnings.push(...clockWarnings);
  if (clockBlock) blocks.push(clockBlock);
  const hostname = parsed ? parsed.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '') : '';
  const port = parsed?.port ? Number(parsed.port) : 443;
  const shownHost = displayHost80(hostname);
  const base = (extra: Partial<PinnedFetchPlan>): PinnedFetchPlan => ({
    planReady: false, fetchReady: false, url: displayUrl80(url, true),
    hostname: shownHost, port,
    pinnedAddress: null, pinnedFamily: null, validatedAddresses: [],
    hostHeader: parsed?.port && parsed.port !== '443' ? `${shownHost}:${parsed.port}` : shownHost,
    sniServername: shownHost, resolvedAtISO: now.toISOString(),
    pinExpiresAtISO: null, pinTtlSec: null,
    blocks: blocks.map(screenDisplay80), warnings: warnings.map(screenDisplay80),
    disclosure: DISCLOSURE, approvalRequired: true, autoPublish: false, ...extra,
  });
  if (!parsed || blocks.length) return base({});

  // IP-literal host: validate directly, no resolver call.
  const literalFamily: 4 | 6 | null = /^\d+\.\d+\.\d+\.\d+$/.test(hostname) ? 4 : hostname.includes(':') ? 6 : null;
  let answers: DnsAnswer[];
  if (literalFamily) {
    answers = [{ address: hostname, family: literalFamily }];
    warnings.push('IP-literal host: no DNS involved; TLS certificate must still match this literal');
  } else {
    const timeoutMs = (timeoutInput as number | undefined) ?? DNS_DEFAULT_TIMEOUT_MS;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 60_000) {
      blocks.push(`resolver timeout ${timeoutMs}ms outside planning bound`); return base({});
    }
    try {
      answers = await Promise.race([
        (resolver ?? defaultDnsResolver)(hostname),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`DNS resolution timed out after ${timeoutMs}ms`)), timeoutMs)),
      ]);
    } catch (err) {
      blocks.push(`DNS resolution failed (fail-closed): ${errorDetail80(err)}`);
      return base({});
    }
  }
  let answerCount: number;
  try {
    if (!Array.isArray(answers)) throw new Error('not an array');
    answerCount = answers.length;
  } catch { blocks.push('DNS returned unreadable answers (fail-closed)'); return base({}); }
  if (answerCount === 0) { blocks.push('DNS returned no answers (fail-closed)'); return base({}); }
  if (answerCount > DNS_MAX_ANSWERS) { blocks.push(`DNS returned ${answerCount} answers, over the ${DNS_MAX_ANSWERS}-answer cap (fail-closed)`); return base({}); }

  const seen = new Set<string>(); const validated: DnsAnswer[] = [];
  for (const rawAnswer of answers) {
    let a: DnsAnswer;
    try {
      a = {
        address: rawAnswer?.address as string,
        family: rawAnswer?.family as 4 | 6,
        ttlSec: rawAnswer?.ttlSec,
      };
    } catch {
      blocks.push('DNS returned an unreadable answer (fail-closed)'); continue;
    }
    if (typeof a.address !== 'string' || (a.family !== 4 && a.family !== 6)) {
      blocks.push('DNS returned a malformed answer (fail-closed)'); continue;
    }
    const key = `${a.family}:${a.address.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const reason = ipPinBlockReason(a.address, a.family);
    if (reason) blocks.push(`DNS answer ${a.address} is in the ${reason} — mixed/rebinding answers fail closed, no answer is usable`);
    else validated.push(a);
    if (a.ttlSec !== undefined && (!Number.isFinite(a.ttlSec) || a.ttlSec < 0)) {
      blocks.push(`DNS answer ${a.address} carries invalid TTL (fail-closed)`);
    }
  }
  if (blocks.length) return base({ validatedAddresses: [] });
  if (validated.length === 0) { blocks.push('no validated public DNS answers'); return base({}); }

  const ttls = validated.map((a) => a.ttlSec).filter((t): t is number => t !== undefined);
  const pinTtlSec = Math.min(ttls.length ? Math.min(...ttls) : DNS_MAX_PIN_TTL_SEC, DNS_MAX_PIN_TTL_SEC);
  if (!ttls.length) warnings.push(`resolver supplied no TTL — pin capped at ${DNS_MAX_PIN_TTL_SEC}s planning default; rebinding window disclosed`);
  if (pinTtlSec === 0) warnings.push('DNS TTL is 0 — pin is single-use; fetch immediately or re-resolve');
  const pinned = validated[0];
  return base({
    planReady: true, pinnedAddress: pinned.address, pinnedFamily: pinned.family,
    validatedAddresses: validated, pinTtlSec,
    pinExpiresAtISO: new Date(now.getTime() + pinTtlSec * 1000).toISOString(),
  });
}

export interface RedirectChainPlan {
  planReady: boolean; fetchReady: false;
  hops: PinnedFetchPlan[]; blocks: string[]; warnings: string[];
  disclosure: string; approvalRequired: true; autoPublish: false;
}

/** Every redirect hop is re-audited and re-resolved; downgrade/loop blocks. */
export async function planPinnedRedirectChain(input: {
  urls: string[]; resolver?: DnsResolver; nowISO?: string; timeoutMs?: number;
}): Promise<RedirectChainPlan> {
  let urls: unknown; let chainResolver: DnsResolver | undefined;
  let chainNowISO: string | undefined; let chainTimeoutMs: number | undefined;
  try {
    urls = input.urls; chainResolver = input.resolver;
    chainNowISO = input.nowISO; chainTimeoutMs = input.timeoutMs;
  } catch {
    return {
      planReady: false, fetchReady: false, hops: [],
      blocks: ['redirect chain input unreadable (fail-closed)'], warnings: [],
      disclosure: DISCLOSURE, approvalRequired: true, autoPublish: false,
    };
  }
  const blocks: string[] = []; const warnings: string[] = []; const hops: PinnedFetchPlan[] = [];
  const done = (): RedirectChainPlan => ({
    planReady: blocks.length === 0 && hops.length > 0 && hops.every((h) => h.planReady),
    fetchReady: false, hops,
    blocks: blocks.map(screenDisplay80), warnings: warnings.map(screenDisplay80),
    disclosure: DISCLOSURE + ' Each redirect hop above was independently re-validated; a hop not listed here must never be followed.',
    approvalRequired: true, autoPublish: false,
  });
  if (!Array.isArray(urls) || urls.length === 0) { blocks.push('no URLs in redirect chain'); return done(); }
  if (urls.length > DNS_MAX_REDIRECTS + 1) { blocks.push(`${urls.length - 1} redirects exceeds the ${DNS_MAX_REDIRECTS}-redirect cap`); return done(); }
  const seen = new Set<string>();
  for (const [i, url] of urls.entries()) {
    if (seen.has(url)) {
      // Host only: URLs can carry query-string API keys (batch 33).
      let loopHost = 'unknown host';
      try { loopHost = displayHost80(new URL(url).hostname.replace(/^\[|\]$/g, '')); } catch { /* keep generic */ }
      blocks.push(`redirect loop at hop ${i} (${loopHost})`); return done();
    }
    seen.add(url);
    if (i > 0) {
      try {
        const prev = new URL(urls[i - 1]); const cur = new URL(url);
        if (prev.protocol === 'https:' && cur.protocol !== 'https:') blocks.push(`redirect hop ${i} downgrades https -> ${cur.protocol}`);
      } catch { blocks.push(`redirect hop ${i} URL unparseable`); }
    }
    const hop = await planPinnedFetch({ url, resolver: chainResolver, nowISO: chainNowISO, timeoutMs: chainTimeoutMs });
    hops.push(hop);
    if (!hop.planReady) { blocks.push(`redirect hop ${i} (${hop.hostname || 'unknown host'}) blocked: ${hop.blocks.join('; ')}`); return done(); }
    warnings.push(...hop.warnings.map((w) => `hop ${i}: ${w}`));
  }
  return done();
}

/* ------------------------------------------------------------------ */
/* Batch 31 lane C — pinned transport (the plan, executed)             */
/* ------------------------------------------------------------------ */

/**
 * The live half batch 30 specced: connect to the PINNED address only,
 * present Host/SNI as the hostname, validate the TLS certificate
 * against the hostname, never re-resolve at connect time, re-plan
 * every redirect hop, and re-plan when the pin has expired.
 *
 * `fetchReady` on the result is true ONLY when the transport attests
 * it connected to the pinned address with the hostname as TLS
 * servername: the default connector proves it from the socket's
 * remoteAddress; an injected connector (tests) must report
 * `connectedAddress` + `tlsServernameUsed` matching the plan, or the
 * result reads fetchReady:false and the body is refused — a connector
 * that silently re-resolves cannot mint a pinned read.
 */
import https from 'https';

export interface PinnedConnectRequest {
  /** Batch 34: provider probes include one POST (Cardboard MCP). Default GET. */
  method?: 'GET' | 'POST';
  /** Batch 34: request body for POST probes; never logged/disclosed. */
  body?: string;
  pinnedAddress: string;
  pinnedFamily: 4 | 6;
  port: number;
  /** Host header value (hostname, never the IP). */
  hostHeader: string;
  /** TLS SNI + certificate-validation name (hostname, never the IP). */
  sniServername: string;
  path: string;
  headers: Record<string, string>;
  timeoutMs: number;
  maxBytes: number;
}

export interface PinnedConnectResponse {
  status: number;
  headers: Record<string, string>;
  body: Uint8Array;
  /** Attestation: address actually connected to. Required for fetchReady. */
  connectedAddress?: string;
  /** Attestation: TLS servername actually used. Required for fetchReady. */
  tlsServernameUsed?: string;
}

export type PinnedConnector = (req: PinnedConnectRequest) => Promise<PinnedConnectResponse>;

/**
 * Default connector: https.request to the pinned IP with a lookup
 * that can only return the pinned address (no re-resolution — the
 * TOCTOU window stays closed), servername = hostname so SNI and
 * certificate validation bind to the name, Host header = hostname.
 * IP-literal hosts: no SNI (invalid for literals); the certificate is
 * validated against the literal IP itself, which IS the pinned host.
 */
export const defaultPinnedConnector: PinnedConnector = (req) =>
  new Promise((resolve, reject) => {
    const isIpLiteral = req.sniServername === req.pinnedAddress;
    const request = https.request({
      host: req.pinnedAddress,
      family: req.pinnedFamily,
      port: req.port,
      path: req.path,
      method: req.method ?? 'GET',
      servername: isIpLiteral ? undefined : req.sniServername,
      rejectUnauthorized: true,
      agent: false,
      headers: {
        ...req.headers, Host: req.hostHeader,
        ...(req.body !== undefined ? { 'Content-Length': String(Buffer.byteLength(req.body)) } : {}),
      },
      lookup: ((_hostname: string, _opts: unknown, cb: (err: Error | null, address: string, family: number) => void) => {
        cb(null, req.pinnedAddress, req.pinnedFamily);
      }) as never,
      timeout: req.timeoutMs,
    }, (res) => {
      const chunks: Buffer[] = [];
      let received = 0;
      res.on('data', (chunk: Buffer) => {
        received += chunk.length;
        if (received > req.maxBytes) {
          request.destroy(new Error(`pinned fetch body exceeds ${req.maxBytes}-byte cap`));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        const headers: Record<string, string> = {};
        for (const [k, v] of Object.entries(res.headers)) {
          if (typeof v === 'string') headers[k.toLowerCase()] = v;
          else if (Array.isArray(v)) headers[k.toLowerCase()] = v.join(', ');
        }
        resolve({
          status: res.statusCode ?? 0,
          headers,
          body: Buffer.concat(chunks),
          connectedAddress: res.socket?.remoteAddress,
          tlsServernameUsed: req.sniServername,
        });
      });
      res.on('error', reject);
    });
    request.on('timeout', () => request.destroy(new Error(`pinned fetch timed out after ${req.timeoutMs}ms`)));
    request.on('error', reject);
    request.end(req.body);
  });

export interface PinnedFetchResult {
  ok: boolean;
  /** True only when every hop connected pinned with hostname SNI (attested). */
  fetchReady: boolean;
  status: number | null;
  finalUrl: string;
  headers: Record<string, string>;
  body: Uint8Array | null;
  hops: PinnedFetchPlan[];
  blocks: string[];
  warnings: string[];
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

const normalizeConnected = (addr: string | undefined): string =>
  (addr ?? '').toLowerCase().replace(/^::ffff:/, '');

/**
 * Fetch an https URL through the pinned transport. Every hop is
 * planned fresh (audit + resolve + validate every answer); an expired
 * pin re-plans instead of connecting; redirects are followed only to
 * re-planned https targets (downgrade/loop/over-cap block); the body
 * is size-capped. Fail-closed throughout: any block returns no body.
 * Tests inject resolver + connector — zero live network, zero quota.
 */
export async function fetchPinnedHttps(input: {
  url: string;
  /** Batch 34: POST only for provider probes; redirects then follow
   * 307/308 (method preserved) and block 301/302/303 rather than
   * silently re-issuing or downgrading the request. */
  method?: 'GET' | 'POST';
  body?: string;
  resolver?: DnsResolver;
  connector?: PinnedConnector;
  headers?: Record<string, string>;
  maxRedirects?: number;
  maxBytes?: number;
  timeoutMs?: number;
  /** Injectable clock for pin-expiry tests; defaults to wall time. */
  nowFn?: () => Date;
}): Promise<PinnedFetchResult> {
  // Getter/corrupt input fails closed, never throws (batch 80).
  let rawUrl: unknown; let method: 'GET' | 'POST' | undefined;
  let reqBody: string | undefined; let resolver: DnsResolver | undefined;
  let connector: PinnedConnector; let inputHeaders: Record<string, string>;
  let maxRedirects: number; let maxBytes: number; let timeoutMs: number;
  let nowFn: () => Date;
  try {
    rawUrl = input.url; method = input.method; reqBody = input.body;
    resolver = input.resolver;
    connector = input.connector ?? defaultPinnedConnector;
    inputHeaders = { ...(input.headers ?? {}) };
    maxRedirects = input.maxRedirects ?? DNS_MAX_REDIRECTS;
    maxBytes = input.maxBytes ?? 25 * 1024 * 1024;
    timeoutMs = input.timeoutMs ?? 18_000;
    nowFn = input.nowFn ?? (() => new Date());
  } catch {
    return {
      ok: false, fetchReady: false, status: null, finalUrl: 'withheld-url',
      headers: {}, body: null, hops: [], warnings: [],
      blocks: ['pinned fetch input unreadable (fail-closed)'],
      disclosure: 'Pinned fetch input unreadable; nothing fetched. Human approval gate applies; auto-publish OFF.',
      approvalRequired: true, autoPublish: false,
    };
  }
  const startUrl = typeof rawUrl === 'string' ? rawUrl : '';
  // Safe clock read: throwing/invalid clocks fail closed; a
  // future-forged reading is blocked by the plan step below.
  const readNow = (): Date | null => {
    try {
      const t = nowFn();
      return t instanceof Date && Number.isFinite(t.getTime()) ? t : null;
    } catch { return null; }
  };
  const hops: PinnedFetchPlan[] = [];
  const warnings: string[] = [];
  const done = (partial: Partial<PinnedFetchResult> & { blocks: string[] }): PinnedFetchResult => ({
    ok: false, fetchReady: false, status: null, headers: {},
    body: null, hops,
    disclosure:
      'Pinned fetch: each hop connected to its validated pinned address with Host/SNI as the ' +
      'hostname and no connect-time re-resolution; redirects were re-planned hop by hop. ' +
      'Licence is untouched by transport safety. Human approval gate applies; auto-publish OFF.',
    approvalRequired: true, autoPublish: false, ...partial,
    // Display fields screened last so no caller/connector text
    // (query secrets, guarantee/phone) can echo in the result.
    finalUrl: displayUrl80(partial.finalUrl ?? startUrl, false),
    blocks: partial.blocks.map(screenDisplay80),
    warnings: (partial.warnings ?? warnings).map(screenDisplay80),
  });
  if (!Number.isInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > DNS_MAX_REDIRECTS) {
    return done({ blocks: [`maxRedirects ${maxRedirects} outside 0..${DNS_MAX_REDIRECTS} planning bound`] });
  }
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) return done({ blocks: ['maxBytes cap invalid'] });
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 120_000) {
    return done({ blocks: [`timeout ${timeoutMs}ms outside planning bound`] });
  }

  let currentUrl = startUrl;
  // Batch 33: headers carried across hops. Sensitive headers
  // (Authorization/Cookie/API-key — e.g. the Pexels search key) are
  // stripped on a cross-host redirect, exactly as browsers/fetch do;
  // re-planning the hop must not also hand it the caller's key.
  let hopHeaders: Record<string, string> = { ...inputHeaders };
  // Batch 82: once a cross-host hop strips credentials the strip
  // LATCHES — a later same-host hop (B->B after A->B, or A->B->A)
  // must not re-attach credential headers/query params a redirect
  // target re-supplies.
  let credentialsStripped82 = false;
  const seen = new Set<string>();
  for (let hopIndex = 0; hopIndex <= maxRedirects; hopIndex++) {
    // Host only in the block: a search URL can carry a query-string
    // API key, and blocks land in run records/logs.
    if (seen.has(currentUrl)) {
      let loopHost = 'unknown host';
      try { loopHost = displayHost80(new URL(currentUrl).hostname.replace(/^\[|\]$/g, '')); } catch { /* keep generic */ }
      return done({ blocks: [`redirect loop at hop ${hopIndex} (${loopHost})`], finalUrl: currentUrl });
    }
    seen.add(currentUrl);

    // Plan, and if the pin is already expired at connect time
    // (TTL 0 / slow resolver), re-plan once instead of connecting
    // on a stale pin. A second expiry blocks — never connect stale.
    const clock1 = readNow();
    if (!clock1) {
      return done({ blocks: [`hop ${hopIndex}: clock unreadable/invalid — no pin minted (fail-closed)`], finalUrl: currentUrl });
    }
    let plan = await planPinnedFetch({
      url: currentUrl, resolver, nowISO: clock1.toISOString(),
    });
    const clock2 = plan.planReady && plan.pinExpiresAtISO ? readNow() : null;
    if (plan.planReady && plan.pinExpiresAtISO && !clock2) {
      hops.push(plan);
      return done({ blocks: [`hop ${hopIndex}: clock unreadable/invalid — refusing to connect (fail-closed)`], finalUrl: currentUrl });
    }
    if (plan.planReady && plan.pinExpiresAtISO && clock2
      && Date.parse(plan.pinExpiresAtISO) < clock2.getTime()) {
      warnings.push(`hop ${hopIndex}: pin expired before connect — re-planned instead of connecting stale`);
      const clock3 = readNow();
      if (!clock3) {
        hops.push(plan);
        return done({ blocks: [`hop ${hopIndex}: clock unreadable/invalid — refusing to connect (fail-closed)`], finalUrl: currentUrl });
      }
      plan = await planPinnedFetch({
        url: currentUrl, resolver, nowISO: clock3.toISOString(),
      });
      const clock4 = plan.planReady && plan.pinExpiresAtISO ? readNow() : null;
      if (plan.planReady && plan.pinExpiresAtISO && clock4
        && Date.parse(plan.pinExpiresAtISO) < clock4.getTime()) {
        hops.push(plan);
        return done({ blocks: [`hop ${hopIndex}: pin expired again after re-plan — refusing to connect on a stale pin`], finalUrl: currentUrl });
      }
    }
    hops.push(plan);
    warnings.push(...plan.warnings.map((w) => `hop ${hopIndex}: ${w}`));
    if (!plan.planReady || !plan.pinnedAddress || !plan.pinnedFamily) {
      return done({
        blocks: [`hop ${hopIndex} (${plan.hostname || 'unknown host'}) blocked before connect: ${plan.blocks.join('; ')}`],
        finalUrl: currentUrl,
      });
    }

    const parsed = new URL(currentUrl);
    const functionalHost = parsed.hostname.toLowerCase()
      .replace(/\.$/, '').replace(/^\[|\]$/g, '');
    const functionalHostHeader = parsed.port && parsed.port !== '443'
      ? `${functionalHost}:${parsed.port}` : functionalHost;
    let resp: PinnedConnectResponse;
    try {
      resp = await Promise.race([
        connector({
          pinnedAddress: plan.pinnedAddress,
          pinnedFamily: plan.pinnedFamily,
          port: plan.port,
          hostHeader: functionalHostHeader,
          sniServername: functionalHost,
          path: `${parsed.pathname}${parsed.search}`,
          headers: { 'User-Agent': 'creator-studio-local/1.0', ...hopHeaders },
          method: method ?? 'GET', body: reqBody,
          timeoutMs, maxBytes,
        }),
        new Promise<never>((_, reject) => setTimeout(
          () => reject(new Error(`pinned fetch timed out after ${timeoutMs}ms`)), timeoutMs)),
      ]);
    } catch (err) {
      return done({
        blocks: [`hop ${hopIndex} pinned connect failed (fail-closed): ${errorDetail80(err)}`],
        finalUrl: currentUrl,
      });
    }

    let respStatus: number; let respHeaders: Record<string, string>;
    let respBody: Uint8Array; let connectedAddress: string | undefined;
    let tlsServernameUsed: string | undefined;
    try {
      respStatus = resp.status; respHeaders = resp.headers ?? {};
      respBody = resp.body; connectedAddress = resp.connectedAddress;
      tlsServernameUsed = resp.tlsServernameUsed;
    } catch {
      return done({
        blocks: [`hop ${hopIndex} transport response unreadable (fail-closed) — body refused`],
        finalUrl: currentUrl,
      });
    }
    // Attestation gate: fetchReady only when the transport proves it
    // used the pin + hostname SNI. Anything else refuses the body.
    const connectedOk = normalizeConnected(connectedAddress)
      === normalizeConnected(plan.pinnedAddress);
    const sniOk = tlsServernameUsed === functionalHost;
    if (!connectedOk || !sniOk) {
      return done({
        blocks: [`hop ${hopIndex} transport did not attest pinned connect ` +
          `(connectedAddress ${connectedAddress ? displayHost80(connectedAddress) : 'unreported'} vs pinned ${plan.pinnedAddress}; ` +
          `tlsServername ${tlsServernameUsed ? displayHost80(tlsServernameUsed) : 'unreported'} vs ${plan.sniServername}) — body refused, fetchReady stays false`],
        finalUrl: currentUrl, status: respStatus,
      });
    }
    if (!respBody || respBody.byteLength > maxBytes) {
      return done({ blocks: [`hop ${hopIndex} body ${respBody?.byteLength ?? 0}B exceeds ${maxBytes}-byte cap`], finalUrl: currentUrl, status: respStatus });
    }

    let location: string | undefined;
    try { location = respHeaders.location ?? respHeaders.Location; } catch { location = undefined; }
    if (respStatus >= 300 && respStatus < 400 && location) {
      if (hopIndex === maxRedirects) {
        return done({ blocks: [`redirect chain exceeds ${maxRedirects}-redirect cap`], finalUrl: currentUrl, status: respStatus });
      }
      let next: URL;
      try { next = new URL(location, currentUrl); }
      catch { return done({ blocks: [`hop ${hopIndex} redirect Location unparseable`], finalUrl: currentUrl, status: respStatus }); }
      if (next.protocol !== 'https:') {
        return done({ blocks: [`hop ${hopIndex} redirect downgrades https -> ${next.protocol} — blocked, not followed`], finalUrl: currentUrl, status: respStatus });
      }
      if ((method ?? 'GET') !== 'GET' && respStatus !== 307 && respStatus !== 308) {
        return done({
          blocks: [`hop ${hopIndex} redirect HTTP ${respStatus} for a ${method} request — only 307/308 preserve the method, so the redirect is blocked, not re-issued`],
          finalUrl: currentUrl, status: respStatus,
        });
      }
      if (next.hostname.toLowerCase() !== parsed.hostname.toLowerCase()) {
        credentialsStripped82 = true;
      }
      if (credentialsStripped82) {
        // Batch 82: shape-wide strip (was the narrow fixed list —
        // x-goog-api-key / auth= / sig= rode cross-host). Pinned
        // host/SNI for the next hop are re-planned from `next`
        // unchanged; only credentials are removed.
        const strippedQuery = stripSensitiveQueryParams(next) > 0;
        if (strippedQuery) {
          warnings.push(`hop ${hopIndex}: cross-host redirect to ${displayHost80(next.hostname.replace(/^\[|\]$/g, ''))} — sensitive query parameters stripped before re-plan`);
        }
        hopHeaders = stripCredentialHeaders(hopHeaders);
        warnings.push(`hop ${hopIndex}: cross-host redirect to ${displayHost80(next.hostname.replace(/^\[|\]$/g, ''))} — sensitive headers stripped before re-plan`);
      }
      currentUrl = next.toString();
      continue; // next hop re-audited + re-resolved + re-pinned
    }

    return done({
      ok: respStatus >= 200 && respStatus < 300,
      fetchReady: true,
      status: respStatus,
      finalUrl: currentUrl,
      headers: respHeaders,
      body: respBody,
      blocks: respStatus >= 200 && respStatus < 300 ? [] : [`pinned fetch returned HTTP ${respStatus}`],
    });
  }
  return done({ blocks: [`redirect chain exceeds ${maxRedirects}-redirect cap`], finalUrl: currentUrl });
}
