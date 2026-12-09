// Per-client approval tokens (Round 3, Worker 6 area): client approval is no
// longer a self-asserted actor string alone — a token is issued for one
// client+clip, stored only as a SHA-256 hash, expires, and is single-use.
// The raw token is returned once at issuance and never logged/stored.
import * as crypto from 'node:crypto';

export interface ApprovalTokenRecord {
  tokenHash: string;
  clientId: string;
  clipId: string;
  expiresAt: string;
  usedAt?: string;
}

export function issueApprovalToken(input: {
  clientId: string;
  clipId: string;
  ttlMs?: number;
  now?: Date;
}): { token: string; record: ApprovalTokenRecord } {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = input.now ?? new Date();
  return {
    token,
    record: {
      tokenHash: hashToken(token),
      clientId: input.clientId,
      clipId: input.clipId,
      expiresAt: new Date(now.getTime() + (input.ttlMs ?? 7 * 24 * 3600_000)).toISOString(),
    },
  };
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function verifyApprovalToken(
  record: ApprovalTokenRecord,
  presented: string,
  expect: { clientId: string; clipId: string },
  now = new Date()
): { ok: boolean; reason?: string } {
  if (record.clientId !== expect.clientId || record.clipId !== expect.clipId) {
    return { ok: false, reason: 'Approval token does not match this client/clip.' };
  }
  if (record.usedAt) return { ok: false, reason: 'Approval token already used.' };
  if (now.getTime() > Date.parse(record.expiresAt)) return { ok: false, reason: 'Approval token expired.' };
  const a = Buffer.from(hashToken(presented));
  const b = Buffer.from(record.tokenHash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'Approval token invalid.' };
  }
  return { ok: true };
}
