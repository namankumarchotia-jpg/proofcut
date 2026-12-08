import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  Briefcase,
  Check,
  ExternalLink,
  Instagram,
  Loader2,
  Plus,
  Scissors,
  ShieldAlert,
  Upload,
  Youtube,
} from 'lucide-react';
import type {
  AgencyClientRecord,
  AgencyClipDraftRecord,
  AgencyPlatform,
  CreatorWorkspace,
} from '../types/studio';
import { apiFetchJson, formatApiErrorForUi } from '../lib/apiClient';
import { checkAuthorization, type OAuthPlatformStatus } from '../lib/agencyClients';
import { listDistilledStyles } from '../lib/distilledStyles';

interface AgencyClientsViewProps {
  workspace: CreatorWorkspace;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
}

const inputCls =
  'w-full px-3 py-2 border border-[#2e2e38] bg-[#0e0e12] text-[#f3f2ee] placeholder:text-[#6f6d66] text-xs focus:outline-none focus:border-[#d9a441]';
const labelCls = 'block font-medium text-[#b5b3aa] mb-1 text-xs';
const goldBtn =
  'inline-flex items-center justify-center gap-2 px-4 py-2 font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40 cursor-pointer text-xs';
const ghostBtn =
  'inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#343440] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] hover:text-[#d9a441] disabled:opacity-40 cursor-pointer text-xs';
const sectionCls = 'border border-[#26262e] p-5 bg-[#111114] space-y-4';
const headingCls = 'text-sm font-semibold text-[#f3f2ee]';

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

const STATUS_LABEL: Record<AgencyClipDraftRecord['status'], string> = {
  clip_plan: 'Clip plan — waiting for media file',
  pending_internal_approval: 'Pending agency internal approval',
  pending_client_approval: 'Pending creator client approval',
  approved: 'Approved (agency + client) — manual posting only',
  rework_requested: 'Rework requested',
  rejected: 'Rejected',
};

/**
 * PR Agency Client Library: client workspaces with recorded
 * authorization, a server-side library of the client's videos
 * (metadata only — nothing scraped/downloaded), a clip segment
 * picker, and two-stage approval (agency, then creator client).
 * Auto-publish is always OFF.
 */
