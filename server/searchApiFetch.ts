/**
 * Batch 33 lane D — DNS-pinned SEARCH-API fetch (dry build, local only).
 *
 * Batch 31 pinned the media DOWNLOAD transport (stockMedia
 * downloadAndCacheStockAsset). The search calls that discover those
 * assets still used plain global fetch: Pixabay/Pexels/Openverse
 * (stockMedia), YouTube Data API (videoSourcing), Openverse Audio
 * (bgmSourcing). A rebinding/redirect answer there could steer the
 * run at an internal host or leak a query-string API key to a
 * redirect target, and nothing in the run record said so.
 *
 * This wrapper is the one route those searches now take:
 * - Default: fetchPinnedHttps — resolve, validate EVERY answer,
 *   connect only to the pinned address, Host/SNI = hostname, every
 *   redirect hop re-audited + re-resolved + re-pinned, downgrade /
 *   loop / over-cap blocked. fetchReady is true ONLY on the pinned
 *   transport's attestation; it is never asserted by this wrapper.
 * - Injected fetchImpl/fetchFn (tests): disclosed as UNPINNED in
 *   every result, fetchReady:false always. Redirects are still
 *   followed manually hop by hop with URL re-validation (https, no
 *   credentials, no localhost/internal/private-literal host) and
 *   sensitive headers stripped on cross-host hops — but a URL-text
 *   check is not pinning and is never labelled as such.
 * - API keys never reach a disclosure, note or thrown message:
 *   labels + hosts only, and any key/token query value in a
 *   transport block string is redacted before it leaves here.
 * - Body is size-capped (search JSON, default 2 MB); an over-cap or
 *   unattested body is refused, not truncated into a parse.
 *
 * Licence is untouched by transport safety; approval gate applies.
 * Tests inject resolver/connector/fetch — zero live network/quota.
 *
 * Batch 81 owner fix (batch80 residual): credential stripping here
 * was still the narrow fixed name list (authorization/cookie/
 * x-api-key/api-key/x-auth-token/xi-api-key headers; key/api-key/
 * token/access-token/secret/password query params), and the pinned
 * path relied on dnsPin's equally narrow built-in strip — so
 * x-goog-api-key, x-rapidapi-key and auth=/sig= query secrets rode
 * cross-host redirects to the target. Now both transports strip by
 * credential NAME SHAPE (the batch80 pinnedDownloadFetch matching,
 * moved here as the single source both wrappers share) plus
 * Bearer/Basic/Digest-valued headers under any name, on every
 * cross-host hop; once stripped, credentials latch off and never
 * re-attach (A->B->A, and B->B after a cross-host hop, included).
 * Same-host hops keep credentials (the intended recipient).
 */
import {
  fetchPinnedHttps,
  ipPinBlockReason,
  defaultPinnedConnector,
  DNS_MAX_REDIRECTS,
  isCredentialHeader,
  isSensitiveQueryParam,
  stripCredentialHeaders,
  stripSensitiveQueryParams,
  type DnsResolver,
  type PinnedConnector,
} from './dnsPin';
import {
  operatorProxyConfigured,
  fakeIpPinBlock,
  fetchViaOperatorProxy,
} from './proxyEgress';

// Batch 82: credential name-shape matching is single-sourced in
// dnsPin (the lower layer); re-exported here for existing callers.
export {
  credentialShapedName, isCredentialHeader, isSensitiveQueryParam,
  stripCredentialHeaders, stripSensitiveQueryParams,
} from './dnsPin';

export const SEARCH_API_FETCH_VERSION = 'search-api-pin-v1-2026-12-14-batch33';
export const SEARCH_API_MAX_BYTES = 2 * 1024 * 1024;
/** Batch 82 disclosed bounds: label/timeout/maxBytes are finite,
 * capped and screened before any transport work. */
export const SEARCH_API_MAX_TIMEOUT_MS = 120_000;
export const SEARCH_API_MAX_BYTES_CAP = 16 * 1024 * 1024;
export const SEARCH_API_LABEL_MAX_CHARS = 80;

