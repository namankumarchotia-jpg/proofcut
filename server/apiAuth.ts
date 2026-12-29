/**
 * API token gate for non-loopback binds (Round 3).
 *
 * Deployment shapes:
 * - Loopback bind (local dev / desktop shell): open, as before; the
 *   W4 per-launch desktop token still gates desktop mutations.
 * - Non-loopback bind (LAN / hosted / container preview): every /api
 *   request must present PROOFCUT_API_TOKEN (Authorization: Bearer
 *   <token> or x-proofcut-api-token header), compared in constant
 *   time. Reads are gated too — workspaces are private data.
 * - Batch 77 (batch76 hunt #3): desktopMode must not open a
 *   non-loopback bind. Previously desktopMode short-circuited this
 *   gate before the bind check, so a desktop process bound to
 *   0.0.0.0/LAN served /api with no API token even when
 *   PROOFCUT_REQUIRE_API_TOKEN=1. Desktop mode and the former
 *   explicit PROOFCUT_ALLOW_UNAUTHENTICATED_API opt-out still
 *   opens a preview bind with a loud warning, but requireToken
 *   wins over it; otherwise no token = 503 on /api (the
 *   GET /api/health/live liveness probe stays open). Personal local
 *   use binds HOST=127.0.0.1 and needs no token.
 * - Boot and per-request checks share apiTokenEnvInput() so the
 *   startup warning can never disagree with the live gate.
 * - Getter/corrupt inputs fail closed, never throw; boot messages
 *   never echo an unbounded or sensitive bind host/reason.
 *
 * The token value is never logged, returned, or stored.
 */
import { timingSafeEqual } from 'crypto';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost', '[::1]']);

export function isLoopbackHost(host: string): boolean {
  // Corrupt bind host is never assumed loopback (batch 39); a
  // throwing/oversize input is corrupt, not loopback (batch 77).
  try {
    return typeof host === 'string' && host.length <= 512
      && LOOPBACK_HOSTS.has(host.trim().toLowerCase());
  } catch {
    return false;
  }
}

const INVISIBLE_CHARS =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/;

/**
 * Batch 39 (batch38 hunt #2): normalize the request path inside the
 * gate itself, so a caller that forgets to normalize cannot open a
 * bypass — bare '/api' (the server normalizer collapses '/api/' to
 * '/api', which the old startsWith('/api/') missed, allowing
 * non-loopback no-token access), '//api/x', '/API/x', '/api%2fx',
 * '/api\\x' and dot-segment forms all read as the API path they
 * route to. Returns null on corrupt/undecodable/invisible input.
 */
export function normalizeApiGatePath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw || raw.length > 2048 || INVISIBLE_CHARS.test(raw)) {
    return null;
  }
  let p = raw.split(/[?#]/)[0];
  for (let i = 0; i < 3; i++) {
    try {
      const decoded = decodeURIComponent(p);
      if (decoded === p) break;
      p = decoded;
    } catch {
      return null;
    }
  }
  if (INVISIBLE_CHARS.test(p)) return null;
  const segs: string[] = [];
  for (const seg of p.replace(/\\/g, '/').split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') { segs.pop(); continue; }
    segs.push(seg);
  }
  return `/${segs.join('/')}`.toLowerCase();
}

export function constantTimeTokenEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  if (a.length > 4096 || b.length > 4096) return false;
  const ha = Buffer.from(a); const hb = Buffer.from(b);
  return ha.length === hb.length && timingSafeEqual(ha, hb);
}
function constantTimeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export interface ApiTokenInput {
  bindHost: string;
  desktopMode: boolean;
  /** PROOFCUT_API_TOKEN value; empty/undefined = not configured. */
  apiToken?: string;
  /** Retained for config compatibility; non-loopback always requires a token. */
  requireToken?: boolean;
  /** Retained for config compatibility; no longer opens a non-loopback bind. */
  allowUnauthenticated?: boolean;
  method: string;
  path: string;
  authorization?: string;
  headerToken?: string;
}

export type ApiTokenVerdict =
  | { allowed: true; warning?: string }
  | { allowed: false; status: 401 | 503; code: string; reason: string };

/** Single source of truth for env-derived gate config (boot + requests). */
export function apiTokenEnvInput(env: NodeJS.ProcessEnv, bindHost: string) {
  try {
    return {
      bindHost,
      desktopMode: env.PROOFCUT_DESKTOP === '1',
      apiToken: env.PROOFCUT_API_TOKEN,
      requireToken: env.PROOFCUT_REQUIRE_API_TOKEN === '1',
      allowUnauthenticated: env.PROOFCUT_ALLOW_UNAUTHENTICATED_API === '1',
    };
  } catch {
    // A throwing env record is corrupt config: fail closed.
    return {
      bindHost,
      desktopMode: false,
      apiToken: undefined,
      requireToken: true,
      allowUnauthenticated: false,
    };
  }
}

const SENSITIVE_ECHO = /guarantee[ds]?|all rights cleared|rights cleared|fully cleared|[\w.+-]+@[\w-]+\.[\w.]+/i;
const phoneLike = (text: string): boolean =>
  (text.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);

/** Bind host safe to log: short host-shaped label only, else redacted. */
function safeBindHostLabel(bindHost: unknown): string {
  try {
    if (typeof bindHost !== 'string') return '[redacted bind host]';
    const host = bindHost.trim();
    if (!host || host.length > 64 || !/^[A-Za-z0-9.:[\]-]+$/.test(host)
      || SENSITIVE_ECHO.test(host) || phoneLike(host)
      || host.replace(/\D/g, '').length >= 9) {
      return '[redacted bind host]';
    }
    return host;
  } catch {
    return '[redacted bind host]';
  }
}

