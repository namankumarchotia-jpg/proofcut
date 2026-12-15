import { useEffect, useState, type FormEvent } from 'react';
import { Check, CheckSquare, Plus } from 'lucide-react';
import type {
  CreatorWorkspace,
  PostOutcome,
  ThumbnailOptionKind,
  YardstickTestResult,
} from '../types/studio';
import {
  DEFAULT_COST_LIMITS,
  ESTIMATED_REEL_START_USD,
  checkCostLimits,
  computeCapProgressPct,
  computeSpendTotals,
  formatInr,
  formatUsd,
  getKeySourceDisplayLabel,
  summarizeRunModels,
} from '../lib/costCalculator';
import { PLAIN_COPY } from '../lib/uiV2';
import { canApproveReel } from '../lib/critiqueRules';
import { scriptGateForRun } from '../lib/scriptAuditGate';
import { approvalAuditsForRun } from '../lib/batch25Wiring';
import { describeAudioHookEvidence } from '../lib/audioHookEvidence';
import type { ProofCutMode } from '../lib/personalMode';
import { computeProofSummary, interpretPostOutcome } from '../lib/proofStats';
import { outcomeGate, proofGateForOutcomes } from '../lib/batch28Wiring';
import { computeLocalAnalytics } from '../lib/desktopFeatures';
import {
  buildThumbnailOptionsBlueprint,
  computeHookScore,
  computeRetentionRead,
} from '../lib/hookScore';

interface RunsResultsViewProps {
  workspace: CreatorWorkspace;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
  onOpenRunInStudio: (runId: string) => void;
  /** Batch 23A: personal warns on the script/quality gates, agency blocks. */
  mode?: ProofCutMode;
}

function fmtBlank(val: number | null | undefined, suffix = ''): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return `${val.toLocaleString()}${suffix}`;
}

