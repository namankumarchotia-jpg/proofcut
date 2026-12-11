/**
 * Behind-the-scenes process events (v4, 11 Dec 2026).
 *
 * Pure, shared by server (job store shapes events) and client (panel
 * renders them). Honesty rules:
 * - Events only describe work that actually happened (a stage report, a
 *   provider attempt, a recorded repair). Nothing is invented to fill
 *   the timeline; a canonical stage with no event stays "to do".
 * - The actual server stage label is always preserved next to the
 *   plain-language narration, so mapping never hides what ran.
 * - Every string passes redactSecrets(): keys/tokens never reach the
 *   panel, the poll payload, or the persisted job record.
 * - No prompts or private workspace data are ever put in an event.
 */

export type ProcessStageId =
  | 'queued' | 'hook' | 'script' | 'scenes' | 'visuals' | 'captions' | 'checks' | 'draft';

export interface ProcessStageSpec {
  id: ProcessStageId;
  label: string;
  /** One plain line: what happens here, in creator language. */
  plain: string;
}

export const PROCESS_STAGES: ProcessStageSpec[] = [
  { id: 'queued', label: 'Queued', plain: 'Your request is in line and about to start.' },
  { id: 'hook', label: 'Hook & angle', plain: 'Checking trends and picking the opening angle.' },
  { id: 'script', label: 'Script', plain: 'Writing the hook, scenes and voice lines.' },
  { id: 'scenes', label: 'Scenes & pacing', plain: 'Splitting the script into scenes at the learned pace.' },
  { id: 'visuals', label: 'Visuals', plain: 'Matching visuals and music direction to each scene.' },
  { id: 'captions', label: 'Voice & captions', plain: 'Recording the voice and timing captions to it.' },
  { id: 'checks', label: 'Checks', plain: 'Inspecting the draft and fixing what fails.' },
  { id: 'draft', label: 'Draft ready', plain: 'Saved as a draft for your approval. Nothing posts automatically.' },
];

export type ProcessEventKind = 'stage' | 'provider' | 'repair' | 'cost' | 'done' | 'error' | 'info';

export interface ProcessEvent {
  seq: number;
  /** Epoch ms when the server recorded the event. */
  at: number;
  /** Ms since the job started, for the [+12.3s] log prefix. */
  elapsedMs: number;
  kind: ProcessEventKind;
  /** Canonical timeline stage, or null when the actual stage maps to none. */
  stageId: ProcessStageId | null;
  /** Actual server stage label, verbatim (redacted). Never hidden. */
  stageLabel: string;
  /** Plain-language narration for creators. */
  narration: string;
  progress?: number;
  costUsd?: number;
  provider?: string;
  model?: string;
  /** 'ok' or an HTTP-ish status for provider attempts. */
  attemptStatus?: number | 'ok';
  /** True when this provider succeeded after an earlier one failed. */
  fallback?: boolean;
  ms?: number;
}

export interface ProviderAttemptLike {
  stage: string;
  provider: string;
  model: string;
  status: number | 'ok';
  ms: number;
  detail?: string;
}

/** Map an actual pipeline stage label onto the canonical timeline. */
export function mapStageToProcessStage(stageLabel: string): ProcessStageId | null {
  const s = stageLabel.toLowerCase();
  if (s.includes('queued') || s.includes('queue')) return 'queued';
  if (s.includes('market') || s.includes('radar') || s.includes('trend') || s.includes('signal')) return 'hook';
  if (s.includes('orchestrator') || s.includes('council') || s.includes('script')) return 'script';
  if (s.includes('visual') || s.includes('stock') || s.includes('material') || s.includes('music')) return 'visuals';
  if (s.includes('pacing') || s.includes('scene')) return 'scenes';
  if (s.includes('voice') || s.includes('tts') || s.includes('caption') || s.includes('re-time')) return 'captions';
  if (
    s.includes('eyes') || s.includes('inspection') || s.includes('critique') ||
    s.includes('coherence') || s.includes('lint') || s.includes('technical') || s.includes('check')
  ) return 'checks';
  if (s.includes('done') || s.includes('draft') || s.includes('approval')) return 'draft';
  return null; // unknown stage: shown with its real label, not forced onto the timeline
}

const STAGE_NARRATION: Partial<Record<ProcessStageId, string>> = {
  queued: 'Queued — starting in a moment.',
  hook: 'Checking what is working right now to pick the angle and hook direction.',
  script: 'Writing the script: hook first, then scene by scene.',
  scenes: 'Cutting the script into scenes at the learned pace.',
  visuals: 'Matching a visual and music direction to each scene.',
  captions: 'Recording the voice, then timing the captions to the speech.',
  checks: 'Watching and listening back, then fixing anything that fails a check.',
  draft: 'Draft saved for your approval. Nothing posts automatically.',
};

