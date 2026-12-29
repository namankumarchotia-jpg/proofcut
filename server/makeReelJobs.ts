/**
 * Make-reel jobs: disk-backed, capped, cancellable, idempotent.
 *
 * Generation is a multi-stage pipeline that can take minutes; holding one
 * HTTP request open for it is what the AI Studio preview proxy dropped as
 * a bare browser "Failed to fetch" (8 Dec 2026). POST starts a job and
 * returns 202 immediately; the client polls structured progress.
 *
 * Round 2 (9 Dec 2026) fixes the Round 1 P1s:
 * - Persistence: when configured with a directory, every job record is
 *   written atomically (same writeJsonAtomic as workspaces). After a
 *   restart, finished jobs still poll with their result, and a job that
 *   was running is reported honestly as interrupted — never resurrected
 *   as "running" and never silently vanished.
 * - Per-creator concurrency cap (default 1): a second concurrent start
 *   throws MakeReelJobBusyError instead of double-spending provider quota
 *   and racing workspace saves.
 * - Cancel: cancelMakeReelJob aborts the executor's AbortSignal and the
 *   job stays 'cancelled' even if the executor later resolves.
 * - Idempotency: same creator + idempotencyKey returns the existing job
 *   without re-running the executor (double-click / retry safe).
 * - Provenance: edit-plan/recipe version + technique ids (W7 taxonomy)
 *   ride on the record for later cost/quality attribution.
 *
 * CALLER WIRING NEEDED (server.ts, coordinator/W4 — not done here):
 *   1. At startup: configureMakeReelJobStore({ dir: <data>/jobs }) once.
 *      Until then the default store is in-memory (tests, ephemeral runs).
 *   2. Pass req idempotency key (header/body) + provenance into
 *      startMakeReelJob(creatorId, execute, { idempotencyKey, provenance }).
 *   3. Catch MakeReelJobBusyError -> HTTP 429 { code, existingJobId }.
 *      (Unwired, it surfaces as the existing 500 JOB_START_FAILED — spend
 *      is still prevented, only the status code is wrong.)
 *   4. Add POST .../make-reel/:jobId/cancel -> cancelMakeReelJob(...).
 *   5. Pipeline should check the AbortSignal between stages; cancel is
 *      cooperative — an in-flight provider call finishes, its result is
 *      discarded, and no run is saved by this layer.
 */
import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import { readJsonWithBackup, writeJsonAtomic } from './store';
import { sanitizeProvenance, type CostProvenance } from './costLedger';
import { JOB_WATCHDOG_MS } from './jobDeadline';
import {
  mapStageToProcessStage,
  narrationForStage,
  providerNarration,
  sanitizeProcessText,
  shapeProcessEvent,
  type ProcessEvent,
} from '../src/lib/processPanel';

export type { ProcessEvent };
export type MakeReelJobKind = 'generation' | 'full-auto' | 'rework';

export type { CostProvenance as JobProvenance };

export interface MakeReelJobResult {
  statusCode: number;
  body: Record<string, unknown>;
  /** True when the persisted copy was summarised (body too large for disk). */
  resultTruncated?: boolean;
}

export interface ProviderAttemptSummary {
  stage: string;
  provider: string;
  model: string;
  status: number | 'ok';
  ms: number;
  detail?: string;
}

export interface MakeReelJobProgress {
  stage: string;
  /** 0–100, monotonic within a job. */
  progress: number;
  message?: string;
  /** Running known cost so far; unknown-cost stages add $0 (see costLedger). */
  costUsd?: number;
  costCapUsd?: number;
  updatedAt: number;
}

export type MakeReelProgressReporter = (update: {
  stage?: string;
  progress?: number;
  message?: string;
  costUsd?: number;
  costCapUsd?: number;
  providerAttempt?: ProviderAttemptSummary;
  providerAttempts?: ProviderAttemptSummary[];
  /** Recorded repairs (e.g. hook repaired) — shown in the process panel. */
  repairs?: string[];
  provenance?: CostProvenance;
}) => void;

export type MakeReelJobStatus = 'running' | 'done' | 'error' | 'cancelled';

export interface MakeReelJob {
  id: string;
  creatorId: string;
  status: MakeReelJobStatus;
  stage?: string;
  createdAt: number;
  finishedAt?: number;
  progress: MakeReelJobProgress;
  providerAttempts: ProviderAttemptSummary[];
  /** Structured behind-the-scenes events (sanitised; see processPanel). */
  events: ProcessEvent[];
  kind: MakeReelJobKind;
  result?: MakeReelJobResult;
  idempotencyKey?: string;
  provenance?: CostProvenance;
  /** True when a forged/corrupt store clock was clamped to server
   * time at creation (batch80) — disclosed, never silently 2999. */
  clockClamped?: boolean;
}

export interface StartMakeReelJobOptions {
  kind?: MakeReelJobKind;
  idempotencyKey?: string;
  provenance?: CostProvenance;
  maxConcurrentPerCreator?: number;
  /** Watchdog: a job still running after this is failed cleanly (JOB_TIMEOUT), never left 'running' forever. */
  maxJobMs?: number;
}

/** Job watchdog ceiling. Batch 12D: single-sourced in jobDeadline.ts —
 * the pipeline budgets every post-script stage against this same
 * deadline (passed to the executor) so stage caps sum inside it. */
export const DEFAULT_MAX_JOB_MS = JOB_WATCHDOG_MS;

/** Batch 12D: deadline context handed to the executor. */
export interface MakeReelJobContext {
  jobStartedAtMs: number;
  /** Watchdog budget for this job (ms). */
  maxJobMs: number;
  /** Absolute watchdog deadline (watchdog always armed; batch 42). */
  jobDeadlineAtMs?: number;
}

export class MakeReelJobBusyError extends Error {
  readonly code = 'JOB_ALREADY_RUNNING';
  readonly statusCode = 429;
  constructor(readonly existingJobId: string, creatorId: string) {
    super(`A reel generation is already running for this workspace (${existingJobId}). Wait for it or cancel it before starting another.`);
    this.name = 'MakeReelJobBusyError';
    void creatorId;
  }
}

const MAX_JOBS_KEPT = 50;
const MAX_ATTEMPTS_KEPT = 50;
const MAX_EVENTS_KEPT = 200;
const MAX_PERSISTED_RESULT_BYTES = 256 * 1024;
const JOB_RETENTION_MS = 7 * 24 * 60 * 60_000;
const SAFE_JOB_ID = /^job-[a-z0-9-]+$/i;

