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
import { readJsonWithBackup, writeJsonAtomic } from './store';
import { sanitizeProvenance, type CostProvenance } from './costLedger';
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
}

export interface StartMakeReelJobOptions {
  kind?: MakeReelJobKind;
  idempotencyKey?: string;
  provenance?: CostProvenance;
  maxConcurrentPerCreator?: number;
  /** Watchdog: a job still running after this is failed cleanly (JOB_TIMEOUT), never left 'running' forever. */
  maxJobMs?: number;
}

/** Generous ceiling over the 180s pipeline deadline + render/queue slack. */
export const DEFAULT_MAX_JOB_MS = 10 * 60_000;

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

interface PersistedJob extends MakeReelJob { persistedVersion: 1 }

export class MakeReelJobStore {
  private jobs = new Map<string, MakeReelJob>();
  private aborters = new Map<string, AbortController>();
  private seq = 0;
  private readonly dir: string | null;
  private readonly now: () => number;
  private readonly defaultMaxConcurrent: number;

  private readonly defaultMaxJobMs: number;

  constructor(opts: { dir?: string | null; now?: () => number; maxConcurrentPerCreator?: number; maxJobMs?: number } = {}) {
    this.dir = opts.dir ?? null;
    this.now = opts.now ?? Date.now;
    this.defaultMaxConcurrent = opts.maxConcurrentPerCreator ?? 1;
    this.defaultMaxJobMs = opts.maxJobMs ?? DEFAULT_MAX_JOB_MS;
    if (this.dir) this.loadFromDisk();
  }

  private jobPath(id: string): string {
    return path.join(this.dir as string, `${id}.json`);
  }

  private persist(job: MakeReelJob): void {
    if (!this.dir || !SAFE_JOB_ID.test(job.id)) return;
    try {
      let result = job.result;
      if (result && JSON.stringify(result).length > MAX_PERSISTED_RESULT_BYTES) {
        // Never persist a whole workspace copy per job; keep the honest
        // summary (the run itself is saved in the workspace).
        const b = result.body;
        const run = b.run as { id?: unknown } | undefined;
        result = {
          statusCode: result.statusCode,
          resultTruncated: true,
          body: {
            ...(typeof b.error === 'string' ? { error: b.error } : {}),
            ...(typeof b.code === 'string' ? { code: b.code } : {}),
            ...(typeof b.stage === 'string' ? { stage: b.stage } : {}),
            ...(run && typeof run.id === 'string' ? { runId: run.id } : {}),
            resultTruncated: true,
            note: 'Full result was too large to persist with the job; the run is in the workspace.',
          },
        };
      }
      const record: PersistedJob = { ...job, result, persistedVersion: 1 };
      writeJsonAtomic(this.jobPath(job.id), record);
    } catch (err) {
      // Persistence failure must not kill generation; poll still works
      // from memory for this process.
      console.error(`Could not persist job ${job.id}:`, err);
    }
  }

