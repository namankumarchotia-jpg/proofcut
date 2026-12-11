import { useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Loader2, RotateCcw, Wrench } from 'lucide-react';
import type { MakeReelJobStatus } from '../lib/apiClient';
import {
  buildTimeline,
  formatElapsed,
  formatProcessCost,
  plainProcessSummary,
  processLogLines,
  summarizeProcess,
  type ProcessEvent,
} from '../lib/processPanel';
import { SlateStrip } from './ProofSlate';
import { ScissorsProcessVisual } from './ScissorsProcessVisual';

/**
 * Behind the scenes: live backend process for a generation job.
 * Proof Slate spec grid. Shows only real recorded events —
 * provider attempts, fallbacks, repairs, elapsed, cost so far —
 * with the sanitised technical log behind a disclosure.
 */
export function BehindTheScenesPanel({
  job,
  errorMessage,
  onRetry,
  retryLabel = 'Generate again',
}: {
  job: MakeReelJobStatus | null;
  errorMessage?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  const [logOpen, setLogOpen] = useState(false);
  if (!job) return null;
  const events: ProcessEvent[] = job.processEvents ?? [];
  const status = errorMessage && job.status === 'running' ? 'error' : job.status;
  const timeline = buildTimeline(events, status);
  const summary = summarizeProcess(events);
  const progress = status === 'done' ? 100 : Math.min(100, Math.max(0, job.progress ?? 0));
  const kindLabel = job.jobKind === 'full-auto' ? 'Full Auto' : job.jobKind === 'rework' ? 'Rework' : 'Generation';
  const repairs = events.filter((e) => e.kind === 'repair');
  const attempts = events.filter((e) => e.kind === 'provider');

  return (
    <section
      aria-label="Behind the scenes: generation process"
      className="pc-glass pc-neon-process p-4 space-y-3"
    >
      <SlateStrip fields={[['Process', kindLabel], ['State', status], ['Gate', 'Approval after draft']]} />
      {/* Plain summary first; technical detail below it. */}
      <p className="text-sm font-medium text-[#171A2E]" aria-live="polite">
        {plainProcessSummary(events, status, progress)}
      </p>
      {/* Familiar tool layout: step graph | live preview | run details */}
      <div className="grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)_270px]">
        {/* Left: stage checklist / step graph (GitHub Actions style) */}
        <nav aria-label="Generation stages" className="border border-[#C6CCE4] bg-[#E7EAF6] p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4E5570]">Stages</h3>
          <ol className="relative mt-2 space-y-1">
            {timeline.map((step, i) => (
              <li
                key={step.id}
                aria-current={step.state === 'current' ? 'step' : undefined}
                className={`relative flex items-start gap-2 px-2 py-1.5 text-sm ${
                  step.state === 'current' ? 'bg-[#FDECE6] font-semibold text-[#171A2E]' : step.state === 'todo' ? 'text-[#565E7D]' : 'text-[#171A2E]'
                }`}
              >
                {i < timeline.length - 1 && (
                  <span aria-hidden="true" className="absolute left-[15px] top-7 h-[calc(100%-14px)] w-px bg-[#D8CBB6]" />
                )}
                <span aria-hidden="true" className="relative z-10 mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#E7EAF6]">
                  {step.state === 'done' && <Check size={15} className="text-[#0E6647]" />}
                  {step.state === 'current' && <Loader2 size={15} className="animate-spin text-[#B92C14]" />}
                  {step.state === 'error' && <AlertTriangle size={15} className="text-[#991B1B]" />}
                  {step.state === 'todo' && <span className="block h-3 w-3 rounded-full border-2 border-[#8B93B8]" />}
                </span>
                <span>
                  {step.label}
                  {step.actualLabel && step.state !== 'todo' && (
                    <span className="block text-[11px] font-normal text-[#4E5570]">{step.actualLabel}</span>
                  )}
                  <span className="sr-only">
                    {step.state === 'done' ? ' (done)' : step.state === 'current' ? ' (in progress)' : step.state === 'error' ? ' (failed here)' : ' (queued)'}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </nav>

        {/* Centre: live preview — scissors signature + artefacts appearing */}
        <div className="pc-stage-bg min-w-0 border border-[#14100D] p-4 pl-8 text-[#E7EAF6]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">
              Behind the scenes <span className="font-normal text-[#D8CBB6]">· {kindLabel}</span>
            </h3>
            <span className="font-mono text-xs text-[#FFC24B]" aria-live="polite">
              {status === 'running' ? '● LIVE' : status === 'done' ? '✓ DRAFT READY' : '■ STOPPED'}
            </span>
          </div>
          <div className="mt-2 rounded-sm bg-[#E7EAF6] p-3 text-[#171A2E]">
            <ScissorsProcessVisual
              stage={timeline.find((s) => s.state === 'current' || s.state === 'error')?.id ?? (status === 'done' ? 'draft' : null)}
              status={status}
            />
          </div>
          <div
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Generation progress ${progress}%`}
            className="tick-ruler mt-3 h-3 w-full bg-[#2A211A]"
          >
            <div
              className={`h-2 transition-all ${status === 'error' ? 'bg-[#FF5A3C]' : 'bg-[#FFC24B]'}`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-2 text-sm" aria-live="polite">
            {summary.lastNarration ?? job.progressMessage ?? 'Starting…'}
            <span className="text-[#D8CBB6]"> ({progress}%)</span>
          </p>
        </div>

        {/* Right: run details — elapsed/cost, providers, repairs, log */}
        <aside aria-label="Run details" className="space-y-3 border border-[#C6CCE4] bg-[#E7EAF6] p-3">
          <div className="grid grid-cols-3 gap-2 text-center lg:grid-cols-1 lg:text-left">
            <div><p className="text-[11px] uppercase tracking-wide text-[#4E5570]">Elapsed</p><p className="font-mono text-sm font-semibold">{formatElapsed(job.elapsedMs ?? 0)}</p></div>
            <div><p className="text-[11px] uppercase tracking-wide text-[#4E5570]">Cost so far</p><p className="font-mono text-sm font-semibold">{formatProcessCost(job.costUsd)}</p></div>
            <div><p className="text-[11px] uppercase tracking-wide text-[#4E5570]">Progress</p><p className="font-mono text-sm font-semibold">{progress}%{job.costCapUsd !== undefined && <span className="font-normal text-[#4E5570]"> · cap ${job.costCapUsd.toFixed(2)}</span>}</p></div>
          </div>

          {attempts.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[#4E5570]">Providers tried</h4>
              <ul className="mt-1 space-y-1 text-[13px] text-[#2B3049]">
                {attempts.map((e) => (
                  <li key={e.seq} className="border border-[#C6CCE4] bg-[#FFFFFF] px-2 py-1">
                    <span className={e.attemptStatus === 'ok' ? 'text-[#0E6647]' : 'text-[#991B1B]'}>{e.attemptStatus === 'ok' ? '✓' : '✗'}</span>{' '}
                    <span className="font-mono">{e.provider}/{e.model}</span>
                    {e.fallback && <span className="text-[#B92C14]"> fallback that worked</span>}
                    <span className="block text-[11px] text-[#4E5570]">{e.stageLabel} · {((e.ms ?? 0) / 1000).toFixed(1)}s</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {repairs.length > 0 && (
            <div>
              <h4 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#4E5570]">
                <Wrench size={12} aria-hidden="true" /> Fixed along the way ({repairs.length})
              </h4>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] text-[#2B3049]">
                {repairs.map((e) => (
                  <li key={e.seq}>{e.narration}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <button
              type="button"
              aria-expanded={logOpen}
              onClick={() => setLogOpen((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-[#B92C14]"
            >
              <ChevronDown size={16} aria-hidden="true" className={logOpen ? 'rotate-180' : ''} />
              {logOpen ? 'Hide log' : 'Show log'} ({events.length} events, secrets removed)
            </button>
            {logOpen && (
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words bg-[#14100D] p-3 font-mono text-[11px] leading-relaxed text-[#DDE2F2]">
                {processLogLines(events).join('\n') || 'No events recorded yet.'}
              </pre>
            )}
          </div>
        </aside>
      </div>

      {(status === 'error' || status === 'cancelled') && (
        <div role="alert" className="border border-[#991B1B] bg-[#FDECEA] p-3 text-sm text-[#171A2E]">
          <p>
            <span className="font-semibold text-[#991B1B]">What failed:</span>{' '}
            {errorMessage ?? summary.lastNarration ?? 'Generation stopped before a draft was saved.'}
          </p>
          <p className="mt-1 text-[#454B66]">No draft was saved from this job and nothing was posted.</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 inline-flex min-h-[44px] items-center gap-2 bg-[#B92C14] px-4 py-2 text-sm font-medium text-white"
            >
              <RotateCcw size={16} aria-hidden="true" /> {retryLabel}
            </button>
          )}
        </div>
      )}
      <p className="text-xs text-[#4E5570]">
        Upload-to-Reel and server render run in one request, so they return a completed trace instead of live
        events. Drafts always wait for your approval — auto-publish is off.
      </p>
    </section>
  );
}
