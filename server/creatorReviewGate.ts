// Creator journey gate (PR59): a creator review link is live ONLY
// while every link in the chain still holds — token valid, clip
// awaiting the client decision, agency authorization still active
// (not revoked/expired), and the content fingerprint unchanged since
// internal approval. Before PR59 the preview/info routes checked the
// token alone, so revoking authorization (or editing the draft) left
// a working preview + decision path. Fail closed on every check.
//
// Batch 36 (BATCH35_OWNER_FIXES item 1): the holes the batch35 strict
// guard had to paper over are closed here, at the source:
//   - a stored internal-approved fingerprint with NO current
//     fingerprint supplied no longer passes unverified;
//   - a missing/unknown platform no longer defaults to the permissive
//     'upload' authorization scope (which any active authorization
//     satisfies, incl. a youtube-only one);
//   - an orphan record (not in ws.agencyClipDrafts) or a duplicated
//     clip/client record no longer passes — and the STORED draft, not
//     the caller-supplied copy, is what gets checked, so a tampered
//     copy (status/platform/token/fingerprint) cannot talk its way in;
//   - a NaN/invalid clock and corrupt id/fingerprint shapes close the
//     link instead of slipping through false comparisons.
// The one deliberate legacy pass remains: a record with NO stored
// fingerprint at all (pre-fingerprint internal approval) previews
// current content and the client decision binds v2 at approval time.
import { checkAuthorization } from '../src/lib/agencyClients';
import { APPROVAL_CLOCK_SKEW_MS, verifyApprovalToken } from './agencyApprovalToken';

export interface CreatorReviewVerdict {
  ok: boolean;
  status: number;
  code?: string;
  reason?: string;
}

const isRecord = (v: unknown): v is Record<string, any> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
// Batch 76: slug ids only (real ids are agency-clip-<ts>-<rand>);
// a guarantee/phone string is not an id. Bounded workspace scans:
// 100k drafts/clients were scanned whole.
const isUsableId = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= 128
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  && !/^\d{9,}$/.test(v) && !/guarantee|cleared/i.test(v);
const MAX_WORKSPACE_RECORDS = 2000;
const KNOWN_STATUSES = new Set([
  'pending_client_approval', 'approved_ready_to_post',
  'pending_internal_approval', 'pending_creator_approval',
  'pending_approval', 'approved', 'rejected_by_creator',
  'rejected', 'rework_requested', 'posted_manually',
  'blocked_failed_critique', 'blocked_failed_lint', 'draft',
]);

export function creatorReviewGate(input: Parameters<typeof creatorReviewGateInner>[0]): CreatorReviewVerdict {
  // Batch 76: throwing getters anywhere in the workspace/record
  // fail closed with a generic verdict, never throw, never echo.
  try {
    return creatorReviewGateInner(input);
  } catch {
    return { ok: false, status: 403, code: 'REVIEW_RECORD_CORRUPT', reason: 'Review record is corrupt/unreadable; the review link is closed.' };
  }
}

