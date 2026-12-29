/**
 * Batch 34 lane C — DNS-pinned DOWNLOAD / probe fetch (bytes).
 *
 * Batch 31 pinned the stock-media download, batch 33 pinned the
 * search APIs (server/searchApiFetch.ts, text/JSON). The remaining
 * server fetch sites still used plain global fetch:
 * - BGM track download (server/bgmSourcing.ts downloadBgmCandidate)
 *   — redirect:'follow' with only a post-hoc URL-text check;
 * - Imgflip template catalogue (server/memeCard.ts fetchImgflipMemes);
 * - stock-vision thumbnail fetch (server/stockVision.ts
 *   fetchThumbnailDefault) — provider-supplied URLs, redirect follow;
 * - provider probes (server/providers.ts probeSingleProvider, plus
 *   the ElevenLabs balance probe in server/voiceChain.ts) — several
 *   carry API keys in headers or the query string, and a followed
 *   cross-host redirect would hand the key to the redirect target.
 *
 * This wrapper is the one route those calls now take:
 * - Default: fetchPinnedHttps — resolve, validate EVERY answer,
 *   connect only to the pinned address, Host/SNI = hostname, every
 *   redirect hop re-audited + re-resolved + re-pinned, downgrade /
 *   loop / over-cap blocked, sensitive headers AND sensitive query
 *   parameters stripped on cross-host hops. fetchReady is true ONLY
 *   on the pinned transport's attestation.
 * - Injected fetchImpl (tests): disclosed as UNPINNED in every
 *   result, fetchReady:false always. Redirects are followed manually
 *   hop by hop with URL re-validation (https, no credentials, no
 *   localhost/internal/private-literal host), sensitive headers and
 *   query parameters stripped cross-host, POST redirects followed
 *   only on 307/308 — but a URL-text check is not pinning and is
 *   never labelled as such.
 * - API keys never reach a disclosure, note or thrown message:
 *   labels + hosts only, transport blocks redacted before leaving.
 * - Body is size-capped by the caller; an over-cap or unattested
 *   body is refused, not truncated into a parse/write.
 *
 * Licence is untouched by transport safety; approval gate applies.
 * Tests inject resolver/connector/fetch — zero live network/quota.
 *
 * Batch 80 owner fix (batch79 hunt #1, WORST): credential stripping
 * was a fixed header/query name list, so x-goog-api-key,
 * x-rapidapi-key and auth=/sig= query secrets rode cross-host
 * redirects to the target; the label echoed guarantee/phone text
 * into disclosures, a raw injected-fetch throw propagated
 * guarantee/phone/Bearer text, and timeoutMs/maxBytes had no
 * upper bound. Now credential headers and sensitive query params
 * are matched by SHAPE (any api-key/auth/token/secret/cookie/
 * credential/signature-shaped name, Bearer/Basic/Digest-valued
 * headers) and stripped on every cross-host hop in BOTH
 * transports (the pinned connector is wrapped so the strip holds
 * even though dnsPin's own list is narrower), same-host hops keep
 * them, labels/disclosures/hosts/throw detail are screened
 * (guarantee/clearance/phone any script or spelled/email withheld
 * whole via redactSearchSecrets), and timeout/maxBytes are
 * bounded by sane caps that still fit every real caller
 * (120s; 256 MiB for the yt-dlp binary download).
 */
import {
  fetchPinnedHttps,
  ipPinBlockReason,
  defaultPinnedConnector,
  DNS_MAX_REDIRECTS,
  type DnsResolver,
  type PinnedConnector,
} from './dnsPin';
import {
  redactSearchSecrets, stripCredentialHeaders,
  stripSensitiveQueryParams, createCredentialStrippingConnector,
} from './searchApiFetch';
import {
  operatorProxyConfigured,
  fakeIpPinBlock,
  fetchViaOperatorProxy,
} from './proxyEgress';
// Batch81: credential shape matching moved to searchApiFetch as
// the single source both wrappers share; re-exported here so
// existing imports keep working.
export { isCredentialHeader, isSensitiveQueryParam } from './searchApiFetch';

export const PINNED_DOWNLOAD_FETCH_VERSION = 'pinned-download-v1-2026-12-14-batch34';
/** Sane upper bounds (batch80): no caller exceeds either today. */
export const PINNED_DOWNLOAD_MAX_TIMEOUT_MS = 120_000;
export const PINNED_DOWNLOAD_MAX_BYTES = 256 * 1024 * 1024;

