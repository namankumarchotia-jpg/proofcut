import { ArrowRight } from 'lucide-react';
import type { CreatorWorkspace } from '../types/studio';
import type { ProductionSubTabId, TabId } from '../lib/uxNav';

/**
 * Batch 14 lane G — autodraft access parity.
 *
 * The most recent draft must be one tap from Home and from Create, the
 * same fix the AI Studio app got separately. A Full Auto (autodraft) run
 * lands in reelRuns like any topic draft, so "latest draft" is selected
 * across all three pipelines — topic reels, uploaded-media drafts and
 * agency clips — not just the one a screen happens to show.
 *
 * Selection semantics follow the existing draft definitions:
 * - Still a draft: waiting for approval, blocked by checks (topic reels,
 *   as on the Home draft wall), approved but not posted, or sent back
 *   for changes. Posted, rejected, passed/no-reel and cost-stopped runs
 *   are finished, not drafts, and never surface here. The calibration
 *   fixture is excluded everywhere else and here too.
 * - Newest wins by createdAt. Draft records carry no updatedAt, and
 *   decision timestamps (approvedAt/decidedAt) are deliberately not
 *   used: approving an old draft must not bury a newer one. Array order
 *   is not trusted either — timestamps decide, with pipeline order
 *   (topic, upload, agency) then position as a stable tie-break.
 * - A missing or unparseable createdAt sorts oldest, never newest.
 */

export type LatestDraftKind = 'topic' | 'upload' | 'agency';

export interface LatestDraft {
  kind: LatestDraftKind;
  id: string;
  title: string;
  /** Plain words for where this draft came from. */
  kindLabel: string;
  /** Plain words for what state it is in. */
  statusLabel: string;
  createdAt: string;
  /** Where one tap lands. Topic drafts open the exact run in Create;
   * upload/agency drafts open their queue in Your videos & drafts
   * (that screen has no per-draft focus yet — same as the draft wall). */
  target: { tab: TabId; subTab?: ProductionSubTabId; runId?: string };
}

type DraftSource = Pick<CreatorWorkspace, 'reelRuns' | 'uploadReels' | 'agencyClipDrafts'>;

const CALIBRATION_RUN_ID = 'run-calibration-fail';

function topicStatusLabel(status: string): string | null {
  if (status === 'pending_creator_approval') return 'Waiting for your approval';
  if (status.startsWith('blocked')) return 'Blocked by checks — open it to see why';
  if (status === 'approved_ready_to_post') return 'Approved — ready for you to post';
  return null; // posted_manually, rejected_by_creator, passed_no_reel, stopped_cost_limit
}

function uploadStatusLabel(status: string): string | null {
  if (status === 'pending_approval') return 'Waiting for your approval';
  if (status === 'approved') return 'Approved — ready for you to post';
  if (status === 'rework_requested') return 'Changes requested';
  return null; // rejected
}

function agencyStatusLabel(status: string): string | null {
  if (status === 'pending_internal_approval') return 'Waiting for internal approval';
  if (status === 'pending_client_approval') return 'Waiting for client approval';
  if (status === 'approved') return 'Approved — ready to hand over';
  if (status === 'rework_requested') return 'Changes requested';
  return null; // rejected, clip_plan (a plan, not a draft yet)
}

function createdAtMs(iso: string | undefined): number {
  const ms = iso ? new Date(iso).getTime() : NaN;
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

/** The single most recent live draft across all pipelines, or null. */
export function selectLatestDraft(workspace: DraftSource): LatestDraft | null {
  const candidates: LatestDraft[] = [];

  for (const run of workspace.reelRuns ?? []) {
    if (run.id === CALIBRATION_RUN_ID) continue;
    const statusLabel = topicStatusLabel(run.approvalStatus);
    if (!statusLabel) continue;
    candidates.push({
      kind: 'topic',
      id: run.id,
      title: run.title?.trim() || run.hook?.trim() || 'Untitled draft',
      kindLabel: 'From a topic',
      statusLabel,
      createdAt: run.createdAt,
      target: { tab: 'studio', runId: run.id },
    });
  }
  for (const reel of workspace.uploadReels ?? []) {
    const statusLabel = uploadStatusLabel(reel.status);
    if (!statusLabel) continue;
    candidates.push({
      kind: 'upload',
      id: reel.id,
      title: reel.title?.trim() || reel.topic?.trim() || 'Untitled draft',
      kindLabel: 'From your video',
      statusLabel,
      createdAt: reel.createdAt,
      target: { tab: 'production', subTab: 'upload' },
    });
  }
  for (const clip of workspace.agencyClipDrafts ?? []) {
    const statusLabel = agencyStatusLabel(clip.status);
    if (!statusLabel) continue;
    candidates.push({
      kind: 'agency',
      id: clip.id,
      title: clip.topic?.trim() || clip.sourceTitle?.trim() || 'Untitled draft',
      kindLabel: 'Client clip',
      statusLabel,
      createdAt: clip.createdAt,
      target: { tab: 'production', subTab: 'agency' },
    });
  }

  let latest: LatestDraft | null = null;
  for (const candidate of candidates) {
    // Strictly newer replaces; equal timestamps keep the earlier
    // candidate (topic before upload before agency, then array order).
    if (!latest || createdAtMs(candidate.createdAt) > createdAtMs(latest.createdAt)) {
      latest = candidate;
    }
  }
  return latest;
}

function formatDraftTime(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return 'date not recorded';
  return `${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

interface LatestDraftEntryProps {
  draft: LatestDraft | null;
  /** One tap: open this exact draft (or its queue for upload/agency). */
  onOpen: (draft: LatestDraft) => void;
  /** Empty state only: start making a draft. */
  onCreate: () => void;
  createLabel?: string;
}

/**
 * Prominent one-tap entry to the latest draft, shared by Home and
 * Create so the two surfaces can never disagree. Plain bordered block
 * in the existing palette — no new decoration.
 */
export function LatestDraftEntry({ draft, onOpen, onCreate, createLabel = 'Create a reel' }: LatestDraftEntryProps) {
  if (!draft) {
    return (
      <section aria-label="Latest draft" className="border border-[#C6CCE4] bg-[#FFFFFF] px-4 py-3">
        <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#454B66]">Latest draft</p>
        <p className="mt-1 text-sm text-[#2B3049]">
          No draft yet. When ProofCut makes one — from a topic, your video, a client clip, or Full
          Auto — it will be one tap from here.
        </p>
        <button
          type="button"
          onClick={onCreate}
          className="cut-corner mt-2 inline-flex min-h-11 items-center gap-2 border border-[#B92C14] bg-[#B92C14] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8F210E]"
        >
          {createLabel} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(draft)}
      aria-label={`Open latest draft: ${draft.title}. ${draft.kindLabel}, ${draft.statusLabel}.`}
      className="block min-h-11 w-full border border-[#B92C14] bg-[#FFFFFF] px-4 py-3 text-left hover:bg-[#FDECE6]"
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#B92C14]">
          Latest draft
        </span>
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#8F210E]">
          Open it <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </span>
      </span>
      <span className="mt-1 block text-base font-semibold text-[#171A2E]">{draft.title}</span>
      <span className="mt-0.5 block text-sm text-[#454B66]">
        {draft.kindLabel} · {draft.statusLabel} · made {formatDraftTime(draft.createdAt)}
      </span>
    </button>
  );
}
