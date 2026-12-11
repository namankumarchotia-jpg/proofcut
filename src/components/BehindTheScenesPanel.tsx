import { useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Loader2, RotateCcw, Wrench } from 'lucide-react';
import type { MakeReelJobStatus } from '../lib/apiClient';
import {
  buildTimeline,
  formatElapsed,
  formatProcessCost,
  processLogLines,
  summarizeProcess,
  type ProcessEvent,
} from '../lib/processPanel';

/**
 * Behind the scenes: live backend process for a generation job.
 * Light/indigo, calm density. Shows only real recorded events —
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
      className="border border-[#E5E7EB] bg-white p-4 space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#111827]">
          Behind the scenes{' '}
          <span className="font-normal text-[#6B7280]">· {kindLabel}</span>
        </h3>
        <p className="text-xs text-[#4B5563]" aria-live="polite">
          {status === 'running' && 'Working… '}
          {status === 'done' && 'Draft ready for your approval · '}
          {(status === 'error' || status === 'cancelled') && 'Stopped · '}
          {formatElapsed(job.elapsedMs ?? 0)} · {formatProcessCost(job.costUsd)}
          {job.costCapUsd !== undefined && ` · cap $${job.costCapUsd.toFixed(2)}`}
        </p>
      </div>

      <div
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Generation progress ${progress}%`}
        className="h-2 w-full bg-[#E5E7EB]"
      >
        <div
          className={`h-2 transition-all ${status === 'error' ? 'bg-[#B91C1C]' : 'bg-[#4F46E5]'}`}
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="text-sm text-[#111827]" aria-live="polite">
        {summary.lastNarration ?? job.progressMessage ?? 'Starting…'}
        <span className="text-[#6B7280]"> ({progress}%)</span>
      </p>

      <ol className="space-y-1.5">
        {timeline.map((step) => (
          <li key={step.id} className="flex items-start gap-2 text-sm">
            <span aria-hidden="true" className="mt-0.5 shrink-0">
              {step.state === 'done' && <Check size={16} className="text-[#4F46E5]" />}
              {step.state === 'current' && <Loader2 size={16} className="animate-spin text-[#4F46E5]" />}
              {step.state === 'error' && <AlertTriangle size={16} className="text-[#B91C1C]" />}
              {step.state === 'todo' && <span className="block h-4 w-4 rounded-full border border-[#D1D5DB]" />}
            </span>
            <span className={step.state === 'todo' ? 'text-[#9CA3AF]' : 'text-[#111827]'}>
              <span className={step.state === 'current' ? 'font-semibold' : ''}>{step.label}</span>
              <span className="text-[#6B7280]"> — {step.plain}</span>
              {step.actualLabel && step.state !== 'todo' && (
                <span className="block text-xs text-[#6B7280]">Actual step: {step.actualLabel}</span>
              )}
              <span className="sr-only">
                {step.state === 'done' ? ' (done)' : step.state === 'current' ? ' (in progress)' : step.state === 'error' ? ' (failed here)' : ' (not started)'}
              </span>
            </span>
          </li>
        ))}
      </ol>

      {attempts.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Providers tried</h4>
          <ul className="mt-1 space-y-1 text-sm text-[#374151]">
            {attempts.map((e) => (
              <li key={e.seq}>
                {e.attemptStatus === 'ok' ? '✓' : '✗'} {e.provider}/{e.model}
                {e.fallback && <span className="text-[#4F46E5]"> (fallback that worked)</span>}
                <span className="text-[#6B7280]"> · {e.stageLabel} · {((e.ms ?? 0) / 1000).toFixed(1)}s</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {repairs.length > 0 && (
        <div>
          <h4 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
            <Wrench size={12} aria-hidden="true" /> Fixed along the way ({repairs.length})
          </h4>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[#374151]">
            {repairs.map((e) => (
              <li key={e.seq}>{e.narration}</li>
            ))}
          </ul>
        </div>
      )}

      {(status === 'error' || status === 'cancelled') && (
        <div role="alert" className="border border-[#B91C1C] bg-[#FEF2F2] p-3 text-sm text-[#111827]">
          <p>
            <span className="font-semibold text-[#B91C1C]">What failed:</span>{' '}
            {errorMessage ?? summary.lastNarration ?? 'Generation stopped before a draft was saved.'}
          </p>
          <p className="mt-1 text-[#4B5563]">No draft was saved from this job and nothing was posted.</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 inline-flex min-h-[44px] items-center gap-2 bg-[#4F46E5] px-4 py-2 text-sm font-medium text-white"
            >
              <RotateCcw size={16} aria-hidden="true" /> {retryLabel}
            </button>
          )}
        </div>
      )}

      <div>
        <button
          type="button"
          aria-expanded={logOpen}
          onClick={() => setLogOpen((v) => !v)}
          className="inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-[#4F46E5]"
        >
          <ChevronDown size={16} aria-hidden="true" className={logOpen ? 'rotate-180' : ''} />
          {logOpen ? 'Hide technical log' : 'Show technical log'} ({events.length} events, secrets removed)
        </button>
        {logOpen && (
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words bg-[#F7F7F8] p-3 font-mono text-xs text-[#374151]">
            {processLogLines(events).join('\n') || 'No events recorded yet.'}
          </pre>
        )}
      </div>
      <p className="text-xs text-[#6B7280]">
        Upload-to-Reel and server render run in one request, so they return a completed trace instead of live
        events. Drafts always wait for your approval — auto-publish is off.
      </p>
    </section>
  );
}