export interface PinnedDownloadOptions {
  /** Human label for disclosures, e.g. "BGM download". Never a URL. */
  label: string;
  headers?: Record<string, string>;
  /** Default GET. POST exists for provider probes (Cardboard MCP). */
  method?: 'GET' | 'POST';
  body?: string;
  timeoutMs: number;
  maxBytes: number;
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

export interface PinnedDownloadResult {
  ok: boolean;
  status: number;
  headers: Record<string, string>;
  body: Buffer;
  text(): string;
  json<T>(): T;
  transport: 'dns_pinned' | 'injected_unpinned' | 'proxy_unpinned';
  /** True only when the pinned transport attested every hop. */
  fetchReady: boolean;
  /** Final host only — full URLs can carry query-string API keys. */
  finalHost: string;
  hops: number;
  disclosure: string;
}

// Credential shape matching / stripping / connector wrapping:
// shared from searchApiFetch (batch81 single source, latched so
// credentials never re-attach after a cross-host hop).

/**
 * Screened-error marker: errors this module composes (screened
 * label/host/detail only) pass through; any foreign throw
 * (injected fetch, body reader, getter options, disclosure sink)
 * is re-thrown with its detail screened, never verbatim.
 */
const SCREENED = Symbol('pinnedDownloadScreened');
function screenedError(message: string): Error {
  const err = new Error(message);
  (err as unknown as Record<symbol, boolean>)[SCREENED] = true;
  return err;
}
const isScreened = (err: unknown): boolean =>
  err instanceof Error
  && (err as unknown as Record<symbol, boolean>)[SCREENED] === true;

/** Foreign throw detail, screened + bounded; never throws itself. */
function safeErrorDetail(err: unknown): string {
  try {
    const raw = err instanceof Error ? err.message
      : typeof err === 'string' ? err : 'non-error throw';
    return redactSearchSecrets(raw).slice(0, 500);
  } catch {
    return '[redacted: sensitive detail withheld]';
  }
}

const GENERIC_LABEL = 'Pinned download';
/**
 * A label is disclosure text: anything non-string, over-long,
 * invisible/bidi-bearing, or guarantee/clearance/phone (any
 * script, spelled)/email/credential-shaped becomes the generic
 * label instead of echoing. Legit caller labels pass verbatim.
 */
function screenLabel(raw: unknown): string {
  if (typeof raw !== 'string') return GENERIC_LABEL;
  const label = raw.trim();
  if (!label || label.length > 120) return GENERIC_LABEL;
  if (redactSearchSecrets(label) !== label) return GENERIC_LABEL;
  return label;
}

/** Host for disclosure/finalHost; sensitive-shaped hosts withheld. */
function screenHost(host: string): string {
  return redactSearchSecrets(host) === host ? host : 'withheld host';
}

/** Whole-disclosure screen with a safe fallback wording. */
function screenDisclosure(text: string, fallback: string): string {
  return redactSearchSecrets(text) === text ? text : fallback;
}

/** URL-text re-validation for one injected-fetch hop (weaker than pinning, disclosed). */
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

async function readInjectedBody(resp: Response, maxBytes: number, label: string): Promise<Buffer> {
  // Streamed cap when a body stream exists; arrayBuffer/json doubles
  // (older test fakes) are capped after the read, same refusal.
  const declared = Number(resp.headers?.get?.('content-length') || '0');
  if (declared > maxBytes) {
    throw screenedError(`${label} body declares ${declared}B, over the ${maxBytes}-byte cap — refused, not truncated`);
  }
  if (resp.body && typeof resp.body.getReader === 'function') {
    const reader = resp.body.getReader();
    const chunks: Buffer[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw screenedError(`${label} body exceeds ${maxBytes}-byte cap — refused, not truncated`);
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  }
  if (typeof resp.arrayBuffer === 'function') {
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw screenedError(`${label} body exceeds ${maxBytes}-byte cap — refused, not truncated`);
    }
    // Some doubles stub arrayBuffer() empty and carry payload in json().
    if (buf.byteLength === 0 && typeof resp.json === 'function') {
      try {
        const text = JSON.stringify(await resp.json()) ?? '';
        if (Buffer.byteLength(text, 'utf8') > maxBytes) {
          throw screenedError(`${label} body exceeds ${maxBytes}-byte cap — refused, not truncated`);
        }
        return Buffer.from(text, 'utf8');
      } catch (err) {
        if (err instanceof Error && err.message.includes('byte cap')) throw err;
        return buf;
      }
    }
    return buf;
  }
  if (typeof resp.json === 'function' && typeof resp.text !== 'function') {
    // json()-only doubles (memeCard catalogue fakes).
    const text = JSON.stringify(await resp.json()) ?? '';
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw screenedError(`${label} body exceeds ${maxBytes}-byte cap — refused, not truncated`);
    }
    return Buffer.from(text, 'utf8');
  }
  if (typeof resp.text === 'function') {
    const text = await resp.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw screenedError(`${label} body exceeds ${maxBytes}-byte cap — refused, not truncated`);
    }
    return Buffer.from(text, 'utf8');
  }
  throw screenedError(`${label} response exposes no readable body`);
}

