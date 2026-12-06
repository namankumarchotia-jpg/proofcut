import { useEffect, useState, type FormEvent } from 'react';
import { CheckSquare, Plus } from 'lucide-react';
import type { CreatorWorkspace, PostOutcome, YardstickTestResult } from '../types/studio';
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
import { computeProofSummary, interpretPostOutcome } from '../lib/proofStats';
import { computeLocalAnalytics } from '../lib/desktopFeatures';

interface RunsResultsViewProps {
  workspace: CreatorWorkspace;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
  onOpenRunInStudio: (runId: string) => void;
}

function fmtBlank(val: number | null | undefined, suffix = ''): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return `${val.toLocaleString()}${suffix}`;
}

export function RunsResultsView({
  workspace,
  onWorkspaceUpdated,
  onOpenRunInStudio,
}: RunsResultsViewProps) {
  const summary = computeProofSummary(workspace.baseline, workspace.outcomes);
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

  return (
    <div className="space-y-8">
      {/* SECTION 0: Local Analytics from Runs Ledger (Feature 10 — Zero Fake Platform Analytics) */}
      <section className="border border-black p-5 bg-white space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-black pb-2">
          <div>
            <h2 className="text-base font-semibold text-black">
              Local Analytics — {workspace.handle} (Computed from Runs Ledger)
            </h2>
            <p className="text-xs text-neutral-700">
              Measured strictly from your local runs, Stranger Critique scores, token costs, and manual schedule/results entries. Never invents Instagram or YouTube numbers.
            </p>
          </div>
          <span className="text-xs font-mono text-neutral-700">
            Live runs: {localAnalytics.liveRunsCount} (+{localAnalytics.calibrationFixturesCount} calibration fixture)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs tabular-nums">
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Live Runs</p>
            <p className="text-lg font-semibold">{localAnalytics.liveRunsCount}</p>
          </div>
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Critique Pass Rate</p>
            <p className="text-lg font-semibold">
              {localAnalytics.passRatePct !== null ? `${localAnalytics.passRatePct}%` : '—'}
            </p>
          </div>
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Avg Critique Score</p>
            <p className="text-lg font-semibold">
              {localAnalytics.avgCritiqueScore !== null ? `${localAnalytics.avgCritiqueScore}/10` : '—'}
            </p>
          </div>
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Avg Cost / Run</p>
            <p className="text-lg font-semibold">
              {localAnalytics.avgCostPerLiveRunUsd !== null
                ? formatUsd(localAnalytics.avgCostPerLiveRunUsd)
                : '—'}
            </p>
          </div>
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Manual Scheduled</p>
            <p className="text-lg font-semibold">{localAnalytics.scheduledCount}</p>
          </div>
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Logged Real Posts</p>
            <p className="text-lg font-semibold">{localAnalytics.loggedOutcomesCount}</p>
          </div>
        </div>

        {localAnalytics.critiqueTrend.length > 0 && (
          <div className="space-y-1.5 text-xs">
            <p className="font-semibold text-black">Critique Score Trend Over Time (7.2/10 Release Bar):</p>
            <div className="space-y-1.5">
              {localAnalytics.critiqueTrend.map((pt) => (
                <div key={pt.runId} className="grid grid-cols-12 items-center gap-2 font-mono text-[11px]">
                  <span className="col-span-4 truncate text-black">{pt.title}</span>
                  <div className="col-span-5 h-2.5 border border-black bg-white">
                    <div
                      className="h-full bg-black"
                      style={{ width: `${Math.min(100, Math.round((pt.score / 10) * 100))}%` }}
                    />
                  </div>
                  <span className="col-span-3 text-right whitespace-nowrap">
                    {pt.score}/10 [{pt.verdict}] · {formatUsd(pt.costUsd)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 1: Runs Ledger (Every run, step, duration, model, cost, error) */}
      <section className="border border-black p-5 bg-white space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-black pb-2">
          <div>
            <h2 className="text-base font-semibold text-black">
              Runs Ledger ({workspace.reelRuns.length} run(s))
            </h2>
            <p className="text-xs text-neutral-700">
              Every run, stage timing, model used, measured cost, and failure/fallback reason.
            </p>
          </div>
          <span className="text-xs font-mono text-black tabular-nums">
            MTD ({spend.monthKey}): {formatUsd(spend.monthSpentUsd)} ({formatInr(spend.monthSpentInr)}) /{' '}
            {formatUsd(workspace.costLimits.maxMonthlyUsd)}
          </span>
        </div>

        {/* Month-to-Date & Today Spend Bars */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="border border-neutral-300 bg-neutral-50 p-3 space-y-1.5">
            <div className="flex items-baseline justify-between font-mono">
              <span className="font-semibold text-black">Month-to-Date Spend ({spend.monthKey})</span>
              <span className="tabular-nums">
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
              className="w-full h-2.5 border border-black bg-white"
            >
              <div className="h-full bg-black" style={{ width: `${monthPct}%` }} />
            </div>
          </div>

          <div className="border border-neutral-300 bg-neutral-50 p-3 space-y-1.5">
            <div className="flex items-baseline justify-between font-mono">
              <span className="font-semibold text-black">Today Spend ({spend.todayKey})</span>
              <span className="tabular-nums">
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
              className="w-full h-2.5 border border-black bg-white"
            >
              <div className="h-full bg-black" style={{ width: `${dayPct}%` }} />
            </div>
          </div>
        </div>

        {/* Hard Cost Cap Controls (Token-Count Estimates, Not a Payment) */}
        <form
          onSubmit={handleSaveCostLimits}
          className="border border-neutral-300 bg-neutral-50 p-3 space-y-2.5 text-xs"
        >
          <p className="text-neutral-700">
            <strong>Token-count cost caps (estimates, not a payment):</strong> Checked before calling Gemini for every stage and fallback. Defaults: $0.25/reel, $2.00/day, $5.00/month.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="runs-cap-reel" className="block font-medium text-neutral-700 mb-1">
                Max Cost / Reel (USD)
              </label>
              <input
                id="runs-cap-reel"
                type="number"
                step="0.01"
                min="0.01"
                value={maxPerReelUsd}
                onChange={(e) => setMaxPerReelUsd(Number(e.target.value))}
                className="w-28 px-2 py-1 border border-neutral-400 bg-white font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="runs-cap-day" className="block font-medium text-neutral-700 mb-1">
                Max Daily Cost (USD)
              </label>
              <input
                id="runs-cap-day"
                type="number"
                step="0.01"
                min="0.05"
                value={maxDailyUsd}
                onChange={(e) => setMaxDailyUsd(Number(e.target.value))}
                className="w-28 px-2 py-1 border border-neutral-400 bg-white font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="runs-cap-month" className="block font-medium text-neutral-700 mb-1">
                Max Monthly Cost (USD)
              </label>
              <input
                id="runs-cap-month"
                type="number"
                step="0.01"
                min="0.10"
                value={maxMonthlyUsd}
                onChange={(e) => setMaxMonthlyUsd(Number(e.target.value))}
                className="w-28 px-2 py-1 border border-neutral-400 bg-white font-mono tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={capSaving}
              className="px-3 py-1.5 font-semibold bg-black text-white border border-black hover:bg-neutral-800 disabled:opacity-40"
            >
              {capSaving ? 'Saving...' : 'Update Cost Limits'}
            </button>
            <button
              type="button"
              onClick={handleResetDefaultCaps}
              disabled={capSaving}
              className="px-3 py-1.5 font-medium border border-black bg-white text-black hover:bg-neutral-100"
            >
              Reset Defaults
            </button>
            {capMsg && <span className="font-mono text-black">{capMsg}</span>}
          </div>
          {capErr && <p className="font-mono text-black">[ERROR] {capErr}</p>}
          {!preflightCheck.allowed && (
            <p role="alert" className="border border-black bg-white p-2 font-mono text-black">
              [CAP WARNING] {preflightCheck.reason}
            </p>
          )}
        </form>

        <div className="space-y-3">
          {workspace.reelRuns.map((run) => (
            <div key={run.id} className="border border-neutral-400 p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold mr-2">
                    [{run.approvalStatus.replace(/_/g, ' ').toUpperCase()}]
                  </span>
                  <strong className="text-sm text-black">{run.title}</strong>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span>{new Date(run.createdAt).toLocaleString()}</span>
                  <span>{run.durationMs ? `${(run.durationMs / 1000).toFixed(1)}s` : 'fixture'}</span>
                  <span>
                    {formatUsd(run.totalCostUsd)} ({formatInr(run.totalCostInr)})
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenRunInStudio(run.id)}
                    className="underline text-black"
                  >
                    Open
                  </button>
                </div>
              </div>

              <p className="text-[11px] font-mono text-neutral-700">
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 bg-neutral-50 border border-neutral-300 p-2.5 text-[11px] font-mono">
                    <div className="flex items-start gap-2">
                      {firstThumbAsset?.mediaUrl ? (
                        <img
                          src={firstThumbAsset.mediaUrl}
                          alt={`Thumbnail for ${run.title}`}
                          className="w-8 h-12 object-cover border border-black bg-black shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-12 border border-black bg-black text-white text-[8px] flex items-center justify-center shrink-0">
                          9:16
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-black">
                          Clips: {run.scenes.length} scene(s) · {run.recommendedFormat}
                        </p>
                        <p className="text-neutral-700 truncate">
                          Karaoke: {run.karaokeStyle ?? 'quiet_11pm'}
                        </p>
                        <p className="text-neutral-600 truncate">
                          Kit: {run.brandKitSnapshot?.fontFamily ?? 'Inter'}
                        </p>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <p className="font-semibold text-black">Captions ({run.captionOptions.length})</p>
                      <p className="text-neutral-700 truncate">{run.caption || '—'}</p>
                      <p className="text-neutral-600">
                        Tag: {run.hashtags[0] ?? 'none'} · SavedRefs: {run.savedReelsUsedCount ?? 0}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="font-semibold text-black">Music & BPM</p>
                      <p className="text-neutral-700 truncate">
                        {run.musicTrack
                          ? `${run.musicTrack.title} (${run.musicTrack.bpm ? `${run.musicTrack.bpm} BPM` : 'timed'})`
                          : 'No music attached'}
                      </p>
                      <p className="text-neutral-600">
                        {run.musicTrack?.beatSynced ? 'Beat-synced cuts' : 'Timed cuts'}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="font-semibold text-black">
                        Critique:{' '}
                        {run.critique
                          ? `${run.critique.verdict} (${run.critique.overallScore}/10)`
                          : 'N/A'}
                      </p>
                      <p className="text-neutral-700">
                        Schedule:{' '}
                        {sched
                          ? `${sched.status.replace(/_/g, ' ')} (${sched.scheduledDateTimeIst})`
                          : run.approvalStatus === 'posted_manually'
                          ? 'Posted manually'
                          : 'Unscheduled'}
                      </p>
                      {linkedOutcome && (
                        <p className="text-black">
                          Real IG/YT: {fmtBlank(linkedOutcome.views)} views · {fmtBlank(linkedOutcome.saves)} saves ·{' '}
                          {fmtBlank(linkedOutcome.shares)} shares
                        </p>
                      )}
                    </div>
                  </div>
                );
              })()}

              {run.costBreakdown.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] font-mono border-collapse border border-neutral-300">
                    <thead>
                      <tr className="bg-neutral-100 text-left">
                        <th className="border border-neutral-300 px-2 py-1">Step</th>
                        <th className="border border-neutral-300 px-2 py-1">Model</th>
                        <th className="border border-neutral-300 px-2 py-1">Tokens (In/Out/Th)</th>
                        <th className="border border-neutral-300 px-2 py-1">Time</th>
                        <th className="border border-neutral-300 px-2 py-1">Cost ($ / ₹)</th>
                        <th className="border border-neutral-300 px-2 py-1">Status / Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {run.costBreakdown.map((st, idx) => (
                        <tr key={idx}>
                          <td className="border border-neutral-300 px-2 py-1 align-top">{st.stage}</td>
                          <td className="border border-neutral-300 px-2 py-1 align-top whitespace-nowrap">{st.model}</td>
                          <td className="border border-neutral-300 px-2 py-1 align-top tabular-nums whitespace-nowrap">
                            {st.inputTokens}/{st.outputTokens}/{st.thoughtTokens}
                          </td>
                          <td className="border border-neutral-300 px-2 py-1 align-top tabular-nums whitespace-nowrap">
                            {st.durationMs ? `${(st.durationMs / 1000).toFixed(1)}s` : '—'}
                          </td>
                          <td className="border border-neutral-300 px-2 py-1 align-top tabular-nums whitespace-nowrap">
                            {formatUsd(st.costUsd)} ({formatInr(st.costInr)})
                          </td>
                          <td className="border border-neutral-300 px-2 py-1 align-top break-words">
                            [{(st.status ?? 'ok').toUpperCase()}] {st.errorMessage ?? ''}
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
      <section className="border border-black p-5 bg-white space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-black pb-2">
          <div>
            <h2 className="text-base font-semibold text-black">
              Real Results & Proof Ledger — {workspace.handle}
            </h2>
            <p className="text-xs text-neutral-700">
              Missing numbers stay blank (—), never 0. Instagram Insights lag up to 48 hours. No conclusions from fewer than 5 Reels.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold">
            Confidence: [{summary.sufficiency.toUpperCase()}] (n = {summary.reelsCount} Reels)
          </span>
        </div>

        <p className="text-xs font-mono bg-neutral-50 border border-neutral-300 p-2.5 text-black">
          {summary.sufficiencyNotice}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs tabular-nums">
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Total Views</p>
            <p className="text-lg font-semibold">{fmtBlank(summary.totalViews)}</p>
          </div>
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Sends / Reach</p>
            <p className="text-lg font-semibold">{fmtBlank(summary.sendsPerReachPct, '%')}</p>
          </div>
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Saves / Reach</p>
            <p className="text-lg font-semibold">{fmtBlank(summary.savesPerReachPct, '%')}</p>
          </div>
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Likes / Reach</p>
            <p className="text-lg font-semibold">{fmtBlank(summary.likesPerReachPct, '%')}</p>
          </div>
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Avg Watch (s)</p>
            <p className="text-lg font-semibold">{fmtBlank(summary.avgWatchTimeSec, 's')}</p>
          </div>
          <div className="border border-neutral-300 p-2.5">
            <p className="text-neutral-600">Avg 3s Skip</p>
            <p className="text-lg font-semibold">{fmtBlank(summary.avgSkipRatePct, '%')}</p>
          </div>
        </div>

        {/* Log Real Manual Result Form */}
        <form onSubmit={handleLogOutcome} className="border border-neutral-300 bg-neutral-50 p-3.5 space-y-2.5 text-xs">
          <p className="font-semibold text-black">
            Log Real Post Result (leave unavailable metrics blank — never type 0 unless Instagram truly reported 0):
          </p>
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
              className="px-2 py-1.5 border border-neutral-400 bg-white font-mono"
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
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Post title"
              className="sm:col-span-2 px-2.5 py-1.5 border border-neutral-400 bg-white"
            />
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as PostOutcome['format'])}
              className="px-2 py-1.5 border border-neutral-400 bg-white"
            >
              <option value="reel">Reel</option>
              <option value="carousel">Carousel</option>
              <option value="still_post">Still Post</option>
            </select>
            <select
              value={postedSlotIst}
              onChange={(e) => setPostedSlotIst(e.target.value as PostOutcome['postedSlotIst'])}
              className="px-2 py-1.5 border border-neutral-400 bg-white"
            >
              <option value="10:30 PM IST">10:30 PM IST</option>
              <option value="12:30 AM IST">12:30 AM IST</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            <input type="number" placeholder="Views" value={views} onChange={(e) => setViews(e.target.value)} className="px-2 py-1.5 border border-neutral-400 bg-white" />
            <input type="number" placeholder="Reach" value={reach} onChange={(e) => setReach(e.target.value)} className="px-2 py-1.5 border border-neutral-400 bg-white" />
            <input type="number" placeholder="Sends (DM)" value={shares} onChange={(e) => setShares(e.target.value)} className="px-2 py-1.5 border border-neutral-400 bg-white" />
            <input type="number" placeholder="Saves" value={saves} onChange={(e) => setSaves(e.target.value)} className="px-2 py-1.5 border border-neutral-400 bg-white" />
            <input type="number" placeholder="Likes" value={likes} onChange={(e) => setLikes(e.target.value)} className="px-2 py-1.5 border border-neutral-400 bg-white" />
            <input type="number" step="0.1" placeholder="Watch (s)" value={avgWatchTimeSec} onChange={(e) => setAvgWatchTimeSec(e.target.value)} className="px-2 py-1.5 border border-neutral-400 bg-white" />
            <input type="number" step="0.1" placeholder="3s Skip %" value={skipRatePct} onChange={(e) => setSkipRatePct(e.target.value)} className="px-2 py-1.5 border border-neutral-400 bg-white" />
            <input type="number" placeholder="Follower +/-" value={followerDelta} onChange={(e) => setFollowerDelta(e.target.value)} className="px-2 py-1.5 border border-neutral-400 bg-white" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="date" value={postedDate} onChange={(e) => setPostedDate(e.target.value)} className="px-2 py-1.5 border border-neutral-400 bg-white" />
            <input type="url" placeholder="Live post URL (optional)" value={postedUrl} onChange={(e) => setPostedUrl(e.target.value)} className="px-2 py-1.5 border border-neutral-400 bg-white" />
            <input type="text" placeholder="Note (e.g., hook test A)" value={notes} onChange={(e) => setNotes(e.target.value)} className="px-2 py-1.5 border border-neutral-400 bg-white" />
            <button
              type="submit"
              disabled={outcomeBusy || !title.trim()}
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 font-semibold bg-black text-white border border-black hover:bg-neutral-800 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" /> Save Real Result
            </button>
          </div>
        </form>

        {workspace.outcomes.length === 0 ? (
          <p className="text-xs text-neutral-600 font-mono">
            No published post results logged yet. (Baseline from {workspace.baseline.measuredDate}: {workspace.baseline.followers} followers, {workspace.baseline.carouselPosts} carousels, {workspace.baseline.reelsPublished} Reels, {workspace.baseline.views28d} views in 28d.)
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse border border-neutral-300 tabular-nums">
              <thead>
                <tr className="bg-neutral-100 text-left font-mono">
                  <th className="border border-neutral-300 px-2 py-1.5">Post & Format</th>
                  <th className="border border-neutral-300 px-2 py-1.5">Date / Slot</th>
                  <th className="border border-neutral-300 px-2 py-1.5">Views</th>
                  <th className="border border-neutral-300 px-2 py-1.5">Reach</th>
                  <th className="border border-neutral-300 px-2 py-1.5">Sends</th>
                  <th className="border border-neutral-300 px-2 py-1.5">Saves</th>
                  <th className="border border-neutral-300 px-2 py-1.5">Watch / Skip</th>
                  <th className="border border-neutral-300 px-2 py-1.5">Signal Note</th>
                </tr>
              </thead>
              <tbody>
                {workspace.outcomes.map((o) => (
                  <tr key={o.id}>
                    <td className="border border-neutral-300 px-2 py-1.5">
                      <strong>{o.title}</strong> ({o.format})
                    </td>
                    <td className="border border-neutral-300 px-2 py-1.5 font-mono">
                      {o.postedDate} · {o.postedSlotIst ?? '—'}
                    </td>
                    <td className="border border-neutral-300 px-2 py-1.5 font-mono">{fmtBlank(o.views)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 font-mono">{fmtBlank(o.reach)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 font-mono">{fmtBlank(o.shares)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 font-mono">{fmtBlank(o.saves)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 font-mono">
                      {fmtBlank(o.avgWatchTimeSec, 's')} / {fmtBlank(o.skipRatePct, '%')}
                    </td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-neutral-700">
                      {interpretPostOutcome(o)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SECTION 3: Calibration Yardstick (Section 21 & 24) */}
      <section className="border border-black p-5 bg-white space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-300 pb-2">
          <div>
            <h2 className="text-sm font-semibold text-black">
              Judge Calibration Yardstick (Fixed Good & Bad Reference Reels)
            </h2>
            <p className="text-xs text-neutral-700">
              Re-test the quality gate against fixed known-good and known-bad examples to confirm it still passes strong reels and fails weak hooks or generic slop.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunYardstick}
            disabled={yardstickBusy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-black text-white border border-black hover:bg-neutral-800 shrink-0"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            {yardstickBusy ? 'Running Yardstick...' : 'Run Yardstick Test Now'}
          </button>
        </div>

        {yardstick && (
          <div className="space-y-2 text-xs font-mono">
            <p className="font-semibold text-black">
              Result ({new Date(yardstick.ranAt).toLocaleTimeString()}): [
              {yardstick.allPassed ? 'ALL CALIBRATION CASES MATCHED' : 'DRIFT DETECTED'}]
            </p>
            {yardstick.cases.map((c) => (
              <div key={c.id} className="border border-neutral-300 p-2.5 bg-neutral-50">
                <p className="font-semibold text-black">
                  [{c.matched ? 'OK' : 'MISMATCH'}] {c.label} — Expected {c.expected}, Got {c.actual}
                </p>
                <p className="text-neutral-700">{c.reasons.join(' | ')}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
