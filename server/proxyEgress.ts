/**
 * Operator-proxy egress fallback (15 Dec 2026 sourcing fix).
 *
 * Root cause of the 15 Dec live-panel sourcing total failure: this
 * machine's egress is an operator HTTP(S) proxy with fake-IP DNS —
 * every hostname resolves into 198.18.0.0/15 (benchmarking range),
 * which the DNS-pinned transport correctly refuses as a
 * mixed/rebinding answer. Openverse, YouTube Data API, stock/BGM
 * downloads and provider probes therefore all blocked before
 * connect, while curl/browsers (proxy-aware) worked.
 *
 * This module is the narrow, disclosed escape hatch:
 * - Only when the OPERATOR set a proxy in the process environment
 *   (HTTPS_PROXY/https_proxy/ALL_PROXY/all_proxy). Never from
 *   request input, never a URL-supplied proxy.
 * - Only after the pinned transport blocked SPECIFICALLY on a
 *   fake-IP answer (198.18/15 benchmarking or 100.64/10 CGNAT
 *   shared-address) and on no other ground. A private/loopback/
 *   link-local/reserved answer still fails closed with no fallback:
 *   that is the rebinding shape pinning exists to stop.
 * - The fallback fetch is global fetch (runtime proxy handling:
 *   Bun honours proxy env natively; Node honours NODE_USE_ENV_PROXY).
 *   Redirects are followed manually, every hop re-validated
 *   (https only, no URL credentials, no localhost/local/internal
 *   names, no blocked IP-literal hosts), credential headers and
 *   sensitive query params strip latched on cross-host hops, body
 *   is size-capped while streaming.
 * - Honest labelling: transport 'proxy_unpinned', fetchReady false
 *   always. The proxy resolves and connects; DNS pinning is NOT
 *   proven for these fetches and the disclosure says so. Licence
 *   is untouched; approval gate applies.
 */
import {
  ipPinBlockReason,
  stripCredentialHeaders,
  stripSensitiveQueryParams,
  DNS_MAX_REDIRECTS,
} from './dnsPin';

export const PROXY_EGRESS_VERSION = 'proxy-egress-v1-2026-12-15';

const PROXY_ENV_NAMES = ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy'] as const;

/** True when the operator configured an egress proxy in env. Value never read out. */
export function operatorProxyConfigured(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  try {
    return PROXY_ENV_NAMES.some((name) => {
      const v = env?.[name];
      return typeof v === 'string' && v.trim().length > 0;
    });
  } catch {
    return false;
  }
}

/**
 * True only when every pinned-transport block is a fake-IP answer
 * (benchmarking 198.18/15 or CGNAT 100.64/10) — the signature of
 * proxy fake-IP DNS. Any other block (private, loopback, reserved,
 * redirect, attestation, timeout) is not eligible.
 */
export function fakeIpPinBlock(blocks: readonly string[]): boolean {
  if (!Array.isArray(blocks) || blocks.length === 0) return false;
  let sawFakeIp = false;
  for (const block of blocks) {
    if (typeof block !== 'string') return false;
    if (/benchmarking 198\.18\/15|CGNAT shared-address 100\.64\/10/.test(block)) {
      sawFakeIp = true;
      continue;
    }
    // The pinned plan appends this summary line to fake-IP blocks.
    if (/mixed\/rebinding answers fail closed/.test(block)) continue;
    return false;
  }
  return sawFakeIp;
}

/** URL-text validation for one proxy-egress hop (weaker than pinning, disclosed). */
export function proxyHopBlock(rawUrl: string): string | null {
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
  const literalFamily: 4 | 6 | null =
    /^\d+\.\d+\.\d+\.\d+$/.test(host) ? 4 : host.includes(':') ? 6 : null;
  if (literalFamily) {
    const reason = ipPinBlockReason(host, literalFamily);
    if (reason) return `IP-literal host ${host} is in the ${reason}`;
  }
  return null;
}

export interface ProxyEgressResult {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
  finalHost: string;
  hops: number;
  disclosure: string;
}

