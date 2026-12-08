export interface ProviderAttemptSummary {
  stage: string;
  provider: string;
  model: string;
  status: number | 'ok';
  ms: number;
  detail?: string;
}

export interface MakeReelJobStatus {
  jobId: string;
  status: 'running' | 'done' | 'error';
  stage?: string;
  progress?: number;
  progressMessage?: string;
  elapsedMs?: number;
  providerAttempts?: ProviderAttemptSummary[];
  lastProvider?: string;
  costUsd?: number;
  costCapUsd?: number;
  costGuardrail?: 'within_cap' | 'over_cap';
}

export interface ApiErrorPayload {
  error?: string;
  stage?: string;
  model?: string;
  provider?: string;
  providerAttempts?: ProviderAttemptSummary[];
  plainMessage?: string;
  nextStep?: string;
  chainDetail?: string[];
  statusCode?: number;
  code?: string;
  retryAfterSec?: number;
  detail?: string;
}

export class ApiRequestError extends Error {
  status: number;
  stage?: string;
  model?: string;
  provider?: string;
  providerAttempts?: ProviderAttemptSummary[];
  plainMessage?: string;
  nextStep?: string;
  chainDetail?: string[];
  code?: string;
  retryAfterSec?: number;
  detail?: string;

  constructor(params: {
    message: string;
    status: number;
    stage?: string;
    model?: string;
    provider?: string;
    providerAttempts?: ProviderAttemptSummary[];
    plainMessage?: string;
    nextStep?: string;
    chainDetail?: string[];
    code?: string;
    retryAfterSec?: number;
    detail?: string;
  }) {
    super(params.message);
    this.name = 'ApiRequestError';
    this.status = params.status;
    this.stage = params.stage;
    this.model = params.model;
    this.provider = params.provider;
    this.providerAttempts = params.providerAttempts;
    this.plainMessage = params.plainMessage;
    this.nextStep = params.nextStep;
    this.chainDetail = params.chainDetail;
    this.code = params.code;
    this.retryAfterSec = params.retryAfterSec;
    this.detail = params.detail;
  }
}

export function parseApiResponseBody<T>(rawText: string, status: number): {
  okJson: boolean;
  data?: T;
  errorPayload?: ApiErrorPayload;
} {
  if (!rawText.trim()) {
    return {
      okJson: false,
      errorPayload: {
        error: `Server returned an empty response (HTTP ${status}).`,
        statusCode: status,
      },
    };
  }
  try {
    const parsed = JSON.parse(rawText) as T & ApiErrorPayload;
    return { okJson: true, data: parsed, errorPayload: parsed };
  } catch {
    const snippet = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
    return {
      okJson: false,
      errorPayload: {
        error:
          status === 504 || status === 502
            ? `Preview gateway timed out or dropped the connection (HTTP ${status}). Check server stage logs and retry.`
            : `Non-JSON server response (HTTP ${status}): ${snippet || 'Unreadable body'}`,
        statusCode: status,
      },
    };
  }
}

export function formatApiErrorForUi(err: unknown): string {
  if (err instanceof ApiRequestError) {
    const parts: string[] = [];
    if (err.stage) parts.push(`Stage: ${err.stage}`);
    if (err.code) parts.push(`Code: ${err.code}`);
    if (err.status > 0) parts.push(`HTTP ${err.status}`);
    if (err.provider) parts.push(`Provider: ${err.provider}`);
    if (err.model) parts.push(`Model: ${err.model}`);
    const prefix = parts.length > 0 ? `[${parts.join(' · ')}] ` : '';
    const detailSuffix =
      err.detail && err.detail !== err.message ? ` — ${err.detail}` : '';
    const retrySuffix =
      typeof err.retryAfterSec === 'number' && err.retryAfterSec > 0
        ? err.retryAfterSec >= 120
          ? ` (Retry after ~${Math.floor(err.retryAfterSec / 3600)}h ${Math.ceil(
              (err.retryAfterSec % 3600) / 60
            )}m)`
          : ` (Retry after ~${err.retryAfterSec}s)`
        : '';
    const headline = err.plainMessage ?? err.message;
    const next = err.nextStep ? ` Next: ${err.nextStep}` : '';
    return `${prefix}${headline}${detailSuffix}${retrySuffix}${next}`;
  }
  if (err instanceof Error) return err.message;
  return 'Request failed unexpectedly.';
}

