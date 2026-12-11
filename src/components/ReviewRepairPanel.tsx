import { useState } from 'react';
import type { ProofCutMode } from '../lib/personalMode';
import { PERSONAL_CARDS, licenceLabel, quickRepairPlan, receiptRows, watchedGate, type LicenceState } from '../lib/v13Review';
import { hookHeuristic, usableSpecialists } from '../lib/specialists';

/**
 * V13 Review & Quick-Repair (Figma 31:169) + Personal cards (31:138).
 * Input → Review/Repair → Receipt → Approve → Export. Receipt shows
 * only recorded values; Agency approve unlocks at watched ≥90%,
 * Personal approval stays optional. Auto-publish off in both modes.
 */
export function ReviewRepairPanel(props: {
  mode: ProofCutMode;
  draftTitle?: string | null;
  hook?: string | null;
  durationSec?: number;
  provider?: string | null;
  costUsd?: number | null;
  repairs?: string[];
  sampleSize?: number | null;
  licence?: LicenceState;
  silenceSec?: number;
  loudnessLufs?: number | null;
  onApproveExport: () => void;
  onRepairAgain: () => void;
}) {
  const [watched, setWatched] = useState(0);
  const duration = props.durationSec ?? 0;
  const gate = watchedGate({ mode: props.mode, watchedSec: watched, durationSec: duration });
  const plan = quickRepairPlan({
    hookWeak: !!props.hook && props.hook.split(/\s+/).length > 9,
    silenceSec: props.silenceSec, loudnessLufs: props.loudnessLufs, licence: props.licence,
  });
  const rows = receiptRows(props);
  const hookScore = props.hook ? hookHeuristic(props.hook, props.draftTitle ?? undefined) : null;
  const specialists = usableSpecialists();
  return (
    <section aria-label="Review and quick repair" className="space-y-4">
      <div>
        <h3 className="text-xl font-bold text-[#171A2E]">Review &amp; Quick-Repair</h3>
        <p className="text-sm text-[#454B66]">Input → Review/Repair → Receipt → Approve → Export · {licenceLabel(props.licence ?? 'unknown')}</p>
      </div>
      {props.mode === 'personal' && (
        <div className="grid gap-3 sm:grid-cols-3">
          {PERSONAL_CARDS.map((c) => (
            <article key={c.title} className="border border-[#C6CCE4] bg-white p-3">
              <h4 className="text-sm font-semibold text-[#171A2E]">{c.title}</h4>
              <p className="text-xs text-[#454B66]">{c.detail}</p>
            </article>
          ))}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="bg-[#17142B] p-4 text-white">
          <p className="font-semibold">Reel preview</p>
          <p className="mt-2 text-sm">{props.draftTitle ?? 'No draft selected yet — create or upload one first.'}</p>
          {props.hook && <p className="mt-1 text-xs opacity-80">Hook: “{props.hook}”</p>}
          <span className="mt-4 inline-block rounded-full bg-[#3D2BC2] px-3 py-1 text-[11px] font-bold">SAFE ZONE ON</span>
          {duration > 0 && (
            <label className="mt-4 block text-xs">
              Watched (seconds)
              <input aria-label="Watched seconds" type="range" min={0} max={duration} step={0.5} value={watched}
                onChange={(e) => setWatched(Number(e.target.value))} className="w-full" />
            </label>
          )}
          <p role="status" className="mt-2 text-xs">{gate.label}</p>
        </div>
        <div className="space-y-4">
          <div className="border-l-4 border-[#B92C14] bg-white p-4">
            <h4 className="font-semibold text-[#171A2E]">Quick repair</h4>
            {plan.length === 0
              ? <p className="text-sm text-[#454B66]">Fix hook · reflow captions · trim silence · loudness to ~−14 LUFS — nothing flagged on this draft yet.</p>
              : <ul className="text-sm text-[#454B66]">{plan.map((p) => <li key={p.id}><strong className="text-[#171A2E]">{p.label}</strong> — {p.detail}</li>)}</ul>}
          </div>
          <div className="border-l-4 border-[#3D2BC2] bg-white p-4">
            <h4 className="font-semibold text-[#171A2E]">Receipt</h4>
            <dl className="text-sm text-[#454B66]">
              {rows.map((r) => (
                <div key={r.label} className="flex flex-wrap justify-between gap-2 py-0.5">
                  <dt className="font-medium text-[#171A2E]">{r.label}</dt><dd className="break-words">{r.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={!gate.ok} onClick={props.onApproveExport}
              className="min-h-11 bg-[#B92C14] px-5 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
              Approve / Export
            </button>
            <button type="button" onClick={props.onRepairAgain}
              className="min-h-11 border border-[#8B93B8] bg-white px-5 py-2 font-semibold text-[#171A2E]">
              Repair again
            </button>
          </div>
          {hookScore && (
            <div className="border-l-4 border-[#FFC24B] bg-white p-4">
              <h4 className="font-semibold text-[#171A2E]">Specialist checks</h4>
              <p className="text-sm text-[#454B66]">{hookScore.label}</p>
              {hookScore.notes.map((n) => <p key={n} className="text-xs text-[#454B66]">• {n}</p>)}
              <p className="mt-2 text-xs text-[#454B66]">
                Specialists: {specialists.filter((s) => s.status === 'integrated').length} integrated · {specialists.filter((s) => s.status === 'planned').length} licence-verified planned (caption QC, beat grid, LUT presets in code)
              </p>
            </div>
          )}
          {!gate.ok && <p className="text-xs text-[#454B66]">Approve unlocks after watching 90% in Agency mode. Auto-publish stays off.</p>}
        </div>
      </div>
    </section>
  );
}
