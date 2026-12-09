import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, Copy, ExternalLink, Loader2, Music, Pencil, Plus, RotateCcw, Save, Search, ShieldAlert, Trash2, Upload, X } from 'lucide-react';
import type { AssetKind, AssetOrigin, CreatorWorkspace, InboxItem, OpenverseTrackResult } from '../types/studio';
import { GEMINI_TTS_VOICES } from '../lib/audioProcessing';
import { checkAsciBrandDisclosure, validateMaterialLicence } from '../lib/briefCrossCheck';
import { validateSafeInboxDraft } from '../lib/inboxTriage';
import { parseScreenplayFile } from '../lib/screenplayParser';

interface VoiceMaterialInboxViewProps {
  workspace: CreatorWorkspace;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
}

export function VoiceMaterialInboxView({
  workspace,
  onWorkspaceUpdated,
}: VoiceMaterialInboxViewProps) {
  // Material form
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<AssetKind>('script_note');
  const [origin, setOrigin] = useState<AssetOrigin>('creator_original');
  const [source, setSource] = useState(`${workspace.handle} Direct Upload`);
  const [creatorCredit, setCreatorCredit] = useState(workspace.handle);
  const [licence, setLicence] = useState('Creator Owned — Full Commercial Rights');
  const [commercialAllowed, setCommercialAllowed] = useState(true);
  const [contentText, setContentText] = useState('');
  const [mediaDataUrl, setMediaDataUrl] = useState<string | undefined>(undefined);
  const [matBusy, setMatBusy] = useState(false);
  const [matError, setMatError] = useState<string | null>(null);

  // Inline material editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editText, setEditText] = useState('');

  // Voice rules form
  const [tone, setTone] = useState(workspace.voiceProfile.tone);
  const [languageMix, setLanguageMix] = useState(workspace.voiceProfile.languageMix);
  const [pacing, setPacing] = useState(workspace.voiceProfile.pacing);
  const [safetyLevel, setSafetyLevel] = useState(workspace.voiceProfile.safetyLevel);
  const [weeklyTargetReels, setWeeklyTargetReels] = useState(workspace.voiceProfile.weeklyTargetReels);
  const [ttsVoiceName, setTtsVoiceName] = useState(workspace.voiceProfile.ttsVoiceName);
  const [offLimitsText, setOffLimitsText] = useState(workspace.voiceProfile.offLimitsTopics.join('\n'));
  const [dontsText, setDontsText] = useState(workspace.voiceProfile.donts.join('\n'));
  const [voiceMsg, setVoiceMsg] = useState<string | null>(null);

  // Inbox triage form
  const [senderHandle, setSenderHandle] = useState('');
  const [channel, setChannel] = useState<InboxItem['channel']>('instagram_dm');
  const [rawText, setRawText] = useState('');
  const [triaging, setTriaging] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Openverse CC0 / CC-BY Free Commercial Music Finder state (Item 4)
  const [ovMood, setOvMood] = useState<'phonk' | 'cinematic' | 'lo-fi' | 'upbeat'>('cinematic');
  const [ovQuery, setOvQuery] = useState('');
  const [ovSearching, setOvSearching] = useState(false);
  const [ovTracks, setOvTracks] = useState<OpenverseTrackResult[]>([]);
  const [ovMeta, setOvMeta] = useState<string | null>(null);
  const [ovError, setOvError] = useState<string | null>(null);
  const [ovImportingId, setOvImportingId] = useState<string | null>(null);
  const [ovSuccess, setOvSuccess] = useState<string | null>(null);

  function handleFileImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMatError(null);
    if (/\.(fountain|fdx)$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          if (typeof reader.result !== 'string') {
            throw new Error('Could not read screenplay file.');
          }
          const parsed = parseScreenplayFile(file.name, reader.result);
          setContentText(parsed.plainTextSummary.slice(0, 4000));
          setKind('script_note');
          if (!title) setTitle(parsed.title || file.name.replace(/\.[^.]+$/, ''));
        } catch (err) {
          setMatError(err instanceof Error ? err.message : 'Invalid screenplay file.');
        }
      };
      reader.readAsText(file);
      return;
    }
    if (file.type.startsWith('text/') || /\.(txt|md|srt)$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setContentText(reader.result.slice(0, 4000));
          setKind('long_video_transcript');
          if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
        }
      };
      reader.readAsText(file);
      return;
    }
    if (file.type.startsWith('audio/')) {
      if (file.size > 6 * 1024 * 1024) {
        setMatError('Keep licensed audio track uploads under 6 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setMediaDataUrl(reader.result);
          setKind('licensed_music_track');
          setOrigin('licensed_audio');
          setLicence('Verify Commercial Licence (e.g., Openverse CC0 / Licensed Track)');
          setCommercialAllowed(false);
          if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
        }
      };
      reader.readAsDataURL(file);
      return;
    }
    if (file.type.startsWith('image/')) {
      if (file.size > 4 * 1024 * 1024) {
        setMatError('Keep uploaded image frames under 4 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setMediaDataUrl(reader.result);
          setKind('image_frame');
          if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
        }
      };
      reader.readAsDataURL(file);
      return;
    }
    setMatError('Upload a camera frame (.jpg/.png), transcript (.txt/.md/.srt), or licensed real audio track (.mp3/.wav).');
  }

  async function handleAddMaterial(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setMatError('Title is required.');
      return;
    }
    const localLicenceCheck = validateMaterialLicence({
      source: source.trim(),
      creatorCredit: creatorCredit.trim(),
      licence: licence.trim(),
      commercialAllowed,
    });
    if (!localLicenceCheck.valid) {
      setMatError(localLicenceCheck.reason || 'Invalid licence metadata.');
      return;
    }
    setMatBusy(true);
    setMatError(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/materials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          kind,
          origin,
          source: source.trim(),
          creatorCredit: creatorCredit.trim(),
          licence: licence.trim(),
          commercialAllowed,
          contentText: contentText.trim() || undefined,
          mediaUrl: mediaDataUrl,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not save asset.');
      onWorkspaceUpdated(data.workspace);
      setTitle('');
      setContentText('');
      setMediaDataUrl(undefined);
    } catch (err) {
      setMatError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setMatBusy(false);
    }
  }

  async function handleSaveMaterialEdit(materialId: string) {
    const resp = await fetch(`/api/creators/${workspace.id}/materials/${materialId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: editTitle, contentText: editText }),
    });
    const data = await resp.json();
    if (resp.ok) {
      onWorkspaceUpdated(data.workspace);
      setEditingId(null);
    }
  }

  async function handleDeleteMaterial(materialId: string) {
    const resp = await fetch(`/api/creators/${workspace.id}/materials/${materialId}`, { method: 'DELETE' });
    const data = await resp.json();
    if (resp.ok) onWorkspaceUpdated(data.workspace);
  }

  async function handleSearchOpenverse(e?: FormEvent) {
    if (e) e.preventDefault();
    setOvSearching(true);
    setOvError(null);
    setOvSuccess(null);
    try {
      const params = new URLSearchParams({ mood: ovMood });
      if (ovQuery.trim()) params.set('q', ovQuery.trim());
      const resp = await fetch(`/api/providers/openverse/search?${params.toString()}`);
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Openverse search failed.');
      setOvTracks(Array.isArray(data.tracks) ? data.tracks : []);
      setOvMeta(
        `Openverse returned ${data.tracks?.length ?? 0} commercial CC0/CC-BY track(s) from ${data.totalMatches ?? 0} matches in ${data.latencyMs ?? 0}ms (query: "${data.queryUsed}").`
      );
    } catch (err) {
      setOvError(err instanceof Error ? err.message : 'Openverse search failed.');
    } finally {
      setOvSearching(false);
    }
  }

  async function handleImportOpenverseTrack(track: OpenverseTrackResult) {
    setOvImportingId(track.id);
    setOvError(null);
    setOvSuccess(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/materials/import-openverse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: track.title,
          creator: track.creator,
          licence: track.licence,
          sourcePageUrl: track.sourcePageUrl,
          audioUrl: track.audioUrl,
          mood: track.mood,
          durationSec: track.durationSec,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Import failed.');
      onWorkspaceUpdated(data.workspace);
      const bpmLabel = data.material?.bpm ? `${data.material.bpm} BPM detected` : 'BPM not detected (timed cuts)';
      setOvSuccess(
        `Imported "${track.title}" by ${track.creator} (${track.licence}) · ${bpmLabel}. Select it in Overview when generating your next reel.`
      );
    } catch (err) {
      setOvError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setOvImportingId(null);
    }
  }

  async function handleSaveVoice(e: FormEvent) {
    e.preventDefault();
    setVoiceMsg(null);
    const resp = await fetch(`/api/creators/${workspace.id}/voice`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        voiceProfile: {
          tone,
          languageMix,
          pacing,
          safetyLevel,
          weeklyTargetReels,
          ttsVoiceName,
          offLimitsTopics: offLimitsText.split('\n').map((s) => s.trim()).filter(Boolean),
          donts: dontsText.split('\n').map((s) => s.trim()).filter(Boolean),
        },
      }),
    });
    const data = await resp.json();
    if (resp.ok) {
      onWorkspaceUpdated(data.workspace);
      setVoiceMsg('Voice rules saved. Previous snapshot kept for rollback.');
    }
  }

  async function handleProposalDecision(proposalId: string, action: 'approve' | 'reject') {
    const resp = await fetch(`/api/creators/${workspace.id}/voice/proposals/${proposalId}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const data = await resp.json();
    if (resp.ok) onWorkspaceUpdated(data.workspace);
  }

  async function handleVoiceRollback(snapshotId: string) {
    const resp = await fetch(`/api/creators/${workspace.id}/voice/rollback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotId }),
    });
    const data = await resp.json();
    if (resp.ok) {
      onWorkspaceUpdated(data.workspace);
      setTone(data.workspace.voiceProfile.tone);
      setLanguageMix(data.workspace.voiceProfile.languageMix);
      setPacing(data.workspace.voiceProfile.pacing);
      setDontsText(data.workspace.voiceProfile.donts.join('\n'));
      setVoiceMsg('Rolled back voice profile.');
    }
  }

  async function handleTriageSubmit(e: FormEvent) {
    e.preventDefault();
    if (!senderHandle.trim() || !rawText.trim()) return;
    setTriaging(true);
    setInboxError(null);
    try {
      const resp = await fetch(`/api/creators/${workspace.id}/inbox/triage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderHandle: senderHandle.trim(), channel, rawText: rawText.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Triage failed.');
      onWorkspaceUpdated(data.workspace);
      setSenderHandle('');
      setRawText('');
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : 'Triage failed.');
    } finally {
      setTriaging(false);
    }
  }

  async function handleInboxAction(item: InboxItem, action: 'approve' | 'dismiss') {
    const editedReply = (draftEdits[item.id] ?? item.draftedReply ?? '').trim();
    const resp = await fetch(`/api/creators/${workspace.id}/inbox/${item.id}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, editedReply }),
    });
    const data = await resp.json();
    if (resp.ok) {
      if (action === 'approve' && editedReply) {
        navigator.clipboard.writeText(editedReply).catch(() => {});
        setCopiedId(item.id);
        setTimeout(() => setCopiedId(null), 1800);
      }
      onWorkspaceUpdated(data.workspace);
    } else {
      setInboxError(data.error || 'Action blocked.');
    }
  }

  async function handleDeleteInboxItem(item: InboxItem) {
    setInboxError(null);
    const resp = await fetch(`/api/creators/${workspace.id}/inbox/${item.id}`, {
      method: 'DELETE',
    });
    const data = await resp.json();
    if (resp.ok) {
      onWorkspaceUpdated(data.workspace);
    } else {
      setInboxError(data.error || 'Could not delete inbox message.');
    }
  }

  const pendingProposals = workspace.voiceProfile.pendingProposals.filter((p) => p.status === 'pending');

  return (
    <div className="space-y-8">
      {/* SECTION A: Inbox Triage (Overnight status, Brand first, Safety blocked) */}
      <section className="border border-[#E5E7EB] p-5 bg-[#FFFFFF] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[#E5E7EB] pb-2">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">
              Messages to check & safe reply drafts — {workspace.handle}
            </h2>
            <p className="text-xs text-[#4B5563]">
              Brand enquiries first. Threats, abuse, self-harm, and prompt injections are flagged for you and never answered by AI. Drafts never contain links, UPI/payments, price quotes, or OTPs. You send everything personally.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-[#4F46E5] shrink-0">
            Overnight job: [{workspace.overnightInbox.status.toUpperCase()}]
          </span>
        </div>

        <p className="text-xs font-mono bg-[#F7F7F8] border border-[#E5E7EB] p-2.5 text-[#4B5563]">
          {workspace.overnightInbox.note}
        </p>

        <form onSubmit={handleTriageSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input aria-label="Sender handle"
            type="text"
            value={senderHandle}
            onChange={(e) => setSenderHandle(e.target.value)}
            placeholder="@sender_handle"
            className="md:col-span-3 px-2.5 py-2 text-xs border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4F46E5]"
          />
          <select
            aria-label="Message channel"
            value={channel}
            onChange={(e) => setChannel(e.target.value as InboxItem['channel'])}
            className="md:col-span-2 px-2 py-2 text-xs border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
          >
            <option value="instagram_dm">Instagram DM</option>
            <option value="instagram_comment">IG Comment</option>
            <option value="youtube_comment">YT Comment</option>
          </select>
          <input aria-label="Comment or DM to classify"
            type="text"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste a real comment or DM to classify and draft..."
            className="md:col-span-5 px-2.5 py-2 text-xs border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4F46E5]"
          />
          <button
            type="submit"
            disabled={triaging || workspace.systemPaused}
            className="md:col-span-2 px-3 py-2 text-xs font-semibold bg-[#4F46E5] text-[#FFFFFF] border border-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-40 cursor-pointer"
          >
            {triaging ? 'Triaging...' : 'Triage & Draft'}
          </button>
        </form>

        {inboxError && (
          <div role="alert" className="border border-[#4F46E5] bg-[#F1F1F4] p-2.5 text-xs font-mono text-[#111827]">
            <span className="font-semibold text-[#B91C1C]">Something went wrong:</span> {inboxError}
          </div>
        )}

        <div className="space-y-3">
          {workspace.inbox.map((item) => {
            const replyVal = draftEdits[item.id] ?? item.creatorEditedReply ?? item.draftedReply ?? '';
            const liveAsciCheck =
              item.category === 'brand_enquiry' && !item.aiDraftBlocked
                ? checkAsciBrandDisclosure(replyVal)
                : { hasDisclosure: true };
            const liveSafetyCheck =
              !item.aiDraftBlocked && replyVal.trim()
                ? validateSafeInboxDraft(replyVal)
                : { safeDraft: replyVal, warnings: [] };
            return (
              <div
                key={item.id}
                className={`border p-3.5 space-y-2 text-xs ${
                  item.aiDraftBlocked
                    ? 'border-[#4F46E5] bg-[#F1F1F4]'
                    : 'border-[#E5E7EB] bg-[#F7F7F8]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                  <span className="font-semibold text-[#111827]">
                    <span className={item.category === 'brand_enquiry' || item.aiDraftBlocked ? 'text-[#4F46E5]' : 'text-[#4B5563]'}>
                      [{item.category.replace(/_/g, ' ').toUpperCase()}]
                    </span>{' '}
                    {item.senderHandle} ({item.channel})
                  </span>
                  <div className="flex items-center gap-2 text-[#4B5563]">
                    <span>[{item.status.replace(/_/g, ' ').toUpperCase()}]</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteInboxItem(item)}
                      aria-label={`Delete permanently (DPDP) message from ${item.senderHandle}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] hover:border-[#4F46E5] hover:text-[#4F46E5] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Delete (DPDP)
                    </button>
                  </div>
                </div>
                <p className="text-sm text-[#111827]">&ldquo;{item.rawText}&rdquo;</p>
                <p className="text-[#4B5563]">{item.triageReasoning}</p>

                {item.asciDisclosureReminder && (
                  <p className="font-mono bg-[#F1F1F4] border border-[#D1D5DB] p-2 text-[#1F2937]">
                    {item.asciDisclosureReminder}
                  </p>
                )}

                {item.aiDraftBlocked ? (
                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#4F46E5]">
                      <ShieldAlert className="w-4 h-4" /> AI reply hard-blocked ({item.safetyFlag}). Handle personally.
                    </span>
                    {item.status !== 'dismissed' && (
                      <button
                        type="button"
                        onClick={() => handleInboxAction(item, 'dismiss')}
                        className="px-2.5 py-1 border border-[#D1D5DB] bg-[#FFFFFF] text-[#111827] hover:border-[#4F46E5] hover:text-[#4F46E5] cursor-pointer"
                      >
                        Mark Handled
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 pt-1">
                    <textarea
                      aria-label={`Reply draft for ${item.senderHandle}`}
                      rows={2}
                      value={replyVal}
                      onChange={(e) => setDraftEdits((prev) => ({ ...prev, [item.id]: e.target.value }))}
                      className="w-full p-2 text-xs border border-[#D1D5DB] bg-[#FFFFFF] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
                    />
                    {!liveAsciCheck.hasDisclosure && liveAsciCheck.warning && (
                      <p role="alert" className="font-mono text-[#111827] bg-[#F1F1F4] border border-[#4F46E5] p-1.5">
                        <span className="text-[#4F46E5]">[ASCI WARNING]</span> {liveAsciCheck.warning}
                      </p>
                    )}
                    {liveSafetyCheck.warnings.length > 0 && (
                      <p role="alert" className="font-mono text-[#111827] bg-[#F1F1F4] border border-[#4F46E5] p-1.5">
                        <span className="text-[#4F46E5]">[SAFETY GUARD]</span> {liveSafetyCheck.warnings.join(' ')}
                      </p>
                    )}
                    {item.draftGuardWarnings && item.draftGuardWarnings.length > 0 && (
                      <p className="font-mono text-[#1F2937] bg-[#F1F1F4] border border-[#D1D5DB] p-1.5">
                        Post-draft guard: {item.draftGuardWarnings.join(' ')}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleInboxAction(item, 'approve')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold bg-[#4F46E5] text-[#FFFFFF] border border-[#4F46E5] hover:bg-[#4338CA] cursor-pointer"
                      >
                        {copiedId === item.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedId === item.id ? 'Approved & Copied' : 'Approve & Copy (You Send Personally)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInboxAction(item, 'dismiss')}
                        className="px-2.5 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] hover:border-[#4F46E5] hover:text-[#4F46E5] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION B: Material Library + Voice Rules (2-column clean split) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Material Provenance Library */}
        <section className="lg:col-span-7 border border-[#E5E7EB] p-5 bg-[#FFFFFF] space-y-4">
          <div className="border-b border-[#E5E7EB] pb-2">
            <h2 className="text-base font-semibold text-[#111827]">
              Your material & where it came from ({workspace.materials.length})
            </h2>
            <p className="text-xs text-[#4B5563]">
              Your own footage, carousels and transcripts come first. Every item needs its source, credit and licence recorded.
            </p>
          </div>

          {/* Openverse CC0 / CC-BY Real Commercial Music Finder (Item 4) */}
          <div className="border border-[#4F46E5] p-3.5 bg-[#F7F7F8] space-y-3 text-xs">
            <div className="flex items-baseline justify-between gap-2 border-b border-[#E5E7EB] pb-2">
              <h3 className="text-sm font-semibold text-[#111827] inline-flex items-center gap-1.5">
                <Music className="w-4 h-4 text-[#4F46E5]" />
                Find free music you can use commercially
              </h3>
              <span className="font-mono text-[11px] text-[#6B7280] shrink-0">Zero synth loops</span>
            </div>
            <p className="text-[#4B5563]">
              Searches live Openverse for commercial-allowed CC0 & CC-BY human-recorded tracks. Importing downloads the track locally, decodes PCM via FFmpeg, detects BPM for beat-synced scene cuts, and records creator credit + source page link.
            </p>
            <form onSubmit={handleSearchOpenverse} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <select
                aria-label="Music mood"
                value={ovMood}
                onChange={(e) => setOvMood(e.target.value as 'phonk' | 'cinematic' | 'lo-fi' | 'upbeat')}
                className="sm:col-span-3 px-2.5 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
              >
                <option value="phonk">Mood: Phonk</option>
                <option value="cinematic">Mood: Cinematic</option>
                <option value="lo-fi">Mood: Lo-Fi</option>
                <option value="upbeat">Mood: Upbeat</option>
              </select>
              <input aria-label="Search free music"
                type="text"
                value={ovQuery}
                onChange={(e) => setOvQuery(e.target.value)}
                placeholder="Optional keyword (e.g., dark drum loop, night beat)"
                className="sm:col-span-6 px-2.5 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4F46E5]"
              />
              <button
                type="submit"
                disabled={ovSearching}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 font-semibold bg-[#4F46E5] text-[#FFFFFF] border border-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-40 cursor-pointer"
              >
                {ovSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                {ovSearching ? 'Searching...' : 'Search Openverse'}
              </button>
            </form>

            {ovMeta && <p className="font-mono text-[11px] text-[#4B5563]">{ovMeta}</p>}
            {ovSuccess && (
              <p className="font-mono text-[11px] text-[#111827] border border-[#4F46E5] bg-[#F1F1F4] p-2">
                <span className="text-[#4F46E5]">[IMPORTED]</span> {ovSuccess}
              </p>
            )}
            {ovError && (
              <p role="alert" className="font-mono text-[11px] text-[#111827] border border-[#4F46E5] bg-[#F1F1F4] p-2">
                <span className="font-semibold text-[#B91C1C]">Something went wrong:</span> {ovError}
              </p>
            )}

            {ovTracks.length > 0 && (
              <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] max-h-80 overflow-y-auto">
                {ovTracks.map((tr) => (
                  <div key={tr.id} className="p-2.5 space-y-1.5 bg-[#FFFFFF]">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <strong className="text-[#111827]">{tr.title}</strong>{' '}
                        <span className="font-mono text-[11px] text-[#4B5563]">
                          by {tr.creator} · {tr.durationSec > 0 ? `${tr.durationSec}s` : 'len n/a'}
                        </span>
                        <div className="font-mono text-[11px] text-[#6B7280]">
                          Licence: {tr.licence} ·{' '}
                          <a
                            href={tr.sourcePageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="underline text-[#4F46E5] inline-flex items-center gap-0.5"
                          >
                            Source Page <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleImportOpenverseTrack(tr)}
                        disabled={ovImportingId === tr.id}
                        className="px-2.5 py-1 font-semibold bg-[#4F46E5] text-[#FFFFFF] border border-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-40 shrink-0 cursor-pointer"
                      >
                        {ovImportingId === tr.id ? 'Downloading & Detecting BPM...' : 'Import & Detect BPM'}
                      </button>
                    </div>
                    <audio controls preload="none" src={tr.audioUrl} className="w-full h-8" />
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleAddMaterial} className="space-y-2.5 border border-[#E5E7EB] p-3.5 bg-[#F7F7F8] text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input aria-label="Material title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Asset title (e.g., Midnight Desk Clip #1)"
                className="px-2.5 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4F46E5]"
              />
              <select
                aria-label="Asset origin"
                value={origin}
                onChange={(e) => setOrigin(e.target.value as AssetOrigin)}
                className="px-2 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
              >
                <option value="creator_original">Creator Original (Priority #1)</option>
                <option value="licensed_stock">Licensed Stock (Flagged Originality Risk)</option>
                <option value="licensed_audio">Licensed Human Music Track</option>
                <option value="ai_generated_reference">AI Reference (Must Disclose)</option>
              </select>
            </div>
            <textarea aria-label="Material text"
              rows={2}
              value={contentText}
              onChange={(e) => setContentText(e.target.value)}
              placeholder="Paste creator notes, carousel copy, or long-video transcript..."
              className="w-full px-2.5 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4F46E5]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input aria-label="Material source"
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Source"
                className="px-2 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4F46E5]"
              />
              <input aria-label="Creator credit"
                type="text"
                value={creatorCredit}
                onChange={(e) => setCreatorCredit(e.target.value)}
                placeholder="Creator credit"
                className="px-2 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4F46E5]"
              />
              <input aria-label="Licence"
                type="text"
                value={licence}
                onChange={(e) => setLicence(e.target.value)}
                placeholder="Commercial licence"
                className="px-2 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <label className="flex items-start gap-2 pt-0.5 text-xs text-[#1F2937] cursor-pointer">
              <input
                type="checkbox"
                checked={commercialAllowed}
                onChange={(e) => setCommercialAllowed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="text-[#111827]">Commercial Rights Confirmed</strong> — required before this asset can be used in generated Reels (unchecked assets are stored as reference only and excluded from generation).
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] cursor-pointer hover:border-[#4F46E5] hover:text-[#4F46E5]">
                <Upload className="w-3.5 h-3.5" />
                <span>Import Image / Script (.fountain/.fdx/.txt/.srt) / Music (.mp3/.wav)</span>
                <input aria-label="Upload material file"
                  type="file"
                  accept="image/*,audio/*,.txt,.md,.srt,.fountain,.fdx"
                  onChange={handleFileImport}
                  className="hidden"
                />
              </label>
              <button
                type="submit"
                disabled={matBusy}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 font-semibold bg-[#4F46E5] text-[#FFFFFF] border border-[#4F46E5] hover:bg-[#4338CA] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Asset
              </button>
            </div>
            {matError && (
              <p role="alert" className="font-mono text-[#111827] bg-[#F1F1F4] border border-[#4F46E5] p-2">
                <span className="font-semibold text-[#B91C1C]">Something went wrong:</span> {matError}
              </p>
            )}
          </form>

          <div className="divide-y divide-[#E5E7EB]">
            {workspace.materials.map((m) => (
              <div key={m.id} className="py-3 space-y-1.5 text-xs">
                {editingId === m.id ? (
                  <div className="space-y-2 bg-[#F7F7F8] border border-[#4F46E5] p-2.5">
                    <input aria-label="Edit material title"
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full px-2 py-1 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
                    />
                    <textarea aria-label="Edit material text"
                      rows={3}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="w-full px-2 py-1 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveMaterialEdit(m.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#4F46E5] text-[#FFFFFF] font-semibold cursor-pointer"
                      >
                        <Save className="w-3 h-3" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] cursor-pointer"
                      >
                        <X className="w-3 h-3" /> Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold mr-2 text-[#4F46E5]">[{m.origin}]</span>
                        <strong className="text-[#111827]">{m.title}</strong>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title="Edit material"
                          onClick={() => {
                            setEditingId(m.id);
                            setEditTitle(m.title);
                            setEditText(m.contentText ?? '');
                          }}
                          className="p-1 border border-[#D1D5DB] bg-[#F1F1F4] text-[#4B5563] hover:border-[#4F46E5] hover:text-[#4F46E5] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete material"
                          onClick={() => handleDeleteMaterial(m.id)}
                          className="p-1 border border-[#D1D5DB] bg-[#F1F1F4] text-[#4B5563] hover:border-[#4F46E5] hover:text-[#4F46E5] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {m.contentText && <p className="text-[#4B5563] leading-relaxed">{m.contentText}</p>}
                    {m.kind === 'licensed_music_track' && m.mediaUrl && (
                      <div className="space-y-1 pt-1">
                        <audio controls preload="none" src={m.mediaUrl} className="w-full h-8" />
                        <p className="font-mono text-[11px] text-[#1F2937]">
                          BPM: <strong className="text-[#4F46E5]">{m.bpm ? `${m.bpm} BPM` : 'Not detected (timed cuts)'}</strong>
                          {m.durationSec ? ` · Duration: ${m.durationSec}s` : ''}
                          {m.sourcePageUrl && (
                            <>
                              {' · '}
                              <a
                                href={m.sourcePageUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="underline text-[#4F46E5]"
                              >
                                Verify Source Page Licence
                              </a>
                            </>
                          )}
                        </p>
                      </div>
                    )}
                    <p className="font-mono text-[11px] text-[#6B7280]">
                      Source: {m.source || 'Unknown'} · Credit: {m.creatorCredit || 'Unknown'} · Licence:{' '}
                      <span className="text-[#4F46E5]">{m.licence?.trim() ? m.licence : 'licence unknown'}</span>
                      {m.sourcePageUrl && (
                        <>
                          {' · '}
                          <a
                            href={m.sourcePageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="underline text-[#4F46E5] hover:text-[#4338CA]"
                          >
                            Source URL
                          </a>
                        </>
                      )}
                    </p>
                  </>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Voice Profile, Explicit Proposals & Rollback */}
        <section className="lg:col-span-5 border border-[#E5E7EB] p-5 bg-[#FFFFFF] space-y-4">
          <div className="border-b border-[#E5E7EB] pb-2">
            <h2 className="text-base font-semibold text-[#111827]">
              How you sound & topics to avoid
            </h2>
            <p className="text-xs text-[#4B5563]">
              Your edits never change these rules silently — ProofCut asks for your yes or no first, and keeps old versions so you can undo.
            </p>
          </div>

          {/* Pending Voice Proposals (Section 4 & 10) */}
          {pendingProposals.length > 0 && (
            <div className="border border-[#4F46E5] p-3 bg-[#F1F1F4] space-y-2.5 text-xs">
              <p className="font-semibold text-[#4F46E5]">
                Suggested voice changes ({pendingProposals.length}) — confirm before applying:
              </p>
              {pendingProposals.map((p) => (
                <div key={p.id} className="border border-[#D1D5DB] bg-[#F7F7F8] p-2.5 space-y-1.5">
                  <p className="text-[#111827] font-medium">{p.proposedValue}</p>
                  <p className="text-[#6B7280]">{p.reason}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleProposalDecision(p.id, 'approve')}
                      className="px-2.5 py-1 font-semibold bg-[#4F46E5] text-[#FFFFFF] cursor-pointer"
                    >
                      Yes, Update Voice Rules
                    </button>
                    <button
                      type="button"
                      onClick={() => handleProposalDecision(p.id, 'reject')}
                      className="px-2.5 py-1 border border-[#D1D5DB] bg-[#F1F1F4] text-[#111827] hover:border-[#4F46E5] cursor-pointer"
                    >
                      No, Keep One-Off
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleSaveVoice} className="space-y-3 text-xs">
            <div>
              <label htmlFor="voicematerialinboxview-tone" className="block font-medium text-[#4B5563] mb-1">Tone & Rhythm</label>
              <textarea id="voicematerialinboxview-tone"
                rows={2}
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full p-2 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="voicematerialinboxview-languagemix" className="block font-medium text-[#4B5563] mb-1">Language Mix</label>
                <input id="voicematerialinboxview-languagemix"
                  type="text"
                  value={languageMix}
                  onChange={(e) => setLanguageMix(e.target.value)}
                  className="w-full px-2 py-1.5 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
                />
              </div>
              <div>
                <label htmlFor="voicematerialinboxview-ttsvoicename" className="block font-medium text-[#4B5563] mb-1">Prebuilt AI Voice (Never Cloned)</label>
                <select id="voicematerialinboxview-ttsvoicename"
                  value={ttsVoiceName}
                  onChange={(e) => setTtsVoiceName(e.target.value)}
                  className="w-full px-2 py-1.5 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
                >
                  {GEMINI_TTS_VOICES.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="voicematerialinboxview-safetylevel" className="block font-medium text-[#4B5563] mb-1">Safety / Edgy Setting</label>
                <select id="voicematerialinboxview-safetylevel"
                  value={safetyLevel}
                  onChange={(e) => setSafetyLevel(e.target.value as 'cautious' | 'balanced' | 'direct')}
                  className="w-full px-2 py-1.5 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
                >
                  <option value="cautious">Cautious</option>
                  <option value="balanced">Balanced</option>
                  <option value="direct">Direct</option>
                </select>
              </div>
              <div>
                <label htmlFor="voicematerialinboxview-weeklytargetreels" className="block font-medium text-[#4B5563] mb-1">Weekly Cadence Target</label>
                <input id="voicematerialinboxview-weeklytargetreels"
                  type="number"
                  min={1}
                  max={14}
                  value={weeklyTargetReels}
                  onChange={(e) => setWeeklyTargetReels(Number(e.target.value))}
                  className="w-full px-2 py-1.5 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] tabular-nums focus:outline-none focus:border-[#4F46E5]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="voicematerialinboxview-offlimitstext" className="block font-medium text-[#4B5563] mb-1">Off-Limits Topics (Never Touched)</label>
              <textarea id="voicematerialinboxview-offlimitstext"
                rows={3}
                value={offLimitsText}
                onChange={(e) => setOffLimitsText(e.target.value)}
                className="w-full p-2 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
            <div>
              <label htmlFor="voicematerialinboxview-dontstext" className="block font-medium text-[#4B5563] mb-1">Forbidden Clichés & Boundaries</label>
              <textarea id="voicematerialinboxview-dontstext"
                rows={3}
                value={dontsText}
                onChange={(e) => setDontsText(e.target.value)}
                className="w-full p-2 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 font-semibold bg-[#4F46E5] text-[#FFFFFF] border border-[#4F46E5] hover:bg-[#4338CA] cursor-pointer"
            >
              Save Voice Rules
            </button>
            {voiceMsg && <p className="font-mono text-[#4F46E5]">{voiceMsg}</p>}
          </form>

          {/* Voice Rollback History (Section 21) */}
          {workspace.voiceProfile.historySnapshots.length > 0 && (
            <div className="pt-3 border-t border-[#E5E7EB] space-y-1.5 text-xs">
              <p className="font-semibold text-[#111827] inline-flex items-center gap-1">
                <RotateCcw className="w-3.5 h-3.5 text-[#4F46E5]" /> Voice Profile Rollback Snapshots
              </p>
              {workspace.voiceProfile.historySnapshots.slice(0, 4).map((snap) => (
                <div key={snap.id} className="flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="text-[#4B5563] truncate">
                    {snap.savedAt.slice(0, 16)} · {snap.reason}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleVoiceRollback(snap.id)}
                    className="underline text-[#4F46E5] hover:text-[#4338CA] shrink-0 cursor-pointer"
                  >
                    Rollback
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