export function AgencyClientsView({ workspace, onWorkspaceUpdated }: AgencyClientsViewProps) {
  const clients = workspace.agencyClients ?? [];
  const library = workspace.agencyLibrary ?? [];
  const clips = workspace.agencyClipDrafts ?? [];
  const styles = useMemo(() => listDistilledStyles(), []);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [oauth, setOauth] = useState<OAuthPlatformStatus[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const selectedClient: AgencyClientRecord | null =
    clients.find((c) => c.id === selectedClientId) ?? clients[0] ?? null;

  // Client + authorization form (create or edit selected)
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [youtubeChannel, setYoutubeChannel] = useState('');
  const [instagramHandle, setInstagramHandle] = useState('');
  const [campaignName, setCampaignName] = useState('');
  const [authorisedBy, setAuthorisedBy] = useState('');
  const [authPlatforms, setAuthPlatforms] = useState<AgencyPlatform[]>(['youtube', 'instagram']);
  const [expiresAt, setExpiresAt] = useState('');
  const [withAuth, setWithAuth] = useState(true);

  // Library form
  const [libPlatform, setLibPlatform] = useState<AgencyPlatform | 'upload'>('youtube');
  const [libUrl, setLibUrl] = useState('');
  const [libTitle, setLibTitle] = useState('');
  const [libDuration, setLibDuration] = useState('');

  // Clip form
  const [clipItemId, setClipItemId] = useState('');
  const [segStart, setSegStart] = useState('');
  const [segEnd, setSegEnd] = useState('');
  const [topic, setTopic] = useState('');
  const [caption, setCaption] = useState('');
  const [creditName, setCreditName] = useState('');
  const [styleId, setStyleId] = useState('');
  const [clipFile, setClipFile] = useState<{
    name: string;
    mimeType: string;
    dataUrl: string;
  } | null>(null);

  useEffect(() => {
    apiFetchJson<{ oauth: OAuthPlatformStatus[] }>(
      `/api/creators/${workspace.id}/agency/oauth-status`
    )
      .then((d) => setOauth(d.oauth))
      .catch(() => setOauth([]));
  }, [workspace.id]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (err) {
      setError(formatApiErrorForUi(err));
    } finally {
      setBusy(false);
    }
  }

  const clientPayload = () => ({
    name,
    youtubeChannel,
    instagramHandle,
    campaignName,
    authorization: withAuth
      ? { authorisedBy, platforms: authPlatforms, campaignName, expiresAt }
      : null,
  });

  const saveClient = () =>
    run(async () => {
      const editingId = editing ? selectedClient?.id : undefined;
      const data = await apiFetchJson<{ client: AgencyClientRecord; workspace: CreatorWorkspace }>(
        editingId
          ? `/api/creators/${workspace.id}/agency/clients/${editingId}`
          : `/api/creators/${workspace.id}/agency/clients`,
        { method: editingId ? 'PUT' : 'POST', body: clientPayload() }
      );
      onWorkspaceUpdated(data.workspace);
      setSelectedClientId(data.client.id);
      setEditing(false);
      setNotice(
        data.client.authorization
          ? `Client "${data.client.name}" saved with authorization until ${data.client.authorization.expiresAt}.`
          : `Client "${data.client.name}" saved without authorization — clipping stays blocked until authorization is recorded.`
      );
    });

  const startEdit = (client: AgencyClientRecord) => {
    setEditing(true);
    setSelectedClientId(client.id);
    setName(client.name);
    setYoutubeChannel(client.youtubeChannel ?? '');
    setInstagramHandle(client.instagramHandle ?? '');
    setCampaignName(client.campaignName);
    setWithAuth(Boolean(client.authorization));
    setAuthorisedBy(client.authorization?.authorisedBy ?? '');
    setAuthPlatforms(client.authorization?.platforms ?? ['youtube', 'instagram']);
    setExpiresAt(client.authorization?.expiresAt ?? '');
  };

  const registerItem = () =>
    run(async () => {
      if (!selectedClient) throw new Error('Add a client first.');
      const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/agency/clients/${selectedClient.id}/library`,
        {
          method: 'POST',
          body: {
            platform: libPlatform,
            sourceUrl: libUrl,
            title: libTitle,
            durationSec: libDuration === '' ? undefined : Number(libDuration),
          },
        }
      );
      onWorkspaceUpdated(data.workspace);
      setLibUrl('');
      setLibTitle('');
      setLibDuration('');
      setNotice('Library item registered as metadata only — nothing was downloaded.');
    });

  const clientItems = selectedClient
    ? library.filter((i) => i.clientId === selectedClient.id)
    : [];
  const clipItem = clientItems.find((i) => i.id === clipItemId) ?? clientItems[0] ?? null;

  const buildClip = () =>
    run(async () => {
      if (!selectedClient || !clipItem) throw new Error('Pick a client and a library item first.');
      const style = styles.find((s) => s.id === styleId);
      const data = await apiFetchJson<{
        clip: AgencyClipDraftRecord;
        warnings: string[];
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/agency/clients/${selectedClient.id}/clips`, {
        method: 'POST',
        timeoutMs: 120_000,
        body: {
          libraryItemId: clipItem.id,
          segmentStartSec: segStart === '' ? undefined : Number(segStart),
          segmentEndSec: segEnd === '' ? undefined : Number(segEnd),
          topic,
          caption,
          creditName: creditName || selectedClient.name,
          creditSourceUrl: clipItem.sourceUrl,
          styleLabel: style?.sourceLabel,
          avgShotLengthSec: style?.patterns.avgShotLengthSec,
          filename: clipFile?.name,
          mimeType: clipFile?.mimeType,
          base64Data: clipFile?.dataUrl,
        },
      });
      onWorkspaceUpdated(data.workspace);
      setClipFile(null);
      setNotice(
        (data.clip.status === 'clip_plan'
          ? 'Clip plan recorded. Supply the client file to build the footage draft — nothing can be approved yet.'
          : 'Clip draft built. It now needs agency internal approval, then creator client approval. Auto-publish is OFF.') +
          (data.warnings.length ? ` ${data.warnings.join(' ')}` : '')
      );
    });

  const decide = (clip: AgencyClipDraftRecord, actor: 'internal' | 'client', action: string) =>
    run(async () => {
      const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/agency/clips/${clip.id}/decision`,
        { method: 'POST', body: { actor, action } }
      );
      onWorkspaceUpdated(data.workspace);
      setNotice('Decision recorded. Approval unlocks download/manual posting only — nothing publishes automatically.');
    });

  const onClipFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setClipFile({ name: file.name, mimeType: file.type, dataUrl: await readFile(file) });
  };

  const togglePlatform = (p: AgencyPlatform) =>
    setAuthPlatforms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));

  return (
    <div className="space-y-6">
      <section className={sectionCls}>
        <div className="flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-[#d9a441]" />
          <h3 className={headingCls}>PR Agency Client Library</h3>
        </div>
        <p className="text-xs text-[#b5b3aa]">
          Agencies clip their clients&rsquo; own videos under recorded authorization. The library
          lives on the client&rsquo;s YouTube/Instagram — ProofCut keeps server-side records, never
          scrapes or downloads, and blocks clipping when authorization is missing, expired, or
          doesn&rsquo;t cover the platform. Approval is two-stage: agency internal, then the
          creator client. Auto-publish is always OFF.
        </p>
        {error && (
          <p role="alert" className="font-mono border border-[#d9a441] bg-[#16161b] p-2 text-xs text-[#f3f2ee]">
            <ShieldAlert className="inline w-3.5 h-3.5 text-[#d9a441]" /> {error}
          </p>
        )}
        {notice && (
          <p className="font-mono border border-[#343440] bg-[#0e0e12] p-2 text-xs text-[#f3f2ee]">{notice}</p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {oauth.map((p) => (
            <div key={p.platform} className="border border-[#26262e] bg-[#0e0e12] p-3 text-xs space-y-1">
              <p className="font-semibold text-[#f3f2ee] flex items-center gap-1.5">
                {p.platform === 'youtube' ? (
                  <Youtube className="w-3.5 h-3.5 text-[#d9a441]" />
                ) : (
                  <Instagram className="w-3.5 h-3.5 text-[#d9a441]" />
                )}
                {p.label}
              </p>
              <p className="text-[#b5b3aa]">{p.statusLine}</p>
              <p className="text-[#8f8d85]">{p.setupStep}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={sectionCls}>
        <h3 className={headingCls}>{editing ? 'Edit client + authorization' : 'Add client + authorization'}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Creator / client name</label>
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Creator name" />
          </div>
          <div>
            <label className={labelCls}>Campaign</label>
            <input className={inputCls} value={campaignName} onChange={(e) => setCampaignName(e.target.value)} placeholder="e.g. December push" />
          </div>
          <div>
            <label className={labelCls}>YouTube channel (URL or @handle)</label>
            <input className={inputCls} value={youtubeChannel} onChange={(e) => setYoutubeChannel(e.target.value)} placeholder="@creator" />
          </div>
          <div>
            <label className={labelCls}>Instagram handle</label>
            <input className={inputCls} value={instagramHandle} onChange={(e) => setInstagramHandle(e.target.value)} placeholder="creator.handle" />
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-[#f3f2ee]">
          <input type="checkbox" checked={withAuth} onChange={(e) => setWithAuth(e.target.checked)} className="accent-[#d9a441]" />
          Authorization on file (required before any clipping)
        </label>
        {withAuth && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Authorised by</label>
              <input className={inputCls} value={authorisedBy} onChange={(e) => setAuthorisedBy(e.target.value)} placeholder="Creator / representative" />
            </div>
            <div>
              <label className={labelCls}>Platforms in scope</label>
              <div className="flex gap-3 pt-2 text-xs text-[#f3f2ee]">
                {(['youtube', 'instagram'] as AgencyPlatform[]).map((p) => (
                  <label key={p} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={authPlatforms.includes(p)}
                      onChange={() => togglePlatform(p)}
                      className="accent-[#d9a441]"
                    />
                    {p === 'youtube' ? 'YouTube' : 'Instagram'}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className={labelCls}>Authorization expires</label>
              <input type="date" className={inputCls} value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <button type="button" className={goldBtn} disabled={busy} onClick={saveClient}>
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            {editing ? 'Save client' : 'Add client'}
          </button>
          {editing && (
            <button type="button" className={ghostBtn} onClick={() => setEditing(false)}>
              Cancel edit
            </button>
          )}
        </div>
        {clients.length > 0 && (
          <div className="space-y-2">
            {clients.map((client) => {
              const verdict = checkAuthorization(client, 'upload');
              const active = selectedClient?.id === client.id;
              return (
                <div
                  key={client.id}
                  className={`border p-3 text-xs flex flex-wrap items-center gap-3 ${active ? 'border-[#d9a441] bg-[#16161b]' : 'border-[#26262e] bg-[#0e0e12]'}`}
                >
                  <button type="button" className="font-semibold text-[#f3f2ee] cursor-pointer" onClick={() => setSelectedClientId(client.id)}>
                    {client.name}
                  </button>
                  <span className="text-[#8f8d85]">
                    {[client.youtubeChannel, client.instagramHandle && `@${client.instagramHandle}`, client.campaignName]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <span className={verdict.ok ? 'text-[#9ed09e]' : 'text-[#d9a441]'}>
                    {verdict.ok
                      ? `Authorized by ${client.authorization?.authorisedBy} (${client.authorization?.platforms.join(' + ')}) until ${client.authorization?.expiresAt}`
                      : verdict.error}
                  </span>
                  <button type="button" className={ghostBtn} onClick={() => startEdit(client)}>
                    Edit / renew
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {selectedClient && (
        <section className={sectionCls}>
          <h3 className={headingCls}>Library — {selectedClient.name}</h3>
          <p className="text-xs text-[#8f8d85]">
            Register the client&rsquo;s videos here. Records are metadata only; footage arrives when
            you supply the file below or official OAuth connection is configured and the creator
            grants access.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className={labelCls}>Platform</label>
              <select className={inputCls} value={libPlatform} onChange={(e) => setLibPlatform(e.target.value as AgencyPlatform | 'upload')}>
                <option value="youtube">YouTube</option>
                <option value="instagram">Instagram</option>
                <option value="upload">Upload (agency-held file)</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Video / reel URL</label>
              <input className={inputCls} value={libUrl} onChange={(e) => setLibUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
            </div>
            <div>
              <label className={labelCls}>Duration (sec, optional)</label>
              <input className={inputCls} value={libDuration} onChange={(e) => setLibDuration(e.target.value)} placeholder="600" />
            </div>
            <div className="md:col-span-3">
              <label className={labelCls}>Title</label>
              <input className={inputCls} value={libTitle} onChange={(e) => setLibTitle(e.target.value)} placeholder="Video title" />
            </div>
            <div className="flex items-end">
              <button type="button" className={goldBtn} disabled={busy} onClick={registerItem}>
                <Plus className="w-3.5 h-3.5" /> Register
              </button>
            </div>
          </div>
          {clientItems.length === 0 ? (
            <p className="text-xs font-mono text-[#8f8d85]">No library items yet for this client.</p>
          ) : (
            <div className="space-y-2">
              {clientItems.map((item) => (
                <div key={item.id} className="border border-[#26262e] bg-[#0e0e12] p-3 text-xs flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-[#f3f2ee]">{item.title}</span>
                  <span className="text-[#8f8d85]">
                    {item.platform}
                    {item.durationSec ? ` · ${item.durationSec}s` : ''} · {item.importStatus.replace('_', ' ')}
                  </span>
                  {item.sourceUrl && (
                    <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#d9a441]">
                      Source <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button type="button" className={ghostBtn} onClick={() => setClipItemId(item.id)}>
                    <Scissors className="w-3 h-3" /> Clip this
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {selectedClient && clipItem && (
        <section className={sectionCls}>
          <h3 className={headingCls}>Clip picker — {clipItem.title}</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className={labelCls}>Segment start (sec)</label>
              <input className={inputCls} value={segStart} onChange={(e) => setSegStart(e.target.value)} placeholder="65" />
            </div>
            <div>
              <label className={labelCls}>Segment end (sec)</label>
              <input className={inputCls} value={segEnd} onChange={(e) => setSegEnd(e.target.value)} placeholder="90" />
            </div>
            <div>
              <label className={labelCls}>Topic (drives hook/captions)</label>
              <input className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="the big reveal" />
            </div>
            <div>
              <label className={labelCls}>Caption note</label>
              <input className={inputCls} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Post caption draft" />
            </div>
            <div>
              <label className={labelCls}>Credit (creator / organisation, small font at bottom)</label>
              <input className={inputCls} value={creditName} onChange={(e) => setCreditName(e.target.value)} placeholder={selectedClient.name} />
              <p className="text-[11px] text-[#8f8d85] mt-1">
                Shown as a small-font bottom overlay and in the description with the source link.
                Credit is attribution, not permission — permission comes from the client
                authorization recorded above.
              </p>
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Learned pacing style (optional, n=1 each)</label>
              <select className={inputCls} value={styleId} onChange={(e) => setStyleId(e.target.value)}>
                <option value="">No style — default cuts</option>
                {styles.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sourceLabel} — {s.patterns.avgShotLengthSec}s/shot (n=1)
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Client file for this segment (optional; without it this is a clip plan)</label>
              <input type="file" accept="video/mp4,video/webm,video/quicktime,image/png,image/jpeg,image/webp" onChange={onClipFile} className="w-full text-xs border border-[#2e2e38] p-1.5 bg-[#0e0e12] text-[#f3f2ee]" />
              {clipFile && <p className="text-[11px] text-[#8f8d85] mt-1">{clipFile.name} ready — segment will be trimmed and reframed to 9:16.</p>}
            </div>
          </div>
          <button type="button" className={goldBtn} disabled={busy} onClick={buildClip}>
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : clipFile ? <Upload className="w-3.5 h-3.5" /> : <Scissors className="w-3.5 h-3.5" />}
            {clipFile ? 'Build clip draft from file' : 'Record clip plan (no file yet)'}
          </button>
        </section>
      )}

      <section className={sectionCls}>
        <h3 className={headingCls}>Agency clips ({clips.length})</h3>
        {clips.length === 0 ? (
          <p className="text-xs font-mono text-[#8f8d85]">No agency clips yet.</p>
        ) : (
          <div className="space-y-2">
            {clips.map((clip) => (
              <div key={clip.id} className="border border-[#26262e] bg-[#0e0e12] p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-[#f3f2ee]">
                    {clip.clientName} — {clip.topic}
                  </span>
                  <span className="text-[#d9a441]">
                    {clip.segmentStartSec}s–{clip.segmentEndSec}s · {STATUS_LABEL[clip.status]}
                  </span>
                  <span className="text-[#8f8d85]">
                    Authorized by {clip.authorizationSnapshot.authorisedBy} until{' '}
                    {clip.authorizationSnapshot.expiresAt} · auto-publish OFF
                  </span>
                </div>
                <p className="text-[#8f8d85]">
                  Source: {clip.sourceTitle}
                  {clip.sourceUrl ? ` (${clip.sourceUrl})` : ''}. {clip.licenceNote}
                </p>
                {clip.credit && (
                  <p className="text-[11px] text-[#b5b3aa]">
                    Bottom overlay (small font): “{clip.credit.overlayText}”
                  </p>
                )}
                <div>
                  <p className="text-[#f3f2ee] mb-1">Description (auto-generated, includes credit)</p>
                  <pre className="whitespace-pre-wrap font-sans border border-[#26262e] bg-[#0a0a0b] p-2 text-[#b5b3aa]">
                    {clip.descriptionText}
                  </pre>
                </div>
                {clip.status === 'pending_internal_approval' && (
                  <div className="flex gap-2">
                    <button type="button" className={goldBtn} disabled={busy} onClick={() => decide(clip, 'internal', 'approve')}>
                      <Check className="w-3.5 h-3.5" /> Internal approve → send to client
                    </button>
                    <button type="button" className={ghostBtn} disabled={busy} onClick={() => decide(clip, 'internal', 'rework')}>
                      Request rework
                    </button>
                    <button type="button" className={ghostBtn} disabled={busy} onClick={() => decide(clip, 'internal', 'reject')}>
                      Reject
                    </button>
                  </div>
                )}
                {clip.status === 'pending_client_approval' && (
                  <div className="flex gap-2">
                    <button type="button" className={goldBtn} disabled={busy} onClick={() => decide(clip, 'client', 'approve')}>
                      <Check className="w-3.5 h-3.5" /> Record client approval
                    </button>
                    <button type="button" className={ghostBtn} disabled={busy} onClick={() => decide(clip, 'client', 'rework')}>
                      Client requested rework
                    </button>
                    <button type="button" className={ghostBtn} disabled={busy} onClick={() => decide(clip, 'client', 'reject')}>
                      Client rejected
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
