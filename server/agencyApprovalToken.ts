// Per-client approval tokens (Round 3, Worker 6 area): client approval is no
// longer a self-asserted actor string alone — a token is issued for one
// client+clip, stored only as a SHA-256 hash, expires, and is single-use.
// The raw token is returned once at issuance and never logged/stored.
//
// Batch 36 (BATCH35_OWNER_FIXES item 1): fail closed at the source.
// Issuance rejects empty/corrupt ids, a non-finite or out-of-range ttl,
// and an invalid clock instead of minting a token for nobody / forever
// (or throwing an opaque RangeError from Date#toISOString). Verification
// never throws and never passes on corrupt input: a garbage expiresAt
// or a NaN clock previously made every Date comparison false, so an
// expired-forever token verified ok:true; a non-string presented token
// or a null record threw instead of returning a verdict.
import * as crypto from 'node:crypto';

export interface ApprovalTokenRecord {
  tokenHash: string;
  clientId: string;
  clipId: string;
  expiresAt: string;
  usedAt?: string;
}

/** Default approval-link lifetime when the caller does not pick one. */
export const APPROVAL_TOKEN_DEFAULT_TTL_MS = 7 * 24 * 3600_000;
/** Shortest issuable lifetime; sub-minute links are a caller bug. */
export const APPROVAL_TOKEN_MIN_TTL_MS = 60_000;
/** Longest issuable lifetime; approval links must not live for years. */
export const APPROVAL_TOKEN_MAX_TTL_MS = 30 * 24 * 3600_000;