// Batch 42 (batch41 hunt item 2): caps/watchdog/keys/records/costs
// are exact-validated at the owner. A NaN/Infinity/fractional cap
// must never disable concurrency, a 0/NaN/Infinity watchdog must
// never leave a job running forever, idempotency keys are hashed
// (never truncated into collisions) and bind kind, persisted
// records validate on load, costs stay finite, and a null result
// body never finishes done.
const JOB_KINDS: readonly string[] = ['generation', 'full-auto', 'rework'];
const JOB_STATUSES: readonly string[] = ['running', 'done', 'error', 'cancelled'];
const MAX_CONCURRENT_PER_CREATOR = 4;
const MAX_JOB_MS_CEILING = 1_800_000;
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
// Body strings may carry script newlines/tabs; bidi/zero-width never.
const BODY_INVISIBLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const cleanId = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= 120
  && !INVISIBLE.test(v);

/**
 * Batch 80 owner fix (batch79 hunt #3): guarantee/phone creatorId
 * and idempotencyKey were stored verbatim, a year-2999 store clock
 * stamped createdAt 2999, serializeMakeReelJob echoed guarantee/
 * phone stage/message/body/attempt text with unbounded attempts/
 * events, and a getter job record threw. Now: creatorId is a slug
 * and idempotencyKey an id (guarantee/clearance/phone in any digit
 * script or spelled out is rejected with a generic error, never
 * echoed or stored), forged future clocks clamp to server time
 * and disclose via clockClamped/clockNote, serialize bounds
 * attempts/events/body and screens every echoed string, and
 * getter-shaped params fail closed without throwing foreign text.
 */
const CLOCK_SKEW_MS = 5 * 60_000;
const WITHHELD = '[redacted: sensitive detail withheld]';
const DIGIT_BASES80 = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits80 = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES80) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED80 = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s\-_.]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const SPELLED_JOINED80 = /(zero|one|two|three|four|five|six|seven|eight|nine){5,}/i;
const UUID80 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA256_KEY80 = /^sha256:[0-9a-f]{64}$/i;
/** Guarantee/clearance/phone (any script/spelled)/email/credential. */
function sensitiveText80(t: string, strictPhone = false): boolean {
  if (/guarante|guar[a4]nte|clearance|rights[-\s]cleared|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared/i.test(t)
    || SPELLED80.test(t)
    || SPELLED_JOINED80.test(t.replace(/[^a-z]/gi, ''))
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(t)
    || /\b(api[_-]?key|access[_-]?token|auth[_-]?token|secret|password|passwd|credential)\s*[:=]\s*(?!\[redacted\])\S+/i.test(t)
    || /\bbearer\s+(?!\[redacted\])[A-Za-z0-9._\-+/=]{8,}/i.test(t)
    || /\b(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{10,}|gh[pousr]_[A-Za-z0-9]{10,}|xox[baprs]-[A-Za-z0-9-]{10,}|gsk_[A-Za-z0-9]{10,})/.test(t)) {
    return true;
  }
  // UUIDs, sha256 keys, hex digests, ISO dates, valid IPv4 and
  // epoch-ms stamps are ids/timestamps, not phone numbers.
  const scan = foldDigits80(t)
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '0')
    .replace(/sha256:[0-9a-f]{64}/gi, '0')
    .replace(/\b[0-9a-f]{32,}\b/gi, '0')
    .replace(/\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\b/g, '0')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g,
      (m) => m.split('.').every((o) => Number(o) <= 255) ? '0' : m)
    .replace(/\b1[6-9]\d{11}\b/g, '0');
  const phone = (scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
  if (!phone) return false;
  // An ASCII media path/filename carries timestamp digits, not a
  // phone; non-ASCII digit phones in a path still withhold.
  if (!strictPhone && !/\s/.test(t) && /^[\x00-\x7f]+$/.test(t)
    && (t.includes('/')
      || /\.(mp4|mov|mp3|wav|jpg|jpeg|png|webp|json)$/i.test(t))) {
    return false;
  }
  return true;
}
/** Bounded single-line display text, or undefined when sensitive. */
function screenText80(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string' || INVISIBLE.test(v)) return undefined;
  const bounded = v.slice(0, max);
  if (!bounded.trim() || sensitiveText80(bounded)) return undefined;
  return bounded;
}
/** Creator ids are workspace slugs (dead_deeds, creator-a, c1). */
function validCreatorId80(v: unknown): v is string {
  return typeof v === 'string' && v.length >= 1 && v.length <= 120
    && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
    && (UUID80.test(v) || !sensitiveText80(v, true));
}
/** Getter-safe field read: foreign throws become { ok: false }. */
function readField80(obj: unknown, key: string):
  { ok: boolean; value: unknown } {
  try {
    return { ok: true, value: (obj as Record<string, unknown>)[key] };
  } catch {
    return { ok: false, value: undefined };
  }
}

function requireCap(v: unknown, label: string): number {
  if (!Number.isInteger(v) || (v as number) < 1
    || (v as number) > MAX_CONCURRENT_PER_CREATOR) {
    throw new RangeError(
      `${label} must be an integer 1-${MAX_CONCURRENT_PER_CREATOR}; NaN/Infinity/fractional caps never disable the concurrency cap`);
  }
  return v as number;
}
function requireWatchdog(v: unknown, label: string): number {
  if (!Number.isInteger(v) || (v as number) < 1
    || (v as number) > MAX_JOB_MS_CEILING) {
    throw new RangeError(
      `${label} must be a finite integer watchdog 1-${MAX_JOB_MS_CEILING}ms; 0/NaN/Infinity never leaves a job running forever`);
  }
  return v as number;
}
/**
 * Idempotency keys are ids, not free text: slug/UUID shape only,
 * guarantee/phone rejected (generic error, no echo, never stored).
 * Long valid keys hash instead of truncating into collisions.
 */