export async function apiFetchJson<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 30_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(url, {
      method: options.method ?? 'GET',
      headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const rawText = await resp.text();
    const parsed = parseApiResponseBody<T>(rawText, resp.status);

    if (!resp.ok) {
      const payload = parsed.errorPayload ?? {};
      throw new ApiRequestError({
        message: payload.error || `Request failed with HTTP ${resp.status}.`,
        status: payload.statusCode ?? resp.status,
        stage: payload.stage,
        model: payload.model,
        provider: payload.provider,
        providerAttempts: payload.providerAttempts,
        plainMessage: payload.plainMessage,
        nextStep: payload.nextStep,
        chainDetail: payload.chainDetail,
        code: payload.code,
        retryAfterSec: payload.retryAfterSec,
        detail: payload.detail,
      });
    }

    if (!parsed.okJson || parsed.data === undefined) {
      throw new ApiRequestError({
        message: parsed.errorPayload?.error || `Invalid JSON response (HTTP ${resp.status}).`,
        status: resp.status,
      });
    }

    return parsed.data;
  } catch (err) {
    if (err instanceof ApiRequestError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiRequestError({
        message: `Client request timed out after ${Math.round(timeoutMs / 1000)}s without a final server response.`,
        status: 504,
        code: 'CLIENT_TIMEOUT',
      });
    }
    throw new ApiRequestError({
      message:
        err instanceof Error && /failed to fetch|networkerror|load failed/i.test(err.message)
          ? 'Connection to the ProofCut server dropped before it answered (Failed to fetch). The preview proxy likely timed out during a long generation — check whether a new run appeared, then retry.'
          : err instanceof Error
            ? err.message
            : 'Network error while contacting local server.',
      status: 0,
      code: 'NETWORK_ERROR',
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Make-reel is an async job: POST returns 202 {jobId}, then we poll.
 * A single synchronous request held open for the whole pipeline is what
 * the AI Studio preview proxy dropped as a bare "Failed to fetch".
 * Falls back to a direct 201 response for older servers.
 */
export async function makeReelAndWait<T>(
  creatorId: string,
  body: unknown,
  opts: { pollMs?: number; maxWaitMs?: number; sleep?: (ms: number) => Promise<void>; onProgress?: (job: MakeReelJobStatus) => void } = {}
): Promise<T> {
  const started = await apiFetchJson<T & { jobId?: string; status?: string }>(
    `/api/creators/${creatorId}/studio/make-reel`,
    { method: 'POST', timeoutMs: 30_000, body }
  );
  if (!started.jobId) return started;
  const jobStartedAt = Date.now();
  const pollMs = opts.pollMs ?? 3_000;
  const maxWaitMs = opts.maxWaitMs ?? 5 * 60_000;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const deadline = Date.now() + maxWaitMs;
  for (;;) {
    if (Date.now() > deadline) {
      throw new ApiRequestError({
        message: `Generation is still running after ${Math.round(maxWaitMs / 1000)}s. It may finish in the background — refresh the run list before generating again.`,
        status: 504,
        code: 'CLIENT_TIMEOUT',
        stage: 'Make Reel Job',
      });
    }
    await sleep(pollMs);
    const job = await apiFetchJson<T & MakeReelJobStatus & { error?: string; code?: string; statusCode?: number; detail?: string; model?: string; provider?: string }>(
      `/api/creators/${creatorId}/studio/make-reel/${started.jobId}`,
      { timeoutMs: 30_000 }
    );
    opts.onProgress?.({ ...job, elapsedMs: job.elapsedMs ?? Date.now() - jobStartedAt });
    if (job.status === 'done') return job;
    if (job.status === 'error') {
      throw new ApiRequestError({
        message: job.error || 'Reel generation failed.',
        status: job.statusCode ?? 500,
        stage: job.stage,
        model: job.model,
        provider: job.provider,
        providerAttempts: job.providerAttempts,
        plainMessage: (job as { plainMessage?: string }).plainMessage,
        nextStep: (job as { nextStep?: string }).nextStep,
        chainDetail: (job as { chainDetail?: string[] }).chainDetail,
        code: job.code,
        detail: job.detail,
      });
    }
  }
}