async function readCappedBody(
  resp: Response,
  maxBytes: number,
  label: string,
): Promise<Buffer> {
  const declared = Number(resp.headers?.get?.('content-length') || '0');
  if (declared > maxBytes) {
    throw new Error(
      `${label} body declares ${declared}B, over the ${maxBytes}-byte cap — refused, not truncated`,
    );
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
        throw new Error(
          `${label} body exceeds ${maxBytes}-byte cap — refused, not truncated`,
        );
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.byteLength > maxBytes) {
    throw new Error(
      `${label} body exceeds ${maxBytes}-byte cap — refused, not truncated`,
    );
  }
  return buf;
}

/**
 * Fetch via the operator proxy with manual, re-validated redirects.
 * Throws on transport failure / unsafe redirect / over-cap body;
 * HTTP error statuses return (callers own HTTP-failure notes).
 */
export async function fetchViaOperatorProxy(params: {
  url: string;
  label: string;
  headers?: Record<string, string>;
  method?: 'GET' | 'POST';
  body?: string;
  timeoutMs: number;
  maxBytes: number;
  /** Injectable fetch (tests). Default: global fetch (proxy-aware runtime). */
  fetchImpl?: typeof fetch;
}): Promise<ProxyEgressResult> {
  const { label, timeoutMs, maxBytes } = params;
  const method = params.method === 'POST' ? 'POST' : 'GET';
  const doFetch = params.fetchImpl ?? fetch;
  let currentUrl = params.url;
  let headers: Record<string, string> = { ...(params.headers ?? {}) };
  let credentialsStripped = false;
  const seen = new Set<string>();
  for (let hop = 0; hop <= DNS_MAX_REDIRECTS; hop++) {
    const block = proxyHopBlock(currentUrl);
    if (block) {
      throw new Error(`${label} proxy-egress hop ${hop} blocked: ${block} — not fetched`);
    }
    if (seen.has(currentUrl)) {
      throw new Error(`${label} proxy-egress redirect loop at hop ${hop}`);
    }
    seen.add(currentUrl);
    const resp = await doFetch(currentUrl, {
      method,
      headers,
      body: params.body,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const location = resp.headers?.get?.('location') ?? null;
    const status = typeof resp.status === 'number' ? resp.status : resp.ok ? 200 : 0;
    if (status >= 300 && status < 400 && location) {
      if (hop === DNS_MAX_REDIRECTS) {
        throw new Error(
          `${label} proxy-egress redirect chain exceeds ${DNS_MAX_REDIRECTS}-redirect cap`,
        );
      }
      if (method !== 'GET' && status !== 307 && status !== 308) {
        throw new Error(
          `${label} proxy-egress redirect HTTP ${status} for a ${method} request — only 307/308 preserve the method, blocked`,
        );
      }
      let next: URL;
      try { next = new URL(location, currentUrl); }
      catch {
        throw new Error(`${label} proxy-egress redirect Location unparseable at hop ${hop}`);
      }
      const nextBlock = proxyHopBlock(next.toString());
      if (nextBlock) {
        throw new Error(
          `${label} proxy-egress redirect hop ${hop + 1} blocked: ${nextBlock} — not followed`,
        );
      }
      if (next.hostname.toLowerCase().replace(/\.$/, '')
        !== new URL(currentUrl).hostname.toLowerCase().replace(/\.$/, '')) {
        credentialsStripped = true;
      }
      if (credentialsStripped) {
        headers = stripCredentialHeaders(headers);
        stripSensitiveQueryParams(next);
      }
      currentUrl = next.toString();
      continue;
    }
    const body = await readCappedBody(resp, maxBytes, label);
    let finalHost = 'unknown host';
    try { finalHost = new URL(currentUrl).hostname; } catch { /* keep */ }
    const respHeaders: Record<string, string> = {};
    for (const name of ['content-type', 'content-length']) {
      const v = resp.headers?.get?.(name);
      if (v) respHeaders[name] = v;
    }
    return {
      status,
      headers: respHeaders,
      body,
      finalHost,
      hops: hop + 1,
      disclosure:
        `${label} fetched via operator proxy egress (fake-IP DNS blocked the pinned ` +
        `transport; ${hop + 1} hop(s), final host ${finalHost}) — DNS pinning NOT proven ` +
        'for this fetch, fetchReady false. Redirect hops were URL-re-validated and ' +
        'credentials strip cross-host. Licence untouched; approval gate applies.',
    };
  }
  throw new Error(
    `${label} proxy-egress redirect chain exceeds ${DNS_MAX_REDIRECTS}-redirect cap`,
  );
}
