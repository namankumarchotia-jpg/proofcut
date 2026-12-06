import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, History, Loader2, Music, RefreshCw, Send, XCircle } from 'lucide-react';
import type { CreatorWorkspace, KaraokeCaptionStyleId, ReelRun } from '../types/studio';
import {
  formatInr,
  formatUsd,
  getKeySourceDisplayLabel,
  summarizeRunModels,
} from '../lib/costCalculator';
import { apiFetchJson, formatApiErrorForUi } from '../lib/apiClient';
import {
  buildClipHandoverPack,
  buildSafeHashtagPack,
  computeClipRetentionCurve,
  createDefaultBrandKit,
} from '../lib/desktopFeatures';
import { ReelCanvasPlayer } from './ReelCanvasPlayer';

interface StudioViewProps {
  workspace: CreatorWorkspace;
  initialRunId?: string;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
}

export function StudioView({ workspace, initialRunId, onWorkspaceUpdated }: StudioViewProps) {
  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    initialRunId ?? workspace.reelRuns[0]?.id ?? null
  );
  const selectedRun: ReelRun | undefined =
    workspace.reelRuns.find((r) => r.id === selectedRunId) ?? workspace.reelRuns[0];

  const [selectedCaptionId, setSelectedCaptionId] = useState<string>('');
  const [editedCaption, setEditedCaption] = useState('');
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [reworkBusy, setReworkBusy] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // One-sentence targeted edit state (Section 4 & 12)
  const [editPart, setEditPart] = useState<'hook' | 'captions' | 'scenes'>('hook');
  const [editSentence, setEditSentence] = useState('');
  const [targetedBusy, setTargetedBusy] = useState(false);

  // Manual post link paste-back state (Section 4)
  const [postedUrl, setPostedUrl] = useState('');
  const [postedSlot, setPostedSlot] = useState<'10:30 PM IST' | '12:30 AM IST' | 'Other'>('10:30 PM IST');
  const [postingBusy, setPostingBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Desktop-product Studio state: Karaoke style, Beat-Sync track switch, Cover PNG for pack export
  const activeBrandKit = workspace.brandKit ?? createDefaultBrandKit();
  const [karaokeStyle, setKaraokeStyle] = useState<KaraokeCaptionStyleId>(
    selectedRun?.karaokeStyle ?? activeBrandKit.defaultCaptionStyle
  );
  const [beatSyncTrackId, setBeatSyncTrackId] = useState<string>(
    selectedRun?.licensedMusicAssetId ?? ''
  );
  const [beatSyncBusy, setBeatSyncBusy] = useState(false);
  const [latestCoverUrl, setLatestCoverUrl] = useState<string | null>(null);

  const licensedTracks = useMemo(
    () =>
      workspace.materials.filter(
        (m) => m.kind === 'licensed_music_track' && m.commercialAllowed !== false && Boolean(m.mediaUrl)
      ),
    [workspace.materials]
  );

  useEffect(() => {
    if (initialRunId && workspace.reelRuns.some((r) => r.id === initialRunId)) {
      setSelectedRunId(initialRunId);
    }
  }, [initialRunId, workspace.reelRuns]);

  useEffect(() => {
    if (!selectedRun) return;
    setKaraokeStyle(selectedRun.karaokeStyle ?? activeBrandKit.defaultCaptionStyle);
    setBeatSyncTrackId(selectedRun.licensedMusicAssetId ?? '');
  }, [selectedRun?.id, selectedRun?.karaokeStyle, selectedRun?.licensedMusicAssetId, activeBrandKit.defaultCaptionStyle]);

  useEffect(() => {
    if (!selectedRun) return;
    setSelectedCaptionId(selectedRun.selectedCaptionId ?? selectedRun.captionOptions[0]?.id ?? '');
    setEditedCaption(selectedRun.caption ?? '');
    setPostedUrl(selectedRun.postedUrl ?? '');
    setStatusNotice(null);
    setErrorMsg(null);
  }, [selectedRun?.id, selectedRun?.caption, selectedRun?.selectedCaptionId, selectedRun?.postedUrl]);

  function handleSelectCaptionOption(optId: string) {
    if (!selectedRun) return;
    const found = selectedRun.captionOptions.find((c) => c.id === optId);
    if (!found) return;
    setSelectedCaptionId(found.id);
    setEditedCaption(found.text);
  }

  async function handleTargetedEdit() {
    if (!selectedRun || !editSentence.trim()) return;
    setTargetedBusy(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const data = await apiFetchJson<{ run: ReelRun; workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/reels/${selectedRun.id}/targeted-edit`,
        {
          method: 'POST',
          timeoutMs: 40_000,
          body: { affectedPart: editPart, instruction: editSentence.trim() },
        }
      );
      onWorkspaceUpdated(data.workspace);
      setEditSentence('');
      setStatusNotice(`Updated only "${editPart}" (saved as v${data.run.versions.length}; prior versions kept).`);
    } catch (err) {
      setErrorMsg(formatApiErrorForUi(err));
    } finally {
      setTargetedBusy(false);
    }
  }

  async function handleRestoreVersion(versionNum: number) {
    if (!selectedRun) return;
    setErrorMsg(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/reels/${selectedRun.id}/restore-version`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: versionNum }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Restore failed.');
      onWorkspaceUpdated(data.workspace);
      setStatusNotice(`Restored v${versionNum}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed.');
    }
  }

  async function handleDecision(action: 'approve' | 'reject') {
    if (!selectedRun) return;
    setApprovalBusy(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/reels/${selectedRun.id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          selectedCaptionId,
          editedCaption: editedCaption.trim(),
          note: action === 'approve' ? 'Approved by creator for manual posting.' : 'Rejected by creator.',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Decision failed.');
      onWorkspaceUpdated(data.workspace);
      setStatusNotice(
        action === 'approve'
          ? 'Approved for manual posting. If you edited the caption, a Voice Rule proposal was queued in Voice & Material for your explicit Yes/No.'
          : 'Marked as rejected.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Decision failed.');
    } finally {
      setApprovalBusy(false);
    }
  }

  async function handleReworkFailedRun() {
    if (!selectedRun) return;
    setReworkBusy(true);
    setErrorMsg(null);
    try {
      const data = await apiFetchJson<{ run: ReelRun; workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/studio/make-reel`,
        {
          method: 'POST',
          timeoutMs: 95_000,
          body: {
            reworkFromRunId: selectedRun.id,
            strictPassCheck: false,
            includeVoiceover: Boolean(selectedRun.audioWavBase64),
            ttsVoiceName: selectedRun.audioVoiceName,
            licensedMusicAssetId: selectedRun.licensedMusicAssetId,
          },
        }
      );
      onWorkspaceUpdated(data.workspace);
      setSelectedRunId(data.run.id);
      setStatusNotice(`Created reworked run "${data.run.title}" using Stranger Critique feedback.`);
    } catch (err) {
      setErrorMsg(formatApiErrorForUi(err));
    } finally {
      setReworkBusy(false);
    }
  }

  async function handleLogPostedUrl() {
    if (!selectedRun) return;
    setPostingBusy(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/reels/${selectedRun.id}/posted`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postedUrl: postedUrl.trim(), postedSlotIst: postedSlot }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to log post link.');
      onWorkspaceUpdated(data.workspace);
      setStatusNotice('Logged as posted manually and added an empty outcome row in Runs & Results (missing numbers stay blank until 48h insights arrive).');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to log post link.');
    } finally {
      setPostingBusy(false);
    }
  }

  function copyText(id: string, text: string) {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  async function handleKaraokeStyleChange(nextStyle: KaraokeCaptionStyleId) {
    setKaraokeStyle(nextStyle);
    if (!selectedRun) return;
    try {
      const data = await apiFetchJson<{ workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/reels/${selectedRun.id}/karaoke-style`,
        { method: 'PUT', body: { karaokeStyle: nextStyle } }
      );
      onWorkspaceUpdated(data.workspace);
    } catch {
      // Keep preview responsive even if save fails
    }
  }

  async function handleApplyBeatSyncTrack() {
    if (!selectedRun) return;
    setBeatSyncBusy(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const data = await apiFetchJson<{ run: ReelRun; workspace: CreatorWorkspace }>(
        `/api/creators/${workspace.id}/reels/${selectedRun.id}/beat-sync`,
        { method: 'POST', body: { licensedMusicAssetId: beatSyncTrackId } }
      );
      onWorkspaceUpdated(data.workspace);
      setStatusNotice(
        data.run.musicTrack
          ? `Synced scene cuts to "${data.run.musicTrack.title}" (${data.run.musicTrack.bpm ? `${data.run.musicTrack.bpm} BPM` : 'timed'}).`
          : 'Removed background music — returned to voice/text-led timed cuts.'
      );
    } catch (err) {
      setErrorMsg(formatApiErrorForUi(err));
    } finally {
      setBeatSyncBusy(false);
    }
  }

  function handleDownloadClipPack() {
    if (!selectedRun) return;
    const pack = buildClipHandoverPack(
      selectedRun,
      workspace.handle,
      selectedRun.brandKitSnapshot ?? activeBrandKit,
      Boolean(latestCoverUrl)
    );
    const jsonBlob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const jsonUrl = URL.createObjectURL(jsonBlob);
    const a = document.createElement('a');
    a.href = jsonUrl;
    a.download = `${workspace.handle.replace('@', '')}-${selectedRun.id}-clip-pack.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(jsonUrl), 5000);

    if (latestCoverUrl) {
      const coverLink = document.createElement('a');
      coverLink.href = latestCoverUrl;
      coverLink.download = `${workspace.handle.replace('@', '')}-${selectedRun.id}-cover.png`;
      coverLink.click();
    }
    setStatusNotice(
      `Downloaded Clip Handover Pack (${selectedRun.captionOptions.length} captions, safe hashtag pack, beat-sync cut sheet, AI disclosure${latestCoverUrl ? ', + cover.png' : ''}).`
    );
  }

  if (!selectedRun) {
    return (
      <div className="border border-black p-6 text-sm text-black">
        No runs yet for {workspace.handle}. Go to Overview and press <strong>Run Agent Team Now</strong>.
      </div>
    );
  }

  const isPassedToday = selectedRun.decision === 'nothing_worth_making';
  const isFailedCritique = selectedRun.approvalStatus === 'blocked_failed_critique';
  const isApproved =
    selectedRun.approvalStatus === 'approved_ready_to_post' ||
    selectedRun.approvalStatus === 'posted_manually';

  return (
    <div className="space-y-6">
      {/* Run Selector Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black pb-3">
        <div>
          <p className="text-xs font-mono text-neutral-600">
            Selected Run · {new Date(selectedRun.createdAt).toLocaleString()} · {selectedRun.durationMs ? `${(selectedRun.durationMs / 1000).toFixed(1)}s` : 'fixture'} ·{' '}
            {formatUsd(selectedRun.totalCostUsd)} ({formatInr(selectedRun.totalCostInr)})
          </p>
          <p className="text-[11px] font-mono text-neutral-700">
            Key Source: {selectedRun.keySourceLabel ?? getKeySourceDisplayLabel(selectedRun.keySource)} · Models:{' '}
            {summarizeRunModels(selectedRun.costBreakdown)}
          </p>
          <h2 className="text-lg font-semibold text-black">{selectedRun.title}</h2>
        </div>
        <select
          aria-label="Select reel run"
          value={selectedRun.id}
          onChange={(e) => setSelectedRunId(e.target.value)}
          className="text-xs font-mono border border-black bg-white px-2.5 py-2 max-w-full sm:max-w-xs"
        >
          {workspace.reelRuns.map((r) => (
            <option key={r.id} value={r.id}>
              [{r.approvalStatus.replace(/_/g, ' ')}] {r.title}
            </option>
          ))}
        </select>
      </div>

      {errorMsg && (
        <div role="alert" className="border-2 border-black bg-neutral-100 p-3 text-sm font-mono text-black">
          [ERROR] {errorMsg}
        </div>
      )}
      {statusNotice && (
        <div className="border border-black bg-neutral-50 p-3 text-sm text-black">
          {statusNotice}
        </div>
      )}

      {/* Honest "Nothing Worth Making Today" or Cost-Stopped State */}
      {isPassedToday ? (
        <div className="border-2 border-black p-5 bg-neutral-50 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-black">
              [{selectedRun.approvalStatus === 'stopped_cost_limit' ? 'STOPPED — COST LIMIT' : 'NOTHING WORTH MAKING TODAY'}]
            </h3>
            <span className="text-xs font-mono text-neutral-700">
              Cost: {formatUsd(selectedRun.totalCostUsd)} ({formatInr(selectedRun.totalCostInr)})
            </span>
          </div>
          <p className="text-sm text-black">{selectedRun.nothingWorthMakingReason}</p>
          <p className="text-xs font-mono text-neutral-600">{selectedRun.trendFreshnessNote}</p>

          {selectedRun.council.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              {selectedRun.council.map((c, idx) => (
                <div key={idx} className="border border-neutral-400 bg-white p-3 space-y-1">
                  <div className="flex justify-between text-xs font-mono font-semibold">
                    <span>{c.role}</span>
                    <span>[{c.stance.toUpperCase()}]</span>
                  </div>
                  <p className="text-xs text-black leading-relaxed">{c.argument}</p>
                  <p className="text-xs text-neutral-600">Risk: {c.keyRisk}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Playable Video, Cover, Approval & Manual Handover */}
          <div className="lg:col-span-5 space-y-5">
            <div className="border border-black p-4 bg-white space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-300 pb-2 text-xs font-mono">
                <span>FORMAT: {selectedRun.recommendedFormat.toUpperCase()}</span>
                <span>STATE: [{selectedRun.approvalStatus.replace(/_/g, ' ').toUpperCase()}]</span>
              </div>

              {selectedRun.recommendedFormat !== 'reel' && (
                <div className="border border-black bg-neutral-100 p-2.5 text-xs text-black">
                  <strong>Format note:</strong> Orchestrator recommends a{' '}
                  <strong>{selectedRun.recommendedFormat}</strong> rather than forcing a Reel: {selectedRun.formatReason}
                </div>
              )}

              <ReelCanvasPlayer
                run={selectedRun}
                materials={workspace.materials}
                creatorHandle={workspace.handle}
                brandKit={selectedRun.brandKitSnapshot ?? activeBrandKit}
                karaokeStyle={karaokeStyle}
                onKaraokeStyleChange={handleKaraokeStyleChange}
                onCoverReady={setLatestCoverUrl}
              />
            </div>

            {/* Creator Approval Gate */}
            <div className="border border-black p-4 bg-white space-y-3">
              <div className="flex items-center justify-between border-b border-neutral-300 pb-2">
                <h3 className="text-sm font-semibold text-black">Creator Approval & Handover</h3>
                <span className="text-xs font-mono text-neutral-600">Auto-publish: OFF</span>
              </div>

              {isFailedCritique ? (
                <div className="border border-black bg-neutral-100 p-3 space-y-3">
                  <p className="text-sm font-semibold text-black">
                    [FAILED STRANGER CRITIQUE — BLOCKED FROM APPROVAL]
                  </p>
                  <p className="text-xs text-neutral-800">
                    A failed video is never shown as ready. Fix the flagged issues or start a new run.
                  </p>
                  <button
                    type="button"
                    onClick={handleReworkFailedRun}
                    disabled={reworkBusy || workspace.systemPaused}
                    className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold bg-black text-white border border-black hover:bg-neutral-800 disabled:opacity-40"
                  >
                    {reworkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    {reworkBusy ? 'Reworking from Stranger Notes...' : 'Rework Using Stranger Feedback'}
                  </button>
                </div>
              ) : (
                <>
                  <div className="text-xs text-neutral-700 space-y-1 font-mono bg-neutral-50 border border-neutral-300 p-2.5">
                    <p>Suggested time: {selectedRun.suggestedPostTimeIst}</p>
                    <p>{selectedRun.aiDisclosure.disclosureText}</p>
                    {selectedRun.aiDisclosure.platformFlags.map((f, i) => (
                      <p key={i}>• {f}</p>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleDecision('approve')}
                      disabled={approvalBusy || isApproved}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-black text-white border border-black hover:bg-neutral-800 disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {isApproved ? 'Approved by Creator' : 'Approve for Manual Posting'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision('reject')}
                      disabled={approvalBusy}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs border border-black bg-white text-black hover:bg-neutral-100"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'ig-handover',
                        `${editedCaption}\n\n[${selectedRun.aiDisclosure.disclosureText}]\n[Suggested time: ${selectedRun.suggestedPostTimeIst}]`
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs border border-neutral-400 text-black hover:bg-neutral-100"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedId === 'ig-handover' ? 'Copied Instagram Handover' : 'Copy Caption + AI Disclosure'}
                  </button>

                  {/* Paste-Back Live Post URL after manual posting */}
                  {isApproved && (
                    <div className="pt-3 border-t border-neutral-300 space-y-2">
                      <p className="text-xs font-semibold text-black">
                        After you post manually, paste back the link:
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="url"
                          value={postedUrl}
                          onChange={(e) => setPostedUrl(e.target.value)}
                          placeholder="https://www.instagram.com/reel/..."
                          className="flex-1 px-2.5 py-1.5 text-xs border border-neutral-400 bg-white"
                        />
                        <select
                          aria-label="Posting time slot"
                          value={postedSlot}
                          onChange={(e) => setPostedSlot(e.target.value as '10:30 PM IST' | '12:30 AM IST' | 'Other')}
                          className="px-2 py-1.5 text-xs border border-neutral-400 bg-white"
                        >
                          <option value="10:30 PM IST">10:30 PM IST</option>
                          <option value="12:30 AM IST">12:30 AM IST</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={handleLogPostedUrl}
                        disabled={postingBusy}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-black bg-white text-black hover:bg-neutral-100"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {selectedRun.approvalStatus === 'posted_manually'
                          ? 'Update Posted Link'
                          : 'Mark Posted Manually & Open Results Row'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* YouTube Shorts Handover (Section 4) */}
            {selectedRun.youtubeHandover && (
              <div className="border border-neutral-400 p-4 bg-white space-y-2">
                <div className="flex items-center justify-between border-b border-neutral-300 pb-1.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-black">
                    YouTube Shorts Handover (Manual)
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'yt-handover',
                        `Title: ${selectedRun.youtubeHandover!.title}\n\n${selectedRun.youtubeHandover!.description}\n\nAltered or synthetic content: ${selectedRun.youtubeHandover!.alteredOrSyntheticAnswer}`
                      )
                    }
                    className="text-xs underline text-black"
                  >
                    {copiedId === 'yt-handover' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="text-xs">
                  <strong>Title:</strong> {selectedRun.youtubeHandover.title}
                </p>
                <p className="text-xs whitespace-pre-line text-neutral-700">
                  {selectedRun.youtubeHandover.description}
                </p>
                <p className="text-xs font-mono border border-neutral-300 bg-neutral-50 p-2">
                  Altered / synthetic content answer:{' '}
                  <strong>{selectedRun.youtubeHandover.alteredOrSyntheticAnswer}</strong> (
                  {selectedRun.youtubeHandover.disclosureReason})
                </p>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: 3 Captions, 1-Sentence Edit, Critique, Measurable Checks, Council */}
          <div className="lg:col-span-7 space-y-5">
            {/* Three Captions in Different Styles (Section 4 & 13) */}
            <section className="border border-black p-4 bg-white space-y-3">
              <div className="flex items-baseline justify-between border-b border-neutral-300 pb-2">
                <h3 className="text-sm font-semibold text-black">
                  Three Captions in Different Styles (11 PM Friend Voice · Max 1 Hashtag)
                </h3>
                <span className="text-xs font-mono text-neutral-600">Pick one or edit below</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {selectedRun.captionOptions.map((opt) => {
                  const chosen = selectedCaptionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectCaptionOption(opt.id)}
                      className={`text-left p-3 border text-xs space-y-1.5 ${
                        chosen ? 'border-2 border-black bg-neutral-50' : 'border-neutral-300 hover:border-black'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono font-semibold">
                        <span>{opt.label}</span>
                        <span>[{opt.lintPassed ? 'LINT OK' : 'CHECK'}]</span>
                      </div>
                      <p className="whitespace-pre-line text-black leading-relaxed">{opt.text}</p>
                      {opt.lintIssues.length > 0 && (
                        <p className="font-mono text-[11px] text-neutral-700">
                          Flags: {opt.lintIssues.join(' ')}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>

              <div>
                <label htmlFor="chosen-caption-edit" className="block text-xs font-medium text-neutral-700 mb-1">
                  Final caption for handover (editing asks before updating your Voice Profile):
                </label>
                <textarea
                  id="chosen-caption-edit"
                  rows={3}
                  value={editedCaption}
                  onChange={(e) => setEditedCaption(e.target.value)}
                  className="w-full p-2.5 text-sm border border-neutral-400 bg-white text-black focus:outline-none focus:border-black"
                />
              </div>

              {/* Safe Single-Hashtag Pack + Download Clip Pack (Feature 5) */}
              {(() => {
                const hashPack = buildSafeHashtagPack(selectedRun, workspace.handle);
                return (
                  <div className="border-t border-neutral-300 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <p className="font-semibold text-black">
                        Hashtag Pack (Max 1 Hashtag · Zero Hype Words):{' '}
                        <span className="font-mono underline">{hashPack.primaryRecommendedTag}</span>
                      </p>
                      <p className="font-mono text-[11px] text-neutral-600">
                        Single-pick alternatives: {hashPack.optionalSinglePickAlternatives.join(' · ')} — {hashPack.ruleNote}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadClipPack}
                      className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold bg-black text-white border border-black hover:bg-neutral-800 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Clip Pack
                    </button>
                  </div>
                );
              })()}
            </section>

            {/* Beat-Sync Editor (Feature 4: Any Imported Openverse Track + Beat Grid + Cut Times) */}
            <section className="border border-neutral-400 p-4 bg-white space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-300 pb-2">
                <div className="flex items-center gap-1.5">
                  <Music className="w-4 h-4" />
                  <h3 className="text-sm font-semibold text-black">
                    Beat-Sync Editing & Cut Timeline
                  </h3>
                </div>
                <span className="text-xs font-mono text-neutral-700">
                  {selectedRun.musicTrack?.bpm
                    ? `${selectedRun.musicTrack.bpm} BPM (${selectedRun.musicTrack.beatSynced ? 'ON BEAT' : 'TIMED'})`
                    : 'No BPM track synced'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label="Choose Openverse track for beat-sync"
                  value={beatSyncTrackId}
                  onChange={(e) => setBeatSyncTrackId(e.target.value)}
                  className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-neutral-400 bg-white font-mono"
                >
                  <option value="">None (voice/text-led timed cuts)</option>
                  {licensedTracks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.bpm ? `${t.bpm} BPM` : 'BPM unknown'} · {t.licence.split(' ')[0]})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleApplyBeatSyncTrack}
                  disabled={beatSyncBusy}
                  className="px-3 py-1.5 font-semibold border border-black bg-white text-black hover:bg-neutral-100 disabled:opacity-40"
                >
                  {beatSyncBusy ? 'Syncing...' : 'Snap Cuts to Beat'}
                </button>
              </div>

              {selectedRun.scenes.length > 0 && (() => {
                let cursor = 0;
                const totalDur = selectedRun.scenes.reduce((s, sc) => s + sc.durationSec, 0) || 1;
                const cuts = selectedRun.scenes.map((sc) => {
                  const start = Number(cursor.toFixed(2));
                  cursor += sc.durationSec;
                  return {
                    sceneNumber: sc.sceneNumber,
                    start,
                    end: Number(cursor.toFixed(2)),
                    durationSec: sc.durationSec,
                    beatCount: sc.beatCount,
                    beatSynced: sc.beatSynced,
                    widthPct: Math.max(12, Math.round((sc.durationSec / totalDur) * 100)),
                  };
                });
                return (
                  <div className="space-y-1.5 text-[11px] font-mono">
                    <div className="flex w-full border border-black overflow-hidden">
                      {cuts.map((c) => (
                        <div
                          key={c.sceneNumber}
                          style={{ width: `${c.widthPct}%` }}
                          className="border-r last:border-r-0 border-black p-1.5 bg-neutral-50 min-w-0"
                        >
                          <div className="font-semibold text-black truncate">
                            S{c.sceneNumber} · {c.start}s
                          </div>
                          <div className="text-neutral-700 truncate">
                            {c.beatSynced && c.beatCount ? `${c.beatCount} beats` : `${c.durationSec}s`}
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-neutral-600">
                      Cut timestamps: {cuts.map((c) => `${c.start}s`).join(' → ')} → {Number(totalDur.toFixed(2))}s total
                      {selectedRun.musicTrack?.bpm ? ` · 1 beat = ${(60 / selectedRun.musicTrack.bpm).toFixed(3)}s` : ''}
                    </p>
                  </div>
                );
              })()}
            </section>

            {/* One-Sentence Targeted Change + Version History (Section 4 & 12) */}
            <section className="border border-black p-4 bg-neutral-50 space-y-3">
              <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-semibold text-black">
                  One-Sentence Targeted Change (Redoes Only the Affected Part)
                </h3>
                <span className="text-xs font-mono text-neutral-600">
                  {selectedRun.versions.length} version(s) kept
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  aria-label="Target part to redo"
                  value={editPart}
                  onChange={(e) => setEditPart(e.target.value as 'hook' | 'captions' | 'scenes')}
                  className="px-2.5 py-2 text-xs font-mono border border-black bg-white"
                >
                  <option value="hook">Hook only</option>
                  <option value="captions">3 Captions only</option>
                  <option value="scenes">Scene lines only</option>
                </select>
                <input
                  type="text"
                  value={editSentence}
                  onChange={(e) => setEditSentence(e.target.value)}
                  placeholder='e.g., "make the hook more natural Hinglish" or "cut scene 2 to 6 words"'
                  className="flex-1 px-3 py-2 text-xs border border-neutral-400 bg-white focus:outline-none focus:border-black"
                />
                <button
                  type="button"
                  onClick={handleTargetedEdit}
                  disabled={targetedBusy || !editSentence.trim() || workspace.systemPaused}
                  className="px-3.5 py-2 text-xs font-semibold bg-black text-white border border-black hover:bg-neutral-800 disabled:opacity-40 whitespace-nowrap"
                >
                  {targetedBusy ? 'Updating...' : 'Apply 1-Part Edit'}
                </button>
              </div>

              {selectedRun.versions.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-mono">
                  <span className="inline-flex items-center gap-1 text-neutral-600">
                    <History className="w-3.5 h-3.5" /> Restore prior version:
                  </span>
                  {selectedRun.versions.map((v) => (
                    <button
                      key={v.version}
                      type="button"
                      onClick={() => handleRestoreVersion(v.version)}
                      className="px-2 py-0.5 border border-neutral-400 bg-white hover:border-black"
                      title={v.changeRequest}
                    >
                      v{v.version} ({v.affectedPart})
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Independent Stranger Critique (Picture & Sound Separately + Together) */}
            {selectedRun.critique && (
              <section className="border border-black p-4 bg-white space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-neutral-300 pb-2">
                  <h3 className="text-sm font-semibold text-black">
                    Independent Stranger Critique — [{selectedRun.critique.verdict}] ({selectedRun.critique.overallScore}/10)
                  </h3>
                  <span className="text-xs font-mono text-neutral-600">
                    Reviewer: {selectedRun.critique.reviewerModel}
                  </span>
                </div>

                <p className="text-xs font-mono text-neutral-700 bg-neutral-50 border border-neutral-300 p-2">
                  {selectedRun.critique.singleProviderNotice}
                </p>

                <p className="text-sm text-black">{selectedRun.critique.strangerSummary}</p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                  <div className="border border-neutral-300 p-2">2s Hook: {selectedRun.critique.hook2SecScore}/10</div>
                  <div className="border border-neutral-300 p-2">Sound-Off: {selectedRun.critique.soundOffReadabilityScore}/10</div>
                  <div className="border border-neutral-300 p-2">Voice: {selectedRun.critique.voiceAuthenticityScore}/10</div>
                  <div className="border border-neutral-300 p-2">Originality: {selectedRun.critique.originalityVsSlopScore}/10</div>
                  <div className="border border-neutral-300 p-2">Sound Match: {selectedRun.critique.audioMatchScore}/10</div>
                  <div className="border border-neutral-300 p-2">Night Comfort: {selectedRun.critique.nightComfortScore}/10</div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="border border-neutral-300 p-2.5">
                    <p className="font-semibold text-black mb-1">Picture Review</p>
                    <p className="text-neutral-700">{selectedRun.critique.pictureReview}</p>
                  </div>
                  <div className="border border-neutral-300 p-2.5">
                    <p className="font-semibold text-black mb-1">Sound Review</p>
                    <p className="text-neutral-700">{selectedRun.critique.soundReview}</p>
                  </div>
                </div>

                {selectedRun.critique.failedReasons.length > 0 && (
                  <div className="border border-black bg-neutral-100 p-3 text-xs space-y-1">
                    <p className="font-semibold text-black">Blocking Failure Reasons:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {selectedRun.critique.failedReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-xs text-neutral-700">
                  <strong>Suggested fix:</strong> {selectedRun.critique.suggestedFix}
                </p>

                {/* Per-Scene Retention Curve Estimate (Feature 6 — Honest Estimate, 7.2/10 Bar) */}
                {(() => {
                  const curve = computeClipRetentionCurve(selectedRun);
                  if (curve.points.length === 0) return null;
                  return (
                    <div className="border-t border-neutral-300 pt-3 space-y-2 text-xs">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-semibold text-black">
                          Retention Curve Estimate per Scene (Est. Completion: {curve.estimatedCompletionPct}%)
                        </p>
                        <span className="font-mono text-[11px] font-semibold">
                          Release Bar 7.2/10: [{curve.meetsReleaseBar ? 'PASS' : 'BLOCKED'}]
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-neutral-600">
                        Derived locally from Stranger Critique scores, scene duration & beat-sync — NOT real Instagram Insights.
                      </p>
                      <div className="space-y-1.5">
                        {curve.points.map((pt) => (
                          <div key={pt.sceneNumber} className="space-y-0.5">
                            <div className="flex items-center justify-between font-mono text-[11px]">
                              <span>
                                Scene {pt.sceneNumber} ({pt.startSec}s–{pt.endSec}s) · [{pt.dropRisk.toUpperCase()} DROP RISK]
                              </span>
                              <strong>{pt.estimatedRetentionPct}%</strong>
                            </div>
                            <div className="w-full h-2 border border-black bg-white">
                              <div className="h-full bg-black" style={{ width: `${pt.estimatedRetentionPct}%` }} />
                            </div>
                            <p className="text-[11px] text-neutral-700">{pt.reason}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </section>
            )}

            {/* Measurable Technical Checks + Screen-vs-Voice Moments (Section 10) */}
            {selectedRun.technicalChecks && (
              <section className="border border-neutral-400 p-4 bg-white space-y-3">
                <div className="flex items-baseline justify-between border-b border-neutral-300 pb-2">
                  <h3 className="text-sm font-semibold text-black">
                    Measurable Technical Checks & Screen-vs-Sound Alignment
                  </h3>
                  <span className="text-xs font-mono text-neutral-600">
                    [{selectedRun.technicalChecks.overallPassed ? 'MEASURED OK' : 'CHECK NEEDED'}]
                  </span>
                </div>

                <div className="divide-y divide-neutral-200 text-xs">
                  {selectedRun.technicalChecks.checks.map((c) => (
                    <div key={c.id} className="py-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="font-mono font-semibold mr-2">[{c.status.toUpperCase()}]</span>
                        <strong className="text-black">{c.label}:</strong>{' '}
                        <span className="text-neutral-700">{c.detail}</span>
                      </div>
                      <span className="font-mono text-neutral-800 sm:text-right sm:max-w-[42%] break-words">{c.measuredValue}</span>
                    </div>
                  ))}
                </div>

                <div className="pt-2">
                  <p className="text-xs font-semibold text-black mb-1.5">
                    Moment-by-Moment Check (What Is On Screen vs Heard{selectedRun.musicTrack?.beatSynced ? ` · Beat-Synced at ${selectedRun.musicTrack.bpm} BPM` : ''}):
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse border border-neutral-300">
                      <thead>
                        <tr className="bg-neutral-100 text-left font-mono">
                          <th className="border border-neutral-300 px-2 py-1">Time</th>
                          <th className="border border-neutral-300 px-2 py-1">On Screen</th>
                          <th className="border border-neutral-300 px-2 py-1">Spoken / Heard</th>
                          <th className="border border-neutral-300 px-2 py-1">Sync / Match</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedRun.technicalChecks.moments.map((m, idx) => (
                          <tr key={idx}>
                            <td className="border border-neutral-300 px-2 py-1 font-mono whitespace-nowrap">
                              {m.timestampSec}s
                            </td>
                            <td className="border border-neutral-300 px-2 py-1">{m.onScreenText}</td>
                            <td className="border border-neutral-300 px-2 py-1 text-neutral-700">{m.spokenOrHeard}</td>
                            <td className="border border-neutral-300 px-2 py-1 font-mono">
                              <div>{m.aligned ? 'OK' : 'CHECK'}</div>
                              <div className="text-[11px] text-neutral-600">{m.note}</div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* 3-Viewpoint Council & Provenance */}
            <section className="border border-neutral-400 p-4 bg-white space-y-3">
              <h3 className="text-sm font-semibold text-black border-b border-neutral-300 pb-2">
                Multi-Viewpoint Council, US Trends & Asset Provenance
              </h3>

              <p className="text-xs font-mono text-neutral-700">{selectedRun.trendFreshnessNote}</p>

              {selectedRun.trendsChecked.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  {selectedRun.trendsChecked.map((t) => (
                    <div key={t.id} className="border border-neutral-300 p-2">
                      <strong>{t.topic}</strong> ({t.region} · {t.platform} · Observed {t.observedDate}{' '}
                      {t.isStale ? '[OLD DATA]' : ''}) — Fit: [{t.fitVerdict.toUpperCase()}]. {t.fitForAudience}{' '}
                      {t.sourceUrl && (
                        <a href={t.sourceUrl} target="_blank" rel="noreferrer" className="underline">
                          Source
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                {selectedRun.council.map((c, idx) => (
                  <div key={idx} className="border border-neutral-300 p-2.5 space-y-1">
                    <div className="flex justify-between font-mono font-semibold">
                      <span>{c.role}</span>
                      <span>[{c.stance.toUpperCase()}]</span>
                    </div>
                    <p className="text-black leading-relaxed">{c.argument}</p>
                    <p className="text-neutral-600">Risk: {c.keyRisk}</p>
                  </div>
                ))}
              </div>

              <div className="text-xs border-t border-neutral-300 pt-2 space-y-1">
                <p className="font-semibold text-black">
                  Provenance Record ({selectedRun.usedCreatorMaterialIds.length} asset(s)):
                </p>
                {selectedRun.usedCreatorMaterialIds.map((id) => {
                  const asset = workspace.materials.find((m) => m.id === id);
                  if (!asset) return null;
                  return (
                    <p key={id} className="font-mono text-neutral-700">
                      • [{asset.origin}] {asset.title} — Source: {asset.source} · Credit: {asset.creatorCredit} · Licence: {asset.licence}
                    </p>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Full-Width Measured Per-Stage Cost & Token Accounting */}
      <section className="border border-black p-4 bg-white space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-neutral-300 pb-2">
          <h3 className="text-sm font-semibold text-black">
            Measured Cost & Stage Breakdown (Token Estimate)
          </h3>
          <span className="text-xs font-mono font-semibold text-black tabular-nums">
            Total: {formatUsd(selectedRun.totalCostUsd)} ({formatInr(selectedRun.totalCostInr)})
          </span>
        </div>
        <p className="text-[11px] font-mono text-neutral-700">
          Key Source: {selectedRun.keySourceLabel ?? getKeySourceDisplayLabel(selectedRun.keySource)} · Models:{' '}
          {summarizeRunModels(selectedRun.costBreakdown)} · Calculated from Gemini usageMetadata token counts (estimate, not a billing charge).
        </p>
        {selectedRun.costBreakdown.length === 0 ? (
          <p className="text-xs font-mono text-neutral-600">
            No billable Gemini API stages recorded on this run.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono border-collapse border border-neutral-300">
              <thead>
                <tr className="bg-neutral-100 text-left">
                  <th className="border border-neutral-300 px-2 py-1">Stage</th>
                  <th className="border border-neutral-300 px-2 py-1">Model</th>
                  <th className="border border-neutral-300 px-2 py-1">Tokens (In/Out/Th)</th>
                  <th className="border border-neutral-300 px-2 py-1">Time</th>
                  <th className="border border-neutral-300 px-2 py-1">Cost ($ / ₹)</th>
                  <th className="border border-neutral-300 px-2 py-1">Status / Notes</th>
                </tr>
              </thead>
              <tbody>
                {selectedRun.costBreakdown.map((st, idx) => (
                  <tr key={idx}>
                    <td className="border border-neutral-300 px-2 py-1 align-top">{st.stage}</td>
                    <td className="border border-neutral-300 px-2 py-1 align-top whitespace-nowrap">{st.model}</td>
                    <td className="border border-neutral-300 px-2 py-1 align-top tabular-nums whitespace-nowrap">
                      {st.inputTokens}/{st.outputTokens}/{st.thoughtTokens}
                    </td>
                    <td className="border border-neutral-300 px-2 py-1 align-top tabular-nums whitespace-nowrap">
                      {st.durationMs ? `${(st.durationMs / 1000).toFixed(1)}s` : '—'}
                    </td>
                    <td className="border border-neutral-300 px-2 py-1 align-top tabular-nums whitespace-nowrap">
                      {formatUsd(st.costUsd)} ({formatInr(st.costInr)})
                    </td>
                    <td className="border border-neutral-300 px-2 py-1 align-top break-words">
                      [{(st.status ?? 'ok').toUpperCase()}] {st.errorMessage ?? ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
