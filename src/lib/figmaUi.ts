/**
 * Pure logic for the Figma-designed UI layer (11 Dec 2026 design,
 * file XTbrn9QJ4b21TKRSuZ3ngP, frames 01-23).
 *
 * Everything here derives from real workspace data. No invented
 * metrics, scores or prices: evidence is labelled with its sample
 * size, approval confidence is Pass/Check/Blocked rows from real
 * checks, and anything unmeasured stays TBD.
 */

export type EvidenceKind = 'measured' | 'single' | 'unknown' | 'pending' | 'tbd';

export interface EvidenceBadgeModel {
  kind: EvidenceKind;
  label: string;
  /** Where the claim comes from — shown on click, checking beats trusting. */
  sourceDetail?: string;
}

/** Evidence badge: measured with n, single-source n=1, or unknown. */
export function evidenceBadge(input: {
  sampleSize?: number | null;
  licenceUnknown?: boolean;
  pending?: boolean;
  tbd?: boolean;
}): EvidenceBadgeModel {
  if (input.tbd) return { kind: 'tbd', label: 'TBD — not measured yet' };
  if (input.pending) return { kind: 'pending', label: 'Pending approval' };
  if (input.licenceUnknown) return { kind: 'unknown', label: 'Licence unknown', sourceDetail: 'Licence unknown — check before export. Rights were asserted by the uploader, not verified by ProofCut.' };
  const n = input.sampleSize ?? null;
  if (n != null && n >= 2) return { kind: 'measured', label: `Measured · n=${n}`, sourceDetail: `Pacing measured from ${n} videos in the distilled library. Sample size is shown so you can judge how much to trust it.` };
  if (n === 1) return { kind: 'single', label: 'n=1 — one measured video', sourceDetail: 'Based on 1 measured video, so treat the pacing as a guess.' };
  return { kind: 'unknown', label: 'Evidence not recorded' };
}

export interface PacingBlock {
  index: number;
  seconds: number;
  /** Width share of the whole reel, 0..1. */
  share: number;
}

/**
 * Pacing visualiser blocks: shot blocks sized by planned duration.
 * Example from the design: 9 x 2.8s = 25.2s, labelled n=1.
 */
export function pacingBlocks(input: {
  secondsPerShot: number;
  targetSeconds?: number;
  shotCount?: number;
}): { blocks: PacingBlock[]; totalSeconds: number; label: string } {
  const per = Math.max(0.1, input.secondsPerShot || 0.1);
  const count =
    input.shotCount != null && input.shotCount > 0
      ? Math.min(40, Math.round(input.shotCount))
      : Math.max(1, Math.min(40, Math.round((input.targetSeconds ?? 25) / per)));
  const total = Math.round(per * count * 10) / 10;
  const blocks = Array.from({ length: count }, (_, i) => ({
    index: i + 1,
    seconds: per,
    share: per / total,
  }));
  return {
    blocks,
    totalSeconds: total,
    label: `${count} shots × ${per}s ≈ ${total}s`,
  };
}

export type ConfidenceState = 'Pass' | 'Check' | 'Blocked';

export interface ConfidenceRow {
  label: string;
  detail: string;
  state: ConfidenceState;
}

/**
 * Approval confidence panel: real check rows mapped to
 * Pass/Check/Blocked. Deliberately not a score.
 */
export function confidenceRows(
  checks: readonly { label: string; status: 'pass' | 'warn' | 'fail'; detail: string }[],
  extras: readonly ConfidenceRow[] = [],
): ConfidenceRow[] {
  const rows: ConfidenceRow[] = checks.map((c) => ({
    label: c.label,
    detail: c.detail,
    state: c.status === 'pass' ? 'Pass' : c.status === 'warn' ? 'Check' : 'Blocked',
  }));
  return [...rows, ...extras];
}

export function confidenceSummary(rows: readonly ConfidenceRow[]): string {
  const blocked = rows.filter((r) => r.state === 'Blocked').length;
  const check = rows.filter((r) => r.state === 'Check').length;
  if (blocked > 0) return `${blocked} blocked — fix before approving`;
  if (check > 0) return `${check} to check — nothing blocked`;
  return 'All checks pass — your approval is still required';
}

export type TimelineState = 'done' | 'current' | 'waiting' | 'blocked';

export interface TimelineStep {
  label: string;
  detail: string;
  state: TimelineState;
}

/**
 * Agency authorization timeline: recorded -> internal -> client ->
 * export unlock. Expired/missing authorization blocks clipping.
 */
export function authorizationTimeline(input: {
  hasAuthorization: boolean;
  authorizationValid: boolean;
  authorisedBy?: string;
  expiresAt?: string;
  clipStatus?: string | null;
}): TimelineStep[] {
  const status = input.clipStatus ?? null;
  const internalDone =
    status === 'pending_client_approval' || status === 'approved';
  const clientDone = status === 'approved';
  return [
    {
      label: 'Authorization recorded',
      detail: !input.hasAuthorization
        ? 'No permission on file — clipping is blocked'
        : input.authorizationValid
          ? `By ${input.authorisedBy ?? 'the creator'} · until ${input.expiresAt ?? '—'}`
          : `Expired ${input.expiresAt ?? ''} — clipping is blocked`,
      state: !input.hasAuthorization || !input.authorizationValid ? 'blocked' : 'done',
    },
    {
      label: 'Internal review',
      detail: internalDone
        ? 'Your team approved this exact version'
        : status === 'pending_internal_approval'
          ? 'Waiting for your team'
          : 'Starts after a clip draft is built',
      state: internalDone ? 'done' : status === 'pending_internal_approval' ? 'current' : 'waiting',
    },
    {
      label: 'Client approval',
      detail: clientDone
        ? 'The creator client approved'
        : status === 'pending_client_approval'
          ? 'Waiting — plain next step: send it to the client'
          : 'After internal review',
      state: clientDone ? 'done' : status === 'pending_client_approval' ? 'current' : 'waiting',
    },
    {
      label: 'Export unlock',
      detail: clientDone
        ? 'Download unlocked — you post it yourself'
        : 'Download stays locked until both approvals',
      state: clientDone ? 'done' : 'waiting',
    },
  ];
}

export interface CommandItem {
  id: string;
  group: 'Create' | 'Go to' | 'This workspace';
  label: string;
  hint: string;
  shortcut?: string;
}

/** Command palette filter (cmdk pattern, own implementation). */
export function filterCommands(
  items: readonly CommandItem[],
  query: string,
): CommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...items];
  return items.filter(
    (i) =>
      i.label.toLowerCase().includes(q) ||
      i.hint.toLowerCase().includes(q) ||
      i.group.toLowerCase().includes(q),
  );
}

export interface DraftWallItem {
  id: string;
  title: string;
  kind: string;
  statusLabel: string;
  blocked: boolean;
  evidence?: EvidenceBadgeModel;
  /** Card v2: hook (2 lines), one evidence line, blocker shown first. */
  hook?: string;
  evidenceLine?: string;
  blocker?: string;
}

/** Draft wall ordering: exceptions/blockers first, then the rest. */
export function sortDraftWall<T extends { blocked: boolean }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => Number(b.blocked) - Number(a.blocked));
}
