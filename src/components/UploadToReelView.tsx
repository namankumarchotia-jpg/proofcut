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
import { apiFetchJson, formatApiErrorForUi } from '../lib/apiClient';
import { listDistilledStyles } from '../lib/distilledStyles';
import { validateUploadMedia } from '../lib/uploadReel';

interface UploadToReelViewProps {
  workspace: CreatorWorkspace;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
}

type Phase = 'idle' | 'validating' | 'building' | 'ready' | 'error';

const STAGES = [
  'Validate file type and size',
  'Upload and reframe to 9:16 (FFmpeg)',
  'Segment scenes by pacing plan',
  'Draft hook, captions and checks',
  'Wait for your approval (auto-publish OFF)',
] as const;

export function UploadToReelView({ workspace, onWorkspaceUpdated }: UploadToReelViewProps) {
  const records = workspace.uploadReels ?? [];
  const styles = useMemo(() => listDistilledStyles(), []);
  const [file, setFile] = useState<{
    name: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string;
    isImage: boolean;
  } | null>(null);
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [styleId, setStyleId] = useState('');
  const [subjectX, setSubjectX] = useState(50);
  const [subjectY, setSubjectY] = useState(45);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [imagePlaying, setImagePlaying] = useState(false);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const selected: UploadReelRecord | null =
    records.find((r) => r.id === selectedId) ?? records[0] ?? null;
  const activeScene = selected
    ? selected.scenes.find((s) => elapsed >= s.startSec && elapsed < s.endSec) ??
      selected.scenes[selected.scenes.length - 1]
    : null;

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
  }, [selected?.id]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setError(null);
    setNotice(null);
    const validation = validateUploadMedia({
      filename: picked.name,
      mimeType: picked.type,
      sizeBytes: picked.size,
    });
    if (!validation.ok || !validation.kind) {
      setFile(null);
      setPhase('error');
      setError(validation.errors.join(' '));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setFile({
        name: picked.name,
        mimeType: picked.type || (validation.kind === 'image' ? 'image/png' : 'video/mp4'),
        sizeBytes: picked.size,
        dataUrl: String(reader.result || ''),
        isImage: validation.kind === 'image',
      });
      setPhase('idle');
    };
    reader.onerror = () => {
      setPhase('error');
      setError('Could not read that file in the browser. Try a different file.');
    };
    reader.readAsDataURL(picked);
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
    if (!validation.ok) {
      setPhase('error');
      setError(validation.errors.join(' '));
      return;
    }
    const style = styles.find((s) => s.id === styleId);
    setPhase('building');
    try {
      const data = await apiFetchJson<{
        uploadReel: UploadReelRecord;
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/upload-reel`, {
        method: 'POST',
        timeoutMs: 90_000,
        body: {
          filename: file.name,
          mimeType: file.mimeType,
          base64Data: file.dataUrl,
          subjectXNorm: subjectX / 100,
          subjectYNorm: subjectY / 100,
          title: title.trim(),
          topic: topic.trim(),
          styleLabel: style?.sourceLabel,
          avgShotLengthSec: style?.patterns.avgShotLengthSec,
        },
      });
      onWorkspaceUpdated(data.workspace);
      setSelectedId(data.uploadReel.id);
      setPhase('ready');
      setNotice(
        `Built "${data.uploadReel.title}" — ${data.uploadReel.scenes.length} scenes, ${data.uploadReel.totalDurationSec}s. It is waiting for your approval; nothing was published.`
      );
    } catch (err) {
      setPhase('error');
      setError(formatApiErrorForUi(err));
    }
  }

  async function handleDecision(action: 'approve' | 'rework' | 'reject') {
    if (!selected) return;
    setDecisionBusy(true);
    setError(null);
    try {
      const data = await apiFetchJson<{
        uploadReel: UploadReelRecord;
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/upload-reels/${selected.id}/decision`, {
        method: 'POST',
        body: { action },
      });
      onWorkspaceUpdated(data.workspace);
      setNotice(
        action === 'approve'
          ? 'Approved. Download is unlocked for manual posting — auto-publish remains OFF.'
          : action === 'rework'
            ? 'Rework requested. Adjust the topic/style and build again; this draft stays unapproved.'
            : 'Rejected. This draft will not be posted or exported.'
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
      <section className="border border-[#26262e] p-5 bg-[#111114] space-y-4">
        <div className="border-b border-[#26262e] pb-2 space-y-2">
          <h3 className="text-sm font-semibold text-[#f3f2ee] flex items-center gap-2">
            <Clapperboard className="w-4 h-4 text-[#d9a441]" /> Upload to Reel
          </h3>
          <p className="text-xs text-[#a8a69e]">
            Upload your own video or image and ProofCut reframes it to 9:16, cuts it into
            pacing-plan scenes, and drafts a hook, captions and voiceover lines for your
            approval. Honest label: your media is <strong className="text-[#f3f2ee]">not
            AI-analysed</strong> — captions are deterministic templates from your title/topic,
            and scene cuts are pacing segments, not detected shots.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start text-xs">
          <div className="lg:col-span-7 space-y-3">
            <div>
              <label htmlFor="upload-reel-file" className="block font-medium text-[#f3f2ee] mb-1">
                Upload video or image (MP4, WebM, MOV, PNG, JPG, WebP — max 12 MB)
              </label>
              <input
                id="upload-reel-file"
                type="file"
                accept="video/mp4,video/webm,video/quicktime,image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="w-full text-xs border border-[#2e2e38] p-1.5 bg-[#0e0e12] text-[#f3f2ee]"
              />
              {file && (
                <p className="font-mono text-[11px] text-[#a8a69e] mt-1">
                  {file.name} · {(file.sizeBytes / (1024 * 1024)).toFixed(1)} MB ·{' '}
                  {file.isImage ? 'image (held as a still)' : 'video'}
                </p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="upload-reel-title" className="block font-medium text-[#f3f2ee] mb-1">
                  Title (optional)
                </label>
                <input
                  id="upload-reel-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Morning run, day one"
                  className="w-full border border-[#2e2e38] p-2 bg-[#0e0e12] text-[#f3f2ee]"
                />
              </div>
              <div>
                <label htmlFor="upload-reel-topic" className="block font-medium text-[#f3f2ee] mb-1">
                  Topic (drives hook and captions)
                </label>
                <input
                  id="upload-reel-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="index funds"
                  className="w-full border border-[#2e2e38] p-2 bg-[#0e0e12] text-[#f3f2ee]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="upload-reel-style" className="block font-medium text-[#f3f2ee] mb-1">
                Learned pacing style (optional)
              </label>
              <select
                id="upload-reel-style"
                value={styleId}
                onChange={(e) => setStyleId(e.target.value)}
                className="w-full border border-[#2e2e38] p-2 bg-[#0e0e12] text-[#f3f2ee]"
              >
                <option value="">No style — default 3s cuts</option>
                {styles.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sourceLabel} — {s.patterns.avgShotLengthSec}s/shot,{' '}
                    {s.patterns.cutsPerMinute} cuts/min (n=1)
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#8f8d85] mt-1">
                Each style is measured from one reference video (n=1), so pacing is a guide,
                not a niche rule.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="upload-reel-x" className="flex justify-between font-mono mb-1">
                  <span>Subject X</span>
                  <strong className="text-[#d9a441]">{subjectX}%</strong>
                </label>
                <input
                  id="upload-reel-x"
                  type="range"
                  min={0}
                  max={100}
                  value={subjectX}
                  onChange={(e) => setSubjectX(Number(e.target.value))}
                  className="w-full accent-[#d9a441]"
                />
              </div>
              <div>
                <label htmlFor="upload-reel-y" className="flex justify-between font-mono mb-1">
                  <span>Subject Y</span>
                  <strong className="text-[#d9a441]">{subjectY}%</strong>
                </label>
                <input
                  id="upload-reel-y"
                  type="range"
                  min={0}
                  max={100}
                  value={subjectY}
                  onChange={(e) => setSubjectY(Number(e.target.value))}
                  className="w-full accent-[#d9a441]"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleBuild}
              disabled={!file || phase === 'building' || phase === 'validating'}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40 cursor-pointer"
            >
              {phase === 'building' || phase === 'validating' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {phase === 'building' ? 'Building your reel…' : 'Build reel from upload'}
            </button>
            {notice && (
              <p className="font-mono border border-[#343440] bg-[#0e0e12] p-2 text-[#f3f2ee]">{notice}</p>
            )}
            {error && (
              <p role="alert" className="font-mono border border-[#d9a441] bg-[#16161b] p-2 text-[#f3f2ee]">
                <span className="text-[#d9a441]">[ERROR]</span> {error}
              </p>
            )}
          </div>

          <div className="lg:col-span-5 space-y-2">
            <p className="font-medium text-[#f3f2ee]">Progress</p>
            <ol className="space-y-1.5">
              {STAGES.map((stage, i) => (
                <li
                  key={stage}
                  className={`flex items-center gap-2 border px-2 py-1.5 font-mono text-[11px] ${
                    stageDone(i)
                      ? 'border-[#343440] text-[#f3f2ee]'
                      : stageActive(i)
                        ? 'border-[#d9a441] text-[#d9a441]'
                        : 'border-[#26262e] text-[#8f8d85]'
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
            <p className="text-[11px] text-[#8f8d85]">
              Free and local: FFmpeg reframe plus deterministic drafting. No provider call, no
              cost, and nothing is posted for you.
            </p>
          </div>
        </div>
      </section>

      {records.length > 0 && (
        <section className="border border-[#26262e] p-5 bg-[#111114] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#26262e] pb-2">
            <h3 className="text-sm font-semibold text-[#f3f2ee]">
              Upload reels ({records.length})
            </h3>
            <select
              aria-label="Choose upload reel"
              value={selected?.id ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="border border-[#2e2e38] p-1.5 bg-[#0e0e12] text-[#f3f2ee] text-xs max-w-full"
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
                <div className="relative mx-auto w-full max-w-[270px] aspect-[9/16] border border-[#2e2e38] bg-[#0a0a0b] overflow-hidden">
                  {selected.isImage ? (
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
                    <p className="absolute top-3 left-3 right-3 text-center font-semibold text-[#f3f2ee] bg-black/55 px-2 py-1">
                      {selected.hook}
                    </p>
                  )}
                  <p className="absolute bottom-14 left-3 right-3 text-center font-medium text-[#f3f2ee] bg-black/55 px-2 py-1">
                    {activeScene.onScreenCaption}
                  </p>
                  <p className="absolute bottom-3 left-3 font-mono text-[10px] text-[#d9a441] bg-black/55 px-1.5 py-0.5">
                    Scene {activeScene.sceneNumber}/{selected.scenes.length} · {elapsed.toFixed(1)}s
                  </p>
                  {selected.credit && (
                    <p className="absolute bottom-3 right-3 max-w-[55%] truncate text-right font-mono text-[9px] leading-tight text-[#f3f2ee]/90 bg-black/45 px-1.5 py-0.5">
                      {selected.credit.overlayText}
                    </p>
                  )}
                </div>
                {selected.isImage && (
                  <button
                    type="button"
                    onClick={() => setImagePlaying((p) => !p)}
                    className="mx-auto flex items-center gap-1.5 px-3 py-1.5 border border-[#2e2e38] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] cursor-pointer"
                  >
                    {imagePlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {imagePlaying ? 'Pause caption preview' : 'Play caption preview'}
                  </button>
                )}
                <p className="text-center font-mono text-[11px] text-[#a8a69e]">
                  {selected.clip.outputWidth}×{selected.clip.outputHeight} ·{' '}
                  {selected.totalDurationSec}s · auto-publish OFF
                </p>
              </div>

              <div className="lg:col-span-8 space-y-4">
                <div>
                  <p className="text-sm font-semibold text-[#f3f2ee]">{selected.title}</p>
                  <p className="text-[#a8a69e]">Hook: “{selected.hook}”</p>
                  <p className="font-mono text-[11px] text-[#d9a441]">{selected.pacingLabel}</p>
                  <p className="font-mono text-[11px] text-[#a8a69e]">
                    Status: {selected.status.replace(/_/g, ' ')}
                    {selected.lintPassed ? ' · checks passing' : ' · blocked by checks'}
                  </p>
                </div>

                {selected.blockingIssues.length > 0 && (
                  <div className="border border-[#d9a441] bg-[#16161b] p-3 space-y-1">
                    <p className="font-semibold text-[#d9a441] flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" /> Why this is blocked from approval
                    </p>
                    {selected.blockingIssues.map((issue) => (
                      <p key={issue} className="text-[#f3f2ee]">{issue}</p>
                    ))}
                    <p className="text-[#a8a69e]">
                      What next: request rework, fix the topic/title, and build again.
                    </p>
                  </div>
                )}

                <div>
                  <p className="font-medium text-[#f3f2ee] mb-1">Scenes</p>
                  <ol className="space-y-1">
                    {selected.scenes.map((scene) => (
                      <li
                        key={scene.sceneNumber}
                        className={`border px-2 py-1.5 ${
                          scene.sceneNumber === activeScene.sceneNumber
                            ? 'border-[#d9a441]'
                            : 'border-[#26262e]'
                        }`}
                      >
                        <span className="font-mono text-[#d9a441]">
                          {scene.startSec}s–{scene.endSec}s
                        </span>{' '}
                        <span className="text-[#f3f2ee]">{scene.onScreenCaption}</span>
                        <span className="block text-[#a8a69e]">
                          Voiceover (not on screen): “{scene.voiceoverLine}”
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div>
                  <p className="font-medium text-[#f3f2ee] mb-1">
                    Deterministic checks (not an AI critique score)
                  </p>
                  <ul className="space-y-1">
                    {selected.checks.map((check) => (
                      <li key={check.id} className="flex gap-2">
                        <span
                          className={`font-mono uppercase shrink-0 ${
                            check.status === 'pass'
                              ? 'text-[#d9a441]'
                              : check.status === 'fail'
                                ? 'text-red-300'
                                : 'text-[#a8a69e]'
                          }`}
                        >
                          {check.status}
                        </span>
                        <span className="text-[#a8a69e]">
                          <span className="text-[#f3f2ee]">{check.label}:</span> {check.detail}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1 text-[#a8a69e]">
                  <p>
                    <span className="text-[#f3f2ee]">Post caption / description:</span>
                  </p>
                  <pre className="whitespace-pre-wrap font-sans border border-[#26262e] bg-[#0e0e12] p-2">
                    {selected.postCaption.text}
                  </pre>
                  {selected.credit && (
                    <p className="text-[11px]">
                      Bottom overlay (small font, recorded for export): “{selected.credit.overlayText}”.
                      Credit is attribution, not permission — permission comes from client
                      authorization, your own footage, a Creative Commons licence, or your own
                      attested fair-use check.
                    </p>
                  )}
                  <p>{selected.licenceNote}</p>
                  <p>{selected.musicNote}</p>
                  {selected.honestyNotes.map((note) => (
                    <p key={note} className="text-[11px]">{note}</p>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={decisionBusy || selected.status !== 'pending_approval' || !selected.lintPassed}
                    onClick={() => handleDecision('approve')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] disabled:opacity-40 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    disabled={decisionBusy || selected.status === 'rejected' || selected.status === 'rework_requested'}
                    onClick={() => handleDecision('rework')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#2e2e38] bg-[#16161b] text-[#f3f2ee] hover:border-[#d9a441] disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Request rework
                  </button>
                  <button
                    type="button"
                    disabled={decisionBusy || selected.status === 'rejected'}
                    onClick={() => handleDecision('reject')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#2e2e38] bg-[#16161b] text-[#f3f2ee] hover:border-red-300 disabled:opacity-40 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Reject
                  </button>
                  {selected.status === 'approved' ? (
                    <a
                      href={selected.clip.mediaUrl}
                      download={selected.clip.outputFilename}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#d9a441] text-[#d9a441] hover:bg-[#d9a441] hover:text-[#0a0a0b]"
                    >
                      <Download className="w-3.5 h-3.5" /> Download 9:16 file
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#26262e] text-[#8f8d85]">
                      <Download className="w-3.5 h-3.5" /> Download unlocks after approval
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#8f8d85]">
                  Approval never posts anything. It only unlocks download for manual handover;
                  captions and voiceover lines above are the draft to apply in your editor.
                </p>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
