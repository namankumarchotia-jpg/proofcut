/**
 * PR Agency Client Library logic (pure, deterministic).
 *
 * Business reality this serves: PR agencies are paid BY creators to
 * clip the creator's own YouTube/Instagram videos and post them on
 * social media. The agency keeps no clip arsenal on a device — the
 * library lives on the client's accounts. ProofCut therefore holds
 * server-side records: client + authorization, library metadata, and
 * clip plans/drafts.
 *
 * Guardrails baked in:
 *  - No valid, unexpired authorization on file = no clip actions.
 *    Enforced here and again on the server (409), never UI-only.
 *  - Registering a client video URL is metadata only. Nothing is
 *    scraped or downloaded, and a metadata-only item can never be
 *    presented as footage: without a supplied file it stays a clip
 *    plan. Official OAuth account connection (creator-granted) is
 *    detected from config and never faked as connected.
 *  - Approval is two-stage: agency internal, then the creator client.
 *    Approval unlocks download/manual posting only; auto-publish off.
 *  - Authorization + source are recorded on every clip draft.
 */
import type {
  AgencyAuthorization,
  AuditEvent,
  AgencyClientRecord,
  AgencyClipDraftRecord,
  AgencyClipStatus,
  AgencyImportStatus,
  AgencyLibraryItemRecord,
  AgencyPlatform,
} from '../types/studio';

const clean = (raw: unknown, max = 120): string =>
  String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Accepts a handle, @handle, or profile URL; returns the bare handle. */
