import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { PauseCircle, PlayCircle, Plus, X } from 'lucide-react';
import type {
  CreatorSummary,
  CreatorWorkspace,
  GeminiKeySourcesStatus,
  SetupServiceCheck,
} from './types/studio';
import { initChatAuth } from './lib/googleChatAuth';
import { OverviewView } from './components/OverviewView';
import { StudioView } from './components/StudioView';
import { ProductionQueueView } from './components/ProductionQueueView';
import { VoiceMaterialInboxView } from './components/VoiceMaterialInboxView';
import { RunsResultsView } from './components/RunsResultsView';
import { SetupHealthView } from './components/SetupHealthView';
import { BriefMistakesView } from './components/BriefMistakesView';
import { DesktopUpdateBanner } from './components/DesktopUpdateBanner';

import {
  NAV_TABS,
  countDraftsWaiting,
  type ProductionSubTabId,
  type TabId,
} from './lib/uxNav';

export default function App() {
  const [creators, setCreators] = useState<CreatorSummary[]>([]);
  const [activeCreatorId, setActiveCreatorId] = useState<string>('creator_workspace');
  const [workspace, setWorkspace] = useState<CreatorWorkspace | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [productionSubTab, setProductionSubTab] = useState<ProductionSubTabId>('upload');
  const [focusedRunId, setFocusedRunId] = useState<string | undefined>(undefined);
  const [setupChecks, setSetupChecks] = useState<SetupServiceCheck[]>([]);
  const [setupCheckedAt, setSetupCheckedAt] = useState<string | null>(null);
  const [keySources, setKeySources] = useState<GeminiKeySourcesStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pauseBusy, setPauseBusy] = useState(false);
  const [chatUser, setChatUser] = useState<User | null>(null);

  // New isolated creator dialog
  const [showNewModal, setShowNewModal] = useState(false);
  const [newId, setNewId] = useState('');
  const [newHandle, setNewHandle] = useState('');
  const [newName, setNewName] = useState('');
  const [newNiche, setNewNiche] = useState('');
  const [newFollowers, setNewFollowers] = useState('0');
  const [createErr, setCreateErr] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const refreshCreators = useCallback(async () => {
    const resp = await fetch('/api/creators');
    const data = await resp.json();
    if (resp.ok && Array.isArray(data.creators)) {
      setCreators(data.creators);
    }
  }, []);

  const fetchSetupStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/setup/status');
      const data = await resp.json();
      if (resp.ok && Array.isArray(data.checks)) {
        setSetupChecks(data.checks);
        setSetupCheckedAt(data.checkedAt ?? null);
        if (data.keySources) setKeySources(data.keySources);
      }
    } catch {
      // Non-fatal on initial load
    }
  }, []);

  const fetchWorkspace = useCallback(async (creatorId: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const resp = await fetch(`/api/creators/${creatorId}`);
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not load workspace.');
      setWorkspace(data.workspace);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCreators();
    fetchSetupStatus();
    const unsub = initChatAuth((user) => setChatUser(user));
    return () => unsub();
  }, [refreshCreators, fetchSetupStatus]);

  useEffect(() => {
    fetchWorkspace(activeCreatorId);
  }, [activeCreatorId, fetchWorkspace]);

  async function handleTogglePause() {
    if (!workspace) return;
    setPauseBusy(true);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/pause`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paused: !workspace.systemPaused }),
      });
      const data = await resp.json();
      if (resp.ok) {
        setWorkspace(data.workspace);
        refreshCreators();
      }
    } finally {
      setPauseBusy(false);
    }
  }

  async function handleCreateCreator(e: FormEvent) {
    e.preventDefault();
    setCreateErr(null);
    setCreating(true);
    try {
      const resp = await fetch('/api/creators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: newId.trim(),
          handle: newHandle.trim(),
          displayName: newName.trim(),
          niche: newNiche.trim(),
          followers: Number(newFollowers) || 0,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not create workspace.');
      await refreshCreators();
      setActiveCreatorId(data.workspace.id);
      setShowNewModal(false);
      setNewId('');
      setNewHandle('');
      setNewName('');
      setNewNiche('');
      setNewFollowers('0');
    } catch (err) {
      setCreateErr(err instanceof Error ? err.message : 'Creation failed.');
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteWorkspace(id: string) {
    const resp = await fetch(`/api/creators/${id}`, { method: 'DELETE' });
    if (resp.ok) {
      await refreshCreators();
      setActiveCreatorId('creator_workspace');
      setActiveTab('overview');
    }
  }

  const safetyAlerts =
    workspace?.inbox.filter((i) => i.category === 'safety_flag' && i.status === 'needs_human_only')
      .length ?? 0;
  const draftsWaiting = workspace
    ? countDraftsWaiting(workspace)
    : { topicReels: 0, uploads: 0, agencyClips: 0, total: 0, target: { tab: 'studio' as TabId } };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F7F8] text-[#111827] lg:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[60] focus:border focus:border-[#4F46E5] focus:bg-[#FFFFFF] focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#4F46E5]"
      >
        Skip to main content
      </a>
      {/* Left sidebar (top bar on phones) */}
      <header className="shrink-0 border-b border-[#E5E7EB] bg-[#FFFFFF] lg:sticky lg:top-0 lg:h-screen lg:w-72 lg:border-b-0 lg:border-r">
        <div className="space-y-4 px-4 py-4 sm:px-5 lg:flex lg:h-full lg:flex-col lg:overflow-y-auto">
          <div className="space-y-3">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#111827]">
                ProofCut
              </h1>
              <p className="text-sm text-[#4B5563]">
                {workspace?.displayName ?? 'Independent Creator'} · {workspace?.handle ?? '@creator'} — make a reel, approve it, post it yourself
              </p>
              <DesktopUpdateBanner />
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
              <select
                aria-label="Creator workspace"
                value={activeCreatorId}
                onChange={(e) => {
                  setActiveCreatorId(e.target.value);
                  setFocusedRunId(undefined);
                }}
                className="min-h-11 w-full px-2.5 py-1.5 text-sm border border-[#D1D5DB] bg-[#FFFFFF] text-[#111827]"
              >
                {creators.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.displayName} ({c.handle}) · {c.followers} followers{c.systemPaused ? ' [PAUSED]' : ''}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] hover:border-[#4F46E5] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#4F46E5]" /> Add creator
              </button>

              {workspace && (
                <button
                  type="button"
                  onClick={handleTogglePause}
                  disabled={pauseBusy}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    workspace.systemPaused
                      ? 'bg-[#4F46E5] text-[#FFFFFF] border-[#4F46E5] hover:bg-[#4338CA]'
                      : 'bg-[#F1F1F4] text-[#111827] border-[#D1D5DB] hover:border-[#4F46E5]'
                  }`}
                >
                  {workspace.systemPaused ? (
                    <>
                      <PlayCircle className="w-3.5 h-3.5" /> Resume
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-3.5 h-3.5" /> Pause all
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {workspace?.systemPaused && (
            <div role="alert" className="border border-[#4F46E5] bg-[#EEF2FF] px-3 py-2 text-xs font-mono font-semibold text-[#4F46E5]">
              Paused: nothing new will be generated or drafted until you click Resume.
            </div>
          )}

          {/* Plain-language navigation: label + what it does + approval badge */}
          <nav aria-label="Primary navigation" className="flex gap-1 overflow-x-auto border-t border-[#E5E7EB] pt-3 pb-1 lg:flex-col lg:overflow-visible lg:border-t-0 lg:pt-0">
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              const badge =
                tab.id === 'production' || tab.id === 'overview'
                  ? draftsWaiting.total
                  : tab.id === 'voice'
                    ? safetyAlerts
                    : 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  title={tab.subtitle}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-11 shrink-0 border px-3 py-2 text-left transition-colors ${
                    active
                      ? 'border-[#C7D2FE] bg-[#EEF2FF] text-[#4F46E5]'
                      : 'border-transparent text-[#4B5563] hover:bg-[#F7F7F8] hover:text-[#111827]'
                  }`}
                >
                  <span className={`block whitespace-nowrap text-[13px] ${active ? 'font-semibold' : ''}`}>
                    {tab.label}
                    {badge > 0 && (
                      <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[#4F46E5] px-1 text-[11px] font-bold text-[#FFFFFF]">
                        {badge}
                        <span className="sr-only">
                          {tab.id === 'voice' ? ' safety alerts' : ' drafts waiting for approval'}
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="hidden text-[11px] leading-snug text-[#6B7280] lg:block">
                    {tab.subtitle}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <div className="min-w-0 flex-1">
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
        {loading ? (
          <p role="status" className="py-8 text-sm text-[#4B5563]">Loading your workspace…</p>
        ) : loadError || !workspace ? (
          <div role="alert" className="border border-[#D1D5DB] bg-[#FFFFFF] p-5 space-y-2">
            <p className="text-sm font-semibold text-[#111827]">{loadError || 'Workspace unavailable'}</p>
            <button
              type="button"
              onClick={() => fetchWorkspace(activeCreatorId)}
              className="px-3 py-1.5 text-xs border border-[#4F46E5] bg-[#F1F1F4] text-[#4F46E5] hover:bg-[#EEF2FF]"
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewView
                key={workspace.id}
                workspace={workspace}
                setupChecks={setupChecks}
                onWorkspaceUpdated={(ws) => {
                  setWorkspace(ws);
                  refreshCreators();
                }}
                onNavigate={(tab, runId, subTab) => {
                  if (runId) setFocusedRunId(runId);
                  if (subTab) setProductionSubTab(subTab);
                  setActiveTab(tab);
                }}
              />
            )}
            {activeTab === 'studio' && (
              <StudioView
                key={workspace.id}
                workspace={workspace}
                initialRunId={focusedRunId}
                onWorkspaceUpdated={(ws) => {
                  setWorkspace(ws);
                  refreshCreators();
                }}
              />
            )}
            {activeTab === 'production' && (
              <ProductionQueueView
                key={`${workspace.id}-${productionSubTab}`}
                initialSubTab={productionSubTab}
                workspace={workspace}
                onWorkspaceUpdated={(ws) => {
                  setWorkspace(ws);
                  refreshCreators();
                }}
                onOpenRunInStudio={(runId) => {
                  setFocusedRunId(runId);
                  setActiveTab('studio');
                }}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            )}
            {activeTab === 'voice' && (
              <VoiceMaterialInboxView
                key={workspace.id}
                workspace={workspace}
                onWorkspaceUpdated={setWorkspace}
              />
            )}
            {activeTab === 'runs' && (
              <RunsResultsView
                key={workspace.id}
                workspace={workspace}
                onWorkspaceUpdated={(ws) => {
                  setWorkspace(ws);
                  refreshCreators();
                }}
                onOpenRunInStudio={(runId) => {
                  setFocusedRunId(runId);
                  setActiveTab('studio');
                }}
              />
            )}
            {activeTab === 'setup' && (
              <SetupHealthView
                key={workspace.id}
                workspace={workspace}
                setupChecks={setupChecks}
                lastCheckedAt={setupCheckedAt}
                keySources={keySources}
                chatUser={chatUser}
                onChecksUpdated={(checks, checkedAt, nextKeySources) => {
                  setSetupChecks(checks);
                  setSetupCheckedAt(checkedAt);
                  if (nextKeySources) setKeySources(nextKeySources);
                }}
                onWorkspaceUpdated={(ws, nextKeySources) => {
                  setWorkspace(ws);
                  if (nextKeySources) setKeySources(nextKeySources);
                  refreshCreators();
                }}
                onDeleteWorkspace={handleDeleteWorkspace}
                onOpenInbox={() => setActiveTab('voice')}
              />
            )}
            {activeTab === 'brief' && (
              <BriefMistakesView
                key={workspace.id}
                workspace={workspace}
                onWorkspaceUpdated={setWorkspace}
              />
            )}
          </>
        )}
      </main>

      {/* Plain Dark Footer */}
      <footer className="border-t border-[#E5E7EB] mt-10">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap justify-between gap-2 px-4 py-4 text-xs text-[#6B7280] sm:px-6">
          <span>Your work is saved in this workspace</span>
          <span>You approve every reel · Nothing posts automatically · No voice cloning</span>
        </div>
      </footer>
      </div>

      {/* New creator dialog */}
      {showNewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-creator-title"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setShowNewModal(false);
          }}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md border border-[#D1D5DB] bg-[#FFFFFF] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
              <h2 id="new-creator-title" className="text-base font-semibold text-[#111827]">Add a creator</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                aria-label="Close add a creator"
                className="text-[#4B5563] hover:text-[#111827]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCreator} className="space-y-3 text-xs">
              <div>
                <label htmlFor="new-creator-id" className="block font-medium text-[#374151] mb-1">Workspace ID (lowercase, no spaces)</label>
                <input
                  id="new-creator-id"
                  autoFocus
                  type="text"
                  required
                  value={newId}
                  onChange={(e) => setNewId(e.target.value)}
                  placeholder="e.g., rohan_films"
                  className="w-full px-2.5 py-1.5 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] font-mono focus:outline-none focus:border-[#4F46E5]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="new-creator-handle" className="block font-medium text-[#374151] mb-1">Instagram handle</label>
                  <input
                    id="new-creator-handle"
                    type="text"
                    required
                    value={newHandle}
                    onChange={(e) => setNewHandle(e.target.value)}
                    placeholder="@rohan_films"
                    className="w-full px-2.5 py-1.5 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label htmlFor="new-creator-followers" className="block font-medium text-[#374151] mb-1">Current followers</label>
                  <input
                    id="new-creator-followers"
                    type="number"
                    min="0"
                    value={newFollowers}
                    onChange={(e) => setNewFollowers(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] font-mono tabular-nums focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="new-creator-name" className="block font-medium text-[#374151] mb-1">Display name</label>
                <input
                  id="new-creator-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Rohan Mehta"
                  className="w-full px-2.5 py-1.5 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
                />
              </div>
              <div>
                <label htmlFor="new-creator-niche" className="block font-medium text-[#374151] mb-1">Niche</label>
                <input
                  id="new-creator-niche"
                  type="text"
                  value={newNiche}
                  onChange={(e) => setNewNiche(e.target.value)}
                  placeholder="Late-night indie music & student life"
                  className="w-full px-2.5 py-1.5 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
                />
              </div>
              {createErr && <p className="text-sm font-medium text-[#B91C1C]" role="alert">Something went wrong: {createErr}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-3 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] hover:border-[#a8a69e]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-1.5 font-semibold bg-[#4F46E5] text-[#FFFFFF] border border-[#4F46E5] hover:bg-[#4338CA]"
                >
                  {creating ? 'Creating…' : 'Create workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
