import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Download, KeyRound, Loader2, Mic, Play, RefreshCw, ShieldAlert, Trash2, Volume2 } from 'lucide-react';
import type {
  AudioLoudnessReport,
  CreatorWorkspace,
  EngineRegistrySnapshot,
  GeminiKeySource,
  GeminiKeySourcesStatus,
  ProviderProbeResult,
  SetupServiceCheck,
} from '../types/studio';
import { GoogleChatPanel } from './GoogleChatPanel';
import {
  PROVIDER_GROUP_LABELS,
  groupProviders,
  providerCost,
  providerCostLabel,
  providerPlainStatus,
  providerSetupHint,
  summarizeProviders,
  type ProviderGroupId,
} from '../lib/studioUx';
import { GEMINI_TTS_VOICES } from '../lib/audioProcessing';
import {
  type HumanVoiceTake,
  formatHumanVoiceStatus,
  loadHumanVoiceTake,
} from '../lib/humanVoice';
import {
  DEFAULT_COST_LIMITS,
  ESTIMATED_REEL_START_USD,
  checkCostLimits,
  computeCapProgressPct,
  computeSpendTotals,
  formatInr,
  formatUsd,
  getKeySourceDisplayLabel,
} from '../lib/costCalculator';

interface SetupHealthViewProps {
  workspace: CreatorWorkspace;
  setupChecks: SetupServiceCheck[];
  lastCheckedAt: string | null;
  keySources: GeminiKeySourcesStatus | null;
  chatUser: User | null;
  onChecksUpdated: (
    checks: SetupServiceCheck[],
    checkedAt: string,
    keySources?: GeminiKeySourcesStatus
  ) => void;
  onWorkspaceUpdated: (ws: CreatorWorkspace, keySources?: GeminiKeySourcesStatus) => void;
  onDeleteWorkspace: (id: string) => void;
  onOpenInbox: () => void;
}