function normalizeIdempotencyKey(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string' || INVISIBLE.test(v) || v.length > 1024) {
    throw new TypeError('idempotencyKey must be a clean id');
  }
  const trimmed = v.trim();
  if (!trimmed) return undefined;
  if (SHA256_KEY80.test(trimmed)) return trimmed.toLowerCase();
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(trimmed)
    || (!UUID80.test(trimmed) && sensitiveText80(trimmed, true))) {
    throw new TypeError('idempotencyKey must be a clean id');
  }
  if (trimmed.length <= 128) return trimmed;
  return `sha256:${createHash('sha256').update(trimmed).digest('hex')}`;
}
/** Stored form: a short clean id or the sha256 hash of a long one. */
function validStoredIdempotencyKey80(v: unknown): v is string {
  return typeof v === 'string'
    && (SHA256_KEY80.test(v)
      || (v.length <= 128 && /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(v)
        && (UUID80.test(v) || !sensitiveText80(v, true))));
}
function validCost(v: unknown): v is number {
  return fin(v) && v >= 0;
}
/** Normalised attempt copy, or null: screened, bounded, getter-safe. */
function sanitizeAttempt80(v: unknown): ProviderAttemptSummary | null {
  try {
    if (!isRec(v)) return null;
    const stage = screenText80(readField80(v, 'stage').value, 120);
    const providerRaw = readField80(v, 'provider').value;
    const modelRaw = readField80(v, 'model').value;
    const status = readField80(v, 'status').value;
    const ms = readField80(v, 'ms').value;
    if (!stage || typeof providerRaw !== 'string'
      || !/^[A-Za-z0-9][A-Za-z0-9 .#_-]{0,63}$/.test(providerRaw)
      || sensitiveText80(providerRaw, true)
      || typeof modelRaw !== 'string' || modelRaw.length > 160
      || INVISIBLE.test(modelRaw)
      || (modelRaw !== '' && (sensitiveText80(modelRaw, true)
        || !modelRaw.split('/').every(
          (seg) => /^@?[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(seg))))
      || !(status === 'ok'
        || (Number.isInteger(status) && (status as number) >= 0
          && (status as number) <= 599))
      || !fin(ms) || ms < 0) return null;
    const detail = screenText80(readField80(v, 'detail').value, 300);
    return {
      stage, provider: providerRaw, model: modelRaw,
      status: status as number | 'ok',
      ms: Math.min(ms, 86_400_000),
      ...(detail ? { detail } : {}),
    };
  } catch {
    return null;
  }
}
function sanitizeAttempts80(v: unknown): ProviderAttemptSummary[] {
  try {
    if (!Array.isArray(v)) return [];
    return v.slice(-MAX_ATTEMPTS_KEPT)
      .map(sanitizeAttempt80)
      .filter((a): a is ProviderAttemptSummary => a !== null);
  } catch {
    return [];
  }
}
/** Re-shaped event copy: screened text, clamped stamp, getter-safe. */
function sanitizeEvent80(
  v: unknown, capAtMs: number,
): { event: ProcessEvent; clamped: boolean } | null {
  try {
    if (!isRec(v)) return null;
    const atRaw = readField80(v, 'at').value;
    const clamped = fin(atRaw) && atRaw > capAtMs;
    const provider = screenText80(readField80(v, 'provider').value, 60);
    const model = screenText80(readField80(v, 'model').value, 80);
    const event = shapeProcessEvent({
      kind: readField80(v, 'kind').value as ProcessEvent['kind'],
      stageId: readField80(v, 'stageId').value as ProcessEvent['stageId'],
      stageLabel: screenText80(readField80(v, 'stageLabel').value, 120)
        ?? 'stage',
      narration: screenText80(readField80(v, 'narration').value, 240)
        ?? 'Working on your reel.',
      progress: readField80(v, 'progress').value as number,
      costUsd: readField80(v, 'costUsd').value as number,
      ...(provider && !sensitiveText80(provider, true)
        ? { provider } : {}),
      ...(model && !sensitiveText80(model, true) ? { model } : {}),
      attemptStatus: readField80(v, 'attemptStatus').value as number,
      fallback: readField80(v, 'fallback').value as boolean,
      ms: readField80(v, 'ms').value as number,
    }, {
      seq: readField80(v, 'seq').value as number,
      at: clamped ? capAtMs : atRaw as number,
      elapsedMs: readField80(v, 'elapsedMs').value as number,
    });
    return { event, clamped };
  } catch {
    return null;
  }
}
function sanitizeEvents80(
  v: unknown, capAtMs: number,
): { events: ProcessEvent[]; clamped: boolean } {
  try {
    if (!Array.isArray(v)) return { events: [], clamped: false };
    const out: ProcessEvent[] = [];
    let clamped = false;
    for (const raw of v.slice(-MAX_EVENTS_KEPT)) {
      const shaped = sanitizeEvent80(raw, capAtMs);
      if (shaped) {
        out.push(shaped.event);
        clamped = clamped || shaped.clamped;
      }
    }
    return { events: out, clamped };
  } catch {
    return { events: [], clamped: false };
  }
}
const CREDENTIAL_KEY80 = /^(api[_-]?key|access[_-]?token|auth[_-]?token|secret|password|passwd|authorization|cookie|credential)$/i;
/**
 * Deep-screened, bounded copy of a result body: sensitive strings
 * withheld whole, credential keys dropped, getter/circular/deep/
 * huge subtrees fail closed. Legit run structure passes through.
 */
function screenBody80(
  v: unknown, depth = 0,
  budget: { nodes: number } = { nodes: 10_000 },
  seen: WeakSet<object> = new WeakSet(),
): unknown {
  if (budget.nodes-- <= 0 || depth > 16) return WITHHELD;
  if (typeof v === 'string') {
    if (BODY_INVISIBLE.test(v) || sensitiveText80(v.slice(0, 20_000))) {
      return WITHHELD;
    }
    return v.length > 20_000 ? `${v.slice(0, 20_000)}…[truncated]` : v;
  }
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean' || v === null) return v;
  if (Array.isArray(v)) {
    if (seen.has(v)) return WITHHELD;
    seen.add(v);
    try {
      return v.slice(0, 500)
        .map((item) => screenBody80(item, depth + 1, budget, seen));
    } catch {
      return WITHHELD;
    } finally {
      seen.delete(v);
    }
  }
  if (isRec(v)) {
    if (seen.has(v)) return WITHHELD;
    seen.add(v);
    try {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(v).slice(0, 500)) {
        if (key.length > 120 || INVISIBLE.test(key)
          || key === '__proto__' || key === 'constructor'
          || key === 'prototype' || CREDENTIAL_KEY80.test(key)
          || sensitiveText80(key, true)) continue;
        const field = readField80(v, key);
        if (!field.ok || field.value === undefined
          || typeof field.value === 'function'
          || typeof field.value === 'symbol'
          || typeof field.value === 'bigint') continue;
        out[key] = screenBody80(field.value, depth + 1, budget, seen);
      }
      return out;
    } catch {
      return WITHHELD;
    } finally {
      seen.delete(v);
    }
  }
  return WITHHELD;
}
function screenBodyRecord80(v: unknown): Record<string, unknown> {
  const screened = screenBody80(v);
  return isRec(screened) ? screened : {};
}

interface PersistedJob extends MakeReelJob { persistedVersion: 1 }

/**
 * Validate a persisted record before it loads. Returns a normalised
 * job or null (never loaded). Legacy tolerances only: missing kind
 * reads 'generation', missing events reads [], corrupt idempotency
 * key/provenance are dropped/re-sanitised — identity, status,
 * timestamps, progress, attempts and result must be exact.
 */
function validatePersistedJob(
  rec: unknown, file: string, nowMs: number,
): MakeReelJob | null {
  try {
    if (!isRec(rec)) return null;
    if (!cleanId(rec.id) || !SAFE_JOB_ID.test(rec.id)
      || (sensitiveText80(rec.id, true)
        && !/^job-\d{13}-[a-z0-9-]+$/i.test(rec.id))
      || file !== `${rec.id}.json`) return null;
    // Batch80: a guarantee/phone creator never loads (or echoes).
    if (!validCreatorId80(rec.creatorId)) return null;
    if (!JOB_STATUSES.includes(rec.status as string)) return null;
    const kind = rec.kind === undefined ? 'generation' : rec.kind;
    if (!JOB_KINDS.includes(kind as string)) return null;
    if (!fin(rec.createdAt) || rec.createdAt <= 0
      || rec.createdAt > nowMs + CLOCK_SKEW_MS) return null;
    if (rec.finishedAt !== undefined && rec.finishedAt !== null
      && (!fin(rec.finishedAt) || rec.finishedAt < rec.createdAt
        || rec.finishedAt > nowMs + CLOCK_SKEW_MS)) return null;
    if (!isRec(rec.progress) || !cleanId(rec.progress.stage)
      || !fin(rec.progress.progress)
      || rec.progress.progress < 0 || rec.progress.progress > 100
      || !fin(rec.progress.updatedAt) || rec.progress.updatedAt <= 0
      || rec.progress.updatedAt > nowMs + CLOCK_SKEW_MS) return null;
    for (const f of ['costUsd', 'costCapUsd'] as const) {
      if (rec.progress[f] !== undefined && rec.progress[f] !== null
        && !validCost(rec.progress[f])) return null;
    }
    if (!Array.isArray(rec.providerAttempts)) return null;
    if (rec.events !== undefined && !Array.isArray(rec.events)) return null;
    let result: MakeReelJobResult | undefined;
    if (rec.result !== undefined && rec.result !== null) {
      if (!isRec(rec.result) || !Number.isInteger(rec.result.statusCode)
        || (rec.result.statusCode as number) < 100
        || (rec.result.statusCode as number) > 599
        || !isRec(rec.result.body)) return null;
      result = {
        statusCode: rec.result.statusCode as number,
        body: screenBodyRecord80(rec.result.body),
        ...(rec.result.resultTruncated === true
          ? { resultTruncated: true } : {}),
      };
    }
    // A done job without a real result body is forged/corrupt.
    if (rec.status === 'done' && !result) return null;
    const provenance = sanitizeProvenance(
      rec.provenance as CostProvenance | undefined);
    const progressStage = screenText80(rec.progress.stage, 120)
      ?? 'Unknown';
    const message = screenText80(rec.progress.message, 300);
    return {
      id: rec.id,
      creatorId: rec.creatorId,
      status: rec.status as MakeReelJobStatus,
      stage: screenText80(rec.stage, 120) ?? progressStage,
      createdAt: rec.createdAt,
      ...(fin(rec.finishedAt) ? { finishedAt: rec.finishedAt } : {}),
      progress: {
        stage: progressStage,
        progress: rec.progress.progress as number,
        ...(message ? { message } : {}),
        ...(validCost(rec.progress.costUsd)
          ? { costUsd: rec.progress.costUsd } : {}),
        ...(validCost(rec.progress.costCapUsd)
          ? { costCapUsd: rec.progress.costCapUsd } : {}),
        updatedAt: rec.progress.updatedAt as number,
      },
      providerAttempts: sanitizeAttempts80(rec.providerAttempts),
      events: sanitizeEvents80(
        Array.isArray(rec.events) ? rec.events : [],
        nowMs + CLOCK_SKEW_MS).events,
      kind: kind as MakeReelJobKind,
      ...(result ? { result } : {}),
      ...(validStoredIdempotencyKey80(rec.idempotencyKey)
        ? { idempotencyKey: rec.idempotencyKey } : {}),
      ...(provenance ? { provenance } : {}),
      ...(rec.clockClamped === true ? { clockClamped: true } : {}),
    };
  } catch {
    return null;
  }
}

export class MakeReelJobStore {
  private jobs = new Map<string, MakeReelJob>();
  private aborters = new Map<string, AbortController>();
  private seq = 0;
  private readonly dir: string | null;
  private readonly now: () => number;
  private readonly defaultMaxConcurrent: number;

  private readonly defaultMaxJobMs: number;

  constructor(opts: { dir?: string | null; now?: () => number; maxConcurrentPerCreator?: number; maxJobMs?: number } = {}) {
    // Getter-shaped options fail closed with a generic error.
    if (!isRec(opts)) throw new TypeError('MakeReelJobStore options corrupt');
    const dir = readField80(opts, 'dir');
    const now = readField80(opts, 'now');
    const cap = readField80(opts, 'maxConcurrentPerCreator');
    const watchdog = readField80(opts, 'maxJobMs');
    if (!dir.ok || !now.ok || !cap.ok || !watchdog.ok) {
      throw new TypeError('MakeReelJobStore options corrupt');
    }
    if (dir.value !== undefined && dir.value !== null
      && (typeof dir.value !== 'string' || !dir.value.trim())) {
      throw new TypeError('MakeReelJobStore dir must be a non-empty path or null');
    }
    if (now.value !== undefined && typeof now.value !== 'function') {
      throw new TypeError('MakeReelJobStore now must be a function');
    }
    this.dir = (dir.value as string | null | undefined) ?? null;
    this.now = (now.value as (() => number) | undefined) ?? Date.now;
    this.defaultMaxConcurrent = cap.value === undefined
      ? 1 : requireCap(cap.value, 'maxConcurrentPerCreator');
    this.defaultMaxJobMs = watchdog.value === undefined
      ? DEFAULT_MAX_JOB_MS : requireWatchdog(watchdog.value, 'maxJobMs');
    if (this.dir) this.loadFromDisk();
  }

  /**
   * Injected clock reading. Past test clocks are honoured; a
   * corrupt, throwing or future-forged clock (2999) clamps to
   * server time and reports clamped so the job can disclose it.
   */
  private readClock(): { ms: number; clamped: boolean } {
    try {
      const t = this.now();
      if (fin(t) && t > 0 && t <= Date.now() + CLOCK_SKEW_MS) {
        return { ms: t, clamped: false };
      }
    } catch { /* fall through to wall time */ }
    return { ms: Date.now(), clamped: true };
  }
  private nowMs(): number {
    return this.readClock().ms;
  }

  private jobPath(id: string): string {
    return path.join(this.dir as string, `${id}.json`);
  }

  private persist(job: MakeReelJob): void {
    if (!this.dir || !SAFE_JOB_ID.test(job.id)) return;
    try {
      // Defence in depth: a caller-mutated record never persists a
      // sensitive creator/key, future clock or unscreened echo.
      if (!validCreatorId80(job.creatorId) || !fin(job.createdAt)
        || job.createdAt <= 0 || !isRec(job.progress)) return;
      const capMs = Date.now() + CLOCK_SKEW_MS;
      const createdAt = Math.min(job.createdAt, capMs);
      const clockClamped = job.clockClamped === true
        || job.createdAt > capMs
        || (fin(job.finishedAt) && job.finishedAt > capMs);
      let result: MakeReelJobResult | undefined;
      if (isRec(job.result) && Number.isInteger(job.result.statusCode)
        && job.result.statusCode >= 100 && job.result.statusCode <= 599
        && isRec(job.result.body)) {
        result = {
          statusCode: job.result.statusCode,
          body: screenBodyRecord80(job.result.body),
          ...(job.result.resultTruncated === true
            ? { resultTruncated: true } : {}),
        };
      }
      if (result && JSON.stringify(result).length > MAX_PERSISTED_RESULT_BYTES) {
        // Never persist a whole workspace copy per job; keep the honest
        // summary (the run itself is saved in the workspace).
        const b = result.body;
        const run = isRec(b.run) ? b.run : undefined;
        const error = screenText80(b.error, 500);
        const code = screenText80(b.code, 120);
        const stage = screenText80(b.stage, 120);
        const runId = typeof run?.id === 'string'
          && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(run.id)
          && !sensitiveText80(run.id, true) ? run.id : undefined;
        result = {
          statusCode: result.statusCode,
          resultTruncated: true,
          body: {
            ...(error ? { error } : {}),
            ...(code ? { code } : {}),
            ...(stage ? { stage } : {}),
            ...(runId ? { runId } : {}),
            resultTruncated: true,
            note: 'Full result was too large to persist with the job; the run is in the workspace.',
          },
        };
      }
      const progressStage = screenText80(job.progress.stage, 120)
        ?? 'Unknown';
      const message = screenText80(job.progress.message, 300);
      const provenance = sanitizeProvenance(job.provenance);
      const record: PersistedJob = {
        id: job.id,
        creatorId: job.creatorId,
        status: JOB_STATUSES.includes(job.status) ? job.status : 'error',
        stage: screenText80(job.stage, 120) ?? progressStage,
        createdAt,
        ...(fin(job.finishedAt)
          ? { finishedAt: Math.max(createdAt, Math.min(job.finishedAt, capMs)) }
          : {}),
        progress: {
          stage: progressStage,
          progress: fin(job.progress.progress)
            ? Math.min(100, Math.max(0, job.progress.progress)) : 0,
          ...(message ? { message } : {}),
          ...(validCost(job.progress.costUsd)
            ? { costUsd: job.progress.costUsd } : {}),
          ...(validCost(job.progress.costCapUsd)
            ? { costCapUsd: job.progress.costCapUsd } : {}),
          updatedAt: fin(job.progress.updatedAt)
            ? Math.max(createdAt, Math.min(job.progress.updatedAt, capMs))
            : createdAt,
        },
        providerAttempts: sanitizeAttempts80(job.providerAttempts),
        events: sanitizeEvents80(job.events, capMs).events,
        kind: JOB_KINDS.includes(job.kind) ? job.kind : 'generation',
        ...(result ? { result } : {}),
        ...(validStoredIdempotencyKey80(job.idempotencyKey)
          ? { idempotencyKey: job.idempotencyKey } : {}),
        ...(provenance ? { provenance } : {}),
        ...(clockClamped ? { clockClamped: true } : {}),
        persistedVersion: 1,
      };
      writeJsonAtomic(this.jobPath(job.id), record);
    } catch {
      // Persistence failure must not kill generation; poll still works
      // from memory for this process. No foreign error text logged.
      console.error(`Could not persist job ${job.id}`);
    }
  }

  /** Restore records; a job left 'running' by a dead process is interrupted. */
  loadFromDisk(): void {
    if (!this.dir) return;
    let files: string[] = [];
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      files = fs.readdirSync(this.dir).filter((f) => f.endsWith('.json'));
    } catch {
      console.error('Could not read job store directory');
      return;
    }
    const nowMs = this.nowMs();
    const cutoff = nowMs - JOB_RETENTION_MS;
    for (const file of files) {
      try {
        const rec = readJsonWithBackup<PersistedJob>(path.join(this.dir, file));
        const job = validatePersistedJob(rec, file, nowMs);
        if (!job) {
          // Forged/corrupt records never load (traversal id, unknown
          // status/kind, future timestamps, progress 999, string
          // providerAttempts, null result body, corrupt costs).
          console.error('Skipping invalid persisted job record');
          continue;
        }
        if (job.status !== 'running' && (job.finishedAt ?? job.createdAt) < cutoff) {
          fs.rmSync(path.join(this.dir, file), { force: true });
          fs.rmSync(path.join(this.dir, `${file}.bak`), { force: true });
          continue;
        }
        if (job.status === 'running') {
          job.status = 'error';
          job.finishedAt = Math.max(job.createdAt, this.nowMs());
          job.result = {
            statusCode: 500,
            body: {
              error: 'Generation was interrupted by a server restart before it finished. No run was saved from this job — generate again.',
              stage: job.progress?.stage ?? 'Interrupted',
              code: 'JOB_INTERRUPTED_RESTART',
            },
          };
          this.jobs.set(job.id, job as MakeReelJob);
          this.persist(job as MakeReelJob);
        } else {
          this.jobs.set(job.id, job as MakeReelJob);
        }
      } catch {
        console.error('Skipping unreadable job record');
      }
    }
    this.prune();
  }

  private prune(): void {
    if (this.jobs.size <= MAX_JOBS_KEPT) return;
    const finished = [...this.jobs.values()]
      .filter((j) => j.status !== 'running')
      .sort((a, b) => a.createdAt - b.createdAt);
    for (const j of finished) {
      if (this.jobs.size <= MAX_JOBS_KEPT) break;
      this.jobs.delete(j.id);
      if (this.dir) {
        try {
          fs.rmSync(this.jobPath(j.id), { force: true });
          fs.rmSync(`${this.jobPath(j.id)}.bak`, { force: true });
        } catch { /* ignore */ }
      }
    }
  }

  start(
    creatorId: string,
    execute: (
      report: MakeReelProgressReporter,
      signal: AbortSignal,
      context: MakeReelJobContext
    ) => Promise<MakeReelJobResult>,
    opts: StartMakeReelJobOptions = {}
  ): MakeReelJob {
    // Batch80: slug creator only; guarantee/phone rejected with a
    // generic error (no echo), executor never runs, nothing stored.
    if (!validCreatorId80(creatorId)) {
      throw new TypeError('creatorId must be a clean slug id; an empty or sensitive creator bucket must never share jobs/quota');
    }
    if (typeof execute !== 'function') {
      throw new TypeError('make-reel executor must be a function');
    }
    if (!isRec(opts)) {
      throw new TypeError('startMakeReelJob options corrupt');
    }
    const kindField = readField80(opts, 'kind');
    const capField = readField80(opts, 'maxConcurrentPerCreator');
    const watchdogField = readField80(opts, 'maxJobMs');
    const keyField = readField80(opts, 'idempotencyKey');
    const provField = readField80(opts, 'provenance');
    if (!kindField.ok || !capField.ok || !watchdogField.ok
      || !keyField.ok || !provField.ok) {
      throw new TypeError('startMakeReelJob options corrupt');
    }
    const kind = kindField.value === undefined
      ? 'generation' : kindField.value;
    if (!JOB_KINDS.includes(kind as string)) {
      throw new TypeError('job kind unknown — refused');
    }
    const cap = capField.value === undefined
      ? this.defaultMaxConcurrent
      : requireCap(capField.value, 'maxConcurrentPerCreator');
    const maxJobMs = watchdogField.value === undefined
      ? this.defaultMaxJobMs
      : requireWatchdog(watchdogField.value, 'maxJobMs');
    const idempotencyKey = normalizeIdempotencyKey(keyField.value);
    if (idempotencyKey) {
      // Dedupe binds creator + kind + key: a rework reusing a
      // generation key is a different request, never the old job.
      const existing = [...this.jobs.values()].find(
        (j) => j.creatorId === creatorId && j.kind === kind
          && j.idempotencyKey === idempotencyKey
      );
      if (existing) return existing; // dedupe: never re-run, never re-spend
    }
    const running = [...this.jobs.values()].filter((j) => j.creatorId === creatorId && j.status === 'running');
    if (running.length >= cap) throw new MakeReelJobBusyError(running[0].id, creatorId);

    this.seq += 1;
    const clock = this.readClock();
    const provenance = sanitizeProvenance(
      provField.value as CostProvenance | undefined);
    const job: MakeReelJob = {
      id: `job-${clock.ms}-${this.seq}-${Math.random().toString(36).slice(2, 6)}`,
      creatorId,
      status: 'running',
      createdAt: clock.ms,
      progress: { stage: 'Queued', progress: 0, updatedAt: clock.ms },
      providerAttempts: [],
      events: [],
      kind: kind as MakeReelJobKind,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      ...(provenance ? { provenance } : {}),
      ...(clock.clamped ? { clockClamped: true } : {}),
    };
    this.jobs.set(job.id, job);
    const aborter = new AbortController();
    this.aborters.set(job.id, aborter);
    this.persist(job);
    this.prune();

    const pushEvent = (partial: Parameters<typeof shapeProcessEvent>[0]) => {
      const at = this.nowMs();
      job.events = [
        ...job.events,
        shapeProcessEvent(partial, { seq: job.events.length + 1, at, elapsedMs: Math.max(0, at - job.createdAt) }),
      ].slice(-MAX_EVENTS_KEPT);
    };
    pushEvent({
      kind: 'stage', stageId: 'queued', stageLabel: 'Queued',
      narration: narrationForStage('Queued'), progress: 0,
    });

    const report: MakeReelProgressReporter = (update) => {
      try {
        if (job.status !== 'running' || !isRec(update)) return;
        // Corrupt/sensitive/getter fields are ignored, never stored:
        // NaN progress, corrupt costs and guarantee/phone stage,
        // message or attempt text must not reach the record.
        const stage = screenText80(readField80(update, 'stage').value, 120);
        const progressRaw = readField80(update, 'progress').value;
        const progress = fin(progressRaw) ? progressRaw : undefined;
        const message = screenText80(
          readField80(update, 'message').value, 300);
        const costRaw = readField80(update, 'costUsd').value;
        const capRaw = readField80(update, 'costCapUsd').value;
        const costUsd = validCost(costRaw) ? costRaw : undefined;
        const costCapUsd = validCost(capRaw) ? capRaw : undefined;
        if (stage || progress !== undefined || message
          || costUsd !== undefined || costCapUsd !== undefined) {
          job.progress = {
            stage: stage ?? job.progress.stage,
            progress: Math.max(job.progress.progress, Math.min(100, Math.max(0, Math.round(progress ?? job.progress.progress)))),
            message: message ?? job.progress.message,
            costUsd: costUsd ?? job.progress.costUsd,
            costCapUsd: costCapUsd ?? job.progress.costCapUsd,
            updatedAt: Math.max(job.createdAt, this.nowMs()),
          };
          job.stage = job.progress.stage;
        }
        const single = sanitizeAttempt80(
          readField80(update, 'providerAttempt').value);
        const attempts = [
          ...(single ? [single] : []),
          ...sanitizeAttempts80(
            readField80(update, 'providerAttempts').value),
        ].slice(-MAX_ATTEMPTS_KEPT);
        if (attempts.length > 0) job.providerAttempts = [...job.providerAttempts, ...attempts].slice(-MAX_ATTEMPTS_KEPT);
        const prov = sanitizeProvenance(
          readField80(update, 'provenance').value as
            CostProvenance | undefined);
        if (prov) job.provenance = { ...job.provenance, ...prov };
        if (stage) {
          pushEvent({
            kind: 'stage',
            stageId: mapStageToProcessStage(stage),
            stageLabel: stage,
            narration: message
              ? sanitizeProcessText(message) : narrationForStage(stage),
            progress: job.progress.progress,
            ...(job.progress.costUsd !== undefined ? { costUsd: job.progress.costUsd } : {}),
          });
        }
        for (const attempt of attempts) {
          const prior = job.providerAttempts.slice(0, job.providerAttempts.length - attempts.length + attempts.indexOf(attempt));
          const { narration, fallback } = providerNarration(attempt, prior);
          pushEvent({
            kind: 'provider',
            stageId: mapStageToProcessStage(attempt.stage),
            stageLabel: attempt.stage,
            narration,
            provider: attempt.provider,
            model: attempt.model,
            attemptStatus: attempt.status,
            fallback,
            ms: attempt.ms,
          });
        }
        const repairsRaw = readField80(update, 'repairs').value;
        for (const repair of Array.isArray(repairsRaw)
          ? repairsRaw.slice(-50) : []) {
          const clean = screenText80(sanitizeProcessText(repair), 240);
          if (!clean || job.events.some((e) => e.kind === 'repair' && e.narration === clean)) continue;
          pushEvent({
            kind: 'repair',
            stageId: mapStageToProcessStage(job.progress.stage),
            stageLabel: job.progress.stage,
            narration: clean,
          });
        }
        this.persist(job);
      } catch {
        // A corrupt progress update never kills generation.
      }
    };

    let watchdog: NodeJS.Timeout | undefined;
    const finish = (rawResult: MakeReelJobResult) => {
      if (job.status !== 'running') return; // cancelled/timed out: late result discarded
      if (watchdog) clearTimeout(watchdog);
      // A null/corrupt/getter result body never finishes done; a
      // real body is stored as a screened, bounded copy only.
      const statusField = isRec(rawResult)
        ? readField80(rawResult, 'statusCode') : { ok: false, value: undefined };
      const bodyField = isRec(rawResult)
        ? readField80(rawResult, 'body') : { ok: false, value: undefined };
      const truncatedField = isRec(rawResult)
        ? readField80(rawResult, 'resultTruncated')
        : { ok: false, value: undefined };
      const result: MakeReelJobResult = statusField.ok && bodyField.ok
        && Number.isInteger(statusField.value)
        && (statusField.value as number) >= 100
        && (statusField.value as number) <= 599
        && isRec(bodyField.value)
        ? {
            statusCode: statusField.value as number,
            body: screenBodyRecord80(bodyField.value),
            ...(truncatedField.value === true
              ? { resultTruncated: true } : {}),
          }
        : {
            statusCode: 500,
            body: {
              error: 'Generation returned a corrupt result (missing status/body). No draft was saved from this job — generate again.',
              stage: job.progress.stage,
              code: 'JOB_RESULT_INVALID',
            },
          };
      job.result = result;
      job.status = result.statusCode >= 200 && result.statusCode < 300 ? 'done' : 'error';
      const finishedAt = Math.max(job.createdAt, this.nowMs());
      if (job.status === 'done') job.progress = { ...job.progress, stage: 'Done', progress: 100, updatedAt: finishedAt };
      const run = isRec(result.body.run) ? result.body.run : undefined;
      const repairs = run?.generationRepairs;
      if (Array.isArray(repairs)) {
        for (const repair of repairs.slice(-50)) {
          const clean = screenText80(sanitizeProcessText(repair), 240);
          if (clean && clean !== WITHHELD
            && !job.events.some((e) => e.kind === 'repair' && e.narration === clean)) {
            pushEvent({ kind: 'repair', stageId: 'checks', stageLabel: 'Generation repairs', narration: clean });
          }
        }
      }
      const errorText = screenText80(result.body.error, 300);
      pushEvent(
        job.status === 'done'
          ? { kind: 'done', stageId: 'draft', stageLabel: 'Done', narration: narrationForStage('Done'), progress: 100, ...(job.progress.costUsd !== undefined ? { costUsd: job.progress.costUsd } : {}) }
          : { kind: 'error', stageId: mapStageToProcessStage(job.progress.stage), stageLabel: job.progress.stage, narration: sanitizeProcessText(errorText ?? 'Generation failed.'), progress: job.progress.progress }
      );
      job.finishedAt = finishedAt;
      this.aborters.delete(job.id);
      this.persist(job);
      this.prune();
    };

    // Watchdog: a hung executor (provider socket never answering, dead
    // render) must fail cleanly and labelled, not poll as 'running'
    // forever. Cooperative abort first; the late result is discarded
    // by the finish() guard above.
    watchdog = setTimeout(() => {
      if (job.status !== 'running') return;
      aborter.abort();
      finish({
        statusCode: 504,
        body: {
          error: `Generation took longer than ${Math.round(maxJobMs / 1000)}s and was stopped. No draft was saved from this job — generate again.`,
          stage: job.progress.stage,
          code: 'JOB_TIMEOUT',
        },
      });
    }, maxJobMs);
    watchdog.unref?.();

    // Never let a job rejection crash the server or hang the poller.
    Promise.resolve()
      .then(() =>
        execute(report, aborter.signal, {
          jobStartedAtMs: job.createdAt,
          maxJobMs,
          jobDeadlineAtMs: job.createdAt + maxJobMs,
        })
      )
      .then(finish)
      .catch((err) => {
        if (job.status === 'cancelled') return;
        let rawMessage: unknown;
        try {
          rawMessage = err instanceof Error ? err.message : undefined;
        } catch { rawMessage = undefined; }
        finish({
          statusCode: 500,
          body: {
            error: screenText80(rawMessage, 500)
              ?? 'Reel generation failed unexpectedly.',
            stage: job.progress.stage,
            code: 'JOB_FAILED',
          },
        });
      });
    return job;
  }

  get(creatorId: string, jobId: string): MakeReelJob | null {
    if (!validCreatorId80(creatorId) || typeof jobId !== 'string'
      || !SAFE_JOB_ID.test(jobId)) return null;
    const job = this.jobs.get(jobId);
    return job && job.creatorId === creatorId ? job : null;
  }

  /** Cooperative cancel. Returns the job, or null if unknown/other creator. */
  cancel(creatorId: string, jobId: string): MakeReelJob | null {
    const job = this.get(creatorId, jobId);
    if (!job) return null;
    if (job.status !== 'running') return job;
    job.status = 'cancelled';
    job.finishedAt = Math.max(job.createdAt, this.nowMs());
    const cancelStage = screenText80(job.progress?.stage, 120)
      ?? 'Unknown';
    job.result = {
      statusCode: 499,
      body: { error: 'Generation cancelled.', stage: cancelStage, code: 'JOB_CANCELLED' },
    };
    const at = job.finishedAt;
    job.events = [...(Array.isArray(job.events) ? job.events : []), shapeProcessEvent(
      { kind: 'error', stageId: mapStageToProcessStage(cancelStage), stageLabel: cancelStage, narration: 'Generation cancelled. No draft was saved from this job.' },
      { seq: (job.events?.length ?? 0) + 1, at, elapsedMs: Math.max(0, at - job.createdAt) }
    )].slice(-MAX_EVENTS_KEPT);
    this.aborters.get(job.id)?.abort();
    this.aborters.delete(job.id);
    this.persist(job);
    return job;
  }
}

