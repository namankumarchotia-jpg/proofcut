/**
 * In-memory make-reel jobs. Generation is a multi-stage pipeline that can
 * take minutes; holding one HTTP request open for it is what the AI Studio
 * preview proxy dropped as a bare browser "Failed to fetch" (8 Dec 2026).
 * POST starts a job and returns 202 immediately; the client polls.
 * Jobs are process-local and pruned — a server restart loses them, which
 * the poll endpoint reports as a plain JSON 404, never a dropped socket.
 */
export interface MakeReelJobResult {
  statusCode: number;
  body: Record<string, unknown>;
}

export interface MakeReelJob {
  id: string;
  creatorId: string;
  status: 'running' | 'done' | 'error';
  /** Latest pipeline stage label reported by the executor, for progress UI. */
  stage?: string;
  createdAt: number;
  finishedAt?: number;
  result?: MakeReelJobResult;
}

const MAX_JOBS = 50;
const jobs = new Map<string, MakeReelJob>();
let seq = 0;

export function startMakeReelJob(
  creatorId: string,
  execute: (reportStage: (stage: string) => void) => Promise<MakeReelJobResult>
): MakeReelJob {
  seq += 1;
  const job: MakeReelJob = {
    id: `job-${Date.now()}-${seq}`,
    creatorId,
    status: 'running',
    createdAt: Date.now(),
  };
  jobs.set(job.id, job);
  // Prune oldest finished jobs so the map cannot grow without bound.
  if (jobs.size > MAX_JOBS) {
    for (const [id, j] of jobs) {
      if (jobs.size <= MAX_JOBS) break;
      if (j.status !== 'running') jobs.delete(id);
    }
  }
  // Never let a job rejection crash the server or hang the poller.
  execute((stage) => { job.stage = stage; })
    .then((result) => {
      job.result = result;
      job.status = result.statusCode >= 200 && result.statusCode < 300 ? 'done' : 'error';
    })
    .catch((err) => {
      job.result = {
        statusCode: 500,
        body: {
          error: err instanceof Error ? err.message : 'Reel generation failed unexpectedly.',
          stage: 'Make Reel Job',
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
