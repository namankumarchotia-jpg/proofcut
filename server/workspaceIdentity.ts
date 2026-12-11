// Workspace identity + membership (PR59 security closure).
//
// Before PR59 the only hosted credential was one shared API token:
// anyone holding it could read/change every workspace by guessing its
// id, and workspaces were enumerable via GET /api/creators. PR59 adds
// per-user identity tokens + explicit workspace membership:
//
//   PROOFCUT_USER_TOKENS="alice:<token>,bob:<token>"
//   PROOFCUT_WORKSPACE_MEMBERS="ws1:alice:owner;ws1:bob:viewer;ws2:carol:editor"
//
// When user tokens are configured, every /api/creators/:id/* request
// must present a known user token (Authorization: Bearer or
// x-proofcut-user-token) whose identity is a member of that workspace
// with a role sufficient for the method. Roles: viewer = read-only,
// editor = mutate, owner = mutate + issue creator approval tokens +
// delete workspace. Creator review links (/api/review/*) stay exempt:
// they are capability-token scoped to one clip. Health stays exempt.
//
// When NO user tokens are configured the legacy single-owner local
// shape is preserved (loopback/desktop/shared-token gates in
// apiAuth/apiGuard still apply) — identity is opt-in for hosted use,
// and docs say so honestly. Tokens are compared as SHA-256 hashes in
// constant time and never logged or returned.
import { createHash, timingSafeEqual } from 'node:crypto';

export type WorkspaceRole = 'viewer' | 'editor' | 'owner';

export interface IdentityConfig {
  /** userId -> sha256 hex of token */
  tokenHashes: Map<string, string>;
  /** workspaceId -> userId -> role */
  memberships: Map<string, Map<string, WorkspaceRole>>;
}

export function parseIdentityConfig(env: {
  PROOFCUT_USER_TOKENS?: string;
  PROOFCUT_WORKSPACE_MEMBERS?: string;
}): IdentityConfig {
  const tokenHashes = new Map<string, string>();
  for (const part of (env.PROOFCUT_USER_TOKENS ?? '').split(',')) {
    const i = part.indexOf(':');
    if (i <= 0) continue;
    const userId = part.slice(0, i).trim();
    const token = part.slice(i + 1).trim();
    if (userId && token) tokenHashes.set(userId, createHash('sha256').update(token).digest('hex'));
  }
  const memberships = new Map<string, Map<string, WorkspaceRole>>();
  for (const part of (env.PROOFCUT_WORKSPACE_MEMBERS ?? '').split(';')) {
    const [ws, user, role] = part.split(':').map((s) => s?.trim());
    if (!ws || !user || !['viewer', 'editor', 'owner'].includes(role ?? '')) continue;
    if (!memberships.has(ws)) memberships.set(ws, new Map());
    memberships.get(ws)!.set(user, role as WorkspaceRole);
  }
  return { tokenHashes, memberships };
}

export function identityConfigured(cfg: IdentityConfig): boolean {
  return cfg.tokenHashes.size > 0;
}

/** Resolve a presented token to a user id, constant-time per candidate. */
export function resolveIdentity(cfg: IdentityConfig, presented: string | undefined): string | null {
  if (!presented) return null;
  const hash = createHash('sha256').update(presented).digest();
  let found: string | null = null;
  for (const [userId, hex] of cfg.tokenHashes) {
    const expected = Buffer.from(hex, 'hex');
    if (expected.length === hash.length && timingSafeEqual(expected, hash)) found = userId;
  }
  return found;
}

export function roleFor(cfg: IdentityConfig, workspaceId: string, userId: string | null): WorkspaceRole | null {
  if (!userId) return null;
  return cfg.memberships.get(workspaceId)?.get(userId) ?? null;
}

export function workspacesFor(cfg: IdentityConfig, userId: string | null): string[] {
  if (!userId) return [];
  const out: string[] = [];
  for (const [ws, members] of cfg.memberships) if (members.has(userId)) out.push(ws);
  return out;
}

export type IdentityVerdict =
  | { allowed: true; userId: string | null; role: WorkspaceRole | null }
  | { allowed: false; status: 401 | 403; code: string; reason: string };

/**
 * Authorize one request. `workspaceId` is the :id path segment when
 * the route is workspace-scoped, else null (list/create/health).
 */
export function authorizeIdentity(input: {
  cfg: IdentityConfig;
  presentedToken?: string;
  method: string;
  path: string;
  workspaceId: string | null;
}): IdentityVerdict {
  const { cfg, method, path, workspaceId } = input;
  if (!identityConfigured(cfg)) return { allowed: true, userId: null, role: null };
  if (path === '/api/health/live' || path.startsWith('/api/review/')) {
    return { allowed: true, userId: null, role: null };
  }
  // Creator decision is capability-token scoped (handler enforces
  // creatorReviewGate for client actor and membership for internal).
  if (method.toUpperCase() === 'POST' && /^\/api\/creators\/[^/]+\/agency\/clips\/[^/]+\/decision$/.test(path)) {
    const userId = resolveIdentity(cfg, input.presentedToken);
    return { allowed: true, userId, role: workspaceId ? roleFor(cfg, workspaceId, userId) : null };
  }
  if (!path.startsWith('/api/creators')) return { allowed: true, userId: null, role: null };

  const userId = resolveIdentity(cfg, input.presentedToken);
  if (!userId) {
    return { allowed: false, status: 401, code: 'IDENTITY_REQUIRED', reason: 'This ProofCut server requires a per-user identity token (Authorization: Bearer <user-token>).' };
  }
  // List: authenticated; handler filters to memberships.
  if (workspaceId === null && method.toUpperCase() === 'GET') {
    return { allowed: true, userId, role: null };
  }
  // Create workspace: identity must already hold owner membership for
  // the requested id (checked by handler once body id is known) —
  // here we only require authentication.
  if (workspaceId === null) return { allowed: true, userId, role: null };

  const role = roleFor(cfg, workspaceId, userId);
  if (!role) {
    return { allowed: false, status: 403, code: 'WORKSPACE_FORBIDDEN', reason: 'Your identity is not a member of this workspace.' };
  }
  const readOnly = method.toUpperCase() === 'GET' || method.toUpperCase() === 'HEAD';
  if (role === 'viewer' && !readOnly) {
    return { allowed: false, status: 403, code: 'ROLE_FORBIDDEN', reason: 'Viewer role is read-only in this workspace.' };
  }
  const ownerOnly =
    path.includes('/approval-token') ||
    (method.toUpperCase() === 'DELETE' && /^\/api\/creators\/[^/]+$/.test(path));
  if (ownerOnly && role !== 'owner') {
    return { allowed: false, status: 403, code: 'ROLE_FORBIDDEN', reason: 'Only a workspace owner can issue creator approval tokens or delete the workspace.' };
  }
  return { allowed: true, userId, role };
}
