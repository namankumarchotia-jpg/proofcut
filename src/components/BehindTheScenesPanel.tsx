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
      className="border border-[#8A7F70] bg-[#FFFEFA] p-4 space-y-3"
    >
      <SlateStrip fields={[['Process', kindLabel], ['State', status], ['Gate', 'Approval after draft']]} />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#1A1611]">
          Behind the scenes{' '}
          <span className="font-normal text-[#655C50]">· {kindLabel}</span>
        </h3>
        <p className="text-xs text-[#5C554B]" aria-live="polite">
          {status === 'running' && 'Working… '}
          {status === 'done' && 'Draft ready for your approval · '}
          {(status === 'error' || status === 'cancelled') && 'Stopped · '}
          {formatElapsed(job.elapsedMs ?? 0)} · {formatProcessCost(job.costUsd)}
          {job.costCapUsd !== undefined && ` · cap $${job.costCapUsd.toFixed(2)}`}
        </p>
      </div>

      <ScissorsProcessVisual
        stage={timeline.find((s) => s.state === 'current' || s.state === 'error')?.id ?? (status === 'done' ? 'draft' : null)}
        status={status}
      />
      <div
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Generation progress ${progress}%`}
        className="tick-ruler h-3 w-full bg-[#F7ECD9]"
      >
        <div
          className={`h-2 transition-all ${status === 'error' ? 'bg-[#991B1B]' : 'bg-[#B92C14]'}`}
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="text-sm text-[#1A1611]" aria-live="polite">
        {summary.lastNarration ?? job.progressMessage ?? 'Starting…'}
        <span className="text-[#655C50]"> ({progress}%)</span>
      </p>

      <ol className="space-y-1.5">
        {timeline.map((step) => (
          <li key={step.id} className="flex items-start gap-2 text-sm">
            <span aria-hidden="true" className="mt-0.5 shrink-0">
              {step.state === 'done' && <Check size={16} className="text-[#0E6647]" />}
              {step.state === 'current' && <Loader2 size={16} className="animate-spin text-[#B92C14]" />}
              {step.state === 'error' && <AlertTriangle size={16} className="text-[#991B1B]" />}
              {step.state === 'todo' && <span className="block h-4 w-4 rounded-full border border-[#A99B84]" />}
            </span>
            <span className={step.state === 'todo' ? 'text-[#776B5C]' : 'text-[#1A1611]'}>
              <span className={step.state === 'current' ? 'font-semibold' : ''}>{step.label}</span>
              <span className="text-[#655C50]"> — {step.plain}</span>
              {step.actualLabel && step.state !== 'todo' && (
                <span className="block text-xs text-[#655C50]">Actual step: {step.actualLabel}</span>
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
          <h4 className="text-xs font-semibold uppercase tracking-wide text-[#655C50]">Providers tried</h4>
          <ul className="mt-1 space-y-1 text-sm text-[#40382E]">
            {attempts.map((e) => (
              <li key={e.seq}>
                {e.attemptStatus === 'ok' ? '✓' : '✗'} {e.provider}/{e.model}
                {e.fallback && <span className="text-[#B92C14]"> (fallback that worked)</span>}
                <span className="text-[#655C50]"> · {e.stageLabel} · {((e.ms ?? 0) / 1000).toFixed(1)}s</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {repairs.length > 0 && (
        <div>
          <h4 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#655C50]">
            <Wrench size={12} aria-hidden="true" /> Fixed along the way ({repairs.length})
          </h4>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[#40382E]">
            {repairs.map((e) => (
              <li key={e.seq}>{e.narration}</li>
            ))}
          </ul>
        </div>
      )}

      {(status === 'error' || status === 'cancelled') && (
        <div role="alert" className="border border-[#991B1B] bg-[#FDECEA] p-3 text-sm text-[#1A1611]">
          <p>
            <span className="font-semibold text-[#991B1B]">What failed:</span>{' '}
            {errorMessage ?? summary.lastNarration ?? 'Generation stopped before a draft was saved.'}
          </p>
          <p className="mt-1 text-[#5C554B]">No draft was saved from this job and nothing was posted.</p>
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

      <div>
        <button
          type="button"
          aria-expanded={logOpen}
          onClick={() => setLogOpen((v) => !v)}
          className="inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-[#B92C14]"
        >
          <ChevronDown size={16} aria-hidden="true" className={logOpen ? 'rotate-180' : ''} />
          {logOpen ? 'Hide technical log' : 'Show technical log'} ({events.length} events, secrets removed)
        </button>
        {logOpen && (
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words bg-[#FFF6E9] p-3 font-mono text-xs text-[#40382E]">
            {processLogLines(events).join('\n') || 'No events recorded yet.'}
          </pre>
        )}
      </div>
      <p className="text-xs text-[#655C50]">
        Upload-to-Reel and server render run in one request, so they return a completed trace instead of live
        events. Drafts always wait for your approval — auto-publish is off.
      </p>
    </section>
  );
}