const hostOf = (url: string): string => {
  try { return new URL(url).hostname; } catch { return 'unknown host'; }
};

/**
 * Fetch one download/probe URL. HTTP error statuses RETURN (callers
 * own their HTTP-failure notes); transport failures (pinned block,
 * timeout, injected throw, unsafe redirect, over-cap body) THROW
 * with a redacted, label-prefixed message.
 */
export async function fetchPinnedDownload(
  url: string,
  opts: PinnedDownloadOptions,
): Promise<PinnedDownloadResult> {
  let label = GENERIC_LABEL;
  try {
    label = screenLabel(opts?.label);
    return await fetchPinnedDownloadInner(url, opts, label);
  } catch (err) {
    if (isScreened(err)) throw err;
    // Foreign throw (injected fetch, getter options, body reader,
    // disclosure sink): detail screened, never propagated verbatim.
    throw screenedError(
      `${label} fetch failed — transport detail screened: ${safeErrorDetail(err)}`,
    );
  }
}

async function fetchPinnedDownloadInner(
  url: string,
  opts: PinnedDownloadOptions,
  label: string,
): Promise<PinnedDownloadResult> {
  // Bounded sane caps (batch80); raw values never echoed (a
  // non-number timeout could carry guarantee/phone text).
  if (!Number.isFinite(opts.timeoutMs) || opts.timeoutMs <= 0
    || opts.timeoutMs > PINNED_DOWNLOAD_MAX_TIMEOUT_MS) {
    throw screenedError(
      `${label} timeoutMs outside sane bound 1..${PINNED_DOWNLOAD_MAX_TIMEOUT_MS}ms — refused before fetch`,
    );
  }
  if (!Number.isInteger(opts.maxBytes) || opts.maxBytes <= 0
    || opts.maxBytes > PINNED_DOWNLOAD_MAX_BYTES) {
    throw screenedError(
      `${label} maxBytes outside sane bound 1..${PINNED_DOWNLOAD_MAX_BYTES} bytes — refused before fetch`,
    );
  }
  if (typeof url !== 'string' || !url) {
    throw screenedError(`${label} URL blocked before fetch: unparseable URL`);
  }
  const initialBlock = injectedHopBlock(url);
  if (initialBlock) {
    throw screenedError(
      `${label} URL blocked before fetch: ${redactSearchSecrets(initialBlock)}`,
    );
  }
  // Normalised, never echoed raw: only POST is honoured.
  const method = opts.method === 'POST' ? 'POST' : 'GET';

  if (!opts.fetchImpl) {
    const pinned = await fetchPinnedHttps({
      url,
      method,
      body: opts.body,
      resolver: opts.pinnedResolver,
      // Wrapped (batch80): shape-based credential strip on every
      // cross-host pinned hop, beyond dnsPin's narrower list.
      connector: createCredentialStrippingConnector(
        opts.pinnedConnector ?? defaultPinnedConnector,
      ),
      headers: opts.headers,
      maxBytes: opts.maxBytes,
      timeoutMs: opts.timeoutMs,
    });
    if (!pinned.fetchReady || !pinned.body) {
      // 15 Dec 2026 sourcing fix: narrow disclosed operator-proxy
      // fallback on fake-IP DNS blocks only (see proxyEgress.ts).
      // fetchReady stays false; private/loopback answers never fall back.
      const proxyEligible = !opts.pinnedConnector
        && fakeIpPinBlock(pinned.blocks)
        && operatorProxyConfigured(opts.proxyEnv ?? process.env);
      if (proxyEligible) {
        const proxied = await fetchViaOperatorProxy({
          url,
          label,
          headers: opts.headers,
          method,
          body: opts.body,
          timeoutMs: opts.timeoutMs,
          maxBytes: opts.maxBytes,
          fetchImpl: opts.proxyFetchImpl,
        });
        const disclosure = screenDisclosure(
          proxied.disclosure,
          `${GENERIC_LABEL} fetched via operator proxy egress — DNS pinning NOT proven; fetchReady false. Licence untouched; approval gate applies.`,
        );
        opts.onDisclosure?.(disclosure);
        const body = proxied.body;
        return {
          ok: proxied.status >= 200 && proxied.status < 300,
          status: proxied.status,
          headers: proxied.headers,
          body,
          text: () => body.toString('utf8'),
          json<T>() { return JSON.parse(body.toString('utf8')) as T; },
          transport: 'proxy_unpinned',
          fetchReady: false,
          finalHost: screenHost(proxied.finalHost),
          hops: proxied.hops,
          disclosure,
        };
      }
      const detail = redactSearchSecrets(pinned.blocks.join('; ') || 'pinned transport refused');
      throw screenedError(`${label} blocked by DNS-pinned transport: ${detail}`);
    }
    const finalHost = screenHost(hostOf(pinned.finalUrl));
    const disclosure = screenDisclosure(
      `${label} DNS-pinned (${pinned.hops.length} hop(s), final host ${finalHost}); ` +
      'fetchReady attested by the pinned transport. Licence untouched; approval gate applies.',
      `${GENERIC_LABEL} DNS-pinned (${pinned.hops.length} hop(s), final host withheld); ` +
      'fetchReady attested by the pinned transport. Licence untouched; approval gate applies.',
    );
    opts.onDisclosure?.(disclosure);
    const body = Buffer.from(pinned.body);
    return {
      ok: pinned.status !== null && pinned.status >= 200 && pinned.status < 300,
      status: pinned.status ?? 0,
      headers: pinned.headers,
      body,
      text: () => body.toString('utf8'),
      json<T>() { return JSON.parse(body.toString('utf8')) as T; },
      transport: 'dns_pinned',
      fetchReady: true,
      finalHost,
      hops: pinned.hops.length,
      disclosure,
    };
  }

  // Injected transport: manual redirect loop, re-validated per hop,
  // sensitive headers/query stripped cross-host, disclosed unpinned.
  let currentUrl = url;
  let headers: Record<string, string> = { ...(opts.headers ?? {}) };
  // Latched after the first cross-host strip (batch81): sensitive
  // query/fragment params strip on every later redirect too.
  let credentialsStripped = false;
  const seen = new Set<string>();
  for (let hop = 0; hop <= DNS_MAX_REDIRECTS; hop++) {
    if (seen.has(currentUrl)) {
      throw screenedError(`${label} redirect loop at hop ${hop} (injected transport, unpinned)`);
    }
    seen.add(currentUrl);
    const resp = await opts.fetchImpl(currentUrl, {
      method,
      headers,
      body: opts.body,
      redirect: 'manual',
      signal: AbortSignal.timeout(opts.timeoutMs),
    });
    const location = resp.headers?.get?.('location') ?? null;
    // Older doubles omit status and carry only ok (memeCard fakes).
    const status = typeof resp.status === 'number' ? resp.status : resp.ok ? 200 : 0;
    if (status >= 300 && status < 400 && location) {
      if (hop === DNS_MAX_REDIRECTS) {
        throw screenedError(`${label} redirect chain exceeds ${DNS_MAX_REDIRECTS}-redirect cap (injected transport, unpinned)`);
      }
      if (method !== 'GET' && status !== 307 && status !== 308) {
        throw screenedError(
          `${label} redirect HTTP ${status} for a ${method} request — only 307/308 preserve the method, blocked (injected transport, unpinned)`,
        );
      }
      let next: URL;
      try { next = new URL(location, currentUrl); }
      catch { throw screenedError(`${label} redirect Location unparseable at hop ${hop} (injected transport, unpinned)`); }
      const block = injectedHopBlock(next.toString());
      if (block) {
        throw screenedError(
          `${label} redirect hop ${hop + 1} blocked: ${redactSearchSecrets(block)} — not followed (injected transport, unpinned)`,
        );
      }
      if (next.hostname.toLowerCase().replace(/\.$/, '')
        !== new URL(currentUrl).hostname.toLowerCase().replace(/\.$/, '')) {
        credentialsStripped = true;
      }
      if (credentialsStripped) {
        // Cross-host (batch80/81): shape-matched credential
        // headers and sensitive query/fragment params strip,
        // latched; same-host hops before any crossing keep them
        // (the intended recipient).
        headers = stripCredentialHeaders(headers);
        stripSensitiveQueryParams(next);
      }
      currentUrl = next.toString();
      continue;
    }
    const body = await readInjectedBody(resp, opts.maxBytes, label);
    const disclosure = screenDisclosure(
      `${label} used an injected fetch (unpinned transport) — DNS pinning not proven ` +
      'for this fetch; fetchReady false. Redirect hops were URL-re-validated only.',
      `${GENERIC_LABEL} used an injected fetch (unpinned transport) — DNS pinning not proven ` +
      'for this fetch; fetchReady false. Redirect hops were URL-re-validated only.',
    );
    opts.onDisclosure?.(disclosure);
    const respHeaders: Record<string, string> = {};
    for (const name of ['content-type', 'content-length']) {
      const v = resp.headers?.get?.(name);
      if (v) respHeaders[name] = v;
    }
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: respHeaders,
      body,
      text: () => body.toString('utf8'),
      json<T>() { return JSON.parse(body.toString('utf8')) as T; },
      transport: 'injected_unpinned',
      fetchReady: false,
      finalHost: screenHost(hostOf(currentUrl)),
      hops: hop + 1,
      disclosure,
    };
  }
  throw screenedError(`${label} redirect chain exceeds ${DNS_MAX_REDIRECTS}-redirect cap (injected transport, unpinned)`);
}