export function normalizeInstagramHandle(raw: string): string {
  const text = clean(raw, 200);
  if (!text) return '';
  const urlMatch = text.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  const handle = (urlMatch ? urlMatch[1] : text.replace(/^@/, '')).replace(/\/+$/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(handle) ? handle : '';
}

/** Accepts a channel URL, @handle, or channel id; returns a display form. */
export function normalizeYouTubeChannel(raw: string): string {
  const text = clean(raw, 300);
  if (!text) return '';
  const handleMatch = text.match(/youtube\.com\/(@[A-Za-z0-9._-]+)/i);
  if (handleMatch) return handleMatch[1];
  const idMatch = text.match(/youtube\.com\/channel\/([A-Za-z0-9_-]+)/i);
  if (idMatch) return `https://www.youtube.com/channel/${idMatch[1]}`;
  if (/^@[A-Za-z0-9._-]{3,30}$/.test(text)) return text;
  if (/^UC[A-Za-z0-9_-]{10,}$/.test(text)) return `https://www.youtube.com/channel/${text}`;
  return text.slice(0, 120);
}

export interface AgencyClientValidation {
  ok: boolean;
  errors: string[];
  client?: {
    name: string;
    youtubeChannel?: string;
    instagramHandle?: string;
    campaignName: string;
    authorization: AgencyAuthorization | null;
  };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateAgencyClientInput(
  input: {
    name?: unknown;
    youtubeChannel?: unknown;
    instagramHandle?: unknown;
    campaignName?: unknown;
    authorization?: {
      authorisedBy?: unknown;
      platforms?: unknown;
      campaignName?: unknown;
      expiresAt?: unknown;
      note?: unknown;
      revokedAt?: unknown;
      revokedBy?: unknown;
    } | null;
  },
  nowIso: string
): AgencyClientValidation {
  const errors: string[] = [];
  const name = clean(input.name, 90);
  if (!name) errors.push('Client (creator) name is required.');
  const campaignName = clean(input.campaignName, 90);
  const youtubeChannel = normalizeYouTubeChannel(clean(input.youtubeChannel, 300)) || undefined;
  const instagramHandle =
    normalizeInstagramHandle(clean(input.instagramHandle, 200)) || undefined;
  if (clean(input.instagramHandle, 200) && !instagramHandle) {
    errors.push('Instagram handle looks invalid — use the handle or profile URL.');
  }
  if (!youtubeChannel && !instagramHandle) {
    errors.push('Add the client\u2019s YouTube channel and/or Instagram handle.');
  }

  let authorization: AgencyAuthorization | null = null;
  if (input.authorization) {
    const authorisedBy = clean(input.authorization.authorisedBy, 90);
    const platforms = Array.isArray(input.authorization.platforms)
      ? (input.authorization.platforms.filter(
          (p): p is AgencyPlatform => p === 'youtube' || p === 'instagram'
        ) as AgencyPlatform[])
      : [];
    const expiresAt = clean(input.authorization.expiresAt, 10);
    if (!authorisedBy) {
      errors.push('Authorization needs who authorised the agency (creator or their representative).');
    }
    if (platforms.length === 0) {
      errors.push('Authorization must cover at least one platform (YouTube and/or Instagram).');
    }
    if (!ISO_DATE.test(expiresAt) || Number.isNaN(Date.parse(`${expiresAt}T23:59:59Z`))) {
      errors.push('Authorization expiry must be a date (YYYY-MM-DD).');
    }
    if (errors.length === 0) {
      authorization = {
        authorisedBy,
        platforms: [...new Set(platforms)],
        campaignName: clean(input.authorization.campaignName, 90) || campaignName || undefined,
        expiresAt,
        attestedAt: nowIso,
        note: clean(input.authorization.note, 300) || undefined,
        // Revocation round-trips through the existing client PUT: a
        // revoked record stays on file for audit and blocks at once.
        ...(clean(input.authorization.revokedAt, 40)
          ? {
              revokedAt: clean(input.authorization.revokedAt, 40),
              revokedBy: clean(input.authorization.revokedBy, 90) || undefined,
            }
          : {}),
      };
    }
  }
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    errors,
    client: { name, youtubeChannel, instagramHandle, campaignName, authorization },
  };
}

export type AuthorizationState = 'active' | 'missing' | 'expired' | 'platform_not_covered' | 'revoked';

export interface AuthorizationVerdict {
  state: AuthorizationState;
  ok: boolean;
  error?: string;
  expiresAt?: string;
}

/**
 * The authorization gate. `now` is injectable for tests. Expiry is
 * end-of-day on the recorded date. Platform scope is enforced when a
 * platform is given ('upload' items need any active authorization).
 */
export function checkAuthorization(
  client: Pick<AgencyClientRecord, 'name' | 'authorization'>,
  platform: AgencyPlatform | 'upload',
  now: Date = new Date()
): AuthorizationVerdict {
  const auth = client.authorization;
  if (!auth) {
    return {
      state: 'missing',
      ok: false,
      error: `No authorization on file for ${client.name}. Record who authorised the agency, the platforms in scope, and an expiry date before clipping client content.`,
    };
  }
  if (auth.revokedAt) {
    return {
      state: 'revoked',
      ok: false,
      expiresAt: auth.expiresAt,
      error: `Authorization for ${client.name} was revoked${auth.revokedBy ? ` by ${auth.revokedBy}` : ''} on ${auth.revokedAt.slice(0, 10)}. Clipping, approval and clip export are blocked until the creator authorises the agency again.`,
    };
  }
  const expiryEnd = Date.parse(`${auth.expiresAt}T23:59:59.999Z`);
  if (!Number.isFinite(expiryEnd) || now.getTime() > expiryEnd) {
    return {
      state: 'expired',
      ok: false,
      expiresAt: auth.expiresAt,
      error: `Authorization for ${client.name} expired on ${auth.expiresAt}. Renew it with the creator before making new clips.`,
    };
  }
  if (platform !== 'upload' && !auth.platforms.includes(platform)) {
    return {
      state: 'platform_not_covered',
      ok: false,
      expiresAt: auth.expiresAt,
      error: `Authorization for ${client.name} covers ${auth.platforms.join(' + ')}, not ${platform}. Extend the authorization before clipping from ${platform}.`,
    };
  }
  return { state: 'active', ok: true, expiresAt: auth.expiresAt };
}

export interface ClipSegmentValidation {
  ok: boolean;
  startSec?: number;
  endSec?: number;
  durationSec?: number;
  warnings: string[];
  error?: string;
}

/** Segment must be start<end and, when duration is known, inside it. */
export function validateClipSegment(
  startSec: unknown,
  endSec: unknown,
  knownDurationSec?: number | null
): ClipSegmentValidation {
  const start = Number(startSec);
  const end = Number(endSec);
  const base =
    Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start
      ? { ok: true, startSec: start, endSec: end, error: undefined as string | undefined }
      : { ok: false, startSec: undefined, endSec: undefined, error: 'Segment needs a start before its end (both in seconds, start at or after 0).' };
  if (!base.ok || base.startSec == null || base.endSec == null) {
    return { ok: false, warnings: [], error: base.error ?? 'Segment needs a start and an end.' };
  }
  const durationSec = Math.round((base.endSec - base.startSec) * 100) / 100;
  if (
    knownDurationSec != null &&
    Number.isFinite(knownDurationSec) &&
    knownDurationSec > 0 &&
    base.endSec > knownDurationSec
  ) {
    return {
      ok: false,
      warnings: [],
      error: `Segment ends at ${base.endSec}s but the video is ${knownDurationSec}s long. Pick a moment inside the video.`,
    };
  }
  const warnings: string[] = [];
  if (durationSec > 60) {
    warnings.push(
      `Segment is ${durationSec}s — long for a reel. The built draft caps at 30s; a tighter moment usually performs better.`
    );
  }
  if (durationSec < 3) {
    warnings.push(`Segment is only ${durationSec}s — very short for a standalone reel.`);
  }
  return { ok: true, startSec: base.startSec, endSec: base.endSec, durationSec, warnings };
}

/**
 * Import-status state machine: metadata is not footage. Only a
 * supplied file (or a draft already built from one) can produce a
 * footage draft; everything else is a clip plan pending media.
 */
export function canBuildFootageDraft(
  item: Pick<AgencyLibraryItemRecord, 'importStatus'>,
  fileSuppliedNow: boolean
): { ok: boolean; mode: 'footage_draft' | 'clip_plan'; error?: string } {
  if (fileSuppliedNow || item.importStatus === 'file_supplied' || item.importStatus === 'draft_built') {
    return { ok: true, mode: 'footage_draft' };
  }
  return {
    ok: false,
    mode: 'clip_plan',
    error:
      'No media file for this library item yet, so this stays a clip plan. Supply the client\u2019s file (or connect their account once OAuth is configured) to build the footage draft — ProofCut does not download from YouTube/Instagram.',
  };
}

export function nextImportStatus(
  current: AgencyImportStatus,
  event: 'file_supplied' | 'draft_built' | 'oauth_connected'
): AgencyImportStatus {
  if (event === 'draft_built') return 'draft_built';
  if (event === 'file_supplied') {
    return current === 'draft_built' ? 'draft_built' : 'file_supplied';
  }
  // oauth_connected: account listing becomes possible; existing
  // metadata records stay honest until media actually arrives.
  return current === 'metadata_only' ? 'import_pending' : current;
}

export type AgencyDecisionActor = 'internal' | 'client';
export type AgencyDecisionAction = 'approve' | 'rework' | 'reject';

export interface AgencyDecisionResult {
  ok: boolean;
  status?: AgencyClipStatus;
  error?: string;
}

/**
 * Two-stage approval: agency internal first, then the creator client.
 * A clip plan (no footage yet) cannot be approved by anyone. Rejected
 * and approved are terminal. Approval never publishes anything.
 */
export function decideAgencyClip(
  current: Pick<AgencyClipDraftRecord, 'status'>,
  actor: AgencyDecisionActor,
  action: AgencyDecisionAction
): AgencyDecisionResult {
  const { status } = current;
  if (status === 'rejected') {
    return { ok: false, error: 'This clip was rejected. Build a new clip to try again.' };
  }
  if (status === 'approved') {
    return { ok: false, error: 'This clip is already approved by agency and client.' };
  }
  if (status === 'clip_plan') {
    return {
      ok: false,
      error:
        'This is a clip plan with no footage yet. Supply the media file and build the draft before anyone approves it.',
    };
  }
  if (status === 'rework_requested') {
    return { ok: false, error: 'Rework was already requested; rebuild the clip to continue.' };
  }
  if (status === 'pending_internal_approval') {
    if (actor !== 'internal') {
      return { ok: false, error: 'Agency internal approval comes first, then the client sees it.' };
    }
    if (action === 'approve') return { ok: true, status: 'pending_client_approval' };
    if (action === 'rework') return { ok: true, status: 'rework_requested' };
    return { ok: true, status: 'rejected' };
  }
  // pending_client_approval
  if (actor !== 'client') {
    return {
      ok: false,
      error: 'Internal approval is done — this clip is waiting on the creator client\u2019s decision.',
    };
  }
  if (action === 'approve') return { ok: true, status: 'approved' };
  if (action === 'rework') return { ok: true, status: 'rework_requested' };
  return { ok: true, status: 'rejected' };
}

// ── OAuth readiness (config detection only, never faked) ────────────

export interface OAuthPlatformStatus {
  platform: AgencyPlatform;
  label: string;
  configured: boolean;
  /** Secret names present in config (names only, never values). */
  presentSecrets: string[];
  /** Exact secret names Shiv must create himself in AI Studio Secrets. */
  missingSecrets: string[];
  statusLine: string;
  setupStep: string;
}

const OAUTH_REQUIREMENTS: Array<{
  platform: AgencyPlatform;
  label: string;
  required: string[];
  setupStep: string;
}> = [
  {
    platform: 'youtube',
    label: 'YouTube (creator-granted OAuth)',
    required: ['YOUTUBE_OAUTH_CLIENT_ID', 'YOUTUBE_OAUTH_CLIENT_SECRET'],
    setupStep:
      'In Google Cloud Console (free): create a project, enable YouTube Data API v3, create an OAuth 2.0 Client ID (Web application), then add YOUTUBE_OAUTH_CLIENT_ID and YOUTUBE_OAUTH_CLIENT_SECRET in AI Studio Secrets. The creator then grants access to their own channel; ProofCut lists only that channel\u2019s videos. YOUTUBE_API_KEY / YOUTUBE_CLIENT_ID alone are not OAuth and do not connect an account.',
  },
  {
    platform: 'instagram',
    label: 'Instagram (creator-granted Meta OAuth)',
    required: ['META_APP_ID', 'META_APP_SECRET'],
    setupStep:
      'In Meta for Developers (free): create an app, add Instagram Graph API, then add META_APP_ID and META_APP_SECRET in AI Studio Secrets. The creator connects their Creator/Business Instagram account and grants access; ProofCut lists only that account\u2019s media. INSTAGRAM_ACCESS_TOKEN alone is a manual token, not an account connection flow.',
  },
];

/**
 * Detects official account-connection config from secret NAMES present
 * in the environment. Values are never read into the result. Without
 * both secrets a platform is plainly "not connected".
 */
export function oauthConfigStatus(env: Record<string, string | undefined>): OAuthPlatformStatus[] {
  return OAUTH_REQUIREMENTS.map((req) => {
    const presentSecrets = req.required.filter((name) => Boolean((env[name] ?? '').trim()));
    const missingSecrets = req.required.filter((name) => !(env[name] ?? '').trim());
    const configured = missingSecrets.length === 0;
    return {
      platform: req.platform,
      label: req.label,
      configured,
      presentSecrets,
      missingSecrets,
      statusLine: configured
        ? `${req.label}: developer app configured — creator account connection can be enabled. No account is connected until a creator grants access.`
        : `${req.label}: not connected — add ${missingSecrets.join(' and ')} in AI Studio Secrets (free developer app, created by you).`,
      setupStep: req.setupStep,
    };
  });
}

export const AGENCY_LICENCE_NOTE =
  'Client-authorized clipping: authorization recorded by the agency and snapshotted on this draft; ProofCut did not independently verify the agreement. Only post within the authorized platforms and dates.';

export function authorizationSnapshot(
  client: AgencyClientRecord
): AgencyClipDraftRecord['authorizationSnapshot'] {
  const auth = client.authorization;
  return {
    authorisedBy: auth?.authorisedBy ?? 'not recorded',
    platforms: auth?.platforms ?? [],
    expiresAt: auth?.expiresAt ?? 'not recorded',
    campaignName: auth?.campaignName ?? client.campaignName ?? undefined,
  };
}


// ── Clip export gate + audit-log CSV export (review-fix round) ─────

/**
 * Download / manual-posting gate for an agency clip. Approval alone
 * is not enough: authorization is re-checked at export time, so a
 * revocation (or expiry) after approval blocks export immediately.
 * The audit-log CSV below is deliberately NOT gated this way — the
 * audit trail is needed most after a revocation.
 */
export function agencyClipExportGate(
  clip: Pick<AgencyClipDraftRecord, 'status' | 'platform'>,
  client: Pick<AgencyClientRecord, 'name' | 'authorization'> | null,
  now: Date = new Date()
): { ok: boolean; error?: string } {
  if (clip.status !== 'approved') {
    return {
      ok: false,
      error: 'This clip is not approved by agency and client yet, so it cannot be exported or posted.',
    };
  }
  if (!client) {
    return {
      ok: false,
      error: 'The agency client record for this clip no longer exists, so authorization cannot be verified. Export is blocked.',
    };
  }
  const verdict = checkAuthorization(client, clip.platform, now);
  if (!verdict.ok) return { ok: false, error: `${verdict.error} Export is blocked.` };
  return { ok: true };
}

export const AUDIT_CSV_COLUMNS = [
  'timestamp', 'stage', 'action', 'why', 'evidence', 'model', 'cost_usd', 'cost_inr', 'prev_hash', 'hash',
] as const;

function csvCell(value: unknown): string {
  let text = String(value ?? '');
  // Spreadsheet formula-injection guard: a cell starting with = + - @
  // (or tab/CR before one) must open as text, never as a formula.
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Audit log as CSV (RFC 4180 quoting, CRLF rows, oldest first so the
 * file reads chronologically). Pure: the UI downloads this directly
 * and the server endpoint serves the same string.
 */
export function auditLogToCsv(events: AuditEvent[]): string {
  const rows = [...events]
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .map((e) =>
      [e.timestamp, e.stage, e.action, e.why, e.evidence, e.model ?? '', e.costUsd, e.costInr, e.prevHash ?? '', e.hash ?? '']
        .map(csvCell)
        .join(',')
    );
  return [AUDIT_CSV_COLUMNS.join(','), ...rows].join('\r\n') + '\r\n';
}

export function auditCsvFilename(workspaceId: string, dateIso: string): string {
  const safe = workspaceId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || 'workspace';
  return `proofcut-audit-${safe}-${dateIso.slice(0, 10)}.csv`;
}
