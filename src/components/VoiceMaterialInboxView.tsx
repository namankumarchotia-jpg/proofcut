import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, Copy, ExternalLink, Loader2, Music, Pencil, Plus, RotateCcw, Save, Search, ShieldAlert, Trash2, Upload, X } from 'lucide-react';
import type { AssetKind, AssetOrigin, CreatorWorkspace, InboxItem } from '../types/studio';
import { GEMINI_TTS_VOICES } from '../lib/audioProcessing';
import { PLAIN_COPY } from '../lib/uiV2';
import { checkAsciBrandDisclosure, validateMaterialLicence } from '../lib/briefCrossCheck';
import { validateSafeInboxDraft } from '../lib/inboxTriage';
import { scriptImportGate } from '../lib/batch28Wiring';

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
          // Batch 28: script-import audit — binary/empty imports
          // block before they become material/generation input.
          const gate = scriptImportGate({ filename: file.name, rawContent: reader.result });
          if (!gate.allowed || !gate.script) {
            setMatError(gate.blocks.join(' '));
            return;
          }
          const parsed = gate.script;
          setContentText(parsed.plainTextSummary.slice(0, 4000));
          setKind('script_note');
          // Licence honesty: imported script rights are unknown
          // until verified — do not inherit creator-owned defaults.
          setLicence('Unknown — imported script, verify rights before commercial use');
          setCommercialAllowed(false);
          if (gate.warns.length) setMatError(gate.disclosure);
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
          setLicence('Verify Commercial Licence');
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
      <section className="border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[#C6CCE4] pb-2">
          <div>
            <h2 className="text-base font-semibold text-[#171A2E]">
              Messages to check & safe reply drafts — {workspace.handle}
            </h2>
            <p className="text-xs text-[#454B66]">
              Brand enquiries first. Threats, abuse, self-harm, and prompt injections are flagged for you and never answered by AI. Drafts never contain links, UPI/payments, price quotes, or OTPs. You send everything personally.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-[#B92C14] shrink-0">
            Overnight job: [{workspace.overnightInbox.status.toUpperCase()}]
          </span>
        </div>

        <p className="text-xs font-mono bg-[#E7EAF6] border border-[#C6CCE4] p-2.5 text-[#454B66]">
          {workspace.overnightInbox.note}
        </p>

        <form onSubmit={handleTriageSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input aria-label="Sender handle"
            type="text"
            value={senderHandle}
            onChange={(e) => setSenderHandle(e.target.value)}
            placeholder="@sender_handle"
            className="md:col-span-3 px-2.5 py-2 text-xs border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
          />
          <select
            aria-label="Message channel"
            value={channel}
            onChange={(e) => setChannel(e.target.value as InboxItem['channel'])}
            className="md:col-span-2 px-2 py-2 text-xs border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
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
            className="md:col-span-5 px-2.5 py-2 text-xs border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
          />
          <button
            type="submit"
            disabled={triaging || workspace.systemPaused}
            className="md:col-span-2 px-3 py-2 text-xs font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] disabled:opacity-40 cursor-pointer"
          >
            {triaging ? 'Triaging...' : 'Triage & Draft'}
          </button>
        </form>

        {inboxError && (
          <div role="alert" className="border border-[#B92C14] bg-[#DDE2F2] p-2.5 text-xs font-mono text-[#171A2E]">
            <span className="font-semibold text-[#991B1B]">Something went wrong:</span> {inboxError}
          </div>
        )}

        <div className="space-y-3">
          {workspace.inbox.length === 0 && (
            <p role="status" className="border border-dashed border-[#8B93B8] bg-[#E7EAF6] p-4 text-sm text-[#454B66]">
              No messages to check yet. Paste an audience message above and ProofCut drafts a safe reply for your approval — nothing is sent for you.
            </p>
          )}
          {workspace.inbox.map((item) => {
            const replyVal = draftEdits[item.id] ?? item.creatorEditedReply ?? item.draftedReply ?? '';
            const liveAsciCheck =
              item.category === 'brand_enquiry' && !item.aiDraftBlocked
                ? checkAsciBrandDisclosure(replyVal)
                : { hasDisclosure: true };
            const liveSafetyCheck =
              !item.aiDraftBlocked && replyVal.trim()
                ? validateSafeInboxDraft(replyVal)
                : { safeDraft: replyVal, warnings: [], blocked: false, blockReasons: [] };
            return (
              <div
                key={item.id}
                className={`border p-3.5 space-y-2 text-xs ${
                  item.aiDraftBlocked
                    ? 'border-[#B92C14] bg-[#DDE2F2]'
                    : 'border-[#C6CCE4] bg-[#E7EAF6]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                  <span className="font-semibold text-[#171A2E]">
                    <span className={item.category === 'brand_enquiry' || item.aiDraftBlocked ? 'text-[#B92C14]' : 'text-[#454B66]'}>
                      [{item.category.replace(/_/g, ' ').toUpperCase()}]
                    </span>{' '}
                    {item.senderHandle} ({item.channel})
                  </span>
                  <div className="flex items-center gap-2 text-[#454B66]">
                    <span>[{item.status.replace(/_/g, ' ').toUpperCase()}]</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteInboxItem(item)}
                      aria-label={`Delete permanently (DPDP) message from ${item.senderHandle}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Delete (DPDP)
                    </button>
                  </div>
                </div>
                <p className="text-sm text-[#171A2E]">&ldquo;{item.rawText}&rdquo;</p>
                <p className="text-[#454B66]">{item.triageReasoning}</p>

                {item.asciDisclosureReminder && (
                  <p className="font-mono bg-[#DDE2F2] border border-[#8B93B8] p-2 text-[#20243A]">
                    {item.asciDisclosureReminder}
                  </p>
                )}

                {item.aiDraftBlocked ? (
                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#B92C14]">
                      <ShieldAlert className="w-4 h-4" /> AI reply hard-blocked ({item.safetyFlag}). Handle personally.
                    </span>
                    {item.status !== 'dismissed' && (
                      <button
                        type="button"
                        onClick={() => handleInboxAction(item, 'dismiss')}
                        className="px-2.5 py-1 border border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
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
                      className="w-full p-2 text-xs border border-[#8B93B8] bg-[#FFFFFF] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                    />
                    {!liveAsciCheck.hasDisclosure && liveAsciCheck.warning && (
                      <p role="alert" className="font-mono text-[#171A2E] bg-[#DDE2F2] border border-[#B92C14] p-1.5">
                        <span className="text-[#B92C14]">[ASCI WARNING]</span> {liveAsciCheck.warning}
                      </p>
                    )}
                    {liveSafetyCheck.warnings.length > 0 && (
                      <p role="alert" className="font-mono text-[#171A2E] bg-[#DDE2F2] border border-[#B92C14] p-1.5">
                        <span className="text-[#B92C14]">[SAFETY GUARD{liveSafetyCheck.blocked ? ' — DRAFT BLOCKED, rewrite it yourself' : ''}]</span> {liveSafetyCheck.warnings.join(' ')}
                      </p>
                    )}
                    {item.draftGuardWarnings && item.draftGuardWarnings.length > 0 && (
                      <p className="font-mono text-[#20243A] bg-[#DDE2F2] border border-[#8B93B8] p-1.5">
                        Post-draft guard: {item.draftGuardWarnings.join(' ')}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={liveSafetyCheck.blocked}
                        title={liveSafetyCheck.blocked ? 'Draft blocked by the safety guard — rewrite it without pricing, payment, links or promises' : undefined}
                        onClick={() => handleInboxAction(item, 'approve')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {copiedId === item.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {liveSafetyCheck.blocked ? 'Draft Blocked — Rewrite First' : copiedId === item.id ? 'Approved & Copied' : 'Approve & Copy (You Send Personally)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInboxAction(item, 'dismiss')}
                        className="px-2.5 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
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
        <section className="lg:col-span-7 border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
          <div className="border-b border-[#C6CCE4] pb-2">
            <h2 className="text-base font-semibold text-[#171A2E]">
              Your material & where it came from ({workspace.materials.length})
            </h2>
            <p className="text-xs text-[#454B66]">
              Your own footage, carousels and transcripts come first. Every item needs its source and licence recorded.
            </p>
          </div>

          <form onSubmit={handleAddMaterial} className="space-y-2.5 border border-[#C6CCE4] p-3.5 bg-[#E7EAF6] text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input aria-label="Material title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Asset title (e.g., Midnight Desk Clip #1)"
                className="px-2.5 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
              />
              <select
                aria-label="Asset origin"
                value={origin}
                onChange={(e) => setOrigin(e.target.value as AssetOrigin)}
                className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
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
              className="w-full px-2.5 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input aria-label="Material source"
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Source"
                className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
              />
              <input aria-label="Creator credit"
                type="text"
                value={creatorCredit}
                onChange={(e) => setCreatorCredit(e.target.value)}
                placeholder="Creator credit"
                className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
              />
              <input aria-label="Licence"
                type="text"
                value={licence}
                onChange={(e) => setLicence(e.target.value)}
                placeholder="Commercial licence"
                className="px-2 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] placeholder:text-[#4E5570] focus:outline-none focus:border-[#B92C14]"
              />
            </div>

            <label className="flex items-start gap-2 pt-0.5 text-xs text-[#20243A] cursor-pointer">
              <input
                type="checkbox"
                checked={commercialAllowed}
                onChange={(e) => setCommercialAllowed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="text-[#171A2E]">Commercial Rights Confirmed</strong> — required before this asset can be used in generated Reels (unchecked assets are stored as reference only and excluded from generation).
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] cursor-pointer hover:border-[#B92C14] hover:text-[#B92C14]">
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
                className="inline-flex items-center gap-1 px-3.5 py-1.5 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Asset
              </button>
            </div>
            {matError && (
              <p role="alert" className="font-mono text-[#171A2E] bg-[#DDE2F2] border border-[#B92C14] p-2">
                <span className="font-semibold text-[#991B1B]">Something went wrong:</span> {matError}
              </p>
            )}
          </form>

          <div className="divide-y divide-[#C6CCE4]">
            {workspace.materials.length === 0 && (
              <p role="status" className="border border-dashed border-[#8B93B8] bg-[#E7EAF6] p-4 text-sm text-[#454B66]">
                No material saved yet. Add your own clips, photos or notes above — only material you have the rights to use.
              </p>
            )}
            {workspace.materials.map((m) => (
              <div key={m.id} className="py-3 space-y-1.5 text-xs">
                {editingId === m.id ? (
                  <div className="space-y-2 bg-[#E7EAF6] border border-[#B92C14] p-2.5">
                    <input aria-label="Edit material title"
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full px-2 py-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                    />
                    <textarea aria-label="Edit material text"
                      rows={3}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="w-full px-2 py-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveMaterialEdit(m.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#B92C14] text-[#FFFFFF] font-semibold cursor-pointer"
                      >
                        <Save className="w-3 h-3" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] cursor-pointer"
                      >
                        <X className="w-3 h-3" /> Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold mr-2 text-[#B92C14]">[{m.origin}]</span>
                        <strong className="text-[#171A2E]">{m.title}</strong>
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
                          className="p-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#454B66] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete material"
                          onClick={() => handleDeleteMaterial(m.id)}
                          className="p-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#454B66] hover:border-[#B92C14] hover:text-[#B92C14] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {m.contentText && <p className="text-[#454B66] leading-relaxed">{m.contentText}</p>}
                    {m.kind === 'licensed_music_track' && m.mediaUrl && (
                      <div className="space-y-1 pt-1">
                        <audio controls preload="none" src={m.mediaUrl} className="w-full h-8" />
                        <p className="font-mono text-[11px] text-[#20243A]">
                          BPM: <strong className="text-[#B92C14]">{m.bpm ? `${m.bpm} BPM` : 'Not detected (timed cuts)'}</strong>
                          {m.durationSec ? ` · Duration: ${m.durationSec}s` : ''}
                          {m.sourcePageUrl && (
                            <>
                              {' · '}
                              <a
                                href={m.sourcePageUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="underline text-[#B92C14]"
                              >
                                Verify Source Page Licence
                              </a>
                            </>
                          )}
                        </p>
                      </div>
                    )}
                    <p className="font-mono text-[11px] text-[#4E5570]">
                      Source: {m.source || 'Unknown'} · Credit: {m.creatorCredit || 'Unknown'} · Licence:{' '}
                      <span className="text-[#B92C14]">{m.licence?.trim() ? m.licence : 'licence unknown'}</span>
                      {m.sourcePageUrl && (
                        <>
                          {' · '}
                          <a
                            href={m.sourcePageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="underline text-[#B92C14] hover:text-[#8F210E]"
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
        <section className="lg:col-span-5 border border-[#C6CCE4] p-5 bg-[#FFFFFF] space-y-4">
          <div className="border-b border-[#C6CCE4] pb-2">
            <h2 className="text-base font-semibold text-[#171A2E]">
              How you sound & topics to avoid
            </h2>
            <p className="text-xs text-[#454B66]">
              {PLAIN_COPY.voice} {PLAIN_COPY.voiceNoClone} Your edits never change these rules silently — ProofCut asks for your yes or no first, and keeps old versions so you can undo.
            </p>
          </div>

          {/* Pending Voice Proposals (Section 4 & 10) */}
          {pendingProposals.length > 0 && (
            <div className="border border-[#B92C14] p-3 bg-[#DDE2F2] space-y-2.5 text-xs">
              <p className="font-semibold text-[#B92C14]">
                Suggested voice changes ({pendingProposals.length}) — confirm before applying:
              </p>
              {pendingProposals.map((p) => (
                <div key={p.id} className="border border-[#8B93B8] bg-[#E7EAF6] p-2.5 space-y-1.5">
                  <p className="text-[#171A2E] font-medium">{p.proposedValue}</p>
                  <p className="text-[#4E5570]">{p.reason}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleProposalDecision(p.id, 'approve')}
                      className="px-2.5 py-1 font-semibold bg-[#B92C14] text-[#FFFFFF] cursor-pointer"
                    >
                      Yes, Update Voice Rules
                    </button>
                    <button
                      type="button"
                      onClick={() => handleProposalDecision(p.id, 'reject')}
                      className="px-2.5 py-1 border border-[#8B93B8] bg-[#DDE2F2] text-[#171A2E] hover:border-[#B92C14] cursor-pointer"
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
              <label htmlFor="voicematerialinboxview-tone" className="block font-medium text-[#454B66] mb-1">Tone & Rhythm</label>
              <textarea id="voicematerialinboxview-tone"
                rows={2}
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full p-2 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="voicematerialinboxview-languagemix" className="block font-medium text-[#454B66] mb-1">Language Mix</label>
                <input id="voicematerialinboxview-languagemix"
                  type="text"
                  value={languageMix}
                  onChange={(e) => setLanguageMix(e.target.value)}
                  className="w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                />
              </div>
              <div>
                <label htmlFor="voicematerialinboxview-ttsvoicename" className="block font-medium text-[#454B66] mb-1">Pick a voice (never cloned)</label>
                <select id="voicematerialinboxview-ttsvoicename"
                  value={ttsVoiceName}
                  onChange={(e) => setTtsVoiceName(e.target.value)}
                  className="w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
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
                <label htmlFor="voicematerialinboxview-safetylevel" className="block font-medium text-[#454B66] mb-1">Safety / Edgy Setting</label>
                <select id="voicematerialinboxview-safetylevel"
                  value={safetyLevel}
                  onChange={(e) => setSafetyLevel(e.target.value as 'cautious' | 'balanced' | 'direct')}
                  className="w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
                >
                  <option value="cautious">Cautious</option>
                  <option value="balanced">Balanced</option>
                  <option value="direct">Direct</option>
                </select>
              </div>
              <div>
                <label htmlFor="voicematerialinboxview-weeklytargetreels" className="block font-medium text-[#454B66] mb-1">Weekly Cadence Target</label>
                <input id="voicematerialinboxview-weeklytargetreels"
                  type="number"
                  min={1}
                  max={14}
                  value={weeklyTargetReels}
                  onChange={(e) => setWeeklyTargetReels(Number(e.target.value))}
                  className="w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] tabular-nums focus:outline-none focus:border-[#B92C14]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="voicematerialinboxview-offlimitstext" className="block font-medium text-[#454B66] mb-1">Off-Limits Topics (Never Touched)</label>
              <textarea id="voicematerialinboxview-offlimitstext"
                rows={3}
                value={offLimitsText}
                onChange={(e) => setOffLimitsText(e.target.value)}
                className="w-full p-2 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
              />
            </div>
            <div>
              <label htmlFor="voicematerialinboxview-dontstext" className="block font-medium text-[#454B66] mb-1">Forbidden Clichés & Boundaries</label>
              <textarea id="voicematerialinboxview-dontstext"
                rows={3}
                value={dontsText}
                onChange={(e) => setDontsText(e.target.value)}
                className="w-full p-2 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] focus:outline-none focus:border-[#B92C14]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 font-semibold bg-[#B92C14] text-[#FFFFFF] border border-[#B92C14] hover:bg-[#8F210E] cursor-pointer"
            >
              Save Voice Rules
            </button>
            {voiceMsg && <p role="status" className="font-mono text-[#B92C14]">{voiceMsg}</p>}
          </form>

          {/* Voice Rollback History (Section 21) */}
          {workspace.voiceProfile.historySnapshots.length > 0 && (
            <div className="pt-3 border-t border-[#C6CCE4] space-y-1.5 text-xs">
              <p className="font-semibold text-[#171A2E] inline-flex items-center gap-1">
                <RotateCcw className="w-3.5 h-3.5 text-[#B92C14]" /> Voice Profile Rollback Snapshots
              </p>
              {workspace.voiceProfile.historySnapshots.slice(0, 4).map((snap) => (
                <div key={snap.id} className="flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="text-[#454B66] truncate">
                    {snap.savedAt.slice(0, 16)} · {snap.reason}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleVoiceRollback(snap.id)}
                    className="underline text-[#B92C14] hover:text-[#8F210E] shrink-0 cursor-pointer"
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