/** Verdict text safe to log: bounded, no invisible/sensitive echo. */
function safeVerdictText(text: unknown, fallback: string): string {
  try {
    if (typeof text !== 'string') return fallback;
    const clean = text
      .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || clean.length > 300 || SENSITIVE_ECHO.test(clean) || phoneLike(clean)) {
      return fallback;
    }
    return clean;
  } catch {
    return fallback;
  }
}

/** Loud, actionable startup line for the boot verdict (null = silent). */
export function apiTokenBootMessage(verdict: ApiTokenVerdict, bindHost: string): string | null {
  let allowed: unknown;
  let warning: unknown;
  let reason: unknown;
  try {
    if (!verdict || typeof verdict !== 'object') throw new Error('corrupt verdict');
    allowed = verdict.allowed;
    warning = (verdict as { warning?: unknown }).warning;
    reason = (verdict as { reason?: unknown }).reason;
  } catch {
    allowed = false;
    warning = undefined;
    reason = undefined;
  }
  if (allowed === true) {
    if (warning === undefined || warning === null || warning === '') return null;
    return `[security] ${safeVerdictText(warning, 'API token gate warning withheld (corrupt warning text).')}`;
  }
  const safeReason = safeVerdictText(
    reason,
    'ProofCut is reachable beyond this computer but no valid API token is configured.',
  );
  return (
    `[security] API token gate is CLOSED on bind ${safeBindHostLabel(bindHost)}: ${safeReason} ` +
    'Fix one of: set PROOFCUT_API_TOKEN, or bind HOST=127.0.0.1 for personal local use. ' +
    'Desktop mode does not open a non-loopback bind; only an explicit PROOFCUT_ALLOW_UNAUTHENTICATED_API=1 opt-out does, and PROOFCUT_REQUIRE_API_TOKEN=1 overrides it. ' +
    'Until then /api returns 503 (health check stays open).'
  );
}

export function checkApiToken(input: ApiTokenInput): ApiTokenVerdict {
  // Corrupt/getter input fails closed, never throws (batch 39/77).
  // Every field is snapshotted once inside the try so a throwing
  // getter on any field closes the gate instead of escaping.
  const invalid = (reason: string): ApiTokenVerdict => ({
    allowed: false, status: 503, code: 'API_AUTH_INPUT_INVALID', reason,
  });
  try {
    if (!input || typeof input !== 'object') return invalid('API token gate input is corrupt.');
    const snap = {
      bindHost: input.bindHost,
      desktopMode: input.desktopMode,
      apiToken: input.apiToken,
      requireToken: input.requireToken,
      allowUnauthenticated: input.allowUnauthenticated,
      method: input.method,
      path: input.path,
      authorization: input.authorization,
      headerToken: input.headerToken,
    };
    const path = normalizeApiGatePath(snap.path);
    if (path === null) return invalid('Request path is corrupt or undecodable; API access is closed.');
    const isApi = path === '/api' || path.startsWith('/api/');
    if (!isApi) return { allowed: true };
    if (typeof snap.method !== 'string' || !/^[A-Za-z][A-Za-z-]{0,19}$/.test(snap.method.trim())) {
      return invalid('Request method is corrupt; API access is closed.');
    }
    const method = snap.method.trim().toUpperCase();
    if (method === 'GET' && path === '/api/health/live') return { allowed: true };
    if (typeof snap.bindHost !== 'string' || !snap.bindHost.trim()
      || snap.bindHost.length > 255 || INVISIBLE_CHARS.test(snap.bindHost)) {
      return invalid('Bind host is missing or corrupt; loopback is never assumed.');
    }
    if (isLoopbackHost(snap.bindHost)) return { allowed: true };

    // Non-loopback: desktopMode alone never opens the bind, and
    // requireToken wins over every opt-out (batch76 hunt #3). The
    // explicit allowUnauthenticated opt-in remains for preview
    // hosts only when requireToken is not set.
    void snap.desktopMode;
    if (snap.allowUnauthenticated === true && snap.requireToken !== true) {
      return { allowed: true, warning: 'API bound beyond loopback with no PROOFCUT_API_TOKEN by explicit PROOFCUT_ALLOW_UNAUTHENTICATED_API opt-out.' };
    }
    const expected = typeof snap.apiToken === 'string' ? snap.apiToken.trim() : '';
    if (!expected || expected.length > 4096) {
      return {
        allowed: false,
        status: 503,
        code: 'API_TOKEN_NOT_CONFIGURED',
        reason: 'ProofCut is reachable beyond this computer but no API token is configured. Set PROOFCUT_API_TOKEN in the server environment.',
      };
    }

    const bearer = typeof snap.authorization === 'string' && snap.authorization.length <= 8192
      ? snap.authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim()
      : undefined;
    const presented = bearer
      || (typeof snap.headerToken === 'string' && snap.headerToken.length <= 4096
        ? snap.headerToken.trim() : '')
      || '';
    if (presented && presented.length <= 4096 && constantTimeEqual(presented, expected)) {
      return { allowed: true };
    }
    return {
      allowed: false,
      status: 401,
      code: 'API_TOKEN_REQUIRED',
      reason: 'This ProofCut server requires an API token. Send it as Authorization: Bearer <token>.',
    };
  } catch {
    return invalid('API token gate input is corrupt; API access is closed.');
  }
}
