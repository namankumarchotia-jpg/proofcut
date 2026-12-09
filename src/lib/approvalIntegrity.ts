/**
 * Approval integrity — hash-binding for human approval gates.
 *
 * Problem this closes: approval used to be a bare status flag. A reel
 * could be approved, then edited (targeted edit, version restore,
 * beat-sync/music swap, karaoke style, thumbnail choice, upload-reel
 * copy edit) and still read "approved", so what got posted/scheduled
 * was never what a human approved. Agency clips had the same hole one
 * level up: the linked upload reel could be edited — or even approved
 * directly through the generic upload-reel endpoint — bypassing the
 * internal-then-client two-stage gate entirely.
 *
 * Mechanism: at approval time the server stores a deterministic
 * content fingerprint of exactly what was approved. Any later content
 * edit changes the fingerprint, which (a) resets approval back to
 * pending at edit time, and (b) is re-verified at posted/schedule/
 * client-approval time as a second line of defence.
 *
 * The fingerprint is FNV-1a 64-bit over a canonical JSON form. It is
 * tamper-evidence inside the app (detecting edits after approval),
 * not a cryptographic signature against someone with write access to
 * the workspace files — that boundary is stated plainly, not oversold.
 *
 * Legacy records approved before this existed have no stored
 * fingerprint ("unbound_legacy"). They are not silently trusted
 * forever: the first posted/schedule action binds the current
 * fingerprint (trust-on-first-use, audit-logged by the caller), and
 * any content edit still resets their approval because the edit-time
 * check compares before/after content, not the stored value.
 */
import type {
  AgencyClientRecord,
  AgencyClipDraftRecord,
  ReelApprovalStatus,
  ReelRun,
  UploadReelRecord,
} from '../types/studio';
import {
  checkAuthorization,
  decideAgencyClip,
  type AgencyDecisionAction,
  type AgencyDecisionActor,
} from './agencyClients';

// ── Canonical form + fingerprint ────────────────────────────────────

/** Deterministic JSON: object keys sorted, undefined dropped. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`)
    .join(',')}}`;
}

const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const MASK_64 = (1n << 64n) - 1n;

/** FNV-1a 64-bit fingerprint of the canonical form, as 16 hex chars. */
export function contentFingerprint(value: unknown): string {
  const bytes = new TextEncoder().encode(stableStringify(value));
  let hash = FNV_OFFSET;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * FNV_PRIME) & MASK_64;
  }
  return hash.toString(16).padStart(16, '0');
}

export type ApprovalBindingState = 'bound_match' | 'bound_mismatch' | 'unbound_legacy';

export function verifyApprovalBinding(
  storedFingerprint: string | undefined,
  currentFingerprint: string
): ApprovalBindingState {
  if (!storedFingerprint) return 'unbound_legacy';
  return storedFingerprint === currentFingerprint ? 'bound_match' : 'bound_mismatch';
}

export const APPROVAL_CHANGED_ERROR =
  'This reel changed after it was approved, so the approval no longer covers what would be posted. Review the current version and approve it again.';

// ── What exactly is bound ───────────────────────────────────────────

/**
 * The approvable content of a generated reel: words, scenes (visual
 * asset, captions, voice lines, durations, transitions), music track
 * + its licence, caption style, chosen thumbnail, AI disclosure.
 * Volatile analysis (scores, lint detail, candidate logs, costs) is
 * deliberately excluded so re-scoring never invalidates approval.
 */
export function reelRunApprovalFingerprint(
  run: Pick<
    ReelRun,
    | 'title'
    | 'hook'
    | 'caption'
    | 'selectedCaptionId'
    | 'hashtags'
    | 'scenes'
    | 'licensedMusicAssetId'
    | 'musicTrack'
    | 'karaokeStyle'
    | 'selectedThumbnailId'
    | 'aiDisclosure'
  >
): string {
  return contentFingerprint({
    kind: 'reel_run',
    title: run.title,
    hook: run.hook,
    caption: run.caption,
    selectedCaptionId: run.selectedCaptionId ?? null,
    hashtags: run.hashtags,
    scenes: run.scenes.map((s) => ({
      sceneNumber: s.sceneNumber,
      durationSec: s.durationSec,
      visualSourceType: s.visualSourceType,
      visualAssetId: s.visualAssetId ?? null,
      visualDescription: s.visualDescription,
      onScreenCaption: s.onScreenCaption,
      voiceoverLine: s.voiceoverLine,
      soundCue: s.soundCue,
      captionAnimation: s.captionAnimation ?? null,
      transitionIn: s.transitionIn ?? null,
    })),
    licensedMusicAssetId: run.licensedMusicAssetId ?? null,
    musicTrack: run.musicTrack
      ? {
          assetId: run.musicTrack.assetId,
          title: run.musicTrack.title,
          creatorCredit: run.musicTrack.creatorCredit,
          licence: run.musicTrack.licence,
        }
      : null,
    karaokeStyle: run.karaokeStyle ?? null,
    selectedThumbnailId: run.selectedThumbnailId ?? null,
    disclosureText: run.aiDisclosure?.disclosureText ?? null,
  });
}

