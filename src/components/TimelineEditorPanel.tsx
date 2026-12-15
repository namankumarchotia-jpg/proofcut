import { useEffect, useMemo, useState } from 'react';
import type { CreatorWorkspace, ReelRun } from '../types/studio';
import {
  EXPORT_PRESETS, MAX_CAPTION_CHARS, MAX_SCENE_SEC, MIN_SCENE_SEC, captionWindowSec, critiqueIssues,
  exportPreset, hookVariants, sceneStartsSec, totalDurationSec,
  type ExportPresetId, type TimelineOp,
} from '../lib/timelineEditor';
import { strictExportQaChecks } from '../lib/batch29Wiring';
import {
  applyBeatSnappedRecut,
  planBeatSnappedRecut,
  type BeatRecutPlan,
} from '../lib/beatSnappedRecut';
import type { BeatMap } from '../lib/beatSyncCut';
import { PacingTicks, SlateStrip } from './ProofSlate';

const btn = 'inline-flex min-h-11 items-center border border-[#8B93B8] bg-[#FFFFFF] px-3 py-1.5 text-sm font-medium text-[#171A2E] hover:border-[#B92C14] disabled:cursor-not-allowed disabled:opacity-50';
const primaryBtn = 'inline-flex min-h-11 items-center border border-[#B92C14] bg-[#B92C14] px-4 py-1.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8F210E] disabled:cursor-not-allowed disabled:opacity-50';
const input = 'min-h-11 w-24 border border-[#8B93B8] bg-[#FFFFFF] px-2 py-1.5 text-sm text-[#171A2E] focus:border-[#B92C14] focus:outline-none focus:ring-2 focus:ring-[#E8A58F]';

/**
 * v3 draft editor: timeline (trim/split/reorder/caption timing), hook
 * template variants, critique repair loop and export presets with
 * measured QA. Every change is saved by the server with a version
 * snapshot, checks re-run, and approval resets if content changed.
 * Nothing here publishes anything.
 */
