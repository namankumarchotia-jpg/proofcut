import type { ProcessEvent } from './processPanel';

export type { ProcessEvent };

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
  status: 'running' | 'done' | 'error' | 'cancelled';
  provenance?: { editPlanVersion?: string; recipeId?: string; recipeVersion?: string; techniqueIds?: string[] };
  stage?: string;
  progress?: number;
  progressMessage?: string;
  elapsedMs?: number;
  providerAttempts?: ProviderAttemptSummary[];
  lastProvider?: string;
  costUsd?: number;
  costCapUsd?: number;
  costGuardrail?: 'within_cap' | 'over_cap';
  processEvents?: ProcessEvent[];
  jobKind?: 'generation' | 'full-auto' | 'rework';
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
  processEvents?: ProcessEvent[];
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
  processEvents?: ProcessEvent[];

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
    processEvents?: ProcessEvent[];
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
    this.processEvents = params.processEvents;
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
        error: `ProofCut's server sent an empty response (HTTP ${status}). Reload the preview and try again.`,
        code: 'EMPTY_RESPONSE',
        statusCode: status,
      },
    };
  }
  try {
    const parsed = JSON.parse(rawText) as T & ApiErrorPayload;
    return { okJson: true, data: parsed, errorPayload: parsed };
  } catch {
    // A non-JSON body never comes from ProofCut's own API: every server
    // error is JSON with a plain-language reason (verified 9 Dec 2026 —
    // CSRF/desktop-token 403s included). An HTML error page means a layer
    // in front of the server (the AI Studio preview proxy) answered
    // instead, e.g. the HTML "403 Forbidden" that blocked a live
    // generation click. Say that plainly; keep the snippet in `detail`
    // and the status code for diagnostics.
    const snippet = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
    const error =
      status === 403
        ? 'The preview blocked this request before it reached ProofCut (HTTP 403). Reload the preview and try again.'
        : status === 504 || status === 502
          ? `Preview gateway timed out or dropped the connection (HTTP ${status}). Check server stage logs and retry.`
          : `ProofCut's server sent an unreadable response (HTTP ${status}) — the preview connection likely dropped it. Reload the preview and try again.`;
    return {
      okJson: false,
      errorPayload: {
        error,
        code: status === 403 ? 'PREVIEW_BLOCKED' : 'NON_JSON_RESPONSE',
        statusCode: status,
        detail: snippet || undefined,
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
    // PREVIEW_BLOCKED detail is the proxy's HTML snippet ("403 Forbidden
    // 403 Forbidden") — diagnostics only, never shown (it duplicated the
    // status in the banner, 9 Dec 2026 live retry).
    const detailSuffix =
      err.detail && err.detail !== err.message && err.code !== 'PREVIEW_BLOCKED'
        ? ` — ${err.detail}`
        : '';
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
    /** Override for the preview-proxy fallback: 'text/plain' makes the
     *  POST a CORS "simple request" (no preflight). Body stays JSON text;
     *  the server parses it only on the make-reel route, behind the same
     *  Origin/Sec-Fetch CSRF guard. */
    contentType?: string;
  } = {}
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 30_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(url, {
      method: options.method ?? 'GET',
      headers:
        options.body !== undefined
          ? { 'Content-Type': options.contentType ?? 'application/json' }
          : undefined,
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
  let started: T & { jobId?: string; status?: string };
  try {
    started = await apiFetchJson<T & { jobId?: string; status?: string }>(
      `/api/creators/${creatorId}/studio/make-reel`,
      { method: 'POST', timeoutMs: 30_000, body }
    );
  } catch (err) {
    // 9 Dec 2026: the AI Studio preview proxy answered this POST with an
    // HTML 403 before it reached ProofCut (3 live attempts), while GETs
    // and local reproduction were clean. One automatic retry as a CORS
    // "simple request" (text/plain, no preflight, same JSON body, same
    // endpoint) — if the proxy was rejecting the preflight/content-type,
    // this reaches the server; the server's Origin/Sec-Fetch CSRF guard
    // still applies. Any other error, or a second block, surfaces as-is.
    if (!(err instanceof ApiRequestError) || err.code !== 'PREVIEW_BLOCKED') throw err;
    started = await apiFetchJson<T & { jobId?: string; status?: string }>(
      `/api/creators/${creatorId}/studio/make-reel`,
      { method: 'POST', timeoutMs: 30_000, body, contentType: 'text/plain;charset=UTF-8' }
    );
  }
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
        processEvents: job.processEvents,
      });
    }
  }
}

export interface MediaUploadResult {
  uploadId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'video' | 'image';
}

const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;