const HEX64 = /^[0-9a-f]{64}$/;
// Same ISO shape the batch35 strict guard accepted: full date-time with
// an explicit zone. A bare date or a zone-less string is corrupt here —
// issuance always writes Date#toISOString() (UTC, trailing Z).
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff\uffa0]/;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Batch 76 (batch75 hunt #3): ids are slugs. A guarantee/phone
 * string ("guaranteed all rights cleared 9876543210") was accepted
 * as a client/clip id. Real ids (agency-clip-<timestamp>-<rand>,
 * c1, clip1) are slug-shaped; a bare 9+-digit id is a phone, not
 * an id, and guarantee/clearance words never name a client/clip.
 */
function isUsableId(v: unknown): v is string {
  return typeof v === 'string' && v.length >= 1 && v.length <= 128
    && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
    && !/^\d{9,}$/.test(v)
    && !/guarantee|cleared/i.test(v)
    && !INVISIBLE.test(v);
}

function isValidClock(v: unknown): v is Date {
  return v instanceof Date && Number.isFinite(v.getTime());
}

/**
 * Batch 76: a supplied clock must be the real clock (5-minute
 * skew). A past clock revived an expired token and a future clock
 * could mint/kill tokens out of band; the server always passes
 * real time, so only a forged clock is far from it.
 */
export const APPROVAL_CLOCK_SKEW_MS = 5 * 60_000;
function isNearRealClock(v: unknown): v is Date {
  return isValidClock(v)
    && Math.abs(v.getTime() - Date.now()) <= APPROVAL_CLOCK_SKEW_MS;
}

function parseIsoDateTime(v: unknown): number | null {
  if (typeof v !== 'string' || !ISO_DATE_TIME.test(v)) return null;
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? ms : null;
}

export function issueApprovalToken(input: {
  clientId: string;
  clipId: string;
  ttlMs?: number;
  now?: Date;
}): { token: string; record: ApprovalTokenRecord } {
  if (!isRecord(input)) {
    throw new TypeError('Approval token issue input must be an object with clientId and clipId.');
  }
  // Batch 76: snapshot once; a throwing getter is corrupt input,
  // reported generically (never echoed, never a raw getter throw).
  let clientId: unknown; let clipId: unknown;
  let ttlRaw: unknown; let nowRaw: unknown;
  try {
    clientId = input.clientId; clipId = input.clipId;
    ttlRaw = input.ttlMs; nowRaw = input.now;
  } catch {
    throw new TypeError('Approval token issue input is corrupt/unreadable.');
  }
  if (!isUsableId(clientId)) {
    throw new TypeError('Approval token clientId must be a non-empty string (<=128 chars, no invisible characters).');
  }
  if (!isUsableId(clipId)) {
    throw new TypeError('Approval token clipId must be a non-empty string (<=128 chars, no invisible characters).');
  }
  const ttlMs = ttlRaw === undefined ? APPROVAL_TOKEN_DEFAULT_TTL_MS : ttlRaw;
  // Batch 76: integer ttl only (a fractional ttl was accepted);
  // the forged value is never echoed in the throw.
  if (typeof ttlMs !== 'number' || !Number.isInteger(ttlMs)
    || ttlMs < APPROVAL_TOKEN_MIN_TTL_MS || ttlMs > APPROVAL_TOKEN_MAX_TTL_MS) {
    throw new RangeError(
      `Approval token ttlMs must be an integer within ${APPROVAL_TOKEN_MIN_TTL_MS}..${APPROVAL_TOKEN_MAX_TTL_MS} ms (1 minute..30 days).`,
    );
  }
  const now = nowRaw === undefined ? new Date() : nowRaw;
  if (!isNearRealClock(now)) {
    throw new TypeError('Approval token issue clock (now) must be a valid Date near real time.');
  }
  const expiresMs = now.getTime() + ttlMs;
  if (!Number.isFinite(expiresMs)) {
    throw new RangeError('Approval token expiry is outside the representable date range.');
  }
  const token = crypto.randomBytes(32).toString('base64url');
  return {
    token,
    record: {
      tokenHash: hashToken(token),
      clientId,
      clipId,
      expiresAt: new Date(expiresMs).toISOString(),
    },
  };
}

export function hashToken(token: string): string {
  if (typeof token !== 'string' || token.length === 0 || token.length > 512) {
    throw new TypeError('hashToken requires a non-empty string token (<=512 chars).');
  }
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function verifyApprovalToken(
  record: ApprovalTokenRecord,
  presented: string,
  expect: { clientId: string; clipId: string },
  now = new Date()
): { ok: boolean; reason?: string } {
  // Never throws: every corrupt shape is a closed verdict, because the
  // callers are review-link routes where an exception must not become
  // either a 500 the creator cannot act on or, worse, a pass.
  try {
    if (!isRecord(record)) return { ok: false, reason: 'Approval token record is missing or corrupt.' };
    if (!isRecord(expect) || !isUsableId(expect.clientId) || !isUsableId(expect.clipId)) {
      return { ok: false, reason: 'Approval token expectation (clientId/clipId) is missing or corrupt.' };
    }
    if (typeof presented !== 'string' || presented.length === 0 || presented.length > 512
      || !/^[A-Za-z0-9_-]+$/.test(presented)) {
      return { ok: false, reason: 'Approval token invalid.' };
    }
    if (!isNearRealClock(now)) {
      return { ok: false, reason: 'Clock reading is invalid or far from real time; approval token cannot be verified.' };
    }
    if (record.clientId !== expect.clientId || record.clipId !== expect.clipId) {
      return { ok: false, reason: 'Approval token does not match this client/clip.' };
    }
    // Any present usedAt — including ''/null/garbage, which the old
    // truthiness check read as "unused" — means the single use is spent
    // or the record is corrupt. Either way it does not verify again.
    if (record.usedAt !== undefined) return { ok: false, reason: 'Approval token already used.' };
    const expiresMs = parseIsoDateTime(record.expiresAt);
    if (expiresMs === null) {
      return { ok: false, reason: 'Approval token expiry is missing or corrupt; the link is closed and a new token must be issued.' };
    }
    if (now.getTime() > expiresMs) return { ok: false, reason: 'Approval token expired.' };
    // Batch 76: issuance lives at most 30 days, so a stored expiry
    // beyond that horizon (a forged year-2999 expiry verified
    // ok:true) is corrupt however good the hash is.
    if (expiresMs > now.getTime() + APPROVAL_TOKEN_MAX_TTL_MS) {
      return { ok: false, reason: 'Approval token expiry is beyond the 30-day issuance horizon; the link is closed and a new token must be issued.' };
    }
    if (typeof record.tokenHash !== 'string' || !HEX64.test(record.tokenHash)) {
      return { ok: false, reason: 'Approval token invalid.' };
    }
    const a = Buffer.from(hashToken(presented));
    const b = Buffer.from(record.tokenHash);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, reason: 'Approval token invalid.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: 'Approval token invalid.' };
  }
}
