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
import { apiFetchJson, formatApiErrorForUi, uploadMediaFile } from '../lib/apiClient';
import { UPLOAD_ACCEPT, formatUploadMb, validateUploadMedia } from '../lib/uploadReel';
import { checkAuthorization, type OAuthPlatformStatus } from '../lib/agencyClients';
import { listDistilledStyles } from '../lib/distilledStyles';
import { AGENCY_STEPS, agencyStep, plainError } from '../lib/uxNav';
import { EmptyState, StepIndicator } from './UxHelpers';

interface AgencyClientsViewProps {
  workspace: CreatorWorkspace;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
}

const inputCls =
  'w-full px-3 py-2 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] placeholder:text-[#6B7280] text-xs focus:outline-none focus:border-[#4F46E5]';
const labelCls = 'block font-medium text-[#4B5563] mb-1 text-xs';
const primaryBtn =
  'inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 font-semibold bg-[#4F46E5] text-[#FFFFFF] border border-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-40 cursor-pointer text-xs';
const ghostBtn =
  'inline-flex min-h-11 items-center gap-1.5 px-3 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] hover:border-[#4F46E5] hover:text-[#4F46E5] disabled:opacity-40 cursor-pointer text-xs';
const sectionCls = 'border border-[#E5E7EB] p-5 bg-[#FFFFFF] space-y-4';
const headingCls = 'text-sm font-semibold text-[#111827]';


