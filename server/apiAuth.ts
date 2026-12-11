/**
 * API token gate for non-loopback binds (Round 3).
 *
 * Deployment shapes:
 * - Desktop (PROOFCUT_DESKTOP=1): W4's per-launch desktop token already
 *   gates mutations; this gate steps aside so that flow keeps working.
 * - Loopback bind (local dev): open, as before.
 * - Non-loopback bind (LAN / hosted / container preview): if
 *   PROOFCUT_API_TOKEN is set, every /api request must present it
 *   (Authorization: Bearer <token> or x-proofcut-api-token header),
 *   compared in constant time. Reads are gated too — workspaces are
 *   private data, not just mutations.
 * - Non-loopback with NO token set: allowed only because hosted previews
 *   (AI Studio) are platform-gated and would break otherwise; the server
 *   logs a loud warning at startup. Set PROOFCUT_REQUIRE_API_TOKEN=1 to
 *   fail closed instead (503 until a token is configured).
 *
 * The token value is never logged, returned, or stored.
 */
import { timingSafeEqual } from 'crypto';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost', '[::1]']);

export function isLoopbackHost(host: string): boolean {
  return LOOPBACK_HOSTS.has(host.trim().toLowerCase());
}

export function constantTimeTokenEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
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
  /** PROOFCUT_REQUIRE_API_TOKEN=1: fail closed when no token configured. */
  requireToken?: boolean;
  /** Explicit opt-out for platform-gated previews only. */
  allowUnauthenticated?: boolean;
  method: string;
  path: string;
  authorization?: string;
  headerToken?: string;
}

export type ApiTokenVerdict =
  | { allowed: true; warning?: string }
  | { allowed: false; status: 401 | 503; code: string; reason: string };

export function checkApiToken(input: ApiTokenInput): ApiTokenVerdict {
  if (!input.path.startsWith('/api/')) return { allowed: true };
  if (input.method.toUpperCase() === 'GET' && input.path === '/api/health/live') return { allowed: true };
  if (input.desktopMode) return { allowed: true }; // W4 desktop token gates mutations
  if (isLoopbackHost(input.bindHost)) return { allowed: true };

  const expected = input.apiToken?.trim() ?? '';
  if (!expected) {
    // requireToken is an explicit fail-closed order: it wins over the
    // platform-preview opt-out if both are set by mistake.
    if (input.requireToken || !input.allowUnauthenticated) {
      return {
        allowed: false,
        status: 503,
        code: 'API_TOKEN_NOT_CONFIGURED',
        reason: 'ProofCut is reachable beyond this computer but no API token is configured. Set PROOFCUT_API_TOKEN in the server environment.',
      };
    }
    return {
      allowed: true,
      warning:
        'ProofCut API is bound beyond loopback with no PROOFCUT_API_TOKEN set. ' +
        'Anyone who can reach this port can read and change workspaces. ' +
        'Set PROOFCUT_API_TOKEN (and PROOFCUT_REQUIRE_API_TOKEN=1 to fail closed).',
    };
  }

  const bearer = input.authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  const presented = bearer || input.headerToken?.trim() || '';
  if (presented && constantTimeEqual(presented, expected)) return { allowed: true };
  return {
    allowed: false,
    status: 401,
    code: 'API_TOKEN_REQUIRED',
    reason: 'This ProofCut server requires an API token. Send it as Authorization: Bearer <token>.',
  };
}