/** The approvable content of an upload/agency/excerpt/stock draft. */
export function uploadReelApprovalFingerprint(
  record: Pick<
    UploadReelRecord,
    'title' | 'hook' | 'scenes' | 'postCaption' | 'credit' | 'licenceNote' | 'clip' | 'totalDurationSec'
  >
): string {
  return contentFingerprint({
    kind: 'upload_reel',
    title: record.title,
    hook: record.hook,
    scenes: record.scenes.map((s) => ({
      sceneNumber: s.sceneNumber,
      startSec: s.startSec,
      endSec: s.endSec,
      onScreenCaption: s.onScreenCaption,
      voiceoverLine: s.voiceoverLine,
    })),
    postCaptionText: record.postCaption?.text ?? null,
    credit: record.credit
      ? {
          creditName: record.credit.creditName,
          sourceUrl: record.credit.sourceUrl ?? null,
          overlayText: record.credit.overlayText,
          descriptionText: record.credit.descriptionText,
        }
      : null,
    licenceNote: record.licenceNote,
    clipOutputFilename: record.clip?.outputFilename ?? null,
    clipMediaUrl: record.clip?.mediaUrl ?? null,
    totalDurationSec: record.totalDurationSec,
  });
}

/**
 * The approvable content of an agency clip: segment, caption/
 * description/credit, the authorization snapshot it was built under,
 * and the fingerprint of the linked footage draft. Internal approval
 * binds this; client approval must see the identical fingerprint.
 */
export function agencyClipApprovalFingerprint(
  clip: Pick<
    AgencyClipDraftRecord,
    | 'clientId'
    | 'libraryItemId'
    | 'platform'
    | 'sourceUrl'
    | 'segmentStartSec'
    | 'segmentEndSec'
    | 'caption'
    | 'descriptionText'
    | 'credit'
    | 'authorizationSnapshot'
    | 'uploadReelId'
  >,
  linkedUploadReelFingerprint?: string | null
): string {
  return contentFingerprint({
    kind: 'agency_clip',
    clientId: clip.clientId,
    libraryItemId: clip.libraryItemId,
    platform: clip.platform,
    sourceUrl: clip.sourceUrl,
    segmentStartSec: clip.segmentStartSec,
    segmentEndSec: clip.segmentEndSec,
    caption: clip.caption,
    descriptionText: clip.descriptionText,
    credit: clip.credit
      ? {
          creditName: clip.credit.creditName,
          sourceUrl: clip.credit.sourceUrl ?? null,
          overlayText: clip.credit.overlayText,
          descriptionText: clip.credit.descriptionText,
        }
      : null,
    authorizationSnapshot: clip.authorizationSnapshot,
    uploadReelId: clip.uploadReelId ?? null,
    linkedUploadReelFingerprint: linkedUploadReelFingerprint ?? null,
  });
}

// ── Generated-reel decision transitions ─────────────────────────────

export interface ReelDecisionResult {
  ok: boolean;
  error?: string;
}

/**
 * Generated reels previously accepted approve/reject from ANY status:
 * a rejected reel could be approved, an approved/posted reel could be
 * rejected or re-approved (silently rewriting approvedAt). Decisions
 * are now only possible from pending; approved and posted are
 * terminal for this endpoint (content edits reset approval instead).
 */
export function decideReelRunDecision(
  status: ReelApprovalStatus,
  action: 'approve' | 'reject'
): ReelDecisionResult {
  if (status === 'pending_creator_approval') return { ok: true };
  if (status === 'approved_ready_to_post') {
    return {
      ok: false,
      error:
        action === 'approve'
          ? 'This reel is already approved. Edit the content to send it back for approval, or mark it posted.'
          : 'This reel is already approved, so it cannot be rejected here. Edit the content to send it back for approval first.',
    };
  }
  if (status === 'posted_manually') {
    return {
      ok: false,
      error: 'This reel was already marked posted. Its approval record is final; build a new version for changes.',
    };
  }
  if (status === 'rejected_by_creator') {
    return {
      ok: false,
      error: 'This reel was rejected. Rework it into a new version instead of approving the rejected one.',
    };
  }
  if (status === 'blocked_failed_critique') {
    return {
      ok: false,
      error: 'This reel failed Stranger Critique and is blocked. A failed video can never be approved.',
    };
  }
  if (status === 'blocked_failed_pacing') {
    return {
      ok: false,
      error: 'This reel failed the pacing check and is blocked. Rework it so scene lengths match the pacing plan.',
    };
  }
  if (status === 'blocked_failed_lint') {
    return {
      ok: false,
      error: 'This reel failed the coherence lint and is blocked. Fix the flagged scenes before approval.',
    };
  }
  if (status === 'passed_no_reel') {
    return { ok: false, error: 'No reel was produced on this run, so there is nothing to decide.' };
  }
  return { ok: false, error: 'This run stopped at the cost limit before completing.' };
}

