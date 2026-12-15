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
 *
 * Batch 66 (batch65 hunt #2): redactSecrets also covers
 * phone/email/otp-style secrets; shapeProcessEvent validates
 * kind/stage/numbers and strips extra fields instead of
 * spreading garbage; plainProcessSummary never claims a
 * draft is ready without done/draft evidence; every helper
 * is null-safe; format helpers reject NaN/Infinity/negative
 * as unknown; PROCESS_STAGES is deep-frozen.
 *
 * Batch 113 (batch112 hunt #2): redactSecrets belts the
 * owner-fold screen, so screened narration/stageLabel/
 * provider/model text is withheld generic instead of echoing
 * verbatim into shaped persisted events and log lines; every
 * event-reading helper is getter-safe fail-closed.
 */
import {
  ownerClearanceClaimHit, ownerDigitScriptPhoneHit, ownerGuaranteeClaimHit,
  ownerInjectionClaimHit, ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

export type ProcessStageId =
  | 'queued' | 'hook' | 'script' | 'scenes' | 'visuals' | 'captions' | 'checks' | 'draft';

export interface ProcessStageSpec {
  id: ProcessStageId;
  label: string;
  /** One plain line: what happens here, in creator language. */
  plain: string;
}

export const PROCESS_STAGES: readonly ProcessStageSpec[] = Object.freeze(([

  { id: 'queued', label: 'Queued', plain: 'Your request is in line and about to start.' },
  { id: 'hook', label: 'Hook & angle', plain: 'Checking trends and picking the opening angle.' },
  { id: 'script', label: 'Script', plain: 'Writing the hook, scenes and voice lines.' },
  { id: 'scenes', label: 'Scenes & pacing', plain: 'Splitting the script into scenes at the learned pace.' },
  { id: 'visuals', label: 'Visuals', plain: 'Matching visuals and music direction to each scene.' },
  { id: 'captions', label: 'Voice & captions', plain: 'Recording the voice and timing captions to it.' },
  { id: 'checks', label: 'Checks', plain: 'Inspecting the draft and fixing what fails.' },
  { id: 'draft', label: 'Draft ready', plain: 'Saved as a draft for your approval. Nothing posts automatically.' },
] as ProcessStageSpec[]).map((spec) => Object.freeze(spec)));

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
  if (typeof stageLabel !== 'string' || !stageLabel) return null;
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
  if (id && STAGE_NARRATION[id]) return STAGE_NARRATION[id] as string;
  const label = sanitizeProcessText(stageLabel, 80);
  return label ? `Working on: ${label}` : 'Working on your reel.';
}

/**
 * Redact anything that looks like a credential. Applied to every string
 * that enters an event, on the server, before persistence or polling.
 */
export function redactSecrets(text: string): string {
  if (typeof text !== 'string') return '';
  // Batch 113 (batch112 hunt #2): owner-fold category belt —
  // secret/token label+code incl. squashed/leet forms
  // (secret_hunter2, s3cret, tokenabc123), guaranteeing, leet
  // clearance (cl34red), disregard/forget/override injection,
  // spelled phone and digit-script phone in any script are
  // withheld whole as a generic '[redacted]', never echoed
  // verbatim into a shaped persisted event, timeline label,
  // summary or log line. Category reads (not the lumped
  // ownerClaimLabelUnsafe) keep the span redactors below for
  // plain phone/email/otp-style identifiers, whose
  // surrounding narration is preserved. Over-long text is
  // withheld, never scanned unbounded. Bare secret/token noun
  // prose ("secret ingredient", "queue token counter",
  // "cleared the desk") and a clean licence label (CC-BY 4.0,
  // verbatim data, never "cleared") pass through.
  if (text.length > 10_000
    || ownerSecretTokenLabelHit(text) || ownerGuaranteeClaimHit(text)
    || ownerClearanceClaimHit(text) || ownerInjectionClaimHit(text)
    || ownerSpelledPhoneHit(text) || ownerDigitScriptPhoneHit(text)) {
    return '[redacted]';
  }
  return text
    .replace(/[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu, '')
    // Batch 66: email addresses and otp/cvv-style codes.
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[redacted]')
    .replace(/\b(otp|cvv|aadhaar|aadhar|pan card|account number|card number)\b(\s*(?:is|:|=)?\s*)[\d][\d .-]{2,}\d/gi, '$1$2[redacted]')
    .replace(/\b(otp|cvv|password|passwd)\b(\s*[:=]\s*)\S+/gi, '$1$2[redacted]')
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
    .replace(/\b(?=[A-Za-z0-9+/=_-]{32,}\b)(?=.*\d)[A-Za-z0-9+/=_-]{32,}\b/g, '[redacted]')
    // Batch 66: phone-style digit runs (>=9 digits, separators
    // allowed). Dates (8 digits) and dimensions stay readable.
    .replace(/\+?\d[\d .-]{7,}\d/g, (run) =>
      run.replace(/\D/g, '').length >= 9 ? '[redacted]' : run);
}

/** Redact + collapse whitespace + cap length. The only way text enters an event. */
export function sanitizeProcessText(text: unknown, maxLen = 240): string {
  const cap = Number.isFinite(maxLen)
    ? Math.min(2000, Math.max(1, Math.floor(maxLen))) : 240;
  const raw = typeof text === 'string' ? text
    : typeof text === 'number' && Number.isFinite(text) ? String(text) : '';
  const clean = redactSecrets(raw).replace(/\s+/g, ' ').trim();
  return clean.length > cap ? `${clean.slice(0, cap - 1)}…` : clean;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const EVENT_KINDS: readonly ProcessEventKind[] = Object.freeze([
  'stage', 'provider', 'repair', 'cost', 'done', 'error', 'info',
]);
const STAGE_IDS: readonly ProcessStageId[] = Object.freeze(
  PROCESS_STAGES.map((spec) => spec.id),
);
const finiteIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const safeEvents = (events: unknown): ProcessEvent[] =>
  (Array.isArray(events) ? events.slice(0, 1000) : [])
    .filter((e): e is ProcessEvent => isRec(e));

function providerNarrationInner(attempt: ProviderAttemptLike, prior: ProviderAttemptLike[]): { narration: string; fallback: boolean } {
  const a = isRec(attempt) ? attempt : ({} as ProviderAttemptLike);
  const who = sanitizeProcessText(
    `${sanitizeProcessText(a.provider, 40) || 'provider'}/${sanitizeProcessText(a.model, 40) || 'model'}`, 80);
  const secs = finiteIn(a.ms, 0, 86_400_000) ? (a.ms / 1000).toFixed(1) : 'unknown';
  const stage = sanitizeProcessText(a.stage, 40) || 'generation';
  if (a.status === 'ok') {
    const hadFailure = (Array.isArray(prior) ? prior : [])
      .some((x) => isRec(x) && x.status !== 'ok');
    return {
      fallback: hadFailure,
      narration: hadFailure
        ? `${who} finished the ${stage} step in ${secs}s — the fallback worked.`
        : `${who} finished the ${stage} step in ${secs}s.`,
    };
  }
  return {
    fallback: false,
    narration: `${who} could not finish the ${stage} step (${Number.isInteger(a.status) && (a.status as number) >= 100 && (a.status as number) <= 599 ? a.status : 'unknown status'}) — trying the next provider.`,
  };
}

/** Shape one event; seq/at/elapsed are stamped by the caller (job store).
 * Batch 66: fields are validated and extra fields stripped —
 * garbage kind/stage, Infinity progress, NaN cost and phone
 * text never reach the persisted event. */
function shapeProcessEventInner(
  partial: Omit<ProcessEvent, 'seq' | 'at' | 'elapsedMs' | 'narration' | 'stageLabel'> & {
    narration: string;
    stageLabel: string;
  },
  stamp: { seq: number; at: number; elapsedMs: number }
): ProcessEvent {
  const p = isRec(partial) ? partial : ({} as Record<string, unknown>);
  const st = isRec(stamp) ? stamp : ({} as Record<string, unknown>);
  const provider = sanitizeProcessText(p.provider, 60);
  const model = sanitizeProcessText(p.model, 80);
  return {
    seq: Number.isInteger(st.seq) && (st.seq as number) >= 1
      && (st.seq as number) <= 1_000_000 ? (st.seq as number) : 1,
    at: finiteIn(st.at, 0, 4_102_444_800_000) ? st.at : 0,
    elapsedMs: finiteIn(st.elapsedMs, 0, 86_400_000) ? st.elapsedMs : 0,
    kind: EVENT_KINDS.includes(p.kind as ProcessEventKind)
      ? (p.kind as ProcessEventKind) : 'info',
    stageId: STAGE_IDS.includes(p.stageId as ProcessStageId)
      ? (p.stageId as ProcessStageId) : null,
    stageLabel: sanitizeProcessText(p.stageLabel, 120) || 'stage',
    narration: sanitizeProcessText(p.narration, 240) || 'Working on your reel.',
    ...(finiteIn(p.progress, 0, 100) ? { progress: p.progress }
      : typeof p.progress === 'number' && Number.isFinite(p.progress)
        ? { progress: Math.min(100, Math.max(0, p.progress)) } : {}),
    ...(finiteIn(p.costUsd, 0, 10_000) ? { costUsd: p.costUsd } : {}),
    ...(provider ? { provider } : {}),
    ...(model ? { model } : {}),
    ...(p.attemptStatus === 'ok'
      || (Number.isInteger(p.attemptStatus)
        && (p.attemptStatus as number) >= 100
        && (p.attemptStatus as number) <= 599)
      ? { attemptStatus: p.attemptStatus as number | 'ok' } : {}),
    ...(typeof p.fallback === 'boolean' ? { fallback: p.fallback } : {}),
    ...(finiteIn(p.ms, 0, 86_400_000) ? { ms: p.ms } : {}),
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
function buildTimelineInner(
  events: ProcessEvent[],
  status: 'running' | 'done' | 'error' | 'cancelled'
): TimelineStep[] {
  const safeStatus = ['running', 'done', 'error', 'cancelled'].includes(status)
    ? status : 'running';
  const reached = new Map<ProcessStageId, string>();
  let furthest = -1;
  for (const e of safeEvents(events)) {
    if (!STAGE_IDS.includes(e.stageId as ProcessStageId)) continue;
    reached.set(e.stageId as ProcessStageId,
      sanitizeProcessText(e.stageLabel, 120) || (e.stageId as string));
    furthest = Math.max(furthest, PROCESS_STAGES.findIndex((s) => s.id === e.stageId));
  }
  return PROCESS_STAGES.map((spec, idx) => {
    let state: TimelineState = 'todo';
    if (safeStatus === 'done') state = reached.has(spec.id) || idx <= furthest ? 'done' : 'todo';
    else if (idx < furthest) state = 'done';
    else if (idx === furthest) state = safeStatus === 'running' ? 'current' : safeStatus === 'error' ? 'error' : 'done';
    return { ...spec, state, ...(reached.has(spec.id) ? { actualLabel: reached.get(spec.id) } : {}) };
  });
}

export interface ProcessSummary {
  attempts: number;
  fallbacks: number;
  repairs: number;
  lastNarration: string | null;
}

function summarizeProcessInner(events: ProcessEvent[]): ProcessSummary {
  const safe = safeEvents(events);
  const last = safe.length ? sanitizeProcessText(safe[safe.length - 1].narration, 240) : '';
  return {
    attempts: safe.filter((e) => e.kind === 'provider').length,
    fallbacks: safe.filter((e) => e.kind === 'provider' && e.fallback === true).length,
    repairs: safe.filter((e) => e.kind === 'repair').length,
    lastNarration: last || null,
  };
}

/** Sanitised technical log lines for the expandable log (already redacted). */
function processLogLinesInner(events: ProcessEvent[]): string[] {
  return safeEvents(events).map((e) => {
    const elapsed = finiteIn(e.elapsedMs, 0, 86_400_000) ? e.elapsedMs : 0;
    const kind = EVENT_KINDS.includes(e.kind) ? e.kind : 'info';
    const bits = [`[+${(elapsed / 1000).toFixed(1)}s]`, kind,
      sanitizeProcessText(e.stageLabel, 120) || 'stage'];
    const provider = sanitizeProcessText(e.provider, 60);
    const model = sanitizeProcessText(e.model, 80);
    if (provider) bits.push(model ? `${provider}/${model}` : provider);
    if (e.attemptStatus === 'ok'
      || (Number.isInteger(e.attemptStatus) && (e.attemptStatus as number) >= 100
        && (e.attemptStatus as number) <= 599)) bits.push(`status=${e.attemptStatus}`);
    if (finiteIn(e.ms, 0, 86_400_000)) bits.push(`${Math.round(e.ms)}ms`);
    if (finiteIn(e.progress, 0, 100)) bits.push(`${Math.round(e.progress)}%`);
    if (finiteIn(e.costUsd, 0, 10_000)) bits.push(`$${e.costUsd.toFixed(4)}`);
    return sanitizeProcessText(`${bits.join(' · ')} — ${sanitizeProcessText(e.narration, 240)}`, 320);
  });
}

export function formatElapsed(ms: number): string {
  if (!finiteIn(ms, 0, 86_400_000)) return 'elapsed unknown';
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  return `${Math.floor(totalSec / 60)}m ${String(totalSec % 60).padStart(2, '0')}s`;
}

export function formatProcessCost(costUsd: number | undefined): string {
  if (costUsd === undefined || costUsd === null) return 'cost not known yet';
  if (!finiteIn(costUsd, 0, 10_000)) return 'cost unknown — recorded value corrupt';
  return costUsd === 0 ? '$0.0000 so far (free providers)' : `$${costUsd.toFixed(4)} so far`;
}

/**
 * Completed (not live) trace for synchronous steps like upload-reel and
 * server render, which run inside one request and cannot be polled.
 * Labelled as such by callers; steps must be things that really ran.
 */
function buildCompletedTraceInner(
  steps: { stageLabel: string; narration: string }[],
  startedAt: number,
  finishedAt: number
): ProcessEvent[] {
  const safeSteps = (Array.isArray(steps) ? steps.slice(0, 100) : [])
    .filter((step) => isRec(step));
  const started = finiteIn(startedAt, 0, 4_102_444_800_000) ? startedAt : 0;
  const finished = finiteIn(finishedAt, 0, 4_102_444_800_000) ? finishedAt : started;
  return safeSteps.map((step, i) =>
    shapeProcessEvent(
      {
        kind: i === safeSteps.length - 1 ? 'done' : 'stage',
        stageId: mapStageToProcessStage(step.stageLabel),
        stageLabel: step.stageLabel,
        narration: step.narration,
        progress: Math.round(((i + 1) / safeSteps.length) * 100),
      },
      { seq: i + 1, at: finished, elapsedMs: Math.min(86_400_000, Math.max(0, finished - started)) }
    )
  );
}


/**
 * One-sentence plain summary shown ABOVE the technical detail.
 * Built only from recorded events/status — it never claims a stage
 * ran that has no event, and it always states the approval gate.
 */
function plainProcessSummaryInner(
  events: ProcessEvent[],
  status: 'running' | 'done' | 'error' | 'cancelled',
  progress?: number
): string {
  const safe = safeEvents(events);
  const safeStatus = ['running', 'done', 'error', 'cancelled'].includes(status)
    ? status : 'running';
  const summary = summarizeProcess(safe);
  const fallbackNote =
    summary.fallbacks > 0
      ? ` A backup provider finished ${summary.fallbacks === 1 ? 'one step' : `${summary.fallbacks} steps`} after the first choice failed.`
      : '';
  const repairNote =
    summary.repairs > 0
      ? ` ${summary.repairs === 1 ? 'One fix was' : `${summary.repairs} fixes were`} applied along the way.`
      : '';
  if (safeStatus === 'done') {
    // Batch 66: 'done' status alone is not draft evidence.
    const hasDoneEvidence = safe.some(
      (e) => e.kind === 'done' || e.stageId === 'draft');
    return sanitizeProcessText(
      hasDoneEvidence
        ? `Your draft is ready and waiting for your approval — nothing has been posted.${fallbackNote}${repairNote}`
        : `Generation finished, but no draft-ready step was recorded — draft state is unmeasured and nothing has been posted. Check the job before approving anything.${fallbackNote}${repairNote}`,
      320
    );
  }
  if (safeStatus === 'error') {
    const where = [...safe].reverse().find((e) => e.kind === 'error')?.stageLabel;
    return sanitizeProcessText(
      `Generation stopped${where ? ` at the ${sanitizeProcessText(where, 120)} step` : ''} and no draft was saved — you can generate again.${fallbackNote}`,
      320
    );
  }
  if (safeStatus === 'cancelled') {
    return 'Generation was cancelled and no draft was saved from this job.';
  }
  const current = [...safe].reverse().find((e) => STAGE_IDS.includes(e.stageId as ProcessStageId));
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

// Batch 113 (batch112 hunt #2): getter-safe public entries.
// A throwing getter in partial/stamp/event/step input fails
// closed generic — never a throw echoing the corrupt text,
// never a shaped/persisted event carrying it. The existing
// 2999-stamp degradation (at=0), 1000-event bound and ASCII
// phone/email span redaction are unchanged inside.
export function providerNarration(
  attempt: ProviderAttemptLike, prior: ProviderAttemptLike[],
): { narration: string; fallback: boolean } {
  try {
    return providerNarrationInner(attempt, prior);
  } catch {
    return { narration: 'Provider step state unmeasured.', fallback: false };
  }
}

export function shapeProcessEvent(
  partial: Omit<ProcessEvent, 'seq' | 'at' | 'elapsedMs' | 'narration' | 'stageLabel'> & {
    narration: string;
    stageLabel: string;
  },
  stamp: { seq: number; at: number; elapsedMs: number },
): ProcessEvent {
  try {
    return shapeProcessEventInner(partial, stamp);
  } catch {
    return {
      seq: 1, at: 0, elapsedMs: 0, kind: 'info', stageId: null,
      stageLabel: 'stage', narration: 'Working on your reel.',
    };
  }
}

export function buildTimeline(
  events: ProcessEvent[],
  status: 'running' | 'done' | 'error' | 'cancelled',
): TimelineStep[] {
  try {
    return buildTimelineInner(events, status);
  } catch {
    return PROCESS_STAGES.map((spec) => ({ ...spec, state: 'todo' as const }));
  }
}

export function summarizeProcess(events: ProcessEvent[]): ProcessSummary {
  try {
    return summarizeProcessInner(events);
  } catch {
    return { attempts: 0, fallbacks: 0, repairs: 0, lastNarration: null };
  }
}

export function processLogLines(events: ProcessEvent[]): string[] {
  try {
    return processLogLinesInner(events);
  } catch {
    return [];
  }
}

export function buildCompletedTrace(
  steps: { stageLabel: string; narration: string }[],
  startedAt: number,
  finishedAt: number,
): ProcessEvent[] {
  try {
    return buildCompletedTraceInner(steps, startedAt, finishedAt);
  } catch {
    return [];
  }
}

export function plainProcessSummary(
  events: ProcessEvent[],
  status: 'running' | 'done' | 'error' | 'cancelled',
  progress?: number,
): string {
  try {
    return plainProcessSummaryInner(events, status, progress);
  } catch {
    return 'Process state unmeasured. The draft will wait for your approval when it is ready — nothing has been posted.';
  }
}
