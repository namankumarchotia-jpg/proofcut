import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ExternalLink,
  Inbox,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { CreatorWorkspace } from '../types/studio';
import {
  CHAT_CONSOLE_CONFIG_URL,
  CHAT_PROJECT_ID,
  GoogleChatApiError,
  createChatSpace,
  deleteChatMessage,
  hasInMemoryChatToken,
  listChatSpaces,
  listSpaceMessages,
  logoutGoogleChat,
  sendChatMessage,
  signInWithGoogleChat,
} from '../lib/googleChatAuth';
import {
  formatReelHandoverForChat,
  type GoogleChatMessage,
  type GoogleChatSpace,
  type ParsedChatError,
} from '../lib/googleChatHelpers';

interface GoogleChatPanelProps {
  workspace: CreatorWorkspace;
  chatUser: User | null;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
  onOpenInbox: () => void;
}

type PendingChatMutation =
  | {
      kind: 'send_message';
      spaceName: string;
      spaceLabel: string;
      text: string;
    }
  | {
      kind: 'create_space';
      displayName: string;
    }
  | {
      kind: 'delete_message';
      messageName: string;
      spaceLabel: string;
      textPreview: string;
    };

function GoogleLogoSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function formatSpaceLabel(space: GoogleChatSpace): string {
  return space.displayName || space.name;
}

