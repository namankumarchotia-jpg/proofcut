import { shapeProcessEvent, type ProcessEvent } from './processPanel';
import { sha256Hex, CHUNK_CHECKSUM_HEADER } from './uploadChecksum';
import { sniffGateForUpload, SNIFF_HEAD_BYTES } from './contentSniff';
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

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

/** Batch 52 owner fix: sensitive/injection text is withheld wherever
 * an API error could echo it (detail/plainMessage/nextStep/message),
 * retryAfterSec is bounded finite 0..86400, and a NaN/garbage status
 * reads 0 (unmeasured) instead of rendering "~Infinityh NaNm".
 * Batch 90 (batch89 hunt #2): the screen also folds non-Latin
 * digits, catches spelled-out phones, guarantee/clearance claims
 * and control characters. */
const INVISIBLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\u{E0000}-\u{E007F}]/u;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const GUARANTEE = /\bguarantee[ds]?\b|gu[a4]r[a4]ntee[ds]?\b/i;
const CLEARANCE = /\b((?:all )?rights(?: are)?[- ]cleared(?: for (?:commercial|use))?|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared|clearance (?:granted|confirmed|obtained|complete)|commercial use (?:is )?(?:allowed|approved|permitted|cleared)|own(?:s|ed|ing)? all rights|all rights (?:are )?owned)\b/i;
const SPELLED_PHONE = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
// Batch 116 owner fix 2 (batch115 hunt #2): belt the older
// phone/email screen with the ownerTextFold/proofCard
// category screen — secret/token label+code incl.
// squashed/leet forms (secret_hunter2, s3cret,
// tokenabc123), guaranteeing, leet clearance (cl34red),
// disregard/forget/override injection (spelled and
// digit-script phone already withheld). Such message/
// stage/model/provider/plainMessage/nextStep/code/detail
// text withholds generic in formatApiErrorForUi,
// parseApiResponseBody errorPayload and the non-JSON
// snippet detail. Bare secret/token noun prose, a clean
// CC-BY 4.0 label and bare secret NAMES stay stateable
// (names stripped before the belt; a name followed by a
// code carrying a digit is a value). The belt scans in
// overlapping windows so an unbounded non-JSON snippet
// cannot hide screened text past the fold's scan bound,
// while a large clean snippet still reads its head.
const SECRET_NAME =
  /\b[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*_(?:API_KEY|API_TOKEN|ACCESS_TOKEN|AUTH_TOKEN|CLIENT_SECRET|SECRET|TOKEN|KEY)\b/g;
const SECRET_NAME_WITH_CODE =
  /\b[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*_(?:API_KEY|API_TOKEN|ACCESS_TOKEN|AUTH_TOKEN|CLIENT_SECRET|SECRET|TOKEN|KEY)\b\s*[:=]?\s*[A-Za-z]*\d/;
const ownerBeltWindowHit = (w: string): boolean =>
  ownerSecretTokenLabelHit(w) || ownerSpelledPhoneHit(w)
  || ownerDigitPhoneHit(w) || ownerGuaranteeClaimHit(w)
  || ownerInjectionClaimHit(w) || ownerClearanceClaimHit(w);
const ownerBeltHit = (text: string): boolean => {
  if (SECRET_NAME_WITH_CODE.test(text)) return true;
  const stripped = text.replace(SECRET_NAME, 'keyname');
  if (stripped.length <= 10_000) return ownerBeltWindowHit(stripped);
  for (let i = 0; i < stripped.length; i += 7_000) {
    if (ownerBeltWindowHit(stripped.slice(i, i + 8_000))) return true;
  }
  return false;
};
export function sensitiveApiText(text: string): boolean {
  if (typeof text !== 'string') return true;
  const folded = foldDigits(text)
    .replace(/\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/g, ' ');
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED_PHONE.test(text)
    || GUARANTEE.test(text) || CLEARANCE.test(text)
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(folded)
    || /\b(bearer\s+\S+|sk-[A-Za-z0-9]{8,})/i.test(text)
    || INJECTION.test(text)
    || INVISIBLE.test(text)
    || ownerBeltHit(text);
}
/** Clean single-line text, or undefined when it must be withheld. */
function safeApiText(v: unknown, max = 2000): string | undefined {
  if (typeof v !== 'string') return undefined;
  const collapsed = v.replace(/\s+/g, ' ').trim();
  if (!collapsed || collapsed.length > max || sensitiveApiText(collapsed)) {
    return undefined;
  }
  return collapsed;
}
function safeStatus(v: unknown): number {
  return Number.isInteger(v) && (v as number) >= 100 && (v as number) <= 599
    ? (v as number)
    : 0;
}
function safeRetryAfterSec(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 86_400
    ? v
    : undefined;
}
/** Finite clamp; non-finite/garbage reads the default, never ∞. */
function boundedMs(v: unknown, lo: number, hi: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.min(hi, Math.max(lo, Math.round(v)))
    : fallback;
}
/** Single path-segment slug for creator/job/upload ids. */
const API_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
export function isSafeApiId(v: unknown): v is string {
  return typeof v === 'string' && API_ID.test(v) && !v.includes('..')
    && !/^\d{9,}$/.test(v);
}
const apiSegment = (v: string): string => encodeURIComponent(v);
/** Same-origin API path allowlist: no scheme/host, traversal,
 * fragment, backslash, whitespace or control characters. */
export function isSafeApiPath(url: unknown): url is string {
  if (typeof url !== 'string' || url.length === 0 || url.length > 2048) return false;
  if (!/^\/api\/[A-Za-z0-9._~%/-]+(\?[A-Za-z0-9._~%&=+/-]*)?$/.test(url)) return false;
  const path = url.split('?')[0];
  return !path.includes('//')
    && !path.split('/').some((seg) => seg === '..' || seg === '.');
}
/** Response byte cap, enforced before JSON parse (streaming read
 * aborts past the cap; workspace payloads stay well under it). */
export const API_MAX_RESPONSE_BYTES = 8_000_000;
const MAX_ATTEMPTS = 20;
const MAX_CHAIN_DETAIL = 20;
const MAX_PROCESS_EVENTS = 100;
const MAX_ATTEMPT_MS = 900_000;
function rebuildAttempts(v: unknown): ProviderAttemptSummary[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.slice(0, MAX_ATTEMPTS).map((a) => {
    const r = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>;
    let stage: unknown; let provider: unknown; let model: unknown;
    let status: unknown; let ms: unknown; let detail: unknown;
    try {
      stage = r.stage; provider = r.provider; model = r.model;
      status = r.status; ms = r.ms; detail = r.detail;
    } catch { /* unreadable attempt: withheld fields below */ }
    return {
      stage: safeApiText(stage, 200) ?? 'stage withheld',
      provider: safeApiText(provider, 200) ?? 'provider withheld',
      model: safeApiText(model, 200) ?? 'model withheld',
      status: status === 'ok' ? 'ok' as const : safeStatus(status),
      ms: typeof ms === 'number' && Number.isFinite(ms)
        ? Math.min(MAX_ATTEMPT_MS, Math.max(0, ms)) : 0,
      detail: safeApiText(detail),
    };
  });
}
function rebuildChainDetail(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.slice(0, MAX_CHAIN_DETAIL)
    .map((d) => safeApiText(d))
    .filter((d): d is string => d !== undefined);
}
function rebuildProcessEvents(v: unknown): ProcessEvent[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.slice(0, MAX_PROCESS_EVENTS).map((e) => {
    const r = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
    const get = (k: string): unknown => {
      try { return r[k]; } catch { return undefined; }
    };
    return shapeProcessEvent({
      kind: get('kind') as ProcessEvent['kind'],
      stageId: get('stageId') as ProcessEvent['stageId'],
      stageLabel: safeApiText(get('stageLabel'), 120) ?? 'stage withheld',
      narration: safeApiText(get('narration'), 240) ?? 'Working on your reel.',
      progress: get('progress') as number | undefined,
      costUsd: get('costUsd') as number | undefined,
      provider: safeApiText(get('provider'), 60),
      model: safeApiText(get('model'), 80),
      attemptStatus: get('attemptStatus') as ProcessEvent['attemptStatus'],
      fallback: get('fallback') as boolean | undefined,
      ms: typeof get('ms') === 'number' && Number.isFinite(get('ms') as number)
        ? Math.min(MAX_ATTEMPT_MS, Math.max(0, get('ms') as number)) : undefined,
    }, {
      seq: get('seq') as number,
      at: get('at') as number,
      elapsedMs: get('elapsedMs') as number,
    });
  });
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
    // Batch 90: every field rebuilt bounded/screened, extras
    // dropped, throwing getters read as withheld.
    super((() => {
      try { return safeApiText(params?.message); } catch { return undefined; }
    })() ?? 'Request failed (details withheld).');
    this.name = 'ApiRequestError';
    const get = (k: string): unknown => {
      try { return (params as Record<string, unknown>)?.[k]; }
      catch { return undefined; }
    };
    this.status = safeStatus(get('status'));
    this.stage = safeApiText(get('stage'), 200);
    this.model = safeApiText(get('model'), 200);
    this.provider = safeApiText(get('provider'), 200);
    this.providerAttempts = rebuildAttempts(get('providerAttempts'));
    this.plainMessage = safeApiText(get('plainMessage'));
    this.nextStep = safeApiText(get('nextStep'));
    this.chainDetail = rebuildChainDetail(get('chainDetail'));
    this.code = safeApiText(get('code'), 200);
    this.retryAfterSec = safeRetryAfterSec(get('retryAfterSec'));
    this.detail = safeApiText(get('detail'));
    this.processEvents = rebuildProcessEvents(get('processEvents'));
  }
}

export function parseApiResponseBody<T>(rawText: string, status: number): {
  okJson: boolean;
  data?: T;
  errorPayload?: ApiErrorPayload;
} {
  const httpStatus = safeStatus(status);
  const text = typeof rawText === 'string' ? rawText : '';
  // Batch 90: byte cap before any parse (chars <= bytes is false
  // for multibyte, so measure encoded length when near the cap).
  if (text.length > API_MAX_RESPONSE_BYTES
    || (text.length > API_MAX_RESPONSE_BYTES / 4
      && new TextEncoder().encode(text).length > API_MAX_RESPONSE_BYTES)) {
    return {
      okJson: false,
      errorPayload: {
        error: `ProofCut's server sent an oversized response (HTTP ${httpStatus}) — withheld before parsing. Reload the preview and try again.`,
        code: 'RESPONSE_TOO_LARGE',
        statusCode: httpStatus,
      },
    };
  }
  if (!text.trim()) {
    return {
      okJson: false,
      errorPayload: {
        error: `ProofCut's server sent an empty response (HTTP ${httpStatus}). Reload the preview and try again.`,
        code: 'EMPTY_RESPONSE',
        statusCode: httpStatus,
      },
    };
  }
  try {
    const parsed: unknown = JSON.parse(text);
    // Batch 52: a JSON scalar/null is not a measured API body — it is
    // never okJson and never the error payload (a scalar could be a
    // phone-shaped string). Objects/arrays only.
    if (!parsed || typeof parsed !== 'object') {
      return {
        okJson: false,
        errorPayload: {
          error: `ProofCut's server sent an unreadable response (HTTP ${httpStatus}) — the preview connection likely dropped it. Reload the preview and try again.`,
          code: 'NON_JSON_RESPONSE',
          statusCode: httpStatus,
        },
      };
    }
    if (Array.isArray(parsed)) {
      return { okJson: true, data: parsed as T, errorPayload: undefined };
    }
    const p = parsed as ApiErrorPayload;
    // Error-payload text is sanitized before anyone can echo it;
    // `data` keeps the measured body for success callers.
    // Batch 90: rebuilt field-by-field — extra fields, unbounded
    // attempts/chain/processEvents never ride the error payload.
    const errorPayload: ApiErrorPayload = {
      error: safeApiText(p.error),
      stage: safeApiText(p.stage, 200),
      model: safeApiText(p.model, 200),
      provider: safeApiText(p.provider, 200),
      plainMessage: safeApiText(p.plainMessage),
      nextStep: safeApiText(p.nextStep),
      chainDetail: rebuildChainDetail(p.chainDetail),
      statusCode: safeStatus(p.statusCode) || httpStatus,
      code: safeApiText(p.code, 200),
      retryAfterSec: safeRetryAfterSec(p.retryAfterSec),
      detail: safeApiText(p.detail),
      providerAttempts: rebuildAttempts(p.providerAttempts),
      processEvents: rebuildProcessEvents(p.processEvents),
    };
    return { okJson: true, data: parsed as T, errorPayload };
  } catch {
    // A non-JSON body never comes from ProofCut's own API: every server
    // error is JSON with a plain-language reason (verified 9 Dec 2026 —
    // CSRF/desktop-token 403s included). An HTML error page means a layer
    // in front of the server (the AI Studio preview proxy) answered
    // instead, e.g. the HTML "403 Forbidden" that blocked a live
    // generation click. Say that plainly; keep the snippet in `detail`
    // and the status code for diagnostics.
    const snippetFull = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const snippet = sensitiveApiText(snippetFull) ? '' : snippetFull.slice(0, 220);
    const error =
      httpStatus === 403
        ? 'The preview blocked this request before it reached ProofCut (HTTP 403). Reload the preview and try again.'
        : httpStatus === 504 || httpStatus === 502
          ? `Preview gateway timed out or dropped the connection (HTTP ${httpStatus}). Check server stage logs and retry.`
          : `ProofCut's server sent an unreadable response (HTTP ${httpStatus}) — the preview connection likely dropped it. Reload the preview and try again.`;
    return {
      okJson: false,
      errorPayload: {
        error,
        code: httpStatus === 403 ? 'PREVIEW_BLOCKED' : 'NON_JSON_RESPONSE',
        statusCode: httpStatus,
        // Batch 52: a sensitive/injection snippet is withheld whole.
        detail: safeApiText(snippet, 220),
      },
    };
  }
}

export function formatApiErrorForUi(err: unknown): string {
  try {
    return formatApiErrorForUiInner(err);
  } catch {
    return 'Request failed (details withheld).';
  }
}
function formatApiErrorForUiInner(err: unknown): string {
  if (err instanceof ApiRequestError) {
    // Batch 52: re-validate every field — fields are mutable after
    // construction, so constructor sanitizing alone is not enough.
    const stage = safeApiText(err.stage, 200);
    const code = safeApiText(err.code, 200);
    const status = safeStatus(err.status);
    const provider = safeApiText(err.provider, 200);
    const model = safeApiText(err.model, 200);
    const parts: string[] = [];
    if (stage) parts.push(`Stage: ${stage}`);
    if (code) parts.push(`Code: ${code}`);
    if (status > 0) parts.push(`HTTP ${status}`);
    if (provider) parts.push(`Provider: ${provider}`);
    if (model) parts.push(`Model: ${model}`);
    const prefix = parts.length > 0 ? `[${parts.join(' · ')}] ` : '';
    const message = safeApiText(err.message);
    const detail = safeApiText(err.detail);
    // PREVIEW_BLOCKED detail is the proxy's HTML snippet ("403 Forbidden
    // 403 Forbidden") — diagnostics only, never shown (it duplicated the
    // status in the banner, 9 Dec 2026 live retry).
    const detailSuffix =
      detail && detail !== message && code !== 'PREVIEW_BLOCKED'
        ? ` — ${detail}`
        : '';
    const retryAfterSec = safeRetryAfterSec(err.retryAfterSec);
    let retrySuffix = '';
    if (retryAfterSec !== undefined && retryAfterSec > 0) {
      if (retryAfterSec >= 120) {
        const totalMin = Math.ceil(retryAfterSec / 60);
        retrySuffix = ` (Retry after ~${Math.floor(totalMin / 60)}h ${totalMin % 60}m)`;
      } else {
        retrySuffix = ` (Retry after ~${Math.ceil(retryAfterSec)}s)`;
      }
    }
    const headline =
      safeApiText(err.plainMessage) ?? message ?? 'Request failed (details withheld).';
    const nextStep = safeApiText(err.nextStep);
    const next = nextStep ? ` Next: ${nextStep}` : '';
    return `${prefix}${headline}${detailSuffix}${retrySuffix}${next}`;
  }
  if (err instanceof Error) {
    return safeApiText(err.message) ?? 'Request failed (details withheld).';
  }
  return 'Request failed unexpectedly.';
}

/** Read a response body under the byte cap; over-cap aborts the
 * stream instead of buffering/parsing an unbounded body. */
async function readResponseTextCapped(resp: Response): Promise<string> {
  const reader = (resp as { body?: { getReader?: unknown } }).body?.getReader;
  if (typeof reader === 'function') {
    const stream = (resp.body as ReadableStream<Uint8Array>).getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > API_MAX_RESPONSE_BYTES) {
          try { await stream.cancel(); } catch { /* already closed */ }
          throw new ApiRequestError({
            message: 'ProofCut\'s server sent an oversized response — withheld before parsing. Reload the preview and try again.',
            status: safeStatus(resp.status),
            code: 'RESPONSE_TOO_LARGE',
          });
        }
        chunks.push(value);
      }
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
    return new TextDecoder().decode(merged);
  }
  const text = await resp.text();
  if (typeof text !== 'string'
    || new TextEncoder().encode(text).length > API_MAX_RESPONSE_BYTES) {
    throw new ApiRequestError({
      message: 'ProofCut\'s server sent an oversized response — withheld before parsing. Reload the preview and try again.',
      status: safeStatus(resp.status),
      code: 'RESPONSE_TOO_LARGE',
    });
  }
  return text;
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
  // Batch 90: same-origin allowlist + finite bounded timeout
  // (legit callers run to 300s for analysis; Infinity/NaN read
  // the 30s default, never an unbounded wait).
  if (!isSafeApiPath(url)) {
    throw new ApiRequestError({
      message: 'Request blocked: only same-origin ProofCut API paths are allowed (path withheld).',
      status: 400,
      code: 'UNSAFE_API_PATH',
    });
  }
  const method = ['GET', 'POST', 'PUT', 'DELETE'].includes(options.method ?? 'GET')
    ? (options.method ?? 'GET') : 'GET';
  const contentType = options.contentType === 'text/plain;charset=UTF-8'
    ? options.contentType : 'application/json';
  const timeoutMs = boundedMs(options.timeoutMs, 1_000, 300_000, 30_000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(url, {
      method,
      headers:
        options.body !== undefined
          ? { 'Content-Type': contentType }
          : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const rawText = await readResponseTextCapped(resp);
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
        processEvents: payload.processEvents,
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
  // Batch 90: slug-validate + encode ids as single segments;
  // a traversal/query id never reaches the URL.
  if (!isSafeApiId(creatorId)) {
    throw new ApiRequestError({
      message: 'Request blocked: creator id is not a safe identifier (value withheld).',
      status: 400,
      code: 'UNSAFE_API_ID',
    });
  }
  const creatorSegment = apiSegment(creatorId);
  let started: T & { jobId?: string; status?: string };
  try {
    started = await apiFetchJson<T & { jobId?: string; status?: string }>(
      `/api/creators/${creatorSegment}/studio/make-reel`,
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
      `/api/creators/${creatorSegment}/studio/make-reel`,
      { method: 'POST', timeoutMs: 30_000, body, contentType: 'text/plain;charset=UTF-8' }
    );
  }
  if (!started.jobId) return started;
  if (!isSafeApiId(started.jobId)) {
    throw new ApiRequestError({
      message: 'Generation job id from the server is not a safe identifier — polling withheld (value not echoed). Refresh the run list.',
      status: 502,
      code: 'UNSAFE_JOB_ID',
      stage: 'Make Reel Job',
    });
  }
  const jobSegment = apiSegment(started.jobId);
  const jobStartedAt = Date.now();
  // Batch 90: finite bounds — pollMs 0 / maxWaitMs NaN previously
  // made the deadline comparison never fire (infinite poll).
  const pollMs = boundedMs(opts.pollMs, 250, 10_000, 3_000);
  const maxWaitMs = boundedMs(opts.maxWaitMs, 1_000, 600_000, 5 * 60_000);
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const deadline = Date.now() + maxWaitMs;
  const maxPolls = Math.ceil(maxWaitMs / pollMs) + 2;
  for (let poll = 0; ; poll += 1) {
    if (poll > maxPolls) {
      throw new ApiRequestError({
        message: `Generation is still running after ${Math.round(maxWaitMs / 1000)}s. It may finish in the background — refresh the run list before generating again.`,
        status: 504,
        code: 'CLIENT_TIMEOUT',
        stage: 'Make Reel Job',
      });
    }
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
      `/api/creators/${creatorSegment}/studio/make-reel/${jobSegment}`,
      { timeoutMs: 30_000 }
    );
    // Progress copy rebuilt bounded/screened; the done body itself
    // is the caller's measured payload and returns as-is.
    opts.onProgress?.({
      jobId: started.jobId,
      status: ['running', 'done', 'error', 'cancelled'].includes(job.status)
        ? job.status : 'running',
      stage: safeApiText(job.stage, 200),
      progress: typeof job.progress === 'number' && Number.isFinite(job.progress)
        ? Math.min(100, Math.max(0, job.progress)) : undefined,
      progressMessage: safeApiText(job.progressMessage),
      elapsedMs: typeof job.elapsedMs === 'number' && Number.isFinite(job.elapsedMs)
        ? Math.min(86_400_000, Math.max(0, job.elapsedMs))
        : Date.now() - jobStartedAt,
      providerAttempts: rebuildAttempts(job.providerAttempts),
      lastProvider: safeApiText(job.lastProvider, 200),
      costUsd: typeof job.costUsd === 'number' && Number.isFinite(job.costUsd)
        && job.costUsd >= 0 && job.costUsd <= 10_000 ? job.costUsd : undefined,
      costCapUsd: typeof job.costCapUsd === 'number' && Number.isFinite(job.costCapUsd)
        && job.costCapUsd >= 0 && job.costCapUsd <= 10_000 ? job.costCapUsd : undefined,
      costGuardrail: job.costGuardrail === 'within_cap' || job.costGuardrail === 'over_cap'
        ? job.costGuardrail : undefined,
      processEvents: rebuildProcessEvents(job.processEvents),
      jobKind: job.jobKind === 'generation' || job.jobKind === 'full-auto'
        || job.jobKind === 'rework' ? job.jobKind : undefined,
    });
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
  /** Batch 29: true only when every chunk + whole file digest-verified. */
  digestVerified?: boolean;
  checksumWarnings?: string[];
  sniffDisclosure?: string;
}

const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;

async function uploadJson<T>(url: string, method: string, body?: unknown): Promise<T> {
  if (!isSafeApiPath(url) || !['GET', 'POST', 'PUT', 'DELETE'].includes(method)) {
    throw new ApiRequestError({
      message: 'Upload blocked: only same-origin ProofCut API paths are allowed (path withheld).',
      status: 400,
      code: 'UNSAFE_API_PATH',
    });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300_000);
  let resp: Response;
  try {
    resp = await fetch(url, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    throw new ApiRequestError({
      message: err instanceof Error && err.name === 'AbortError'
        ? 'Upload request timed out without a final server response. Finished parts are kept and the upload resumes.'
        : 'Connection to the ProofCut server dropped during upload. Finished parts are kept and the upload resumes.',
      status: 504,
      code: 'UPLOAD_NETWORK_ERROR',
    });
  } finally {
    clearTimeout(timer);
  }
  const rawText = await readResponseTextCapped(resp);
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
  onBytes: (loadedInChunk: number) => void,
  chunkSha256?: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!isSafeApiPath(url)) {
      reject(new ApiRequestError({
        message: 'Upload blocked: only same-origin ProofCut API paths are allowed (path withheld).',
        status: 400,
        code: 'UNSAFE_API_PATH',
      }));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    // Batch 29: per-chunk digest the server verifies and persists.
    if (chunkSha256) xhr.setRequestHeader(CHUNK_CHECKSUM_HEADER, chunkSha256);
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
  if (!isSafeApiId(creatorId)) {
    throw new ApiRequestError({
      message: 'Upload blocked: creator id is not a safe identifier (value withheld).',
      status: 400,
      code: 'UNSAFE_API_ID',
    });
  }
  const creatorSegment = apiSegment(creatorId);
  // Batch 29: content-sniff pre-check — a recognised signature that
  // disagrees with the filename blocks before any bytes upload.
  // Unknown signatures are left to the server gate (mode-aware).
  try {
    const head = new Uint8Array(await file.slice(0, SNIFF_HEAD_BYTES).arrayBuffer());
    const sniff = sniffGateForUpload({ filename: file.name, headBytes: head, mode: 'personal' });
    if (!sniff.allowed) {
      throw new ApiRequestError({ message: sniff.blocks.join(' '), status: 400, code: 'SNIFF_MISMATCH' });
    }
  } catch (err) {
    if (err instanceof ApiRequestError) throw err;
    // Head read failure: server sniff at completion still gates.
  }
  const storageKey = `proofcut-upload:${creatorId}:${file.name}:${file.size}:${file.lastModified}`;
  let uploadId: string | null = null;
  let received = new Set<number>();
  try { uploadId = window.localStorage.getItem(storageKey); } catch { /* private mode */ }
  // Batch 90: a stored/server upload id must be a safe single
  // segment before it can ride a URL; corrupt ids restart clean.
  if (uploadId && !isSafeApiId(uploadId)) uploadId = null;
  if (uploadId) {
    try {
      const status = await uploadJson<{ receivedChunks: number[]; sizeBytes: number }>(
        `/api/creators/${creatorSegment}/media-upload/${apiSegment(uploadId)}`, 'GET'
      );
      if (status.sizeBytes === file.size && Array.isArray(status.receivedChunks)) {
        received = new Set(status.receivedChunks
          .filter((n) => Number.isInteger(n) && n >= 0 && n <= 100_000));
      } else uploadId = null;
    } catch {
      uploadId = null;
    }
  }
  if (!uploadId) {
    // Batch 29: whole-file digest at init when the file is small
    // enough to hash in memory (disclosed 64 MB cap); larger files
    // rely on per-chunk digests + server assembly re-verification.
    let sha256: string | undefined;
    if (file.size <= 64 * 1024 * 1024) {
      try {
        sha256 = await sha256Hex(new Uint8Array(await file.arrayBuffer()));
      } catch { sha256 = undefined; }
    }
    const init = await uploadJson<{ uploadId: string }>(
      `/api/creators/${creatorSegment}/media-upload/init`, 'POST',
      { filename: file.name, mimeType: file.type || '', sizeBytes: file.size, ...(sha256 ? { sha256 } : {}) }
    );
    if (!isSafeApiId(init?.uploadId)) {
      throw new ApiRequestError({
        message: 'Upload session id from the server is not a safe identifier — upload withheld (value not echoed).',
        status: 502,
        code: 'UNSAFE_UPLOAD_ID',
      });
    }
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
      // Batch 29: per-chunk digest, verified + persisted server-side.
      let chunkSha256: string | undefined;
      try {
        chunkSha256 = await sha256Hex(new Uint8Array(await blob.arrayBuffer()));
      } catch { chunkSha256 = undefined; }
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await putChunk(
            `/api/creators/${creatorSegment}/media-upload/${apiSegment(uploadId)}/chunks/${i}`,
            blob, signal,
            (loaded) => onProgress?.(Math.min(99, Math.round(((sentBytes + loaded) / file.size) * 100))),
            chunkSha256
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
      `/api/creators/${creatorSegment}/media-upload/${apiSegment(uploadId)}/complete`, 'POST', {}
    );
    onProgress?.(100);
    try { window.localStorage.removeItem(storageKey); } catch { /* ignore */ }
    return done;
  } catch (err) {
    if ((err as ApiRequestError).code === 'UPLOAD_CANCELLED') {
      try { window.localStorage.removeItem(storageKey); } catch { /* ignore */ }
      void fetch(`/api/creators/${creatorSegment}/media-upload/${apiSegment(uploadId)}`, { method: 'DELETE' }).catch(() => undefined);
    }
    throw err;
  }
}
