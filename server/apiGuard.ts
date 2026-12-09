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
 * this is a CSRF guard, not authentication.
 */
export interface ApiGuardInput {
  method: string;
  path: string;
  origin?: string | null;
  host?: string | null;
  secFetchSite?: string | null;
}

export type ApiGuardVerdict = { allowed: true } | { allowed: false; reason: string };

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function checkApiRequest(input: ApiGuardInput): ApiGuardVerdict {
  if (!input.path.startsWith('/api/')) return { allowed: true };
  if (!MUTATING.has(input.method.toUpperCase())) return { allowed: true };

  if ((input.secFetchSite ?? '').toLowerCase() === 'cross-site') {
    return { allowed: false, reason: 'Cross-site request to the ProofCut API was blocked.' };
  }

  const origin = input.origin?.trim();
  if (!origin) return { allowed: true };
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return { allowed: false, reason: 'Request with an invalid Origin was blocked.' };
  }
  const host = input.host?.trim();
  if (!host || originHost.toLowerCase() !== host.toLowerCase()) {
    return {
      allowed: false,
      reason: 'Cross-origin request to the ProofCut API was blocked. Open ProofCut itself to make changes.',
    };
  }
  return { allowed: true };
}
