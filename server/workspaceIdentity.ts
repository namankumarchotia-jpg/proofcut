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
//
// Batch 38 (batch37 owner fix 1): paths/methods are normalized before
// any matching — percent-decoding (repeatedly), backslash folding and
// dot-segment collapse — so /api/%63reators/ws1,
// /api/review/../creators/ws1 and /api/creators/ws1/%61pproval-token
// can no longer slip past the prefix/owner-only checks tokenless or
// as a mere editor. Duplicate users, duplicate tokens shared between
// users, duplicate memberships and malformed entries are config
// ERRORS: the ambiguous entries are dropped, identityConfigured()
// stays true (fail closed, never silently back to the legacy open
// shape), and authorizeIdentity denies workspace routes until the
// config is fixed. A token that somehow matches two users resolves
// to nobody, never to the last one.
import { createHash, timingSafeEqual } from 'node:crypto';

export type WorkspaceRole = 'viewer' | 'editor' | 'owner';

export interface IdentityConfig {
  /** userId -> sha256 hex of token */
  tokenHashes: Map<string, string>;
  /** workspaceId -> userId -> role */
  memberships: Map<string, Map<string, WorkspaceRole>>;
  /** Config problems (duplicates/malformed). Non-empty = fail closed. */
  errors?: string[];
}

const INVISIBLE = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/;
// Batch 78 (batch77 hunt #1): identity ids are plain slugs, never
// phone-shaped (9+ digits in any script fold counts as digits via
// the slug charset itself — non-ASCII digit ids fail the slug), and
// tokens need real entropy length. Config size is bounded; getter
// env / missing cfg fail closed instead of throwing.
const ID_SLUG = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const validId = (v: unknown): v is string =>
  typeof v === 'string' && ID_SLUG.test(v) && v.replace(/\D/g, '').length < 9;
const validToken = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 16 && v.length <= 512
  && !/\s/.test(v) && !INVISIBLE.test(v);
const MAX_CONFIG_CHARS = 20_000;
const MAX_CONFIG_ENTRIES = 200;
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Normalize a request path for authorization matching: strip
 * query/hash, percent-decode until stable (bounded), fold
 * backslashes, collapse duplicate slashes and dot segments
 * (`.` dropped, `..` pops). Returns null for corrupt/undecodable/
 * invisible-character paths — callers must fail closed on null.
 * Case is preserved; route-word comparisons are case-insensitive
 * because Express routing is.
 */
