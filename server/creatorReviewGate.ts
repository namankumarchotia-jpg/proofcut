// Creator journey gate (PR59): a creator review link is live ONLY
// while every link in the chain still holds — token valid, clip
// awaiting the client decision, agency authorization still active
// (not revoked/expired), and the content fingerprint unchanged since
// internal approval. Before PR59 the preview/info routes checked the
// token alone, so revoking authorization (or editing the draft) left
// a working preview + decision path. Fail closed on every check.
import { checkAuthorization } from '../src/lib/agencyClients';
import { verifyApprovalToken } from './agencyApprovalToken';

export interface CreatorReviewVerdict {
  ok: boolean;
  status: number;
  code?: string;
  reason?: string;
}

export function creatorReviewGate(input: {
  ws: any;
  record: any;
  presentedToken: string;
  linkedReelFingerprint?: string | null;
  now?: Date;
}): CreatorReviewVerdict {
  const { ws, record } = input;
  if (!ws || !record) return { ok: false, status: 404, code: 'REVIEW_NOT_FOUND', reason: 'Review link not found.' };
  if (!record.approvalTokenRecord) {
    return { ok: false, status: 403, code: 'REVIEW_TOKEN_MISSING', reason: 'No approval token issued for this clip.' };
  }
  const token = verifyApprovalToken(record.approvalTokenRecord, input.presentedToken, {
    clientId: record.clientId, clipId: record.id,
  }, input.now);
  if (!token.ok) return { ok: false, status: 403, code: 'REVIEW_TOKEN_INVALID', reason: token.reason ?? 'Approval token invalid.' };

  if (record.status !== 'pending_client_approval') {
    return { ok: false, status: 409, code: 'REVIEW_NOT_PENDING', reason: `This clip is "${record.status}", not awaiting creator review. The review link is closed.` };
  }
  const client = (ws.agencyClients ?? []).find((c: any) => c.id === record.clientId) ?? null;
  if (!client) return { ok: false, status: 403, code: 'REVIEW_CLIENT_MISSING', reason: 'Agency client record missing; review is closed.' };
  const auth = checkAuthorization(client, record.platform ?? 'upload', input.now ?? new Date());
  if (!auth.ok) {
    return { ok: false, status: 403, code: 'REVIEW_AUTHORIZATION_' + auth.state.toUpperCase(), reason: auth.error ?? 'Authorization is no longer active; review is closed.' };
  }
  if (
    record.internalApprovedFingerprint &&
    input.linkedReelFingerprint &&
    record.internalApprovedFingerprint !== input.linkedReelFingerprint
  ) {
    return { ok: false, status: 409, code: 'REVIEW_CONTENT_CHANGED', reason: 'Content changed after internal approval, so this review link no longer covers what would be posted. It must be re-approved internally and a new link issued.' };
  }
  return { ok: true, status: 200 };
}

/**
 * Revocation cascade: when authorization is revoked/removed, every
 * outstanding creator token for that client dies immediately.
 * Returns how many tokens were invalidated.
 */
export function invalidateClientApprovalTokens(ws: any, clientId: string): number {
  let n = 0;
  for (const clip of ws?.agencyClipDrafts ?? []) {
    if (clip.clientId === clientId && clip.approvalTokenRecord && !clip.approvalTokenRecord.usedAt) {
      clip.approvalTokenRecord = undefined;
      n++;
    }
  }
  return n;
}
