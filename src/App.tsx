import { Suspense, lazy, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { BarChart3, Briefcase, Clapperboard, Home, Menu, Mic, PanelLeft, PauseCircle, PlayCircle, Plus, Settings, Sparkles, X } from 'lucide-react';
import type {
  CreatorSummary,
  CreatorWorkspace,
  GeminiKeySourcesStatus,
  SetupServiceCheck,
} from './types/studio';
// Firebase chat auth is heavy and not needed for first paint — load it
// after mount so the main chunk stays small.
import { OverviewView } from './components/OverviewView';
const StudioView = lazy(() => import('./components/StudioView').then((m) => ({ default: m.StudioView })));
const ProductionQueueView = lazy(() => import('./components/ProductionQueueView').then((m) => ({ default: m.ProductionQueueView })));
const VoiceMaterialInboxView = lazy(() => import('./components/VoiceMaterialInboxView').then((m) => ({ default: m.VoiceMaterialInboxView })));
const RunsResultsView = lazy(() => import('./components/RunsResultsView').then((m) => ({ default: m.RunsResultsView })));
const SetupHealthView = lazy(() => import('./components/SetupHealthView').then((m) => ({ default: m.SetupHealthView })));
const BriefMistakesView = lazy(() => import('./components/BriefMistakesView').then((m) => ({ default: m.BriefMistakesView })));
import { DesktopUpdateBanner } from './components/DesktopUpdateBanner';
const DemoModePanel = lazy(() => import('./components/DemoModePanel').then((m) => ({ default: m.DemoModePanel })));
import { CommandPalette, EvidenceBadge, ScreenSkeleton, ShortcutsOverlay } from './components/FigmaUi';
import { CutDivider } from './components/ProofSlate';
import { MODE_STORAGE_KEY, modePolicy, parseMode, type ProofCutMode } from './lib/personalMode';
import { ProofCutMark } from './components/ProofCutLogo';
import { StatePanel } from './components/StateLibrary';
import { MOBILE_MORE_TABS, MOBILE_TABS, SIDEBAR_STORAGE_KEY, isTypingTarget, parseSidebarCollapsed, shortcutAction } from './lib/uiV2';
import type { CommandItem } from './lib/figmaUi';

import {
  NAV_TABS,
  countDraftsWaiting,
  type ProductionSubTabId,
  type TabId,
} from './lib/uxNav';

const NAV_ICONS: Record<TabId, typeof Home> = {
  overview: Home, studio: Sparkles, production: Clapperboard, voice: Mic,
  runs: BarChart3, setup: Settings, brief: Briefcase,
};

const COMMAND_TARGETS: Record<string, { tab: TabId; subTab?: ProductionSubTabId }> = {
  'create-topic': { tab: 'studio' },
  'create-upload': { tab: 'production', subTab: 'upload' },
  'create-agency': { tab: 'production', subTab: 'agency' },
  'go-overview': { tab: 'overview' },
  'go-studio': { tab: 'studio' },
  'go-production': { tab: 'production' },
  'go-voice': { tab: 'voice' },
  'go-runs': { tab: 'runs' },
  'go-setup': { tab: 'setup' },
  'go-brief': { tab: 'brief' },
  'workspace-approval': { tab: 'production', subTab: 'upload' },
  'workspace-settings': { tab: 'setup' },
};

export default function App() {
  const [creators, setCreators] = useState<CreatorSummary[]>([]);
  const [activeCreatorId, setActiveCreatorId] = useState<string>('creator_workspace');
  const [workspace, setWorkspace] = useState<CreatorWorkspace | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [productionSubTab, setProductionSubTab] = useState<ProductionSubTabId>('upload');
  const [focusedRunId, setFocusedRunId] = useState<string | undefined>(undefined);
  // Home composer topic handed into Create; preserved + editable there.
  const [pendingCreateTopic, setPendingCreateTopic] = useState('');
  const [setupChecks, setSetupChecks] = useState<SetupServiceCheck[]>([]);
  const [setupCheckedAt, setSetupCheckedAt] = useState<string | null>(null);
  const [keySources, setKeySources] = useState<GeminiKeySourcesStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pauseBusy, setPauseBusy] = useState(false);
  const [chatUser, setChatUser] = useState<User | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const paletteOpenerRef = useRef<HTMLElement | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const shortcutsOpenerRef = useRef<HTMLElement | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [health, setHealth] = useState<string>('Checking system…');
  const [isOffline, setIsOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() => {
    try { return window.localStorage.getItem('proofcut.onboardingDismissed') === '1'; } catch { return false; }
  });
  useEffect(() => {
    const on = () => setIsOffline(false);
    const off = () => setIsOffline(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  const [mode, setMode] = useState<ProofCutMode>(() => {
    try { return parseMode(window.localStorage.getItem(MODE_STORAGE_KEY)); } catch { return 'agency'; }
  });
  const switchMode = useCallback((m: ProofCutMode) => {
    setMode(m);
    try { window.localStorage.setItem(MODE_STORAGE_KEY, m); } catch { /* private mode */ }
  }, []);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? parseSidebarCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)) : false,
  );
  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((v) => {
      try { window.localStorage.setItem(SIDEBAR_STORAGE_KEY, v ? '0' : '1'); } catch { /* private mode */ }
      return !v;
    });
  }, []);

  // New isolated creator dialog
  const [showNewModal, setShowNewModal] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const modalOpenerRef = useRef<HTMLElement | null>(null);
  const closeModal = useCallback(() => {
    setShowNewModal(false);
    modalOpenerRef.current?.focus();
  }, []);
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
    fetch('/api/health/live').then(async (r) => {
      const d = await r.json().catch(() => ({}));
      setHealth(r.ok && d.status === 'live' ? 'System live · auto-publish off · approval required in Agency mode' : 'System check unavailable');
    }).catch(() => setHealth('System check unavailable'));
    let unsub: (() => void) | undefined;
    let cancelled = false;
    import('./lib/googleChatAuth')
      .then((m) => { if (!cancelled) unsub = m.initChatAuth((user) => setChatUser(user)); })
      .catch(() => { /* chat auth is optional; the studio works without it */ });
    return () => { cancelled = true; unsub?.(); };
  }, [refreshCreators, fetchSetupStatus]);

  useEffect(() => {
    fetchWorkspace(activeCreatorId);
  }, [activeCreatorId, fetchWorkspace]);

  // Keyboard system (frame 31): Ctrl/⌘K palette anywhere; ? and [
  // single keys guarded so they never fire while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = shortcutAction({
        key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey,
        typing: isTypingTarget(document.activeElement as HTMLElement | null),
      });
      if (!action) return;
      e.preventDefault();
      if (action === 'palette') {
        paletteOpenerRef.current = document.activeElement as HTMLElement | null;
        setPaletteOpen((open) => !open);
      } else if (action === 'shortcuts') {
        shortcutsOpenerRef.current = document.activeElement as HTMLElement | null;
        setShortcutsOpen(true);
      } else {
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleSidebar]);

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
      closeModal();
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

  const commandItems: CommandItem[] = [
    { id: 'create-topic', group: 'Create', label: 'Create from a topic', hint: 'Type an idea, ProofCut drafts the reel', shortcut: 'C' },
    { id: 'create-upload', group: 'Create', label: 'Turn my video into a reel', hint: 'Upload up to 3 GB, get a checked draft', shortcut: 'U' },
    { id: 'create-agency', group: 'Create', label: 'Clip a client’s video', hint: 'Agency: authorised clients only', shortcut: 'A' },
    ...NAV_TABS.map((tab) => ({
      id: `go-${tab.id}`,
      group: 'Go to' as const,
      label: tab.label,
      hint: tab.subtitle,
    })),
    {
      id: 'workspace-approval',
      group: 'This workspace',
      label: draftsWaiting.total > 0 ? `Review ${draftsWaiting.total} draft(s) waiting` : 'Approval queue',
      hint: 'Checks, not a virality score — nothing posts for you',
      shortcut: 'R',
    },
    { id: 'workspace-settings', group: 'This workspace', label: 'Why this pacing? Check connections', hint: 'Provider health, limits and evidence labels', shortcut: 'S' },
  ];

  return (
    <div className="pc-bg flex min-h-screen flex-col text-[#171A2E] lg:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[60] focus:border focus:border-[#B92C14] focus:bg-[#FFFFFF] focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#B92C14]"
      >
        Skip to main content
      </a>
      {/* Left sidebar (top bar on phones) */}
      <header className={`shrink-0 pc-sidebar-bg border-b border-[#C6CCE4] motion-safe:transition-[width] motion-safe:duration-200 lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r ${sidebarCollapsed ? 'lg:w-16' : 'lg:w-60'}`}>
        <div className="space-y-4 px-4 py-4 sm:px-5 lg:flex lg:h-full lg:flex-col lg:overflow-y-auto">
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <ProofCutMark size={42} />
                  <h1 className={`text-xl font-bold tracking-tight text-[#171A2E] ${sidebarCollapsed ? 'lg:sr-only' : ''}`}>
                    Proof<span className="text-[#B92C14]">Cut</span>
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={toggleSidebar}
                  aria-expanded={!sidebarCollapsed}
                  aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                  title={`${sidebarCollapsed ? 'Expand' : 'Collapse'} sidebar  [`}
                  className="hidden min-h-11 min-w-11 items-center justify-center border border-[#8B93B8] bg-[#FFFFFF] text-[#454B66] hover:border-[#B92C14] lg:inline-flex"
                >
                  <PanelLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className={`text-sm text-[#454B66] ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                Drafts with receipts. {workspace?.displayName ?? 'Independent Creator'} · {workspace?.handle ?? '@creator'} — make a reel, approve it, post it yourself
              </p>
              <div className={`mt-2 flex flex-wrap items-center gap-1.5 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <EvidenceBadge badge={{ kind: 'pending', label: 'Auto-publish off' }} />
                <button
                  type="button"
                  onClick={(e) => { paletteOpenerRef.current = e.currentTarget; setPaletteOpen(true); }}
                  className="inline-flex min-h-11 items-center gap-2 border border-[#8B93B8] bg-[#E7EAF6] px-3 py-1.5 text-xs font-medium text-[#454B66] hover:border-[#B92C14] hover:text-[#171A2E]"
                >
                  What do you want to do?
                  <kbd className="border border-[#C6CCE4] bg-[#FFFFFF] px-1.5 py-0.5 text-[11px]">Ctrl K</kbd>
                </button>
              </div>
              <button type="button" onClick={(e) => { shortcutsOpenerRef.current = e.currentTarget; setShortcutsOpen(true); }} title="Keyboard shortcuts  ?" className="mt-2 hidden min-h-11 items-center gap-2 text-xs font-medium text-[#454B66] hover:text-[#171A2E] lg:inline-flex">
                  Keyboard shortcuts <kbd className="border border-[#C6CCE4] bg-[#E7EAF6] px-1.5 py-0.5 text-[11px]">?</kbd>
                </button>
              <DesktopUpdateBanner />
            </div>

            <div className={`flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <select
                aria-label="Creator workspace"
                value={activeCreatorId}
                onChange={(e) => {
                  setActiveCreatorId(e.target.value);
                  setFocusedRunId(undefined);
                }}
                className="min-h-11 w-full px-2.5 py-1.5 text-sm border border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E]"
              >
                {creators.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.displayName} ({c.handle}) · {c.followers} followers{c.systemPaused ? ' [PAUSED]' : ''}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={(e) => { modalOpenerRef.current = e.currentTarget; setShowNewModal(true); }}
                className="inline-flex min-h-11 items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#B92C14]" /> Add creator
              </button>

              {workspace && (
                <button
                  type="button"
                  onClick={handleTogglePause}
                  disabled={pauseBusy}
                  className={`inline-flex min-h-11 items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    workspace.systemPaused
                      ? 'bg-[#B92C14] text-[#FFFFFF] border-[#B92C14] hover:bg-[#8F210E]'
                      : 'bg-[#DDE2F2] text-[#171A2E] border-[#8B93B8] hover:border-[#B92C14]'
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
            <div role="alert" className="border border-[#B92C14] bg-[#FDECE6] px-3 py-2 text-xs font-mono font-semibold text-[#B92C14]">
              Paused: nothing new will be generated or drafted until you click Resume.
            </div>
          )}

          {/* Plain-language navigation: label + what it does + approval badge */}
          <nav aria-label="Primary navigation" className="hidden gap-1 border-t border-[#C6CCE4] pt-3 pb-1 lg:flex lg:flex-col lg:border-t-0 lg:pt-0">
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
                  title={`${tab.label} — ${tab.subtitle}`}
                  onClick={() => { setShowDemo(false); setActiveTab(tab.id); }}
                  className={`relative min-h-11 shrink-0 border px-3 py-2 text-left transition-colors ${sidebarCollapsed ? 'lg:px-0 lg:text-center' : ''} ${
                    active
                      ? 'slate-active border-[#E8A58F] bg-[#FDECE6] font-semibold text-[#8F210E]'
                      : 'border-transparent text-[#454B66] hover:bg-[#E7EAF6] hover:text-[#171A2E]'
                  }`}
                >
                  {(() => { const Icon = NAV_ICONS[tab.id]; return <Icon className={`h-4 w-4 ${sidebarCollapsed ? 'mx-auto' : 'mb-0.5'}`} aria-hidden="true" />; })()}
                  <span className={`block whitespace-nowrap text-[13px] ${active ? 'font-semibold' : ''} ${sidebarCollapsed ? 'lg:sr-only' : ''}`}>
                    {tab.label}
                    {badge > 0 && (
                      <span className={`ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[#B92C14] px-1 text-[11px] font-bold text-[#FFFFFF] ${sidebarCollapsed ? 'lg:absolute lg:right-1 lg:top-1 lg:ml-0' : ''}`}>
                        {badge}
                        <span className="sr-only">
                          {tab.id === 'voice' ? ' safety alerts' : ' drafts waiting for approval'}
                        </span>
                      </span>
                    )}
                  </span>
                  <span className={`hidden text-[11px] leading-snug text-[#4E5570] ${sidebarCollapsed ? '' : 'lg:block'}`}>
                    {tab.subtitle}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              aria-current={showDemo ? 'page' : undefined}
              onClick={() => setShowDemo(true)}
              className={`min-h-11 shrink-0 border px-3 py-2 text-left transition-colors ${
                showDemo
                  ? 'slate-active border-[#E8A58F] bg-[#FDECE6] font-semibold text-[#8F210E]'
                  : 'border-transparent text-[#454B66] hover:bg-[#E7EAF6] hover:text-[#171A2E]'
              }`}
            >
              <span className={`block whitespace-nowrap text-[13px] ${showDemo ? 'font-semibold' : ''} ${sidebarCollapsed ? 'lg:sr-only' : ''}`}>See the demo</span>
              <span className="hidden text-[11px] leading-snug text-[#4E5570] lg:block">
                Recorded samples — no keys, nothing saved
              </span>
            </button>
          </nav>
        </div>
      </header>

      <div className="min-w-0 flex-1">
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl px-4 py-6 pb-28 sm:px-6 lg:pb-6">
        <section aria-label="Mode" className={`mb-4 flex flex-wrap items-center gap-3 border px-3 py-2 ${mode === 'personal' ? 'border-[#FFC24B] bg-[#FFC24B] text-[#171A2E]' : 'border-[#C6CCE4] bg-[#FFFFFF]'}`}>
          <span className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#171A2E]">{modePolicy(mode).label}</span>
          <span className="min-w-0 flex-1 text-xs text-[#454B66]">{modePolicy(mode).banner}</span>
          <label className="flex items-center gap-2 text-xs font-medium text-[#171A2E]">
            Settings: mode
            <select aria-label="ProofCut mode" value={mode} onChange={(e) => switchMode(parseMode(e.target.value))}
              className="min-h-11 border border-[#8B93B8] bg-[#FFFFFF] px-2 py-1">
              <option value="personal">Personal</option>
              <option value="agency">Agency / Commercial</option>
            </select>
          </label>
        </section>
        {showDemo ? (
          <section aria-label="Demo" className="space-y-4">
            <div>
              <h2 className="text-xl font-semibold text-[#171A2E]">Demo — recorded samples</h2>
              <p className="text-sm text-[#454B66]">
                See a finished reel, a blocked draft and the approval gate without any AI keys.
                Nothing here is generated live, saved, or posted.
              </p>
            </div>
            <Suspense fallback={<ScreenSkeleton label="Loading the demo…" />}><DemoModePanel defaultOpen /></Suspense>
            <button
              type="button"
              onClick={() => setShowDemo(false)}
              className="min-h-11 border border-[#8B93B8] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#171A2E] hover:border-[#B92C14]"
            >
              Back to {NAV_TABS.find((t) => t.id === activeTab)?.label ?? 'Home'}
            </button>
          </section>
        ) : isOffline && !workspace ? (
          <StatePanel kind="offline" actionLabel="Retry" onAction={() => fetchWorkspace(activeCreatorId)} />
        ) : loading ? (
          <ScreenSkeleton label="Loading your workspace…" />
        ) : loadError || !workspace ? (
          <StatePanel kind="error" detail={loadError ?? undefined} actionLabel="Try again" onAction={() => fetchWorkspace(activeCreatorId)} />
        ) : (
          <Suspense fallback={<ScreenSkeleton label="Loading this screen…" />}>
            {activeTab === 'overview' && workspace.reelRuns.length === 0 && !onboardingDismissed && (
              <section aria-label="Getting started" className="mb-6 border border-[#E8A58F] bg-[#FDECE6] p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-[#171A2E]">Getting started</h2>
                  <button type="button" className="min-h-11 px-2 text-sm font-medium text-[#B92C14] hover:underline"
                    onClick={() => { setOnboardingDismissed(true); try { window.localStorage.setItem('proofcut.onboardingDismissed', '1'); } catch { /* private mode */ } }}>
                    Dismiss
                  </button>
                </div>
                <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-[#2B3049]">
                  <li>Check connections in <button type="button" className="min-h-11 font-semibold text-[#B92C14] hover:underline" onClick={() => setActiveTab('setup')}>Settings</button> — free providers first, no card needed.</li>
                  <li>Create a draft from a topic, your video, or a client video. It waits for your approval.</li>
                  <li>Edit it in the timeline editor, fix any flagged checks, approve, export, and post it yourself. Auto-publish is off.</li>
                </ol>
              </section>
            )}
            {activeTab === 'overview' && (
              <OverviewView
                mode={mode}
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
                onOpenCreateWithTopic={(topic) => {
                  setPendingCreateTopic(topic);
                  setShowDemo(false);
                  setActiveTab('studio');
                }}
              />
            )}
            {activeTab === 'studio' && (
              <StudioView
                mode={mode}
                key={workspace.id}
                workspace={workspace}
                initialRunId={focusedRunId}
                initialTopic={pendingCreateTopic}
                onTopicChange={setPendingCreateTopic}
                onOpenLatestDraft={(draft) => {
                  if (draft.target.runId) setFocusedRunId(draft.target.runId);
                  if (draft.target.subTab) setProductionSubTab(draft.target.subTab);
                  setActiveTab(draft.target.tab);
                }}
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
                mode={mode}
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
          </Suspense>
        )}
        <p aria-live="polite" className="mt-6 border border-[#C6CCE4] bg-[#FFFFFF] px-3 py-2 text-xs text-[#454B66]">{health}</p>
      </main>

      {/* Plain Dark Footer */}
      <footer className="mt-10">
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6"><CutDivider label="Proof / Cut" /></div>
        <div className="font-evidence mx-auto flex w-full max-w-5xl flex-wrap justify-between gap-2 px-4 py-4 text-[11px] uppercase tracking-[0.1em] text-[#4E5570] sm:px-6">
          <span>Your work is saved in this workspace</span>
          <span>You approve every reel · Nothing posts automatically · No voice cloning</span>
        </div>
      </footer>
      </div>

      {/* Mobile bottom bar (frames 34-37): Home/Create/Drafts/More */}
      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#C6CCE4] bg-[#FFFFFF] pb-[env(safe-area-inset-bottom)] lg:hidden">
        {moreOpen && (
          <div className="grid grid-cols-2 gap-1 border-b border-[#C6CCE4] p-2">
            {MOBILE_MORE_TABS.map((id) => {
              const tab = NAV_TABS.find((t) => t.id === id)!;
              return (
                <button key={id} type="button" aria-current={activeTab === id ? 'page' : undefined}
                  onClick={() => { setShowDemo(false); setActiveTab(id); setMoreOpen(false); }}
                  className={`min-h-11 border px-3 py-2 text-left text-sm ${activeTab === id ? 'border-[#E8A58F] bg-[#FDECE6] font-semibold text-[#B92C14]' : 'border-transparent text-[#2B3049]'}`}>
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
        <div className="grid grid-cols-4">
          {MOBILE_TABS.map((tab) => {
            const isMore = tab.id === 'more';
            const active = isMore ? moreOpen || MOBILE_MORE_TABS.includes(activeTab) : activeTab === tab.id && !showDemo;
            const Icon = isMore ? Menu : NAV_ICONS[tab.id as TabId];
            return (
              <button key={tab.id} type="button" aria-current={active ? 'page' : undefined} aria-expanded={isMore ? moreOpen : undefined}
                aria-label={tab.id === 'production' && draftsWaiting.total > 0 ? `Drafts, ${draftsWaiting.total} waiting for approval` : tab.label}
                onClick={() => { if (isMore) setMoreOpen((v) => !v); else { setShowDemo(false); setMoreOpen(false); setActiveTab(tab.id as TabId); } }}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${active ? 'slate-active-mobile font-semibold text-[#8F210E]' : 'text-[#454B66]'}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
                {tab.label}
                {tab.id === 'production' && draftsWaiting.total > 0 && (
                  <span className="absolute right-[calc(50%-22px)] top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-[#B92C14] px-1 text-[11px] font-bold text-[#FFFFFF]">{draftsWaiting.total}</span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <ShortcutsOverlay open={shortcutsOpen} onClose={() => { setShortcutsOpen(false); shortcutsOpenerRef.current?.focus(); }} />
      <CommandPalette
        open={paletteOpen}
        items={commandItems}
        onClose={() => { setPaletteOpen(false); paletteOpenerRef.current?.focus(); }}
        onRun={(item) => {
          setPaletteOpen(false);
          setShowDemo(false);
          const target = COMMAND_TARGETS[item.id];
          if (target) {
            if (target.subTab) setProductionSubTab(target.subTab);
            setActiveTab(target.tab);
          }
          paletteOpenerRef.current?.focus();
        }}
      />

      {/* New creator dialog */}
      {showNewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-creator-title"
          ref={modalRef}
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeModal();
            if (e.key === 'Tab' && modalRef.current) {
              const focusables = modalRef.current.querySelectorAll<HTMLElement>(
                'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
              );
              if (focusables.length === 0) return;
              const first = focusables[0];
              const last = focusables[focusables.length - 1];
              if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
              } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
              }
            }
          }}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md border border-[#8B93B8] bg-[#FFFFFF] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#C6CCE4] pb-2">
              <h2 id="new-creator-title" className="text-base font-semibold text-[#171A2E]">Add a creator</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                aria-label="Close add a creator"
                className="inline-flex min-h-11 min-w-11 items-center justify-center text-[#454B66] hover:text-[#171A2E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCreator} className="space-y-3 text-xs">
              <div>
                <label htmlFor="new-creator-id" className="block font-medium text-[#2B3049] mb-1">Workspace ID (lowercase, no spaces)</label>
                <input
                  id="new-creator-id"
                  autoFocus
                  type="text"
                  required
                  value={newId}
                  onChange={(e) => setNewId(e.target.value)}
                  placeholder="e.g., rohan_films"
                  className="min-h-11 w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono focus:outline-none focus:border-[#B92C14] focus:ring-2 focus:ring-[#E8A58F]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="new-creator-handle" className="block font-medium text-[#2B3049] mb-1">Instagram handle</label>
                  <input
                    id="new-creator-handle"
                    type="text"
                    required
                    value={newHandle}
                    onChange={(e) => setNewHandle(e.target.value)}
                    placeholder="@rohan_films"
                    className="min-h-11 w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14] focus:ring-2 focus:ring-[#E8A58F]"
                  />
                </div>
                <div>
                  <label htmlFor="new-creator-followers" className="block font-medium text-[#2B3049] mb-1">Current followers</label>
                  <input
                    id="new-creator-followers"
                    type="number"
                    min="0"
                    value={newFollowers}
                    onChange={(e) => setNewFollowers(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono tabular-nums focus:outline-none focus:border-[#B92C14]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="new-creator-name" className="block font-medium text-[#2B3049] mb-1">Display name</label>
                <input
                  id="new-creator-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Rohan Mehta"
                  className="min-h-11 w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14] focus:ring-2 focus:ring-[#E8A58F]"
                />
              </div>
              <div>
                <label htmlFor="new-creator-niche" className="block font-medium text-[#2B3049] mb-1">Niche</label>
                <input
                  id="new-creator-niche"
                  type="text"
                  value={newNiche}
                  onChange={(e) => setNewNiche(e.target.value)}
                  placeholder="Late-night indie music & student life"
                  className="min-h-11 w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14] focus:ring-2 focus:ring-[#E8A58F]"
                />
              </div>
              {createErr && <p className="text-sm font-medium text-[#991B1B]" role="alert">Something went wrong: {createErr}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="min-h-11 px-3 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="cut-corner min-h-11 px-4 py-1.5 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E]"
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
