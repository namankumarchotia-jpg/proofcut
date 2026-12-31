/**
 * Cross-site mutation guard for the local/desktop API.
 *
 * ProofCut's API has no session auth yet (tracked separately — it must not
 * be exposed to an untrusted network). What this guard does stop is the
 * drive-by case: any website open in the user's browser POSTing/DELETEing
 * to http://localhost:<port>/api/... (CSRF against the desktop/local
 * server, e.g. deleting a workspace or burning provider quota).
 *
 * Rule: a state-changing /api request that carries an Origin header must
 * be same-origin (Origin host === Host header), and Sec-Fetch-Site:
 * cross-site is rejected outright. Requests with no Origin (the app's own
 * same-origin fetches in some environments, curl, desktop shell) pass —
 * this is a CSRF guard, not authentication. A spoofed Host equal to the
 * Origin therefore still passes THIS layer by design; the token layers
 * (desktop/API token, workspace identity) are the authentication.
 *
 * Batch 37 owner fix: method and path are normalized before matching.
 * Express non-strict, case-insensitive routing reaches the same handler
 * for /%61pi/x, /API/X, /api//x, /api/x/ and /api/./x, and a method of
 * " POST " is still a POST once a proxy trims it — all of those used to
 * bypass the guard. Undecodable/corrupt paths and unknown methods on
 * /api fail closed.
 */
export interface ApiGuardInput {
  method: string;
  path: string;
  origin?: string | null;
  host?: string | null;
  forwardedHost?: string | null;
  allowedOrigin?: string | null;
  secFetchSite?: string | null;
}

export type ApiGuardVerdict = { allowed: true } | { allowed: false; reason: string };

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const KNOWN_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', ...MUTATING]);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u0000-\u001f\u007f]/;

/** Trim + uppercase a method; null when corrupt (not a plain token). */
export function normalizeRequestMethod(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const m = raw.trim().toUpperCase();
  return /^[A-Z][A-Z-]{0,19}$/.test(m) ? m : null;
}

/**
 * Canonical path for guard/rate matching: strip query/fragment,
 * percent-decode (bounded, repeated), backslashes to slashes, resolve
 * dot segments, collapse duplicate slashes, drop trailing slash,
 * lowercase (Express routing is case-insensitive). Null = corrupt /
 * undecodable — callers fail closed, never wave it through.
 */
export function normalizeRequestPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw || raw.length > 2048 || INVISIBLE.test(raw)) return null;
  let p = raw.split(/[?#]/)[0];
  for (let i = 0; i < 3; i++) {
    try {
      const d = decodeURIComponent(p);
      if (d === p) break;
      p = d;
    } catch {
      return null;
    }
  }
  if (INVISIBLE.test(p)) return null;
  p = p.replace(/\\/g, '/');
  const segments: string[] = [];
  for (const seg of p.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      segments.pop();
      continue;
    }
    segments.push(seg);
  }
  return `/${segments.join('/')}`.toLowerCase();
}

const normalizeHost = (host: string, scheme?: string): string | null => {
  const h = host.trim().toLowerCase();
  if (!h || h.length > 255 || INVISIBLE.test(h) || /[\s/@\\]/.test(h)) return null;
  // Strip a default port and a trailing root dot: localhost:80,
  // localhost. and localhost are the same host to the browser.
  let out = h.replace(/\.(?=:|$)/, '');
  if ((scheme === 'http:' && out.endsWith(':80')) || (scheme === 'https:' && out.endsWith(':443'))) {
    out = out.slice(0, out.lastIndexOf(':'));
  }
  return out;
};

