import { Suspense, lazy, useState } from 'react';
import { ArrowRight, Loader2, Play } from 'lucide-react';
import type { CreatorWorkspace, ReelRun, SetupServiceCheck } from '../types/studio';
import {
  ESTIMATED_REEL_START_USD,
  checkCostLimits,
  computeSpendTotals,
  formatInr,
  formatUsd,
  getKeySourceDisplayLabel,
} from '../lib/costCalculator';
import { apiFetchJson, formatApiErrorForUi, makeReelAndWait } from '../lib/apiClient';
import { GEMINI_TTS_VOICES } from '../lib/audioProcessing';
// Heavy Home panels load after first paint (v3 code-split).
const ScriptSourcesPanel = lazy(() => import('./ScriptSourcesPanel').then((m) => ({ default: m.ScriptSourcesPanel })));
const DemoModePanel = lazy(() => import('./DemoModePanel').then((m) => ({ default: m.DemoModePanel })));
const FullAutoPanel = lazy(() => import('./FullAutoPanel').then((m) => ({ default: m.FullAutoPanel })));
import { fullAutoMakeReelPayload, type FullAutoConcept } from '../lib/fullAuto';
import { HOME_ACTIONS, countDraftsWaiting, plainError, type ProductionSubTabId, type TabId } from '../lib/uxNav';
import { DraftWall, EvidenceBadge } from './FigmaUi';
import { LatestDraftEntry, selectLatestDraft } from './LatestDraftEntry';
import { CutDivider, ProofSeal, SlateStrip } from './ProofSlate';
import { StatePanel } from './StateLibrary';
import { ImproveProofCutPanel } from './ImproveProofCutPanel';
import { evidenceBadge, sortDraftWall, type DraftWallItem } from '../lib/figmaUi';
import { ReviewRepairPanel } from './ReviewRepairPanel';
import type { ProofCutMode } from '../lib/personalMode';

interface OverviewViewProps {
  workspace: CreatorWorkspace;
  setupChecks: SetupServiceCheck[];
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
  onNavigate: (tab: TabId, runId?: string, subTab?: ProductionSubTabId) => void;
  /** Carry the composer topic into the Create wizard (editable there). */
  onOpenCreateWithTopic: (topic: string) => void;
  mode?: ProofCutMode;
}

function isOlderThan24h(iso?: string): boolean {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() > 24 * 60 * 60 * 1000;
}

function formatShortTime(iso?: string): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

function liveRunsForWall(workspace: CreatorWorkspace) {
  return workspace.reelRuns.filter(
    (r) => r.id !== 'run-calibration-fail' &&
      (r.approvalStatus === 'pending_creator_approval' || r.approvalStatus.startsWith('blocked')),
  );
}

