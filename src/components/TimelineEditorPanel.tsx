import { useMemo, useState } from 'react';
import type { CreatorWorkspace, ReelRun } from '../types/studio';
import {
  EXPORT_PRESETS, MAX_CAPTION_CHARS, MAX_SCENE_SEC, MIN_SCENE_SEC, captionWindowSec, critiqueIssues,
  exportPreset, exportQa, hookVariants, sceneStartsSec, totalDurationSec,
  type ExportPresetId, type TimelineOp,
} from '../lib/timelineEditor';
import { PacingTicks, SlateStrip } from './ProofSlate';

const btn = 'inline-flex min-h-11 items-center border border-[#A99B84] bg-[#FFFEFA] px-3 py-1.5 text-sm font-medium text-[#1A1611] hover:border-[#B92C14] disabled:cursor-not-allowed disabled:opacity-50';
const primaryBtn = 'inline-flex min-h-11 items-center border border-[#B92C14] bg-[#B92C14] px-4 py-1.5 text-sm font-semibold text-[#FFFEFA] hover:bg-[#8F210E] disabled:cursor-not-allowed disabled:opacity-50';
const input = 'min-h-11 w-24 border border-[#A99B84] bg-[#FFFEFA] px-2 py-1.5 text-sm text-[#1A1611] focus:border-[#B92C14] focus:outline-none focus:ring-2 focus:ring-[#E8A58F]';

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
  const [presetId, setPresetId] = useState<ExportPresetId>(
    (run.lastExport?.presetId as ExportPresetId) || 'vertical_9_16',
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

  const starts = useMemo(() => sceneStartsSec(run.scenes), [run.scenes]);
  const total = totalDurationSec(run.scenes);
  const issues = useMemo(() => critiqueIssues(run), [run]);
  const variants = useMemo(
    () => hookVariants({ hook: run.hook, title: run.title }),
    [run.hook, run.title],
  );
  const preset = exportPreset(presetId);
  const qa = exportQa({
    preset,
    measuredWidth: run.lastExport?.presetId === presetId ? run.lastExport.width : null,
    measuredHeight: run.lastExport?.presetId === presetId ? run.lastExport.height : null,
    measuredDurationSec: run.lastExport?.presetId === presetId ? run.lastExport.durationSec : null,
    sceneTotalSec: total,
    sceneCount: run.scenes.length,
    measuredLufs: run.lastExport?.presetId === presetId ? run.lastExport.measuredLufs : null,
    measuredTruePeakDb: run.lastExport?.presetId === presetId ? run.lastExport.measuredTruePeakDb : null,
    hasAudio: run.lastExport?.presetId === presetId ? run.lastExport.hasAudio : null,
    sizeBytes: run.lastExport?.presetId === presetId ? run.lastExport.sizeBytes : null,
  });

  async function post(path: string, body: unknown, label: string) {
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
  }

  const timeline = (op: TimelineOp, label: string) => post('timeline-edit', { op }, label);
  const field = (key: string, fallback: string) => drafts[key] ?? fallback;
  const setField = (key: string, value: string) => setDrafts((d) => ({ ...d, [key]: value }));
  const num = (key: string, fallback: number) => {
    const v = Number(drafts[key]);
    return drafts[key] !== undefined && Number.isFinite(v) ? v : fallback;
  };

  return (
    <section aria-label="Timeline editor, hook variants, fixes and export" className="space-y-6 border border-[#E8DCC8] bg-[#FFFEFA] p-4">
      <SlateStrip fields={[['Editor', 'Timeline'], ['Scenes', String(run.scenes.length)], ['Gate', 'Re-approval after edits']]} />
      <div>
        <h3 className="text-base font-semibold text-[#1A1611]">Edit this draft</h3>
        <p className="text-sm text-[#5C554B]">
          Trim, split and reorder scenes, time the captions, try a hook template, fix flagged
          issues and export. Every save keeps the previous version, re-runs the checks, and
          sends an approved draft back for approval. Nothing publishes.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border border-[#991B1B] bg-[#FDECEA] p-3 text-sm text-[#1A1611]">
          <span><span className="font-semibold text-[#991B1B]">Could not save:</span> {error} Your draft is unchanged.</span>
          {lastAction && (
            <button type="button" className={btn} disabled={busy !== null} onClick={() => void lastAction()}>
              Retry
            </button>
          )}
        </div>
      )}
      {notice && <p role="status" className="border border-[#E8A58F] bg-[#FDECE6] p-3 text-sm text-[#1A1611]">{notice}</p>}

      {/* Timeline */}
      <div>
        <h4 className="text-sm font-semibold text-[#1A1611]">
          Timeline · {run.scenes.length} scenes · {total}s total
        </h4>
        <p className="text-xs text-[#5C554B]">Scene length {MIN_SCENE_SEC}s–{MAX_SCENE_SEC}s. Times below are seconds from the start.</p>
        <PacingTicks secondsPerShot={run.scenes.length ? total / run.scenes.length : 0} targetSeconds={total || 30} label={`Cut ruler: ${run.scenes.length} scenes over ${total} seconds`} />
        {/* Calm Studio dark stage: timeline strip, width = scene length */}
        <div aria-hidden="true" className="mt-2 flex gap-1 overflow-hidden bg-[#14100D] p-2">
          {run.scenes.map((scene, i) => (
            <div key={i} style={{ flexGrow: Math.max(0.4, scene.durationSec) }}
              className="min-w-8 border border-[#7C6CFF] bg-[#151923] px-1 py-2 text-center">
              <span className="block truncate text-[11px] font-semibold text-[#FFFEFA]">{i + 1}</span>
              <span className="block text-[11px] tabular-nums text-[#C9CEDA]">{scene.durationSec}s</span>
            </div>
          ))}
        </div>
        {busy !== null && (
          <p role="status" aria-busy="true" className="mt-2 text-sm text-[#5C554B]">
            {busy === 'render' ? 'Rendering the export — measuring the file when it finishes…' : 'Saving your edit and re-running the checks…'}
          </p>
        )}
        {run.scenes.length === 0 && (
          <p role="status" className="mt-2 border border-dashed border-[#A99B84] bg-[#FFF6E9] p-4 text-sm text-[#5C554B]">
            This draft has no scenes yet, so there is nothing to edit or export. Generate or rework the draft first — nothing publishes automatically.
          </p>
        )}
        <ol className="mt-2 divide-y divide-[#E8DCC8]">
          {run.scenes.map((scene, i) => {
            const win = captionWindowSec(scene);
            return (
              <li key={`${run.id}-${i}-${run.versions.length}`} className="space-y-2 py-3">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-sm font-semibold text-[#1A1611]">Scene {i + 1}</span>
                  <span className="text-xs tabular-nums text-[#5C554B]">{starts[i]}s–{Math.round((starts[i] + scene.durationSec) * 100) / 100}s</span>
                  <span className="text-sm text-[#40382E]">{scene.onScreenCaption || '(no caption)'}</span>
                  {scene.voiceStale && <span className="text-xs font-medium text-[#B45309]">Voice line changed after audio was made</span>}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-xs font-medium text-[#40382E]">
                    Length (s)
                    <input aria-label={`Scene ${i + 1} length in seconds`} type="number" step="0.1" min={MIN_SCENE_SEC} max={MAX_SCENE_SEC}
                      className={`${input} ml-1`} value={field(`dur-${i}`, String(scene.durationSec))}
                      onChange={(e) => setField(`dur-${i}`, e.target.value)} />
                  </label>
                  <button type="button" className={btn} disabled={busy !== null}
                    onClick={() => void timeline({ type: 'trim', sceneIndex: i, durationSec: num(`dur-${i}`, scene.durationSec) }, `trim-${i}`)}>
                    Trim
                  </button>
                  <label className="text-xs font-medium text-[#40382E]">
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
                  <label className="text-xs font-medium text-[#40382E]">
                    Caption starts at (s into scene)
                    <input aria-label={`Scene ${i + 1} caption start offset`} type="number" step="0.1" min="0"
                      className={`${input} ml-1`} value={field(`coff-${i}`, String(win.offsetSec))}
                      onChange={(e) => setField(`coff-${i}`, e.target.value)} />
                  </label>
                  <label className="text-xs font-medium text-[#40382E]">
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
                  {!win.explicit && <span className="text-xs text-[#655C50]">Caption currently shows for the whole scene.</span>}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-64 flex-1 text-xs font-medium text-[#40382E]">
                    Caption text
                    <input aria-label={`Scene ${i + 1} caption text`} type="text" maxLength={MAX_CAPTION_CHARS}
                      className="mt-1 min-h-11 w-full border border-[#A99B84] bg-[#FFFEFA] px-2 py-1.5 text-sm text-[#1A1611] focus:border-[#B92C14] focus:outline-none focus:ring-2 focus:ring-[#E8A58F]"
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

      {/* Hook variants */}
      <div>
        <h4 className="text-sm font-semibold text-[#1A1611]">Hook variants</h4>
        <p className="text-xs text-[#5C554B]">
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
          {hookBusy && <span role="status" className="text-xs text-[#5C554B]">Waiting for the provider — templates below still work.</span>}
        </div>
        {hookError && (
          <p role="alert" className="mt-2 border border-[#991B1B] bg-[#FDECEA] p-2 text-sm text-[#1A1611]">
            <span className="font-semibold text-[#991B1B]">Could not get provider hooks:</span> {hookError} Template options below are unchanged.
          </p>
        )}
        {hookResult && (
          <div className="mt-2" aria-label="Provider hook options">
            <p role="status" className="text-xs text-[#5C554B]">{hookResult.note}</p>
            {hookResult.variants.length === 0 ? (
              <p className="mt-1 text-sm text-[#5C554B]">No options returned — try again, or use a template below.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {hookResult.variants.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-2 border border-[#E8DCC8] p-2">
                    <span className="text-sm text-[#1A1611]">{v.text}</span>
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
          <p className="mt-2 text-sm text-[#5C554B]">No template variants for this hook yet.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {variants.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-2 border border-[#E8DCC8] p-2">
                <span className="text-sm text-[#1A1611]">{v.text}</span>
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
          <h4 className="text-sm font-semibold text-[#1A1611]">Checks and fixes</h4>
          <button type="button" className={btn} onClick={() => setChecksRunAt(new Date().toLocaleTimeString())}>
            Re-run checks
          </button>
          {checksRunAt && <span className="text-xs text-[#5C554B]">Checked at {checksRunAt} from the saved draft. Fixes re-run checks on the server.</span>}
        </div>
        <p className="text-xs text-[#5C554B]">Rule failures only — no invented score. A fix button appears only where the repair is mechanical.</p>
        {issues.length === 0 ? (
          <p role="status" className="mt-2 border border-[#E8A58F] bg-[#FDECE6] p-3 text-sm text-[#1A1611]">
            No issues found by these checks. That is not a promise the reel will perform — it still needs your approval.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {issues.map((issue) => (
              <li key={issue.id} className="border border-[#E8DCC8] p-3">
                <p className="text-sm font-medium text-[#1A1611]">{issue.label}</p>
                <p className="text-sm text-[#5C554B]">{issue.detail}</p>
                {issue.fix ? (
                  <button type="button" className={`${primaryBtn} mt-2`} disabled={busy !== null}
                    onClick={() => void post('critique-fix', { issueId: issue.id }, `fix-${issue.id}`)}>
                    Fix: {issue.fix.label}
                  </button>
                ) : (
                  <p className="mt-1 text-xs text-[#655C50]">No automatic fix — edit above or ask for a rework.</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Export presets + QA */}
      <div>
        <h4 className="text-sm font-semibold text-[#1A1611]">Export</h4>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium text-[#40382E]">
            Frame size
            <select aria-label="Export frame size preset" value={presetId}
              onChange={(e) => setPresetId(e.target.value as ExportPresetId)}
              className="mt-1 block min-h-11 border border-[#A99B84] bg-[#FFFEFA] px-2 py-1.5 text-sm text-[#1A1611] focus:border-[#B92C14] focus:outline-none focus:ring-2 focus:ring-[#E8A58F]">
              {EXPORT_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label} · {p.width}×{p.height}</option>
              ))}
            </select>
          </label>
          <button type="button" className={primaryBtn} disabled={busy !== null}
            onClick={() => void post('render-webm', { exportPresetId: presetId }, 'render')}>
            {busy === 'render' ? 'Rendering…' : `Render ${preset.width}×${preset.height} MP4`}
          </button>
          {run.serverRenderedWebmUrl && (
            <a className={btn} href={run.serverRenderedWebmUrl} download>
              Download last render
            </a>
          )}
        </div>
        <p className="mt-1 text-xs text-[#5C554B]">{preset.note} Rendering does not publish anything.</p>
        <ul aria-label="Export quality checks" className="mt-2 divide-y divide-[#E8DCC8] text-sm">
          {qa.map((check) => (
            <li key={check.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span className="font-medium text-[#1A1611]">{check.label}</span>
              <span className={check.status === 'fail' ? 'font-medium text-[#991B1B]' : check.status === 'warn' ? 'font-medium text-[#B45309]' : 'text-[#5C554B]'}>
                {check.status === 'not_measured' ? 'Not measured · ' : `${check.status} · `}{check.measuredValue}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