export interface SearchApiFetchOptions {
  /** Human label for disclosures, e.g. "Pixabay Video". Never a URL. */
  label: string;
  headers?: Record<string, string>;
  timeoutMs: number;
  maxBytes?: number;
  /** Injectable fetch (tests). When supplied: UNPINNED, disclosed. */
  fetchImpl?: typeof fetch;
  /** Injectable DNS resolver / pinned connector (tests, zero quota). */
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
  /** Disclosure sink; receives exactly one transport note per call. */
  onDisclosure?: (note: string) => void;
  /** Operator-proxy egress fallback controls (tests). Default: process env. */
  proxyEnv?: NodeJS.ProcessEnv;
  proxyFetchImpl?: typeof fetch;
}

export interface SearchApiFetchResult {
  ok: boolean;
  status: number;
  headers: Record<string, string>;
  text: string;
  /** Parse the (already size-capped) body as JSON. Throws on bad JSON. */
  json<T>(): T;
  transport: 'dns_pinned' | 'injected_unpinned' | 'proxy_unpinned';
  /** True only when the pinned transport attested every hop. */
  fetchReady: boolean;
  /** Final host only — full URLs can carry query-string API keys. */
  finalHost: string;
  hops: number;
  disclosure: string;
}

/**
 * Batch 79 owner fix (batch78 hunt #1): the old redactor replaced
 * only the word after "authorization:" — for the canonical
 * "Authorization: Bearer <token>" echo that word IS "Bearer", so
 * the token itself shipped. It also shipped guarantee/clearance
 * and phone-shaped text (any digit script, or spelled out)
 * verbatim, threw on non-string input, and was unbounded.
 * Now: the bearer token itself is redacted (header and bare
 * forms), key/secret values are redacted, invisible/bidi
 * controls are stripped before screening, any remaining
 * guarantee/clearance/phone/email-shaped text withholds the
 * whole string, input is bounded, and non-string input fails
 * closed with the withheld marker instead of throwing.
 */
export const REDACT_SEARCH_MAX_CHARS = 10_000;
const REDACT_WITHHELD = '[redacted: sensitive detail withheld]';
const INVISIBLE79 = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/g;
const DIGIT_BASES79 = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits79 = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES79) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED79 = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const sensitiveText79 = (t: string): boolean => {
  const folded = foldDigits79(t);
  // Valid IPv4 dotted-quads in transport detail are not phones.
  const scan = folded.replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g,
    (m) => m.split('.').every((o) => Number(o) <= 255) ? '0' : m);
  return /\bguarante\w*|guar[a4]nte\w*/i.test(t)
    || /\bclearance\b|\b(all rights cleared|rights[-\s]cleared|rights-clear|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared)\b/i.test(t)
    || SPELLED79.test(t)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    || (scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
};