/** Content edits are refused once posted: the posted record is final. */
export function reelContentEditBlock(status: ReelApprovalStatus): string | null {
  return status === 'posted_manually'
    ? 'This reel was already marked posted, so its content is locked. Build a new version for changes.'
    : null;
}

// ── Agency decision gate (hard issues are non-overridable) ──────────

export interface AgencyGateResult {
  ok: boolean;
  status?: AgencyClipDraftRecord['status'];
  error?: string;
  /** Fingerprint to store when this decision is an approval. */
  fingerprint?: string;
}

/**
 * Two-stage agency approval with the hard gates the bare state
 * machine lacked:
 *  - Authorization is re-checked at decision time against the CURRENT
 *    client record. Expiry/revocation/platform-scope changes between
 *    building the clip and approving it block approval (rework/reject
 *    stay allowed — stopping is always permitted).
 *  - A linked draft with failing checks (lintPassed=false or blocking
 *    issues) can never be approved by either stage.
 *  - Client approval must match the fingerprint bound at internal
 *    approval; any content change in between blocks it.
 */
export function agencyDecisionGate(input: {
  clip: AgencyClipDraftRecord;
  client: Pick<AgencyClientRecord, 'name' | 'authorization'> | null;
  linkedReel: Pick<UploadReelRecord, 'lintPassed' | 'blockingIssues' | 'status'> | null;
  linkedReelFingerprint?: string | null;
  actor: AgencyDecisionActor;
  action: AgencyDecisionAction;
  now?: Date;
}): AgencyGateResult {
  const base = decideAgencyClip(input.clip, input.actor, input.action);
  if (!base.ok || !base.status) return { ok: false, error: base.error };
  if (input.action !== 'approve') return { ok: true, status: base.status };

  if (!input.client) {
    return {
      ok: false,
      error: 'The agency client record for this clip no longer exists, so authorization cannot be verified. Approval is blocked.',
    };
  }
  const verdict = checkAuthorization(input.client, input.clip.platform, input.now);
  if (!verdict.ok) {
    return {
      ok: false,
      error: `${verdict.error} Approval is blocked until authorization is valid again.`,
    };
  }
  if (!input.linkedReel) {
    return {
      ok: false,
      error: 'The footage draft linked to this clip is missing, so there is nothing verified to approve.',
    };
  }
  if (!input.linkedReel.lintPassed || input.linkedReel.blockingIssues.length > 0) {
    const issues = input.linkedReel.blockingIssues.join(' ');
    return {
      ok: false,
      error: `Checks are failing on this clip, so it is blocked from approval at both stages.${issues ? ` ${issues}` : ''} Request rework instead.`,
    };
  }

  const fingerprint = agencyClipApprovalFingerprint(input.clip, input.linkedReelFingerprint);
  if (input.actor === 'client') {
    const binding = verifyApprovalBinding(input.clip.internalApprovedFingerprint, fingerprint);
    if (binding === 'bound_mismatch') {
      return { ok: false, error: APPROVAL_CHANGED_ERROR };
    }
    // unbound_legacy: internal approval predates fingerprinting; the
    // client-stage approval binds the current content (see header).
  }
  return { ok: true, status: base.status, fingerprint };
}

/** The agency clip (if any) that owns an upload reel. */
export function findAgencyClipForUploadReel(
  clips: AgencyClipDraftRecord[] | undefined,
  uploadReelId: string
): AgencyClipDraftRecord | undefined {
  return (clips ?? []).find((c) => c.uploadReelId === uploadReelId);
}

/**
 * Fields to reset on an agency clip after its linked draft's content
 * was edited: both approval stages must be re-earned. Terminal
 * rejected clips stay rejected (their reel is edit-blocked anyway).
 */
export function agencyClipResetAfterEdit(
  clip: Pick<AgencyClipDraftRecord, 'status'>
): Partial<AgencyClipDraftRecord> | null {
  if (clip.status === 'rejected' || clip.status === 'clip_plan') return null;
  return {
    status: 'pending_internal_approval',
    internalDecisionNote: undefined,
    clientDecisionNote: undefined,
    internalApprovedFingerprint: undefined,
    approvedContentFingerprint: undefined,
    decidedAt: undefined,
  };
}
