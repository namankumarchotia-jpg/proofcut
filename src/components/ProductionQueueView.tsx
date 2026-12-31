import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Calendar,
  Crop,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  Palette,
  Pause,
  Play,
  Briefcase,
  Clapperboard,
  Film,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  BrandKit,
  CreatorWorkspace,
  KaraokeCaptionStyleId,
  ProviderProbeResult,
  ScheduledPostItem,
} from '../types/studio';
import { GEMINI_TTS_VOICES } from '../lib/audioProcessing';
import { formatInr, formatUsd } from '../lib/costCalculator';
import { apiFetchJson, formatApiErrorForUi, uploadMediaFile } from '../lib/apiClient';
import { UPLOAD_ACCEPT, formatUploadMb, validateUploadMedia } from '../lib/uploadReel';
import { intakeGateForUpload } from '../lib/batch28Wiring';
import { UploadToReelView } from './UploadToReelView';
import { DesktopLocalVideo } from './DesktopLocalVideo';
import { AgencyClientsView } from './AgencyClientsView';
import { ModesPanel } from './ModesPanel';
import {
  KARAOKE_STYLE_LIST,
  computeReframeCropBox,
  createDefaultBrandKit,
} from '../lib/desktopFeatures';

import type { ProofCutMode } from '../lib/personalMode';
import { PRODUCTION_SUBTABS, countDraftsWaiting, productionSubTab, type ProductionSubTabId as SubTabId } from '../lib/uxNav';
import { EmptyState } from './UxHelpers';

interface ProductionQueueViewProps {
  workspace: CreatorWorkspace;
  mode?: ProofCutMode;
  initialSubTab?: SubTabId;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
  onOpenRunInStudio: (runId: string) => void;
  onNavigateTab: (tab: 'setup' | 'voice' | 'studio') => void;
}