export function OverviewView({
  workspace,
  setupChecks,
  onWorkspaceUpdated,
  onNavigate,
  onOpenCreateWithTopic,
  mode = 'agency',
}: OverviewViewProps) {
  const [focusPrompt, setFocusPrompt] = useState('');
  const [strictPassCheck, setStrictPassCheck] = useState(false);
  const [includeVoiceover, setIncludeVoiceover] = useState(true);
  const [ttsVoiceName, setTtsVoiceName] = useState(workspace.voiceProfile.ttsVoiceName || 'Charon');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  const draftsWaiting = countDraftsWaiting(workspace);
  // Draft wall (Figma frame 18): real pending/blocked drafts only,
  // exceptions first. No sample cards, no invented metrics.
  const draftWallItems: DraftWallItem[] = sortDraftWall([
    ...liveRunsForWall(workspace).map((r) => ({
      id: `run:${r.id}`,
      title: r.title,
      kind: 'Topic reel',
      statusLabel: r.approvalStatus.replace(/_/g, ' '),
      hook: r.hook,
      evidenceLine: r.critique ? 'Checks recorded — no virality score' : 'Not checked yet',
      blocker: r.approvalStatus.startsWith('blocked') ? r.approvalStatus.replace(/_/g, ' ') : undefined,
      blocked: r.approvalStatus.startsWith('blocked'),
      evidence: evidenceBadge({ pending: r.approvalStatus === 'pending_creator_approval' }),
    })),
    ...(workspace.uploadReels ?? [])
      .filter((r) => r.status === 'pending_approval')
      .map((r) => ({
        id: `upload:${r.id}`,
        title: r.title,
        kind: 'Your video',
        statusLabel: r.lintPassed ? 'Checks passing · pending approval' : 'Blocked by checks',
        hook: r.hook,
        evidenceLine: r.pacingLabel,
        blocker: r.blockingIssues[0],
        blocked: !r.lintPassed,
        evidence: evidenceBadge({ licenceUnknown: /not verified|unknown/i.test(r.licenceNote) }),
      })),
    ...(workspace.agencyClipDrafts ?? [])
      .filter((c) => c.status === 'pending_internal_approval' || c.status === 'pending_client_approval')
      .map((c) => ({
        id: `agency:${c.id}`,
        title: c.topic || c.sourceTitle,
        kind: 'Agency clip',
        statusLabel: c.status === 'pending_client_approval' ? 'Client stage' : 'Internal stage',
        hook: c.topic || c.sourceTitle,
        evidenceLine: 'Authorization checked server-side before clipping',
        blocked: false,
        evidence: evidenceBadge({ pending: true }),
      })),
  ]);
  const liveRuns = workspace.reelRuns.filter((r) => r.id !== 'run-calibration-fail');
  const calibrationFixtureCount = workspace.reelRuns.length - liveRuns.length;
  const latestRun: ReelRun | undefined = liveRuns[0];
  const pendingApprovalRun = liveRuns.find((r) => r.approvalStatus === 'pending_creator_approval');
  const blockedRun = liveRuns.find((r) => r.approvalStatus === 'blocked_failed_critique' || r.approvalStatus === 'blocked_failed_lint' || r.approvalStatus === 'blocked_failed_pacing' || r.approvalStatus === 'blocked_failed_format');
  const safetyAlertsCount = workspace.inbox.filter(
    (i) => i.category === 'safety_flag' && i.status === 'needs_human_only'
  ).length;
  const brandPendingCount = workspace.inbox.filter(
    (i) => i.category === 'brand_enquiry' && i.status === 'pending_approval'
  ).length;
  const pendingVoiceProps = workspace.voiceProfile.pendingProposals.filter((p) => p.status === 'pending').length;

  const geminiCheck = setupChecks.find((c) => c.id === 'gemini-api');
  const groundingCheck = setupChecks.find((c) => c.id === 'gemini-grounding');
  const igCheck = setupChecks.find((c) => c.id === 'instagram-api');
  const spendTotals = computeSpendTotals(workspace.auditLog);
  const preflightCap = checkCostLimits({
    spentTodayUsd: spendTotals.todaySpentUsd,
    spentThisMonthUsd: spendTotals.monthSpentUsd,
    currentRunSpentUsd: 0,
    estimatedNextStepUsd: ESTIMATED_REEL_START_USD,
    limits: workspace.costLimits,
  });

  // Compute single clear "Next Step" (Section 2)
  const nextStep = (() => {
    if (workspace.systemPaused) {
      return {
        label: 'System is paused — resume when ready',
        detail: 'All agent generation and inbox drafting are frozen until you click Resume in the top bar.',
        cta: 'Open Settings & connections',
        targetTab: 'setup' as const,
      };
    }
    if (safetyAlertsCount > 0) {
      return {
        label: `Review ${safetyAlertsCount} safety-flagged message(s) personally`,
        detail: 'Threats, abuse, self-harm, or prompt injections are never answered by AI. Handle them in Inbox first.',
        cta: 'Open Voice & messages',
        targetTab: 'voice' as const,
      };
    }
    if (blockedRun) {
      return {
        label: `Blocked reel needs a decision: "${blockedRun.title}"`,
        detail: `It did not pass the quality check (${blockedRun.critique?.overallScore ?? '—'}/10${blockedRun.coherenceLint && !blockedRun.coherenceLint.allPassed ? ', caption/timing check failed' : ''}), so it cannot be approved yet. Open it to see why and ask for changes. Nothing posts automatically.`,
        cta: 'See why and fix it',
        targetTab: 'studio' as const,
        runId: blockedRun.id,
      };
    }
    if (pendingApprovalRun) {
      return {
        label: `A draft is waiting for you: "${pendingApprovalRun.title}"`,
        detail: `Waiting for approval · Critique ${pendingApprovalRun.critique?.verdict ?? 'N/A'} (${pendingApprovalRun.critique?.overallScore ?? 0}/10) · Cost ${formatUsd(pendingApprovalRun.totalCostUsd)} (${formatInr(pendingApprovalRun.totalCostInr)}).`,
        cta: 'Review and decide',
        targetTab: 'studio' as const,
        runId: pendingApprovalRun.id,
      };
    }
    if (pendingVoiceProps > 0) {
      return {
        label: `Confirm ${pendingVoiceProps} proposed Voice Profile update(s)`,
        detail: 'The system learned from your edits and is asking your permission before updating what it believes your voice is.',
        cta: 'Review Voice Proposals',
        targetTab: 'voice' as const,
      };
    }
    return {
      label: 'Make your first reel below — or pick a job above',
      detail: 'Type a topic (or leave it blank) and ProofCut drafts a reel with captions and a cover. You approve it before anything is posted.',
      cta: 'Check connections first',
      targetTab: 'setup' as const,
    };
  })();

  // Six operational areas from Section 2
  const areas = [
    {
      name: '1. Signals',
      role: 'What people search, comment, and ask about',
      status:
        igCheck?.status === 'Working'
          ? 'Working'
          : workspace.inbox.length > 0
          ? 'Waiting'
          : 'Not connected yet',
      lastAction:
        workspace.inbox.length > 0
          ? `${workspace.inbox.length} pasted/logged message(s) triaged (${brandPendingCount} brand, ${safetyAlertsCount} safety). Live Instagram Comments API: Not connected yet.`
          : 'Instagram Comments/Insights API is Not connected yet. Paste audience questions manually in Voice & Inbox.',
      lastWhen: workspace.inbox[0]?.receivedAt,
      targetTab: 'voice' as const,
    },
    {
      name: '2. Market Radar',
      role: 'Fresh US TikTok (research only) & Instagram trends',
      status:
        groundingCheck?.status === 'Working'
          ? 'Working'
          : groundingCheck?.status === 'Failed'
          ? 'Failed'
          : latestRun?.trendsChecked?.length
          ? 'Working'
          : 'Waiting',
      lastAction:
        latestRun?.trendFreshnessNote ??
        'No live trend run yet. Run Setup connection test to verify Google Search Grounding quota.',
      lastWhen: latestRun?.createdAt,
      targetTab: 'setup' as const,
    },
    {
      name: '3. Orchestrator',
      role: 'Decides what to make next, format, and IST posting slot',
      status: workspace.systemPaused
        ? 'Waiting'
        : latestRun?.approvalStatus === 'stopped_cost_limit'
        ? 'Failed'
        : latestRun
        ? 'Working'
        : 'Waiting',
      lastAction: latestRun
        ? `Last decision: "${latestRun.title}" (${latestRun.recommendedFormat}) · Slot: ${latestRun.suggestedPostTimeIst} · State: ${latestRun.approvalStatus.replace(/_/g, ' ')}`
        : 'Waiting for your first one-button run.',
      lastWhen: latestRun?.createdAt,
      targetTab: 'studio' as const,
    },
    {
      name: '4. Content Engine',
      role: 'Ideas, 3-viewpoint critique, storyboards, 3 captions',
      status:
        geminiCheck?.status === 'Failed'
          ? 'Failed'
          : latestRun
          ? 'Working'
          : 'Waiting',
      lastAction: latestRun
        ? `${latestRun.council.length} council viewpoints, ${latestRun.scenes.length} storyboard scenes, ${latestRun.captionOptions.length} caption styles.`
        : 'Ready — uses creator-owned carousels & notes first.',
      lastWhen: latestRun?.createdAt,
      targetTab: 'studio' as const,
    },
    {
      name: '5. Creative Studio',
      role: 'Playable 9:16 reel, cover PNG, technical & Stranger checks',
      status: latestRun
        ? latestRun.critique?.verdict === 'FAIL'
          ? 'Failed'
          : latestRun.decision === 'nothing_worth_making'
          ? 'Waiting'
          : 'Working'
        : 'Waiting',
      lastAction: latestRun
        ? latestRun.critique
          ? `Stranger Critique: ${latestRun.critique.verdict} (${latestRun.critique.overallScore}/10) · ${latestRun.audioTrackNote}`
          : latestRun.nothingWorthMakingReason ?? 'No video generated on latest run.'
        : calibrationFixtureCount > 0
        ? 'No live reel run yet — press Make my reel above. (1 calibration FAIL example is kept in Studio to verify the gate blocks weak hooks.)'
        : 'Ready to render 9:16 night-readable video + real PNG cover locally.',
      lastWhen: latestRun?.createdAt,
      targetTab: 'studio' as const,
    },
    {
      name: '6. Publishing & Social',
      role: 'Approval queue, manual handover, results, overnight inbox',
      status:
        igCheck?.status === 'Not connected yet' || !igCheck
          ? 'Not connected yet'
          : 'Waiting',
      lastAction: `Auto-publish disabled (creator posts manually). Overnight inbox job: ${workspace.overnightInbox.status.toUpperCase()}. Logged post outcomes: ${workspace.outcomes.length}.`,
      lastWhen: workspace.outcomes[0]?.postedDate,
      targetTab: 'runs' as const,
    },
  ];

  async function handleOneButtonRun() {
    setRunning(true);
    setRunError(null);
    try {
      const data = await makeReelAndWait<{ run: ReelRun; workspace: CreatorWorkspace }>(
        workspace.id,
        {
            focusPrompt: focusPrompt.trim() || undefined,
            strictPassCheck,
            includeVoiceover,
            ttsVoiceName: includeVoiceover ? ttsVoiceName : undefined,
        }
      );
      onWorkspaceUpdated(data.workspace);
      setFocusPrompt('');
      onNavigate('studio', data.run?.id);
    } catch (err) {
      setRunError(formatApiErrorForUi(err));
    } finally {
      setRunning(false);
    }
  }

  async function handleFullAutoBuild(concept: FullAutoConcept) {
    const data = await makeReelAndWait<{ run: ReelRun; workspace: CreatorWorkspace }>(
      workspace.id,
      fullAutoMakeReelPayload(concept)
    );
    onWorkspaceUpdated(data.workspace);
    onNavigate('studio', data.run?.id);
  }

  return (
    <div className="space-y-8">
      {/* Home: the jobs, one click each */}
      <section aria-label="What do you want to make?" className="pc-hero-bg stamp-watermark cut-in space-y-3 p-4 sm:p-5" data-stamp="PROOF · n=MEASURED">
        <SlateStrip fields={[['ProofCut', 'Home'], ['Gate', 'Your approval'], ['Auto-publish', 'Off']]} />
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-[#171A2E]">What do you want to make<span className="text-[#B92C14]">?</span></h2>
          <p className="mt-1 text-sm text-[#454B66]">Drafts with receipts. Pick one — agency drafts wait for approval (optional in Personal Mode), nothing posts automatically.</p>
        </div>
        {/* Batch 14 lane G: latest draft (incl. Full Auto) one tap from Home. */}
        <LatestDraftEntry
          draft={selectLatestDraft(workspace)}
          onOpen={(draft) => onNavigate(draft.target.tab, draft.target.runId, draft.target.subTab)}
          onCreate={() => onNavigate('studio')}
        />
        {draftsWaiting.total > 0 && (
          <button
            type="button"
            onClick={() => onNavigate(draftsWaiting.target.tab, undefined, draftsWaiting.target.subTab)}
            className="pc-glass pc-neon-decision flex min-h-11 w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left"
          >
            <span className="text-sm font-semibold text-[#171A2E]">
              Needs you first: {draftsWaiting.total} draft{draftsWaiting.total === 1 ? '' : 's'} waiting for your approval
              <span className="block text-xs font-normal text-[#454B66]">
                {[
                  draftsWaiting.topicReels ? `${draftsWaiting.topicReels} from a topic` : '',
                  draftsWaiting.uploads ? `${draftsWaiting.uploads} from your uploads` : '',
                  draftsWaiting.agencyClips ? `${draftsWaiting.agencyClips} client clip${draftsWaiting.agencyClips === 1 ? '' : 's'}` : '',
                ].filter(Boolean).join(' · ')}
                {' '}— download unlocks after you approve.
              </span>
            </span>
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#8F210E]"><ProofSeal variant="decision" /> Review now <ArrowRight className="h-4 w-4" /></span>
          </button>
        )}
        <Suspense fallback={<p role="status" className="text-sm text-[#454B66]">Loading demo…</p>}><DemoModePanel /></Suspense>
        {/* v11: each action has its own composition — typed index card,
            filmstrip crop, client dossier. No uniform AI card grid,
            no repeated logo motif. */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {HOME_ACTIONS.map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={() => onNavigate(action.tab, undefined, action.subTab)}
              className={`pc-action pc-action-${action.id} group min-h-11 text-left ${
                action.id === 'topic' ? 'lg:col-span-7' : action.id === 'upload' ? 'lg:col-span-5 lg:mt-10' : 'lg:col-span-12'
              }`}
            >
              {action.id === 'topic' && (
                <span aria-hidden="true" className="pc-action-typed">
                  <span className="pc-action-typed-line">index funds for beginners<span className="pc-action-caret" /></span>
                  <span className="pc-action-typed-hook">Hook: “Your salary is not the plan.”</span>
                </span>
              )}
              {action.id === 'upload' && (
                <span aria-hidden="true" className="pc-action-filmstrip">
                  <span className="pc-action-frame-wide">16:9</span>
                  <span className="pc-action-crop-arrow">→</span>
                  <span className="pc-action-frame-tall">9:16</span>
                </span>
              )}
              {action.id === 'agency' && (
                <span aria-hidden="true" className="pc-action-dossier">
                  <span>Client authorization ✓</span>
                  <span>Internal → Client approval</span>
                  <span className="pc-action-sign">signed __________</span>
                </span>
              )}
              <span className="pc-action-body">
                <span className="flex items-center justify-between gap-2 text-lg font-bold tracking-tight">
                  {action.title}
                  <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" />
                </span>
                <span className="mt-1 block text-sm leading-relaxed opacity-80">{action.detail}</span>
                <span className="mt-2 block text-xs opacity-70">{action.example}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <Suspense fallback={<p role="status" className="text-sm text-[#454B66]">Loading Full Auto…</p>}><FullAutoPanel
        history={workspace.conceptHistory}
        onBuild={handleFullAutoBuild}
        disabled={workspace.systemPaused}
        disabledReason={workspace.systemPaused ? 'System is paused — resume to build.' : undefined}
      /></Suspense>

      <CutDivider label="Drafts / proof" />
      {draftWallItems.length === 0 ? (
        <StatePanel kind="empty" subject="drafts waiting" actionLabel="Make your first reel" onAction={() => onNavigate('studio')} />
      ) : (
      <DraftWall
        items={draftWallItems}
        onOpen={(item) => {
          if (item.id.startsWith('run:')) onNavigate('studio', item.id.slice(4));
          else if (item.id.startsWith('agency:')) onNavigate('production', undefined, 'agency');
          else onNavigate('production', undefined, 'upload');
        }}
      />
      )}

      {(() => { const run = liveRunsForWall(workspace)[0]; return (
      <ReviewRepairPanel mode={mode}
        draftTitle={run?.title ?? null}
        hook={run?.hook ?? null}
        durationSec={run?.lastExport?.durationSec ?? (run ? run.scenes.reduce((a, sc) => a + (sc.durationSec ?? 0), 0) : undefined)}
        provider={run?.stageResilience?.find((r) => r.providerUsed)?.providerUsed ?? null}
        costUsd={run?.totalCostUsd ?? null}
        repairs={run?.generationRepairs ?? []}
        licence={run?.musicTrack?.licence?.toLowerCase().includes('unknown') ? 'unknown' : run ? 'check' : 'unknown'}
        loudnessLufs={run?.lastExport?.measuredLufs ?? run?.audioLoudness?.estimatedLufs ?? null}
        onApproveExport={() => onNavigate('production', undefined, 'upload')}
        onRepairAgain={() => onNavigate('studio')} /> ); })()}
      <ImproveProofCutPanel workspace={workspace} setupChecks={setupChecks} onNavigate={onNavigate} />

      <section aria-label="Time saved" className="flex flex-wrap items-center gap-2 border border-dashed border-[#8B93B8] bg-[#FFFFFF] p-4">
        <p className="text-sm font-semibold text-[#171A2E]">Before / after time saved</p>
        <EvidenceBadge badge={evidenceBadge({ tbd: true })} />
        <p className="w-full text-xs text-[#454B66]">
          Measured after pilot. No invented claim — this fills in only from real timed runs.
        </p>
      </section>

      {(workspace.systemPaused || safetyAlertsCount > 0 || blockedRun || pendingVoiceProps > 0) && (
      <section className="border border-[#B92C14]/60 p-5 bg-[#FFFFFF]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-mono tracking-wider text-[#B92C14]">
              Next Step
            </p>
            <h2 className="text-lg font-semibold text-[#171A2E]">{nextStep.label}</h2>
            <p className="text-sm text-[#454B66]">{nextStep.detail}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(nextStep.targetTab, nextStep.runId)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-[#B92C14] bg-[#DDE2F2] text-[#B92C14] hover:bg-[#FBE3D8] transition-colors shrink-0 whitespace-nowrap"
          >
            {nextStep.cta}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
      )}

      {/* Start bar: one obvious way in */}
      <section className="space-y-3 border border-[#C6CCE4] bg-[#FFFFFF] p-5">
        <div>
          <h2 className="text-base font-semibold text-[#171A2E]">Start with a topic</h2>
          <p className="mt-0.5 text-sm text-[#454B66]">
            Type an idea, or leave it blank to use your own material. You approve the draft before anything is posted.
          </p>
        </div>
        <form
          aria-busy={running}
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!running && !workspace.systemPaused) void handleOneButtonRun();
          }}
        >
          <label htmlFor="overview-focus" className="sr-only">Topic for your reel</label>
          <input
            id="overview-focus"
            type="text"
            value={focusPrompt}
            onChange={(e) => setFocusPrompt(e.target.value)}
            placeholder="What should the reel be about? e.g. index funds for beginners"
            className="min-h-12 flex-1 border border-[#8B93B8] bg-[#FFFFFF] px-4 py-3 text-base text-[#171A2E] placeholder:text-[#4E5570] focus:border-[#B92C14] focus:outline-none"
          />
          <button
            type="submit"
            disabled={running || workspace.systemPaused}
            className="cut-corner inline-flex min-h-12 items-center justify-center gap-2 border border-[#B92C14] bg-[#B92C14] px-5 py-3 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8F210E] disabled:opacity-40"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {running ? 'Making your reel…' : 'Make my reel'}
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => onOpenCreateWithTopic(focusPrompt)}
            className="inline-flex min-h-12 items-center justify-center border border-[#B92C14] bg-[#FDECE6] px-5 py-3 text-sm font-semibold text-[#B92C14] hover:bg-[#FBE3D8] disabled:opacity-40"
          >
            Continue in Create
          </button>
          <button
            type="button"
            onClick={() => onNavigate('production', undefined, 'upload')}
            className="inline-flex min-h-12 items-center justify-center border border-[#8B93B8] bg-[#FFFFFF] px-5 py-3 text-sm font-medium text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14]"
          >
            Use my video instead
          </button>
        </form>
        <details className="border border-[#C6CCE4] bg-[#E7EAF6] px-3">
          <summary className="text-sm font-medium text-[#171A2E]">More options (voice, quality)</summary>
          <div className="pb-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          <div className="md:col-span-2">
            <label htmlFor="overview-voice" className="block text-xs font-medium text-[#454B66] mb-1">
              Voiceover voice
            </label>
            <select
              id="overview-voice"
              value={ttsVoiceName}
              disabled={!includeVoiceover}
              onChange={(e) => setTtsVoiceName(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14] disabled:opacity-40"
            >
              {GEMINI_TTS_VOICES.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex flex-col justify-end gap-1.5 text-xs text-[#171A2E]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeVoiceover}
                onChange={(e) => setIncludeVoiceover(e.target.checked)}
              />
              <span>Voiceover on</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={strictPassCheck}
                onChange={(e) => setStrictPassCheck(e.target.checked)}
              />
              <span>Strict quality check</span>
            </label>
          </div>
        </div>
          </div>
        </details>

        <p className="text-xs text-[#4E5570] tabular-nums">
          Spending limits (estimates, not a payment): max {formatUsd(workspace.costLimits.maxPerReelUsd)}/reel · max{' '}
          {formatUsd(workspace.costLimits.maxDailyUsd)}/day · max {formatUsd(workspace.costLimits.maxMonthlyUsd)}/month · MTD:{' '}
          {formatUsd(spendTotals.monthSpentUsd)} · Key: {getKeySourceDisplayLabel(workspace.geminiKeySource)} · Auto-publish: OFF
        </p>

        <Suspense fallback={<p role="status" className="text-sm text-[#454B66]">Loading script sources…</p>}><ScriptSourcesPanel
          workspace={workspace}
          currentScriptPrompt={focusPrompt}
          latestRun={latestRun}
          onApplyScriptPrompt={(text) => setFocusPrompt(text)}
          onWorkspaceUpdated={onWorkspaceUpdated}
        /></Suspense>

        {!preflightCap.allowed && (
          <div role="alert" className="border border-[#B92C14] bg-[#E7EAF6] p-3 text-xs font-mono text-[#171A2E] space-y-2">
            <p className="font-semibold text-[#B92C14]">
              [PRE-RUN CAP WARNING — GENERATION WILL STOP BEFORE SPENDING]
            </p>
            <p>{preflightCap.reason}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('setup')}
                className="px-2.5 py-1 border border-[#B92C14] bg-[#B92C14] text-[#FFFFFF] font-semibold"
              >
                Adjust limits in Settings
              </button>
              <button
                type="button"
                onClick={() => onNavigate('runs')}
                className="px-2.5 py-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E]"
              >
                Open Results
              </button>
            </div>
          </div>
        )}

        {running && (
          <p role="status" className="text-sm text-[#454B66]">
            Making your reel — this can take a minute. The draft will wait for your approval.
          </p>
        )}
        {runError && (
          <div role="alert" className="border border-[#B92C14]/70 bg-[#E7EAF6] p-3 text-sm text-[#171A2E] font-mono">
            {plainError(runError)}
          </div>
        )}
      </section>

      {/* Detail, tucked away until wanted */}
      <details className="border border-[#C6CCE4] bg-[#E7EAF6] p-4">
        <summary className="min-h-11 cursor-pointer text-sm font-semibold text-[#171A2E]">
          Behind the scenes — status, baseline and account detail
        </summary>
        <div className="mt-4 space-y-8">
      <section className="space-y-3">
        <div className="flex items-baseline justify-between border-b border-[#C6CCE4] pb-2">
          <h2 className="text-base font-semibold text-[#171A2E]">How each part is doing</h2>
          <span className="text-xs font-mono text-[#4E5570]">
            Real state from local disk · Old data (&gt;24h) is labelled [Old data]
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {areas.map((area) => {
            const old = isOlderThan24h(area.lastWhen);
            const isWorking = area.status === 'Working';
            return (
              <div
                key={area.name}
                className="border border-[#C6CCE4] p-4 bg-[#FFFFFF] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#171A2E]">{area.name}</h3>
                    <span
                      className={`text-xs font-mono font-semibold whitespace-nowrap ${
                        isWorking ? 'text-[#B92C14]' : 'text-[#454B66]'
                      }`}
                    >
                      [{area.status}]
                    </span>
                  </div>
                  <p className="text-xs text-[#4E5570]">{area.role}</p>
                  <p className="text-xs text-[#20243A] leading-relaxed">{area.lastAction}</p>
                </div>

                <div className="pt-2 border-t border-[#C6CCE4] flex items-center justify-between text-xs font-mono text-[#4E5570]">
                  <span>
                    {formatShortTime(area.lastWhen)} {old ? '[Old data]' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate(area.targetTab)}
                    className="underline text-[#B92C14] hover:text-[#171A2E]"
                  >
                    Open
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Baseline & First-30-Days Reality Check */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="border border-[#C6CCE4] bg-[#FFFFFF] p-4 space-y-3">
          <div className="flex items-baseline justify-between border-b border-[#C6CCE4] pb-2">
            <h2 className="text-sm font-semibold text-[#171A2E]">
              Recorded Baseline — {workspace.handle}
            </h2>
            <span className="text-xs font-mono text-[#4E5570]">
              Typed {workspace.baseline.measuredDate} (Not live API)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm tabular-nums">
            <div>
              <p className="text-xs text-[#4E5570]">Followers</p>
              <p className="text-xl font-semibold text-[#171A2E]">{workspace.baseline.followers}</p>
            </div>
            <div>
              <p className="text-xs text-[#4E5570]">Carousels</p>
              <p className="text-xl font-semibold text-[#171A2E]">{workspace.baseline.carouselPosts}</p>
            </div>
            <div>
              <p className="text-xs text-[#4E5570]">Reels</p>
              <p className="text-xl font-semibold text-[#171A2E]">{workspace.baseline.reelsPublished}</p>
            </div>
            <div>
              <p className="text-xs text-[#4E5570]">Views (28d)</p>
              <p className="text-xl font-semibold text-[#B92C14]">{workspace.baseline.views28d}</p>
            </div>
          </div>
          <p className="text-xs text-[#454B66]">{workspace.baseline.sourceNote}</p>
        </div>

        <div className="border border-[#C6CCE4] bg-[#FFFFFF] p-4 space-y-2.5">
          <div className="flex items-baseline justify-between border-b border-[#C6CCE4] pb-2">
            <h2 className="text-sm font-semibold text-[#171A2E]">First 30 Days & Account Status</h2>
            <span className="text-xs font-mono text-[#B92C14]">Milestone: 200 followers</span>
          </div>
          <ul className="text-xs text-[#20243A] space-y-1.5 list-disc pl-4">
            <li>
              <strong>Cadence test:</strong> Start modest ({workspace.voiceProfile.weeklyTargetReels} posts/week) and test{' '}
              <strong>10:30 PM IST</strong> vs <strong>12:30 AM IST</strong>.
            </li>
            <li>
              <strong>Trial Reels:</strong>{' '}
              {workspace.accountHealth.trialReelsUnlocked
                ? 'Unlocked (>= 200 followers).'
                : `Locked until 200 followers (${workspace.baseline.followers}/200 currently).`}
            </li>
            <li>
              <strong>Account Type:</strong> {workspace.accountHealth.accountType}.
            </li>
            <li>
              <strong>Build-in-public rule:</strong> Make 1 reel/week about this system once real post numbers exist — zero revenue figures until real money arrives.
            </li>
          </ul>
        </div>
      </section>
        </div>
      </details>
    </div>
  );
}