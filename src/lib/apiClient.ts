export interface ApiErrorPayload {
  error?: string;
  stage?: string;
  model?: string;
  statusCode?: number;
  code?: string;
  retryAfterSec?: number;
  detail?: string;
}

export class ApiRequestError extends Error {
  status: number;
  stage?: string;
  model?: string;
  code?: string;
  retryAfterSec?: number;
  detail?: string;

  constructor(params: {
    message: string;
    status: number;
    stage?: string;
    model?: string;
    code?: string;
    retryAfterSec?: number;
    detail?: string;
  }) {
    super(params.message);
    this.name = 'ApiRequestError';
    this.status = params.status;
    this.stage = params.stage;
    this.model = params.model;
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
    if (err.status > 0) parts.push(`HTTP ${err.status}`);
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
    return `${prefix}${err.message}${detailSuffix}${retrySuffix}`;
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
      message: err instanceof Error ? err.message : 'Network error while contacting local server.',
      status: 0,
      code: 'NETWORK_ERROR',
    });
  } finally {
    clearTimeout(timer);
  }
}
