import { useState } from 'react';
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
import { ScriptSourcesPanel } from './ScriptSourcesPanel';

interface OverviewViewProps {
  workspace: CreatorWorkspace;
  setupChecks: SetupServiceCheck[];
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
  onNavigate: (
    tab: 'overview' | 'studio' | 'voice' | 'runs' | 'setup' | 'brief',
    runId?: string
  ) => void;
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

export function OverviewView({
  workspace,
  setupChecks,
  onWorkspaceUpdated,
  onNavigate,
}: OverviewViewProps) {
  const [focusPrompt, setFocusPrompt] = useState('');
  const [strictPassCheck, setStrictPassCheck] = useState(false);
  const [includeVoiceover, setIncludeVoiceover] = useState(true);
  const [ttsVoiceName, setTtsVoiceName] = useState(workspace.voiceProfile.ttsVoiceName || 'Charon');
  const [licensedMusicAssetId, setLicensedMusicAssetId] = useState('');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  const licensedTracks = workspace.materials.filter(
    (m) => m.kind === 'licensed_music_track' && m.mediaUrl
  );
  const liveRuns = workspace.reelRuns.filter((r) => r.id !== 'run-calibration-fail');
  const calibrationFixtureCount = workspace.reelRuns.length - liveRuns.length;
  const latestRun: ReelRun | undefined = liveRuns[0];
  const pendingApprovalRun = liveRuns.find((r) => r.approvalStatus === 'pending_creator_approval');
  const blockedRun = liveRuns.find((r) => r.approvalStatus === 'blocked_failed_critique');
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
        cta: 'Open Setup & Health',
        targetTab: 'setup' as const,
      };
    }
    if (safetyAlertsCount > 0) {
      return {
        label: `Review ${safetyAlertsCount} safety-flagged message(s) personally`,
        detail: 'Threats, abuse, self-harm, or prompt injections are never answered by AI. Handle them in Inbox first.',
        cta: 'Open Inbox Triage',
        targetTab: 'voice' as const,
      };
    }
    if (blockedRun) {
      return {
        label: `Blocked reel needs a decision: "${blockedRun.title}"`,
        detail: `It did not pass the quality check (Stranger Critique ${blockedRun.critique?.overallScore ?? '—'}/10${blockedRun.coherenceLint && !blockedRun.coherenceLint.allPassed ? ', coherence check failed' : ''}), so it cannot be approved. Open it in Studio to see why and rework it. Auto-publish is off.`,
        cta: 'See why in Studio',
        targetTab: 'studio' as const,
        runId: blockedRun.id,
      };
    }
    if (pendingApprovalRun) {
      return {
        label: `Approve, edit in one sentence, or reject "${pendingApprovalRun.title}"`,
        detail: `Waiting for approval · Critique ${pendingApprovalRun.critique?.verdict ?? 'N/A'} (${pendingApprovalRun.critique?.overallScore ?? 0}/10) · Cost ${formatUsd(pendingApprovalRun.totalCostUsd)} (${formatInr(pendingApprovalRun.totalCostInr)}).`,
        cta: 'Review in Studio',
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
      label: 'Press One Button below to run the daily Agent Team cycle',
      detail: 'Checks fresh trends (or honestly falls back to creator material), runs the 3-viewpoint council, builds 3 captions + playable reel + cover + Stranger Critique.',
      cta: 'Inspect Setup First',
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
        ? 'No live reel run yet — press Run Agent Team Now above. (1 calibration FAIL example is kept in Studio to verify the gate blocks weak hooks.)'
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
            licensedMusicAssetId: licensedMusicAssetId || undefined,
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

  return (
    <div className="space-y-8">
      {/* One Clear Next Step */}
      <section className="border border-[#d9a441]/60 p-5 bg-[#111114]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-mono tracking-wider text-[#d9a441]">
              Next Step
            </p>
            <h2 className="text-lg font-semibold text-[#f3f2ee]">{nextStep.label}</h2>
            <p className="text-sm text-[#a8a69e]">{nextStep.detail}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(nextStep.targetTab, nextStep.runId)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-[#d9a441] bg-[#16161b] text-[#d9a441] hover:bg-[#1d1d24] transition-colors shrink-0 whitespace-nowrap"
          >
            {nextStep.cta}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* One-Button Agent Team Run */}
      <section className="border border-[#2a2a33] p-5 bg-[#131317] space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#f3f2ee]">
              One-Button Daily Run — {workspace.handle}
            </h2>
            <p className="text-sm text-[#a8a69e] mt-0.5">
              No uploads or questions midway. Checks US trends (or states honestly if unavailable), debates 3 viewpoints, produces a storyboard, playable 9:16 reel, cover, 3 captions, measurable technical checks, and independent Stranger Critique. Stops honestly with &ldquo;Nothing worth making today&rdquo; when warranted.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOneButtonRun}
            disabled={running || workspace.systemPaused}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40 transition-colors shrink-0 whitespace-nowrap"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? 'Running Agent Team...' : 'Run Agent Team Now'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          <div className="md:col-span-5">
            <label htmlFor="overview-focus" className="block text-xs font-medium text-[#a8a69e] mb-1">
              Optional direction (leave blank for full auto from creator material)
            </label>
            <input
              id="overview-focus"
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="e.g., Late-night hostel silence or build-in-public update..."
              className="w-full px-3 py-1.5 text-sm border border-[#32323c] bg-[#0a0a0b] text-[#f3f2ee] placeholder:text-[#63615b] focus:outline-none focus:border-[#d9a441]"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="overview-music" className="block text-xs font-medium text-[#a8a69e] mb-1">
              Licensed human music (beat-synced)
            </label>
            <select
              id="overview-music"
              value={licensedMusicAssetId}
              onChange={(e) => setLicensedMusicAssetId(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm border border-[#32323c] bg-[#0a0a0b] text-[#f3f2ee] focus:outline-none focus:border-[#d9a441]"
            >
              <option value="">None (voice-only / add in IG)</option>
              {licensedTracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.bpm ? `${t.bpm} BPM` : 'timed'} · {t.licence.split(' ')[0]})
                </option>
              ))}
            </select>
            {licensedTracks.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('voice')}
                className="text-[11px] font-mono underline text-[#d9a441] hover:text-[#f3f2ee] mt-1"
              >
                Import free Openverse CC0 track →
              </button>
            )}
          </div>

          <div className="md:col-span-2">
            <label htmlFor="overview-voice" className="block text-xs font-medium text-[#a8a69e] mb-1">
              Gemini TTS Voice
            </label>
            <select
              id="overview-voice"
              value={ttsVoiceName}
              disabled={!includeVoiceover}
              onChange={(e) => setTtsVoiceName(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm border border-[#32323c] bg-[#0a0a0b] text-[#f3f2ee] focus:outline-none focus:border-[#d9a441] disabled:opacity-40"
            >
              {GEMINI_TTS_VOICES.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex flex-col justify-end gap-1.5 text-xs text-[#f3f2ee]">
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
              <span>Strict veto</span>
            </label>
          </div>
        </div>

        <p className="text-xs font-mono text-[#8f8d85] tabular-nums">
          Cost caps (token estimates, not a payment): max {formatUsd(workspace.costLimits.maxPerReelUsd)}/reel · max{' '}
          {formatUsd(workspace.costLimits.maxDailyUsd)}/day · max {formatUsd(workspace.costLimits.maxMonthlyUsd)}/month · MTD:{' '}
          {formatUsd(spendTotals.monthSpentUsd)} · Key: {getKeySourceDisplayLabel(workspace.geminiKeySource)} · Auto-publish: OFF
        </p>

        <ScriptSourcesPanel
          workspace={workspace}
          currentScriptPrompt={focusPrompt}
          latestRun={latestRun}
          onApplyScriptPrompt={(text) => setFocusPrompt(text)}
          onWorkspaceUpdated={onWorkspaceUpdated}
        />

        {!preflightCap.allowed && (
          <div role="alert" className="border border-[#d9a441] bg-[#0c0c0f] p-3 text-xs font-mono text-[#f3f2ee] space-y-2">
            <p className="font-semibold text-[#d9a441]">
              [PRE-RUN CAP WARNING — GENERATION WILL STOP BEFORE SPENDING]
            </p>
            <p>{preflightCap.reason}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('setup')}
                className="px-2.5 py-1 border border-[#d9a441] bg-[#d9a441] text-[#0a0a0b] font-semibold"
              >
                Adjust Caps in Setup & Health
              </button>
              <button
                type="button"
                onClick={() => onNavigate('runs')}
                className="px-2.5 py-1 border border-[#32323c] bg-[#16161b] text-[#f3f2ee]"
              >
                Open Runs & Results
              </button>
            </div>
          </div>
        )}

        {runError && (
          <div role="alert" className="border border-[#d9a441]/70 bg-[#0c0c0f] p-3 text-sm text-[#f3f2ee] font-mono">
            [ERROR] {runError}
          </div>
        )}
      </section>

      {/* Six Operational Areas */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between border-b border-[#26262e] pb-2">
          <h2 className="text-base font-semibold text-[#f3f2ee]">Six Agent Areas — Live Status</h2>
          <span className="text-xs font-mono text-[#8f8d85]">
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
                className="border border-[#26262e] p-4 bg-[#111114] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#f3f2ee]">{area.name}</h3>
                    <span
                      className={`text-xs font-mono font-semibold whitespace-nowrap ${
                        isWorking ? 'text-[#d9a441]' : 'text-[#a8a69e]'
                      }`}
                    >
                      [{area.status}]
                    </span>
                  </div>
                  <p className="text-xs text-[#8f8d85]">{area.role}</p>
                  <p className="text-xs text-[#e5e3dc] leading-relaxed">{area.lastAction}</p>
                </div>

                <div className="pt-2 border-t border-[#222229] flex items-center justify-between text-xs font-mono text-[#8f8d85]">
                  <span>
                    {formatShortTime(area.lastWhen)} {old ? '[Old data]' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate(area.targetTab)}
                    className="underline text-[#d9a441] hover:text-[#f3f2ee]"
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
        <div className="border border-[#26262e] bg-[#111114] p-4 space-y-3">
          <div className="flex items-baseline justify-between border-b border-[#222229] pb-2">
            <h2 className="text-sm font-semibold text-[#f3f2ee]">
              Recorded Baseline — {workspace.handle}
            </h2>
            <span className="text-xs font-mono text-[#8f8d85]">
              Typed {workspace.baseline.measuredDate} (Not live API)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm tabular-nums">
            <div>
              <p className="text-xs text-[#8f8d85]">Followers</p>
              <p className="text-xl font-semibold text-[#f3f2ee]">{workspace.baseline.followers}</p>
            </div>
            <div>
              <p className="text-xs text-[#8f8d85]">Carousels</p>
              <p className="text-xl font-semibold text-[#f3f2ee]">{workspace.baseline.carouselPosts}</p>
            </div>
            <div>
              <p className="text-xs text-[#8f8d85]">Reels</p>
              <p className="text-xl font-semibold text-[#f3f2ee]">{workspace.baseline.reelsPublished}</p>
            </div>
            <div>
              <p className="text-xs text-[#8f8d85]">Views (28d)</p>
              <p className="text-xl font-semibold text-[#d9a441]">{workspace.baseline.views28d}</p>
            </div>
          </div>
          <p className="text-xs text-[#a8a69e]">{workspace.baseline.sourceNote}</p>
        </div>

        <div className="border border-[#26262e] bg-[#111114] p-4 space-y-2.5">
          <div className="flex items-baseline justify-between border-b border-[#222229] pb-2">
            <h2 className="text-sm font-semibold text-[#f3f2ee]">First 30 Days & Account Status</h2>
            <span className="text-xs font-mono text-[#d9a441]">Milestone: 200 followers</span>
          </div>
          <ul className="text-xs text-[#e5e3dc] space-y-1.5 list-disc pl-4">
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
  );
}