function formatTimestamp(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export function GoogleChatPanel({
  workspace,
  chatUser,
  onWorkspaceUpdated,
  onOpenInbox,
}: GoogleChatPanelProps) {
  const [authBusy, setAuthBusy] = useState(false);
  const [tokenActive, setTokenActive] = useState<boolean>(hasInMemoryChatToken());
  const [spaces, setSpaces] = useState<GoogleChatSpace[]>([]);
  const [selectedSpaceName, setSelectedSpaceName] = useState<string>('');
  const [messages, setMessages] = useState<GoogleChatMessage[]>([]);
  const [loadingSpaces, setLoadingSpaces] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [apiError, setApiError] = useState<ParsedChatError | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Composer & Create Space form state
  const [composerText, setComposerText] = useState('');
  const [selectedRunIdForDigest, setSelectedRunIdForDigest] = useState('');
  const [newSpaceName, setNewSpaceName] = useState('');
  const [showNewSpaceRow, setShowNewSpaceRow] = useState(false);

  // Mandatory confirmation dialog for every mutating/destructive Chat API call
  const [pendingMutation, setPendingMutation] = useState<PendingChatMutation | null>(null);
  const [executingMutation, setExecutingMutation] = useState(false);
  const [importingMessageName, setImportingMessageName] = useState<string | null>(null);

  const selectedSpace = spaces.find((s) => s.name === selectedSpaceName) ?? null;

  const handleError = useCallback((err: unknown) => {
    setTokenActive(hasInMemoryChatToken());
    if (err instanceof GoogleChatApiError) {
      setApiError(err.parsed);
      setGeneralError(null);
    } else if (err instanceof Error) {
      setApiError(null);
      setGeneralError(err.message);
    } else {
      setApiError(null);
      setGeneralError('Unexpected Google Chat error.');
    }
  }, []);

  const loadSpaces = useCallback(async () => {
    setLoadingSpaces(true);
    setApiError(null);
    setGeneralError(null);
    try {
      const list = await listChatSpaces();
      setTokenActive(hasInMemoryChatToken());
      setSpaces(list);
      if (list.length > 0 && !list.some((s) => s.name === selectedSpaceName)) {
        setSelectedSpaceName(list[0].name);
      }
      setStatusNotice(`Loaded ${list.length} Google Chat space(s).`);
    } catch (err) {
      handleError(err);
    } finally {
      setLoadingSpaces(false);
    }
  }, [handleError, selectedSpaceName]);

  const loadMessages = useCallback(
    async (spaceName: string) => {
      if (!spaceName) return;
      setLoadingMessages(true);
      setApiError(null);
      setGeneralError(null);
      try {
        const list = await listSpaceMessages(spaceName);
        setTokenActive(hasInMemoryChatToken());
        setMessages(list);
      } catch (err) {
        handleError(err);
      } finally {
        setLoadingMessages(false);
      }
    },
    [handleError]
  );

  useEffect(() => {
    setTokenActive(hasInMemoryChatToken());
    if (!chatUser) {
      setSpaces([]);
      setSelectedSpaceName('');
      setMessages([]);
      setApiError(null);
      setStatusNotice(null);
    }
  }, [chatUser]);

  useEffect(() => {
    if (chatUser && tokenActive && selectedSpaceName) {
      void loadMessages(selectedSpaceName);
    }
  }, [chatUser, tokenActive, selectedSpaceName, loadMessages]);

  async function handleSignIn() {
    setAuthBusy(true);
    setApiError(null);
    setGeneralError(null);
    setStatusNotice(null);
    try {
      await signInWithGoogleChat();
      setTokenActive(true);
      await loadSpaces();
    } catch (err) {
      handleError(err);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    setAuthBusy(true);
    setApiError(null);
    setGeneralError(null);
    try {
      await logoutGoogleChat();
      setTokenActive(false);
      setSpaces([]);
      setSelectedSpaceName('');
      setMessages([]);
      setStatusNotice('Signed out of Google Chat. In-memory access token cleared.');
    } catch (err) {
      handleError(err);
    } finally {
      setAuthBusy(false);
    }
  }

  function handleAttachReelDigest() {
    const run =
      workspace.reelRuns.find((r) => r.id === selectedRunIdForDigest) ?? workspace.reelRuns[0];
    if (!run) return;
    setComposerText(formatReelHandoverForChat(workspace.handle, run));
  }

  function requestSendMessage() {
    if (!selectedSpace || !composerText.trim()) return;
    setPendingMutation({
      kind: 'send_message',
      spaceName: selectedSpace.name,
      spaceLabel: formatSpaceLabel(selectedSpace),
      text: composerText.trim(),
    });
  }

  function requestCreateSpace() {
    if (!newSpaceName.trim()) return;
    setPendingMutation({
      kind: 'create_space',
      displayName: newSpaceName.trim(),
    });
  }

  function requestDeleteMessage(msg: GoogleChatMessage) {
    if (!selectedSpace) return;
    setPendingMutation({
      kind: 'delete_message',
      messageName: msg.name,
      spaceLabel: formatSpaceLabel(selectedSpace),
      textPreview: (msg.text || '(No text content)').slice(0, 240),
    });
  }

  async function handleConfirmMutation() {
    if (!pendingMutation) return;
    setExecutingMutation(true);
    setApiError(null);
    setGeneralError(null);
    try {
      if (pendingMutation.kind === 'send_message') {
        await sendChatMessage(pendingMutation.spaceName, pendingMutation.text);
        setComposerText('');
        setStatusNotice(`Sent message to ${pendingMutation.spaceLabel}.`);
        await loadMessages(pendingMutation.spaceName);
      } else if (pendingMutation.kind === 'create_space') {
        const created = await createChatSpace(pendingMutation.displayName);
        setNewSpaceName('');
        setShowNewSpaceRow(false);
        setStatusNotice(`Created Google Chat space "${created.displayName || created.name}".`);
        await loadSpaces();
        if (created.name) {
          setSelectedSpaceName(created.name);
        }
      } else if (pendingMutation.kind === 'delete_message') {
        await deleteChatMessage(pendingMutation.messageName);
        setStatusNotice(`Deleted message from ${pendingMutation.spaceLabel}.`);
        if (selectedSpaceName) {
          await loadMessages(selectedSpaceName);
        }
      }
      setPendingMutation(null);
    } catch (err) {
      setPendingMutation(null);
      handleError(err);
    } finally {
      setExecutingMutation(false);
    }
  }

  async function handleImportToLocalInbox(msg: GoogleChatMessage) {
    if (!msg.text?.trim()) return;
    setImportingMessageName(msg.name);
    setGeneralError(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/inbox`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderHandle: msg.sender?.displayName || msg.sender?.name || 'google_chat_user',
          channel: 'dm',
          text: `[Google Chat · ${selectedSpace ? formatSpaceLabel(selectedSpace) : 'Space'}] ${msg.text}`,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not import message to local Inbox.');
      }
      onWorkspaceUpdated(data.workspace);
      setStatusNotice(
        'Imported Google Chat message into local Voice & Inbox triage (safety & brand rules applied).'
      );
    } catch (err) {
      setGeneralError(err instanceof Error ? err.message : 'Failed to import to Inbox.');
    } finally {
      setImportingMessageName(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Optional Integration Disclosure */}
      <section className="border border-[#26262e] bg-[#111114] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[#f3f2ee]">
                Optional Integration: Google Chat (Workspace Team Review)
              </h2>
              <span className="text-xs font-mono font-semibold text-[#a8a69e]">
                [OPTIONAL]
              </span>
            </div>
            <p className="text-sm text-[#b5b3aa]">
              <strong className="text-[#f3f2ee]">Requires a Business or Enterprise Google Workspace account</strong> (does not work on consumer{' '}
              <code className="font-mono text-[#f3f2ee]">@gmail.com</code> accounts) and is <strong className="text-[#f3f2ee]">not needed for any core feature</strong> — Setup, Reel generation, Stranger Critique, Manual Handover, and Inbox Triage all work fully without it.
            </p>
            <p className="text-xs text-[#8f8d85]">
              If your team uses Google Workspace, you can optionally connect below to share Reel approval digests to Chat spaces and import team replies into local Inbox triage. Every send, space creation, or delete requires explicit confirmation.
            </p>
          </div>

          {!chatUser ? (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={authBusy}
              className="inline-flex items-center justify-center gap-2.5 px-4 py-2 text-sm font-medium bg-[#16161b] text-[#f3f2ee] border border-[#343440] hover:border-[#d9a441] disabled:opacity-50 shrink-0 cursor-pointer"
            >
              {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleLogoSvg />}
              <span>{authBusy ? 'Signing in...' : 'Connect Google Workspace Chat'}</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!tokenActive && (
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={authBusy}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354]"
                >
                  {authBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  Reconnect Chat Token
                </button>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>

        {/* Account Status Strip */}
        <div className="border-t border-[#26262e] pt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#a8a69e]">
          <span>
            Status:{' '}
            <strong className={!chatUser ? 'text-[#8f8d85]' : tokenActive ? 'text-[#d9a441]' : 'text-[#f3f2ee]'}>
              {!chatUser
                ? '[Optional / Not connected]'
                : tokenActive
                ? `[Optional · Connected: ${chatUser.email ?? chatUser.displayName ?? 'Google Workspace user'} · In-memory token active]`
                : `[Optional · Signed in: ${chatUser.email ?? 'Google user'} · Click Reconnect Chat Token after page reload]`}
            </strong>
          </span>
          <span>OAuth project: {CHAT_PROJECT_ID} · Token storage: memory only</span>
        </div>

        {/* Collapsible Workspace Admin Setup Notes (only relevant if opting in) */}
        <details className="border border-[#26262e] bg-[#0e0e12] p-3 text-xs text-[#e2e0d8]">
          <summary className="cursor-pointer font-medium text-[#f3f2ee]">
            Optional Workspace setup notes (Business/Enterprise accounts only)
          </summary>
          <ol className="list-decimal pl-4 pt-2 space-y-1 text-[#a8a69e]">
            <li>
              <strong className="text-[#f3f2ee]">Business or Enterprise Google Workspace account required:</strong> Google Chat API user authentication does not support consumer <code className="font-mono text-[#f3f2ee]">@gmail.com</code> accounts.
            </li>
            <li>
              <strong className="text-[#f3f2ee]">One-time Google Cloud Console Chat App setup:</strong> Configure Application Info (App name, Avatar URL, Description) under <strong className="text-[#f3f2ee]">Google Chat API &gt; Configuration</strong> for project <code className="font-mono text-[#f3f2ee]">{CHAT_PROJECT_ID}</code>:{' '}
              <a
                href={CHAT_CONSOLE_CONFIG_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline font-medium text-[#d9a441] hover:text-[#e5b354]"
              >
                Open Google Chat API Configuration
                <ExternalLink className="w-3 h-3" />
              </a>
            </li>
          </ol>
        </details>
      </section>

      {/* Actionable API Error Banner (especially HTTP 404 Chat App Not Configured) */}
      {apiError && (
        <div role="alert" className="border border-[#d9a441] bg-[#16161b] p-4 space-y-2 text-xs">
          <p className="font-mono font-semibold text-[#d9a441]">
            [GOOGLE CHAT API ERROR · HTTP {apiError.status}]
          </p>
          <p className="text-[#f3f2ee] leading-relaxed">{apiError.message}</p>

          {apiError.isChatAppNotConfigured && apiError.consoleConfigUrl && (
            <div className="border border-[#26262e] bg-[#0e0e12] p-3 space-y-1.5">
              <p className="font-semibold text-[#f3f2ee]">
                One-time Cloud Console step required (not an app bug):
              </p>
              <p className="text-[#b5b3aa]">
                Google requires setting an App name, Avatar URL, and Description on the Google Chat API Configuration page before any space or message call succeeds.
              </p>
              <a
                href={apiError.consoleConfigUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354]"
              >
                Configure Chat App in Google Cloud Console
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {apiError.isWorkspaceAccountRequired && (
            <p className="font-mono text-[#a8a69e]">
              Note: Consumer @gmail.com accounts cannot call chat.googleapis.com. Sign out and sign in with a Business or Enterprise Google Workspace account.
            </p>
          )}

          {apiError.isAuthExpired && (
            <button
              type="button"
              onClick={handleSignIn}
              className="px-3 py-1.5 font-semibold border border-[#d9a441] bg-[#16161b] text-[#d9a441] hover:bg-[#d9a441] hover:text-[#0a0a0b]"
            >
              Re-authenticate with Google
            </button>
          )}
        </div>
      )}

      {generalError && (
        <div role="alert" className="border border-[#d9a441] bg-[#16161b] p-3 text-xs font-mono text-[#f3f2ee]">
          [ERROR] {generalError}
        </div>
      )}

      {statusNotice && (
        <div className="border border-[#26262e] bg-[#16161b] px-3 py-2 text-xs font-mono text-[#f3f2ee] flex items-center justify-between gap-2">
          <span>{statusNotice}</span>
          {statusNotice.includes('Inbox') && (
            <button
              type="button"
              onClick={onOpenInbox}
              className="underline font-semibold text-[#d9a441] hover:text-[#e5b354]"
            >
              Open Inbox Triage
            </button>
          )}
        </div>
      )}

      {/* Interactive Workspace: Spaces + Messages + Reel Handover Composer */}
      {chatUser && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Spaces */}
          <section className="lg:col-span-4 border border-[#26262e] bg-[#111114] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#26262e] pb-2">
              <h3 className="text-sm font-semibold text-[#f3f2ee]">Spaces</h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowNewSpaceRow((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441]"
                >
                  <Plus className="w-3 h-3" /> New
                </button>
                <button
                  type="button"
                  onClick={loadSpaces}
                  disabled={loadingSpaces}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441] disabled:opacity-40"
                >
                  {loadingSpaces ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  Refresh
                </button>
              </div>
            </div>

            {showNewSpaceRow && (
              <div className="border border-[#26262e] bg-[#0e0e12] p-2.5 space-y-2 text-xs">
                <label htmlFor="new-chat-space" className="block font-medium text-[#f3f2ee]">
                  New Space Display Name
                </label>
                <input
                  id="new-chat-space"
                  type="text"
                  value={newSpaceName}
                  onChange={(e) => setNewSpaceName(e.target.value)}
                  placeholder="e.g., dead_deeds Reel Approvals"
                  className="w-full px-2.5 py-1.5 border border-[#2e2e38] bg-[#16161b] text-[#f3f2ee] placeholder:text-[#6f6d66] focus:outline-none focus:border-[#d9a441]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewSpaceRow(false)}
                    className="px-2.5 py-1 border border-[#343440] bg-[#16161b] text-[#f3f2ee]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={requestCreateSpace}
                    disabled={!newSpaceName.trim()}
                    className="px-3 py-1 font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] disabled:opacity-40"
                  >
                    Review & Create
                  </button>
                </div>
              </div>
            )}

            {loadingSpaces ? (
              <p className="text-xs font-mono text-[#8f8d85] py-4">Loading spaces...</p>
            ) : spaces.length === 0 ? (
              <p className="text-xs text-[#a8a69e] py-2 leading-relaxed">
                No spaces loaded yet. Click <strong className="text-[#f3f2ee]">Refresh</strong> above after signing in with a Google Workspace account and configuring your Chat app in Cloud Console.
              </p>
            ) : (
              <ul className="divide-y divide-[#26262e] border border-[#26262e]">
                {spaces.map((space) => {
                  const active = space.name === selectedSpaceName;
                  return (
                    <li key={space.name}>
                      <button
                        type="button"
                        onClick={() => setSelectedSpaceName(space.name)}
                        className={`w-full text-left px-3 py-2.5 text-xs transition-colors ${
                          active
                            ? 'bg-[#d9a441] text-[#0a0a0b]'
                            : 'bg-[#0e0e12] text-[#f3f2ee] hover:bg-[#16161b]'
                        }`}
                      >
                        <div className="font-semibold truncate">{formatSpaceLabel(space)}</div>
                        <div
                          className={`font-mono text-[11px] truncate ${
                            active ? 'text-[#0a0a0b]/80' : 'text-[#8f8d85]'
                          }`}
                        >
                          {space.spaceType ?? 'SPACE'} · {space.name}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Right Column: Messages + Handover Composer */}
          <section className="lg:col-span-8 border border-[#26262e] bg-[#111114] p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-[#26262e] pb-2">
              <div>
                <h3 className="text-sm font-semibold text-[#f3f2ee]">
                  {selectedSpace ? formatSpaceLabel(selectedSpace) : 'Select a Space'}
                </h3>
                {selectedSpace && (
                  <p className="text-[11px] font-mono text-[#8f8d85]">{selectedSpace.name}</p>
                )}
              </div>
              {selectedSpace && (
                <button
                  type="button"
                  onClick={() => loadMessages(selectedSpace.name)}
                  disabled={loadingMessages}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441] disabled:opacity-40"
                >
                  {loadingMessages ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  Reload Messages
                </button>
              )}
            </div>

            {/* Composer: Pre-fill Reel Handover or Write Custom Note */}
            <div className="border border-[#26262e] bg-[#0e0e12] p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                <div className="flex-1">
                  <label htmlFor="chat-digest-run" className="block text-xs font-medium text-[#f3f2ee] mb-1">
                    Pre-fill Reel Review Digest from {workspace.handle}
                  </label>
                  <select
                    id="chat-digest-run"
                    value={selectedRunIdForDigest}
                    onChange={(e) => setSelectedRunIdForDigest(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-[#2e2e38] bg-[#16161b] text-[#f3f2ee] focus:outline-none focus:border-[#d9a441]"
                  >
                    {workspace.reelRuns.length === 0 ? (
                      <option value="">No runs available yet</option>
                    ) : (
                      workspace.reelRuns.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title} ({r.critique?.verdict ?? 'N/A'})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleAttachReelDigest}
                  disabled={workspace.reelRuns.length === 0}
                  className="px-3 py-1.5 text-xs font-medium border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441] disabled:opacity-40 shrink-0"
                >
                  Insert Reel Digest
                </button>
              </div>

              <div>
                <label htmlFor="chat-composer" className="block text-xs font-medium text-[#f3f2ee] mb-1">
                  Message to send {selectedSpace ? `to "${formatSpaceLabel(selectedSpace)}"` : '(select a space first)'}
                </label>
                <textarea
                  id="chat-composer"
                  rows={4}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  placeholder="Write a team approval note or click Insert Reel Digest above..."
                  className="w-full px-3 py-2 text-xs font-mono border border-[#2e2e38] bg-[#16161b] text-[#f3f2ee] placeholder:text-[#6f6d66] focus:outline-none focus:border-[#d9a441]"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-[#8f8d85]">
                  Confirmation dialog required before sending.
                </span>
                <button
                  type="button"
                  onClick={requestSendMessage}
                  disabled={!selectedSpace || !composerText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" />
                  Review & Send
                </button>
              </div>
            </div>

            {/* Recent Messages List */}
            <div className="space-y-2">
              <p className="text-xs font-mono uppercase tracking-wider text-[#8f8d85]">
                Recent Messages ({messages.length})
              </p>
              {!selectedSpace ? (
                <p className="text-xs text-[#8f8d85] py-4">Select a space on the left to inspect messages.</p>
              ) : loadingMessages ? (
                <p className="text-xs font-mono text-[#8f8d85] py-4">Loading messages...</p>
              ) : messages.length === 0 ? (
                <p className="text-xs text-[#8f8d85] py-4">No messages returned for this space.</p>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {messages.map((msg) => (
                    <div key={msg.name} className="border border-[#26262e] p-3 space-y-2 bg-[#0e0e12]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#8f8d85]">
                        <span className="font-semibold text-[#f3f2ee]">
                          {msg.sender?.displayName || msg.sender?.name || 'Unknown sender'}
                        </span>
                        <span>{formatTimestamp(msg.createTime)}</span>
                      </div>
                      <p className="text-xs text-[#e2e0d8] whitespace-pre-wrap leading-relaxed">
                        {msg.text || '(Attachment or non-text message)'}
                      </p>
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-[#26262e]">
                        {msg.text && (
                          <button
                            type="button"
                            onClick={() => handleImportToLocalInbox(msg)}
                            disabled={importingMessageName === msg.name}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441] disabled:opacity-40"
                          >
                            <Inbox className="w-3 h-3" />
                            {importingMessageName === msg.name ? 'Importing...' : 'Send to Local Inbox Triage'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => requestDeleteMessage(msg)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441]"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Mandatory Confirmation Modal for Mutating/Destructive Google Chat Actions */}
      {pendingMutation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Google Chat action"
          className="fixed inset-0 z-50 bg-[#0a0a0b]/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg border border-[#d9a441] bg-[#111114] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#26262e] pb-2">
              <h3 className="text-sm font-semibold text-[#f3f2ee]">
                {pendingMutation.kind === 'send_message'
                  ? 'Confirm Sending Google Chat Message'
                  : pendingMutation.kind === 'create_space'
                  ? 'Confirm Creating Google Chat Space'
                  : 'Confirm Deleting Google Chat Message'}
              </h3>
              <button
                type="button"
                onClick={() => setPendingMutation(null)}
                disabled={executingMutation}
                aria-label="Close confirmation"
                className="text-[#a8a69e] hover:text-[#f3f2ee]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingMutation.kind === 'send_message' && (
              <div className="space-y-2 text-xs">
                <p className="text-[#e2e0d8]">
                  You are about to post a real message to Google Chat space{' '}
                  <strong className="text-[#f3f2ee]">{pendingMutation.spaceLabel}</strong> (<code className="text-[#d9a441]">{pendingMutation.spaceName}</code>):
                </p>
                <pre className="border border-[#26262e] bg-[#0e0e12] p-3 whitespace-pre-wrap font-mono text-xs text-[#f3f2ee] max-h-60 overflow-y-auto">
                  {pendingMutation.text}
                </pre>
              </div>
            )}

            {pendingMutation.kind === 'create_space' && (
              <div className="space-y-2 text-xs">
                <p className="text-[#e2e0d8]">
                  You are about to create a new Google Chat space in your Google Workspace organization named:
                </p>
                <p className="border border-[#26262e] bg-[#0e0e12] p-3 font-mono font-semibold text-[#f3f2ee]">
                  {pendingMutation.displayName}
                </p>
              </div>
            )}

            {pendingMutation.kind === 'delete_message' && (
              <div className="space-y-2 text-xs">
                <p className="text-[#e2e0d8]">
                  You are about to permanently delete a message from{' '}
                  <strong className="text-[#f3f2ee]">{pendingMutation.spaceLabel}</strong>:
                </p>
                <p className="font-mono text-[11px] text-[#8f8d85]">{pendingMutation.messageName}</p>
                <div className="border border-[#26262e] bg-[#0e0e12] p-3 font-mono text-xs text-[#f3f2ee]">
                  {pendingMutation.textPreview}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#26262e] text-xs">
              <button
                type="button"
                onClick={() => setPendingMutation(null)}
                disabled={executingMutation}
                className="px-3.5 py-1.5 border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmMutation}
                disabled={executingMutation}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40"
              >
                {executingMutation && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {pendingMutation.kind === 'send_message'
                  ? 'Confirm & Send'
                  : pendingMutation.kind === 'create_space'
                  ? 'Confirm & Create Space'
                  : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