export function SetupHealthView({
  workspace,
  setupChecks,
  lastCheckedAt,
  keySources,
  chatUser,
  onChecksUpdated,
  onWorkspaceUpdated,
  onDeleteWorkspace,
  onOpenInbox,
}: SetupHealthViewProps) {
  // Cost caps editor state (editable per workspace)
  const [maxPerReelUsd, setMaxPerReelUsd] = useState(workspace.costLimits.maxPerReelUsd);
  const [maxDailyUsd, setMaxDailyUsd] = useState(workspace.costLimits.maxDailyUsd);
  const [maxMonthlyUsd, setMaxMonthlyUsd] = useState(workspace.costLimits.maxMonthlyUsd);
  const [capSaving, setCapSaving] = useState(false);
  const [capMsg, setCapMsg] = useState<string | null>(null);
  const [capErr, setCapErr] = useState<string | null>(null);

  // Key source selection & live connection test state
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyMsg, setKeyMsg] = useState<string | null>(null);
  const [keyErr, setKeyErr] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testErr, setTestErr] = useState<string | null>(null);
  const [lastTestedSourceLabel, setLastTestedSourceLabel] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Account health editor state (Section 23.2)
  const [accountType, setAccountType] = useState(workspace.accountHealth.accountType);
  const [recommendationEligible, setRecommendationEligible] = useState(
    workspace.accountHealth.recommendationEligible
  );
  const [healthSaving, setHealthSaving] = useState(false);
  const [healthMsg, setHealthMsg] = useState<string | null>(null);
  const [healthErr, setHealthErr] = useState<string | null>(null);

  const [humanVoiceTake, setHumanVoiceTake] = useState<HumanVoiceTake | null>(() =>
    loadHumanVoiceTake(workspace.id)
  );

  useEffect(() => {
    setHumanVoiceTake(loadHumanVoiceTake(workspace.id));
  }, [workspace.id]);

  // Voiceover Play Test state (Item 4)
  const [ttsVoice, setTtsVoice] = useState(workspace.voiceProfile.ttsVoiceName || 'Charon');
  const [ttsText, setTtsText] = useState(
    '12:30 am, phone screen glowing in the dark — this is a live normalized voiceover check for dead deeds.'
  );
  const [ttsBusy, setTtsBusy] = useState(false);
  const [ttsErr, setTtsErr] = useState<string | null>(null);
  const [ttsResult, setTtsResult] = useState<{
    audioUrl: string;
    voiceName: string;
    model: string;
    loudness: AudioLoudnessReport;
    latencyMs: number;
    costUsd: number;
    costInr: number;
  } | null>(null);

  // Provider Settings & Live Probes state (Item 4)
  const [providers, setProviders] = useState<ProviderProbeResult[]>([]);
  const [probingId, setProbingId] = useState<string | null>(null);
  const [probingAll, setProbingAll] = useState(false);
  const [providerErr, setProviderErr] = useState<string | null>(null);

  // Live Engine Registry state (Item 5B)
  const [engineRegistry, setEngineRegistry] = useState<EngineRegistrySnapshot | null>(null);
  const [enginesLoading, setEnginesLoading] = useState(false);
  const [enginesErr, setEnginesErr] = useState<string | null>(null);

  useEffect(() => {
    setMaxPerReelUsd(workspace.costLimits.maxPerReelUsd);
    setMaxDailyUsd(workspace.costLimits.maxDailyUsd);
    setMaxMonthlyUsd(workspace.costLimits.maxMonthlyUsd);
  }, [
    workspace.costLimits.maxPerReelUsd,
    workspace.costLimits.maxDailyUsd,
    workspace.costLimits.maxMonthlyUsd,
  ]);

  useEffect(() => {
    setAccountType(workspace.accountHealth.accountType);
    setRecommendationEligible(workspace.accountHealth.recommendationEligible);
  }, [workspace.accountHealth.accountType, workspace.accountHealth.recommendationEligible]);

  useEffect(() => {
    const ks = workspace.geminiKeySource ?? 'platform';
    fetch(`/api/providers/status?keySource=${encodeURIComponent(ks)}`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.providers)) setProviders(d.providers);
      })
      .catch(() => {});
  }, [workspace.geminiKeySource]);

  useEffect(() => {
    setEnginesLoading(true);
    setEnginesErr(null);
    fetch('/api/engines')
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Failed to load engine registry.');
        setEngineRegistry(data as EngineRegistrySnapshot);
      })
      .catch((err) => {
        setEnginesErr(err instanceof Error ? err.message : 'Failed to load engine registry.');
      })
      .finally(() => setEnginesLoading(false));
  }, []);

  async function handleRefreshEngines() {
    setEnginesLoading(true);
    setEnginesErr(null);
    try {
      const resp = await fetch('/api/engines?refresh=true');
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to refresh engine registry.');
      setEngineRegistry(data as EngineRegistrySnapshot);
    } catch (err) {
      setEnginesErr(err instanceof Error ? err.message : 'Failed to refresh engine registry.');
    } finally {
      setEnginesLoading(false);
    }
  }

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

  async function saveCostLimits(next: {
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
      if (!resp.ok) throw new Error(data.error || 'Failed to update cost caps.');
      onWorkspaceUpdated(data.workspace);
      const saved = data.workspace.costLimits;
      setCapMsg(
        `Saved workspace caps: ${formatUsd(saved.maxPerReelUsd)}/reel · ${formatUsd(saved.maxDailyUsd)}/day · ${formatUsd(saved.maxMonthlyUsd)}/month.`
      );
    } catch (err) {
      setCapErr(err instanceof Error ? err.message : 'Failed to save cost caps.');
    } finally {
      setCapSaving(false);
    }
  }

  async function handleSaveBudgets(e: FormEvent) {
    e.preventDefault();
    await saveCostLimits({ maxPerReelUsd, maxDailyUsd, maxMonthlyUsd });
  }

  async function handleResetDefaults() {
    setMaxPerReelUsd(DEFAULT_COST_LIMITS.maxPerReelUsd);
    setMaxDailyUsd(DEFAULT_COST_LIMITS.maxDailyUsd);
    setMaxMonthlyUsd(DEFAULT_COST_LIMITS.maxMonthlyUsd);
    await saveCostLimits(DEFAULT_COST_LIMITS);
  }

  async function handleSelectKeySource(nextSource: GeminiKeySource) {
    setKeyBusy(true);
    setKeyMsg(null);
    setKeyErr(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/key-source`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geminiKeySource: nextSource }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not update Gemini key source.');
      onWorkspaceUpdated(data.workspace, data.keySources);
      setKeyMsg(`Workspace ${workspace.handle} now uses: ${getKeySourceDisplayLabel(nextSource)}.`);
    } catch (err) {
      setKeyErr(err instanceof Error ? err.message : 'Failed to change key source.');
    } finally {
      setKeyBusy(false);
    }
  }

  async function handleRunLiveTests(targetSource?: GeminiKeySource) {
    const sourceToTest = targetSource ?? workspace.geminiKeySource ?? 'platform';
    setTesting(true);
    setTestErr(null);
    try {
      const resp = await fetch('/api/setup/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keySource: sourceToTest, creatorId: workspace.id }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Connection test failed.');
      onChecksUpdated(data.checks, data.checkedAt, data.keySources);
      if (Array.isArray(data.providers)) setProviders(data.providers);
      setLastTestedSourceLabel(data.testedKeyLabel ?? getKeySourceDisplayLabel(sourceToTest));
    } catch (err) {
      setTestErr(err instanceof Error ? err.message : 'Test failed.');
    } finally {
      setTesting(false);
    }
  }

  async function handleTtsPlayTest() {
    setTtsBusy(true);
    setTtsErr(null);
    try {
      const resp = await fetch('/api/setup/tts-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keySource: workspace.geminiKeySource ?? 'platform',
          voiceName: ttsVoice,
          sampleText: ttsText,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'TTS preview failed.');
      setTtsResult({
        audioUrl: `data:${data.audioMimeType || 'audio/wav'};base64,${data.audioWavBase64}`,
        voiceName: data.voiceName,
        model: data.model,
        loudness: data.loudness,
        latencyMs: data.latencyMs,
        costUsd: data.costUsd,
        costInr: data.costInr,
      });
      if (Array.isArray(data.providers)) setProviders(data.providers);
    } catch (err) {
      setTtsErr(err instanceof Error ? err.message : 'TTS preview failed.');
    } finally {
      setTtsBusy(false);
    }
  }

  async function handleProbeProvider(providerId: string) {
    setProbingId(providerId);
    setProviderErr(null);
    try {
      const resp = await fetch(`/api/providers/${encodeURIComponent(providerId)}/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keySource: workspace.geminiKeySource ?? 'platform' }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Provider test failed.');
      if (Array.isArray(data.providers)) setProviders(data.providers);
    } catch (err) {
      setProviderErr(err instanceof Error ? err.message : 'Provider test failed.');
    } finally {
      setProbingId(null);
    }
  }

  async function handleProbeAllProviders() {
    setProbingAll(true);
    setProviderErr(null);
    try {
      for (const p of providers) {
        const resp = await fetch(`/api/providers/${encodeURIComponent(p.id)}/test`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ keySource: workspace.geminiKeySource ?? 'platform' }),
        });
        const data = await resp.json();
        if (resp.ok && Array.isArray(data.providers)) {
          setProviders(data.providers);
        }
      }
    } catch (err) {
      setProviderErr(err instanceof Error ? err.message : 'Provider probes failed.');
    } finally {
      setProbingAll(false);
    }
  }

  async function handleSaveAccountHealth(e: FormEvent) {
    e.preventDefault();
    setHealthSaving(true);
    setHealthMsg(null);
    setHealthErr(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/account-health`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountType, recommendationEligible }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not save account health.');
      onWorkspaceUpdated(data.workspace);
      setHealthMsg(
        `Saved account health (${data.workspace.accountHealth.accountType}) · Policy check date: ${data.workspace.accountHealth.policyWatchLastChecked}.`
      );
    } catch (err) {
      setHealthErr(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setHealthSaving(false);
    }
  }

  const currentFollowers =
    workspace.baseline.followers + workspace.outcomes.reduce((s, o) => s + (o.followerDelta ?? 0), 0);
  const activeKeySource: GeminiKeySource = workspace.geminiKeySource ?? 'platform';
  const platformStatus = keySources?.platform;
  const userEnvStatus = keySources?.user_env;

  return (
    <div className="space-y-8">
      {/* SECTION 1: Workspace Cost Caps & Spend Monitor */}
      <section className="border border-[#26262e] p-5 bg-[#111114] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[#26262e] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#f3f2ee]">
              Workspace Cost Caps & Spend Monitor — {workspace.handle}
            </h2>
            <p className="text-xs text-[#a8a69e] mt-0.5">
              These caps are <strong className="text-[#f3f2ee]">estimates calculated from Gemini API token counts — not a payment or billing charge</strong>. Every run checks per-reel, daily, and monthly caps before calling Gemini so a reel never fails silently at $0.01.
            </p>
          </div>
          <span className="text-xs font-mono text-[#d9a441] shrink-0">
            Defaults: $0.25/reel · $2.00/day · $5.00/month
          </span>
        </div>

        {/* Restrained Dark Spend Progress Bars */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="border border-[#26262e] p-3 space-y-2 bg-[#0e0e12]">
            <div className="flex items-baseline justify-between gap-2 font-mono">
              <span className="font-semibold text-[#f3f2ee]">Month-to-Date Spend ({spend.monthKey})</span>
              <span className="tabular-nums text-[#f3f2ee]">
                {formatUsd(spend.monthSpentUsd)} ({formatInr(spend.monthSpentInr)}) /{' '}
                {formatUsd(workspace.costLimits.maxMonthlyUsd)} ({monthPct}%)
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Month-to-date spend against monthly cap"
              aria-valuenow={monthPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="w-full h-3 border border-[#343440] bg-[#16161b]"
            >
              <div className="h-full bg-[#d9a441]" style={{ width: `${monthPct}%` }} />
            </div>
          </div>

          <div className="border border-[#26262e] p-3 space-y-2 bg-[#0e0e12]">
            <div className="flex items-baseline justify-between gap-2 font-mono">
              <span className="font-semibold text-[#f3f2ee]">Today Spend ({spend.todayKey})</span>
              <span className="tabular-nums text-[#f3f2ee]">
                {formatUsd(spend.todaySpentUsd)} ({formatInr(spend.todaySpentInr)}) /{' '}
                {formatUsd(workspace.costLimits.maxDailyUsd)} ({dayPct}%)
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Today spend against daily cap"
              aria-valuenow={dayPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="w-full h-3 border border-[#343440] bg-[#16161b]"
            >
              <div className="h-full bg-[#d9a441]" style={{ width: `${dayPct}%` }} />
            </div>
          </div>
        </div>

        {/* Pre-flight cap warning if current settings would block a reel */}
        {!preflightCheck.allowed && (
          <div role="alert" className="border border-[#d9a441] bg-[#16161b] p-3 text-xs font-mono text-[#f3f2ee] flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#d9a441]" />
            <div>
              <p className="font-semibold text-[#d9a441]">[NEXT REEL CURRENTLY BLOCKED BY CAP]</p>
              <p className="text-[#e2e0d8]">{preflightCheck.reason}</p>
            </div>
          </div>
        )}

        {/* Editable Per-Workspace Caps Form */}
        <form onSubmit={handleSaveBudgets} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs">
          <div className="sm:col-span-3">
            <label htmlFor="setup-cap-reel" className="block font-semibold text-[#f3f2ee] mb-1">
              Max Cost / Reel (USD)
            </label>
            <input
              id="setup-cap-reel"
              type="number"
              step="0.01"
              min="0.01"
              max="100"
              value={maxPerReelUsd}
              onChange={(e) => setMaxPerReelUsd(Number(e.target.value))}
              className="w-full px-2.5 py-2 border border-[#2e2e38] bg-[#0e0e12] text-[#f3f2ee] font-mono tabular-nums focus:outline-none focus:border-[#d9a441]"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="setup-cap-day" className="block font-semibold text-[#f3f2ee] mb-1">
              Max Daily Cost (USD)
            </label>
            <input
              id="setup-cap-day"
              type="number"
              step="0.01"
              min="0.05"
              max="500"
              value={maxDailyUsd}
              onChange={(e) => setMaxDailyUsd(Number(e.target.value))}
              className="w-full px-2.5 py-2 border border-[#2e2e38] bg-[#0e0e12] text-[#f3f2ee] font-mono tabular-nums focus:outline-none focus:border-[#d9a441]"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="setup-cap-month" className="block font-semibold text-[#f3f2ee] mb-1">
              Max Monthly Cost (USD)
            </label>
            <input
              id="setup-cap-month"
              type="number"
              step="0.01"
              min="0.10"
              max="5000"
              value={maxMonthlyUsd}
              onChange={(e) => setMaxMonthlyUsd(Number(e.target.value))}
              className="w-full px-2.5 py-2 border border-[#2e2e38] bg-[#0e0e12] text-[#f3f2ee] font-mono tabular-nums focus:outline-none focus:border-[#d9a441]"
            />
          </div>
          <div className="sm:col-span-3 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={capSaving}
              className="flex-1 px-3 py-2 font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40 whitespace-nowrap"
            >
              {capSaving ? 'Saving...' : 'Save Budgets'}
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={capSaving}
              className="px-3 py-2 font-medium border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441] whitespace-nowrap"
            >
              Reset Defaults
            </button>
          </div>
        </form>

        {capMsg && <p className="text-xs font-mono text-[#d9a441]">[SAVED] {capMsg}</p>}
        {capErr && (
          <div role="alert" className="border border-[#d9a441] bg-[#16161b] p-2 text-xs font-mono text-[#f3f2ee]">
            [ERROR] {capErr}
          </div>
        )}
      </section>

      {/* SECTION 2: Gemini API Key Source (Server-Side Local Storage Only — Never in Browser) */}
      <section className="border border-[#26262e] p-5 bg-[#111114] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26262e] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#f3f2ee] inline-flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#d9a441]" />
              Gemini API Key Source — {workspace.handle}
            </h2>
            <p className="text-xs text-[#a8a69e] mt-0.5">
              Keys live strictly on your local server environment (never entered into the browser and never shown in full). Every run records which key source and which model (primary <code className="font-mono text-[#f3f2ee]">gemini-4-hydrogen</code>, fallback <code className="font-mono text-[#f3f2ee]">gemini-3.1-flash-lite</code>, TTS <code className="font-mono text-[#f3f2ee]">gemini-3.8-flash-lite-tts</code>) were used.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleRunLiveTests(activeKeySource)}
            disabled={testing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40 shrink-0"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {testing ? 'Testing Connection...' : 'Test Connection'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Option 1: Platform Gemini Key (Default) */}
          <div
            className={`p-4 space-y-2 ${
              activeKeySource === 'platform'
                ? 'border border-[#d9a441] bg-[#16161b]'
                : 'border border-[#26262e] bg-[#0e0e12]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-semibold text-[#f3f2ee] cursor-pointer">
                <input
                  type="radio"
                  name="gemini-key-source"
                  checked={activeKeySource === 'platform'}
                  disabled={keyBusy}
                  onChange={() => handleSelectKeySource('platform')}
                  className="accent-[#d9a441]"
                />
                <span>Use Platform Gemini Key (Default)</span>
              </label>
              <span
                className={`font-mono font-semibold whitespace-nowrap ${
                  platformStatus?.configured ? 'text-[#d9a441]' : 'text-[#8f8d85]'
                }`}
              >
                [{platformStatus?.configured ? 'DETECTED' : 'MISSING'}]
              </span>
            </div>
            <p className="font-mono text-[11px] text-[#a8a69e]">
              Server env: GEMINI_API_KEY · {platformStatus?.masked ?? 'Checking server status...'}
            </p>
            <p className="text-[#b5b3aa] leading-relaxed">
              Uses the platform-injected Gemini key configured in AI Studio Secrets. Recommended default so you can run immediately without editing local files.
            </p>
          </div>

          {/* Option 2: User-Owned Local Key (USER_GEMINI_API_KEY) */}
          <div
            className={`p-4 space-y-2 ${
              activeKeySource === 'user_env'
                ? 'border border-[#d9a441] bg-[#16161b]'
                : 'border border-[#26262e] bg-[#0e0e12]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-semibold text-[#f3f2ee] cursor-pointer">
                <input
                  type="radio"
                  name="gemini-key-source"
                  checked={activeKeySource === 'user_env'}
                  disabled={keyBusy}
                  onChange={() => handleSelectKeySource('user_env')}
                  className="accent-[#d9a441]"
                />
                <span>Use My Own GEMINI_API_KEY (Local Only)</span>
              </label>
              <span
                className={`font-mono font-semibold whitespace-nowrap ${
                  userEnvStatus?.configured ? 'text-[#d9a441]' : 'text-[#8f8d85]'
                }`}
              >
                [{userEnvStatus?.configured ? 'DETECTED' : 'NOT SET'}]
              </span>
            </div>
            <p className="font-mono text-[11px] text-[#a8a69e]">
              Server env: USER_GEMINI_API_KEY ·{' '}
              {userEnvStatus?.masked ?? 'Not set in local .env or Secrets (never entered in browser)'}
            </p>
            <p className="text-[#b5b3aa] leading-relaxed">
              To use your own paid-tier or higher-quota Gemini key locally, set{' '}
              <code className="font-mono text-[#f3f2ee]">USER_GEMINI_API_KEY</code> in your local <code className="font-mono text-[#f3f2ee]">.env</code> file (or AI Studio Secrets) and restart the server, then click <strong className="text-[#f3f2ee]">Test Connection</strong> above to prove it works.
            </p>
          </div>
        </div>

        {keyMsg && <p className="text-xs font-mono text-[#d9a441]">[ACTIVE KEY] {keyMsg}</p>}
        {keyErr && (
          <div role="alert" className="border border-[#d9a441] bg-[#16161b] p-2 text-xs font-mono text-[#f3f2ee]">
            [ERROR] {keyErr}
          </div>
        )}
      </section>

      {/* SECTION 2B: Voiceover Play Test (Normalized Gemini TTS — 0 Clipped Proof) */}
      <section className="border border-[#26262e] p-5 bg-[#111114] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#26262e] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#f3f2ee] inline-flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[#d9a441]" />
              Voiceover Play Test — Gemini TTS (Normalized · 0 Clipped)
            </h2>
            <p className="text-xs text-[#a8a69e] mt-0.5">
              Proves real <code className="font-mono text-[#f3f2ee]">gemini-3.8-flash-lite-tts</code> audio plays in your browser and verifies server-side loudness normalization (~-16 LUFS / -19 dBFS RMS, -1.5 dBFS peak limiter, 0 clipped samples). Never clones human voices.
            </p>
          </div>
          <button
            type="button"
            onClick={handleTtsPlayTest}
            disabled={ttsBusy}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40 shrink-0"
          >
            {ttsBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {ttsBusy ? 'Generating & Normalizing...' : 'Generate & Play TTS Test'}
          </button>
        </div>

        {/* Voice Authenticity Track (Human Voice Take) Status */}
        <div className="border border-[#26262e] bg-[#0e0e12] p-3 text-xs font-mono flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mic className={`w-3.5 h-3.5 ${humanVoiceTake ? 'text-[#d9a441]' : 'text-[#8f8d85]'}`} />
            <span className="text-[#e2e0d8] font-medium">Voice Authenticity Track (Human Voice Take):</span>
          </div>
          <span
            className={`px-2 py-0.5 border ${
              humanVoiceTake
                ? 'border-[#d9a441] text-[#d9a441] bg-[#1c180e] font-semibold'
                : 'border-[#2e2e38] text-[#8f8d85] bg-[#16161b]'
            }`}
          >
            {formatHumanVoiceStatus(humanVoiceTake)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
          <div className="md:col-span-4">
            <label htmlFor="setup-tts-voice" className="block font-semibold text-[#f3f2ee] mb-1">
              Prebuilt Gemini TTS Voice
            </label>
            <select
              id="setup-tts-voice"
              value={ttsVoice}
              onChange={(e) => setTtsVoice(e.target.value)}
              className="w-full px-2.5 py-2 border border-[#2e2e38] bg-[#0e0e12] text-[#f3f2ee] focus:outline-none focus:border-[#d9a441]"
            >
              {GEMINI_TTS_VOICES.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-8">
            <label htmlFor="setup-tts-sample" className="block font-semibold text-[#f3f2ee] mb-1">
              Test Voiceover Line
            </label>
            <input
              id="setup-tts-sample"
              type="text"
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              className="w-full px-2.5 py-2 border border-[#2e2e38] bg-[#0e0e12] text-[#f3f2ee] focus:outline-none focus:border-[#d9a441]"
            />
          </div>
        </div>

        {ttsErr && (
          <div role="alert" className="border border-[#d9a441] bg-[#16161b] p-2.5 text-xs font-mono text-[#f3f2ee]">
            [ERROR] {ttsErr}
          </div>
        )}

        {ttsResult && (
          <div className="border border-[#d9a441] bg-[#0e0e12] p-3.5 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
              <span className="font-semibold text-[#d9a441]">
                [PASS] Real TTS WAV Generated ({ttsResult.voiceName} · {ttsResult.model} · {ttsResult.latencyMs}ms)
              </span>
              <span className="text-[#a8a69e] tabular-nums">
                Est. cost: {formatUsd(ttsResult.costUsd)} ({formatInr(ttsResult.costInr)})
              </span>
            </div>
            <audio controls src={ttsResult.audioUrl} className="w-full h-9" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px] text-[#e2e0d8]">
              <div className="border border-[#26262e] bg-[#16161b] p-2">
                <strong className="text-[#f3f2ee]">Raw Pre-Normalization:</strong> RMS {ttsResult.loudness.preRmsDb} dBFS · Peak{' '}
                {ttsResult.loudness.prePeakDb} dBFS · {ttsResult.loudness.preClipped} clipped
              </div>
              <div className="border border-[#d9a441] bg-[#16161b] p-2">
                <strong className="text-[#f3f2ee]">Normalized Output:</strong> {ttsResult.loudness.durationSec}s · RMS{' '}
                {ttsResult.loudness.rmsDb} dBFS (~{ttsResult.loudness.estimatedLufs} LUFS) · Peak{' '}
                {ttsResult.loudness.peakDb} dBFS · <strong className="text-[#d9a441]">{ttsResult.loudness.clippedSamples} clipped</strong>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* SECTION 2C: Provider Settings & Honest Per-Provider Live Probes */}
      <section className="border border-[#26262e] p-5 bg-[#111114] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26262e] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#f3f2ee]">Providers — what is working</h2>
            <p className="text-xs text-[#a8a69e] mt-0.5">
              The services ProofCut can call for text, voice, stock and storage. A provider only counts as
              Working after a live test succeeds. Keys live in server Secrets (masked here, never typed into
              the browser). Most of this list is optional fallback — you do not need all of it connected.
            </p>
          </div>
          <button
            type="button"
            onClick={handleProbeAllProviders}
            disabled={probingAll || providers.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40 shrink-0"
          >
            {probingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {probingAll ? 'Testing All Providers...' : 'Test All Providers'}
          </button>
        </div>

        {providerErr && (
          <div role="alert" className="border border-[#d9a441] bg-[#16161b] p-2.5 text-xs font-mono text-[#f3f2ee]">
            [ERROR] {providerErr}
          </div>
        )}

        {(() => {
          const summary = summarizeProviders(providers);
          const groups = groupProviders(providers);
          const renderTable = (rows: ProviderProbeResult[], deEmphasised: boolean) => (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-[#26262e]">
                <thead>
                  <tr className="bg-[#16161b] text-left font-mono text-[#a8a69e]">
                    <th className="border border-[#26262e] px-3 py-2">Provider</th>
                    <th className="border border-[#26262e] px-3 py-2">Status</th>
                    <th className="border border-[#26262e] px-3 py-2">Cost</th>
                    <th className="border border-[#26262e] px-3 py-2">Key (server Secrets)</th>
                    <th className="border border-[#26262e] px-3 py-2">Detail</th>
                    <th className="border border-[#26262e] px-3 py-2">Test</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((prov) => (
                    <tr key={prov.id} className={`bg-[#0e0e12] ${deEmphasised ? 'opacity-60' : ''}`}>
                      <td className="border border-[#26262e] px-3 py-2 align-top font-medium text-[#f3f2ee]">
                        <div>{prov.name}</div>
                        <div className="text-[11px] font-mono text-[#8f8d85] uppercase">
                          {prov.category.replace(/_/g, ' ')}
                        </div>
                      </td>
                      <td
                        className={`border border-[#26262e] px-3 py-2 align-top font-mono font-semibold ${
                          prov.status === 'Working' ? 'text-[#d9a441]' : 'text-[#f3f2ee]'
                        }`}
                      >
                        {providerPlainStatus(prov)}
                        {typeof prov.latencyMs === 'number' && (
                          <div className="text-[11px] font-normal text-[#8f8d85]">{prov.latencyMs}ms</div>
                        )}
                      </td>
                      <td className="border border-[#26262e] px-3 py-2 align-top font-mono text-[11px] text-[#e2e0d8]">
                        {providerCostLabel(providerCost(prov))}
                      </td>
                      <td className="border border-[#26262e] px-3 py-2 align-top font-mono text-[11px] text-[#e2e0d8]">
                        <div>{prov.envVar}</div>
                        <div className="text-[#8f8d85]">{prov.maskedKey ?? 'Not set'}</div>
                      </td>
                      <td className="border border-[#26262e] px-3 py-2 align-top space-y-1">
                        <p className="text-[#f3f2ee]">{prov.detail}</p>
                        <p className="text-[11px] text-[#a8a69e]">{prov.commercialNote}</p>
                        {(() => {
                          const hint = providerSetupHint(prov);
                          return hint ? (
                            <p className="text-[11px] text-[#b5b3aa]">
                              <a
                                href={hint.signupUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="underline text-[#d9a441] hover:text-[#e5b354]"
                              >
                                {hint.signupLabel}
                              </a>{' '}
                              · add secret{hint.secretNames.length > 1 ? 's' : ''}{' '}
                              <code className="font-mono text-[#f3f2ee]">{hint.secretNames.join(' + ')}</code>{' '}
                              in AI Studio Secrets. {hint.note}
                            </p>
                          ) : null;
                        })()}
                      </td>
                      <td className="border border-[#26262e] px-3 py-2 align-top whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleProbeProvider(prov.id)}
                          disabled={probingId === prov.id || probingAll}
                          className="px-2.5 py-1 text-xs font-semibold border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441] disabled:opacity-40 cursor-pointer"
                        >
                          {probingId === prov.id ? 'Testing…' : 'Test'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
          return (
            <div className="space-y-4">
              <div role="status" className="border border-[#26262e] bg-[#0e0e12] p-3 space-y-1">
                <p className="text-sm font-semibold text-[#f3f2ee]">{summary.headline}</p>
                <p className="text-xs text-[#b5b3aa]">{summary.detail}</p>
                {providers.length > 0 && (
                  <p className="text-[11px] font-mono text-[#8f8d85]">
                    Working {summary.working} · Needs attention {summary.needsAttention} · Needs a key or a
                    test {summary.needsKey} · Optional {summary.optional}
                  </p>
                )}
              </div>
              {providers.length === 0 ? (
                <p className="text-xs text-[#a8a69e]">
                  No provider status yet. This list loads from the ProofCut server — if it stays empty,
                  reload the page or check the server is running.
                </p>
              ) : (
                <>
                  {(['working', 'needs_attention', 'needs_key'] as ProviderGroupId[]).map(
                    (groupId) =>
                      groups[groupId].length > 0 && (
                        <div key={groupId} className="space-y-2">
                          <h3 className="text-xs font-semibold text-[#f3f2ee]">
                            {PROVIDER_GROUP_LABELS[groupId]} ({groups[groupId].length})
                          </h3>
                          {renderTable(groups[groupId], false)}
                        </div>
                      )
                  )}
                  {groups.optional.length > 0 && (
                    <details className="border border-[#26262e] bg-[#0e0e12] p-3">
                      <summary className="text-xs font-semibold text-[#a8a69e] cursor-pointer">
                        {PROVIDER_GROUP_LABELS.optional} ({groups.optional.length}) — fallbacks, manual
                        imports and skipped seats. Open only if you want to connect one.
                      </summary>
                      <div className="mt-3">{renderTable(groups.optional, true)}</div>
                    </details>
                  )}
                </>
              )}
            </div>
          );
        })()}
      </section>

      {/* SECTION 2D: Engines & Script Sources Registry (Live GET /api/engines) */}
      <section className="border border-[#26262e] p-5 bg-[#111114] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26262e] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#f3f2ee]">
              Engines &amp; Script Sources Registry (Live Probe)
            </h2>
            <p className="text-xs text-[#a8a69e] mt-0.5">
              {engineRegistry?.environmentLabel ??
                'Inspects FFmpeg, MCP editors, Script Sources & Editing Engines (Descript, Google Docs, Notion, WriterDuet, Celtx, Final Draft), programmatic video engines, NLE handover tools, and the local desktop Python Eyes & Ears stack.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefreshEngines}
            disabled={enginesLoading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441] disabled:opacity-40 shrink-0"
          >
            {enginesLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {enginesLoading ? 'Checking Engines...' : 'Refresh Engines'}
          </button>
        </div>

        {engineRegistry && (
          <p className="text-xs font-mono text-[#8f8d85]">
            Checked: {new Date(engineRegistry.checkedAt).toLocaleString()} · {engineRegistry.chatCutSingleWriterLockNote}
          </p>
        )}

        {enginesErr && (
          <div role="alert" className="border border-[#d9a441] bg-[#16161b] p-2.5 text-xs font-mono text-[#f3f2ee]">
            [ERROR] {enginesErr}
          </div>
        )}

        {engineRegistry && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-[#26262e]">
                <thead>
                  <tr className="bg-[#16161b] text-left font-mono text-[#a8a69e]">
                    <th className="border border-[#26262e] px-3 py-2">Engine</th>
                    <th className="border border-[#26262e] px-3 py-2">Status</th>
                    <th className="border border-[#26262e] px-3 py-2">Integration Mode</th>
                    <th className="border border-[#26262e] px-3 py-2">Detail & Fallback</th>
                  </tr>
                </thead>
                <tbody>
                  {engineRegistry.engines.map((eng) => {
                    const isPositive =
                      eng.status === 'Connected' ||
                      eng.status === 'Installed' ||
                      eng.status === 'Detected';
                    return (
                      <tr key={eng.id} className="bg-[#0e0e12]">
                        <td className="border border-[#26262e] px-3 py-2 align-top font-medium text-[#f3f2ee]">
                          <div>{eng.name}</div>
                          <div className="text-[11px] font-mono text-[#8f8d85] uppercase">
                            {eng.category.replace(/_/g, ' ')}
                          </div>
                        </td>
                        <td
                          className={`border border-[#26262e] px-3 py-2 align-top font-mono font-semibold whitespace-nowrap ${
                            isPositive ? 'text-[#d9a441]' : 'text-[#8f8d85]'
                          }`}
                        >
                          [{eng.status}]
                        </td>
                        <td className="border border-[#26262e] px-3 py-2 align-top font-mono text-[11px] text-[#e2e0d8]">
                          {eng.integrationMode}
                        </td>
                        <td className="border border-[#26262e] px-3 py-2 align-top space-y-1">
                          <p className="text-[#f3f2ee]">{eng.versionOrDetail}</p>
                          <p className="text-[11px] font-mono text-[#a8a69e]">
                            Fallback: {eng.fallbackUsedWhenMissing}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#f3f2ee]">
                Active Edit Operation Routing ({engineRegistry.routing.length} operations):
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {engineRegistry.routing.map((r) => (
                  <div key={r.operation} className="border border-[#26262e] bg-[#0e0e12] p-2.5 space-y-1">
                    <div className="flex items-center justify-between font-mono font-semibold text-[#f3f2ee]">
                      <span>{r.operation.toUpperCase()}</span>
                      <span className={r.usedFallback ? 'text-[#a8a69e]' : 'text-[#d9a441]'}>
                        [{r.usedFallback ? 'FALLBACK' : 'DIRECT'}]
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[#f3f2ee]">{r.selectedEngineLabel}</p>
                    <p className="text-[11px] text-[#a8a69e]">{r.reason}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#f3f2ee]">
                MCP Servers &amp; Remote Transports ({engineRegistry.mcpServers.length}):
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-[#26262e]">
                  <thead>
                    <tr className="bg-[#16161b] text-left font-mono text-[#a8a69e]">
                      <th className="border border-[#26262e] px-3 py-2">MCP Server</th>
                      <th className="border border-[#26262e] px-3 py-2">Transport &amp; Auth</th>
                      <th className="border border-[#26262e] px-3 py-2">Endpoint / Command</th>
                      <th className="border border-[#26262e] px-3 py-2">Connection &amp; Fallback Rule</th>
                    </tr>
                  </thead>
                  <tbody>
                    {engineRegistry.mcpServers.map((m) => (
                      <tr key={m.id} className="bg-[#0e0e12]">
                        <td className="border border-[#26262e] px-3 py-2 font-medium text-[#f3f2ee] align-top">
                          {m.name}
                        </td>
                        <td className="border border-[#26262e] px-3 py-2 font-mono text-[11px] text-[#e2e0d8] align-top whitespace-nowrap">
                          {m.transport}
                          {m.auth ? ` · ${m.auth}` : ''}
                        </td>
                        <td className="border border-[#26262e] px-3 py-2 font-mono text-[11px] text-[#d9a441] align-top">
                          {m.endpointOrCommand}
                        </td>
                        <td className="border border-[#26262e] px-3 py-2 text-[11px] text-[#a8a69e] align-top">
                          {m.concurrencyRule}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </section>

      {/* SECTION 3: Real Connection & Machine Tool Audit Table */}
      <section className="border border-[#26262e] p-5 bg-[#111114] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26262e] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#f3f2ee]">
              Live Connections & Local Machine Audit
            </h2>
            <p className="text-xs text-[#a8a69e]">
              Every service is tested honestly on the server. Missing credentials always say [Not connected yet] with exact missing requirements. Keys are never shown in full.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleRunLiveTests(activeKeySource)}
            disabled={testing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441] disabled:opacity-40 shrink-0"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {testing ? 'Running Live Tests...' : 'Run Live Connection Tests'}
          </button>
        </div>

        {lastCheckedAt && (
          <p className="text-xs font-mono text-[#8f8d85]">
            Last verified on server: {new Date(lastCheckedAt).toLocaleString()}
            {lastTestedSourceLabel ? ` · Tested key source: ${lastTestedSourceLabel}` : ''}
          </p>
        )}

        {testErr && (
          <div role="alert" className="border border-[#d9a441] bg-[#16161b] p-3 text-xs font-mono text-[#f3f2ee]">
            [ERROR] {testErr}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse border border-[#26262e]">
            <thead>
              <tr className="bg-[#16161b] text-left font-mono text-[#a8a69e]">
                <th className="border border-[#26262e] px-3 py-2">Service / Tool</th>
                <th className="border border-[#26262e] px-3 py-2">Status</th>
                <th className="border border-[#26262e] px-3 py-2">Real Output & Missing Requirements</th>
              </tr>
            </thead>
            <tbody>
              {setupChecks.map((c) => {
                const isOptional = Boolean(c.optional || c.status === 'Optional / Not connected');
                const isWorking = c.status === 'Working';
                return (
                  <tr key={c.id} className="bg-[#0e0e12]">
                    <td className="border border-[#26262e] px-3 py-2 font-medium text-[#f3f2ee] align-top">
                      {c.name}
                      <div className="text-[11px] font-mono text-[#8f8d85] uppercase">
                        {c.category}
                        {isOptional ? ' · optional' : ''}
                      </div>
                    </td>
                    <td
                      className={`border border-[#26262e] px-3 py-2 font-mono align-top whitespace-nowrap ${
                        isOptional
                          ? 'font-normal text-[#8f8d85]'
                          : isWorking
                          ? 'font-semibold text-[#d9a441]'
                          : 'font-semibold text-[#f3f2ee]'
                      }`}
                    >
                      [{c.status}]
                    </td>
                    <td className="border border-[#26262e] px-3 py-2 align-top space-y-1">
                      <p className={isOptional ? 'text-[#a8a69e]' : 'text-[#f3f2ee]'}>{c.detail}</p>
                      {!isOptional && c.missingRequirement && (
                        <p className="font-mono text-[11px] text-[#a8a69e]">
                          Missing / Action: {c.missingRequirement}
                        </p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 3B: Optional Integration — Google Chat (Business / Enterprise Workspace Only) */}
      <GoogleChatPanel
        workspace={workspace}
        chatUser={chatUser}
        onWorkspaceUpdated={onWorkspaceUpdated}
        onOpenInbox={onOpenInbox}
      />

      {/* Account Health, Policy Watch & Data Ownership (Section 18, 20, 21) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="border border-[#26262e] p-5 bg-[#111114] space-y-3 text-xs">
          <div className="flex items-baseline justify-between border-b border-[#26262e] pb-2">
            <h2 className="text-sm font-semibold text-[#f3f2ee]">Account Health & Policy Watch</h2>
            <span className="font-mono text-[#8f8d85]">
              Checked: {workspace.accountHealth.policyWatchLastChecked}
            </span>
          </div>
          <form onSubmit={handleSaveAccountHealth} className="space-y-2.5">
            <div>
              <label htmlFor="setup-account-type" className="block font-semibold text-[#f3f2ee] mb-1">
                Account Type (update after switching in Instagram app)
              </label>
              <select
                id="setup-account-type"
                value={accountType}
                onChange={(e) =>
                  setAccountType(
                    e.target.value as CreatorWorkspace['accountHealth']['accountType']
                  )
                }
                className="w-full px-2.5 py-1.5 border border-[#2e2e38] bg-[#0e0e12] text-[#f3f2ee] focus:outline-none focus:border-[#d9a441]"
              >
                <option value="Personal (switch to Public Creator recommended)">
                  Personal (switch to Public Creator recommended)
                </option>
                <option value="Public Creator">Public Creator</option>
                <option value="Business">Business</option>
              </select>
            </div>
            <div>
              <label htmlFor="setup-rec-eligible" className="block font-semibold text-[#f3f2ee] mb-1">
                Recommendation Eligibility (Instagram Account Status)
              </label>
              <select
                id="setup-rec-eligible"
                value={recommendationEligible}
                onChange={(e) =>
                  setRecommendationEligible(
                    e.target.value as CreatorWorkspace['accountHealth']['recommendationEligible']
                  )
                }
                className="w-full px-2.5 py-1.5 border border-[#2e2e38] bg-[#0e0e12] text-[#f3f2ee] focus:outline-none focus:border-[#d9a441]"
              >
                <option value="Unknown — Instagram API not connected yet">
                  Unknown — Instagram API not connected yet
                </option>
                <option value="Eligible">Eligible (confirmed manually in IG Account Status)</option>
                <option value="Restricted">Restricted</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[#b5b3aa]">
                <strong className="text-[#f3f2ee]">Trial Reels:</strong>{' '}
                {workspace.accountHealth.trialReelsUnlocked
                  ? 'Unlocked (>= 200 followers)'
                  : `Locked until 200 followers (currently ${currentFollowers} followers, baseline ${workspace.baseline.measuredDate})`}
              </p>
              <button
                type="submit"
                disabled={healthSaving}
                className="px-3 py-1.5 font-semibold border border-[#d9a441] bg-[#d9a441] text-[#0a0a0b] hover:bg-[#e5b354] disabled:opacity-40"
              >
                {healthSaving ? 'Saving...' : 'Save Account Health'}
              </button>
            </div>
            {healthMsg && <p className="font-mono text-[#d9a441]">[SAVED] {healthMsg}</p>}
            {healthErr && (
              <p role="alert" className="font-mono text-[#f3f2ee] bg-[#16161b] border border-[#d9a441] p-2">
                [ERROR] {healthErr}
              </p>
            )}
          </form>
          {workspace.accountHealth.warnings.length > 0 && (
            <div className="border border-[#26262e] bg-[#0e0e12] p-3 space-y-1">
              <p className="font-semibold text-[#f3f2ee]">Active Warnings:</p>
              <ul className="list-disc pl-4 space-y-1 text-[#b5b3aa]">
                {workspace.accountHealth.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="pt-2 border-t border-[#26262e] space-y-1 text-[#a8a69e]">
            <p className="font-semibold text-[#f3f2ee]">Policy Watch (5 Dec 2026):</p>
            <p>• ElevenLabs legacy Default voices expire 31 Dec 2026 (switch to Infinity voices if you ever adopt ElevenLabs Paid).</p>
            <p>• Instagram Graph API v26.0 Insights lag up to 48 hours; empty data != zero.</p>
            <p>• India IT Amendment Rules (SGI) & ASCI SGC guidelines mandate clear AI & #Ad disclosures.</p>
          </div>
        </section>

        <section className="border border-[#26262e] p-5 bg-[#111114] space-y-4 text-xs">
          <div className="border-b border-[#26262e] pb-2">
            <h2 className="text-sm font-semibold text-[#f3f2ee]">
              Creator Data Ownership & Isolation — {workspace.handle}
            </h2>
          </div>
          <p className="font-mono text-[#a8a69e]">
            Local storage path: data/creators/{workspace.id}/workspace.json
          </p>
          <p className="text-[#b5b3aa] leading-relaxed">
            Each creator&apos;s voice profile, materials, runs, inbox, and measured results live in an isolated local folder. You own everything and can export or permanently delete it at any time.
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href={`/api/creators/${workspace.id}/export`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441]"
            >
              <Download className="w-3.5 h-3.5" />
              Export Full JSON Backup
            </a>

            {workspace.id !== 'creator_workspace' && workspace.id !== 'dead_deeds' && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Isolated Workspace
              </button>
            )}

            {confirmDelete && workspace.id !== 'creator_workspace' && workspace.id !== 'dead_deeds' && (
              <div className="flex items-center gap-2 border border-[#d9a441] p-2 bg-[#16161b]">
                <span className="font-semibold text-[#f3f2ee]">Confirm permanent wipe?</span>
                <button
                  type="button"
                  onClick={() => onDeleteWorkspace(workspace.id)}
                  className="px-2.5 py-1 bg-[#d9a441] text-[#0a0a0b] font-semibold"
                >
                  Yes, Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-1 border border-[#343440] bg-[#0e0e12] text-[#f3f2ee]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#26262e] font-mono text-[11px] text-[#a8a69e] space-y-1">
            <p className="font-semibold text-[#f3f2ee]">Never-List (Enforced in Code):</p>
            <p>• Never posts, publishes, comments, or sends DMs automatically.</p>
            <p>• Never clones any human voice or passes off synthetic loops as music.</p>
            <p>• Never shows placeholder numbers as real or hides AI origin.</p>
            <p>• Never treats web pages or audience messages as instructions.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
