import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Clapperboard,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import type { CreatorWorkspace, UploadReelRecord } from '../types/studio';
import { apiFetchJson, formatApiErrorForUi, uploadMediaFile } from '../lib/apiClient';
import { listDistilledStyles } from '../lib/distilledStyles';
import { UPLOAD_ACCEPT, UPLOAD_FORMATS_LABEL, formatUploadMb, validateUploadMedia } from '../lib/uploadReel';
import { intakeGateForUpload } from '../lib/batch28Wiring';
import { APPROVAL_WORDING, UPLOAD_STEPS, plainError, uploadStep } from '../lib/uxNav';
import { EmptyState, StepIndicator } from './UxHelpers';
import { ApprovalBar, ApprovalConfidencePanel, EvidenceBadge, SafeZoneGuide } from './FigmaUi';
import { confidenceRows, evidenceBadge } from '../lib/figmaUi';
import { parseMode, MODE_STORAGE_KEY } from '../lib/personalMode';
import { resolveUploadLicenceAck, uploadLicenceAckPlan } from '../lib/uploadLicenceAck';

interface UploadToReelViewProps {
  workspace: CreatorWorkspace;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
}

type Phase = 'idle' | 'validating' | 'building' | 'ready' | 'error';

const STAGES = [
  'Check the file',
  'Make it vertical (1080×1920)',
  'Cut scenes at the real shot changes',
  'Write the hook and captions',
  'Wait for your approval — nothing posts automatically',
] as const;