export function TimelineEditorPanel({
  workspaceId, run, onWorkspaceUpdated,
}: {
  workspaceId: string;
  run: ReelRun;
  onWorkspaceUpdated: (ws: CreatorWorkspace) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<(() => Promise<void>) | null>(null);
  // Batch 68: an unknown stored preset id is refused, not silently
  // treated as vertical; the picker starts on the explicit default
  // and stored measurements only match when the id really matches.
  const [presetId, setPresetId] = useState<ExportPresetId>(
    exportPreset(run.lastExport?.presetId)?.id ?? 'vertical_9_16',
  );
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [checksRunAt, setChecksRunAt] = useState<string | null>(null);
  // Provider hook variants (v4): fetched only on explicit click; the
  // server labels the source honestly (provider/model or template).
  const [hookResult, setHookResult] = useState<{
    source: 'provider' | 'template';
    provider?: string;
    note: string;
    variants: Array<{ id: string; text: string; source: string; templateName?: string; provider?: string }>;
  } | null>(null);
  const [hookBusy, setHookBusy] = useState(false);
  const [hookError, setHookError] = useState<string | null>(null);
  // Batch 34: beat-snapped re-cut caller. Plan is computed only on
  // explicit click, shown with every disclosure/block, and applied
  // only with the approval checkbox ticked + fingerprint match
  // (applyBeatSnappedRecut, re-validated server-side by the
  // beat_recut timeline op). Blocked/unapproved = originals unchanged.
  const [downbeatsText, setDownbeatsText] = useState('');
  const [recutPlan, setRecutPlan] = useState<BeatRecutPlan | null>(null);
  const [recutApproved, setRecutApproved] = useState(false);
  const [recutMessage, setRecutMessage] = useState<string | null>(null);
  // Batch 35: seam (J/L) approval surface, modelled on the beat
  // re-cut caller above. Plan is fetched only on explicit click
  // (server recomputes from saved scenes, read-only preview, never
  // approved there); every seam/disclosure/unavailable reason is
  // shown; approval is a checkbox bound to the plan fingerprint
  // and rides the next render request, where the server
  // re-validates it. Unapproved/stale = no seam instructions
  // spliced, advisory disclosure stands. Nothing publishes.
  const [seamPlan, setSeamPlan] = useState<{
    status: string;
    fingerprint: string;
    hasVoiceTrack: boolean;
    dryVerification: { ok: boolean; blocks: string[] };
    plannedInstructions: Array<{
      seamIndex: number; planType: string; kind: string;
      boundarySec: number; durationSec: number; reason: string;
      coverAssetId: string | null;
    }>;
    disclosures: string[];
    coverCandidates: Array<{
      id: string; title: string; mediaKind?: string;
      licence: string; commercialAllowed: boolean;
    }>;
  } | null>(null);
  const [seamBusy, setSeamBusy] = useState(false);
  const [seamError, setSeamError] = useState<string | null>(null);
  const [seamApproved, setSeamApproved] = useState(false);
  const [seamCoverIds, setSeamCoverIds] = useState<Record<number, string>>({});
  const [seamMessage, setSeamMessage] = useState<string | null>(null);
  // Cover choice is not inside the scene fingerprint, so a cover
  // change after planning must force a re-plan before approval —
  // otherwise a cover the human never saw in a plan could ride an
  // approval given for a different plan.
  const [seamCoverDirty, setSeamCoverDirty] = useState(false);
  // Batch 36: quality-plan advisory surface (batch35 options wired
  // server-side in batch36QualityWiring). Fetched only on explicit
  // click; read-only, advisory only — it cannot approve, block
  // approval, render or publish. Blocked sections say why (corrupt
  // or unmeasured input), never a silent pass, and no judge score
  // is shown because none was measured.
  const [qualityPlan, setQualityPlan] = useState<{
    sections: Array<{
      id: string; label: string; surface: string;
      verdict: 'pass' | 'warn' | 'block';
      reasons: string[]; warnings: string[];
      value: {
        directives?: string[];
        takes?: Array<{ sceneIndex: number; line: string; maxSec: number; framing: string }>;
        totalMaxSec?: number;
        readableScenes?: number; totalScenes?: number;
        maxPriorSimilarity?: number; secondUseOptions?: string[];
        voiceCoveragePct?: number; effectiveDuckGainUnderVoice?: number | null;
      } | null;
    }>;
    disclosures: string[];
  } | null>(null);
  const [qualityBusy, setQualityBusy] = useState(false);
  const [qualityError, setQualityError] = useState<string | null>(null);

  // Scenes changing under a plan make its fingerprint stale: drop
  // the plan + approval instead of letting a stale approval ride a
  // render (the server would refuse it anyway — say so here first).
  const seamSceneSignature = run.scenes
    .map((sc) => `${sc.durationSec}:${sc.visualSourceType}:${sc.soundCue}:${sc.voiceoverLine?.trim() ? 'voiced' : 'unvoiced'}`)
    .join('|');
  useEffect(() => {
    setSeamPlan(null);
    setSeamApproved(false);
  }, [seamSceneSignature]);

  // Same staleness rule for the advisory quality plan: scene/hook
  // changes drop it instead of showing directives for old copy.
  const qualitySignature = `${seamSceneSignature}|${run.hook}|${run.buyerDetail ?? ''}`;
  useEffect(() => {
    setQualityPlan(null);
  }, [qualitySignature]);

  async function planSeams() {
    setSeamBusy(true);
    setSeamError(null);
    setSeamApproved(false);
    setSeamMessage(null);
    setSeamCoverDirty(false);
    try {
      const resp = await fetch(`/api/creators/${workspaceId}/reels/${run.id}/seam-plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coverAssetIds: seamCoverIds }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `Request failed (${resp.status}).`);
      setSeamPlan(data);
    } catch (err) {
      setSeamError(err instanceof Error ? err.message : 'Could not plan seams.');
    } finally {
      setSeamBusy(false);
    }
  }

  async function planQuality() {
    setQualityBusy(true);
    setQualityError(null);
    try {
      const resp = await fetch(`/api/creators/${workspaceId}/reels/${run.id}/quality-plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `Request failed (${resp.status}).`);
      setQualityPlan(data);
    } catch (err) {
      setQualityError(err instanceof Error ? err.message : 'Could not build the quality plan.');
    } finally {
      setQualityBusy(false);
    }
  }

  const seamActionable = (seamPlan?.plannedInstructions ?? []).filter(
    (i) => i.kind === 'jl_cover_xfade' || i.kind === 'cover_overlay',
  );
  const seamApprovable = Boolean(
    seamPlan && seamPlan.dryVerification.ok && seamActionable.length > 0 && !seamCoverDirty,
  );

  const recutScenes = run.scenes.map((sc, i) => ({
    id: `scene-${i + 1}`,
    durationSec: sc.durationSec,
  }));

  function buildRecutBeatMap(): BeatMap {
    const declared = downbeatsText
      .split(/[\s,]+/)
      .map((t) => Number(t))
      .filter((t) => Number.isFinite(t) && t > 0);
    if (declared.length) {
      return {
        bpm: run.musicTrack?.bpm ?? null,
        beatsSec: declared,
        downbeatsSec: declared,
        source: 'declared',
      };
    }
    const detectedBeats = run.musicTrack?.beatTimestampsSec ?? run.beatTimestampsSec ?? [];
    if (detectedBeats.length) {
      // Batch 46: the planner names out-of-timeline beats instead of
      // dropping them; the track's beats run past the reel, so the
      // caller scopes evidence to the reel timeline explicitly.
      const totalSec = recutScenes.reduce((a, sc) => a + sc.durationSec, 0);
      return {
        bpm: run.musicTrack?.bpm ?? null,
        beatsSec: detectedBeats.filter((t) => t >= 0 && t <= totalSec),
        source: 'detected',
      };
    }
    if (run.musicTrack?.bpm) {
      return { bpm: run.musicTrack.bpm, beatsSec: [], source: 'detected' };
    }
    return { bpm: null, beatsSec: [], source: 'none' };
  }

  function planRecut() {
    setRecutApproved(false);
    setRecutMessage(null);
    setRecutPlan(planBeatSnappedRecut(recutScenes, buildRecutBeatMap()));
  }

  async function applyRecut() {
    if (!recutPlan) return;
    const result = applyBeatSnappedRecut(recutScenes, recutPlan, {
      approved: recutApproved,
      // Batch 46: re-plan from the same evidence at apply; a plan
      // that no longer matches the evidence refuses.
      beatMap: buildRecutBeatMap(),
    });
    if (!result.applied) {
      // Blocked/unapproved/stale: originals unchanged, reason shown.
      setRecutMessage(`${result.reason}. Your scene boundaries are unchanged.`);
      return;
    }
    setRecutMessage(result.reason);
    await timeline(
      {
        type: 'beat_recut',
        durationsSec: result.scenes.map((sc) => sc.durationSec),
        inputFingerprint: recutPlan.inputFingerprint,
        approved: true,
      },
      'beat-recut',
    );
    setRecutPlan(null);
    setRecutApproved(false);
  }

  async function fetchHookVariants() {
    setHookBusy(true);
    setHookError(null);
    try {
      const resp = await fetch(`/api/creators/${workspaceId}/reels/${run.id}/hook-variants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `Request failed (${resp.status}).`);
      setHookResult(data);
    } catch (err) {
      setHookError(err instanceof Error ? err.message : 'Could not get hook options.');
    } finally {
      setHookBusy(false);
    }
  }

  // Batch 68: corrupt durations read unmeasured at source (no
  // throw); panel surfaces critiqueIssues, not a crash or a fake total.
  const starts = useMemo(() => { try { return sceneStartsSec(run.scenes); } catch { return run.scenes.map(() => 0); } }, [run.scenes]);
  const total = (() => { try { return totalDurationSec(run.scenes); } catch { return 0; } })();
  const issues = useMemo(() => critiqueIssues(run), [run]);
  const variants = useMemo(
    () => hookVariants({ hook: run.hook, title: run.title }),
    [run.hook, run.title],
  );
  const preset = exportPreset(presetId) ?? EXPORT_PRESETS[0]; // state only holds known ids
  // Batch 29: strict export QA (corrupt measurements fail, true
  // peak checked, unmeasured stays not_measured — never a pass).
  const qa = strictExportQaChecks({
    presetWidth: preset.width,
    presetHeight: preset.height,
    measuredWidth: run.lastExport?.presetId === presetId ? run.lastExport.width : null,
    measuredHeight: run.lastExport?.presetId === presetId ? run.lastExport.height : null,
    measuredDurationSec: run.lastExport?.presetId === presetId ? run.lastExport.durationSec : null,
    sceneTotalSec: total,
    sceneCount: run.scenes.length,
    measuredLufs: run.lastExport?.presetId === presetId ? run.lastExport.measuredLufs : null,
    measuredTruePeakDb: run.lastExport?.presetId === presetId ? run.lastExport.measuredTruePeakDb : null,
    hasAudio: run.lastExport?.presetId === presetId ? run.lastExport.hasAudio : null,
    sizeBytes: run.lastExport?.presetId === presetId ? run.lastExport.sizeBytes : null,
  }).checks;

  async function post(path: string, body: unknown, label: string): Promise<Record<string, unknown> | null> {
    let resultData: Record<string, unknown> | null = null;
    const action = async () => {
      setBusy(label); setError(null); setNotice(null);
      try {
        const resp = await fetch(`/api/creators/${workspaceId}/reels/${run.id}/${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(data.error || `Request failed (${resp.status}).`);
        resultData = data;
        if (data.workspace) onWorkspaceUpdated(data.workspace);
        setNotice(data.summary ? `${data.summary}. Saved — checks re-ran; approval resets if content changed.` : 'Saved.');
        setDrafts({});
        setLastAction(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
        setLastAction(() => action);
      } finally {
        setBusy(null);
      }
    };
    await action();
    return resultData;
  }

  const timeline = (op: TimelineOp, label: string) => post('timeline-edit', { op }, label);
  const field = (key: string, fallback: string) => drafts[key] ?? fallback;
  const setField = (key: string, value: string) => setDrafts((d) => ({ ...d, [key]: value }));
  const num = (key: string, fallback: number) => {
    const v = Number(drafts[key]);
    return drafts[key] !== undefined && Number.isFinite(v) ? v : fallback;
  };

  return (
    <section aria-label="Timeline editor, hook variants, fixes and export" className="space-y-6 border border-[#C6CCE4] bg-[#FFFFFF] p-4">
      <SlateStrip fields={[['Editor', 'Timeline'], ['Scenes', String(run.scenes.length)], ['Gate', 'Re-approval after edits']]} />
      <div>
        <h3 className="text-base font-semibold text-[#171A2E]">Edit this draft</h3>
        <p className="text-sm text-[#454B66]">
          Trim, split and reorder scenes, time the captions, try a hook template, fix flagged
          issues and export. Every save keeps the previous version, re-runs the checks, and
          sends an approved draft back for approval. Nothing publishes.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border border-[#991B1B] bg-[#FDECEA] p-3 text-sm text-[#171A2E]">
          <span><span className="font-semibold text-[#991B1B]">Could not save:</span> {error} Your draft is unchanged.</span>
          {lastAction && (
            <button type="button" className={btn} disabled={busy !== null} onClick={() => void lastAction()}>
              Retry
            </button>
          )}
        </div>
      )}
      {notice && <p role="status" className="border border-[#E8A58F] bg-[#FDECE6] p-3 text-sm text-[#171A2E]">{notice}</p>}

      {/* Timeline */}
      <div>
        <h4 className="text-sm font-semibold text-[#171A2E]">
          Timeline · {run.scenes.length} scenes · {total}s total
        </h4>
        <p className="text-xs text-[#454B66]">Scene length {MIN_SCENE_SEC}s–{MAX_SCENE_SEC}s. Times below are seconds from the start.</p>
        <PacingTicks secondsPerShot={run.scenes.length ? total / run.scenes.length : 0} targetSeconds={total || 30} label={`Cut ruler: ${run.scenes.length} scenes over ${total} seconds`} />
        {/* Calm Studio dark stage: timeline strip, width = scene length */}
        <div aria-hidden="true" className="mt-2 flex gap-1 overflow-hidden bg-[#14100D] p-2">
          {run.scenes.map((scene, i) => (
            <div key={i} style={{ flexGrow: Math.max(0.4, scene.durationSec) }}
              className="min-w-8 border border-[#7C6CFF] bg-[#151923] px-1 py-2 text-center">
              <span className="block truncate text-[11px] font-semibold text-[#FFFFFF]">{i + 1}</span>
              <span className="block text-[11px] tabular-nums text-[#C9CEDA]">{scene.durationSec}s</span>
            </div>
          ))}
        </div>
        {busy !== null && (
          <p role="status" aria-busy="true" className="mt-2 text-sm text-[#454B66]">
            {busy === 'render' ? 'Rendering the export — measuring the file when it finishes…' : 'Saving your edit and re-running the checks…'}
          </p>
        )}
        {run.scenes.length === 0 && (
          <p role="status" className="mt-2 border border-dashed border-[#8B93B8] bg-[#E7EAF6] p-4 text-sm text-[#454B66]">
            This draft has no scenes yet, so there is nothing to edit or export. Generate or rework the draft first — nothing publishes automatically.
          </p>
        )}
        <ol className="mt-2 divide-y divide-[#C6CCE4]">
          {run.scenes.map((scene, i) => {
            const win = (() => { try { return captionWindowSec(scene); } catch { return { offsetSec: 0, durationSec: 0, explicit: false }; } })();
            return (
              <li key={`${run.id}-${i}-${run.versions.length}`} className="space-y-2 py-3">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-sm font-semibold text-[#171A2E]">Scene {i + 1}</span>
                  <span className="text-xs tabular-nums text-[#454B66]">{starts[i]}s–{Math.round((starts[i] + scene.durationSec) * 100) / 100}s</span>
                  <span className="text-sm text-[#2B3049]">{scene.onScreenCaption || '(no caption)'}</span>
                  {scene.voiceStale && <span className="text-xs font-medium text-[#B45309]">Voice line changed after audio was made</span>}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-xs font-medium text-[#2B3049]">
                    Length (s)
                    <input aria-label={`Scene ${i + 1} length in seconds`} type="number" step="0.1" min={MIN_SCENE_SEC} max={MAX_SCENE_SEC}
                      className={`${input} ml-1`} value={field(`dur-${i}`, String(scene.durationSec))}
                      onChange={(e) => setField(`dur-${i}`, e.target.value)} />
                  </label>
                  <button type="button" className={btn} disabled={busy !== null}
                    onClick={() => void timeline({ type: 'trim', sceneIndex: i, durationSec: num(`dur-${i}`, scene.durationSec) }, `trim-${i}`)}>
                    Trim
                  </button>
                  <label className="text-xs font-medium text-[#2B3049]">
                    Split at (s)
                    <input aria-label={`Scene ${i + 1} split point in seconds`} type="number" step="0.1"
                      className={`${input} ml-1`} value={field(`split-${i}`, String(Math.round(scene.durationSec * 50) / 100))}
                      onChange={(e) => setField(`split-${i}`, e.target.value)} />
                  </label>
                  <button type="button" className={btn} disabled={busy !== null}
                    onClick={() => void timeline({ type: 'split', sceneIndex: i, atSec: num(`split-${i}`, scene.durationSec / 2) }, `split-${i}`)}>
                    Split scene
                  </button>
                  <button type="button" className={btn} disabled={busy !== null || i === 0}
                    aria-label={`Move scene ${i + 1} earlier`}
                    onClick={() => void timeline({ type: 'move', sceneIndex: i, toIndex: i - 1 }, `up-${i}`)}>
                    ↑ Earlier
                  </button>
                  <button type="button" className={btn} disabled={busy !== null || i === run.scenes.length - 1}
                    aria-label={`Move scene ${i + 1} later`}
                    onClick={() => void timeline({ type: 'move', sceneIndex: i, toIndex: i + 1 }, `down-${i}`)}>
                    ↓ Later
                  </button>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-xs font-medium text-[#2B3049]">
                    Caption starts at (s into scene)
                    <input aria-label={`Scene ${i + 1} caption start offset`} type="number" step="0.1" min="0"
                      className={`${input} ml-1`} value={field(`coff-${i}`, String(win.offsetSec))}
                      onChange={(e) => setField(`coff-${i}`, e.target.value)} />
                  </label>
                  <label className="text-xs font-medium text-[#2B3049]">
                    Caption shows for (s)
                    <input aria-label={`Scene ${i + 1} caption duration`} type="number" step="0.1" min="0.4"
                      className={`${input} ml-1`} value={field(`cdur-${i}`, String(win.durationSec))}
                      onChange={(e) => setField(`cdur-${i}`, e.target.value)} />
                  </label>
                  <button type="button" className={btn} disabled={busy !== null}
                    onClick={() => void timeline({
                      type: 'caption_timing', sceneIndex: i,
                      offsetSec: num(`coff-${i}`, win.offsetSec), durationSec: num(`cdur-${i}`, win.durationSec),
                    }, `cap-${i}`)}>
                    Apply caption timing
                  </button>
                  {!win.explicit && <span className="text-xs text-[#4E5570]">Caption currently shows for the whole scene.</span>}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-64 flex-1 text-xs font-medium text-[#2B3049]">
                    Caption text
                    <input aria-label={`Scene ${i + 1} caption text`} type="text" maxLength={MAX_CAPTION_CHARS}
                      className="mt-1 min-h-11 w-full border border-[#8B93B8] bg-[#FFFFFF] px-2 py-1.5 text-sm text-[#171A2E] focus:border-[#B92C14] focus:outline-none focus:ring-2 focus:ring-[#E8A58F]"
                      value={field(`ctext-${i}`, scene.onScreenCaption)}
                      onChange={(e) => setField(`ctext-${i}`, e.target.value)} />
                  </label>
                  <button type="button" className={btn} disabled={busy !== null}
                    onClick={() => void timeline({ type: 'caption_text', sceneIndex: i, text: field(`ctext-${i}`, scene.onScreenCaption) }, `ctext-${i}`)}>
                    Save caption
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Batch 34: beat-snapped re-cut */}
      <div>
        <h4 className="text-sm font-semibold text-[#171A2E]">Beat-snapped re-cut</h4>
        <p className="text-xs text-[#454B66]">
          Move existing scene boundaries onto musical downbeats (max 0.35s per boundary,
          total duration preserved, hook hold and scene-length bounds enforced).{' '}
          {run.musicTrack?.beatTimestampsSec?.length
            ? `This draft's music track carries ${run.musicTrack.beatTimestampsSec.length} detected beat(s)${run.musicTrack.bpm ? ` at ${run.musicTrack.bpm} BPM` : ''}; beats without downbeats are never promoted to downbeats.`
            : run.musicTrack?.bpm
              ? `This draft's music track is ${run.musicTrack.bpm} BPM with no beat timestamps, so downbeats would be a BPM-grid estimate anchored at 0s.`
              : 'This draft has no measured music beats or BPM, so a plan will disclose no beat evidence unless you declare downbeats below.'}{' '}
          Nothing changes until you approve a plan; a blocked plan leaves boundaries unchanged.
        </p>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="min-w-64 flex-1 text-xs font-medium text-[#2B3049]">
            Declared downbeats (seconds, comma-separated, optional)
            <input aria-label="Declared downbeat timestamps in seconds" type="text"
              placeholder="e.g. 3.0, 5.0, 7.0"
              className="mt-1 min-h-11 w-full border border-[#8B93B8] bg-[#FFFFFF] px-2 py-1.5 text-sm text-[#171A2E] focus:border-[#B92C14] focus:outline-none focus:ring-2 focus:ring-[#E8A58F]"
              value={downbeatsText}
              onChange={(e) => setDownbeatsText(e.target.value)} />
          </label>
          <button type="button" className={btn} disabled={busy !== null || run.scenes.length < 2}
            onClick={planRecut}>
            Plan beat re-cut
          </button>
        </div>
        {recutMessage && (
          <p role="status" className="mt-2 border border-[#E8A58F] bg-[#FDECE6] p-2 text-sm text-[#171A2E]">{recutMessage}</p>
        )}
        {recutPlan && (
          <div className="mt-2 border border-[#C6CCE4] p-3" aria-label="Beat re-cut plan">
            <p className="text-sm font-medium text-[#171A2E]">
              {recutPlan.ok
                ? recutPlan.applyable
                  ? `Plan ready: ${recutPlan.snappedCount}/${recutPlan.boundaryCount} boundaries on downbeats, total ${recutPlan.totalDurationSec}s preserved, max move ${recutPlan.maxMovementSec}s.`
                  : 'Plan blocked — proposed boundaries equal the originals; approving changes nothing.'
                : 'Plan could not be built from these scenes/beats.'}
            </p>
            {recutPlan.errors.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-sm text-[#991B1B]">
                {recutPlan.errors.map((e) => <li key={e}>{e}</li>)}
              </ul>
            )}
            {recutPlan.blocks.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-sm text-[#991B1B]">
                {recutPlan.blocks.map((b) => <li key={b}>{b}</li>)}
              </ul>
            )}
            {recutPlan.boundaries.length > 0 && (
              <ul className="mt-2 divide-y divide-[#C6CCE4] text-sm">
                {recutPlan.boundaries.map((b) => (
                  <li key={b.index} className="py-1.5">
                    <span className="font-medium text-[#171A2E]">
                      After scene {b.index + 1}: {b.originalSec}s → {b.proposedSec}s
                    </span>{' '}
                    <span className="text-[#454B66]">({b.status}) {b.reason}</span>
                  </li>
                ))}
              </ul>
            )}
            <ul className="mt-2 list-disc pl-5 text-xs text-[#454B66]">
              {recutPlan.disclosures.map((d) => <li key={d}>{d}</li>)}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="flex min-h-11 items-center gap-2 text-sm text-[#171A2E]">
                <input type="checkbox" className="h-5 w-5"
                  checked={recutApproved}
                  disabled={!recutPlan.applyable}
                  onChange={(e) => setRecutApproved(e.target.checked)} />
                I approve this beat re-cut
              </label>
              <button type="button" className={primaryBtn}
                disabled={busy !== null || !recutPlan.applyable || !recutApproved}
                onClick={() => void applyRecut()}>
                Apply approved re-cut
              </button>
              {!recutPlan.applyable && (
                <span className="text-xs text-[#454B66]">Apply is disabled while the plan is blocked — originals unchanged.</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Batch 35: seam (J/L) plan approval */}
      <div>
        <h4 className="text-sm font-semibold text-[#171A2E]">Seam fixes (J/L cuts)</h4>
        <p className="text-xs text-[#454B66]">
          Plan how each scene boundary is covered at render. The voice is one continuous
          track across every seam, so a J/L fix is a short fade covering the visual jump —
          it is not a re-timed voice edit, and no B-roll is claimed unless you pick a cover
          asset for a seam that needs one. Seams that need review, need cover you have not
          supplied, or have no voice track are shown as unavailable and are never auto-fixed.
          Nothing is spliced until you approve a plan; approval is bound to these exact
          scenes (fingerprint) and applies to the next render only. Changing scenes drops
          the plan. Rendering does not publish anything.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className={btn} disabled={seamBusy || busy !== null || run.scenes.length < 2}
            aria-busy={seamBusy} onClick={() => void planSeams()}>
            {seamBusy ? 'Planning seams…' : seamPlan ? 'Re-plan seam fixes' : 'Plan seam fixes'}
          </button>
          {run.scenes.length < 2 && (
            <span className="text-xs text-[#454B66]">Fewer than 2 scenes — there are no seams to plan.</span>
          )}
        </div>
        {seamError && (
          <p role="alert" className="mt-2 border border-[#991B1B] bg-[#FDECEA] p-2 text-sm text-[#171A2E]">
            <span className="font-semibold text-[#991B1B]">Could not plan seams:</span> {seamError} No seam instructions will be spliced.
          </p>
        )}
        {seamMessage && (
          <p role="status" className="mt-2 border border-[#E8A58F] bg-[#FDECE6] p-2 text-sm text-[#171A2E]">{seamMessage}</p>
        )}
        {seamPlan && (
          <div className="mt-2 border border-[#C6CCE4] p-3" aria-label="Seam plan">
            <p className="text-sm font-medium text-[#171A2E]">
              {seamPlan.status === 'no_seams'
                ? 'No seams in this draft — nothing to apply.'
                : !seamPlan.dryVerification.ok
                  ? 'Plan failed dry verification — it cannot be approved or applied.'
                  : seamActionable.length > 0
                    ? `Plan ready: ${seamActionable.length} seam fix(es) can be applied at render${seamPlan.hasVoiceTrack ? '' : ' (no voice track on this draft)'}. The rest are disclosed below.`
                    : 'No seam fix can be applied from this plan — every seam is no-change or unavailable (disclosed below).'}
            </p>
            <p className="mt-1 text-xs text-[#454B66]">
              Plan fingerprint {seamPlan.fingerprint} — approval covers these exact scenes only.
            </p>
            {seamPlan.dryVerification.blocks.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-sm text-[#991B1B]">
                {seamPlan.dryVerification.blocks.map((b) => <li key={b}>{b}</li>)}
              </ul>
            )}
            <ul className="mt-2 divide-y divide-[#C6CCE4] text-sm">
              {seamPlan.plannedInstructions.map((ins) => (
                <li key={ins.seamIndex} className="space-y-1 py-1.5">
                  <span className="font-medium text-[#171A2E]">
                    Seam {ins.seamIndex} (scene {ins.seamIndex} → {ins.seamIndex + 1}, at {ins.boundarySec}s): {ins.kind}
                    {ins.durationSec > 0 ? ` · ${ins.durationSec}s window` : ''}
                  </span>{' '}
                  <span className="text-[#454B66]">({ins.planType}) {ins.reason}</span>
                  {ins.planType === 'needs_cover' && (
                    <label className="block text-xs font-medium text-[#2B3049]">
                      Cover asset for seam {ins.seamIndex} (licence shown as recorded — picking one does not clear its rights)
                      <select aria-label={`Cover asset for seam ${ins.seamIndex}`}
                        className="mt-1 block min-h-11 w-full border border-[#8B93B8] bg-[#FFFFFF] px-2 py-1.5 text-sm text-[#171A2E] focus:border-[#B92C14] focus:outline-none focus:ring-2 focus:ring-[#E8A58F]"
                        value={seamCoverIds[ins.seamIndex] ?? ''}
                        onChange={(e) => {
                          setSeamCoverIds((prev) => ({ ...prev, [ins.seamIndex]: e.target.value }));
                          setSeamApproved(false);
                          setSeamCoverDirty(true);
                          setSeamMessage('Cover choice changed — re-plan seam fixes so the plan you approve includes it. Approval stays disabled until you re-plan.');
                        }}>
                        <option value="">No cover supplied (seam stays unavailable)</option>
                        {seamPlan.coverCandidates.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title} · {c.mediaKind ?? 'media'} · licence: {c.licence}{c.commercialAllowed ? '' : ' · commercial use not cleared'}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </li>
              ))}
            </ul>
            <ul className="mt-2 list-disc pl-5 text-xs text-[#454B66]">
              {seamPlan.disclosures.map((d) => <li key={d}>{d}</li>)}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="flex min-h-11 items-center gap-2 text-sm text-[#171A2E]">
                <input type="checkbox" className="h-5 w-5"
                  checked={seamApproved}
                  disabled={!seamApprovable}
                  onChange={(e) => setSeamApproved(e.target.checked)} />
                I approve this seam plan for the next render
              </label>
              {seamApprovable && seamApproved && (
                <span className="text-xs text-[#454B66]">
                  Approved — use Render in Export below; the server re-checks the fingerprint and splices nothing if the scenes changed.
                </span>
              )}
              {!seamApprovable && (
                <span className="text-xs text-[#454B66]">Approval is disabled while nothing can be applied — the render splices no seam instructions.</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Batch 36: quality plan (batch35 options, advisory) */}
      <div>
        <h4 className="text-sm font-semibold text-[#171A2E]">Quality plan (advisory)</h4>
        <p className="text-xs text-[#454B66]">
          Dry checks of this draft as saved: first-3-seconds stake echo, originality against
          your other hooks, creator micro-takes, sound-off caption ladder, and voice-duck
          rehearsal. Advisory only — this cannot approve or block approval, render, or
          publish anything, and no score is shown because no judge ran. A blocked section
          means the input was corrupt or unmeasured, not that the reel failed.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className={btn} disabled={qualityBusy || busy !== null || run.scenes.length === 0}
            aria-busy={qualityBusy} onClick={() => void planQuality()}>
            {qualityBusy ? 'Checking quality plan…' : qualityPlan ? 'Re-check quality plan' : 'Check quality plan'}
          </button>
        </div>
        {qualityError && (
          <p role="alert" className="mt-2 border border-[#991B1B] bg-[#FDECEA] p-2 text-sm text-[#171A2E]">
            <span className="font-semibold text-[#991B1B]">Could not build the quality plan:</span> {qualityError}
          </p>
        )}
        {qualityPlan && (
          <div className="mt-2 border border-[#C6CCE4] p-3" aria-label="Quality plan">
            <ul className="divide-y divide-[#C6CCE4] text-sm">
              {qualityPlan.sections.map((s) => (
                <li key={s.id} className="space-y-1 py-1.5">
                  <span className="font-medium text-[#171A2E]">
                    {s.label} ({s.surface}): {s.verdict}
                  </span>
                  {s.reasons.length > 0 && (
                    <ul className="list-disc pl-5 text-sm text-[#991B1B]">
                      {s.reasons.map((r) => <li key={r}>{r}</li>)}
                    </ul>
                  )}
                  {s.value?.directives && s.value.directives.length > 0 && (
                    <ul className="list-disc pl-5 text-sm text-[#454B66]">
                      {s.value.directives.map((d) => <li key={d}>{d}</li>)}
                    </ul>
                  )}
                  {s.value?.takes && (
                    <ol className="list-decimal pl-5 text-sm text-[#454B66]">
                      {s.value.takes.map((t) => (
                        <li key={t.sceneIndex}>
                          Scene {t.sceneIndex + 1}, up to {t.maxSec}s — “{t.line}” ({t.framing})
                        </li>
                      ))}
                    </ol>
                  )}
                  {typeof s.value?.readableScenes === 'number' && (
                    <p className="text-xs text-[#454B66]">
                      Readable muted: {s.value.readableScenes} of {s.value.totalScenes} scenes.
                    </p>
                  )}
                  {typeof s.value?.maxPriorSimilarity === 'number' && (
                    <p className="text-xs text-[#454B66]">
                      Closest prior hook word-overlap: {Math.round(s.value.maxPriorSimilarity * 100)}%
                      (word overlap only, not a platform originality verdict).
                    </p>
                  )}
                  {typeof s.value?.voiceCoveragePct === 'number' && (
                    <p className="text-xs text-[#454B66]">
                      Voice covers {s.value.voiceCoveragePct}% of the reel
                      {s.value.effectiveDuckGainUnderVoice != null
                        ? `; planned duck gain under voice ${s.value.effectiveDuckGainUnderVoice}`
                        : ''} (dry graph, not measured on rendered audio).
                    </p>
                  )}
                  {s.warnings.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-[#454B66]">
                      {s.warnings.map((w) => <li key={w}>{w}</li>)}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            <ul className="mt-2 list-disc pl-5 text-xs text-[#454B66]">
              {qualityPlan.disclosures.map((d) => <li key={d}>{d}</li>)}
            </ul>
          </div>
        )}
      </div>

      {/* Hook variants */}
      <div>
        <h4 className="text-sm font-semibold text-[#171A2E]">Hook variants</h4>
        <p className="text-xs text-[#454B66]">
          Current hook: “{run.hook}”. Template options below are built from this reel's own
          words — no AI provider was called for them and no new claims were added. Or ask a
          configured provider for written options (uses that provider's quota; free providers
          first). Every option is labelled with where it came from. Picking one updates
          scene 1's caption and resets approval.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className={btn} disabled={hookBusy || busy !== null}
            aria-busy={hookBusy} onClick={() => void fetchHookVariants()}>
            {hookBusy ? 'Asking provider…' : 'Get provider hook options'}
          </button>
          {hookBusy && <span role="status" className="text-xs text-[#454B66]">Waiting for the provider — templates below still work.</span>}
        </div>
        {hookError && (
          <p role="alert" className="mt-2 border border-[#991B1B] bg-[#FDECEA] p-2 text-sm text-[#171A2E]">
            <span className="font-semibold text-[#991B1B]">Could not get provider hooks:</span> {hookError} Template options below are unchanged.
          </p>
        )}
        {hookResult && (
          <div className="mt-2" aria-label="Provider hook options">
            <p role="status" className="text-xs text-[#454B66]">{hookResult.note}</p>
            {hookResult.variants.length === 0 ? (
              <p className="mt-1 text-sm text-[#454B66]">No options returned — try again, or use a template below.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {hookResult.variants.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-2 border border-[#C6CCE4] p-2">
                    <span className="text-sm text-[#171A2E]">{v.text}</span>
                    <span className="border border-[#E8A58F] bg-[#FDECE6] px-1.5 py-0.5 text-[11px] font-medium text-[#B92C14]">
                      {v.source === 'provider' ? `Provider · ${v.provider ?? hookResult.provider ?? 'provider'}` : `Template · ${v.templateName ?? 'template'}`}
                    </span>
                    <button type="button" className={`${btn} ml-auto`} disabled={busy !== null}
                      aria-label={`Use hook: ${v.text}`}
                      onClick={() => void post('hook-select', { hook: v.text }, `hook-${v.id}`)}>
                      Use this hook
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {variants.length === 0 ? (
          <p className="mt-2 text-sm text-[#454B66]">No template variants for this hook yet.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {variants.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-2 border border-[#C6CCE4] p-2">
                <span className="text-sm text-[#171A2E]">{v.text}</span>
                <span className="border border-[#E8A58F] bg-[#FDECE6] px-1.5 py-0.5 text-[11px] font-medium text-[#B92C14]">
                  Template · {v.templateName}
                </span>
                <button type="button" className={`${btn} ml-auto`} disabled={busy !== null}
                  aria-label={`Use hook template: ${v.text}`}
                  onClick={() => void post('hook-select', { hook: v.text }, `hook-${v.id}`)}>
                  Use this hook
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Critique repair */}
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-semibold text-[#171A2E]">Checks and fixes</h4>
          <button type="button" className={btn} onClick={() => setChecksRunAt(new Date().toLocaleTimeString())}>
            Re-run checks
          </button>
          {checksRunAt && <span className="text-xs text-[#454B66]">Checked at {checksRunAt} from the saved draft. Fixes re-run checks on the server.</span>}
        </div>
        <p className="text-xs text-[#454B66]">Rule failures only — no invented score. A fix button appears only where the repair is mechanical.</p>
        {issues.length === 0 ? (
          <p role="status" className="mt-2 border border-[#E8A58F] bg-[#FDECE6] p-3 text-sm text-[#171A2E]">
            No issues found by these checks. That is not a promise the reel will perform — it still needs your approval.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {issues.map((issue) => (
              <li key={issue.id} className="border border-[#C6CCE4] p-3">
                <p className="text-sm font-medium text-[#171A2E]">{issue.label}</p>
                <p className="text-sm text-[#454B66]">{issue.detail}</p>
                {issue.fix ? (
                  <button type="button" className={`${primaryBtn} mt-2`} disabled={busy !== null}
                    onClick={() => void post('critique-fix', { issueId: issue.id }, `fix-${issue.id}`)}>
                    Fix: {issue.fix.label}
                  </button>
                ) : (
                  <p className="mt-1 text-xs text-[#4E5570]">No automatic fix — edit above or ask for a rework.</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Export presets + QA */}
      <div>
        <h4 className="text-sm font-semibold text-[#171A2E]">Export</h4>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium text-[#2B3049]">
            Frame size
            <select aria-label="Export frame size preset" value={presetId}
              onChange={(e) => setPresetId(e.target.value as ExportPresetId)}
              className="mt-1 block min-h-11 border border-[#8B93B8] bg-[#FFFFFF] px-2 py-1.5 text-sm text-[#171A2E] focus:border-[#B92C14] focus:outline-none focus:ring-2 focus:ring-[#E8A58F]">
              {EXPORT_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label} · {p.width}×{p.height}</option>
              ))}
            </select>
          </label>
          <button type="button" className={primaryBtn} disabled={busy !== null}
            onClick={() => void (async () => {
              const data = await post('render-webm', {
                exportPresetId: presetId,
                // Batch 35: approved seam plan rides the render;
                // absent/unapproved = advisory only, nothing spliced.
                ...(seamApproved && seamPlan
                  ? {
                      seamApply: {
                        approved: true,
                        expectedFingerprint: seamPlan.fingerprint,
                        coverAssetIds: seamCoverIds,
                      },
                    }
                  : {}),
              }, 'render');
              const seamResult = data?.seamRenderApply as
                | { status?: string; applied?: boolean; disclosures?: string[] }
                | null
                | undefined;
              if (seamResult) {
                setSeamMessage(
                  seamResult.applied
                    ? `Seam plan applied at render (${seamResult.status}). ${(seamResult.disclosures ?? []).join(' ')}`
                    : `Seam plan NOT applied (${seamResult.status}) — no seam instructions were spliced. ${(seamResult.disclosures ?? []).join(' ')} Re-plan and re-approve if the scenes changed.`,
                );
                if (!seamResult.applied) setSeamApproved(false);
              }
            })()}>
            {busy === 'render' ? 'Rendering…' : `Render ${preset.width}×${preset.height} MP4`}
          </button>
          {run.serverRenderedWebmUrl && (
            <a className={btn} href={run.serverRenderedWebmUrl} download>
              Download last render
            </a>
          )}
        </div>
        <p className="mt-1 text-xs text-[#454B66]">{preset.note} Rendering does not publish anything.</p>
        <ul aria-label="Export quality checks" className="mt-2 divide-y divide-[#C6CCE4] text-sm">
          {qa.map((check) => (
            <li key={check.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span className="font-medium text-[#171A2E]">{check.label}</span>
              <span className={check.status === 'fail' ? 'font-medium text-[#991B1B]' : check.status === 'warn' ? 'font-medium text-[#B45309]' : 'text-[#454B66]'}>
                {check.status === 'not_measured' ? 'Not measured · ' : `${check.status} · `}{check.measuredValue}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