export function narrationForStage(stageLabel: string): string {
  const id = mapStageToProcessStage(stageLabel);
  return (id && STAGE_NARRATION[id]) || `Working on: ${sanitizeProcessText(stageLabel, 80)}`;
}

/**
 * Redact anything that looks like a credential. Applied to every string
 * that enters an event, on the server, before persistence or polling.
 */
export function redactSecrets(text: string): string {
  return text
    // key=value / key: value assignments for credential-ish names
    .replace(/\b(api[_-]?key|access[_-]?token|auth[_-]?token|refresh[_-]?token|secret|password|passwd|credential|private[_-]?key)\b(\s*[:=]\s*)("[^"]*"|'[^']*'|\S+)/gi, '$1$2[redacted]')
    // Authorization headers / bearer tokens
    .replace(/\bBearer\s+[A-Za-z0-9._\-+/=]+/g, 'Bearer [redacted]')
    // Well-known key shapes
    .replace(/\bsk-[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/\bAIza[0-9A-Za-z_-]{10,}/g, '[redacted]')
    .replace(/\bgh[pousr]_[A-Za-z0-9]{10,}/g, '[redacted]')
    .replace(/\bxox[baprs]-[A-Za-z0-9-]{10,}/g, '[redacted]')
    .replace(/\bgsk_[A-Za-z0-9]{10,}/g, '[redacted]')
    // JWTs
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g, '[redacted]')
    // URL query credentials (?key=… &token=…)
    .replace(/([?&](?:key|token|api_key|access_token|signature)=)[^&\s"']+/gi, '$1[redacted]')
    // Long opaque blobs (hex or base64-ish) that are not ordinary words
    .replace(/\b(?=[A-Za-z0-9+/=_-]{32,}\b)(?=.*\d)[A-Za-z0-9+/=_-]{32,}\b/g, '[redacted]');
}

/** Redact + collapse whitespace + cap length. The only way text enters an event. */
export function sanitizeProcessText(text: unknown, maxLen = 240): string {
  const clean = redactSecrets(String(text ?? '')).replace(/\s+/g, ' ').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

export function providerNarration(attempt: ProviderAttemptLike, prior: ProviderAttemptLike[]): { narration: string; fallback: boolean } {
  const who = sanitizeProcessText(`${attempt.provider}/${attempt.model}`, 80);
  const secs = (attempt.ms / 1000).toFixed(1);
  if (attempt.status === 'ok') {
    const hadFailure = prior.some((a) => a.status !== 'ok');
    return {
      fallback: hadFailure,
      narration: hadFailure
        ? `${who} finished the ${sanitizeProcessText(attempt.stage, 40)} step in ${secs}s — the fallback worked.`
        : `${who} finished the ${sanitizeProcessText(attempt.stage, 40)} step in ${secs}s.`,
    };
  }
  return {
    fallback: false,
    narration: `${who} could not finish the ${sanitizeProcessText(attempt.stage, 40)} step (${attempt.status}) — trying the next provider.`,
  };
}

/** Shape one event; seq/at/elapsed are stamped by the caller (job store). */
export function shapeProcessEvent(
  partial: Omit<ProcessEvent, 'seq' | 'at' | 'elapsedMs' | 'narration' | 'stageLabel'> & {
    narration: string;
    stageLabel: string;
  },
  stamp: { seq: number; at: number; elapsedMs: number }
): ProcessEvent {
  return {
    ...partial,
    ...stamp,
    stageLabel: sanitizeProcessText(partial.stageLabel, 120),
    narration: sanitizeProcessText(partial.narration, 240),
    ...(partial.provider ? { provider: sanitizeProcessText(partial.provider, 60) } : {}),
    ...(partial.model ? { model: sanitizeProcessText(partial.model, 80) } : {}),
  };
}

export type TimelineState = 'done' | 'current' | 'todo' | 'error';

export interface TimelineStep extends ProcessStageSpec {
  state: TimelineState;
  /** Actual server label that put us here, when known. */
  actualLabel?: string;
}

/**
 * Timeline from real events only. A stage is 'done' only if a later
 * stage (or job completion) proves we passed it; the furthest stage
 * reached is 'current' while running, 'error' if the job failed there.
 */
export function buildTimeline(
  events: ProcessEvent[],
  status: 'running' | 'done' | 'error' | 'cancelled'
): TimelineStep[] {
  const reached = new Map<ProcessStageId, string>();
  let furthest = -1;
  for (const e of events) {
    if (!e.stageId) continue;
    reached.set(e.stageId, e.stageLabel);
    furthest = Math.max(furthest, PROCESS_STAGES.findIndex((s) => s.id === e.stageId));
  }
  return PROCESS_STAGES.map((spec, idx) => {
    let state: TimelineState = 'todo';
    if (status === 'done') state = reached.has(spec.id) || idx <= furthest ? 'done' : 'todo';
    else if (idx < furthest) state = 'done';
    else if (idx === furthest) state = status === 'running' ? 'current' : status === 'error' ? 'error' : 'done';
    return { ...spec, state, ...(reached.has(spec.id) ? { actualLabel: reached.get(spec.id) } : {}) };
  });
}

export interface ProcessSummary {
  attempts: number;
  fallbacks: number;
  repairs: number;
  lastNarration: string | null;
}

export function summarizeProcess(events: ProcessEvent[]): ProcessSummary {
  return {
    attempts: events.filter((e) => e.kind === 'provider').length,
    fallbacks: events.filter((e) => e.kind === 'provider' && e.fallback).length,
    repairs: events.filter((e) => e.kind === 'repair').length,
    lastNarration: events.length ? events[events.length - 1].narration : null,
  };
}

/** Sanitised technical log lines for the expandable log (already redacted). */
export function processLogLines(events: ProcessEvent[]): string[] {
  return events.map((e) => {
    const bits = [`[+${(e.elapsedMs / 1000).toFixed(1)}s]`, e.kind, e.stageLabel];
    if (e.provider) bits.push(`${e.provider}/${e.model ?? ''}`.replace(/\/$/, ''));
    if (e.attemptStatus !== undefined) bits.push(`status=${e.attemptStatus}`);
    if (e.ms !== undefined) bits.push(`${e.ms}ms`);
    if (e.progress !== undefined) bits.push(`${e.progress}%`);
    if (e.costUsd !== undefined) bits.push(`$${e.costUsd.toFixed(4)}`);
    return sanitizeProcessText(`${bits.join(' · ')} — ${e.narration}`, 320);
  });
}

export function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  return `${Math.floor(totalSec / 60)}m ${String(totalSec % 60).padStart(2, '0')}s`;
}

export function formatProcessCost(costUsd: number | undefined): string {
  if (costUsd === undefined) return 'cost not known yet';
  return costUsd === 0 ? '$0.0000 so far (free providers)' : `$${costUsd.toFixed(4)} so far`;
}

/**
 * Completed (not live) trace for synchronous steps like upload-reel and
 * server render, which run inside one request and cannot be polled.
 * Labelled as such by callers; steps must be things that really ran.
 */
export function buildCompletedTrace(
  steps: { stageLabel: string; narration: string }[],
  startedAt: number,
  finishedAt: number
): ProcessEvent[] {
  return steps.map((step, i) =>
    shapeProcessEvent(
      {
        kind: i === steps.length - 1 ? 'done' : 'stage',
        stageId: mapStageToProcessStage(step.stageLabel),
        stageLabel: step.stageLabel,
        narration: step.narration,
        progress: Math.round(((i + 1) / steps.length) * 100),
      },
      { seq: i + 1, at: finishedAt, elapsedMs: Math.max(0, finishedAt - startedAt) }
    )
  );
}


/**
 * One-sentence plain summary shown ABOVE the technical detail.
 * Built only from recorded events/status — it never claims a stage
 * ran that has no event, and it always states the approval gate.
 */
export function plainProcessSummary(
  events: ProcessEvent[],
  status: 'running' | 'done' | 'error' | 'cancelled',
  progress?: number
): string {
  const summary = summarizeProcess(events);
  const fallbackNote =
    summary.fallbacks > 0
      ? ` A backup provider finished ${summary.fallbacks === 1 ? 'one step' : `${summary.fallbacks} steps`} after the first choice failed.`
      : '';
  const repairNote =
    summary.repairs > 0
      ? ` ${summary.repairs === 1 ? 'One fix was' : `${summary.repairs} fixes were`} applied along the way.`
      : '';
  if (status === 'done') {
    return sanitizeProcessText(
      `Your draft is ready and waiting for your approval — nothing has been posted.${fallbackNote}${repairNote}`,
      320
    );
  }
  if (status === 'error') {
    const where = [...events].reverse().find((e) => e.kind === 'error')?.stageLabel;
    return sanitizeProcessText(
      `Generation stopped${where ? ` at the ${where} step` : ''} and no draft was saved — you can generate again.${fallbackNote}`,
      320
    );
  }
  if (status === 'cancelled') {
    return 'Generation was cancelled and no draft was saved from this job.';
  }
  const current = [...events].reverse().find((e) => e.stageId);
  const stagePlain = current?.stageId
    ? PROCESS_STAGES.find((s) => s.id === current.stageId)?.plain
    : undefined;
  const pct =
    progress !== undefined && Number.isFinite(progress)
      ? ` (${Math.min(100, Math.max(0, Math.round(progress)))}% through)`
      : '';
  return sanitizeProcessText(
    `${stagePlain ?? 'Working on your reel.'}${pct}${fallbackNote} The draft will wait for your approval when it is ready.`,
    320
  );
}