const STATUS_LABEL: Record<AgencyClipDraftRecord['status'], string> = {
  clip_plan: 'Plan saved — add the video file to build it',
  pending_internal_approval: 'Waiting for your team to approve',
  pending_client_approval: 'Waiting for the client to approve',
  approved: 'Approved by agency + client — post it yourself',
  rework_requested: 'Changes asked for',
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
    raw: File;
    sizeBytes: number;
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
      const uploaded = clipFile ? await uploadMediaFile(workspace.id, clipFile.raw) : null;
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
          uploadId: uploaded?.uploadId,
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

  const onClipFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const validation = validateUploadMedia({ filename: file.name, mimeType: file.type, sizeBytes: file.size });
    if (!validation.ok) {
      setClipFile(null);
      setError(validation.errors.join(' '));
      return;
    }
    setError(null);
    setClipFile({ name: file.name, mimeType: file.type, raw: file, sizeBytes: file.size });
  };

  const togglePlatform = (p: AgencyPlatform) =>
    setAuthPlatforms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));

  return (
    <div className="space-y-6">
      <section className={sectionCls}>
        <div className="flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-[#4F46E5]" />
          <h3 className={headingCls}>Clip a client’s video (agency)</h3>
        </div>
        <p className="text-sm text-[#4B5563]">
          For PR agencies clipping a client&rsquo;s own videos with their permission. Add the
          client and their permission first — without it, clipping is blocked. Your team approves
          first, then the client. Nothing posts automatically, and ProofCut never scrapes or
          downloads from YouTube/Instagram.
        </p>
        <StepIndicator
          steps={AGENCY_STEPS}
          current={agencyStep({ clientCount: clients.length, libraryCount: library.length, clipCount: clips.length })}
          label="Clip a client's video — progress"
        />
        {error && (
          <p role="alert" className="font-mono border border-[#4F46E5] bg-[#F1F1F4] p-2 text-xs text-[#111827]">
            <ShieldAlert className="inline w-3.5 h-3.5 text-[#4F46E5]" /> {plainError(error)}
          </p>
        )}
        {notice && (
          <p className="font-mono border border-[#D1D5DB] bg-[#F7F7F8] p-2 text-xs text-[#111827]">{notice}</p>
        )}
        <details className="border border-[#E5E7EB] bg-[#F7F7F8] p-3">
          <summary className="min-h-11 cursor-pointer text-xs font-semibold text-[#111827]">
            Connect client accounts (optional — exact setup steps)
          </summary>
          <p className="mb-3 mt-1 text-xs text-[#6B7280]">
            Until accounts are connected, you supply the client&rsquo;s file when building a clip.
            No account is ever connected for you, and no key values are shown here.
          </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {oauth.map((p) => (
            <div key={p.platform} className="border border-[#E5E7EB] bg-[#F7F7F8] p-3 text-xs space-y-1">
              <p className="font-semibold text-[#111827] flex items-center gap-1.5">
                {p.platform === 'youtube' ? (
                  <Youtube className="w-3.5 h-3.5 text-[#4F46E5]" />
                ) : (
                  <Instagram className="w-3.5 h-3.5 text-[#4F46E5]" />
                )}
                {p.label}
              </p>
              <p className="text-[#4B5563]">{p.statusLine}</p>
              <p className="text-[#6B7280]">{p.setupStep}</p>
            </div>
          ))}
        </div>
        </details>
      </section>

      <section className={sectionCls}>
        <h3 className={headingCls}>{editing ? 'Edit client + permission' : '1. Add the client + their permission'}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label htmlFor="agencyclientsview-name" className={labelCls}>Creator / client name</label>
            <input id="agencyclientsview-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Creator name" />
          </div>
          <div>
            <label htmlFor="agencyclientsview-campaignname" className={labelCls}>Campaign</label>
            <input id="agencyclientsview-campaignname" className={inputCls} value={campaignName} onChange={(e) => setCampaignName(e.target.value)} placeholder="e.g. December push" />
          </div>
          <div>
            <label htmlFor="agencyclientsview-youtubechannel" className={labelCls}>YouTube channel (URL or @handle)</label>
            <input id="agencyclientsview-youtubechannel" className={inputCls} value={youtubeChannel} onChange={(e) => setYoutubeChannel(e.target.value)} placeholder="@creator" />
          </div>
          <div>
            <label htmlFor="agencyclientsview-instagramhandle" className={labelCls}>Instagram handle</label>
            <input id="agencyclientsview-instagramhandle" className={inputCls} value={instagramHandle} onChange={(e) => setInstagramHandle(e.target.value)} placeholder="creator.handle" />
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-[#111827]">
          <input type="checkbox" checked={withAuth} onChange={(e) => setWithAuth(e.target.checked)} className="accent-[#4F46E5]" />
          Client gave permission to clip their videos (required before any clipping)
        </label>
        {withAuth && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label htmlFor="agencyclientsview-authorisedby" className={labelCls}>Permission given by</label>
              <input id="agencyclientsview-authorisedby" className={inputCls} value={authorisedBy} onChange={(e) => setAuthorisedBy(e.target.value)} placeholder="Creator / representative" />
            </div>
            <div>
              <label className={labelCls}>Permission covers</label>
              <div className="flex gap-3 pt-2 text-xs text-[#111827]">
                {(['youtube', 'instagram'] as AgencyPlatform[]).map((p) => (
                  <label key={p} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={authPlatforms.includes(p)}
                      onChange={() => togglePlatform(p)}
                      className="accent-[#4F46E5]"
                    />
                    {p === 'youtube' ? 'YouTube' : 'Instagram'}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="agencyclientsview-expiresat" className={labelCls}>Permission ends on</label>
              <input id="agencyclientsview-expiresat" type="date" className={inputCls} value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <button type="button" className={primaryBtn} disabled={busy} onClick={saveClient}>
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
                  className={`border p-3 text-xs flex flex-wrap items-center gap-3 ${active ? 'border-[#4F46E5] bg-[#F1F1F4]' : 'border-[#E5E7EB] bg-[#F7F7F8]'}`}
                >
                  <button type="button" className="font-semibold text-[#111827] cursor-pointer" onClick={() => setSelectedClientId(client.id)}>
                    {client.name}
                  </button>
                  <span className="text-[#6B7280]">
                    {[client.youtubeChannel, client.instagramHandle && `@${client.instagramHandle}`, client.campaignName]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <span className={verdict.ok ? 'text-[#9ed09e]' : 'text-[#4F46E5]'}>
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
          <h3 className={headingCls}>2. {selectedClient.name}&rsquo;s videos</h3>
          <p className="text-xs text-[#6B7280]">
            Add links to the client&rsquo;s videos here so the library lives in ProofCut, not on
            your device. The video itself arrives when you supply the file below, or later through
            an official account connection the creator grants.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label htmlFor="agencyclientsview-libplatform" className={labelCls}>Platform</label>
              <select id="agencyclientsview-libplatform" className={inputCls} value={libPlatform} onChange={(e) => setLibPlatform(e.target.value as AgencyPlatform | 'upload')}>
                <option value="youtube">YouTube</option>
                <option value="instagram">Instagram</option>
                <option value="upload">Upload (agency-held file)</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="agencyclientsview-liburl" className={labelCls}>Video / reel URL</label>
              <input id="agencyclientsview-liburl" className={inputCls} value={libUrl} onChange={(e) => setLibUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
            </div>
            <div>
              <label htmlFor="agencyclientsview-libduration" className={labelCls}>Duration (sec, optional)</label>
              <input id="agencyclientsview-libduration" className={inputCls} value={libDuration} onChange={(e) => setLibDuration(e.target.value)} placeholder="600" />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="agencyclientsview-libtitle" className={labelCls}>Title</label>
              <input id="agencyclientsview-libtitle" className={inputCls} value={libTitle} onChange={(e) => setLibTitle(e.target.value)} placeholder="Video title" />
            </div>
            <div className="flex items-end">
              <button type="button" className={primaryBtn} disabled={busy} onClick={registerItem}>
                <Plus className="w-3.5 h-3.5" /> Add video
              </button>
            </div>
          </div>
          {clientItems.length === 0 ? (
            <EmptyState
              title="No videos added for this client yet"
              detail="Paste a link to one of the client's YouTube or Instagram videos above. Then choose the moment you want to clip."
              example="Example: their 10-minute video, clipped from 1:05 to 1:30 for a reel."
            />
          ) : (
            <div className="space-y-2">
              {clientItems.map((item) => (
                <div key={item.id} className="border border-[#E5E7EB] bg-[#F7F7F8] p-3 text-xs flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-[#111827]">{item.title}</span>
                  <span className="text-[#6B7280]">
                    {item.platform}
                    {item.durationSec ? ` · ${item.durationSec}s` : ''} · {item.importStatus.replace('_', ' ')}
                  </span>
                  {item.sourceUrl && (
                    <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#4F46E5]">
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
          <h3 className={headingCls}>Pick the moment — {clipItem.title}</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label htmlFor="agencyclientsview-segstart" className={labelCls}>Clip starts at (seconds)</label>
              <input id="agencyclientsview-segstart" className={inputCls} value={segStart} onChange={(e) => setSegStart(e.target.value)} placeholder="65" />
            </div>
            <div>
              <label htmlFor="agencyclientsview-segend" className={labelCls}>Clip ends at (seconds)</label>
              <input id="agencyclientsview-segend" className={inputCls} value={segEnd} onChange={(e) => setSegEnd(e.target.value)} placeholder="90" />
            </div>
            <div>
              <label htmlFor="agencyclientsview-topic" className={labelCls}>What is this moment about?</label>
              <input id="agencyclientsview-topic" className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="the big reveal" />
            </div>
            <div>
              <label htmlFor="agencyclientsview-caption" className={labelCls}>Post caption draft</label>
              <input id="agencyclientsview-caption" className={inputCls} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Post caption draft" />
            </div>
            <div>
              <label htmlFor="agencyclientsview-creditname" className={labelCls}>Credit (creator / organisation, small font at bottom)</label>
              <input id="agencyclientsview-creditname" className={inputCls} value={creditName} onChange={(e) => setCreditName(e.target.value)} placeholder={selectedClient.name} />
              <p className="text-[11px] text-[#6B7280] mt-1">
                Shown as a small-font bottom overlay and in the description with the source link.
                Credit is attribution, not permission — permission comes from the client
                authorization recorded above.
              </p>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="agencyclientsview-styleid" className={labelCls}>Cut speed style (optional, measured from 1 video each — n=1)</label>
              <select id="agencyclientsview-styleid" className={inputCls} value={styleId} onChange={(e) => setStyleId(e.target.value)}>
                <option value="">Default cuts</option>
                {styles.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sourceLabel} — {s.patterns.avgShotLengthSec}s/shot (n=1)
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="agencyclientsview-client-s-video-file-optional-max-3-gb-incl-mkv-avi-without-it-this-saves-a-plan-only" className={labelCls}>Client's video file (optional, max 3 GB incl. MKV/AVI — without it, this saves a plan only)</label>
              <input id="agencyclientsview-client-s-video-file-optional-max-3-gb-incl-mkv-avi-without-it-this-saves-a-plan-only" type="file" accept={UPLOAD_ACCEPT} onChange={onClipFile} className="w-full text-xs border border-[#D1D5DB] p-1.5 bg-[#F7F7F8] text-[#111827]" />
              {clipFile && <p className="text-[12px] text-[#065F46] mt-1" role="status">✓ {clipFile.name} · {formatUploadMb(clipFile.sizeBytes)} ready — this moment will be trimmed and made vertical.</p>}
            </div>
          </div>
          <button type="button" className={primaryBtn} disabled={busy} onClick={buildClip}>
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : clipFile ? <Upload className="w-3.5 h-3.5" /> : <Scissors className="w-3.5 h-3.5" />}
            {clipFile ? 'Build the clip draft' : 'Save clip plan (add the file later)'}
          </button>
        </section>
      )}

      <section className={sectionCls}>
        <h3 className={headingCls}>3. Clips to approve ({clips.length})</h3>
        {clips.length === 0 ? (
          <EmptyState
            title="No clips yet"
            detail="Add a client, add one of their videos, then pick a moment. Drafts appear here for your team to approve first, then the client. Download unlocks after both approvals; nothing posts automatically."
          />
        ) : (
          <div className="space-y-2">
            {clips.map((clip) => (
              <div key={clip.id} className="border border-[#E5E7EB] bg-[#F7F7F8] p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-[#111827]">
                    {clip.clientName} — {clip.topic}
                  </span>
                  <span className="text-[#4F46E5]">
                    {clip.segmentStartSec}s–{clip.segmentEndSec}s · {STATUS_LABEL[clip.status]}
                  </span>
                  <span className="text-[#6B7280]">
                    Permission from {clip.authorizationSnapshot.authorisedBy} until{' '}
                    {clip.authorizationSnapshot.expiresAt} · nothing posts automatically
                  </span>
                </div>
                <p className="text-[#6B7280]">
                  Source: {clip.sourceTitle}
                  {clip.sourceUrl ? ` (${clip.sourceUrl})` : ''}. {clip.licenceNote}
                </p>
                {clip.credit && (
                  <p className="text-[11px] text-[#4B5563]">
                    Bottom overlay (small font): “{clip.credit.overlayText}”
                  </p>
                )}
                <div>
                  <p className="text-[#111827] mb-1">Description (auto-generated, includes credit)</p>
                  <pre className="whitespace-pre-wrap font-sans border border-[#E5E7EB] bg-[#F7F7F8] p-2 text-[#4B5563]">
                    {clip.descriptionText}
                  </pre>
                </div>
                {clip.status === 'pending_internal_approval' && (
                  <div className="flex gap-2">
                    <button type="button" className={primaryBtn} disabled={busy} onClick={() => decide(clip, 'internal', 'approve')}>
                      <Check className="w-3.5 h-3.5" /> Approve → send to client
                    </button>
                    <button type="button" className={ghostBtn} disabled={busy} onClick={() => decide(clip, 'internal', 'rework')}>
                      Ask for changes
                    </button>
                    <button type="button" className={ghostBtn} disabled={busy} onClick={() => decide(clip, 'internal', 'reject')}>
                      Reject
                    </button>
                  </div>
                )}
                {clip.status === 'pending_client_approval' && (
                  <div className="flex gap-2">
                    <button type="button" className={primaryBtn} disabled={busy} onClick={() => decide(clip, 'client', 'approve')}>
                      <Check className="w-3.5 h-3.5" /> Record client approval
                    </button>
                    <button type="button" className={ghostBtn} disabled={busy} onClick={() => decide(clip, 'client', 'rework')}>
                      Client asked for changes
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