  /** Restore records; a job left 'running' by a dead process is interrupted. */
  loadFromDisk(): void {
    if (!this.dir) return;
    let files: string[] = [];
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      files = fs.readdirSync(this.dir).filter((f) => f.endsWith('.json'));
    } catch (err) {
      console.error('Could not read job store directory:', err);
      return;
    }
    const cutoff = this.now() - JOB_RETENTION_MS;
    for (const file of files) {
      try {
        const rec = readJsonWithBackup<PersistedJob>(path.join(this.dir, file));
        if (!rec || typeof rec.id !== 'string' || typeof rec.creatorId !== 'string') continue;
        if (rec.status !== 'running' && (rec.finishedAt ?? rec.createdAt) < cutoff) {
          fs.rmSync(path.join(this.dir, file), { force: true });
          fs.rmSync(path.join(this.dir, `${file}.bak`), { force: true });
          continue;
        }
        const { persistedVersion: _v, ...job } = rec;
        if (!Array.isArray(job.events)) job.events = [];
        if (!job.kind) job.kind = 'generation';
        if (job.status === 'running') {
          job.status = 'error';
          job.finishedAt = this.now();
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
      } catch (err) {
        console.error(`Skipping unreadable job record ${file}:`, err);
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
    execute: (report: MakeReelProgressReporter, signal: AbortSignal) => Promise<MakeReelJobResult>,
    opts: StartMakeReelJobOptions = {}
  ): MakeReelJob {
    const idempotencyKey = opts.idempotencyKey?.trim().slice(0, 128) || undefined;
    if (idempotencyKey) {
      const existing = [...this.jobs.values()].find(
        (j) => j.creatorId === creatorId && j.idempotencyKey === idempotencyKey
      );
      if (existing) return existing; // dedupe: never re-run, never re-spend
    }
    const cap = opts.maxConcurrentPerCreator ?? this.defaultMaxConcurrent;
    const running = [...this.jobs.values()].filter((j) => j.creatorId === creatorId && j.status === 'running');
    if (running.length >= cap) throw new MakeReelJobBusyError(running[0].id, creatorId);

    this.seq += 1;
    const job: MakeReelJob = {
      id: `job-${this.now()}-${this.seq}-${Math.random().toString(36).slice(2, 6)}`,
      creatorId,
      status: 'running',
      createdAt: this.now(),
      progress: { stage: 'Queued', progress: 0, updatedAt: this.now() },
      providerAttempts: [],
      events: [],
      kind: opts.kind ?? 'generation',
      ...(idempotencyKey ? { idempotencyKey } : {}),
      ...(sanitizeProvenance(opts.provenance) ? { provenance: sanitizeProvenance(opts.provenance) } : {}),
    };
    this.jobs.set(job.id, job);
    const aborter = new AbortController();
    this.aborters.set(job.id, aborter);
    this.persist(job);
    this.prune();

    const pushEvent = (partial: Parameters<typeof shapeProcessEvent>[0]) => {
      const at = this.now();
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
      if (job.status !== 'running') return;
      if (update.stage || update.progress !== undefined || update.message || update.costUsd !== undefined || update.costCapUsd !== undefined) {
        job.progress = {
          stage: update.stage ?? job.progress.stage,
          progress: Math.max(job.progress.progress, Math.min(100, Math.max(0, Math.round(update.progress ?? job.progress.progress)))),
          message: update.message ?? job.progress.message,
          costUsd: update.costUsd ?? job.progress.costUsd,
          costCapUsd: update.costCapUsd ?? job.progress.costCapUsd,
          updatedAt: this.now(),
        };
        job.stage = job.progress.stage;
      }
      const attempts = [...(update.providerAttempt ? [update.providerAttempt] : []), ...(update.providerAttempts ?? [])];
      if (attempts.length > 0) job.providerAttempts = [...job.providerAttempts, ...attempts].slice(-MAX_ATTEMPTS_KEPT);
      const prov = sanitizeProvenance(update.provenance);
      if (prov) job.provenance = { ...job.provenance, ...prov };
      if (update.stage) {
        pushEvent({
          kind: 'stage',
          stageId: mapStageToProcessStage(update.stage),
          stageLabel: update.stage,
          narration: update.message ? sanitizeProcessText(update.message) : narrationForStage(update.stage),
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
      for (const repair of update.repairs ?? []) {
        const clean = sanitizeProcessText(repair);
        if (!clean || job.events.some((e) => e.kind === 'repair' && e.narration === clean)) continue;
        pushEvent({
          kind: 'repair',
          stageId: mapStageToProcessStage(job.progress.stage),
          stageLabel: job.progress.stage,
          narration: clean,
        });
      }
      this.persist(job);
    };

    let watchdog: NodeJS.Timeout | undefined;
    const finish = (result: MakeReelJobResult) => {
      if (job.status !== 'running') return; // cancelled/timed out: late result discarded
      if (watchdog) clearTimeout(watchdog);
      job.result = result;
      job.status = result.statusCode >= 200 && result.statusCode < 300 ? 'done' : 'error';
      if (job.status === 'done') job.progress = { ...job.progress, stage: 'Done', progress: 100, updatedAt: this.now() };
      const repairs = (result.body.run as { generationRepairs?: unknown } | undefined)?.generationRepairs;
      if (Array.isArray(repairs)) {
        for (const repair of repairs) {
          const clean = sanitizeProcessText(repair);
          if (clean && !job.events.some((e) => e.kind === 'repair' && e.narration === clean)) {
            pushEvent({ kind: 'repair', stageId: 'checks', stageLabel: 'Generation repairs', narration: clean });
          }
        }
      }
      pushEvent(
        job.status === 'done'
          ? { kind: 'done', stageId: 'draft', stageLabel: 'Done', narration: narrationForStage('Done'), progress: 100, ...(job.progress.costUsd !== undefined ? { costUsd: job.progress.costUsd } : {}) }
          : { kind: 'error', stageId: mapStageToProcessStage(job.progress.stage), stageLabel: job.progress.stage, narration: sanitizeProcessText(typeof result.body.error === 'string' ? result.body.error : 'Generation failed.'), progress: job.progress.progress }
      );
      job.finishedAt = this.now();
      this.aborters.delete(job.id);
      this.persist(job);
      this.prune();
    };

    // Watchdog: a hung executor (provider socket never answering, dead
    // render) must fail cleanly and labelled, not poll as 'running'
    // forever. Cooperative abort first; the late result is discarded
    // by the finish() guard above.
    const maxJobMs = opts.maxJobMs ?? this.defaultMaxJobMs;
    if (Number.isFinite(maxJobMs) && maxJobMs > 0) {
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
    }

    // Never let a job rejection crash the server or hang the poller.
    Promise.resolve()
      .then(() => execute(report, aborter.signal))
      .then(finish)
      .catch((err) => {
        if (job.status === 'cancelled') return;
        finish({
          statusCode: 500,
          body: {
            error: err instanceof Error ? err.message : 'Reel generation failed unexpectedly.',
            stage: job.progress.stage,
            code: 'JOB_FAILED',
          },
        });
      });
    return job;
  }

  get(creatorId: string, jobId: string): MakeReelJob | null {
    const job = this.jobs.get(jobId);
    return job && job.creatorId === creatorId ? job : null;
  }

  /** Cooperative cancel. Returns the job, or null if unknown/other creator. */
  cancel(creatorId: string, jobId: string): MakeReelJob | null {
    const job = this.get(creatorId, jobId);
    if (!job) return null;
    if (job.status !== 'running') return job;
    job.status = 'cancelled';
    job.finishedAt = this.now();
    job.result = {
      statusCode: 499,
      body: { error: 'Generation cancelled.', stage: job.progress.stage, code: 'JOB_CANCELLED' },
    };
    const at = this.now();
    job.events = [...(job.events ?? []), shapeProcessEvent(
      { kind: 'error', stageId: mapStageToProcessStage(job.progress.stage), stageLabel: job.progress.stage, narration: 'Generation cancelled. No draft was saved from this job.' },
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

export function configureMakeReelJobStore(opts: { dir: string; maxConcurrentPerCreator?: number }): MakeReelJobStore {
  defaultStore = new MakeReelJobStore(opts);
  return defaultStore;
}

export function startMakeReelJob(
  creatorId: string,
  execute: (report: MakeReelProgressReporter, signal: AbortSignal) => Promise<MakeReelJobResult>,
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
  const body = job.result?.body ?? {};
  return {
    ...body,
    jobId: job.id,
    status: job.status,
    stage: typeof body.stage === 'string' ? body.stage : job.progress.stage,
    progress: job.status === 'done' ? 100 : job.progress.progress,
    ...(job.progress.message ? { progressMessage: job.progress.message } : {}),
    elapsedMs: (job.finishedAt ?? now) - job.createdAt,
    providerAttempts: job.providerAttempts,
    processEvents: job.events ?? [],
    jobKind: job.kind ?? 'generation',
    lastProvider: [...job.providerAttempts].reverse().find((a) => a.status === 'ok')?.provider,
    costUsd: job.progress.costUsd ?? 0,
    ...(job.provenance ? { provenance: job.provenance } : {}),
    ...(job.progress.costCapUsd !== undefined
      ? {
          costCapUsd: job.progress.costCapUsd,
          costGuardrail: (job.progress.costUsd ?? 0) > job.progress.costCapUsd ? 'over_cap' : 'within_cap',
        }
      : {}),
  };
}
