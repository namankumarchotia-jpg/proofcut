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

type TabId = 'overview' | 'studio' | 'production' | 'voice' | 'runs' | 'setup' | 'brief';

const TABS: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'studio', label: 'Studio & Handover' },
  { id: 'production', label: 'Production & Queue' },
  { id: 'voice', label: 'Voice, Material & Inbox' },
  { id: 'runs', label: 'Runs & Results' },
  { id: 'setup', label: 'Setup & Health' },
  { id: 'brief', label: 'Brief, Mistakes & Answers' },
];

export default function App() {
  const [creators, setCreators] = useState<CreatorSummary[]>([]);
  const [activeCreatorId, setActiveCreatorId] = useState<string>('creator_workspace');
  const [workspace, setWorkspace] = useState<CreatorWorkspace | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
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

  return (
    <div className="min-h-screen bg-[#0a0a0b] text-[#f3f2ee]">
      {/* Top Dark Studio Header */}
      <header className="border-b border-[#26262e] bg-[#111114]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#f3f2ee]">
                AI NATIVE SOCIAL MEDIA AGENT TEAM
              </h1>
              <p className="text-sm text-[#a8a69e] font-mono">
                {workspace?.displayName ?? 'Independent Creator'} · {workspace?.handle ?? '@creator'} — views first, then earning
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Isolated creator workspace"
                value={activeCreatorId}
                onChange={(e) => {
                  setActiveCreatorId(e.target.value);
                  setFocusedRunId(undefined);
                }}
                className="px-2.5 py-1.5 text-xs font-mono border border-[#32323c] bg-[#0c0c0f] text-[#f3f2ee]"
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#32323c] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#d9a441]" /> New Creator
              </button>

              {workspace && (
                <button
                  type="button"
                  onClick={handleTogglePause}
                  disabled={pauseBusy}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    workspace.systemPaused
                      ? 'bg-[#d9a441] text-[#0a0a0b] border-[#d9a441] hover:bg-[#e5b354]'
                      : 'bg-[#16161b] text-[#f3f2ee] border-[#32323c] hover:border-[#d9a441]'
                  }`}
                >
                  {workspace.systemPaused ? (
                    <>
                      <PlayCircle className="w-3.5 h-3.5" /> Resume System
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-3.5 h-3.5" /> Pause Everything
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {workspace?.systemPaused && (
            <div role="alert" className="border border-[#d9a441] bg-[#17171c] px-3 py-2 text-xs font-mono font-semibold text-[#d9a441]">
              [SYSTEM PAUSED] All video generation, edits, and inbox drafting are frozen until you click &ldquo;Resume System&rdquo;.
            </div>
          )}

          {/* Clean Single-Row Navigation */}
          <nav aria-label="Primary navigation" className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[#222229] pt-3">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`pb-1.5 text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#d9a441] font-semibold text-[#d9a441]'
                      : 'border-transparent text-[#a8a69e] hover:text-[#f3f2ee]'
                  }`}
                >
                  {tab.label}
                  {tab.id === 'voice' && safetyAlerts > 0 ? ` (${safetyAlerts} safety)` : ''}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {loading ? (
          <p className="text-sm font-mono text-[#8f8d85] py-8">Loading local workspace...</p>
        ) : loadError || !workspace ? (
          <div role="alert" className="border border-[#3a3a45] bg-[#111114] p-5 space-y-2">
            <p className="text-sm font-semibold text-[#f3f2ee]">{loadError || 'Workspace unavailable'}</p>
            <button
              type="button"
              onClick={() => fetchWorkspace(activeCreatorId)}
              className="px-3 py-1.5 text-xs border border-[#d9a441] bg-[#16161b] text-[#d9a441] hover:bg-[#1e1e24]"
            >
              Retry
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
                onNavigate={(tab, runId) => {
                  if (runId) setFocusedRunId(runId);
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
      <footer className="border-t border-[#26262e] mt-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap justify-between gap-2 text-xs font-mono text-[#7b7972]">
          <span>Local-first workspace · data/creators/{workspace?.id ?? 'creator_workspace'}/workspace.json</span>
          <span>Human approval required · Auto-publish disabled · No voice cloning</span>
        </div>
      </footer>

      {/* New Isolated Creator Modal */}
      {showNewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create isolated creator workspace"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md border border-[#3a3a45] bg-[#111114] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#26262e] pb-2">
              <h2 className="text-sm font-semibold text-[#f3f2ee]">Create Isolated Creator Workspace</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                aria-label="Close"
                className="text-[#a8a69e] hover:text-[#f3f2ee]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCreator} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#d5d3cb] mb-1">Workspace Folder ID (lowercase)</label>
                <input
                  type="text"
                  required
                  value={newId}
                  onChange={(e) => setNewId(e.target.value)}
                  placeholder="e.g., rohan_films"
                  className="w-full px-2.5 py-1.5 border border-[#32323c] bg-[#0a0a0b] text-[#f3f2ee] font-mono focus:outline-none focus:border-[#d9a441]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-[#d5d3cb] mb-1">Instagram Handle</label>
                  <input
                    type="text"
                    required
                    value={newHandle}
                    onChange={(e) => setNewHandle(e.target.value)}
                    placeholder="@rohan_films"
                    className="w-full px-2.5 py-1.5 border border-[#32323c] bg-[#0a0a0b] text-[#f3f2ee] focus:outline-none focus:border-[#d9a441]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#d5d3cb] mb-1">Current Followers</label>
                  <input
                    type="number"
                    min="0"
                    value={newFollowers}
                    onChange={(e) => setNewFollowers(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-[#32323c] bg-[#0a0a0b] text-[#f3f2ee] font-mono tabular-nums focus:outline-none focus:border-[#d9a441]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-[#d5d3cb] mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Rohan Mehta"
                  className="w-full px-2.5 py-1.5 border border-[#32323c] bg-[#0a0a0b] text-[#f3f2ee] focus:outline-none focus:border-[#d9a441]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#d5d3cb] mb-1">Niche</label>
                <input
                  type="text"
                  value={newNiche}
                  onChange={(e) => setNewNiche(e.target.value)}
                  placeholder="Late-night indie music & student life"
                  className="w-full px-2.5 py-1.5 border border-[#32323c] bg-[#0a0a0b] text-[#f3f2ee] focus:outline-none focus:border-[#d9a441]"
                />
              </div>
              {createErr && <p className="font-mono text-[#d9a441]">[ERROR] {createErr}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-3 py-1.5 border border-[#32323c] bg-[#16161b] text-[#f3f2ee] hover:border-[#a8a69e]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-1.5 font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354]"
                >
                  {creating ? 'Creating...' : 'Create Workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