export function normalizeIdentityPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw || raw.length > 2048 || INVISIBLE.test(raw)) return null;
  let p = raw.split(/[?#]/)[0];
  for (let i = 0; i < 8; i++) {
    let decoded: string;
    try { decoded = decodeURIComponent(p); } catch { return null; }
    if (decoded === p) break;
    p = decoded;
    if (i === 7) return null; // still changing: encoding-depth attack
  }
  if (INVISIBLE.test(p)) return null;
  p = p.replace(/\\/g, '/').split(/[?#]/)[0];
  const segs: string[] = [];
  for (const seg of p.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') { segs.pop(); continue; }
    segs.push(seg);
  }
  return `/${segs.join('/')}`;
}

export function parseIdentityConfig(env: {
  PROOFCUT_USER_TOKENS?: string;
  PROOFCUT_WORKSPACE_MEMBERS?: string;
}): IdentityConfig {
  const errors: string[] = [];
  const tokenHashes = new Map<string, string>();
  const memberships = new Map<string, Map<string, WorkspaceRole>>();
  let tokensRaw = '';
  let membersRaw = '';
  try {
    if (!isRec(env)) {
      return { tokenHashes, memberships, errors: ['identity config missing/corrupt — workspace access is closed'] };
    }
    const t = env.PROOFCUT_USER_TOKENS;
    const m = env.PROOFCUT_WORKSPACE_MEMBERS;
    if ((t !== undefined && typeof t !== 'string')
      || (m !== undefined && typeof m !== 'string')) {
      return { tokenHashes, memberships, errors: ['identity config corrupt (non-string entries) — workspace access is closed'] };
    }
    tokensRaw = t ?? '';
    membersRaw = m ?? '';
  } catch {
    return { tokenHashes, memberships, errors: ['identity config unreadable (throwing getter) — workspace access is closed'] };
  }
  const entryCount = (raw: string, sep: string) =>
    raw.split(sep).filter((part) => part.trim()).length;
  if (tokensRaw.length > MAX_CONFIG_CHARS || membersRaw.length > MAX_CONFIG_CHARS
    || entryCount(tokensRaw, ',') > MAX_CONFIG_ENTRIES
    || entryCount(membersRaw, ';') > MAX_CONFIG_ENTRIES) {
    return { tokenHashes, memberships, errors: ['identity config oversized — bounded config only, workspace access is closed'] };
  }
  const invalidUsers = new Set<string>();
  const tokenOwners = new Map<string, string>(); // hash -> first user
  for (const part of tokensRaw.split(',')) {
    if (!part.trim()) continue;
    const i = part.indexOf(':');
    const userId = i > 0 ? part.slice(0, i).trim() : '';
    const token = i > 0 ? part.slice(i + 1).trim() : '';
    if (!validId(userId) || !validToken(token)) {
      // No echo: a phone-shaped userId or weak token never prints.
      errors.push('malformed PROOFCUT_USER_TOKENS entry (expected slug user id and a token of 16+ chars)');
      if (validId(userId)) invalidUsers.add(userId);
      continue;
    }
    const hash = createHash('sha256').update(token).digest('hex');
    if (tokenHashes.has(userId) || invalidUsers.has(userId)) {
      errors.push('duplicate user in PROOFCUT_USER_TOKENS — entry dropped');
      tokenHashes.delete(userId);
      invalidUsers.add(userId);
      continue;
    }
    const other = tokenOwners.get(hash);
    if (other !== undefined && other !== userId) {
      errors.push('same token configured for two users — token dropped for both');
      tokenHashes.delete(other);
      invalidUsers.add(other);
      invalidUsers.add(userId);
      continue;
    }
    tokenOwners.set(hash, userId);
    tokenHashes.set(userId, hash);
  }

  const invalidMemberships = new Set<string>();
  for (const part of membersRaw.split(';')) {
    if (!part.trim()) continue;
    const fields = part.split(':').map((s) => s.trim());
    const [ws, user, role] = fields;
    if (fields.length !== 3 || !validId(ws) || !validId(user)
      || !['viewer', 'editor', 'owner'].includes(role ?? '')) {
      errors.push('malformed PROOFCUT_WORKSPACE_MEMBERS entry (expected workspace:user:role)');
      continue;
    }
    const key = `${ws}:${user}`;
    if (invalidMemberships.has(key) || memberships.get(ws)?.has(user)) {
      errors.push('duplicate membership — membership dropped');
      memberships.get(ws)?.delete(user);
      invalidMemberships.add(key);
      continue;
    }
    if (!tokenHashes.has(user)) {
      errors.push('membership names a user with no valid token — membership dropped');
      invalidMemberships.add(key);
      continue;
    }
    if (!memberships.has(ws)) memberships.set(ws, new Map());
    memberships.get(ws)!.set(user, role as WorkspaceRole);
  }
  if (membersRaw.trim() && !tokensRaw.trim()) {
    errors.push('PROOFCUT_WORKSPACE_MEMBERS set without PROOFCUT_USER_TOKENS — nobody can authenticate');
  }
  return { tokenHashes, memberships, errors };
}

export function identityConfigured(cfg: IdentityConfig): boolean {
  // A present-but-invalid config still counts as configured, so
  // callers enforce (and fail closed) instead of falling back to the
  // legacy unauthenticated local shape. Batch 78: a missing/corrupt
  // cfg (or throwing getters) also counts as configured — closed,
  // never the legacy open shape, never a throw.
  try {
    if (!isRec(cfg) || !(cfg.tokenHashes instanceof Map)
      || !(cfg.memberships instanceof Map)) return true;
    return cfg.tokenHashes.size > 0 || (cfg.errors?.length ?? 0) > 0;
  } catch { return true; }
}
const cfgCorrupt = (cfg: unknown): boolean => {
  try {
    return !isRec(cfg) || !(cfg.tokenHashes instanceof Map)
      || !(cfg.memberships instanceof Map);
  } catch { return true; }
};

/** Resolve a presented token to a user id, constant-time per candidate.
 *  A token matching more than one user is ambiguous and resolves to
 *  nobody (never last-wins). */
export function resolveIdentity(cfg: IdentityConfig, presented: string | undefined): string | null {
  if (cfgCorrupt(cfg) || !validToken(presented)) return null;
  const hash = createHash('sha256').update(presented).digest();
  let found: string | null = null;
  let matches = 0;
  for (const [userId, hex] of cfg.tokenHashes) {
    if (!validId(userId) || typeof hex !== 'string' || !/^[0-9a-f]{64}$/.test(hex)) continue;
    const expected = Buffer.from(hex, 'hex');
    if (expected.length === hash.length && timingSafeEqual(expected, hash)) {
      found = userId;
      matches++;
    }
  }
  return matches === 1 ? found : null;
}

export function roleFor(cfg: IdentityConfig, workspaceId: string, userId: string | null): WorkspaceRole | null {
  try {
    if (cfgCorrupt(cfg) || !validId(workspaceId) || !validId(userId)) return null;
    const role = cfg.memberships.get(workspaceId)?.get(userId) ?? null;
    return role === 'viewer' || role === 'editor' || role === 'owner' ? role : null;
  } catch { return null; }
}

export function workspacesFor(cfg: IdentityConfig, userId: string | null): string[] {
  try {
    if (cfgCorrupt(cfg) || !validId(userId)) return [];
    const out: string[] = [];
    for (const [ws, members] of cfg.memberships) {
      if (out.length >= MAX_CONFIG_ENTRIES) break;
      if (validId(ws) && members instanceof Map && members.has(userId)) out.push(ws);
    }
    return out;
  } catch { return []; }
}

export type IdentityVerdict =
  | { allowed: true; userId: string | null; role: WorkspaceRole | null }
  | { allowed: false; status: 401 | 403; code: string; reason: string };

/**
 * Authorize one request. `workspaceId` is the :id path segment when
 * the route is workspace-scoped, else null (list/create/health).
 * The normalized path is authoritative: a workspace segment in the
 * path is enforced even if the caller failed to extract it, and a
 * caller-supplied id that disagrees with the path is denied.
 */
export function authorizeIdentity(input: {
  cfg: IdentityConfig;
  presentedToken?: string;
  method: string;
  path: string;
  workspaceId: string | null;
}): IdentityVerdict {
  let cfg: IdentityConfig;
  try {
    if (!isRec(input)) {
      return { allowed: false, status: 403, code: 'IDENTITY_CONFIG_INVALID', reason: 'Workspace identity configuration is missing; workspace access is closed.' };
    }
    cfg = input.cfg;
    // Touch method/path/token getters once inside the guard.
    void input.method; void input.path; void input.presentedToken; void input.workspaceId;
  } catch {
    return { allowed: false, status: 403, code: 'IDENTITY_CONFIG_INVALID', reason: 'Workspace identity configuration is unreadable; workspace access is closed.' };
  }
  if (cfgCorrupt(cfg)) {
    // Health/review stay diagnosable even with a corrupt cfg.
    const n = normalizeIdentityPath(input.path);
    const l = (n ?? '').split('/').filter(Boolean).map((x) => x.toLowerCase());
    if (l.join('/') === 'api/health/live' || (l[0] === 'api' && l[1] === 'review')) {
      return { allowed: true, userId: null, role: null };
    }
    return { allowed: false, status: 403, code: 'IDENTITY_CONFIG_INVALID', reason: 'Workspace identity configuration is missing/corrupt; workspace access is closed.' };
  }
  if (!identityConfigured(cfg)) return { allowed: true, userId: null, role: null };

  const method = typeof input.method === 'string' ? input.method.trim().toUpperCase() : '';
  const normalized = normalizeIdentityPath(input.path);
  if (!/^[A-Z]+$/.test(method) || !normalized) {
    return { allowed: false, status: 403, code: 'IDENTITY_REQUEST_INVALID', reason: 'Request method/path could not be normalized for identity authorization.' };
  }
  const segs = normalized.split('/').filter(Boolean);
  const lower = segs.map((s) => s.toLowerCase());
  const isHealth = lower.join('/') === 'api/health/live';
  const isReview = lower[0] === 'api' && lower[1] === 'review';
  if (isHealth || isReview) return { allowed: true, userId: null, role: null };

  const isCreators = lower[0] === 'api' && lower[1] === 'creators';
  if (!isCreators) return { allowed: true, userId: null, role: null };

  if ((cfg.errors?.length ?? 0) > 0) {
    return { allowed: false, status: 403, code: 'IDENTITY_CONFIG_INVALID', reason: 'Workspace identity configuration is invalid (duplicate or malformed entries); workspace access is closed until it is fixed.' };
  }

  // Creator decision is capability-token scoped (handler enforces
  // creatorReviewGate for client actor and membership for internal).
  const isDecision = method === 'POST' && segs.length === 7
    && lower[3] === 'agency' && lower[4] === 'clips' && lower[6] === 'decision';
  if (isDecision) {
    const userId = resolveIdentity(cfg, input.presentedToken);
    return { allowed: true, userId, role: roleFor(cfg, segs[2], userId) };
  }

  const userId = resolveIdentity(cfg, input.presentedToken);
  if (!userId) {
    return { allowed: false, status: 401, code: 'IDENTITY_REQUIRED', reason: 'This ProofCut server requires a per-user identity token (Authorization: Bearer <user-token>).' };
  }
  const pathWorkspaceId = segs.length >= 3 ? segs[2] : null;
  if (input.workspaceId !== null && pathWorkspaceId !== null
    && input.workspaceId.toLowerCase() !== pathWorkspaceId.toLowerCase()) {
    return { allowed: false, status: 403, code: 'WORKSPACE_FORBIDDEN', reason: 'Workspace id in the path does not match the authorized workspace.' };
  }
  const workspaceId = input.workspaceId ?? pathWorkspaceId;
  // List (GET) / create (other methods) on /api/creators itself:
  // authenticated here; handler filters the list to memberships and
  // requires pre-configured owner membership for a created id.
  if (workspaceId === null) return { allowed: true, userId, role: null };

  const role = roleFor(cfg, workspaceId, userId);
  if (!role) {
    return { allowed: false, status: 403, code: 'WORKSPACE_FORBIDDEN', reason: 'Your identity is not a member of this workspace.' };
  }
  const readOnly = method === 'GET' || method === 'HEAD';
  if (role === 'viewer' && !readOnly) {
    return { allowed: false, status: 403, code: 'ROLE_FORBIDDEN', reason: 'Viewer role is read-only in this workspace.' };
  }
  const ownerOnly = lower.includes('approval-token')
    || (method === 'DELETE' && segs.length === 3);
  if (ownerOnly && role !== 'owner') {
    return { allowed: false, status: 403, code: 'ROLE_FORBIDDEN', reason: 'Only a workspace owner can issue creator approval tokens or delete the workspace.' };
  }
  return { allowed: true, userId, role };
}