async function uploadJson<T>(url: string, method: string, body?: unknown): Promise<T> {
  const resp = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const rawText = await resp.text();
  const { okJson, data, errorPayload } = parseApiResponseBody<T>(rawText, resp.status);
  if (!resp.ok || !okJson || data === undefined) {
    throw new ApiRequestError({
      message: errorPayload?.error || `Upload failed with HTTP ${resp.status}. Try again.`,
      status: resp.status,
      code: errorPayload?.code,
      detail: errorPayload?.detail,
    });
  }
  return data;
}

function putChunk(
  url: string,
  blob: Blob,
  signal: AbortSignal | undefined,
  onBytes: (loadedInChunk: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.timeout = 300_000;
    const onAbort = () => xhr.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onBytes(e.loaded); };
    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else {
        const { errorPayload } = parseApiResponseBody(xhr.responseText, xhr.status);
        reject(new ApiRequestError({
          message: errorPayload?.error || `Upload part failed with HTTP ${xhr.status}.`,
          status: xhr.status,
          code: errorPayload?.code,
          detail: errorPayload?.detail,
        }));
      }
    };
    xhr.onerror = () => reject(new ApiRequestError({
      message: 'Connection dropped during upload. Reconnect and build again — finished parts are kept and the upload resumes.',
      status: 0,
    }));
    xhr.onabort = () => reject(new ApiRequestError({ message: 'Upload cancelled.', status: 0, code: 'UPLOAD_CANCELLED' }));
    xhr.ontimeout = () => reject(new ApiRequestError({
      message: 'An upload part timed out. Build again to resume from the finished parts.',
      status: 504,
    }));
    xhr.send(blob);
  });
}

/**
 * Chunked media upload: 8 MB parts streamed to disk, resumable via a
 * session id kept in localStorage (same file = same session), with
 * progress % and cancellation. The whole file is never held in memory
 * as base64. Limit 3 GB (server-enforced, disk-space checked).
 */
export async function uploadMediaFile(
  creatorId: string,
  file: File,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<MediaUploadResult> {
  const storageKey = `proofcut-upload:${creatorId}:${file.name}:${file.size}:${file.lastModified}`;
  let uploadId: string | null = null;
  let received = new Set<number>();
  try { uploadId = window.localStorage.getItem(storageKey); } catch { /* private mode */ }
  if (uploadId) {
    try {
      const status = await uploadJson<{ receivedChunks: number[]; sizeBytes: number }>(
        `/api/creators/${creatorId}/media-upload/${uploadId}`, 'GET'
      );
      if (status.sizeBytes === file.size) received = new Set(status.receivedChunks);
      else uploadId = null;
    } catch {
      uploadId = null;
    }
  }
  if (!uploadId) {
    const init = await uploadJson<{ uploadId: string }>(
      `/api/creators/${creatorId}/media-upload/init`, 'POST',
      { filename: file.name, mimeType: file.type || '', sizeBytes: file.size }
    );
    uploadId = init.uploadId;
    received = new Set();
    try { window.localStorage.setItem(storageKey, uploadId); } catch { /* ignore */ }
  }
  const totalChunks = Math.max(1, Math.ceil(file.size / UPLOAD_CHUNK_BYTES));
  let sentBytes = 0;
  for (const i of received) sentBytes += Math.min(UPLOAD_CHUNK_BYTES, file.size - i * UPLOAD_CHUNK_BYTES);
  onProgress?.(Math.round((sentBytes / file.size) * 100));
  try {
    for (let i = 0; i < totalChunks; i++) {
      if (received.has(i)) continue;
      if (signal?.aborted) throw new ApiRequestError({ message: 'Upload cancelled.', status: 0, code: 'UPLOAD_CANCELLED' });
      const start = i * UPLOAD_CHUNK_BYTES;
      const blob = file.slice(start, Math.min(file.size, start + UPLOAD_CHUNK_BYTES));
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await putChunk(
            `/api/creators/${creatorId}/media-upload/${uploadId}/chunks/${i}`,
            blob, signal,
            (loaded) => onProgress?.(Math.min(99, Math.round(((sentBytes + loaded) / file.size) * 100)))
          );
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          if ((err as ApiRequestError).code === 'UPLOAD_CANCELLED') throw err;
        }
      }
      if (lastErr) throw lastErr;
      sentBytes += blob.size;
      onProgress?.(Math.min(99, Math.round((sentBytes / file.size) * 100)));
    }
    const done = await uploadJson<MediaUploadResult>(
      `/api/creators/${creatorId}/media-upload/${uploadId}/complete`, 'POST', {}
    );
    onProgress?.(100);
    try { window.localStorage.removeItem(storageKey); } catch { /* ignore */ }
    return done;
  } catch (err) {
    if ((err as ApiRequestError).code === 'UPLOAD_CANCELLED') {
      try { window.localStorage.removeItem(storageKey); } catch { /* ignore */ }
      void fetch(`/api/creators/${creatorId}/media-upload/${uploadId}`, { method: 'DELETE' }).catch(() => undefined);
    }
    throw err;
  }
}
