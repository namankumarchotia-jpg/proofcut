import { useMemo, useState, type ChangeEvent } from 'react';
import {
  Clapperboard,
  ExternalLink,
  Film,
  Instagram,
  Laugh,
  Loader2,
  Scissors,
  Search,
  ShieldAlert,
  Youtube,
} from 'lucide-react';
import type {
  CreatorWorkspace,
  MediaSourceRecord,
  RightsDeclaration,
  UploadReelRecord,
} from '../types/studio';
import { apiFetchJson, formatApiErrorForUi, uploadMediaFile } from '../lib/apiClient';
import { UPLOAD_ACCEPT, formatUploadMb, validateUploadMedia } from '../lib/uploadReel';
import { plainError } from '../lib/uxNav';
import { EmptyState } from './UxHelpers';
import { KNOWLEDGE_BOOK_ENTRIES } from '../data/knowledgeBook';
import {
  buildMemeTemplateOptions,
  classifyMediaUrl,
  resolveRightsLane,
  type StockHubResult,
} from '../lib/mediaSources';

interface MediaSourcesViewProps {
  workspace: CreatorWorkspace;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
  onOpenUploadToReel: () => void;
}

type Lane = 'stock' | 'youtube' | 'instagram' | 'meme' | 'excerpt';

const LANES: Array<{ id: Lane; label: string; icon: typeof Film }> = [
  { id: 'stock', label: 'Stock clips', icon: Film },
  { id: 'youtube', label: 'YouTube link', icon: Youtube },
  { id: 'instagram', label: 'Instagram', icon: Instagram },
  { id: 'meme', label: 'Meme templates', icon: Laugh },
  { id: 'excerpt', label: 'My meme / commentary clip', icon: Scissors },
];

const inputCls =
  'w-full px-3 py-2 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] placeholder:text-[#6B7280] text-xs focus:outline-none focus:border-[#4F46E5]';
const labelCls = 'block font-medium text-[#4B5563] mb-1 text-xs';
const primaryBtn =
  'inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 font-semibold bg-[#4F46E5] text-[#FFFFFF] border border-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-40 cursor-pointer text-xs';
const ghostBtn =
  'inline-flex min-h-11 items-center gap-1.5 px-3 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] hover:border-[#4F46E5] hover:text-[#4F46E5] disabled:opacity-40 cursor-pointer text-xs';