/** Redact key/token/secret values and bearer tokens; withhold sensitive text. */
export function redactSearchSecrets(text: string): string {
  // Fail closed, never throw: non-strings (incl. objects with a
  // throwing toString/getter-shaped payloads) are never coerced.
  if (typeof text !== 'string') return REDACT_WITHHELD;
  try {
    const truncated = text.length > REDACT_SEARCH_MAX_CHARS;
    const bounded = (truncated ? text.slice(0, REDACT_SEARCH_MAX_CHARS) : text)
      .replace(INVISIBLE79, ' ');
    const redacted = bounded
      // Authorization header, with or without the Bearer scheme:
      // the credential after the scheme is what must not ship.
      .replace(/(authorization\s*[:=]\s*["']?)(?:bearer\s+)?[^\s"',;]+/gi, '$1[redacted]')
      // Bare bearer echoes anywhere in the text.
      .replace(/\bbearer\s*[:=]?\s*[^\s"',;]+/gi, 'Bearer [redacted]')
      // Sensitive header echoes (x-api-key: ..., cookie: ...).
      .replace(/\b((?:x-)?api[_-]?key|x-auth-token|xi-api-key|cookie)\s*[:=]\s*["']?[^\s"',;]+/gi, '$1: [redacted]')
      // Query-string secrets.
      .replace(/([?&](?:key|api[_-]?key|token|access[_-]?token|secret|password)=)[^&\s"']+/gi, '$1[redacted]')
      // JSON / form-ish secret assignments in error bodies.
      .replace(/\b((?:api[_-]?key|access[_-]?token|secret|password)["']?\s*[:=]\s*["']?)[^\s"',;&}]+/gi, '$1[redacted]');
    if (sensitiveText79(redacted)) return REDACT_WITHHELD;
    return truncated ? `${redacted} [truncated]` : redacted;
  } catch {
    return REDACT_WITHHELD;
  }
}

/**
 * Wrap a pinned connector so credential headers / sensitive query
 * params are stripped whenever the pinned hop's host changes,
 * regardless of dnsPin's narrower built-in strip list. The strip
 * LATCHES: dnsPin carries its own hop headers (still holding
 * shape-only credentials it did not strip), so after the first
 * cross-host hop every later hop strips too — credentials never
 * re-attach on A->B->A or on a same-host B->B hop after crossing.
 * Same-host hops before any crossing pass through untouched.
 */
export function createCredentialStrippingConnector(
  connector: PinnedConnector,
): PinnedConnector {
  let prevHost: string | null = null;
  let stripped = false;
  return async (req) => {
    const host = (req.sniServername || '').toLowerCase().replace(/\.$/, '');
    let { headers, path } = req;
    if (prevHost !== null && host !== prevHost) stripped = true;
    if (stripped) {
      headers = stripCredentialHeaders(headers);
      try {
        const parsed = new URL(path, 'https://placeholder.invalid');
        stripSensitiveQueryParams(parsed);
        path = `${parsed.pathname}${parsed.search}`;
      } catch { /* unparseable path: dnsPin built it; leave as-is */ }
    }
    prevHost = host;
    return connector({ ...req, headers, path });
  };
}

/**
 * URL-text re-validation for one injected-fetch redirect hop. This is
 * deliberately weaker than pinning (no resolution) and the result
 * disclosure says so; it exists so an injected transport still
 * cannot be steered to http/localhost/private-literal targets.
 */
function injectedHopBlock(rawUrl: string): string | null {
  let parsed: URL;
  try { parsed = new URL(rawUrl); } catch { return 'unparseable URL'; }
  if (parsed.protocol !== 'https:') return `protocol "${parsed.protocol}" is not https`;
  if (parsed.username || parsed.password) return 'URL carries credentials';
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  if (!host) return 'empty host';
  if (host === 'localhost' || host.endsWith('.localhost')) return `host "${host}" is localhost`;
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home.arpa')) {
    return `host "${host}" is a local/internal name`;
  }
  const literalFamily: 4 | 6 | null = /^\d+\.\d+\.\d+\.\d+$/.test(host) ? 4 : host.includes(':') ? 6 : null;
  if (literalFamily) {
    const reason = ipPinBlockReason(host, literalFamily);
    if (reason) return `IP-literal host ${host} is in the ${reason}`;
  }
  return null;
}

async function readInjectedBody(resp: Response, maxBytes: number, label: string): Promise<string> {
  // Real Responses expose text(); older test doubles may expose only
  // json()/arrayBuffer(). Read once, cap whatever shape arrives.
  let text: string;
  if (typeof resp.text === 'function') {
    text = await resp.text();
  } else if (typeof resp.json === 'function') {
    // Doubles without text() (batch32 fakeResponse) carry the payload
    // in json(); their arrayBuffer() is an empty stub, so json wins.
    text = JSON.stringify(await resp.json()) ?? '';
  } else if (typeof resp.arrayBuffer === 'function') {
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new Error(`${label} search body exceeds ${maxBytes}-byte cap — refused, not truncated`);
    }
    text = buf.toString('utf8');
  } else {
    throw new Error(`${label} search response exposes no readable body`);
  }
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    throw new Error(`${label} search body exceeds ${maxBytes}-byte cap — refused, not truncated`);
  }
  return text;
}

/**
 * Fetch one search-API URL. HTTP error statuses RETURN (callers own
 * their HTTP-failure notes, e.g. YouTube quota detail); transport
 * failures (pinned block, timeout, injected throw, unsafe redirect)
 * THROW with a redacted, label-prefixed message so existing
 * circuit-breaker / fallthrough handling keeps working.
 */
export async function fetchSearchApi(
  url: string,
  opts: SearchApiFetchOptions,
): Promise<SearchApiFetchResult> {
  // Batch 82: getter-safe option reads; the label is screened and
  // bounded before it can ride into any disclosure/throw (a
  // guarantee/phone/Bearer/control label is withheld whole, never
  // echoed), timeout/maxBytes are finite integers within caps.
  let rawLabel: unknown; let timeoutMs: unknown; let rawMaxBytes: unknown;
  try {
    rawLabel = opts?.label; timeoutMs = opts?.timeoutMs; rawMaxBytes = opts?.maxBytes;
  } catch { rawLabel = undefined; timeoutMs = undefined; rawMaxBytes = undefined; }
  const label = typeof rawLabel === 'string'
    && rawLabel.trim() === rawLabel && rawLabel.length > 0
    && rawLabel.length <= SEARCH_API_LABEL_MAX_CHARS
    && !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/u.test(rawLabel)
    && !sensitiveText79(rawLabel)
    && redactSearchSecrets(rawLabel) === rawLabel
    ? rawLabel : 'Search API (label withheld)';
  const maxBytes = rawMaxBytes ?? SEARCH_API_MAX_BYTES;
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs)
    || timeoutMs <= 0 || timeoutMs > SEARCH_API_MAX_TIMEOUT_MS) {
    throw new Error(`${label} search timeout is outside the finite 1..${SEARCH_API_MAX_TIMEOUT_MS}ms bound (withheld)`);
  }
  if (typeof maxBytes !== 'number' || !Number.isInteger(maxBytes)
    || maxBytes <= 0 || maxBytes > SEARCH_API_MAX_BYTES_CAP) {
    throw new Error(`${label} search maxBytes cap invalid (withheld)`);
  }
  if (typeof url !== 'string' || !url || url.length > 8192) {
    throw new Error(`${label} search URL blocked before fetch: invalid URL (withheld)`);
  }
  const initialBlock = injectedHopBlock(url);
  if (initialBlock) {
    throw new Error(`${label} search URL blocked before fetch: ${initialBlock}`);
  }

  if (!opts.fetchImpl) {
    const pinned = await fetchPinnedHttps({
      url,
      resolver: opts.pinnedResolver,
      // Wrapped (batch81): shape-based credential strip on every
      // cross-host pinned hop, beyond dnsPin's narrower list,
      // latched so credentials never re-attach.
      connector: createCredentialStrippingConnector(
        opts.pinnedConnector ?? defaultPinnedConnector,
      ),
      headers: (() => { try { return opts.headers; } catch { return undefined; } })(),
      maxBytes,
      timeoutMs,
    });
    if (!pinned.fetchReady || !pinned.body) {
      // 15 Dec 2026 sourcing fix: operator-proxy fake-IP DNS
      // (198.18/15) blocks every pinned fetch on this machine.
      // Narrow disclosed fallback via the operator proxy — only
      // on a fake-IP block, only with proxy env set, never when a
      // test injected resolver/connector. fetchReady stays false.
      const proxyEligible = !opts.pinnedConnector
        && fakeIpPinBlock(pinned.blocks)
        && operatorProxyConfigured(opts.proxyEnv ?? process.env);
      if (proxyEligible) {
        const proxied = await fetchViaOperatorProxy({
          url,
          label: `${label} search`,
          headers: (() => { try { return opts.headers; } catch { return undefined; } })(),
          timeoutMs,
          maxBytes,
          fetchImpl: opts.proxyFetchImpl,
        });
        const text = proxied.body.toString('utf8');
        opts.onDisclosure?.(proxied.disclosure);
        return {
          ok: proxied.status >= 200 && proxied.status < 300,
          status: proxied.status,
          headers: proxied.headers,
          text,
          json<T>() { return JSON.parse(text) as T; },
          transport: 'proxy_unpinned',
          fetchReady: false,
          finalHost: proxied.finalHost,
          hops: proxied.hops,
          disclosure: proxied.disclosure,
        };
      }
      const detail = redactSearchSecrets(pinned.blocks.join('; ') || 'pinned transport refused');
      throw new Error(`${label} search blocked by DNS-pinned transport: ${detail}`);
    }
    let finalHost = '';
    try { finalHost = new URL(pinned.finalUrl).hostname; } catch { finalHost = 'unknown host'; }
    const disclosure =
      `${label} search DNS-pinned (${pinned.hops.length} hop(s), final host ${finalHost}); ` +
      'fetchReady attested by the pinned transport. Licence untouched; approval gate applies.';
    opts.onDisclosure?.(disclosure);
    const text = Buffer.from(pinned.body).toString('utf8');
    return {
      ok: pinned.status !== null && pinned.status >= 200 && pinned.status < 300,
      status: pinned.status ?? 0,
      headers: pinned.headers,
      text,
      json<T>() { return JSON.parse(text) as T; },
      transport: 'dns_pinned',
      fetchReady: true,
      finalHost,
      hops: pinned.hops.length,
      disclosure,
    };
  }

  // Injected transport: manual redirect loop, re-validated per hop,
  // sensitive headers stripped cross-host, disclosed unpinned.
  let currentUrl = url;
  let headers: Record<string, string> = { ...((() => { try { return opts.headers; } catch { return undefined; } })() ?? {}) };
  // Latched once a cross-host hop strips credentials: sensitive
  // query/fragment params strip on every later redirect too, so
  // nothing re-attaches on A->B->A or B->B after crossing.
  let credentialsStripped = false;
  const seen = new Set<string>();
  for (let hop = 0; hop <= DNS_MAX_REDIRECTS; hop++) {
    if (seen.has(currentUrl)) {
      throw new Error(`${label} search redirect loop at hop ${hop} (injected transport, unpinned)`);
    }
    seen.add(currentUrl);
    const resp = await opts.fetchImpl(currentUrl, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const location = resp.headers?.get?.('location') ?? null;
    if (resp.status >= 300 && resp.status < 400 && location) {
      if (hop === DNS_MAX_REDIRECTS) {
        throw new Error(`${label} search redirect chain exceeds ${DNS_MAX_REDIRECTS}-redirect cap (injected transport, unpinned)`);
      }
      let next: URL;
      try { next = new URL(location, currentUrl); }
      catch { throw new Error(`${label} search redirect Location unparseable at hop ${hop} (injected transport, unpinned)`); }
      const block = injectedHopBlock(next.toString());
      if (block) {
        throw new Error(
          `${label} search redirect hop ${hop + 1} blocked: ${block} — not followed (injected transport, unpinned)`,
        );
      }
      if (next.hostname.toLowerCase().replace(/\.$/, '')
        !== new URL(currentUrl).hostname.toLowerCase().replace(/\.$/, '')) {
        credentialsStripped = true;
      }
      if (credentialsStripped) {
        // Cross-host (batch81): shape-matched credential headers
        // and sensitive query/fragment params strip; same-host
        // hops before any crossing keep them (intended recipient).
        headers = stripCredentialHeaders(headers);
        stripSensitiveQueryParams(next);
      }
      currentUrl = next.toString();
      continue;
    }
    const text = await readInjectedBody(resp, maxBytes, label);
    let finalHost = '';
    try { finalHost = new URL(currentUrl).hostname; } catch { finalHost = 'unknown host'; }
    const disclosure =
      `${label} search used an injected fetch (unpinned transport) — DNS pinning not proven ` +
      `for this search; fetchReady false. Redirect hops were URL-re-validated only.`;
    opts.onDisclosure?.(disclosure);
    const respHeaders: Record<string, string> = {};
    const contentType = resp.headers?.get?.('content-type');
    if (contentType) respHeaders['content-type'] = contentType;
    return {
      ok: resp.status >= 200 && resp.status < 300,
      status: resp.status,
      headers: respHeaders,
      text,
      json<T>() { return JSON.parse(text) as T; },
      transport: 'injected_unpinned',
      fetchReady: false,
      finalHost,
      hops: hop + 1,
      disclosure,
    };
  }
  throw new Error(`${label} search redirect chain exceeds ${DNS_MAX_REDIRECTS}-redirect cap (injected transport, unpinned)`);
}