function creatorReviewGateInner(input: {
  ws: any;
  record: any;
  presentedToken: string;
  /**
   * Current AGENCY-clip approval fingerprint (v2), which itself binds
   * the linked upload-reel fingerprint. Batch 27: callers previously
   * passed the bare upload-reel fingerprint, which could never equal
   * the stored agency fingerprint and closed every review link.
   */
  linkedReelFingerprint?: string | null;
  /** Current agency-clip fingerprint under the legacy form, for
   *  one-time dual-verify of a pre-v2 internal approval. */
  legacyLinkedReelFingerprint?: string | null;
  /**
   * Safety-audit verdict for legacy verification: false means the
   * content holds values the legacy fingerprint collapses
   * (NaN/undefined/-0), so a legacy/unbound internal approval must
   * not silently pass. Undefined = caller did not audit; legacy
   * matches then fail closed too (only a v2 match passes unaudited).
   */
  legacyBindingSafe?: boolean;
  now?: Date;
}): CreatorReviewVerdict {
  if (!isRecord(input) || !isRecord(input.ws) || !isRecord(input.record)) {
    return { ok: false, status: 404, code: 'REVIEW_NOT_FOUND', reason: 'Review link not found.' };
  }
  const { ws } = input;
  const supplied = input.record;
  if (!isUsableId(supplied.id) || !isUsableId(supplied.clientId)) {
    return { ok: false, status: 404, code: 'REVIEW_NOT_FOUND', reason: 'Review link not found.' };
  }
  const now = input.now === undefined ? new Date() : input.now;
  // Batch 76: a supplied clock far from real time revives expired
  // tokens / kills live ones — closed, like an invalid clock.
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())
    || Math.abs(now.getTime() - Date.now()) > APPROVAL_CLOCK_SKEW_MS) {
    return { ok: false, status: 403, code: 'REVIEW_CLOCK_INVALID', reason: 'Clock reading is invalid or far from real time; the review link cannot be verified and is closed.' };
  }

  // Orphan/duplicate records fail closed, and the stored draft is
  // authoritative: exactly one draft may carry this clip id, it must
  // belong to the claimed client, and every check below reads it —
  // never the caller-supplied copy.
  const drafts = ws.agencyClipDrafts;
  if (!Array.isArray(drafts) || drafts.length > MAX_WORKSPACE_RECORDS) {
    return { ok: false, status: 404, code: 'REVIEW_NOT_FOUND', reason: 'Review link not found.' };
  }
  const matches = drafts.filter((d: any) => isRecord(d) && d.id === supplied.id);
  if (matches.length === 0) {
    return { ok: false, status: 404, code: 'REVIEW_NOT_FOUND', reason: 'Review link not found.' };
  }
  if (matches.length > 1) {
    return { ok: false, status: 409, code: 'REVIEW_RECORD_DUPLICATE', reason: 'Duplicate clip records exist for this review link, so it cannot be verified. The review link is closed.' };
  }
  const record = matches[0];
  if (!isUsableId(record.clientId) || record.clientId !== supplied.clientId) {
    return { ok: false, status: 403, code: 'REVIEW_CLIENT_MISMATCH', reason: 'This clip does not belong to the claimed agency client; review is closed.' };
  }

  if (!record.approvalTokenRecord) {
    return { ok: false, status: 403, code: 'REVIEW_TOKEN_MISSING', reason: 'No approval token issued for this clip.' };
  }
  const token = verifyApprovalToken(record.approvalTokenRecord, input.presentedToken, {
    clientId: record.clientId, clipId: record.id,
  }, now);
  if (!token.ok) return { ok: false, status: 403, code: 'REVIEW_TOKEN_INVALID', reason: token.reason ?? 'Approval token invalid.' };

  if (record.status !== 'pending_client_approval') {
    // Batch 76: a forged status is never echoed unbounded — only
    // a known status value is named.
    const statusLabel = KNOWN_STATUSES.has(record.status as string)
      ? `"${record.status}"` : 'in an unknown state';
    return { ok: false, status: 409, code: 'REVIEW_NOT_PENDING', reason: `This clip is ${statusLabel}, not awaiting creator review. The review link is closed.` };
  }
  // No platform default: 'upload' scope is satisfied by ANY active
  // authorization, so defaulting a missing platform to it let a
  // youtube-only authorization cover an unscoped clip. The platform
  // must be explicit and known.
  if (record.platform !== 'youtube' && record.platform !== 'instagram' && record.platform !== 'upload') {
    return { ok: false, status: 403, code: 'REVIEW_PLATFORM_INVALID', reason: 'This clip has no explicit platform (youtube/instagram/upload), so its authorization scope cannot be verified. The review link is closed.' };
  }
  const clients = ws.agencyClients;
  if (!Array.isArray(clients) || clients.length > MAX_WORKSPACE_RECORDS) {
    return { ok: false, status: 403, code: 'REVIEW_CLIENT_MISSING', reason: 'Agency client record missing; review is closed.' };
  }
  const clientMatches = clients.filter((c: any) => isRecord(c) && c.id === record.clientId);
  if (clientMatches.length === 0) {
    return { ok: false, status: 403, code: 'REVIEW_CLIENT_MISSING', reason: 'Agency client record missing; review is closed.' };
  }
  if (clientMatches.length > 1) {
    return { ok: false, status: 409, code: 'REVIEW_CLIENT_DUPLICATE', reason: 'Duplicate agency client records exist, so authorization is ambiguous. The review link is closed.' };
  }
  const client = clientMatches[0];
  const auth = checkAuthorization(client, record.platform, now);
  if (!auth.ok) {
    return { ok: false, status: 403, code: 'REVIEW_AUTHORIZATION_' + auth.state.toUpperCase(), reason: auth.error ?? 'Authorization is no longer active; review is closed.' };
  }

  const stored = record.internalApprovedFingerprint as string | undefined;
  if (stored !== undefined) {
    if (typeof stored !== 'string' || !stored.trim() || stored.length > 512) {
      return { ok: false, status: 409, code: 'REVIEW_FINGERPRINT_INVALID', reason: 'The internal-approved content fingerprint on this clip is corrupt, so the review link cannot be verified. It must be re-approved internally and a new link issued.' };
    }
    // A bound approval must be checked against the CURRENT content.
    // Omitting the current fingerprint (caller bug, missing linked
    // reel, dropped binding) used to skip the comparison entirely and
    // pass whatever the draft now contains.
    const current = input.linkedReelFingerprint;
    if (typeof current !== 'string' || !current.trim()) {
      return { ok: false, status: 409, code: 'REVIEW_FINGERPRINT_UNVERIFIED', reason: 'The current content fingerprint was not supplied, so this review link cannot prove it still covers the internally approved content. It must be re-approved internally and a new link issued.' };
    }
    if (stored !== current) {
      const legacyMatch = Boolean(
        typeof input.legacyLinkedReelFingerprint === 'string'
        && input.legacyLinkedReelFingerprint
        && stored === input.legacyLinkedReelFingerprint
      );
      if (!legacyMatch) {
        return { ok: false, status: 409, code: 'REVIEW_CONTENT_CHANGED', reason: 'Content changed after internal approval, so this review link no longer covers what would be posted. It must be re-approved internally and a new link issued.' };
      }
      if (input.legacyBindingSafe !== true) {
        return { ok: false, status: 409, code: 'REVIEW_LEGACY_UNSAFE', reason: 'This internal approval predates the current content fingerprint and the content contains values the old fingerprint could not distinguish, so the review link cannot be verified. It must be re-approved internally and a new link issued.' };
      }
      // Legacy dual-verified for preview; the client decision gate
      // re-binds the stored fingerprint to v2 on approval.
    }
  }
  // Unbound legacy (no stored fingerprint): nothing was ever bound, so
  // there is no legacy match to distrust — preview shows current
  // content and the client decision binds v2 at approval time.
  // (Batch27 integration: blocking here closed every pre-fingerprint
  // review link, incl. content whose only unsafe values are absent
  // optional fields.) A stored legacy fingerprint over unsafe content
  // still fails closed above.
  return { ok: true, status: 200 };
}

/**
 * Revocation cascade: when authorization is revoked/removed, every
 * outstanding creator token for that client dies immediately.
 * Returns how many tokens were invalidated.
 */
export function invalidateClientApprovalTokens(ws: any, clientId: string): number {
  try {
    if (!isUsableId(clientId) || !isRecord(ws) || !Array.isArray(ws.agencyClipDrafts)
      || ws.agencyClipDrafts.length > MAX_WORKSPACE_RECORDS) return 0;
    let n = 0;
    for (const clip of ws.agencyClipDrafts) {
      try {
        if (isRecord(clip) && clip.clientId === clientId && clip.approvalTokenRecord && !clip.approvalTokenRecord.usedAt) {
          clip.approvalTokenRecord = undefined;
          n++;
        }
      } catch { /* corrupt clip: skip it, revoke the rest */ }
    }
    return n;
  } catch {
    return 0;
  }
}