export function RunsResultsView({
  workspace,
  onWorkspaceUpdated,
  onOpenRunInStudio,
  mode = 'agency',
}: RunsResultsViewProps) {
  // Batch 28: plausibility audit gates the proof surface — corrupt
  // outcome rows are excluded from client-facing proof numbers and
  // disclosed, never averaged in (no 500% saves-per-reach).
  const proofGate = proofGateForOutcomes(workspace.outcomes, {
    baselineFollowers: workspace.baseline.followers,
  });
  const summary = computeProofSummary(workspace.baseline, proofGate.allowedOutcomes);
  const localAnalytics = computeLocalAnalytics(
    workspace.reelRuns,
    workspace.outcomes,
    workspace.scheduledPosts ?? []
  );

  // Cost limits editor (per-reel, daily, monthly)
  const [maxPerReelUsd, setMaxPerReelUsd] = useState(workspace.costLimits.maxPerReelUsd);
  const [maxDailyUsd, setMaxDailyUsd] = useState(workspace.costLimits.maxDailyUsd);
  const [maxMonthlyUsd, setMaxMonthlyUsd] = useState(workspace.costLimits.maxMonthlyUsd);
  const [capSaving, setCapSaving] = useState(false);
  const [capMsg, setCapMsg] = useState<string | null>(null);
  const [capErr, setCapErr] = useState<string | null>(null);

  useEffect(() => {
    setMaxPerReelUsd(workspace.costLimits.maxPerReelUsd);
    setMaxDailyUsd(workspace.costLimits.maxDailyUsd);
    setMaxMonthlyUsd(workspace.costLimits.maxMonthlyUsd);
  }, [
    workspace.costLimits.maxPerReelUsd,
    workspace.costLimits.maxDailyUsd,
    workspace.costLimits.maxMonthlyUsd,
  ]);

  // Outcome entry form (all numeric fields blank by default -> null!)
  const [linkedRunId, setLinkedRunId] = useState('');
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<PostOutcome['format']>('reel');
  const [postedDate, setPostedDate] = useState(new Date().toISOString().slice(0, 10));
  const [postedSlotIst, setPostedSlotIst] = useState<PostOutcome['postedSlotIst']>('10:30 PM IST');
  const [postedUrl, setPostedUrl] = useState('');
  const [views, setViews] = useState('');
  const [reach, setReach] = useState('');
  const [saves, setSaves] = useState('');
  const [shares, setShares] = useState('');
  const [likes, setLikes] = useState('');
  const [avgWatchTimeSec, setAvgWatchTimeSec] = useState('');
  const [skipRatePct, setSkipRatePct] = useState('');
  const [followerDelta, setFollowerDelta] = useState('');
  const [notes, setNotes] = useState('');
  const [outcomeBusy, setOutcomeBusy] = useState(false);
  const [outcomeMsg, setOutcomeMsg] = useState<string | null>(null);

  // Calibration Yardstick state
  const [yardstick, setYardstick] = useState<YardstickTestResult | null>(null);
  const [yardstickBusy, setYardstickBusy] = useState(false);

  const spend = computeSpendTotals(workspace.auditLog);
  const monthPct = computeCapProgressPct(spend.monthSpentUsd, workspace.costLimits.maxMonthlyUsd);
  const dayPct = computeCapProgressPct(spend.todaySpentUsd, workspace.costLimits.maxDailyUsd);
  const preflightCheck = checkCostLimits({
    spentTodayUsd: spend.todaySpentUsd,
    spentThisMonthUsd: spend.monthSpentUsd,
    currentRunSpentUsd: 0,
    estimatedNextStepUsd: ESTIMATED_REEL_START_USD,
    limits: workspace.costLimits,
  });

  async function saveLimits(next: {
    maxPerReelUsd: number;
    maxDailyUsd: number;
    maxMonthlyUsd: number;
  }) {
    setCapSaving(true);
    setCapMsg(null);
    setCapErr(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/cost-limits`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not update caps.');
      onWorkspaceUpdated(data.workspace);
      const saved = data.workspace.costLimits;
      setCapMsg(
        `Saved caps: ${formatUsd(saved.maxPerReelUsd)}/reel · ${formatUsd(saved.maxDailyUsd)}/day · ${formatUsd(saved.maxMonthlyUsd)}/month.`
      );
    } catch (err) {
      setCapErr(err instanceof Error ? err.message : 'Failed to update caps.');
    } finally {
      setCapSaving(false);
    }
  }

  async function handleSaveCostLimits(e: FormEvent) {
    e.preventDefault();
    await saveLimits({ maxPerReelUsd, maxDailyUsd, maxMonthlyUsd });
  }

  async function handleResetDefaultCaps() {
    setMaxPerReelUsd(DEFAULT_COST_LIMITS.maxPerReelUsd);
    setMaxDailyUsd(DEFAULT_COST_LIMITS.maxDailyUsd);
    setMaxMonthlyUsd(DEFAULT_COST_LIMITS.maxMonthlyUsd);
    await saveLimits(DEFAULT_COST_LIMITS);
  }

  async function handleLogOutcome(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    // Batch 28: corrupt hand-copied numbers block logging; warns
    // (e.g. saves above reach) are disclosed but still loggable.
    const num = (v: string) => (v.trim() === '' ? null : Number(v));
    const gate = outcomeGate(
      {
        views: num(views), reach: num(reach), saves: num(saves),
        shares: num(shares), likes: num(likes),
        avgWatchTimeSec: num(avgWatchTimeSec), skipRatePct: num(skipRatePct),
        followerDelta: num(followerDelta),
      },
      { baselineFollowers: workspace.baseline.followers },
    );
    if (!gate.allowed) {
      setOutcomeMsg(`Not saved — ${gate.blocks.join(' ')}`);
      return;
    }
    setOutcomeMsg(gate.warns.length ? `Warning: ${gate.warns.join(' ')}` : null);
    setOutcomeBusy(true);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/outcomes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reelRunId: linkedRunId || undefined,
          title: title.trim(),
          format,
          postedDate,
          postedSlotIst,
          postedUrl: postedUrl.trim() || undefined,
          views,
          reach,
          saves,
          shares,
          likes,
          avgWatchTimeSec,
          skipRatePct,
          followerDelta,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setOutcomeMsg(data.error || 'Could not save this result.');
      }
      if (resp.ok) {
        onWorkspaceUpdated(data.workspace);
        setLinkedRunId('');
        setTitle('');
        setPostedUrl('');
        setViews('');
        setReach('');
        setSaves('');
        setShares('');
        setLikes('');
        setAvgWatchTimeSec('');
        setSkipRatePct('');
        setFollowerDelta('');
        setNotes('');
      }
    } finally {
      setOutcomeBusy(false);
    }
  }

  async function handleRunYardstick() {
    setYardstickBusy(true);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/yardstick/run`, { method: 'POST' });
      const data = await resp.json();
      if (resp.ok) {
        setYardstick(data.result);
        onWorkspaceUpdated(data.workspace);
      }
    } finally {
      setYardstickBusy(false);
    }
  }

  async function handleSelectRunThumbnail(runId: string, selectedThumbnailId: ThumbnailOptionKind) {
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/reels/${runId}/thumbnail-selection`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedThumbnailId }),
      });
      const data = await resp.json();
      if (resp.ok && data.workspace) {
        onWorkspaceUpdated(data.workspace);
      }
    } catch {
      // Keep UI responsive
    }
  }

  return (
    <div className="space-y-8">
      {/* SECTION 0: Local Analytics from Runs Ledger (Feature 10 — Zero Fake Platform Analytics) */}
      <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[#C6CCE4] pb-2">
          <div>
            <h2 className="text-base font-semibold text-[#171A2E]">
              How your reels did — {workspace.handle}
            </h2>
            <p className="text-xs text-[#454B66]">
              {PLAIN_COPY.resultsReady} {PLAIN_COPY.resultsNoScore} Counted only from reels made here, their check scores and costs, and results you typed in. Instagram or YouTube numbers are never invented.
            </p>
          </div>
          <span className="text-xs font-mono text-[#4E5570]">
            Reels counted: {localAnalytics.liveRunsCount} (+{localAnalytics.calibrationFixturesCount} test example)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs tabular-nums">
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Live Runs</p>
            <p className="text-lg font-semibold text-[#171A2E]">{localAnalytics.liveRunsCount}</p>
          </div>
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Checks pass rate</p>
            <p className="text-lg font-semibold text-[#B92C14]">
              {localAnalytics.passRatePct !== null ? `${localAnalytics.passRatePct}%` : '—'}
            </p>
          </div>
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Average check score</p>
            <p className="text-lg font-semibold text-[#171A2E]">
              {localAnalytics.avgCritiqueScore !== null ? `${localAnalytics.avgCritiqueScore}/10` : '—'}
            </p>
          </div>
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Avg Cost / Run</p>
            <p className="text-lg font-semibold text-[#171A2E]">
              {localAnalytics.avgCostPerLiveRunUsd !== null
                ? formatUsd(localAnalytics.avgCostPerLiveRunUsd)
                : '—'}
            </p>
          </div>
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Manual Scheduled</p>
            <p className="text-lg font-semibold text-[#171A2E]">{localAnalytics.scheduledCount}</p>
          </div>
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Logged Real Posts</p>
            <p className="text-lg font-semibold text-[#171A2E]">{localAnalytics.loggedOutcomesCount}</p>
          </div>
        </div>

        {localAnalytics.critiqueTrend.length > 0 && (
          <div className="space-y-1.5 text-xs">
            <p className="font-semibold text-[#171A2E]">Check score over time (7.2/10 release bar — a quality check, not a virality score):</p>
            <div className="space-y-1.5">
              {localAnalytics.critiqueTrend.map((pt) => (
                <div key={pt.runId} className="grid grid-cols-12 items-center gap-2 font-mono text-[11px]">
                  <span className="col-span-4 truncate text-[#20243A]">{pt.title}</span>
                  <div className="col-span-5 h-2.5 border border-[#8B93B8] bg-[#E7EAF6]">
                    <div
                      className="h-full bg-[#B92C14]"
                      style={{ width: `${Math.min(100, Math.round((pt.score / 10) * 100))}%` }}
                    />
                  </div>
                  <span className="col-span-3 text-right whitespace-nowrap text-[#454B66]">
                    <span className="text-[#B92C14]">{pt.score}/10</span> [{pt.verdict}] · {formatUsd(pt.costUsd)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 1: Runs Ledger (Every run, step, duration, model, cost, error) */}
      <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[#C6CCE4] pb-2">
          <div>
            <h2 className="text-base font-semibold text-[#171A2E]">
              All reel attempts ({workspace.reelRuns.length})
            </h2>
            <p className="text-xs text-[#454B66]">
              Every attempt: how long each step took, which AI model was used, what it cost, and why anything failed or fell back.
            </p>
          </div>
          <span className="text-xs font-mono text-[#B92C14] tabular-nums">
            MTD ({spend.monthKey}): {formatUsd(spend.monthSpentUsd)} ({formatInr(spend.monthSpentInr)}) /{' '}
            {formatUsd(workspace.costLimits.maxMonthlyUsd)}
          </span>
        </div>

        {/* Month-to-Date & Today Spend Bars */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 space-y-1.5">
            <div className="flex items-baseline justify-between font-mono">
              <span className="font-semibold text-[#171A2E]">Month-to-Date Spend ({spend.monthKey})</span>
              <span className="tabular-nums text-[#454B66]">
                {formatUsd(spend.monthSpentUsd)} ({formatInr(spend.monthSpentInr)}) /{' '}
                {formatUsd(workspace.costLimits.maxMonthlyUsd)} ({monthPct}%)
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Month-to-date spend bar"
              aria-valuenow={monthPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="w-full h-2.5 border border-[#8B93B8] bg-[#DDE2F2]"
            >
              <div className="h-full bg-[#B92C14]" style={{ width: `${monthPct}%` }} />
            </div>
          </div>

          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 space-y-1.5">
            <div className="flex items-baseline justify-between font-mono">
              <span className="font-semibold text-[#171A2E]">Today Spend ({spend.todayKey})</span>
              <span className="tabular-nums text-[#454B66]">
                {formatUsd(spend.todaySpentUsd)} ({formatInr(spend.todaySpentInr)}) /{' '}
                {formatUsd(workspace.costLimits.maxDailyUsd)} ({dayPct}%)
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Today spend bar"
              aria-valuenow={dayPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="w-full h-2.5 border border-[#8B93B8] bg-[#DDE2F2]"
            >
              <div className="h-full bg-[#B92C14]" style={{ width: `${dayPct}%` }} />
            </div>
          </div>
        </div>

        {/* Hard Cost Cap Controls (Token-Count Estimates, Not a Payment) */}
        <form
          onSubmit={handleSaveCostLimits}
          className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 space-y-2.5 text-xs"
        >
          <p className="text-[#454B66]">
            <strong className="text-[#171A2E]">Token-count cost caps (estimates, not a payment):</strong> Checked before calling Gemini for every stage and fallback. Defaults: $0.25/reel, $2.00/day, $5.00/month.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="runs-cap-reel" className="block font-medium text-[#454B66] mb-1">
                Max Cost / Reel (USD)
              </label>
              <input
                id="runs-cap-reel"
                type="number"
                step="0.01"
                min="0.01"
                value={maxPerReelUsd}
                onChange={(e) => setMaxPerReelUsd(Number(e.target.value))}
                className="w-28 px-2 py-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] font-mono tabular-nums focus:outline-none focus:border-[#B92C14]"
              />
            </div>
            <div>
              <label htmlFor="runs-cap-day" className="block font-medium text-[#454B66] mb-1">
                Max Daily Cost (USD)
              </label>
              <input
                id="runs-cap-day"
                type="number"
                step="0.01"
                min="0.05"
                value={maxDailyUsd}
                onChange={(e) => setMaxDailyUsd(Number(e.target.value))}
                className="w-28 px-2 py-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] font-mono tabular-nums focus:outline-none focus:border-[#B92C14]"
              />
            </div>
            <div>
              <label htmlFor="runs-cap-month" className="block font-medium text-[#454B66] mb-1">
                Max Monthly Cost (USD)
              </label>
              <input
                id="runs-cap-month"
                type="number"
                step="0.01"
                min="0.10"
                value={maxMonthlyUsd}
                onChange={(e) => setMaxMonthlyUsd(Number(e.target.value))}
                className="w-28 px-2 py-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] font-mono tabular-nums focus:outline-none focus:border-[#B92C14]"
              />
            </div>
            <button
              type="submit"
              disabled={capSaving}
              className="px-3 py-1.5 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer"
            >
              {capSaving ? 'Saving...' : 'Update Cost Limits'}
            </button>
            <button
              type="button"
              onClick={handleResetDefaultCaps}
              disabled={capSaving}
              className="px-3 py-1.5 font-medium border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
            >
              Reset Defaults
            </button>
            {capMsg && <span role="status" className="font-mono text-[#B92C14]">{capMsg}</span>}
          </div>
          {capErr && <p className="text-sm font-medium text-[#991B1B]" role="alert">Something went wrong: {capErr}</p>}
          {!preflightCheck.allowed && (
            <p role="alert" className="border border-[#B92C14] bg-[#DDE2F2] p-2 font-mono text-[#171A2E]">
              <span className="text-[#B92C14]">[CAP WARNING]</span> {preflightCheck.reason}
            </p>
          )}
        </form>

        <div className="space-y-3">
          {workspace.reelRuns.length === 0 && (
            <p role="status" className="border border-dashed border-[#8B93B8] bg-[#E7EAF6] p-4 text-sm text-[#454B66]">
              No reel attempts yet. Make your first draft from Home or Create — it will appear here with its checks and cost.
            </p>
          )}
          {workspace.reelRuns.map((run) => (
            <div key={run.id} className="border border-[#C6CCE4] bg-[#E7EAF6] p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold mr-2 text-[#B92C14]">
                    [{run.approvalStatus.replace(/_/g, ' ').toUpperCase()}]
                  </span>
                  <strong className="text-sm text-[#171A2E]">{run.title}</strong>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums text-[#454B66]">
                  <span>{new Date(run.createdAt).toLocaleString()}</span>
                  <span>{run.durationMs ? `${(run.durationMs / 1000).toFixed(1)}s` : 'fixture'}</span>
                  <span className="text-[#171A2E]">
                    {formatUsd(run.totalCostUsd)} ({formatInr(run.totalCostInr)})
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenRunInStudio(run.id)}
                    className="underline text-[#B92C14] hover:text-[#8F210E] cursor-pointer"
                  >
                    Open
                  </button>
                </div>
              </div>

              <p className="text-[11px] font-mono text-[#4E5570]">
                Key Source: {run.keySourceLabel ?? getKeySourceDisplayLabel(run.keySource)} · Models:{' '}
                {summarizeRunModels(run.costBreakdown)}
              </p>

              {/* Extended Desktop-Product Metadata per Run (Feature 11) */}
              {(() => {
                const sched = (workspace.scheduledPosts ?? []).find((s) => s.reelRunId === run.id);
                const linkedOutcome = workspace.outcomes.find((o) => o.reelRunId === run.id);
                const firstThumbAsset = run.scenes
                  .map((sc) =>
                    sc.visualAssetId
                      ? workspace.materials.find((m) => m.id === sc.visualAssetId)
                      : undefined
                  )
                  .find(
                    (m) =>
                      m?.mediaUrl &&
                      m.kind !== 'licensed_music_track' &&
                      m.kind !== 'ai_generated_voice' &&
                      !m.mediaUrl.includes('/audio/') &&
                      !/\.(mp3|wav|ogg|m4a|mp4|webm|mov)(\?|$)/i.test(m.mediaUrl)
                  );
                return (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 bg-[#DDE2F2] border border-[#C6CCE4] p-2.5 text-[11px] font-mono">
                      <div className="flex items-start gap-2">
                        {firstThumbAsset?.mediaUrl ? (
                          <img
                            src={firstThumbAsset.mediaUrl}
                            alt={`Thumbnail for ${run.title}`}
                            className="w-8 h-12 object-cover border border-[#8B93B8] bg-[#E7EAF6] shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-12 border border-[#8B93B8] bg-[#E7EAF6] text-[#B92C14] text-[8px] flex items-center justify-center shrink-0">
                            9:16
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-[#171A2E]">
                            Clips: {run.scenes.length} scene(s) · {run.recommendedFormat}
                          </p>
                          <p className="text-[#454B66] truncate">
                            Karaoke: {run.karaokeStyle ?? 'quiet_11pm'}
                          </p>
                          <p className="text-[#4E5570] truncate">
                            Kit: {run.brandKitSnapshot?.fontFamily ?? 'Inter'}
                          </p>
                        </div>
                      </div>

                      <div className="min-w-0">
                        <p className="font-semibold text-[#171A2E]">Captions ({run.captionOptions.length})</p>
                        <p className="text-[#454B66] truncate">{run.caption || '—'}</p>
                        <p className="text-[#4E5570]">
                          Tag: {run.hashtags[0] ?? 'none'} · SavedRefs: {run.savedReelsUsedCount ?? 0}
                        </p>
                      </div>

                      <div className="min-w-0">
                        <p className="font-semibold text-[#171A2E]">Music &amp; BPM</p>
                        <p className="text-[#454B66] truncate">
                          {run.musicTrack
                            ? `${run.musicTrack.title} (${run.musicTrack.bpm ? `${run.musicTrack.bpm} BPM` : 'timed'})`
                            : 'No music attached'}
                        </p>
                        <p className="text-[#4E5570]">
                          {run.musicTrack?.beatSynced ? 'Beat-synced cuts' : 'Timed cuts'}
                        </p>
                      </div>

                      <div className="min-w-0">
                        <p className="font-semibold text-[#171A2E]">
                          Critique:{' '}
                          <span className="text-[#B92C14]">
                            {run.critique
                              ? `${run.critique.verdict} (${run.critique.overallScore}/10)`
                              : 'N/A'}
                          </span>
                        </p>
                        <p className="text-[#454B66]">
                          Schedule:{' '}
                          {sched
                            ? `${sched.status.replace(/_/g, ' ')} (${sched.scheduledDateTimeIst})`
                            : run.approvalStatus === 'posted_manually'
                            ? 'Posted manually'
                            : 'Unscheduled'}
                        </p>
                        {linkedOutcome && (
                          <p className="text-[#171A2E]">
                            Real IG/YT: {fmtBlank(linkedOutcome.views)} views · {fmtBlank(linkedOutcome.saves)} saves ·{' '}
                            {fmtBlank(linkedOutcome.shares)} shares
                          </p>
                        )}
                      </div>
                    </div>

                    {run.decision !== 'nothing_worth_making' &&
                      (() => {
                        const hookScore =
                          run.hookScore ??
                          computeHookScore({
                            hook: run.hook,
                            scenes: run.scenes,
                            audioWavBase64: run.audioWavBase64,
                            eyesAndEars: run.eyesAndEars,
                          });
                        const retentionRead =
                          run.retentionRead ??
                          computeRetentionRead(run.scenes, hookScore, {
                            hook: run.hook,
                            eyesAndEars: run.eyesAndEars,
                          });
                        const thumbOptions = run.thumbnailOptions?.length
                          ? run.thumbnailOptions
                          : buildThumbnailOptionsBlueprint({
                              hook: run.hook,
                              scenes: run.scenes,
                              eyesAndEars: run.eyesAndEars,
                            });
                        const gate = canApproveReel(run);
                        const scriptGate = scriptGateForRun(run, mode);
                        const scriptAudit = run.scriptAudit ?? scriptGate?.record ?? null;
                        const approvalAudits = approvalAuditsForRun(run, {}, mode);

                        return (
                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 bg-[#DDE2F2] border border-[#C6CCE4] p-2.5 text-[11px]">
                            {/* Column 1: First-3s Hook Score + Traceable Reasons */}
                            <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-1.5">
                              <div className="flex items-baseline justify-between font-mono border-b border-[#C6CCE4] pb-1">
                                <span className="font-semibold text-[#171A2E]">
                                  First-3s Hook Score
                                </span>
                                <span className="font-semibold text-[#B92C14] tabular-nums">
                                  {hookScore.score}/10
                                </span>
                              </div>
                              <p className="font-mono text-[10px] text-[#4E5570]">
                                Hook in 0–3s: {hookScore.hookAppearsInFirst3Sec ? 'YES' : 'NO'} · Transcript:{' '}
                                {hookScore.transcriptAvailable ? 'Available' : 'Empty'}
                              </p>
                              <div className="space-y-1">
                                {hookScore.reasons.map((r) => (
                                  <div key={r.factor} className="text-[10px] leading-snug">
                                    <span className="font-mono font-semibold text-[#171A2E]">
                                      {r.label} ({r.points}/{r.maxPoints}):
                                    </span>{' '}
                                    <span className="text-[#454B66]">{r.evidence}</span>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Column 2: 3 Thumbnail Options Picker + Approval Gate Status */}
                            <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-1.5">
                              <div className="flex items-baseline justify-between font-mono border-b border-[#C6CCE4] pb-1">
                                <span className="font-semibold text-[#171A2E]">
                                  3 Thumbnail Options
                                </span>
                                <span className="text-[10px] text-[#B92C14]">
                                  {run.selectedThumbnailId ? '1 PICKED' : 'PICK 1'}
                                </span>
                              </div>
                              <div className="grid grid-cols-3 gap-1.5">
                                {thumbOptions.map((opt) => {
                                  const picked = run.selectedThumbnailId === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => handleSelectRunThumbnail(run.id, opt.id)}
                                      className={`text-left border p-1.5 space-y-1 cursor-pointer transition-colors ${
                                        picked
                                          ? 'border-[#B92C14] bg-[#DDE2F2]'
                                          : 'border-[#C6CCE4] bg-[#E7EAF6] hover:border-[#565E7D]'
                                      }`}
                                    >
                                      {opt.imageDataUrl ? (
                                        <img
                                          src={opt.imageDataUrl}
                                          alt={`${opt.label} at ${opt.frameTimeSec}s`}
                                          className="w-full aspect-[9/16] object-cover border border-[#C6CCE4] bg-black"
                                        />
                                      ) : (
                                        <div className="w-full aspect-[9/16] border border-[#C6CCE4] bg-[#DDE2F2] flex items-center justify-center text-[9px] font-mono text-[#4E5570] text-center px-1">
                                          {opt.frameTimeSec}s · S{opt.sceneNumber}
                                        </div>
                                      )}
                                      <p className={`text-[9px] font-mono font-semibold leading-tight ${picked ? 'text-[#B92C14]' : 'text-[#171A2E]'}`}>
                                        {picked && <Check className="w-2.5 h-2.5 inline mr-0.5" />}
                                        {opt.label}
                                      </p>
                                      <p className="text-[9px] font-mono text-[#4E5570] truncate">
                                        {opt.captionOverlay || '—'}
                                      </p>
                                    </button>
                                  );
                                })}
                              </div>
                              <p className="font-mono text-[10px] text-[#454B66] pt-0.5">
                                <strong className="text-[#B92C14]">
                                  {gate.allowed ? '[READY FOR APPROVAL]' : '[APPROVAL GATE]'}
                                </strong>{' '}
                                {gate.allowed
                                  ? `Critique PASS · Hook ${hookScore.score}/10 · Thumbnail ${run.selectedThumbnailId?.replace(/_/g, ' ')}`
                                  : mode === 'personal'
                                    ? `Personal mode warning (agency would block): ${gate.reason}`
                                    : gate.reason}
                              </p>
                              {scriptAudit && (
                                <p className="font-mono text-[10px] text-[#4E5570] pt-1">
                                  Script audit: dry rubric {scriptAudit.rubric.total}/10 (writing read, not the judge) ·
                                  payoff {scriptAudit.payoff.verdict} · figures {scriptAudit.figures?.verdict ?? 'unrecorded'} · coherence{' '}
                                  {scriptAudit.coherence.passed
                                    ? 'passed'
                                    : `${scriptAudit.coherence.flagged.length} line(s) flagged`}
                                  {!run.scriptAudit ? ' · recomputed for display (not recorded at generation)' : ''}
                                </p>
                              )}
                              <p className="font-mono text-[10px] text-[#4E5570] pt-1">
                                {describeAudioHookEvidence(run.audioHookEvidence, approvalAudits.audio)}
                                {approvalAudits.audio.verdict === 'fail'
                                  ? mode === 'personal'
                                    ? ' Personal mode warning — agency would block.'
                                    : ' Agency approval blocked on this measured fail.'
                                  : ''}
                              </p>
                              <p className="font-mono text-[10px] text-[#4E5570] pt-1">
                                {approvalAudits.integrity.disclosure}
                              </p>
                              <p className="font-mono text-[10px] text-[#4E5570] pt-1">
                                {approvalAudits.batch29.disclosure}
                              </p>
                            </div>

                            {/* Column 3: Plain Retention Read (Estimate) */}
                            <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 space-y-1.5">
                              <div className="flex items-baseline justify-between font-mono border-b border-[#C6CCE4] pb-1">
                                <span className="font-semibold text-[#171A2E]">Retention Read</span>
                                <span className="text-[10px] text-[#B92C14]">ESTIMATE ONLY</span>
                              </div>
                              <p className="font-mono text-[10px] text-[#4E5570]">
                                {retentionRead.disclaimer}
                              </p>
                              <div className="space-y-1">
                                {retentionRead.points.map((pt) => (
                                  <div key={pt.stage} className="text-[10px] leading-snug">
                                    <span className="font-mono font-semibold text-[#171A2E]">
                                      {pt.label} ({pt.timeRangeSec}) [{pt.risk.toUpperCase()}]:
                                    </span>{' '}
                                    <span className="text-[#454B66]">{pt.reason}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                  </div>
                );
              })()}

              {run.costBreakdown.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] font-mono border-collapse border border-[#C6CCE4]">
                    <thead>
                      <tr className="bg-[#DDE2F2] text-left text-[#454B66]">
                        <th className="border border-[#C6CCE4] px-2 py-1">Step</th>
                        <th className="border border-[#C6CCE4] px-2 py-1">Model</th>
                        <th className="border border-[#C6CCE4] px-2 py-1">Tokens (In/Out/Th)</th>
                        <th className="border border-[#C6CCE4] px-2 py-1">Time</th>
                        <th className="border border-[#C6CCE4] px-2 py-1">Cost ($ / ₹)</th>
                        <th className="border border-[#C6CCE4] px-2 py-1">Status / Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {run.costBreakdown.map((st, idx) => (
                        <tr key={idx} className="text-[#20243A]">
                          <td className="border border-[#C6CCE4] px-2 py-1 align-top">{st.stage}</td>
                          <td className="border border-[#C6CCE4] px-2 py-1 align-top whitespace-nowrap">{st.model}</td>
                          <td className="border border-[#C6CCE4] px-2 py-1 align-top tabular-nums whitespace-nowrap">
                            {st.inputTokens}/{st.outputTokens}/{st.thoughtTokens}
                          </td>
                          <td className="border border-[#C6CCE4] px-2 py-1 align-top tabular-nums whitespace-nowrap">
                            {st.durationMs ? `${(st.durationMs / 1000).toFixed(1)}s` : '—'}
                          </td>
                          <td className="border border-[#C6CCE4] px-2 py-1 align-top tabular-nums whitespace-nowrap">
                            {formatUsd(st.costUsd)} ({formatInr(st.costInr)})
                          </td>
                          <td className="border border-[#C6CCE4] px-2 py-1 align-top break-words">
                            <span className={(st.status ?? 'ok') === 'ok' ? 'text-[#B92C14]' : 'text-[#454B66]'}>
                              [{(st.status ?? 'ok').toUpperCase()}]
                            </span>{' '}
                            {st.errorMessage ?? ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 2: Real Results & Proof Ledger (Missing Stays Blank, Never Zero) */}
      <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[#C6CCE4] pb-2">
          <div>
            <h2 className="text-base font-semibold text-[#171A2E]">
              Real results you recorded — {workspace.handle}
            </h2>
            <p className="text-xs text-[#454B66]">
              Missing numbers stay blank (—), never 0. Instagram Insights lag up to 48 hours. No conclusions from fewer than 5 Reels.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-[#B92C14]">
            Confidence: [{summary.sufficiency.toUpperCase()}] (n = {summary.reelsCount} Reels)
          </span>
        </div>

        <p className="text-xs font-mono bg-[#E7EAF6] border border-[#C6CCE4] p-2.5 text-[#20243A]">
          {summary.sufficiencyNotice}
        </p>
        {(proofGate.blockedOutcomes.length > 0 || proofGate.warnings.length > 0) && (
          <p role="alert" className="text-xs font-mono bg-[#DDE2F2] border border-[#B92C14] p-2.5 text-[#171A2E]">
            {proofGate.disclosure}
          </p>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs tabular-nums">
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Total Views</p>
            <p className="text-lg font-semibold text-[#171A2E]">{fmtBlank(summary.totalViews)}</p>
          </div>
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Sends / Reach</p>
            <p className="text-lg font-semibold text-[#171A2E]">{fmtBlank(summary.sendsPerReachPct, '%')}</p>
          </div>
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Saves / Reach</p>
            <p className="text-lg font-semibold text-[#171A2E]">{fmtBlank(summary.savesPerReachPct, '%')}</p>
          </div>
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Likes / Reach</p>
            <p className="text-lg font-semibold text-[#171A2E]">{fmtBlank(summary.likesPerReachPct, '%')}</p>
          </div>
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Avg Watch (s)</p>
            <p className="text-lg font-semibold text-[#171A2E]">{fmtBlank(summary.avgWatchTimeSec, 's')}</p>
          </div>
          <div className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5">
            <p className="text-[#4E5570]">Avg 3s Skip</p>
            <p className="text-lg font-semibold text-[#171A2E]">{fmtBlank(summary.avgSkipRatePct, '%')}</p>
          </div>
        </div>

        {/* Log Real Manual Result Form */}
        <form onSubmit={handleLogOutcome} className="border border-[#C6CCE4] bg-[#E7EAF6] p-3.5 space-y-2.5 text-xs">
          <p className="font-semibold text-[#171A2E]">
            Log Real Post Result (leave unavailable metrics blank — never type 0 unless Instagram truly reported 0):
          </p>
          {outcomeMsg && (
            <p role="alert" className="font-mono border border-[#B92C14] bg-[#DDE2F2] p-2 text-[#171A2E]">{outcomeMsg}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <select
              aria-label="Link result to a specific reel run"
              value={linkedRunId}
              onChange={(e) => {
                const rid = e.target.value;
                setLinkedRunId(rid);
                const found = workspace.reelRuns.find((r) => r.id === rid);
                if (found && !title.trim()) setTitle(found.title);
              }}
              className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] font-mono focus:outline-none focus:border-[#B92C14]"
            >
              <option value="">Link to Reel Run (optional)</option>
              {workspace.reelRuns
                .filter((r) => r.id !== 'run-calibration-fail')
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
            </select>
            <input aria-label="Reel title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Post title"
              className="sm:col-span-2 px-2.5 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
            />
            <select aria-label="Format"
              value={format}
              onChange={(e) => setFormat(e.target.value as PostOutcome['format'])}
              className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
            >
              <option value="reel">Reel</option>
              <option value="carousel">Carousel</option>
              <option value="still_post">Still Post</option>
            </select>
            <select aria-label="Posting slot (IST)"
              value={postedSlotIst}
              onChange={(e) => setPostedSlotIst(e.target.value as PostOutcome['postedSlotIst'])}
              className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
            >
              <option value="10:30 PM IST">10:30 PM IST</option>
              <option value="12:30 AM IST">12:30 AM IST</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            <input type="number" aria-label="Views" placeholder="Views" value={views} onChange={(e) => setViews(e.target.value)} className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]" />
            <input type="number" aria-label="Reach" placeholder="Reach" value={reach} onChange={(e) => setReach(e.target.value)} className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]" />
            <input type="number" aria-label="Sends by DM" placeholder="Sends (DM)" value={shares} onChange={(e) => setShares(e.target.value)} className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]" />
            <input type="number" aria-label="Saves" placeholder="Saves" value={saves} onChange={(e) => setSaves(e.target.value)} className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]" />
            <input type="number" aria-label="Likes" placeholder="Likes" value={likes} onChange={(e) => setLikes(e.target.value)} className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]" />
            <input type="number" step="0.1" aria-label="Average watch time in seconds" placeholder="Watch (s)" value={avgWatchTimeSec} onChange={(e) => setAvgWatchTimeSec(e.target.value)} className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]" />
            <input type="number" step="0.1" aria-label="Skipped in first 3 seconds, percent" placeholder="3s Skip %" value={skipRatePct} onChange={(e) => setSkipRatePct(e.target.value)} className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]" />
            <input type="number" aria-label="Follower change" placeholder="Follower +/-" value={followerDelta} onChange={(e) => setFollowerDelta(e.target.value)} className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="date" aria-label="Date posted" value={postedDate} onChange={(e) => setPostedDate(e.target.value)} className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] focus:outline-none focus:border-[#B92C14]" />
            <input type="url" aria-label="Live post URL (optional)" placeholder="Live post URL (optional)" value={postedUrl} onChange={(e) => setPostedUrl(e.target.value)} className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]" />
            <input type="text" aria-label="Note, for example hook test A" placeholder="Note (e.g., hook test A)" value={notes} onChange={(e) => setNotes(e.target.value)} className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]" />
            <button
              type="submit"
              disabled={outcomeBusy || !title.trim()}
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Save Real Result
            </button>
          </div>
        </form>

        {workspace.outcomes.length === 0 ? (
          <p role="status" className="text-sm text-[#454B66]">
            No published post results logged yet. (Baseline from {workspace.baseline.measuredDate}: {workspace.baseline.followers} followers, {workspace.baseline.carouselPosts} carousels, {workspace.baseline.reelsPublished} Reels, {workspace.baseline.views28d} views in 28d.)
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse border border-[#C6CCE4] tabular-nums">
              <thead>
                <tr className="bg-[#DDE2F2] text-left font-mono text-[#454B66]">
                  <th className="border border-[#C6CCE4] px-2 py-1.5">Post & Format</th>
                  <th className="border border-[#C6CCE4] px-2 py-1.5">Date / Slot</th>
                  <th className="border border-[#C6CCE4] px-2 py-1.5">Views</th>
                  <th className="border border-[#C6CCE4] px-2 py-1.5">Reach</th>
                  <th className="border border-[#C6CCE4] px-2 py-1.5">Sends</th>
                  <th className="border border-[#C6CCE4] px-2 py-1.5">Saves</th>
                  <th className="border border-[#C6CCE4] px-2 py-1.5">Watch / Skip</th>
                  <th className="border border-[#C6CCE4] px-2 py-1.5">Signal Note</th>
                </tr>
              </thead>
              <tbody>
                {workspace.outcomes.map((o) => (
                  <tr key={o.id} className="text-[#20243A]">
                    <td className="border border-[#C6CCE4] px-2 py-1.5 text-[#171A2E]">
                      <strong>{o.title}</strong> ({o.format})
                    </td>
                    <td className="border border-[#C6CCE4] px-2 py-1.5 font-mono">
                      {o.postedDate} · {o.postedSlotIst ?? '—'}
                    </td>
                    <td className="border border-[#C6CCE4] px-2 py-1.5 font-mono">{fmtBlank(o.views)}</td>
                    <td className="border border-[#C6CCE4] px-2 py-1.5 font-mono">{fmtBlank(o.reach)}</td>
                    <td className="border border-[#C6CCE4] px-2 py-1.5 font-mono">{fmtBlank(o.shares)}</td>
                    <td className="border border-[#C6CCE4] px-2 py-1.5 font-mono">{fmtBlank(o.saves)}</td>
                    <td className="border border-[#C6CCE4] px-2 py-1.5 font-mono">
                      {fmtBlank(o.avgWatchTimeSec, 's')} / {fmtBlank(o.skipRatePct, '%')}
                    </td>
                    <td className="border border-[#C6CCE4] px-2 py-1.5 text-[#454B66]">
                      {(() => {
                        const blocked = proofGate.blockedOutcomes.find((b) => b.id === o.id);
                        return blocked
                          ? `Excluded from proof numbers — ${blocked.blocks.join(' ')}`
                          : interpretPostOutcome(o);
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SECTION 3: Calibration Yardstick (Section 21 & 24) */}
      <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#C6CCE4] pb-2">
          <div>
            <h2 className="text-sm font-semibold text-[#171A2E]">
              Quality check against known good & bad reels
            </h2>
            <p className="text-xs text-[#454B66]">
              Re-run the quality check on fixed examples that should pass and should fail, to confirm it still tells them apart.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunYardstick}
            disabled={yardstickBusy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] shrink-0 cursor-pointer"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            {yardstickBusy ? 'Running check…' : 'Run quality check now'}
          </button>
        </div>

        {yardstick && (
          <div className="space-y-2 text-xs font-mono">
            <p className="font-semibold text-[#171A2E]">
              Result ({new Date(yardstick.ranAt).toLocaleTimeString()}):{' '}
              <span className="text-[#B92C14]">
                [{yardstick.allPassed ? 'ALL CALIBRATION CASES MATCHED' : 'DRIFT DETECTED'}]
              </span>
            </p>
            {yardstick.cases.map((c) => (
              <div key={c.id} className="border border-[#C6CCE4] p-2.5 bg-[#E7EAF6]">
                <p className="font-semibold text-[#171A2E]">
                  <span className={c.matched ? 'text-[#B92C14]' : 'text-[#454B66]'}>
                    [{c.matched ? 'OK' : 'MISMATCH'}]
                  </span>{' '}
                  {c.label} — Expected {c.expected}, Got {c.actual}
                </p>
                <p className="text-[#454B66]">{c.reasons.join(' | ')}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
