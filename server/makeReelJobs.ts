/**
 * In-memory make-reel jobs. Generation is a multi-stage pipeline that can
 * take minutes; holding one HTTP request open for it is what the AI Studio
 * preview proxy dropped as a bare browser "Failed to fetch" (8 Dec 2026).
 * POST starts a job and returns 202 immediately; the client polls.
 * Jobs are process-local and pruned — a server restart loses them, which
 * the poll endpoint reports as a plain JSON 404, never a dropped socket.
 *
 * PR-B: the poll payload is structured progress, not just running/done —
 * current stage, progress %, elapsed ms and the provider attempts so far —
 * so a 90s generation is observable instead of a spinner (live evidence:
 * 91.7s successful run with no intermediate signal).
 */
export interface MakeReelJobResult {
  statusCode: number;
  body: Record<string, unknown>;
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
  /** Running cost so far (idea #5/#23); free seats keep this near zero. */
  costUsd?: number;
  /** Per-reel cost cap from workspace guardrails, when known. */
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
}) => void;

export interface MakeReelJob {
  id: string;
  creatorId: string;
  status: 'running' | 'done' | 'error';
  /** Latest pipeline stage label reported by the executor, for progress UI. */
  stage?: string;
  createdAt: number;
  finishedAt?: number;
  progress: MakeReelJobProgress;
  providerAttempts: ProviderAttemptSummary[];
  result?: MakeReelJobResult;
}

const MAX_JOBS = 50;
const MAX_ATTEMPTS_KEPT = 50;
const jobs = new Map<string, MakeReelJob>();
let seq = 0;

export function startMakeReelJob(
  creatorId: string,
  execute: (report: MakeReelProgressReporter) => Promise<MakeReelJobResult>
): MakeReelJob {
  seq += 1;
  const job: MakeReelJob = {
    id: `job-${Date.now()}-${seq}`,
    creatorId,
    status: 'running',
    createdAt: Date.now(),
    progress: { stage: 'Queued', progress: 0, updatedAt: Date.now() },
    providerAttempts: [],
  };
  jobs.set(job.id, job);
  // Prune oldest finished jobs so the map cannot grow without bound.
  if (jobs.size > MAX_JOBS) {
    for (const [id, j] of jobs) {
      if (jobs.size <= MAX_JOBS) break;
      if (j.status !== 'running') jobs.delete(id);
    }
  }
  const report: MakeReelProgressReporter = (update) => {
    if (update.stage || update.progress !== undefined || update.message || update.costUsd !== undefined || update.costCapUsd !== undefined) {
      job.progress = {
        stage: update.stage ?? job.progress.stage,
        // Monotonic and clamped: a late stage report must not rewind the UI.
        progress: Math.max(
          job.progress.progress,
          Math.min(100, Math.max(0, Math.round(update.progress ?? job.progress.progress)))
        ),
        message: update.message ?? job.progress.message,
        costUsd: update.costUsd ?? job.progress.costUsd,
        costCapUsd: update.costCapUsd ?? job.progress.costCapUsd,
        updatedAt: Date.now(),
      };
      job.stage = job.progress.stage;
    }
    const attempts = [
      ...(update.providerAttempt ? [update.providerAttempt] : []),
      ...(update.providerAttempts ?? []),
    ];
    if (attempts.length > 0) {
      job.providerAttempts = [...job.providerAttempts, ...attempts].slice(-MAX_ATTEMPTS_KEPT);
    }
  };
  // Never let a job rejection crash the server or hang the poller.
  execute(report)
    .then((result) => {
      job.result = result;
      job.status = result.statusCode >= 200 && result.statusCode < 300 ? 'done' : 'error';
      if (job.status === 'done') {
        job.progress = { stage: 'Done', progress: 100, updatedAt: Date.now() };
      }
    })
    .catch((err) => {
      job.result = {
        statusCode: 500,
        body: {
          error: err instanceof Error ? err.message : 'Reel generation failed unexpectedly.',
          stage: job.progress.stage,
          code: 'JOB_FAILED',
        },
      };
      job.status = 'error';
    })
    .finally(() => {
      job.finishedAt = Date.now();
    });
  return job;
}

export function getMakeReelJob(creatorId: string, jobId: string): MakeReelJob | null {
  const job = jobs.get(jobId);
  if (!job || job.creatorId !== creatorId) return null;
  return job;
}

/**
 * Poll payload: structured progress always; result body merged on finish.
 * Error bodies keep their stage/code/provider — never a bare message.
 */
export function serializeMakeReelJob(
  job: MakeReelJob,
  now: number = Date.now()
): Record<string, unknown> {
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
    lastProvider: [...job.providerAttempts].reverse().find((a) => a.status === 'ok')?.provider,
    costUsd: job.progress.costUsd ?? 0,
    ...(job.progress.costCapUsd !== undefined
      ? {
          costCapUsd: job.progress.costCapUsd,
          costGuardrail:
            (job.progress.costUsd ?? 0) > job.progress.costCapUsd ? 'over_cap' : 'within_cap',
        }
      : {}),
  };
}