// Default process store: in-memory until the server configures a directory.
let defaultStore = new MakeReelJobStore();

export function configureMakeReelJobStore(opts: { dir: string; maxConcurrentPerCreator?: number; maxJobMs?: number }): MakeReelJobStore {
  defaultStore = new MakeReelJobStore(opts);
  return defaultStore;
}

export function startMakeReelJob(
  creatorId: string,
  execute: (
    report: MakeReelProgressReporter,
    signal: AbortSignal,
    context: MakeReelJobContext
  ) => Promise<MakeReelJobResult>,
  opts: StartMakeReelJobOptions = {}
): MakeReelJob {
  return defaultStore.start(creatorId, execute, opts);
}

export function getMakeReelJob(creatorId: string, jobId: string): MakeReelJob | null {
  return defaultStore.get(creatorId, jobId);
}

export function cancelMakeReelJob(creatorId: string, jobId: string): MakeReelJob | null {
  return defaultStore.cancel(creatorId, jobId);
}

/**
 * Poll payload: structured progress always; result body merged on finish.
 * Error bodies keep their stage/code/provider — never a bare message.
 */
export function serializeMakeReelJob(job: MakeReelJob, now: number = Date.now()): Record<string, unknown> {
  // Null/corrupt/getter records degrade, never throw; corrupt costs
  // read 'unmeasured', never within_cap (batch 42). Batch80: every
  // echoed string is screened, attempts/events/body are bounded,
  // and a forged future clock clamps with disclosure.
  try {
    const j = isRec(job) ? job : {};
    const field = (key: string): unknown => readField80(j, key).value;
    const resultRaw = field('result');
    const bodyRaw = isRec(resultRaw)
      ? readField80(resultRaw, 'body').value : undefined;
    const body = isRec(bodyRaw) ? screenBodyRecord80(bodyRaw) : {};
    // Authoritative poll fields below can never be forged via body.
    for (const reserved of ['jobId', 'status', 'progress',
      'progressMessage', 'elapsedMs', 'providerAttempts',
      'processEvents', 'jobKind', 'lastProvider', 'costUsd',
      'costCapUsd', 'costGuardrail', 'provenance', 'clockClamped',
      'clockNote']) delete body[reserved];
    const progRaw = field('progress');
    const prog = isRec(progRaw) ? progRaw : undefined;
    const progField = (key: string): unknown => prog
      ? readField80(prog, key).value : undefined;
    const statusRaw = field('status');
    const status = JOB_STATUSES.includes(statusRaw as string)
      ? statusRaw as string : 'error';
    const stage = screenText80(body.stage, 120)
      ?? screenText80(progField('stage'), 120) ?? 'Unknown';
    const progressRaw = progField('progress');
    const progress = status === 'done' ? 100
      : fin(progressRaw)
        ? Math.min(100, Math.max(0, progressRaw)) : 0;
    const message = screenText80(progField('message'), 300);
    // Effective clock: past readings honoured, future-forged or
    // corrupt readings clamp to server time (disclosed below).
    const wallMs = Date.now();
    let clockClamped = field('clockClamped') === true;
    let effectiveNow = wallMs;
    if (fin(now) && now > 0 && now <= wallMs + CLOCK_SKEW_MS) {
      effectiveNow = now;
    } else {
      clockClamped = true;
    }
    const createdRaw = field('createdAt');
    const finishedRaw = field('finishedAt');
    const createdAt = fin(createdRaw) && createdRaw > 0
      ? createdRaw : undefined;
    if (createdAt !== undefined
      && createdAt > effectiveNow + CLOCK_SKEW_MS) clockClamped = true;
    let endAt = effectiveNow;
    if (fin(finishedRaw) && finishedRaw > 0) {
      if (finishedRaw > effectiveNow + CLOCK_SKEW_MS) {
        clockClamped = true;
        endAt = effectiveNow;
      } else {
        endAt = finishedRaw;
      }
    }
    const elapsedMs = createdAt === undefined
      || createdAt > effectiveNow + CLOCK_SKEW_MS
      ? 0 : Math.max(0, Math.min(endAt, effectiveNow + CLOCK_SKEW_MS)
        - createdAt);
    const attempts = sanitizeAttempts80(field('providerAttempts'));
    const shapedEvents = sanitizeEvents80(
      field('events'), effectiveNow + CLOCK_SKEW_MS);
    if (shapedEvents.clamped) clockClamped = true;
    const idRaw = field('id');
    const jobId = typeof idRaw === 'string' && SAFE_JOB_ID.test(idRaw)
      && (!sensitiveText80(idRaw, true)
        || /^job-\d{13}-[a-z0-9-]+$/i.test(idRaw))
      ? idRaw : 'unknown';
    const kindRaw = field('kind');
    const costRaw = progField('costUsd');
    const capRaw = progField('costCapUsd');
    const costPresent = costRaw !== undefined && costRaw !== null;
    const capPresent = capRaw !== undefined && capRaw !== null;
    const costOk = !costPresent || validCost(costRaw);
    const capOk = !capPresent || validCost(capRaw);
    const provenance = sanitizeProvenance(
      field('provenance') as CostProvenance | undefined);
    return {
      ...body,
      jobId,
      status,
      stage,
      progress,
      ...(message ? { progressMessage: message } : {}),
      elapsedMs,
      providerAttempts: attempts,
      processEvents: shapedEvents.events,
      jobKind: JOB_KINDS.includes(kindRaw as string)
        ? kindRaw : 'generation',
      lastProvider: [...attempts].reverse()
        .find((a) => a.status === 'ok')?.provider,
      costUsd: validCost(costRaw) ? costRaw : 0,
      ...(provenance ? { provenance } : {}),
      ...(clockClamped ? {
        clockClamped: true,
        clockNote: 'A forged or corrupt job clock was clamped to server time for this payload; elapsed time is measured from the clamped clock.',
      } : {}),
      ...(!costOk || !capOk
        ? {
            ...(capOk && capPresent ? { costCapUsd: capRaw } : {}),
            costGuardrail: 'unmeasured',
          }
        : capPresent
          ? {
              costCapUsd: capRaw,
              costGuardrail: (validCost(costRaw) ? costRaw : 0)
                > (capRaw as number) ? 'over_cap' : 'within_cap',
            }
          : {}),
    };
  } catch {
    // Fail closed: a generic error payload, no foreign text.
    return {
      jobId: 'unknown', status: 'error', stage: 'Unknown',
      progress: 0, elapsedMs: 0, providerAttempts: [],
      processEvents: [], jobKind: 'generation', costUsd: 0,
      error: 'Job record corrupt — detail withheld.',
      code: 'JOB_RECORD_INVALID',
    };
  }
}