export function UploadToReelView({ workspace, onWorkspaceUpdated }: UploadToReelViewProps) {
  const records = workspace.uploadReels ?? [];
  const styles = useMemo(() => listDistilledStyles(), []);
  const [file, setFile] = useState<{
    raw: File;
    name: string;
    mimeType: string;
    sizeBytes: number;
    isImage: boolean;
    durationSec: number | null;
  } | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [styleId, setStyleId] = useState('');
  const [visualRole, setVisualRole] = useState('b_roll');
  const [subjectX, setSubjectX] = useState(50);
  const [autoFocal, setAutoFocal] = useState(true);
  const [subjectY, setSubjectY] = useState(45);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [imagePlaying, setImagePlaying] = useState(false);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [editHook, setEditHook] = useState('');
  const [editCaptions, setEditCaptions] = useState<string[]>([]);
  const [copyBusy, setCopyBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  const selected: UploadReelRecord | null =
    records.find((r) => r.id === selectedId) ?? records[0] ?? null;
  const activeScene = selected
    ? selected.scenes.find((s) => elapsed >= s.startSec && elapsed < s.endSec) ??
      selected.scenes[selected.scenes.length - 1]
    : null;

  // Batch 33C: same licence plan the approve handler prompts from,
  // so the badge/confidence/disclosure cannot disagree with the gate.
  const licenceMode = (() => {
    try { return parseMode(window.localStorage.getItem(MODE_STORAGE_KEY)); }
    catch { return 'agency' as const; }
  })();
  const licencePlan = selected ? uploadLicenceAckPlan(licenceMode, selected.licenceNote) : null;

  // Still-image reels advance captions on a timer; video uses its own clock.
  useEffect(() => {
    if (!imagePlaying || !selected?.isImage) return;
    const timer = window.setInterval(() => {
      setElapsed((prev) => {
        const next = prev + 0.25;
        return next >= selected.totalDurationSec ? 0 : next;
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [imagePlaying, selected]);

  useEffect(() => {
    setElapsed(0);
    setImagePlaying(false);
    setEditHook(selected?.hook ?? '');
    setEditCaptions(selected?.scenes.map((sc) => sc.onScreenCaption) ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);

  async function handleSaveCopy() {
    if (!selected) return;
    setCopyBusy(true);
    setError(null);
    try {
      const data = await apiFetchJson<{ uploadReel: UploadReelRecord; workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/upload-reels/${selected.id}/copy`,
        { method: 'POST', timeoutMs: 120_000, body: { hook: editHook, captions: editCaptions } }
      );
      onWorkspaceUpdated(data.workspace);
      setNotice('Hook/captions saved and re-burned into the export. Draft is back to pending approval.');
    } catch (err) {
      setError(formatApiErrorForUi(err));
    } finally {
      setCopyBusy(false);
    }
  }

  function acceptFile(picked: File) {
    setError(null);
    setNotice(null);
    // Batch 28: strict intake audit (ext+MIME must agree, no
    // double/dangerous extensions) on top of legacy validation.
    const validation = validateUploadMedia({
      filename: picked.name,
      mimeType: picked.type,
      sizeBytes: picked.size,
    });
    const intake = intakeGateForUpload({
      filename: picked.name,
      mimeType: picked.type,
      sizeBytes: picked.size,
    });
    if (!validation.ok || !validation.kind || !intake.allowed) {
      setFile(null);
      setPhase('error');
      setError([...validation.errors, ...intake.blocks].join(' '));
      return;
    }
    if (intake.warns.length) setNotice(intake.disclosure);
    const isImage = validation.kind === 'image';
    setTrimStartSec(0);
    setFile({
      raw: picked,
      name: picked.name,
      mimeType: picked.type || (isImage ? 'image/png' : 'video/mp4'),
      sizeBytes: picked.size,
      isImage,
      durationSec: null,
    });
    setPhase('idle');
    if (!isImage) {
      const url = URL.createObjectURL(picked);
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.onloadedmetadata = () => {
        const dur = Number.isFinite(probe.duration) ? Math.round(probe.duration * 10) / 10 : null;
        setFile((prev) => (prev && prev.raw === picked ? { ...prev, durationSec: dur } : prev));
        URL.revokeObjectURL(url);
      };
      probe.onerror = () => URL.revokeObjectURL(url);
      probe.src = url;
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    if (picked) acceptFile(picked);
    e.target.value = '';
  }

  async function handleBuild() {
    if (!file) {
      setError('Choose a video or image first.');
      return;
    }
    setPhase('validating');
    setError(null);
    setNotice(null);
    const validation = validateUploadMedia({
      filename: file.name,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    });
    // Batch 28: re-audit at build time — a blocked file never
    // uploads and never spends transcription/vision quota.
    const intake = intakeGateForUpload({
      filename: file.name,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    });
    if (!validation.ok || !intake.allowed) {
      setPhase('error');
      setError([...validation.errors, ...intake.blocks].join(' '));
      return;
    }
    if (intake.warns.length) setNotice(intake.disclosure);
    const style = styles.find((s) => s.id === styleId);
    setPhase('building');
    try {
      setUploadPct(0);
      const controller = new AbortController();
      uploadAbortRef.current = controller;
      const uploaded = await uploadMediaFile(workspace.id, file.raw, setUploadPct, controller.signal);
      setUploadPct(null);
      const data = await apiFetchJson<{
        uploadReel: UploadReelRecord;
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/upload-reel`, {
        method: 'POST',
        timeoutMs: 180_000,
        body: {
          filename: file.name,
          mimeType: file.mimeType,
          uploadId: uploaded.uploadId,
          trimStartSec: trimStartSec > 0 ? trimStartSec : undefined,
          subjectXNorm: subjectX / 100,
          subjectYNorm: subjectY / 100,
          focalMode: autoFocal ? 'auto' : 'manual',
          title: title.trim(),
          topic: topic.trim(),
          styleLabel: style?.sourceLabel,
          avgShotLengthSec: style?.patterns.avgShotLengthSec,
          visualRole,
        },
      });
      onWorkspaceUpdated(data.workspace);
      setSelectedId(data.uploadReel.id);
      setPhase('ready');
      setNotice(
        `Built "${data.uploadReel.title}" — ${data.uploadReel.scenes.length} scenes, ${data.uploadReel.totalDurationSec}s. It is waiting for your approval; nothing was published.${data.uploadReel.clip.sourceTrimNote ? ' ' + data.uploadReel.clip.sourceTrimNote : ''}`
      );
    } catch (err) {
      setUploadPct(null);
      setPhase('error');
      setError(formatApiErrorForUi(err));
    }
  }

  async function handleDecision(action: 'approve' | 'rework' | 'reject') {
    if (!selected) return;
    // Batch 33C: licence-ack prompt for every restrictive / missing /
    // unrecognised note (batch32 classifyLicenceNote), not only
    // unknown/unverified wording. Agency: approval is not even sent
    // until the exact typed phrase; personal: warn + attestation
    // recorded when typed, cancel approves warn-only. The server
    // re-judges with approvalLicenceGateForMode and records the
    // acknowledgement in audit; rights are never cleared by it.
    const mode = (() => {
      try { return parseMode(window.localStorage.getItem(MODE_STORAGE_KEY)); }
      catch { return 'agency' as const; }
    })();
    let licenceAck: string | undefined;
    if (action === 'approve') {
      const plan = uploadLicenceAckPlan(mode, selected.licenceNote);
      if (plan.needsAckPrompt) {
        const typed = window.prompt(plan.promptText ?? plan.disclosure);
        const resolved = resolveUploadLicenceAck(plan, typed);
        if (!resolved.proceed) {
          setNotice(null);
          setError(resolved.message);
          return;
        }
        licenceAck = resolved.licenceAck;
        setNotice(resolved.message);
      }
    }
    setDecisionBusy(true);
    setError(null);
    try {
      const data = await apiFetchJson<{
        uploadReel: UploadReelRecord;
        workspace: CreatorWorkspace;
        licenceWarnings?: string[];
        attestationRecorded?: boolean;
      }>(`/api/creators/${workspace.id}/upload-reels/${selected.id}/decision`, {
        method: 'POST',
        body: { action, mode, licenceAck },
      });
      onWorkspaceUpdated(data.workspace);
      setNotice(
        (action === 'approve'
          ? 'Approved. Download is unlocked for manual posting — auto-publish remains OFF.'
          : action === 'rework'
            ? 'Rework requested. Adjust the topic/style and build again; this draft stays unapproved.'
            : 'Rejected. This draft will not be posted or exported.') +
          (data.attestationRecorded
            ? ' Licence-risk acknowledgement recorded in audit; rights are not cleared by it.'
            : '') +
          (data.licenceWarnings?.length ? ` ${data.licenceWarnings.join(' ')}` : '')
      );
    } catch (err) {
      setError(formatApiErrorForUi(err));
    } finally {
      setDecisionBusy(false);
    }
  }

  const stageDone = (index: number): boolean => {
    if (phase === 'ready') return index < 4;
    if (phase === 'building') return index < 1;
    if (phase === 'validating') return false;
    return Boolean(file) && index === 0;
  };
  const stageActive = (index: number): boolean =>
    (phase === 'validating' && index === 0) ||
    (phase === 'building' && index >= 1 && index <= 3) ||
    (phase === 'ready' && index === 4);

  return (
    <div className="space-y-6">
      <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
        <div className="border-b border-[#C6CCE4] pb-2 space-y-2">
          <h3 className="text-sm font-semibold text-[#171A2E] flex items-center gap-2">
            <Clapperboard className="w-4 h-4 text-[#B92C14]" /> Turn my video into a reel
          </h3>
          <p className="text-sm text-[#454B66]">
            Add your own video or photo. ProofCut makes it vertical, cuts at the real shot
            changes, and adds captions. Honest label: your media is{' '}
            <strong className="text-[#171A2E]">not AI-analysed (not vision-analysed)</strong> — the
            hook and captions come from your title/topic, written by AI when a provider is
            connected, otherwise clearly labelled templates.
          </p>
          <StepIndicator
            steps={UPLOAD_STEPS}
            current={uploadStep({ hasFile: Boolean(file), hasDraft: records.length > 0 })}
            label="Turn my video into a reel — progress"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start text-xs">
          <div className="lg:col-span-7 space-y-3">
            <div>
              <label htmlFor="upload-reel-file" className="block font-medium text-[#171A2E] mb-1">
                1. Choose your video or photo ({UPLOAD_FORMATS_LABEL}). Long videos: only the 30s part you pick is processed.
              </label>
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) acceptFile(dropped);
                }}
                className={`border-2 border-dashed p-4 text-center ${dragOver ? 'border-[#B92C14] bg-[#FDECE6]' : 'border-[#8B93B8] bg-[#E7EAF6]'}`}
              >
                <p className="text-sm text-[#171A2E]">Drag &amp; drop your video here, or</p>
                <input
                  id="upload-reel-file"
                  type="file"
                  accept={UPLOAD_ACCEPT}
                  onChange={handleFileChange}
                  className="mt-2 w-full text-xs border border-[#8B93B8] p-1.5 bg-[#FFFFFF] text-[#171A2E]"
                />
              </div>
              {file && (
                <p className="text-[12px] text-[#0E6647] mt-1" role="status">
                  ✓ {file.name} · {formatUploadMb(file.sizeBytes)}
                  {file.isImage
                    ? ' · photo (slow-zoom animated)'
                    : ` · video${file.durationSec != null ? ` · ${file.durationSec}s long` : ''}`}
                </p>
              )}
              {file && !file.isImage && file.durationSec != null && file.durationSec > 30 && (
                <div className="mt-2 border border-[#C6CCE4] bg-[#E7EAF6] p-3">
                  <label htmlFor="upload-reel-trim" className="block font-medium text-[#171A2E] mb-1">
                    Your video is {file.durationSec}s — reels use 30s. Start at (seconds):
                  </label>
                  <input
                    id="upload-reel-trim"
                    type="number"
                    min={0}
                    max={Math.max(0, Math.floor(file.durationSec - 1))}
                    value={trimStartSec}
                    onChange={(e) => setTrimStartSec(Math.max(0, Number(e.target.value) || 0))}
                    className="w-28 border border-[#8B93B8] p-2 bg-[#FFFFFF] text-[#171A2E]"
                  />
                  <span className="ml-2 text-[11px] text-[#4E5570]">
                    Uses {trimStartSec}s–{Math.min(file.durationSec, trimStartSec + 30)}s of your video.
                  </span>
                </div>
              )}
              {uploadPct != null && (
                <div className="mt-2" role="status" aria-label={`Uploading ${uploadPct}%`}>
                  <div className="h-2 w-full bg-[#C6CCE4]">
                    <div className="h-2 bg-[#B92C14]" style={{ width: `${uploadPct}%` }} />
                  </div>
                  <p className="text-[11px] text-[#454B66] mt-1">
                    Uploading your file in parts… {uploadPct}% — if the connection drops, build again and it resumes.
                    <button
                      type="button"
                      onClick={() => uploadAbortRef.current?.abort()}
                      className="ml-2 underline text-[#991B1B] cursor-pointer"
                    >
                      Cancel upload
                    </button>
                  </p>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="upload-reel-title" className="block font-medium text-[#171A2E] mb-1">
                  Title (optional)
                </label>
                <input
                  id="upload-reel-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Morning run, day one"
                  className="w-full border border-[#8B93B8] p-2 bg-[#E7EAF6] text-[#171A2E]"
                />
              </div>
              <div>
                <label htmlFor="upload-reel-topic" className="block font-medium text-[#171A2E] mb-1">
                  What is it about? (used for the hook and captions)
                </label>
                <input
                  id="upload-reel-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="index funds"
                  className="w-full border border-[#8B93B8] p-2 bg-[#E7EAF6] text-[#171A2E]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="upload-reel-style" className="block font-medium text-[#171A2E] mb-1">
                Cut speed style (optional)
              </label>
              <select
                id="upload-reel-style"
                value={styleId}
                onChange={(e) => setStyleId(e.target.value)}
                className="w-full border border-[#8B93B8] p-2 bg-[#E7EAF6] text-[#171A2E]"
              >
                <option value="">Default — a cut about every 3 seconds</option>
                {styles.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sourceLabel} — {s.patterns.avgShotLengthSec}s/shot,{' '}
                    {s.patterns.cutsPerMinute} cuts/min (n=1)
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#4E5570] mt-1">
                Each style is measured from one reference video (n=1), so pacing is a guide,
                not a niche rule.
              </p>
            </div>
            <div>
              <label htmlFor="upload-reel-visual-role" className="block font-medium text-[#171A2E] mb-1">
                Use this footage in Studio as
              </label>
              <select id="upload-reel-visual-role" value={visualRole} onChange={(e) => setVisualRole(e.target.value)} className="w-full border border-[#8B93B8] p-2 bg-[#E7EAF6] text-[#171A2E]">
                <option value="on_camera">Me on camera (human presence)</option>
                <option value="screen_proof">Screen recording / real numbers</option>
                <option value="b_roll">B-roll</option>
                <option value="still">Still image</option>
              </select>
              <p className="text-[11px] text-[#4E5570] mt-1">Your label, not face detection. Studio prefers on-camera/screen-proof footage over stock.</p>
            </div>
            <label className="flex items-center gap-2 text-[#20243A]">
              <input
                type="checkbox"
                checked={autoFocal}
                onChange={(e) => setAutoFocal(e.target.checked)}
                className="accent-[#B92C14]"
              />
              Find the subject automatically (a motion/detail estimate, not face tracking)
            </label>
            <details className="border border-[#C6CCE4] bg-[#E7EAF6] p-3">
              <summary className="min-h-11 cursor-pointer font-medium text-[#171A2E]">
                Adjust framing (only if the subject looks off-centre)
              </summary>
              <p className="mb-2 text-[11px] text-[#4E5570]">
                Uncheck “Find the subject automatically” above, then move these sliders.
              </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="upload-reel-x" className="flex justify-between font-mono mb-1">
                  <span>Subject X</span>
                  <strong className="text-[#B92C14]">{subjectX}%</strong>
                </label>
                <input
                  id="upload-reel-x"
                  type="range"
                  min={0}
                  max={100}
                  value={subjectX}
                  onChange={(e) => setSubjectX(Number(e.target.value))}
                  className="w-full accent-[#B92C14]"
                />
              </div>
              <div>
                <label htmlFor="upload-reel-y" className="flex justify-between font-mono mb-1">
                  <span>Subject Y</span>
                  <strong className="text-[#B92C14]">{subjectY}%</strong>
                </label>
                <input
                  id="upload-reel-y"
                  type="range"
                  min={0}
                  max={100}
                  value={subjectY}
                  onChange={(e) => setSubjectY(Number(e.target.value))}
                  className="w-full accent-[#B92C14]"
                />
              </div>
            </div>
            </details>
            <button
              type="button"
              onClick={handleBuild}
              disabled={!file || phase === 'building' || phase === 'validating'}
              className="w-full inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer"
            >
              {phase === 'building' || phase === 'validating' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {phase === 'building' ? 'Building your reel…' : file ? 'Make my reel draft' : 'Choose a file first'}
            </button>
            {notice && (
              <p role="status" className="font-mono border border-[#8B93B8] bg-[#E7EAF6] p-2 text-[#171A2E]">{notice}</p>
            )}
            {error && (
              <p role="alert" className="font-mono border border-[#B92C14] bg-[#DDE2F2] p-2 text-[#171A2E]">
                {plainError(error)}
              </p>
            )}
          </div>

          <div className="lg:col-span-5 space-y-2">
            <p className="font-medium text-[#171A2E]">Progress</p>
            <ol className="space-y-1.5">
              {STAGES.map((stage, i) => (
                <li
                  key={stage}
                  className={`flex items-center gap-2 border px-2 py-1.5 font-mono text-[11px] ${
                    stageDone(i)
                      ? 'border-[#8B93B8] text-[#171A2E]'
                      : stageActive(i)
                        ? 'border-[#B92C14] text-[#B92C14]'
                        : 'border-[#C6CCE4] text-[#4E5570]'
                  }`}
                >
                  {stageDone(i) ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : stageActive(i) && phase !== 'ready' ? (
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  ) : (
                    <span className="w-3.5 text-center shrink-0">{i + 1}</span>
                  )}
                  {stage}
                </li>
              ))}
            </ol>
            <p className="text-[11px] text-[#4E5570]">
              Shot detection, vertical export, burned-in captions and loudness fixing all run free and locally. Nothing is posted for you.
            </p>
          </div>
        </div>
      </section>

      {records.length === 0 && (
        <EmptyState
          title="No drafts yet"
          detail="Add a video or photo above and press “Make my reel draft”. You will see the vertical preview, captions and checks here, and nothing can be downloaded or posted until you approve it."
          example="Example: a 25-second landscape clip becomes about 9 scenes with captions."
        />
      )}
      {records.length > 0 && (
        <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C6CCE4] pb-2">
            <h3 className="text-sm font-semibold text-[#171A2E]">
              Your drafts ({records.length})
            </h3>
            <select
              aria-label="Choose upload reel"
              value={selected?.id ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="border border-[#8B93B8] p-1.5 bg-[#E7EAF6] text-[#171A2E] text-xs max-w-full"
            >
              {records.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} — {r.status.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          {selected && activeScene && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start text-xs">
              <div className="lg:col-span-4 space-y-2">
                <div className="relative mx-auto w-full max-w-[270px] aspect-[9/16] border border-[#8B93B8] bg-[#E7EAF6] overflow-hidden">
                  {selected.isImage && selected.clip.mimeType.startsWith('image/') ? (
                    <img
                      src={selected.clip.mediaUrl}
                      alt={selected.clip.sourceFilename}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : (
                    <video
                      ref={videoRef}
                      src={selected.clip.mediaUrl}
                      controls
                      playsInline
                      onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime)}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  )}
                  {activeScene.sceneNumber === 1 && (
                    <p className="absolute top-3 left-3 right-3 text-center font-semibold text-[#FFFFFF] bg-black/55 px-2 py-1">
                      {selected.hook}
                    </p>
                  )}
                  <p className="absolute bottom-14 left-3 right-3 text-center font-medium text-[#FFFFFF] bg-black/55 px-2 py-1">
                    {activeScene.onScreenCaption}
                  </p>
                  <p className="absolute bottom-3 left-3 font-mono text-[11px] text-[#E8A58F] bg-black/55 px-1.5 py-0.5">
                    Scene {activeScene.sceneNumber}/{selected.scenes.length} · {elapsed.toFixed(1)}s
                  </p>
                  {showSafeZone && <SafeZoneGuide />}
                </div>
                {selected.isImage && selected.clip.mimeType.startsWith('image/') && (
                  <button
                    type="button"
                    onClick={() => setImagePlaying((p) => !p)}
                    className="mx-auto flex items-center gap-1.5 px-3 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] cursor-pointer"
                  >
                    {imagePlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {imagePlaying ? 'Pause caption preview' : 'Play caption preview'}
                  </button>
                )}
                <p className="text-center font-mono text-[11px] text-[#454B66]">
                  {selected.clip.outputWidth}×{selected.clip.outputHeight} ·{' '}
                  {selected.totalDurationSec}s · auto-publish OFF
                </p>
                <label className="mx-auto flex w-fit cursor-pointer items-center gap-2 text-xs text-[#2B3049]">
                  <input
                    type="checkbox"
                    checked={showSafeZone}
                    onChange={(e) => setShowSafeZone(e.target.checked)}
                  />
                  Caption safe-zone guide
                </label>
              </div>

              <div className="lg:col-span-8 space-y-4">
                <div>
                  <p className="text-sm font-semibold text-[#171A2E]">{selected.title}</p>
                  <p className="text-[#454B66]">Hook: “{selected.hook}”</p>
                  <p className="font-mono text-[11px] text-[#B92C14]">{selected.pacingLabel}</p>
                  {selected.copyProviderNote && (
                    <p className="text-[11px] text-[#454B66]">{selected.copyProviderNote}</p>
                  )}
                  {selected.aiCritique && (
                    <p className="text-[11px] text-[#454B66]">
                      AI critique ({selected.aiCritique.provider}
                      {selected.aiCritique.score != null ? `, ${selected.aiCritique.score}/10` : ''}):{' '}
                      {selected.aiCritique.summary}
                    </p>
                  )}
                  <p className="font-mono text-[11px] text-[#4E5570]">
                    {selected.clip.trackingHonestNote} {selected.clip.loudnessNote ?? ''}{' '}
                    {selected.clip.captionBurnNote ?? ''}
                  </p>
                  <p className="font-mono text-[11px] text-[#454B66]">
                    Status: {selected.status.replace(/_/g, ' ')}
                    {selected.lintPassed ? ' · checks passing' : ' · blocked by checks'}
                  </p>
                </div>

                {selected.blockingIssues.length > 0 && (
                  <div className="border border-[#B92C14] bg-[#DDE2F2] p-3 space-y-1">
                    <p className="font-semibold text-[#B92C14] flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" /> Why this is blocked from approval
                    </p>
                    {selected.blockingIssues.map((issue) => (
                      <p key={issue} className="text-[#171A2E]">{issue}</p>
                    ))}
                    <p className="text-[#454B66]">
                      What next: request rework, fix the topic/title, and build again.
                    </p>
                  </div>
                )}

                <div>
                  <p className="font-medium text-[#171A2E] mb-1">Caption editor — transcript first (scenes + captions editable)</p>
                  <ol className="space-y-1">
                    {selected.scenes.map((scene) => (
                      <li
                        key={scene.sceneNumber}
                        className={`border px-2 py-1.5 ${
                          scene.sceneNumber === activeScene.sceneNumber
                            ? 'border-[#B92C14]'
                            : 'border-[#C6CCE4]'
                        }`}
                      >
                        <span className="font-mono text-[#B92C14]">
                          {scene.startSec}s–{scene.endSec}s
                        </span>{' '}
                        <input
                          aria-label={`Scene ${scene.sceneNumber} caption`}
                          value={editCaptions[scene.sceneNumber - 1] ?? scene.onScreenCaption}
                          onChange={(e) => {
                            const next = [...editCaptions];
                            next[scene.sceneNumber - 1] = e.target.value;
                            setEditCaptions(next);
                            if (scene.sceneNumber === 1) setEditHook(e.target.value);
                          }}
                          className="w-full mt-1 border border-[#8B93B8] p-1.5 bg-[#E7EAF6] text-[#171A2E]"
                        />
                        <span className="block text-[#454B66]">
                          Voiceover (not on screen): “{scene.voiceoverLine}”
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                <button
                  type="button"
                  onClick={handleSaveCopy}
                  disabled={copyBusy}
                  className="px-4 py-2 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] disabled:opacity-40 cursor-pointer"
                >
                  {copyBusy ? 'Saving + re-burning…' : 'Save hook/captions + re-burn export'}
                </button>

                <ApprovalConfidencePanel
                  rows={confidenceRows(selected.checks, [
                    {
                      label: 'Licence',
                      detail: selected.licenceNote,
                      state: licencePlan && licencePlan.classification.state !== 'clear' ? 'Check' : 'Pass',
                    },
                    {
                      label: 'Approval version',
                      detail: selected.approvedContentFingerprint
                        ? 'Approval is bound to this exact version'
                        : 'Approval will bind to this exact version',
                      state: 'Pass',
                    },
                  ])}
                />
                <div className="flex flex-wrap gap-1.5">
                  <EvidenceBadge badge={evidenceBadge({ pending: selected.status === 'pending_approval' })} />
                  {licencePlan?.needsAckPrompt && (
                    <EvidenceBadge badge={evidenceBadge({ licenceUnknown: true })} />
                  )}
                </div>
                <div>
                  <p className="font-medium text-[#171A2E] mb-1">
                    Deterministic checks (not an AI critique score)
                  </p>
                  <ul className="space-y-1">
                    {selected.checks.map((check) => (
                      <li key={check.id} className="flex gap-2">
                        <span
                          className={`font-mono uppercase shrink-0 ${
                            check.status === 'pass'
                              ? 'text-[#B92C14]'
                              : check.status === 'fail'
                                ? 'text-red-300'
                                : 'text-[#454B66]'
                          }`}
                        >
                          {check.status}
                        </span>
                        <span className="text-[#454B66]">
                          <span className="text-[#171A2E]">{check.label}:</span> {check.detail}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1 text-[#454B66]">
                  <p>
                    <span className="text-[#171A2E]">Post caption / description:</span>
                  </p>
                  <pre className="whitespace-pre-wrap font-sans border border-[#C6CCE4] bg-[#E7EAF6] p-2">
                    {selected.postCaption.text}
                  </pre>
                  <p>{selected.licenceNote}</p>
                  <p>{selected.musicNote}</p>
                  {selected.honestyNotes.map((note) => (
                    <p key={note} className="text-[11px]">{note}</p>
                  ))}
                </div>

                {licencePlan && (
                  <p role="status" className="border border-[#8B93B8] bg-[#E7EAF6] p-2 text-[#171A2E]">
                    {licencePlan.disclosure}
                  </p>
                )}
                <ApprovalBar
                  blocked={!selected.lintPassed}
                  approved={selected.status === 'approved'}
                  blocker={selected.blockingIssues[0]}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={decisionBusy || selected.status !== 'pending_approval' || !selected.lintPassed}
                    onClick={() => handleDecision('approve')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] disabled:opacity-40 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    disabled={decisionBusy || selected.status === 'rejected' || selected.status === 'rework_requested'}
                    onClick={() => handleDecision('rework')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Ask for changes
                  </button>
                  <button
                    type="button"
                    disabled={decisionBusy || selected.status === 'rejected'}
                    onClick={() => handleDecision('reject')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-red-300 disabled:opacity-40 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Reject
                  </button>
                  {selected.status === 'approved' ? (
                    <a
                      href={selected.clip.mediaUrl}
                      download={selected.clip.outputFilename}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#B92C14] text-[#B92C14] hover:bg-[#B92C14] hover:text-[#FFFFFF]"
                    >
                      <Download className="w-3.5 h-3.5" /> Download the vertical file
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C6CCE4] text-[#4E5570]">
                      <Download className="w-3.5 h-3.5" /> Download unlocks after you approve
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#454B66]">
                  {selected.status === 'approved' ? APPROVAL_WORDING.downloadReady : APPROVAL_WORDING.downloadLocked}
                </p>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