export function ProductionQueueView({
  workspace,
  mode = 'agency',
  initialSubTab = 'upload',
  onWorkspaceUpdated,
  onOpenRunInStudio,
  onNavigateTab,
}: ProductionQueueViewProps) {
  const [subTab, setSubTab] = useState<SubTabId>(initialSubTab);

  const brandKit = workspace.brandKit ?? createDefaultBrandKit();
  const batchQueue = workspace.batchQueue ?? [];
  const savedReels = workspace.savedReels ?? [];
  const savedReelsEnabled = workspace.savedReelsEnabled === true;
  const reframedClips = workspace.reframedClips ?? [];
  const scheduledPosts = workspace.scheduledPosts ?? [];

  // ── Batch Queue state ──────────────────────────────────────────────────────
  const [batchTopicsText, setBatchTopicsText] = useState('');
  const [batchSourceType, setBatchSourceType] = useState<'topic_prompt' | 'long_video_transcript'>('topic_prompt');
  const [batchVoiceover, setBatchVoiceover] = useState(true);
  const [batchVoiceName, setBatchVoiceName] = useState(workspace.voiceProfile.ttsVoiceName || 'Charon');
  const [batchCaptionStyle, setBatchCaptionStyle] = useState<KaraokeCaptionStyleId>(
    brandKit.defaultCaptionStyle
  );
  const [batchBusy, setBatchBusy] = useState(false);
  const [processingJobId, setProcessingJobId] = useState<string | null>(null);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);

  // ── 9:16 Reframe state ─────────────────────────────────────────────────────
  const [reframeFile, setReframeFile] = useState<{
    name: string;
    mimeType: string;
    raw: File;
    sizeBytes: number;
    dataUrl: string;
    naturalW: number;
    naturalH: number;
    isImage: boolean;
  } | null>(null);
  const [subjectX, setSubjectX] = useState(50); // 0..100%
  const [subjectY, setSubjectY] = useState(45); // 0..100%
  const [reframeBusy, setReframeBusy] = useState(false);
  const [reframeNotice, setReframeNotice] = useState<string | null>(null);
  const [reframeError, setReframeError] = useState<string | null>(null);
  const reframeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // ── Brand Kit state ────────────────────────────────────────────────────────
  const [kitForm, setKitForm] = useState<BrandKit>(brandKit);
  const [kitBusy, setKitBusy] = useState(false);
  const [kitNotice, setKitNotice] = useState<string | null>(null);

  useEffect(() => {
    setKitForm(workspace.brandKit ?? createDefaultBrandKit());
  }, [workspace.brandKit]);

  // ── Saved Reels Reference state ────────────────────────────────────────────
  const [refTitle, setRefTitle] = useState('');
  const [refHandle, setRefHandle] = useState('');
  const [refUrl, setRefUrl] = useState('');
  const [refHookNote, setRefHookNote] = useState('');
  const [refPacingNote, setRefPacingNote] = useState('');
  const [refWhySaved, setRefWhySaved] = useState('');
  const [savedBusy, setSavedBusy] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // ── Schedule (Buffer / Manual Handover) state ──────────────────────────────
  const [bufferStatus, setBufferStatus] = useState<ProviderProbeResult | null>(null);
  const [schedRunId, setSchedRunId] = useState(
    workspace.reelRuns.find((r) => r.id !== 'run-calibration-fail')?.id ?? workspace.reelRuns[0]?.id ?? ''
  );
  const [schedPlatform, setSchedPlatform] = useState<'Instagram Reels' | 'YouTube Shorts'>('Instagram Reels');
  const [schedDateTime, setSchedDateTime] = useState(() => {
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10);
    return `${tomorrow} 22:30 IST`;
  });
  const [schedCaption, setSchedCaption] = useState(() => {
    const first =
      workspace.reelRuns.find((r) => r.id !== 'run-calibration-fail') ?? workspace.reelRuns[0];
    return first?.caption ?? '';
  });
  const [schedNotes, setSchedNotes] = useState('');
  const [schedBusy, setSchedBusy] = useState(false);
  const [schedNotice, setSchedNotice] = useState<string | null>(null);
  const [schedError, setSchedError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/providers/status?keySource=${encodeURIComponent(workspace.geminiKeySource ?? 'platform')}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active || !Array.isArray(d.providers)) return;
        const buf = (d.providers as ProviderProbeResult[]).find((p) => p.id === 'buffer');
        if (buf) setBufferStatus(buf);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [workspace.geminiKeySource]);

  useEffect(() => {
    const found = workspace.reelRuns.find((r) => r.id === schedRunId);
    if (found) setSchedCaption(found.caption);
  }, [schedRunId, workspace.reelRuns]);

  // Draw live 9:16 crop guide preview canvas whenever focal point changes
  useEffect(() => {
    const canvas = reframeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    ctx.fillStyle = '#141414';
    ctx.fillRect(0, 0, cw, ch);

    const drawGuide = (srcW: number, srcH: number, drawSource?: () => void) => {
      if (drawSource) {
        drawSource();
      } else {
        // Clean 16:9 wireframe placeholder when no file uploaded yet
        ctx.strokeStyle = '#525252';
        ctx.lineWidth = 1;
        ctx.strokeRect(12, 12, cw - 24, ch - 24);
        ctx.fillStyle = '#A3A3A3';
        ctx.font = '12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('16:9 Source Preview (upload video or image to reframe)', cw / 2, ch / 2);
      }

      const crop = computeReframeCropBox(srcW, srcH, subjectX / 100, subjectY / 100);
      const scaleX = cw / srcW;
      const scaleY = ch / srcH;
      const rx = crop.x * scaleX;
      const ry = crop.y * scaleY;
      const rw = crop.width * scaleX;
      const rh = crop.height * scaleY;

      // Darken outside 9:16 crop region
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.fillRect(0, 0, rx, ch);
      ctx.fillRect(rx + rw, 0, cw - (rx + rw), ch);
      ctx.fillRect(rx, 0, rw, ry);
      ctx.fillRect(rx, ry + rh, rw, ch - (ry + rh));

      // Crisp 9:16 crop frame in the indigo accent
      ctx.strokeStyle = '#B92C14';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);

      // Subject focal-point crosshair
      const fx = (subjectX / 100) * cw;
      const fy = (subjectY / 100) * ch;
      ctx.strokeStyle = '#B92C14';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(fx, fy, 10, 0, Math.PI * 2);
      ctx.moveTo(fx - 15, fy);
      ctx.lineTo(fx + 15, fy);
      ctx.moveTo(fx, fy - 15);
      ctx.lineTo(fx, fy + 15);
      ctx.stroke();

      ctx.fillStyle = '#B92C14';
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `9:16 CROP ${crop.width}x${crop.height} · FOCAL (${subjectX}%, ${subjectY}%)`,
        Math.max(8, Math.min(cw - 240, rx + 6)),
        Math.max(18, ry + 16)
      );
    };

    if (reframeFile?.isImage) {
      const img = new Image();
      img.onload = () => {
        drawGuide(img.naturalWidth || 1920, img.naturalHeight || 1080, () => {
          ctx.drawImage(img, 0, 0, cw, ch);
        });
      };
      img.src = reframeFile.dataUrl;
    } else {
      drawGuide(reframeFile?.naturalW || 1920, reframeFile?.naturalH || 1080);
    }
  }, [reframeFile, subjectX, subjectY, subTab]);

  // ── Batch Queue Handlers ───────────────────────────────────────────────────
  async function handleAddBatchJobs(e: FormEvent) {
    e.preventDefault();
    if (!batchTopicsText.trim()) return;
    setBatchBusy(true);
    setBatchError(null);
    setBatchNotice(null);
    try {
      const data = await apiFetchJson<{ addedJobs: unknown[]; workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/batch-queue`,
        {
          method: 'POST',
          body: {
            topicsText: batchTopicsText,
            sourceType: batchSourceType,
            includeVoiceover: batchVoiceover,
            ttsVoiceName: batchVoiceName,
            captionStyle: batchCaptionStyle,
          },
        }
      );
      onWorkspaceUpdated(data.workspace);
      setBatchTopicsText('');
      setBatchNotice(`Queued ${data.addedJobs.length} job(s). Process one at a time below.`);
    } catch (err) {
      setBatchError(formatApiErrorForUi(err));
    } finally {
      setBatchBusy(false);
    }
  }

  async function handleProcessNextJob(specificJobId?: string) {
    setProcessingJobId(specificJobId ?? 'next');
    setBatchError(null);
    setBatchNotice(null);
    try {
      const data = await apiFetchJson<{
        job: { title: string; status: string; statusMessage: string };
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/batch-queue/process-next`, {
        method: 'POST',
        timeoutMs: 95_000,
        body: { jobId: specificJobId, forceResume: Boolean(specificJobId) },
      });
      onWorkspaceUpdated(data.workspace);
      setBatchNotice(`${data.job.title}: ${data.job.statusMessage}`);
    } catch (err) {
      setBatchError(formatApiErrorForUi(err));
      // Refresh workspace so paused_quota / failed job status stays visible immediately
      const wsResp = await fetch(`/api/creators/${workspace.id}`).catch(() => null);
      if (wsResp?.ok) {
        const wsData = await wsResp.json().catch(() => null);
        if (wsData?.workspace) onWorkspaceUpdated(wsData.workspace);
      }
    } finally {
      setProcessingJobId(null);
    }
  }

  async function handleToggleQueuePause() {
    setBatchError(null);
    const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
      `/api/creators/${workspace.id}/batch-queue/pause`,
      { method: 'POST', body: { paused: !workspace.batchQueuePaused } }
    );
    onWorkspaceUpdated(data.workspace);
  }

  async function handleRetryBatchJob(jobId: string) {
    setBatchError(null);
    const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
      `/api/creators/${workspace.id}/batch-queue/${jobId}/retry`,
      { method: 'POST' }
    );
    onWorkspaceUpdated(data.workspace);
    setBatchNotice('Job re-queued. Click "Process Next Job" or "Run" to retry.');
  }

  async function handleDeleteBatchJob(jobId: string) {
    const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
      `/api/creators/${workspace.id}/batch-queue/${jobId}`,
      { method: 'DELETE' }
    );
    onWorkspaceUpdated(data.workspace);
  }

  // ── 9:16 Reframe Handlers ──────────────────────────────────────────────────
  function handleReframeFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setReframeError(null);
    setReframeNotice(null);
    const validation = validateUploadMedia({ filename: file.name, mimeType: file.type, sizeBytes: file.size });
    // Batch 28: strict intake audit on the reframe path too.
    const intake = intakeGateForUpload({ filename: file.name, mimeType: file.type, sizeBytes: file.size });
    if (!validation.ok || !validation.kind || !intake.allowed) {
      setReframeFile(null);
      setReframeError([...validation.errors, ...intake.blocks].join(' '));
      return;
    }
    if (intake.warns.length) setReframeNotice(intake.disclosure);
    const isImage = validation.kind === 'image';
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (isImage) {
        const img = new Image();
        img.onload = () => {
          setReframeFile({
            name: file.name,
            mimeType: file.type || 'image/png',
            raw: file,
            sizeBytes: file.size,
            dataUrl,
            naturalW: img.naturalWidth || 1920,
            naturalH: img.naturalHeight || 1080,
            isImage: true,
          });
        };
        img.src = dataUrl;
      } else {
        setReframeFile({
          name: file.name,
          mimeType: file.type || 'video/mp4',
          raw: file,
          sizeBytes: file.size,
          dataUrl,
          naturalW: 1920,
          naturalH: 1080,
          isImage: false,
        });
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleRunFfmpegReframe() {
    if (!reframeFile) {
      setReframeError('Choose a video or image file first.');
      return;
    }
    // Batch 28: re-audit before upload — blocked files never upload.
    const intake = intakeGateForUpload({ filename: reframeFile.name, mimeType: reframeFile.mimeType, sizeBytes: reframeFile.sizeBytes });
    if (!intake.allowed) {
      setReframeError(intake.blocks.join(' '));
      return;
    }
    setReframeBusy(true);
    setReframeError(null);
    setReframeNotice(intake.warns.length ? intake.disclosure : null);
    try {
      const uploaded = await uploadMediaFile(workspace.id, reframeFile.raw);
      const data = await apiFetchJson<{
        clip: { sourceFilename: string; trackingHonestNote: string; outputWidth: number; outputHeight: number };
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/reframe-video`, {
        method: 'POST',
        timeoutMs: 120_000,
        body: {
          filename: reframeFile.name,
          mimeType: reframeFile.mimeType,
          uploadId: uploaded.uploadId,
          subjectXNorm: subjectX / 100,
          subjectYNorm: subjectY / 100,
          addToMaterials: true,
        },
      });
      onWorkspaceUpdated(data.workspace);
      setReframeNotice(`Reframed "${data.clip.sourceFilename}" to ${data.clip.outputWidth}x${data.clip.outputHeight} via local FFmpeg.`);
    } catch (err) {
      setReframeError(formatApiErrorForUi(err));
    } finally {
      setReframeBusy(false);
    }
  }

  // ── Brand Kit & Saved Reels Handlers ───────────────────────────────────────
  async function handleSaveBrandKit(e: FormEvent) {
    e.preventDefault();
    setKitBusy(true);
    setKitNotice(null);
    try {
      const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/brand-kit`,
        { method: 'PUT', body: kitForm }
      );
      onWorkspaceUpdated(data.workspace);
      setKitNotice('Saved per-creator Brand Kit. Applied to Studio previews and all new reels.');
    } finally {
      setKitBusy(false);
    }
  }

  async function handleToggleSavedReels(enabled: boolean) {
    setSavedBusy(true);
    setSavedNotice(null);
    try {
      const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/saved-reels/toggle`,
        { method: 'PUT', body: { enabled } }
      );
      onWorkspaceUpdated(data.workspace);
      setSavedNotice(
        enabled
          ? 'Saved Reels style reference is ON for future runs (local manual notes only — never scrapes Instagram).'
          : 'Saved Reels style reference is OFF — zero saved-reel data will be used.'
      );
    } finally {
      setSavedBusy(false);
    }
  }

  async function handleAddSavedReel(e: FormEvent) {
    e.preventDefault();
    if (!refTitle.trim() || !refHookNote.trim()) return;
    setSavedBusy(true);
    setSavedNotice(null);
    try {
      const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/saved-reels`,
        {
          method: 'POST',
          body: {
            title: refTitle.trim(),
            creatorHandle: refHandle.trim() || '@saved_note',
            sourceUrl: refUrl.trim() || undefined,
            hookNote: refHookNote.trim(),
            pacingNote: refPacingNote.trim() || 'Quiet night cuts',
            whySaved: refWhySaved.trim() || 'Strong 2-second visual hook',
          },
        }
      );
      onWorkspaceUpdated(data.workspace);
      setRefTitle('');
      setRefHandle('');
      setRefUrl('');
      setRefHookNote('');
      setRefPacingNote('');
      setRefWhySaved('');
      setSavedNotice('Added local saved-reel style reference.');
    } finally {
      setSavedBusy(false);
    }
  }

  async function handleDeleteSavedReel(refId: string) {
    const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
      `/api/creators/${workspace.id}/saved-reels/${refId}`,
      { method: 'DELETE' }
    );
    onWorkspaceUpdated(data.workspace);
  }

  // ── Schedule Handlers ──────────────────────────────────────────────────────
  async function handleCreateScheduleItem(e: FormEvent) {
    e.preventDefault();
    if (!schedRunId || !schedDateTime.trim()) return;
    setSchedBusy(true);
    setSchedError(null);
    setSchedNotice(null);
    try {
      const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/schedule`,
        {
          method: 'POST',
          body: {
            reelRunId: schedRunId,
            platform: schedPlatform,
            scheduledDateTimeIst: schedDateTime.trim(),
            caption: schedCaption.trim(),
            notes: schedNotes.trim() || undefined,
          },
        }
      );
      onWorkspaceUpdated(data.workspace);
      setSchedNotes('');
      setSchedNotice('Added to Manual Handover schedule queue (Auto-publish remains OFF).');
    } catch (err) {
      setSchedError(formatApiErrorForUi(err));
    } finally {
      setSchedBusy(false);
    }
  }

  async function handleUpdateScheduleStatus(itemId: string, status: ScheduledPostItem['status']) {
    const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
      `/api/creators/${workspace.id}/schedule/${itemId}`,
      { method: 'PUT', body: { status } }
    );
    onWorkspaceUpdated(data.workspace);
  }

  async function handleDeleteScheduleItem(itemId: string) {
    const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
      `/api/creators/${workspace.id}/schedule/${itemId}`,
      { method: 'DELETE' }
    );
    onWorkspaceUpdated(data.workspace);
  }

  const queuedCount = batchQueue.filter((j) => j.status === 'queued').length;

  return (
    <div className="space-y-6">
      {/* Sub-navigation: plain job labels, counts where they help */}
      <div className="space-y-3 border-b border-[#C6CCE4] pb-3">
        <div>
          <h2 className="text-base font-semibold text-[#171A2E]">Your videos &amp; drafts — {workspace.handle}</h2>
          <p className="text-sm text-[#454B66]">{productionSubTab(subTab).subtitle}. Drafts wait for your approval — nothing posts automatically.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs" role="tablist" aria-label="Your videos and drafts">
          {PRODUCTION_SUBTABS.map((item) => {
            const counts: Partial<Record<SubTabId, number>> = {
              batch: batchQueue.length,
              upload: (workspace.uploadReels ?? []).filter((r) => r.status === 'pending_approval').length,
              agency: (workspace.agencyClipDrafts ?? []).filter(
                (c) => c.status === 'pending_internal_approval' || c.status === 'pending_client_approval'
              ).length,
              reframe: reframedClips.length,
              schedule: scheduledPosts.length,
            };
            const count = counts[item.id] ?? 0;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={item.subtitle}
                onClick={() => setSubTab(item.id)}
                className={`inline-flex min-h-11 items-center gap-1.5 border px-3 py-2 font-medium transition-colors ${
                  active
                    ? 'border-[#B92C14] bg-[#B92C14] font-semibold text-[#FFFFFF]'
                    : 'border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14]'
                }`}
              >
                {item.label}
                {count > 0 && (
                  <span className={`inline-flex min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold ${active ? 'bg-[#E7EAF6] text-[#B92C14]' : 'bg-[#B92C14] text-[#FFFFFF]'}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {countDraftsWaiting(workspace).total > 0 && subTab !== 'upload' && subTab !== 'agency' && (
          <p className="text-xs text-[#B92C14]">
            {countDraftsWaiting(workspace).total} draft(s) are waiting for approval — open “Turn my video into a reel” or “Clip a client’s video” to decide. Download unlocks after approval.
          </p>
        )}
      </div>

      {/* ── SUB-TAB 1: BATCH QUEUE ───────────────────────────────────────────── */}
      {subTab === 'batch' && (
        <div className="space-y-6">
          <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[#C6CCE4] pb-2">
              <div>
                <h3 className="text-sm font-semibold text-[#171A2E]">
                  Add Multiple Topics or Long-Video Notes to Batch Queue
                </h3>
                <p className="text-xs text-[#454B66]">
                  Jobs run one at a time under your workspace cost caps ({formatUsd(workspace.costLimits.maxPerReelUsd)}/reel · {formatUsd(workspace.costLimits.maxDailyUsd)}/day). Pauses cleanly on HTTP 429 quota or cap hits — never drops a job or fakes a clip.
                </p>
              </div>
              <span className={`text-xs font-mono ${workspace.batchQueuePaused ? 'text-[#454B66]' : 'text-[#B92C14]'}`}>
                Queue: {workspace.batchQueuePaused ? '[PAUSED]' : '[READY]'} · {queuedCount} queued
              </span>
            </div>

            <form onSubmit={handleAddBatchJobs} className="space-y-3 text-xs">
              <div>
                <label htmlFor="batch-topics-input" className="block font-medium text-[#171A2E] mb-1">
                  Topics / long-video moments (one job per line)
                </label>
                <textarea
                  id="batch-topics-input"
                  rows={4}
                  value={batchTopicsText}
                  onChange={(e) => setBatchTopicsText(e.target.value)}
                  placeholder={
                    'Why checking your phone at 1:15 AM resets your whole brain\nStarting from 3 followers without pretending to be an expert\nHostel corridor silence after everyone finally sleeps'
                  }
                  className="w-full px-3 py-2 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] placeholder:text-[#4E5570] font-mono text-xs focus:outline-none focus:border-[#B92C14]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="batch-source-type" className="block font-medium text-[#454B66] mb-1">
                    Input Type
                  </label>
                  <select
                    id="batch-source-type"
                    value={batchSourceType}
                    onChange={(e) =>
                      setBatchSourceType(e.target.value as 'topic_prompt' | 'long_video_transcript')
                    }
                    className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                  >
                    <option value="topic_prompt">Topic / Short Brief</option>
                    <option value="long_video_transcript">Long Video Transcript / Note</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="batch-karaoke-style" className="block font-medium text-[#454B66] mb-1">
                    Karaoke Caption Style
                  </label>
                  <select
                    id="batch-karaoke-style"
                    value={batchCaptionStyle}
                    onChange={(e) => setBatchCaptionStyle(e.target.value as KaraokeCaptionStyleId)}
                    className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                  >
                    {KARAOKE_STYLE_LIST.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="batch-voice-select" className="block font-medium text-[#454B66] mb-1">
                    Gemini TTS Voice
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      id="batch-voice-select"
                      value={batchVoiceName}
                      disabled={!batchVoiceover}
                      onChange={(e) => setBatchVoiceName(e.target.value)}
                      className="flex-1 px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] disabled:opacity-40 focus:outline-none focus:border-[#B92C14]"
                    >
                      {GEMINI_TTS_VOICES.map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1 whitespace-nowrap text-[#20243A]">
                      <input
                        type="checkbox"
                        checked={batchVoiceover}
                        onChange={(e) => setBatchVoiceover(e.target.checked)}
                      />
                      <span>VO</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={batchBusy || !batchTopicsText.trim()}
                  title={!batchTopicsText.trim() ? 'Type at least one topic above first.' : batchBusy ? 'Adding to the queue…' : undefined}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {batchBusy ? 'Adding...' : 'Add to Batch Queue'}
                </button>
                <button
                  type="button"
                  onClick={() => handleProcessNextJob()}
                  disabled={Boolean(processingJobId) || queuedCount === 0 || workspace.systemPaused}
                  title={workspace.systemPaused ? 'System is paused — resume in the top bar to run jobs.' : queuedCount === 0 ? 'Queue is empty — add topics first.' : processingJobId ? 'A job is already running.' : undefined}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] disabled:opacity-40 cursor-pointer"
                >
                  {processingJobId ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  {processingJobId ? 'Processing 1 Job...' : `Process Next Job (${queuedCount} queued)`}
                </button>
                <button
                  type="button"
                  onClick={handleToggleQueuePause}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
                >
                  {workspace.batchQueuePaused ? (
                    <>
                      <Play className="w-3.5 h-3.5" /> Resume Queue
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Pause Queue
                    </>
                  )}
                </button>
              </div>
            </form>

            {batchNotice && (
              <p role="status" className="text-xs font-mono border border-[#8B93B8] bg-[#E7EAF6] p-2.5 text-[#171A2E]">
                {batchNotice}
              </p>
            )}
            {batchError && (
              <p role="alert" className="text-xs font-mono border border-[#B92C14] bg-[#DDE2F2] p-2.5 text-[#171A2E]">
                <span className="text-[#B92C14]">[QUEUE PAUSED / NOTICE]</span> {batchError}
              </p>
            )}
          </section>

          {/* Queue Job List */}
          <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-3">
            <h3 className="text-sm font-semibold text-[#171A2E] border-b border-[#C6CCE4] pb-2">
              Batch Jobs ({batchQueue.length})
            </h3>
            {batchQueue.length === 0 ? (
              <p className="text-xs font-mono text-[#4E5570]">
                No batch jobs yet. Paste two or more topics above to queue them — jobs run one at a time and each finished reel waits for your approval (auto-publish is off).
              </p>
            ) : (
              <div className="space-y-2.5">
                {batchQueue.map((job) => (
                  <div key={job.id} className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 text-xs space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold mr-2 text-[#B92C14]">
                          [{job.status.replace(/_/g, ' ').toUpperCase()}]
                        </span>
                        <strong className="text-[#171A2E]">{job.title}</strong>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[#454B66]">
                        <span>Attempts: {job.attempts}</span>
                        <span>
                          Cost: {formatUsd(job.costUsd)} ({formatInr(job.costInr)})
                        </span>
                        <span>Style: {job.captionStyle}</span>
                        {(job.status === 'queued' ||
                          job.status === 'paused_quota' ||
                          job.status === 'paused_cost_cap' ||
                          job.status === 'failed') && (
                          <button
                            type="button"
                            disabled={Boolean(processingJobId) || workspace.systemPaused}
                            onClick={() =>
                              job.status === 'queued'
                                ? handleProcessNextJob(job.id)
                                : handleRetryBatchJob(job.id)
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] disabled:opacity-40 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            {job.status === 'queued' ? 'Run' : 'Retry'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteBatchJob(job.id)}
                          aria-label={`Remove batch job ${job.title}`}
                          className="p-1 border border-[#8B93B8] text-[#454B66] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <p className="text-[#454B66]">{job.statusMessage}</p>
                    {job.lastError && (
                      <p className="font-mono text-[11px] bg-[#DDE2F2] border border-[#8B93B8] p-2 text-[#20243A] break-words">
                        {job.lastError}
                      </p>
                    )}

                    {job.generatedRunIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className="font-mono text-[#4E5570]">Generated clips:</span>
                        {job.generatedRunIds.map((rid) => {
                          const runObj = workspace.reelRuns.find((r) => r.id === rid);
                          return (
                            <button
                              key={rid}
                              type="button"
                              onClick={() => onOpenRunInStudio(rid)}
                              className="inline-flex items-center gap-1 px-2 py-1 font-mono border border-[#B92C14] bg-[#DDE2F2] text-[#B92C14] hover:bg-[#B92C14] hover:text-[#FFFFFF] cursor-pointer"
                            >
                              {runObj ? `${runObj.title} (${runObj.critique?.verdict ?? runObj.decision})` : rid}
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ── SUB-TAB: UPLOAD TO REEL ─────────────────────────────────────────── */}
      {subTab === 'upload' && (
        <div className="space-y-6">
          <DesktopLocalVideo />
          <UploadToReelView
            workspace={workspace}
            mode={mode}
            onWorkspaceUpdated={onWorkspaceUpdated}
            onOpenRunInStudio={onOpenRunInStudio}
          />
        </div>
      )}

      {/* ── SUB-TAB: PR AGENCY CLIENT LIBRARY ─────────────────────────────── */}
      {subTab === 'agency' && (
        <AgencyClientsView workspace={workspace} onWorkspaceUpdated={onWorkspaceUpdated} />
      )}

      {/* ── SUB-TAB: REFERENCE / TEMPLATES / CLIPS (batch 22A) ─────────── */}
      {subTab === 'modes' && (
        <ModesPanel workspace={workspace} onWorkspaceUpdated={onWorkspaceUpdated} />
      )}

      {/* ── SUB-TAB 2: 9:16 VIDEO REFRAME ────────────────────────────────────── */}
      {subTab === 'reframe' && (
        <div className="space-y-6">
          <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
            <div className="border-b border-[#C6CCE4] pb-2 space-y-2">
              <h3 className="text-sm font-semibold text-[#171A2E]">
                9:16 Vertical Reframe (FFmpeg, 1080×1920, auto subject estimate)
              </h3>
              <p className="text-xs font-mono text-[#454B66] bg-[#E7EAF6] border border-[#C6CCE4] p-2">
                <strong className="text-[#B92C14]">Honest Tracking Label:</strong> No ML face detection — subject centre is auto-estimated from motion/detail (adjust with the X/Y sliders in Upload to Reel if wrong), and local FFmpeg executes an exact 9:16 crop & scale (1080×1920).
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-2">
                <canvas
                  ref={reframeCanvasRef}
                  width={560}
                  height={315}
                  className="w-full h-auto border border-[#8B93B8] bg-[#E7EAF6] block"
                />
                <p className="text-[11px] font-mono text-[#4E5570]">
                  Indigo box = exact 9:16 output region · Crosshair = chosen subject focal point.
                </p>
              </div>

              <div className="lg:col-span-5 space-y-3 text-xs">
                <div>
                  <label htmlFor="reframe-file-input" className="block font-medium text-[#171A2E] mb-1">
                    Upload landscape or square video / image (incl. MKV/AVI, max 3 GB)
                  </label>
                  <input
                    id="reframe-file-input"
                    type="file"
                    accept={UPLOAD_ACCEPT}
                    onChange={handleReframeFileChange}
                    className="w-full text-xs border border-[#8B93B8] p-1.5 bg-[#E7EAF6] text-[#171A2E]"
                  />
                </div>

                <div>
                  <label htmlFor="reframe-subject-x" className="flex justify-between font-mono mb-1 text-[#20243A]">
                    <span>Subject Horizontal Position (X)</span>
                    <strong className="text-[#B92C14]">{subjectX}%</strong>
                  </label>
                  <input
                    id="reframe-subject-x"
                    type="range"
                    min={0}
                    max={100}
                    value={subjectX}
                    onChange={(e) => setSubjectX(Number(e.target.value))}
                    className="w-full accent-[#B92C14]"
                  />
                </div>

                <div>
                  <label htmlFor="reframe-subject-y" className="flex justify-between font-mono mb-1 text-[#20243A]">
                    <span>Subject Vertical Position (Y)</span>
                    <strong className="text-[#B92C14]">{subjectY}%</strong>
                  </label>
                  <input
                    id="reframe-subject-y"
                    type="range"
                    min={0}
                    max={100}
                    value={subjectY}
                    onChange={(e) => setSubjectY(Number(e.target.value))}
                    className="w-full accent-[#B92C14]"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleRunFfmpegReframe}
                  disabled={reframeBusy || !reframeFile}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer"
                >
                  {reframeBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crop className="w-3.5 h-3.5" />}
                  {reframeBusy ? 'Reframing via FFmpeg...' : 'Reframe to 9:16 via FFmpeg'}
                </button>

                {reframeNotice && (
                  <p role="status" className="font-mono border border-[#8B93B8] bg-[#E7EAF6] p-2 text-[#171A2E]">{reframeNotice}</p>
                )}
                {reframeError && (
                  <p role="alert" className="font-mono border border-[#B92C14] bg-[#DDE2F2] p-2 text-[#171A2E]">
                    <span className="font-semibold text-[#991B1B]">Something went wrong:</span> {reframeError}
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-3">
            <h3 className="text-sm font-semibold text-[#171A2E] border-b border-[#C6CCE4] pb-2">
              Reframed 9:16 Clips ({reframedClips.length})
            </h3>
            {reframedClips.length === 0 ? (
              <p className="text-xs font-mono text-[#4E5570]">
                No reframed clips yet. Upload any landscape video or frame above to run FFmpeg 9:16 reframe.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {reframedClips.map((clip) => (
                  <div key={clip.id} className="border border-[#C6CCE4] bg-[#E7EAF6] p-3 text-xs space-y-2">
                    <div className="flex items-start gap-3">
                      {clip.mimeType.startsWith('image/') ? (
                        <img
                          src={clip.mediaUrl}
                          alt={clip.sourceFilename}
                          className="w-20 h-36 object-cover border border-[#8B93B8] bg-[#E7EAF6] shrink-0"
                        />
                      ) : (
                        <video
                          src={clip.mediaUrl}
                          controls
                          className="w-24 h-40 border border-[#8B93B8] bg-[#E7EAF6] shrink-0"
                        />
                      )}
                      <div className="space-y-1 min-w-0 flex-1">
                        <p className="font-semibold text-[#171A2E] truncate">{clip.sourceFilename}</p>
                        <p className="font-mono text-[11px] text-[#B92C14]">
                          {clip.sourceWidth}×{clip.sourceHeight} → {clip.outputWidth}×{clip.outputHeight} (9:16)
                        </p>
                        <p className="text-[11px] text-[#454B66]">{clip.trackingHonestNote}</p>
                        <a
                          href={clip.mediaUrl}
                          download={clip.outputFilename}
                          className="inline-flex items-center gap-1 px-2 py-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] mt-1"
                        >
                          <Download className="w-3 h-3" /> Download 9:16 File
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ── SUB-TAB 3: BRAND KIT & SAVED REELS TOGGLE ────────────────────────── */}
      {subTab === 'brand' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Per-Creator Brand Kit */}
          <section className="lg:col-span-6 border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
            <div className="border-b border-[#C6CCE4] pb-2">
              <h3 className="text-sm font-semibold text-[#171A2E]">
                Per-Creator Brand Kit — {workspace.handle}
              </h3>
              <p className="text-xs text-[#454B66]">
                Saved locally per creator workspace and applied automatically to Studio previews, karaoke captions, and new reels.
              </p>
            </div>

            <form onSubmit={handleSaveBrandKit} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="kit-bg" className="block font-medium text-[#454B66] mb-1">
                    Canvas Base Hex
                  </label>
                  <input
                    id="kit-bg"
                    type="text"
                    value={kitForm.backgroundHex}
                    onChange={(e) => setKitForm({ ...kitForm, backgroundHex: e.target.value })}
                    className="w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono focus:outline-none focus:border-[#B92C14]"
                  />
                </div>
                <div>
                  <label htmlFor="kit-text" className="block font-medium text-[#454B66] mb-1">
                    Primary Text Hex
                  </label>
                  <input
                    id="kit-text"
                    type="text"
                    value={kitForm.textHex}
                    onChange={(e) => setKitForm({ ...kitForm, textHex: e.target.value })}
                    className="w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono focus:outline-none focus:border-[#B92C14]"
                  />
                </div>
                <div>
                  <label htmlFor="kit-accent" className="block font-medium text-[#454B66] mb-1">
                    Highlight Accent
                  </label>
                  <input
                    id="kit-accent"
                    type="text"
                    value={kitForm.accentHex}
                    onChange={(e) => setKitForm({ ...kitForm, accentHex: e.target.value })}
                    className="w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono focus:outline-none focus:border-[#B92C14]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="kit-font" className="block font-medium text-[#454B66] mb-1">
                    Font Family
                  </label>
                  <select
                    id="kit-font"
                    value={kitForm.fontFamily}
                    onChange={(e) =>
                      setKitForm({ ...kitForm, fontFamily: e.target.value as BrandKit['fontFamily'] })
                    }
                    className="w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                  >
                    <option value="Inter">Inter (Clean Sans)</option>
                    <option value="JetBrains Mono">JetBrains Mono (Notes / Raw)</option>
                    <option value="Georgia">Georgia (Quiet Editorial Serif)</option>
                    <option value="Space Grotesk">Space Grotesk (Modern)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="kit-safezone" className="block font-medium text-[#454B66] mb-1">
                    Safe-Zone Preset
                  </label>
                  <select
                    id="kit-safezone"
                    value={kitForm.safeZonePreset}
                    onChange={(e) =>
                      setKitForm({
                        ...kitForm,
                        safeZonePreset: e.target.value as BrandKit['safeZonePreset'],
                      })
                    }
                    className="w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                  >
                    <option value="instagram_reels_standard">Instagram Reels Standard</option>
                    <option value="extra_margin_night">Extra Margin Night-Phone</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="kit-caption-style" className="block font-medium text-[#454B66] mb-1">
                    Default Karaoke Caption Style
                  </label>
                  <select
                    id="kit-caption-style"
                    value={kitForm.defaultCaptionStyle}
                    onChange={(e) =>
                      setKitForm({
                        ...kitForm,
                        defaultCaptionStyle: e.target.value as KaraokeCaptionStyleId,
                      })
                    }
                    className="w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                  >
                    {KARAOKE_STYLE_LIST.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="kit-music-mood" className="block font-medium text-[#454B66] mb-1">
                    Default Music Mood
                  </label>
                  <select
                    id="kit-music-mood"
                    value={kitForm.defaultMusicMood}
                    onChange={(e) =>
                      setKitForm({
                        ...kitForm,
                        defaultMusicMood: e.target.value as BrandKit['defaultMusicMood'],
                      })
                    }
                    className="w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                  >
                    <option value="phonk">Phonk</option>
                    <option value="cinematic">Cinematic</option>
                    <option value="lo-fi">Lo-Fi</option>
                    <option value="upbeat">Upbeat</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="kit-scrim" className="flex justify-between font-mono mb-1 text-[#20243A]">
                  <span>Night Readability Scrim Opacity</span>
                  <strong className="text-[#B92C14]">{Math.round(kitForm.scrimOpacity * 100)}%</strong>
                </label>
                <input
                  id="kit-scrim"
                  type="range"
                  min={0.35}
                  max={0.85}
                  step={0.01}
                  value={kitForm.scrimOpacity}
                  onChange={(e) => setKitForm({ ...kitForm, scrimOpacity: Number(e.target.value) })}
                  className="w-full accent-[#B92C14]"
                />
              </div>

              {/* Live Swatch Preview */}
              <div
                className="border border-[#8B93B8] p-4 space-y-1"
                style={{
                  backgroundColor: kitForm.backgroundHex,
                  color: kitForm.textHex,
                  fontFamily: kitForm.fontFamily,
                }}
              >
                <p className="text-[11px] opacity-70">{workspace.handle} · {kitForm.defaultCaptionStyle}</p>
                <p className="text-base font-bold">
                  1 am feels quieter the moment your{' '}
                  <span style={{ color: kitForm.accentHex, textDecoration: 'underline' }}>phone</span> goes face-down.
                </p>
              </div>

              <button
                type="submit"
                disabled={kitBusy}
                className="px-4 py-2 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer"
              >
                {kitBusy ? 'Saving Brand Kit...' : 'Save Brand Kit'}
              </button>
              {kitNotice && <p role="status" className="font-mono text-[#B92C14]">{kitNotice}</p>}
            </form>
          </section>

          {/* Saved-Reels Reference Library + Strict OFF-by-Default Toggle */}
          <section className="lg:col-span-6 border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
            <div className="border-b border-[#C6CCE4] pb-2 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#171A2E]">
                  Saved-Reels Style Reference (Opt-In Only)
                </h3>
                <span className={`text-xs font-mono font-semibold ${savedReelsEnabled ? 'text-[#B92C14]' : 'text-[#4E5570]'}`}>
                  [{savedReelsEnabled ? 'ON — USED AS STYLE REF' : 'OFF (DEFAULT)'}]
                </span>
              </div>
              <p className="text-xs text-[#454B66]">
                No Instagram login or scraping is connected. Add style notes manually below. When OFF, zero saved-reel data is ever passed to the AI pipeline.
              </p>
            </div>

            <label className="flex items-start gap-2.5 border border-[#8B93B8] bg-[#E7EAF6] p-3 text-xs text-[#20243A] cursor-pointer">
              <input
                id="saved-reels-toggle"
                type="checkbox"
                checked={savedReelsEnabled}
                disabled={savedBusy}
                onChange={(e) => handleToggleSavedReels(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="text-[#171A2E]">Allow saved Instagram reel notes as style reference</strong> (OFF by default). Only when switched ON may these local notes influence pacing/rhythm — never copies text or imitates another creator.
              </span>
            </label>

            {savedNotice && <p role="status" className="text-xs font-mono text-[#B92C14]">{savedNotice}</p>}

            <form onSubmit={handleAddSavedReel} className="space-y-2 text-xs border border-[#C6CCE4] p-3 bg-[#E7EAF6]">
              <p className="font-semibold text-[#171A2E]">Add Manual Saved-Reel Reference</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input aria-label="Reference title"
                  type="text"
                  placeholder="Reference title (e.g., 2s pause hostel reel)"
                  value={refTitle}
                  onChange={(e) => setRefTitle(e.target.value)}
                  className="px-2.5 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
                />
                <input aria-label="Creator handle (optional)"
                  type="text"
                  placeholder="Creator handle (optional)"
                  value={refHandle}
                  onChange={(e) => setRefHandle(e.target.value)}
                  className="px-2.5 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
                />
              </div>
              <input aria-label="Hook / opening rhythm note (required)"
                type="text"
                placeholder="Hook / opening rhythm note (required)"
                value={refHookNote}
                onChange={(e) => setRefHookNote(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input aria-label="Pacing note (e.g., 4 cuts in 15s)"
                  type="text"
                  placeholder="Pacing note (e.g., 4 cuts in 15s)"
                  value={refPacingNote}
                  onChange={(e) => setRefPacingNote(e.target.value)}
                  className="px-2.5 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
                />
                <input aria-label="Reel URL (optional, manual only)"
                  type="url"
                  placeholder="Reel URL (optional, manual only)"
                  value={refUrl}
                  onChange={(e) => setRefUrl(e.target.value)}
                  className="px-2.5 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
                />
              </div>
              <button
                type="submit"
                disabled={savedBusy || !refTitle.trim() || !refHookNote.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Saved-Reel Reference
              </button>
            </form>

            {savedReels.length === 0 ? (
              <p className="text-xs font-mono text-[#4E5570]">
                No local saved-reel references added yet.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {savedReels.map((r) => (
                  <div key={r.id} className="border border-[#C6CCE4] bg-[#E7EAF6] p-2.5 flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-[#171A2E]">
                        {r.title} <span className="font-mono font-normal text-[#4E5570]">({r.creatorHandle})</span>
                      </p>
                      <p className="text-[#454B66]">Hook: {r.hookNote}</p>
                      <p className="font-mono text-[11px] text-[#4E5570]">Pacing: {r.pacingNote}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedReel(r.id)}
                      aria-label={`Delete saved reel ${r.title}`}
                      className="p-1 border border-[#8B93B8] text-[#454B66] hover:border-[#B92C14] hover:text-[#B92C14] shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ── SUB-TAB 4: BUFFER / MANUAL HANDOVER SCHEDULING ───────────────────── */}
      {subTab === 'schedule' && (
        <div className="space-y-6">
          <section className="border border-[#C6CCE4] bg-[#FFFFFF] p-4 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono font-semibold text-[#171A2E]">
                Buffer Scheduling API:{' '}
                <span className={bufferStatus?.status === 'Working' ? 'text-[#B92C14]' : 'text-[#454B66]'}>
                  {bufferStatus?.status === 'Working'
                    ? '[Working]'
                    : '[Not connected — add your own Buffer key in Setup to enable auto-scheduling]'}
                </span>
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('setup')}
                className="underline font-mono text-[#B92C14] hover:text-[#8F210E] cursor-pointer"
              >
                Open Setup & Health →
              </button>
            </div>
            <p className="text-[#454B66]">
              Manual handover scheduling works locally right now without a Buffer key. Auto-publish remains OFF — nothing is posted to Instagram or Buffer automatically.
            </p>
          </section>

          <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
            <h3 className="text-sm font-semibold text-[#171A2E] border-b border-[#C6CCE4] pb-2">
              Schedule Manual Handover Slot
            </h3>
            <form onSubmit={handleCreateScheduleItem} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="sched-run-select" className="block font-medium text-[#454B66] mb-1">
                    Select Reel Clip
                  </label>
                  <select
                    id="sched-run-select"
                    value={schedRunId}
                    onChange={(e) => setSchedRunId(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                  >
                    {workspace.reelRuns.map((r) => (
                      <option key={r.id} value={r.id}>
                        [{r.critique?.verdict ?? r.decision}] {r.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="sched-platform" className="block font-medium text-[#454B66] mb-1">
                    Platform
                  </label>
                  <select
                    id="sched-platform"
                    value={schedPlatform}
                    onChange={(e) =>
                      setSchedPlatform(e.target.value as 'Instagram Reels' | 'YouTube Shorts')
                    }
                    className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                  >
                    <option value="Instagram Reels">Instagram Reels (Manual Handover)</option>
                    <option value="YouTube Shorts">YouTube Shorts (Manual Handover)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="sched-datetime" className="block font-medium text-[#454B66] mb-1">
                    Date & Time (IST)
                  </label>
                  <input
                    id="sched-datetime"
                    type="text"
                    value={schedDateTime}
                    onChange={(e) => setSchedDateTime(e.target.value)}
                    placeholder="2026-12-07 22:30 IST"
                    className="w-full px-2.5 py-1.5 border border-[#8B93B8] font-mono bg-[#E7EAF6] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sched-caption" className="block font-medium text-[#454B66] mb-1">
                  Handover Caption (11 PM Friend voice · max 1 hashtag)
                </label>
                <textarea
                  id="sched-caption"
                  rows={2}
                  value={schedCaption}
                  onChange={(e) => setSchedCaption(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input aria-label="Optional note (e.g., test 10:30 PM IST slot A)"
                  type="text"
                  placeholder="Optional note (e.g., test 10:30 PM IST slot A)"
                  value={schedNotes}
                  onChange={(e) => setSchedNotes(e.target.value)}
                  className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
                />
                <button
                  type="submit"
                  disabled={schedBusy || !schedRunId || !schedDateTime.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  {schedBusy ? 'Scheduling...' : 'Schedule Manual Handover'}
                </button>
              </div>
              {schedNotice && <p role="status" className="font-mono text-[#B92C14]">{schedNotice}</p>}
              {schedError && <p className="text-sm font-medium text-[#991B1B]" role="alert">Something went wrong: {schedError}</p>}
            </form>
          </section>

          <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-3">
            <h3 className="text-sm font-semibold text-[#171A2E] border-b border-[#C6CCE4] pb-2">
              Scheduled Queue ({scheduledPosts.length})
            </h3>
            {scheduledPosts.length === 0 ? (
              <p className="text-xs font-mono text-[#4E5570]">
                Nothing scheduled yet. Approve a reel in Studio, then schedule it here for manual handover — ProofCut reminds you, you post it yourself.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-[#C6CCE4]">
                  <thead>
                    <tr className="bg-[#DDE2F2] text-left font-mono text-[#454B66]">
                      <th className="border border-[#C6CCE4] px-2 py-1.5">Clip & Platform</th>
                      <th className="border border-[#C6CCE4] px-2 py-1.5">Scheduled Slot</th>
                      <th className="border border-[#C6CCE4] px-2 py-1.5">Caption</th>
                      <th className="border border-[#C6CCE4] px-2 py-1.5">Status</th>
                      <th className="border border-[#C6CCE4] px-2 py-1.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scheduledPosts.map((item) => (
                      <tr key={item.id} className="text-[#20243A]">
                        <td className="border border-[#C6CCE4] px-2 py-1.5">
                          <strong className="text-[#171A2E]">{item.reelTitle}</strong>
                          <div className="font-mono text-[11px] text-[#4E5570]">
                            {item.platform} · Manual handover
                          </div>
                        </td>
                        <td className="border border-[#C6CCE4] px-2 py-1.5 font-mono whitespace-nowrap text-[#B92C14]">
                          {item.scheduledDateTimeIst}
                        </td>
                        <td className="border border-[#C6CCE4] px-2 py-1.5 max-w-xs truncate">
                          {item.caption}
                        </td>
                        <td className="border border-[#C6CCE4] px-2 py-1.5 font-mono">
                          <select
                            aria-label={`Schedule status for ${item.reelTitle}`}
                            value={item.status}
                            onChange={(e) =>
                              handleUpdateScheduleStatus(
                                item.id,
                                e.target.value as ScheduledPostItem['status']
                              )
                            }
                            className="border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] px-1.5 py-0.5 text-[11px] focus:outline-none focus:border-[#B92C14]"
                          >
                            <option value="manual_handover_scheduled">Manual handover scheduled</option>
                            <option value="posted">Posted</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="border border-[#C6CCE4] px-2 py-1.5 font-mono whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => onOpenRunInStudio(item.reelRunId)}
                            className="underline text-[#B92C14] hover:text-[#8F210E] cursor-pointer"
                          >
                            Studio
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteScheduleItem(item.id)}
                            className="underline text-[#454B66] hover:text-[#171A2E] cursor-pointer"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