export function checkApiRequest(rawInput: ApiGuardInput): ApiGuardVerdict {
  // Batch 77 (batch76 hunt #3): getter/corrupt inputs fail closed,
  // never throw. Snapshot every field once inside the try.
  let input: ApiGuardInput;
  try {
    if (!rawInput || typeof rawInput !== 'object') {
      return { allowed: false, reason: 'Request with a corrupt shape was blocked.' };
    }
    input = {
      method: rawInput.method,
      path: rawInput.path,
      origin: rawInput.origin,
      host: rawInput.host,
      forwardedHost: rawInput.forwardedHost,
      allowedOrigin: rawInput.allowedOrigin,
      secFetchSite: rawInput.secFetchSite,
    };
  } catch {
    return { allowed: false, reason: 'Request with a corrupt shape was blocked.' };
  }
  const path = normalizeRequestPath(input.path);
  if (path === null) {
    return { allowed: false, reason: 'Request with a corrupt path was blocked.' };
  }
  const isApi = path === '/api' || path.startsWith('/api/');
  if (!isApi) return { allowed: true };
  const method = normalizeRequestMethod(input.method);
  if (method === null || !KNOWN_METHODS.has(method)) {
    return { allowed: false, reason: 'Request with an unknown method to the ProofCut API was blocked.' };
  }
  if (!MUTATING.has(method)) return { allowed: true };

  const secFetchSite =
    typeof input.secFetchSite === 'string' ? input.secFetchSite.trim().toLowerCase() : '';
  if (secFetchSite === 'cross-site') {
    return { allowed: false, reason: 'Cross-site request to the ProofCut API was blocked.' };
  }
  if (secFetchSite && !['same-origin', 'same-site', 'none'].includes(secFetchSite)) {
    return { allowed: false, reason: 'Request with a corrupt Sec-Fetch-Site was blocked.' };
  }

  const origin = typeof input.origin === 'string' ? input.origin.trim() : '';
  if (!origin) return { allowed: true };
  if (origin.length > 2048) {
    return { allowed: false, reason: 'Request with an invalid Origin was blocked.' };
  }
  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return { allowed: false, reason: 'Request with an invalid Origin was blocked.' };
  }
  if (
    (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') ||
    originUrl.username ||
    originUrl.password ||
    INVISIBLE.test(origin)
  ) {
    return { allowed: false, reason: 'Request with an invalid Origin was blocked.' };
  }
  const originHost = normalizeHost(originUrl.host, originUrl.protocol);
  const host =
    typeof input.host === 'string' ? normalizeHost(input.host, originUrl.protocol) : null;
  const rawForwarded =
    typeof input.forwardedHost === 'string' &&
    input.forwardedHost.length <= 2048 &&
    !INVISIBLE.test(input.forwardedHost)
      ? input.forwardedHost.split(',')[0]
      : null;
  const forwardedHost = rawForwarded ? normalizeHost(rawForwarded, originUrl.protocol) : null;

  let allowedOriginNormalized: string | null = null;
  if (
    typeof input.allowedOrigin === 'string' &&
    input.allowedOrigin.length <= 2048 &&
    !INVISIBLE.test(input.allowedOrigin)
  ) {
    const trimmedAllowed = input.allowedOrigin.trim();
    if (trimmedAllowed) {
      try {
        const allowedUrl = new URL(trimmedAllowed);
        if (
          (allowedUrl.protocol === 'http:' || allowedUrl.protocol === 'https:') &&
          !allowedUrl.username &&
          !allowedUrl.password
        ) {
          allowedOriginNormalized = allowedUrl.origin;
        }
      } catch {
        allowedOriginNormalized = null;
      }
    }
  }

  const hostMatches = Boolean(originHost && host && originHost === host);
  const forwardedMatches = Boolean(originHost && forwardedHost && originHost === forwardedHost);
  const allowedOriginMatches = Boolean(
    allowedOriginNormalized && originUrl.origin === allowedOriginNormalized,
  );

  if (!hostMatches && !forwardedMatches && !allowedOriginMatches) {
    return {
      allowed: false,
      reason: 'Cross-origin request to the ProofCut API was blocked. Open ProofCut itself to make changes.',
    };
  }
  return { allowed: true };
}