export function MediaSourcesView({
  workspace,
  onWorkspaceUpdated,
  onOpenUploadToReel,
}: MediaSourcesViewProps) {
  const [lane, setLane] = useState<Lane>('stock');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const records = workspace.mediaSources ?? [];

  // Stock lane
  const [query, setQuery] = useState('');
  const [stockKind, setStockKind] = useState<'video' | 'image'>('video');
  const [results, setResults] = useState<StockHubResult[]>([]);
  const [stockNotes, setStockNotes] = useState<string[]>([]);

  // URL lanes
  const [url, setUrl] = useState('');
  const [declaration, setDeclaration] = useState<RightsDeclaration>('reference_only');
  const [urlTitle, setUrlTitle] = useState('');
  const [creatorCredit, setCreatorCredit] = useState('');
  const [segStart, setSegStart] = useState('');
  const [segEnd, setSegEnd] = useState('');

  // Meme lane
  const templates = useMemo(() => buildMemeTemplateOptions(KNOWLEDGE_BOOK_ENTRIES), []);
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? '');
  const [topText, setTopText] = useState('');
  const [bottomText, setBottomText] = useState('');
  const [memeImage, setMemeImage] = useState<{ name: string; mimeType: string; raw: File; sizeBytes: number } | null>(null);

  // Excerpt lane
  const [excerptFile, setExcerptFile] = useState<{ name: string; mimeType: string; raw: File; sizeBytes: number } | null>(null);
  const [sourceName, setSourceName] = useState('');
  const [creditName, setCreditName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [purpose, setPurpose] = useState<'meme' | 'commentary' | 'criticism'>('meme');
  const [commentary, setCommentary] = useState('');
  const [attested, setAttested] = useState(false);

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

  const searchStock = () =>
    run(async () => {
      const data = await apiFetchJson<{ results: StockHubResult[]; notes: string[] }>(
        `/api/creators/${workspace.id}/media-sources/stock-search?q=${encodeURIComponent(query)}&kind=${stockKind}`,
        { timeoutMs: 60_000 }
      );
      setResults(data.results);
      setStockNotes(data.notes);
      if (data.results.length === 0) setNotice('No stock results — see notes below.');
    });

  const importStock = (candidate: StockHubResult, mode: 'material' | 'upload_reel') =>
    run(async () => {
      const data = await apiFetchJson<{
        mediaSource: MediaSourceRecord;
        uploadReel?: UploadReelRecord;
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/media-sources/stock-import`, {
        method: 'POST',
        timeoutMs: 120_000,
        body: { candidate, mode, topic: query },
      });
      onWorkspaceUpdated(data.workspace);
      setNotice(
        mode === 'upload_reel'
          ? `Built an Upload to Reel draft from "${candidate.title}". It waits for your approval there — nothing was published.`
          : `Saved "${candidate.title}" to materials with attribution: ${data.mediaSource.attribution}`
      );
    });

  const classified = classifyMediaUrl(url);
  const urlPlatform = lane === 'youtube' ? 'youtube' : 'instagram';
  const lanePreview =
    classified.platform === urlPlatform
      ? resolveRightsLane(urlPlatform, declaration)
      : null;

  const recordUrl = () =>
    run(async () => {
      const data = await apiFetchJson<{
        mediaSource: MediaSourceRecord;
        nextStep: string;
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/media-sources/url`, {
        method: 'POST',
        body: {
          url,
          declaration,
          title: urlTitle,
          creatorCredit,
          segmentStartSec: segStart === '' ? undefined : Number(segStart),
          segmentEndSec: segEnd === '' ? undefined : Number(segEnd),
        },
      });
      onWorkspaceUpdated(data.workspace);
      setNotice(`Recorded as ${data.mediaSource.allowedUse}. Next: ${data.nextStep}`);
    });

  const buildMeme = () =>
    run(async () => {
      const uploaded = memeImage ? await uploadMediaFile(workspace.id, memeImage.raw) : null;
      const data = await apiFetchJson<{
        mediaSource: MediaSourceRecord;
        uploadReel?: UploadReelRecord;
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/media-sources/meme-draft`, {
        method: 'POST',
        timeoutMs: 90_000,
        body: {
          templateId,
          topText,
          bottomText,
          filename: memeImage?.name,
          mimeType: memeImage?.mimeType,
          uploadId: uploaded?.uploadId,
        },
      });
      onWorkspaceUpdated(data.workspace);
      setNotice(
        data.uploadReel
          ? 'Meme draft built in Upload to Reel, waiting for your approval. Captions are preview overlay, not burned in yet.'
          : 'Meme format recorded with your captions. Upload your own template image to turn it into a draft.'
      );
    });

  const buildExcerpt = () =>
    run(async () => {
      if (!excerptFile) throw new Error('Upload the excerpt clip you already have first.');
      const uploaded = await uploadMediaFile(workspace.id, excerptFile.raw);
      const data = await apiFetchJson<{
        mediaSource: MediaSourceRecord;
        uploadReel: UploadReelRecord;
        warnings: string[];
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/media-sources/excerpt`, {
        method: 'POST',
        timeoutMs: 90_000,
        body: {
          filename: excerptFile.name,
          mimeType: excerptFile.mimeType,
          uploadId: uploaded.uploadId,
          sourceName,
          creditName: creditName || sourceName,
          sourceUrl,
          purpose,
          commentary,
          attested,
        },
      });
      onWorkspaceUpdated(data.workspace);
      setNotice(
        `Excerpt draft built in Upload to Reel, waiting for approval. Licence recorded as: ${data.mediaSource.licence}.${data.warnings.length ? ' ' + data.warnings.join(' ') : ''}`
      );
    });

  function onPickFile(
    e: ChangeEvent<HTMLInputElement>,
    setter: (f: { name: string; mimeType: string; raw: File; sizeBytes: number } | null) => void
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const validation = validateUploadMedia({ filename: file.name, mimeType: file.type, sizeBytes: file.size });
    if (!validation.ok) {
      setter(null);
      setError(validation.errors.join(' '));
      return;
    }
    setError(null);
    setter({ name: file.name, mimeType: file.type, raw: file, sizeBytes: file.size });
  }

  const selectedTemplate = templates.find((t) => t.id === templateId);

  return (
    <div className="space-y-6">
      <section className="border border-[#E5E7EB] p-5 bg-[#FFFFFF] space-y-4">
        <div className="border-b border-[#E5E7EB] pb-2 space-y-2">
          <h3 className="text-sm font-semibold text-[#111827] flex items-center gap-2">
            <Film className="w-4 h-4 text-[#4F46E5]" /> Find media
          </h3>
          <p className="text-xs text-[#4B5563]">
            Find clips you are allowed to use: stock video, your own or Creative Commons
            YouTube, your Instagram originals, meme templates, and clips you already have for
            meme/commentary. Every result shows its licence (or “licence unknown”) and what you
            may do with it. Reference-only links can never become reel footage, and nothing
            posts automatically.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {LANES.map((item) => {
            const Icon = item.icon;
            const active = lane === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setLane(item.id)}
                className={`inline-flex min-h-11 items-center gap-1.5 px-3 py-1.5 font-medium border cursor-pointer text-xs ${
                  active
                    ? 'bg-[#4F46E5] text-[#FFFFFF] border-[#4F46E5] font-semibold'
                    : 'bg-[#F1F1F4] text-[#111827] border-[#D1D5DB] hover:border-[#4F46E5] hover:text-[#4F46E5]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {item.label}
              </button>
            );
          })}
        </div>

        {notice && (
          <p className="font-mono border border-[#D1D5DB] bg-[#F7F7F8] p-2 text-xs text-[#111827]">{notice}</p>
        )}
        {error && (
          <p role="alert" className="font-mono border border-[#4F46E5] bg-[#F1F1F4] p-2 text-xs text-[#111827]">
            {plainError(error)}
          </p>
        )}

        {lane === 'stock' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                className={inputCls}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search stock clips, e.g. city night traffic"
                aria-label="Stock search phrase"
              />
              <select
                className="px-3 py-2 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] text-xs"
                value={stockKind}
                onChange={(e) => setStockKind(e.target.value as 'video' | 'image')}
                aria-label="Stock media kind"
              >
                <option value="video">Video</option>
                <option value="image">Image</option>
              </select>
              <button type="button" className={primaryBtn} disabled={busy || !query.trim()} onClick={searchStock}>
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                Search
              </button>
            </div>
            {stockNotes.map((n) => (
              <p key={n} className="text-[11px] font-mono text-[#6B7280]">{n}</p>
            ))}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {results.map((r) => (
                <div key={r.id} className="border border-[#E5E7EB] bg-[#F7F7F8] p-3 text-xs space-y-2">
                  {r.mediaType === 'video' ? (
                    <video src={r.mediaUrl} controls preload="metadata" className="w-full h-40 object-cover bg-[#F7F7F8]" />
                  ) : (
                    <img src={r.mediaUrl} alt={r.title} className="w-full h-40 object-cover bg-[#F7F7F8]" />
                  )}
                  <p className="font-semibold text-[#111827]">{r.title}</p>
                  <p className="font-mono text-[11px] text-[#4F46E5]">
                    {r.provider} · {r.licence}
                    {r.licenceVerified ? '' : ' (not verified)'}
                  </p>
                  <p className="text-[11px] text-[#4B5563]">{r.attribution}</p>
                  <p className="text-[11px] text-[#6B7280]">Allowed: use as footage</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={ghostBtn} disabled={busy} onClick={() => importStock(r, 'material')}>
                      Save to materials
                    </button>
                    <button type="button" className={ghostBtn} disabled={busy} onClick={() => importStock(r, 'upload_reel')}>
                      <Clapperboard className="w-3.5 h-3.5" /> Use in Upload to Reel
                    </button>
                    <a href={r.sourcePageUrl} target="_blank" rel="noreferrer" className={ghostBtn}>
                      <ExternalLink className="w-3.5 h-3.5" /> Source page
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {(lane === 'youtube' || lane === 'instagram') && (
          <div className="space-y-3 text-xs">
            <p className="text-[#4B5563]">
              {lane === 'youtube'
                ? 'Paste a YouTube watch/Shorts URL and declare the rights. Your own or Creative Commons videos are recorded as import-pending: ProofCut cannot download from YouTube here, so you supply the file in Upload to Reel. Someone else\u2019s video is style reference only.'
                : 'Paste an Instagram reel URL and declare the rights. ProofCut never scrapes Instagram: your own reels arrive by uploading the original file; other creators\u2019 reels are reference links only.'}
            </p>
            <div>
              <label className={labelCls} htmlFor="media-url">{lane === 'youtube' ? 'YouTube URL' : 'Instagram reel URL'}</label>
              <input id="media-url" className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)}
                placeholder={lane === 'youtube' ? 'https://www.youtube.com/watch?v=…' : 'https://www.instagram.com/reel/…'} />
              {url.trim() && classified.platform !== urlPlatform && (
                <p className="text-[11px] font-mono text-[#4F46E5] mt-1">
                  That does not look like a {lane === 'youtube' ? 'YouTube' : 'Instagram'} video URL.
                </p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls} htmlFor="rights-declaration">Rights declaration (required)</label>
                <select id="rights-declaration" className={inputCls} value={declaration}
                  onChange={(e) => setDeclaration(e.target.value as RightsDeclaration)}>
                  <option value="reference_only">Reference only — someone else\u2019s, style learning</option>
                  <option value="own">My own video</option>
                  {lane === 'youtube' && (
                    <option value="creative_commons">Creative Commons licensed</option>
                  )}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="url-title">Title (optional)</label>
                <input id="url-title" className={inputCls} value={urlTitle} onChange={(e) => setUrlTitle(e.target.value)} />
              </div>
              <div>
                <label className={labelCls} htmlFor="creator-credit">Creator credit (for attribution)</label>
                <input id="creator-credit" className={inputCls} value={creatorCredit} onChange={(e) => setCreatorCredit(e.target.value)} />
              </div>
              {lane === 'youtube' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelCls} htmlFor="seg-start">Segment start (s)</label>
                    <input id="seg-start" className={inputCls} type="number" min="0" value={segStart} onChange={(e) => setSegStart(e.target.value)} />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="seg-end">Segment end (s)</label>
                    <input id="seg-end" className={inputCls} type="number" min="0" value={segEnd} onChange={(e) => setSegEnd(e.target.value)} />
                  </div>
                </div>
              )}
            </div>
            {lanePreview && (
              <p className="font-mono border border-[#D1D5DB] bg-[#F7F7F8] p-2 text-[#111827]">
                Allowed use: {lanePreview.allowedUse} · {lanePreview.nextStep}
              </p>
            )}
            <button type="button" className={primaryBtn} disabled={busy || !url.trim()} onClick={recordUrl}>
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Record source
            </button>
          </div>
        )}

        {lane === 'meme' && (
          <div className="space-y-3 text-xs">
            <div>
              <label className={labelCls} htmlFor="meme-template">Meme template format</label>
              <select id="meme-template" className={inputCls} value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name} — {t.category}</option>
                ))}
              </select>
            </div>
            {selectedTemplate && (
              <div className="border border-[#E5E7EB] bg-[#F7F7F8] p-3 space-y-1">
                <p className="text-[#1F2937]">{selectedTemplate.whatItDoes}</p>
                <p className="text-[#4B5563]">{selectedTemplate.whenToUseIt}</p>
                <p className="font-mono text-[11px] text-[#4F46E5]">
                  Licence: {selectedTemplate.licence} (not verified)
                </p>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls} htmlFor="meme-top">{selectedTemplate?.topSlotLabel ?? 'Top text'}</label>
                <input id="meme-top" className={inputCls} value={topText} onChange={(e) => setTopText(e.target.value)} placeholder="How you think savings grow" />
              </div>
              <div>
                <label className={labelCls} htmlFor="meme-bottom">{selectedTemplate?.bottomSlotLabel ?? 'Bottom text'}</label>
                <input id="meme-bottom" className={inputCls} value={bottomText} onChange={(e) => setBottomText(e.target.value)} placeholder="Your bank balance vs inflation" />
              </div>
            </div>
            <div>
              <label className={labelCls} htmlFor="meme-image">Your template image (optional, PNG/JPG/WebP/HEIC/GIF, max 3 GB)</label>
              <input id="meme-image" type="file" accept="image/png,image/jpeg,image/webp,image/heic,image/heif,image/gif,.heic,.heif,.gif" className={inputCls}
                onChange={(e) => onPickFile(e, setMemeImage)} />
              {memeImage && <p className="text-[12px] text-[#065F46] mt-1" role="status">✓ {memeImage.name} · {formatUploadMb(memeImage.sizeBytes)}</p>}
            </div>
            <button type="button" className={primaryBtn} disabled={busy || !templateId} onClick={buildMeme}>
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {memeImage ? 'Build meme draft' : 'Record meme format'}
            </button>
          </div>
        )}

        {lane === 'excerpt' && (
          <div className="space-y-3 text-xs">
            <p className="text-[#4B5563]">
              Anime/movie scene or a creator meme moment you already have? Upload the excerpt
              yourself — ProofCut has no downloader and no library of third-party clips. Name the
              source, add your own transformative commentary, and attest that you checked rights
              and harmfulness yourself. Licence is recorded as
              “third-party excerpt — rights not verified, user-attested fair use”.
              Keep it short (guidance: under 15s). Approval gate applies, auto-publish OFF.
            </p>
            <div>
              <label className={labelCls} htmlFor="excerpt-file">Excerpt clip you already have (video/image incl. MKV/AVI, max 3 GB)</label>
              <input id="excerpt-file" type="file" accept={UPLOAD_ACCEPT}
                className={inputCls} onChange={(e) => onPickFile(e, setExcerptFile)} />
              {excerptFile && <p className="text-[12px] text-[#065F46] mt-1" role="status">✓ {excerptFile.name} · {formatUploadMb(excerptFile.sizeBytes)}</p>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls} htmlFor="excerpt-source">Source name (show / film / creator) *</label>
                <input id="excerpt-source" className={inputCls} value={sourceName} onChange={(e) => setSourceName(e.target.value)} />
              </div>
              <div>
                <label className={labelCls} htmlFor="excerpt-url">Source link *</label>
                <input id="excerpt-url" className={inputCls} value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://…" />
              </div>
              <div>
                <label className={labelCls} htmlFor="excerpt-purpose">Purpose *</label>
                <select id="excerpt-purpose" className={inputCls} value={purpose}
                  onChange={(e) => setPurpose(e.target.value as typeof purpose)}>
                  <option value="meme">Meme</option>
                  <option value="commentary">Commentary</option>
                  <option value="criticism">Criticism / review</option>
                </select>
              </div>
            </div>
            <div>
              <label className={labelCls} htmlFor="excerpt-credit">Credit (creator / organisation, small font at bottom)</label>
              <input id="excerpt-credit" className={inputCls} value={creditName} onChange={(e) => setCreditName(e.target.value)} placeholder={sourceName || 'Creator / organisation name'} />
              <p className="text-[11px] text-[#6B7280] mt-1">
                Shown as a small-font bottom overlay and in the description with the source link.
                Credit is attribution, not permission — permission comes from your own footage, a
                Creative Commons licence, client authorization, or your attested fair-use check below.
              </p>
            </div>
            <div>
              <label className={labelCls} htmlFor="excerpt-commentary">Your transformative commentary / caption *</label>
              <textarea id="excerpt-commentary" className={inputCls} rows={3} value={commentary}
                onChange={(e) => setCommentary(e.target.value)}
                placeholder="Your own take that transforms the excerpt — not a bare re-upload." />
            </div>
            <label className="flex items-start gap-2 border border-[#D1D5DB] bg-[#F7F7F8] p-3 cursor-pointer">
              <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)}
                className="mt-0.5 accent-[#4F46E5]" />
              <span className="text-[#1F2937]">
                <ShieldAlert className="w-3.5 h-3.5 inline text-[#4F46E5] mr-1" />
                I attest that I have checked the rights and harmfulness of using this excerpt
                myself and take responsibility for it. ProofCut has not verified rights and does
                not clear this excerpt.
              </span>
            </label>
            <button type="button" className={primaryBtn} disabled={busy || !excerptFile || !attested} onClick={buildExcerpt}>
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Build excerpt draft
            </button>
          </div>
        )}
      </section>

      <section className="border border-[#E5E7EB] p-5 bg-[#FFFFFF] space-y-3">
        <h3 className="text-sm font-semibold text-[#111827] border-b border-[#E5E7EB] pb-2">
          Media you have saved ({records.length})
        </h3>
        {records.length === 0 ? (
          <EmptyState
            title="Nothing saved yet"
            detail="Search stock clips above, paste a YouTube or Instagram link and say whose it is, pick a meme template, or add a clip you already have. Saved media keeps its licence and credit with it."
            example="Example: search “morning run”, pick a clip, and turn it into a reel draft."
          />
        ) : (
          <div className="space-y-2">
            {records.map((r) => (
              <div key={r.id} className="border border-[#E5E7EB] bg-[#F7F7F8] p-3 text-xs space-y-1">
                <p className="font-semibold text-[#111827]">
                  {r.title}{' '}
                  <span className="font-mono text-[11px] text-[#4F46E5]">
                    {r.platform} · {r.allowedUse} · {r.status}
                  </span>
                </p>
                <p className="text-[11px] text-[#4B5563]">{r.attribution}</p>
                {r.segmentStartSec != null && (
                  <p className="font-mono text-[11px] text-[#6B7280]">
                    Segment {r.segmentStartSec}s–{r.segmentEndSec}s
                  </p>
                )}
                {r.topCaption && (
                  <p className="text-[11px] text-[#4B5563]">“{r.topCaption}” / “{r.bottomCaption}”</p>
                )}
                {r.notes.map((n) => (
                  <p key={n} className="text-[11px] text-[#6B7280]">{n}</p>
                ))}
                <div className="flex flex-wrap gap-2 pt-1">
                  {r.sourceUrl && (
                    <a href={r.sourceUrl} target="_blank" rel="noreferrer" className={ghostBtn}>
                      <ExternalLink className="w-3.5 h-3.5" /> Source
                    </a>
                  )}
                  {r.uploadReelId && (
                    <button type="button" className={ghostBtn} onClick={onOpenUploadToReel}>
                      <Clapperboard className="w-3.5 h-3.5" /> Open the draft
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
