import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { GeminiKeySource, LlmProviderId, ProviderKeyPresence } from '../src/types/studio';

import {
  CircuitBreaker,
  StageChainError,
  runStageWithFallbackChain,
  summarizeAttempts,
  type ChainStep,
  type StageResilienceRecord,
} from '../src/lib/llmResilience';
import { FAILURE_MODE_26 } from '../src/lib/failureModes';
import { describeDeadSkip, providerHealth } from './providerHealth';
import { fetchPinnedDownload } from './pinnedDownloadFetch';
import { redactSearchSecrets } from './searchApiFetch';
import type { DnsResolver, PinnedConnector } from './dnsPin';
import {
  getSharedQuotaBudget,
  isOwnerIssuedReserveAttempt,
  QUOTA_LANES,
  type QuotaLane,
  type QuotaReserveAttempt,
} from './quotaBudget';
import { isScreenedText, safeScreenedText } from './ffmpegAnalysis';

/**
 * Batch 84 owner fix (batch83 hunt #2) disclosed bounds: at most
 * 8 provider attempts per chain call (seat budget reserved before
 * EVERY seat, Gemini quota on top), reserveAttempt must be
 * owner-issued by quotaBudget (a forged allowed:true is refused
 * before any call), quotaLane 'none' is no longer accepted,
 * prompt <=100000 chars and sensitive prompt text (phone/email/
 * credential/injection — guarantee as a content word alone does
 * not restrict) never fans out to non-Gemini/paid seats, response
 * text <=200000 chars, usage tokens integer 0..2000000 else
 * unmeasured 0, imageParts total <=16M base64 chars, and
 * phone-shaped Cloudflare account ids are refused.
 */
export const MULTI_LLM_MAX_PROVIDER_ATTEMPTS = 8;
export const MULTI_LLM_MAX_PROMPT_CHARS = 100_000;
export const MULTI_LLM_MAX_RESPONSE_CHARS = 200_000;
const pick84 = <T extends object>(params: T, keys: string[]): T | null => {
  try {
    if (!params || typeof params !== 'object' || Array.isArray(params)) return null;
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = (params as Record<string, unknown>)[k];
    return out as T;
  } catch { return null; }
};
const validTokens84 = (v: unknown): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 2_000_000 ? v : 0;
const boundedText84 = (v: unknown, label: string): string => {
  const text = typeof v === 'string' ? v.trim() : '';
  if (!text) throw new Error(`${label} returned empty content.`);
  if (text.length > MULTI_LLM_MAX_RESPONSE_CHARS) {
    throw new Error(`${label} returned oversize content (withheld).`);
  }
  return text;
};
/** Sensitive = actual contact/credential VALUES (email, phone in
 * any digit script or spelled out, credential assignment, bearer
 * token). Bare words (secret/token/system prompt), guarantee or
 * clearance wording are ordinary script-prompt content — using the
 * full echo screen here restricted every script prompt to Gemini
 * and broke the Groq-only local chain (localGeneration regression,
 * batch 84 integration). Guarantee+phone still restricts via phone. */
const SENSITIVE_VALUE84 = /[\w.+-]+@[\w-]+\.[\w.]+|\b(password|passwd|api[_-]?key|secret|token|credential|authorization)\s*[:=]\s*\S{8,}|\bbearer\s+[A-Za-z0-9._-]{12,}/i;
const SPELLED_PHONE84 = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){6,}/i;
const sensitivePrompt84 = (prompt: string): boolean => {
  if (SENSITIVE_VALUE84.test(prompt) || SPELLED_PHONE84.test(prompt)) return true;
  const folded = prompt.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
      0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
      0x1040, 0x17e0, 0x1810, 0xff10]) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
  return (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
    .some((run) => {
      const digits = run.replace(/\D/g, '').length;
      return digits >= 9 && digits <= 12;
    });
};

export { providerHealth } from './providerHealth';

export const GEMINI_PRIMARY_MODEL = 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
/**
 * Flash-Lite first for text AND vision. FREE_PROVIDERS.md (8 Dec
 * 2026) found full-Flash free quota is the binding constraint
 * (~20/day observed) while Flash-Lite is free-of-charge on official
 * pricing with a reportedly much higher free allowance (exact
 * per-model limits unpublished — unverified). Vision used to keep
 * the primary model first "for image quality"; 18 Dec 2026 that
 * seat (gemini-4-hydrogen) 429'd on grounding and timed out on
 * eyes while Flash-Lite answered script/STT/critique all day — and
 * the timeout then blocked its sibling, so eyes went blind with a
 * healthy seat uncalled. The proven seat leads; hydrogen is the
 * fallback attempt (quota-floor permitting), never the gatekeeper.
 */
export function geminiModelOrder(_hasImages: boolean): string[] {
  return [GEMINI_FALLBACK_MODEL, GEMINI_PRIMARY_MODEL];
}

/** Test seam shape: build the Gemini client per key (mocked, no quota). */
export type GeminiClientFactory = (apiKey: string) => {
  models: {
    generateContent: (req: {
      model: string;
      contents: unknown;
      config?: Record<string, unknown>;
    }) => Promise<{
      text?: string;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        thoughtsTokenCount?: number;
      };
    }>;
  };
};
/**
 * Meta Model API (dev.meta.ai) — PAID provider, opt-in only.
 * The user must create their own key in the Model API dashboard and add it
 * in AI Studio Settings > Secrets as MODEL_API_KEY (alias META_MODEL_API_KEY).
 * No key is bundled or invented; without one this provider is skipped cleanly.
 */
export const META_MODEL_API_MODEL = 'muse-spark-1.3';
export const META_MODEL_API_CHAT_URL = 'https://api.meta.ai/v1/chat/completions';
export const OPENAI_FALLBACK_MODEL = 'gpt-4o-mini';
// grok-3-mini was delisted by xAI (live HTTP 400, 8 Dec 2026); grok-4.3 is
// the documented current fast model / redirect target for retired Grok ids.
export const GROK_FALLBACK_MODEL = 'grok-4.3';
// Groq (not Grok): free tier, OpenAI-compatible. Opt-in via GROQ_API_KEY.
// FREE_PROVIDERS.md: Llama chat models are Enterprise-only on Groq now;
// openai/gpt-oss-120b and openai/gpt-oss-20b are the Production free models
// (30 RPM / 1,000 RPD each, strict JSON schema). 120b first for quality,
// 20b as in-provider fallback (separate per-model quota).
// Batch 43 (batch42 hunt item 5): frozen — pushing a paid model
// can never route it as a free seat.
export const GROQ_FREE_MODELS = Object.freeze(
  ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'] as const,
);
export const GROQ_FREE_MODEL = GROQ_FREE_MODELS[0];
export const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
// Cloudflare Workers AI: free 10,000 Neurons/day. Needs BOTH an API token
// and the account id (embedded in the URL); skipped unless both are present.
// Model id verified in FREE_PROVIDERS.md / Cloudflare pricing page.
export const CLOUDFLARE_FREE_MODEL = '@cf/openai/gpt-oss-20b';
export function cloudflareChatUrl(accountId: string): string {
  // Batch 43: account id is one exact slug segment — traversal or
  // option-shaped ids never choose a URL path.
  if (typeof accountId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(accountId)
    || /^\d{9,}$/.test(accountId) || isScreenedText(accountId)) {
    throw new Error('Cloudflare account id corrupt — chat URL withheld');
  }
  return `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1/chat/completions`;
}
export function resolveCloudflareConfig(): { apiToken: string; accountId: string } | null {
  const apiToken = readNonEmptyEnv('CLOUDFLARE_API_TOKEN');
  // Account id is not a secret; placeholder/charset checks apply,
  // the key-length floor does not.
  const accountId = readNonEmptyEnv('CLOUDFLARE_ACCOUNT_ID', 1);
  if (!apiToken || !accountId || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(accountId)
    || /^\d{9,}$/.test(accountId) || isScreenedText(accountId)) {
    return null;
  }
  return { apiToken, accountId };
}
// SambaNova: REMOVED 9 Dec 2026. Its free tier now requires a payment
// method / purchased credits, so it is a paid seat — ProofCut's chain is
// free-first with paid only where the user explicitly opted in (Meta).
// A SAMBANOVA_API_KEY left in Secrets is ignored, never called.
// Old ids (llama-3.3-70b-instruct:free, gemma-3-27b-it:free) returned
// HTTP 404 live on 8 Dec 2026 — removed from OpenRouter's free catalogue.
// openrouter/free is the documented free router (auto-selects a free model),
// so it survives catalogue churn; concrete ids verified in the Nov/Dec 2026
// free catalogue follow as backups.
export const OPENROUTER_FREE_MODELS = Object.freeze([
  'openrouter/free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
] as const);

// Batch 43: placeholder env values ("false"/"TODO"/…) count ABSENT
// for every provider, never as a present key; invisible/bidi
// characters make a value corrupt, not a credential.
const PLACEHOLDER_ENV =
  /^(false|true|todo|changeme|change-me|placeholder|xxx+|none|null|undefined|your[-_ ]?(key|token|api[-_ ]?key)|sk-xxx.*|MY_[A-Z0-9_]+)$/i;
const INVISIBLE_CHARS =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
function readNonEmptyEnv(name: string, minLength = 8): string | null {
  const raw = process.env[name]?.trim();
  if (
    !raw || raw.length < minLength || raw.length > 512 ||
    PLACEHOLDER_ENV.test(raw) || INVISIBLE_CHARS.test(raw)
  ) {
    return null;
  }
  return raw;
}

/**
 * 17 Dec panel fix: dead fallbacks (OpenRouter 503, OpenAI no-balance
 * 429) must not chain-fail a cell. On panel days
 * (PROOFCUT_PANEL_VERIFIED_FALLBACKS_ONLY=1) those seats run only if
 * live-verified: recent measured success (24h) or named in
 * PROOFCUT_VERIFIED_FALLBACKS after a real preflight probe.
 * Otherwise skipped disclosed — never attempted, never fatal.
 */
export function fallbackSeatVerified(provider: 'openrouter' | 'openai'): boolean {
  if (process.env.PROOFCUT_PANEL_VERIFIED_FALLBACKS_ONLY !== '1') return true;
  const named = (process.env.PROOFCUT_VERIFIED_FALLBACKS ?? '')
    .split(',').map((s) => s.trim().toLowerCase());
  return named.includes(provider)
    || providerHealth.recentlySuccessful(provider, 24 * 60 * 60_000);
}

export function resolveGoogleKeyPrimary(keySource: GeminiKeySource = 'platform'): string | null {
  // Batch 43: keySource exact-validated — garbage never falls
  // through to platform keys and spends the wrong pool.
  if (keySource !== 'platform' && keySource !== 'user_env') return null;
  if (keySource === 'user_env') {
    return (
      readNonEmptyEnv('USER_GEMINI_API_KEY') ??
      readNonEmptyEnv('GOOGLE_API_KEY_2') ??
      readNonEmptyEnv('GEMINI_API_KEY_2')
    );
  }
  return readNonEmptyEnv('GEMINI_API_KEY') ?? readNonEmptyEnv('GOOGLE_API_KEY');
}

export function resolveGoogleKeySecondary(keySource: GeminiKeySource = 'platform'): string | null {
  if (keySource !== 'platform' && keySource !== 'user_env') return null;
  if (keySource === 'user_env') {
    return readNonEmptyEnv('GEMINI_API_KEY') ?? readNonEmptyEnv('GOOGLE_API_KEY');
  }
  return (
    readNonEmptyEnv('USER_GEMINI_API_KEY') ??
    readNonEmptyEnv('GOOGLE_API_KEY_2') ??
    readNonEmptyEnv('GEMINI_API_KEY_2')
  );
}

export function resolveMetaModelApiKey(): string | null {
  return readNonEmptyEnv('MODEL_API_KEY') ?? readNonEmptyEnv('META_MODEL_API_KEY');
}

export function resolveYouTubeApiKey(): string | null {
  // Google keys also cover YouTube Data API where the app needs it
  return (
    readNonEmptyEnv('YOUTUBE_API_KEY') ??
    readNonEmptyEnv('GOOGLE_API_KEY_2') ??
    readNonEmptyEnv('USER_GEMINI_API_KEY') ??
    readNonEmptyEnv('GEMINI_API_KEY') ??
    readNonEmptyEnv('GOOGLE_API_KEY')
  );
}

/**
 * Boolean-only key presence check by provider name.
 * NEVER returns, logs, slices, or prints ANY character of any API key.
 */
export function getProviderKeyPresenceList(): ProviderKeyPresence[] {
  const google1 = Boolean(readNonEmptyEnv('GEMINI_API_KEY') || readNonEmptyEnv('GOOGLE_API_KEY'));
  const google2 = Boolean(
    readNonEmptyEnv('USER_GEMINI_API_KEY') ||
      readNonEmptyEnv('GOOGLE_API_KEY_2') ||
      readNonEmptyEnv('GEMINI_API_KEY_2')
  );
  const meta = Boolean(resolveMetaModelApiKey());
  const openai = Boolean(readNonEmptyEnv('OPENAI_API_KEY'));
  const grok = Boolean(readNonEmptyEnv('XAI_API_KEY') || readNonEmptyEnv('GROK_API_KEY'));
  const groq = Boolean(readNonEmptyEnv('GROQ_API_KEY'));
  const cloudflare = Boolean(resolveCloudflareConfig());
  const openrouter = Boolean(readNonEmptyEnv('OPENROUTER_API_KEY'));
  const elevenlabs = Boolean(readNonEmptyEnv('ELEVENLABS_API_KEY'));

  return [
    {
      id: 'google-primary',
      providerName: 'Google (Key #1 — Primary Gemini + YouTube Data API)',
      role: 'Multi-LLM primary, Gemini Vision, Gemini Transcribe, Gemini TTS, YouTube Data API fallback',
      envVarsChecked: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
      present: google1,
      covers: ['Gemini Text/Vision/Transcribe/TTS', 'YouTube Data API v3 (fallback)'],
      howToConfigure: google1
        ? 'Present in server runtime environment.'
        : 'Add GEMINI_API_KEY in AI Studio Settings > Secrets (or local .env on desktop) and restart.',
    },
    {
      id: 'google-secondary',
      providerName: 'Google (Key #2 — Secondary Gemini + YouTube Data API)',
      role: 'Backup Gemini quota when Key #1 hits HTTP 429 + YouTube Data API coverage',
      envVarsChecked: ['USER_GEMINI_API_KEY', 'GOOGLE_API_KEY_2', 'GEMINI_API_KEY_2'],
      present: google2,
      covers: ['Backup Gemini quota', 'User-owned Gemini billing', 'YouTube Data API v3'],
      howToConfigure: google2
        ? 'Present in server runtime environment.'
        : 'Add USER_GEMINI_API_KEY (or GOOGLE_API_KEY_2) in AI Studio Settings > Secrets (or local .env on desktop) and restart.',
    },
    {
      id: 'meta',
      providerName: 'Meta Model API (Muse Spark)',
      role: 'Multi-LLM Council fallback #2 (muse-spark-1.3 text) — PAID, opt-in',
      envVarsChecked: ['MODEL_API_KEY', 'META_MODEL_API_KEY'],
      present: meta,
      covers: ['Council fallback when Gemini is rate-limited', 'Hook & caption rewrites'],
      howToConfigure: meta
        ? 'Present in server runtime environment. Paid usage bills to your Meta Model API account.'
        : 'Optional paid provider. Create a key at dev.meta.ai and add MODEL_API_KEY in AI Studio Settings > Secrets (or local .env on desktop) and restart. Skipped cleanly when absent.',
    },
    {
      id: 'openai',
      providerName: 'OpenAI',
      role: 'Multi-LLM Council fallback #3 (gpt-4o-mini text & vision)',
      envVarsChecked: ['OPENAI_API_KEY'],
      present: openai,
      covers: ['Clip ranking / council fallback', 'Hook & caption rewrites', 'Vision frame analysis fallback'],
      howToConfigure: openai
        ? 'Present in server runtime environment.'
        : 'Add OPENAI_API_KEY in AI Studio Settings > Secrets (or local .env on desktop) and restart.',
    },
    {
      id: 'grok',
      providerName: 'Grok (xAI)',
      role: 'Multi-LLM Council fallback #4 (grok-4.3)',
      envVarsChecked: ['XAI_API_KEY', 'GROK_API_KEY'],
      present: grok,
      covers: ['Clip ranking / council fallback', 'Hook & caption rewrites'],
      howToConfigure: grok
        ? 'Present in server runtime environment.'
        : 'Add XAI_API_KEY (or GROK_API_KEY) in AI Studio Settings > Secrets (or local .env on desktop) and restart.',
    },
    {
      id: 'groq',
      providerName: 'Groq (Free Tier)',
      role: 'Multi-LLM free fallback #1 (openai/gpt-oss-120b, then gpt-oss-20b)',
      envVarsChecked: ['GROQ_API_KEY'],
      present: groq,
      covers: ['Free-tier fallback when Gemini is rate-limited'],
      howToConfigure: groq
        ? 'Present in server runtime environment.'
        : 'Free: create a key at console.groq.com/keys (no card) and add GROQ_API_KEY in AI Studio Settings > Secrets. Skipped cleanly when absent.',
    },
    {
      id: 'cloudflare',
      providerName: 'Cloudflare Workers AI (Free Tier)',
      role: 'Multi-LLM free fallback #2 (@cf/openai/gpt-oss-20b, 10,000 Neurons/day free)',
      envVarsChecked: ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'],
      present: cloudflare,
      covers: ['Free-tier fallback when Gemini/Groq are rate-limited'],
      howToConfigure: cloudflare
        ? 'Present in server runtime environment.'
        : 'Free: create an API token at dash.cloudflare.com (Workers AI) and add BOTH CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in AI Studio Settings > Secrets. Skipped cleanly unless both are present.',
    },
    {
      id: 'openrouter',
      providerName: 'OpenRouter (Free Models)',
      role: 'Multi-LLM free fallback #3 (openrouter/free router)',
      envVarsChecked: ['OPENROUTER_API_KEY'],
      present: openrouter,
      covers: ['Free-tier fallback when Gemini/OpenAI/Grok are rate-limited or out of balance'],
      howToConfigure: openrouter
        ? 'Present in server runtime environment.'
        : 'Add OPENROUTER_API_KEY in AI Studio Settings > Secrets (or local .env on desktop) and restart.',
    },
    {
      id: 'elevenlabs',
      providerName: 'ElevenLabs',
      role: 'Premium voiceover path (balance-checked BEFORE generation; Paid commercial tier required)',
      envVarsChecked: ['ELEVENLABS_API_KEY', 'ELEVENLABS_PAID_TIER'],
      present: elevenlabs,
      covers: ['Premium voiceover with pre-flight credit balance check'],
      howToConfigure: elevenlabs
        ? 'Present in server runtime environment (set ELEVENLABS_PAID_TIER=true only on a Paid commercial plan).'
        : 'Add ELEVENLABS_API_KEY (and ELEVENLABS_PAID_TIER=true on a Paid plan) in AI Studio Settings > Secrets (or local .env on desktop) and restart.',
    },
  ];
}

function makeGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function summarizeExternalError(providerLabel: string, status: number, bodyText: string): string {
  // Batch 35: a provider error body must never echo a key back into
  // logs/records — redact query secrets, Authorization and Bearer
  // tokens before any slice of it leaves this module.
  const clean = safeScreenedText(
    redactSearchSecrets(typeof bodyText === 'string' ? bodyText.slice(0, 4000) : '')
      .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]'),
    220, 'detail withheld',
  );
  if (status === 401 || status === 403) {
    return `${providerLabel}: key rejected (HTTP ${status}) — check provider key permissions.`;
  }
  if (status === 402 || /insufficient|quota|balance|credit|billing/i.test(clean)) {
    return `${providerLabel}: insufficient balance or quota exhausted (HTTP ${status}) — moving to next fallback.`;
  }
  if (status === 429) {
    return `${providerLabel}: rate-limited (HTTP 429) — moving to next fallback.`;
  }
  return `${providerLabel}: HTTP ${status} (${clean})`;
}

async function callOpenAiCompatibleChat(params: {
  provider: 'meta' | 'openai' | 'grok' | 'groq' | 'cloudflare' | 'openrouter';
  url: string;
  apiKey: string;
  model: string;
  prompt: string;
  expectJson?: boolean;
  timeoutMs: number;
  extraHeaders?: Record<string, string>;
  imageParts?: Array<{ mimeType: string; dataBase64: string }>;
  /** Batch 35 transport seam (tests): supplied = UNPINNED, disclosed. */
  fetchImpl?: typeof fetch;
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
  onTransportDisclosure?: (note: string) => void;
}): Promise<{
  text: string;
  inputTokens: number;
  outputTokens: number;
}> {
  const userContent: unknown =
    params.imageParts && params.imageParts.length > 0
      ? [
          ...params.imageParts.map((img) => ({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.dataBase64}` },
          })),
          { type: 'text', text: params.prompt },
        ]
      : params.prompt;

  const payload: Record<string, unknown> = {
    model: params.model,
    messages: [
      {
        role: 'system',
        content: params.expectJson
          ? 'Return strictly valid JSON only without markdown fences or commentary.'
          : 'Respond clearly and concisely.',
      },
      { role: 'user', content: userContent },
    ],
  };

  if (params.expectJson && !['openrouter', 'meta', 'cloudflare'].includes(params.provider)) {
    payload.response_format = { type: 'json_object' };
  }
  if (params.provider === 'meta') {
    // muse-spark-1.3 defaults to reasoning_effort "high" (dev.meta.ai/docs/reasoning),
    // which makes a script/critique call slow enough to blow stage timeouts.
    // "low" is a documented value; "none" returns HTTP 400 on Spark.
    payload.reasoning_effort = 'low';
  }

  // Batch 35: the generic OpenAI-compatible fetch was the last
  // unpinned server fetch carrying an Authorization key — a
  // cross-host redirect would have handed the key to the target.
  // Now: DNS-pinned by default (attested-only, every redirect hop
  // re-validated/re-pinned, sensitive headers stripped cross-host,
  // POST redirects 307/308 only, body capped); an injected
  // fetchImpl is disclosed UNPINNED. Gemini seats below use the
  // Google SDK's internal transport — out of scope, disclosed in
  // the chain result, never labelled pinned.
  const resp = await fetchPinnedDownload(params.url, {
    label: `${params.provider.toUpperCase()} chat completion`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
      ...(params.extraHeaders ?? {}),
    },
    body: JSON.stringify(payload),
    // Pinned transport planning bound is 120s per hop.
    timeoutMs: Math.max(1, Math.min(params.timeoutMs, 120_000)),
    maxBytes: 8 * 1024 * 1024,
    fetchImpl: params.fetchImpl,
    pinnedResolver: params.pinnedResolver,
    pinnedConnector: params.pinnedConnector,
    onDisclosure: params.onTransportDisclosure,
  });

  if (!resp.ok) {
    throw new Error(summarizeExternalError(params.provider.toUpperCase(), resp.status, resp.text()));
  }

  let data: {
    choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  try {
    data = resp.json();
  } catch {
    throw new Error(`${params.provider.toUpperCase()} (${params.model}) returned a non-JSON response body.`);
  }
  let rawContent: unknown;
  let usage: { prompt_tokens?: unknown; completion_tokens?: unknown } | undefined;
  try {
    rawContent = data.choices?.[0]?.message?.content;
    usage = data.usage;
  } catch {
    throw new Error(`${params.provider.toUpperCase()} returned a corrupt response body.`);
  }
  const joined = typeof rawContent === 'string'
    ? rawContent
    : Array.isArray(rawContent)
      ? rawContent.slice(0, 64).map((part) => {
          const snap = pick84(part ?? {}, ['text']);
          return typeof snap?.text === 'string' ? snap.text.slice(0, MULTI_LLM_MAX_RESPONSE_CHARS) : '';
        }).join('')
      : '';
  return {
    text: boundedText84(joined, `${params.provider.toUpperCase()} (${params.model})`),
    inputTokens: validTokens84(usage?.prompt_tokens),
    outputTokens: validTokens84(usage?.completion_tokens),
  };
}

export interface MultiLlmResult {
  text: string;
  provider: LlmProviderId;
  model: string;
  attemptedChain: string[];
  usedFallback: boolean;
  fallbackSummary?: string;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  elapsedMs: number;
  resilience: StageResilienceRecord;
  /** Batch 18: quota reservation/denial disclosures for gated attempts. */
  quotaDisclosures: string[];
  /**
   * Batch 35: per-seat transport disclosures (DNS-pinned attested /
   * injected unpinned / Gemini SDK-internal out of scope). Hosts and
   * labels only — never keys or full URLs.
   */
  transportDisclosures: string[];
  /** Structured per-attempt summary for job progress / UI (no key material). */
  providerAttempts: Array<{
    stage: string;
    provider: string;
    model: string;
    status: number | 'ok';
    ms: number;
    detail?: string;
  }>;
}

/** Process-wide, so a model that keeps returning 503 is skipped by later runs too. */
const breaker = new CircuitBreaker();

/**
 * Test/operator reset for the process-wide breaker. Without this,
 * failures recorded by earlier tests (or earlier stages) leak into
 * later ones for the whole cool-down — providerHealth.reset() alone
 * does not clear this breaker.
 */
export function resetMultiLlmCircuitBreaker(): void {
  breaker.reset();
}

interface StepOutput {
  text: string;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
}

/**
 * Multi-LLM Fallback Chain:
 *   1. Meta Model API (muse-spark-1.3) — PAID, FIRST only when MODEL_API_KEY is set
 *      (user opted in by adding the key; avoids dead Gemini retries eating the deadline)
 *   2. Gemini (gemini-3.1-flash-lite -> gemini-4-hydrogen, text and vision;
 *      Google Key #2 if present)
 *   3. Free seats, ranked (FREE_PROVIDERS.md): Groq (openai/gpt-oss-120b -> gpt-oss-20b)
 *      -> Cloudflare Workers AI (@cf/openai/gpt-oss-20b, needs token + account id)
 *      -> OpenRouter free router + free models (SambaNova removed: paid)
 *   4. Paid seats last: OpenAI (gpt-4o-mini), Grok / xAI (grok-4.3)
 * Each seat clean-skips when its env var(s) are absent.
 *
 * Retries, backoff, the circuit breaker and the per-stage record live in
 * src/lib/llmResilience.ts. No API key characters are ever logged.
 */
export async function callMultiLlmChain(params: {
  prompt: string;
  keySource?: GeminiKeySource;
  expectJson?: boolean;
  geminiResponseSchema?: unknown;
  timeoutMs?: number;
  imageParts?: Array<{ mimeType: string; dataBase64: string }>;
  stage?: string;
  /** Remaining pipeline wall-clock budget; caps the chain deadline. */
  budgetMs?: number;
  /** Live structured attempt feed (job progress surfacing). */
  onAttempt?: (a: { stage: string; provider: string; model: string; status: number | 'ok'; ms: number; detail?: string }) => void;
  /** Keeps the prompt with Google only (used for third-party inbox messages). */
  geminiOnly?: boolean;
  /**
   * Batch 18 quota lane for Gemini attempts in this chain. Default:
   * 'vision' when imageParts are present, else 'generation' — every
   * Gemini attempt (first try, transient retry, auth key-2, second
   * model) reserves one spend on this lane BEFORE the call, counted
   * against the shared budget; denial = no Gemini call, disclosed in
   * quotaDisclosures/attemptedChain, chain continues to non-Gemini
   * seats (a different pool — not borrowing) unless
   * stopOnQuotaDenial. Critique callers pass 'critique'; repair
   * callers pass an owner-issued reserveAttempt with capOnly so
   * repairs never draw the protected reserve. Batch 84: there is
   * no 'none' opt-out and forged reservations are refused.
   */
  quotaLane?: QuotaLane;
  /** Explicit per-attempt reservation (overrides quotaLane). */
  reserveAttempt?: QuotaReserveAttempt;
  /** Capped enhancer lanes (eyes vision): denial stops the chain. */
  stopOnQuotaDenial?: boolean;
  /**
   * Batch 35 transport seam for the generic (non-Gemini) seats:
   * absent = DNS-pinned default; supplied fetchImpl = disclosed
   * UNPINNED (tests). Gemini SDK-internal transport stays out of
   * scope and is disclosed as such in transportDisclosures.
   */
  fetchImpl?: typeof fetch;
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
  /** Test seam: build the Gemini client per key (mocked, no quota). */
  geminiClientFactory?: GeminiClientFactory;
}): Promise<MultiLlmResult> {
  // Batch 43: exact validation BEFORE any provider call or quota
  // reservation. Corrupt params throw plainly; finite-but-out-of-
  // band timeouts/budgets clamp to bounded values (a passed
  // pipeline deadline still floors at 1.5s as before, never NaN-
  // unbounded). 'none' stays the explicit documented test opt-out;
  // every other lane must be a real QUOTA_LANES member.
  const snappedParams = pick84(params ?? {}, ['prompt', 'keySource',
    'expectJson', 'geminiResponseSchema', 'timeoutMs', 'imageParts',
    'stage', 'budgetMs', 'onAttempt', 'geminiOnly', 'quotaLane',
    'reserveAttempt', 'stopOnQuotaDenial', 'fetchImpl',
    'pinnedResolver', 'pinnedConnector', 'geminiClientFactory']);
  if (!snappedParams) {
    throw new Error('Multi-LLM params corrupt — no provider call, no quota spend');
  }
  params = snappedParams;
  const raw = params as unknown as Record<string, unknown>;
  const BIDI_CONTROLS = /[\u061c\u202a-\u202e\u2066-\u206f\ufeff\u{E0000}-\u{E007F}]/u;
  if (
    typeof raw.prompt !== 'string' || !raw.prompt.trim() ||
    raw.prompt.length > MULTI_LLM_MAX_PROMPT_CHARS || BIDI_CONTROLS.test(raw.prompt)
  ) {
    throw new Error('Multi-LLM prompt missing/corrupt — no provider call, no quota spend');
  }
  if (
    raw.keySource !== undefined && raw.keySource !== null &&
    raw.keySource !== 'platform' && raw.keySource !== 'user_env'
  ) {
    throw new Error('Multi-LLM keySource unknown — garbage never falls through to platform keys');
  }
  for (const f of ['geminiOnly', 'expectJson', 'stopOnQuotaDenial'] as const) {
    if (raw[f] !== undefined && raw[f] !== null && typeof raw[f] !== 'boolean') {
      throw new Error(`Multi-LLM ${f} must be an exact boolean — call withheld`);
    }
  }
  if (
    raw.quotaLane !== undefined && raw.quotaLane !== null &&
    !(QUOTA_LANES as readonly string[]).includes(raw.quotaLane as string)
  ) {
    throw new Error('Multi-LLM quotaLane unknown — reservation lane unmeasured, call withheld');
  }
  if (
    raw.reserveAttempt !== undefined && raw.reserveAttempt !== null &&
    !isOwnerIssuedReserveAttempt(raw.reserveAttempt)
  ) {
    throw new Error('Multi-LLM reserveAttempt not owner-issued — call withheld, no quota bypass');
  }
  if (raw.geminiResponseSchema !== undefined && raw.geminiResponseSchema !== null) {
    let schemaJson = '';
    try { schemaJson = JSON.stringify(raw.geminiResponseSchema) ?? ''; } catch { schemaJson = ''; }
    if (!schemaJson || schemaJson.length > 50_000 || isScreenedText(schemaJson)) {
      throw new Error('Multi-LLM response schema corrupt/oversize — call withheld');
    }
  }
  for (const f of ['fetchImpl', 'geminiClientFactory', 'onAttempt'] as const) {
    if (raw[f] !== undefined && raw[f] !== null && typeof raw[f] !== 'function') {
      throw new Error(`Multi-LLM ${f} corrupt — call withheld`);
    }
  }
  if (raw.stage !== undefined && raw.stage !== null
    && (typeof raw.stage !== 'string' || raw.stage.length > 100)) {
    throw new Error('Multi-LLM stage corrupt — call withheld');
  }
  for (const f of ['timeoutMs', 'budgetMs'] as const) {
    if (
      raw[f] !== undefined && raw[f] !== null &&
      (typeof raw[f] !== 'number' || !Number.isFinite(raw[f]))
    ) {
      throw new Error(`Multi-LLM ${f} corrupt/unbounded — chain deadline unmeasured, call withheld`);
    }
  }
  if (raw.imageParts !== undefined && raw.imageParts !== null) {
    const parts = raw.imageParts;
    if (!Array.isArray(parts) || parts.length > 8
      || parts.reduce((sum, img) => sum
        + (typeof (img as { dataBase64?: unknown })?.dataBase64 === 'string'
          ? ((img as { dataBase64: string }).dataBase64.length) : 0), 0) > 16_000_000) {
      throw new Error('Multi-LLM imageParts corrupt/oversize — vision quota withheld');
    }
    for (const img of parts as Array<Record<string, unknown>>) {
      const mime = img?.mimeType;
      const data = img?.dataBase64;
      if (
        !img || typeof img !== 'object' ||
        (mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/webp') ||
        typeof data !== 'string' || data.length < 100 ||
        data.length > 8_000_000 || data.length % 4 === 1 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(data)
      ) {
        throw new Error('Multi-LLM image part mime/base64 corrupt — never sent to a vision seat');
      }
      // Magic bytes must match the declared mime.
      const head = Buffer.from(data.slice(0, 24), 'base64');
      const magicOk =
        mime === 'image/png'
          ? head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47
          : mime === 'image/jpeg'
            ? head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
            : head.subarray(0, 4).toString('ascii') === 'RIFF' &&
              head.subarray(8, 12).toString('ascii') === 'WEBP';
      if (!magicOk) {
        throw new Error('Multi-LLM image part bytes do not match declared mime — vision quota withheld');
      }
    }
  }
  const timeoutMs = Math.max(
    1_000,
    Math.min(120_000, (raw.timeoutMs as number | undefined) ?? 24_000),
  );
  const budgetMs =
    raw.budgetMs === undefined || raw.budgetMs === null
      ? undefined
      : Math.max(1_500, Math.min(600_000, raw.budgetMs as number));
  const keySource = params.keySource ?? 'platform';
  const hasImages = Boolean(params.imageParts && params.imageParts.length > 0);
  // Batch 84: sensitive prompt text stays with Gemini only — it
  // never fans out to free/paid non-Gemini seats by default.
  const sensitivePrompt = sensitivePrompt84(params.prompt);
  const geminiOnly = params.geminiOnly === true || sensitivePrompt;
  const steps: ChainStep<StepOutput>[] = [];
  const notConfigured: string[] = sensitivePrompt && params.geminiOnly !== true
    ? ['non-Gemini seats skipped: sensitive prompt text is not fanned out to free/paid seats']
    : [];
  const transportDisclosures: string[] = [];
  const noteTransport = (note: string) => {
    if (!transportDisclosures.includes(note)) transportDisclosures.push(note);
  };

  // When the user has deliberately added a paid Meta key, Meta goes FIRST.
  // Evidence 8 Dec 2026: Gemini keys were 429/503, and Meta behind 4 Gemini
  // steps (with 503 retries) never got a usable budget inside the stage
  // deadline, so generation died even though Meta tested HTTP 200.
  // Without a Meta key the order is unchanged (Gemini first, free tier).
  const metaKeyEarly = geminiOnly ? null : resolveMetaModelApiKey();
  // Free-effective first once Meta has failed 402/400: a benched paid seat
  // must not tax every stage (live 8 Dec 2026). It is skipped entirely
  // during the providerHealth TTL, so Gemini Flash-Lite / Groq lead.
  // Idea #21: a paid seat leads only once measured success proves it is
  // funded; until then free seats lead and Meta sits with the paid seats.
  const metaFirst = Boolean(
    metaKeyEarly && !hasImages && !providerHealth.isDead('meta') &&
      providerHealth.recentlySuccessful('meta', 30 * 60_000)
  );

  const googleKeys: Array<{ label: string; key: string }> = [];
  const k1 = resolveGoogleKeyPrimary(keySource);
  if (k1) googleKeys.push({ label: 'Google Key #1', key: k1 });
  const k2 = resolveGoogleKeySecondary(keySource);
  if (k2 && k2 !== k1) googleKeys.push({ label: 'Google Key #2', key: k2 });
  if (googleKeys.length === 0) notConfigured.push('gemini: skipped (no Google key configured)');

  const addCompatible = (provider: 'meta' | 'openai' | 'grok' | 'groq' | 'cloudflare' | 'openrouter', url: string, apiKey: string, model: string, extraHeaders?: Record<string, string>, keyGroup?: string) => {
    const dead = providerHealth.deadEntry(provider) ?? providerHealth.deadEntry(`${provider}/${model}`);
    if (dead) {
      notConfigured.push(`${provider}/${model}: ${describeDeadSkip(dead)}`);
      return;
    }
    steps.push({
      id: `${provider}/${model}`,
      provider,
      model,
      // Default: one group per provider (429/401 blocks the seat). Multi-model
      // free seats pass a per-model group: their free quotas are per model, so
      // a 429 on one model must not block the next model on the same key.
      keyGroup: keyGroup ?? provider,
      invoke: async ({ timeoutMs: budget }) => ({
        ...(await callOpenAiCompatibleChat({
          provider,
          url,
          apiKey,
          model,
          prompt: params.prompt,
          expectJson: params.expectJson,
          timeoutMs: provider === 'openrouter' ? Math.min(budget, 15_000) : budget,
          imageParts: provider === 'openai' ? params.imageParts : undefined,
          extraHeaders,
          fetchImpl: params.fetchImpl,
          pinnedResolver: params.pinnedResolver,
          pinnedConnector: params.pinnedConnector,
          onTransportDisclosure: noteTransport,
        })),
        thoughtTokens: 0,
      }),
    });
  };


  if (metaFirst && metaKeyEarly) {
    addCompatible('meta', META_MODEL_API_CHAT_URL, metaKeyEarly, META_MODEL_API_MODEL);
  }

  if (googleKeys.length) {
    noteTransport(
      'Gemini seats use the Google SDK internal transport — not DNS-pinned by ProofCut ' +
      '(out of scope for the pinned-download route); generic provider seats are pinned by default.',
    );
  }
  for (const gk of googleKeys) {
    const ai = params.geminiClientFactory
      ? params.geminiClientFactory(gk.key)
      : makeGeminiClient(gk.key);
    const geminiDead = providerHealth.deadEntry(`gemini:${gk.label}`);
    if (geminiDead) {
      notConfigured.push(`gemini (${gk.label}): ${describeDeadSkip(geminiDead)}`);
      continue;
    }
    for (const model of geminiModelOrder(hasImages)) {
      const id = `gemini/${model} (${gk.label})`;
      steps.push({
        id,
        provider: 'gemini',
        model,
        keyGroup: gk.label,
        // Batch 18: Key #1 rejected (401/403) benches only Key #1;
        // Key #2 gets its auth retry, quota-counted before the call.
        credentialId: gk.label,
        invoke: async ({ timeoutMs: budget }) => {
          const contents = hasImages
            ? {
                parts: [
                  ...params.imageParts!.map((img) => ({ inlineData: { mimeType: img.mimeType, data: img.dataBase64 } })),
                  { text: params.prompt },
                ],
              }
            : params.prompt;
          const config: Record<string, unknown> = {};
          if (model === GEMINI_PRIMARY_MODEL) config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          if (params.expectJson) {
            config.responseMimeType = 'application/json';
            if (params.geminiResponseSchema) config.responseSchema = params.geminiResponseSchema;
          }
          let timer: NodeJS.Timeout | undefined;
          const res = await Promise.race([
            ai.models.generateContent({ model, contents, config }),
            new Promise<never>((_r, reject) => {
              timer = setTimeout(() => reject(new Error(`${id} timed out after ${Math.round(budget / 1000)}s`)), budget);
            }),
          ]).finally(() => clearTimeout(timer));
          const snapRes = pick84(res ?? {}, ['text', 'usageMetadata']);
          const usage = pick84(snapRes?.usageMetadata ?? {},
            ['promptTokenCount', 'candidatesTokenCount', 'thoughtsTokenCount']);
          return {
            text: boundedText84(snapRes?.text, id),
            inputTokens: validTokens84(usage?.promptTokenCount),
            outputTokens: validTokens84(usage?.candidatesTokenCount),
            thoughtTokens: validTokens84(usage?.thoughtsTokenCount),
          };
        },
      });
    }
  }

  if (!geminiOnly) {
    const metaKey = resolveMetaModelApiKey();
    if (!metaKey) notConfigured.push(`meta/${META_MODEL_API_MODEL}: skipped (no MODEL_API_KEY — optional paid provider)`);

    // Free seats in ranked order (FREE_PROVIDERS.md), paid seats last.
    const groqKey = readNonEmptyEnv('GROQ_API_KEY');
    if (groqKey && !hasImages) {
      for (const model of GROQ_FREE_MODELS) {
        addCompatible('groq', GROQ_CHAT_URL, groqKey, model, undefined, `groq/${model}`);
      }
    } else if (!groqKey) notConfigured.push(`groq/${GROQ_FREE_MODEL}: skipped (no GROQ_API_KEY — free tier, console.groq.com/keys)`);

    const cloudflareCfg = resolveCloudflareConfig();
    if (cloudflareCfg && !hasImages) {
      addCompatible('cloudflare', cloudflareChatUrl(cloudflareCfg.accountId), cloudflareCfg.apiToken, CLOUDFLARE_FREE_MODEL);
    } else if (!cloudflareCfg) {
      notConfigured.push(`cloudflare/${CLOUDFLARE_FREE_MODEL}: skipped (needs BOTH CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID — free tier, dash.cloudflare.com)`);
    }

    const openRouterKey = readNonEmptyEnv('OPENROUTER_API_KEY');
    if (openRouterKey && !hasImages && !fallbackSeatVerified('openrouter')) {
      notConfigured.push('openrouter/free: skipped (panel day — seat not live-verified by preflight/recent success; dead fallback never chain-fails a cell)');
    } else if (openRouterKey && !hasImages) {
      for (const freeModel of OPENROUTER_FREE_MODELS) {
        addCompatible('openrouter', 'https://openrouter.ai/api/v1/chat/completions', openRouterKey, freeModel, {
          // Batch 43: referer is a validated http(s) origin only —
          // env text never injects headers.
          'HTTP-Referer': (() => {
            try {
              const u = new URL(process.env.APP_URL || '');
              return (u.protocol === 'https:' || u.protocol === 'http:') &&
                !u.username && !u.password
                ? u.origin
                : 'http://localhost:3000';
            } catch {
              return 'http://localhost:3000';
            }
          })(),
          'X-Title': 'ProofCut Creator Studio',
        }, `openrouter/${freeModel}`);
      }
    } else if (!openRouterKey) notConfigured.push('openrouter/free: skipped (no OPENROUTER_API_KEY)');


    // Paid seats last (free-first): Meta (unless proven-funded and leading),
    // then OpenAI, then Grok.
    if (metaKey && !hasImages && !metaFirst) addCompatible('meta', META_MODEL_API_CHAT_URL, metaKey, META_MODEL_API_MODEL);

    const openaiKey = readNonEmptyEnv('OPENAI_API_KEY');
    if (openaiKey && !fallbackSeatVerified('openai')) {
      notConfigured.push(`openai/${OPENAI_FALLBACK_MODEL}: skipped (panel day — seat not live-verified by preflight/recent success; dead fallback never chain-fails a cell)`);
    } else if (openaiKey) addCompatible('openai', 'https://api.openai.com/v1/chat/completions', openaiKey, OPENAI_FALLBACK_MODEL);
    else notConfigured.push(`openai/${OPENAI_FALLBACK_MODEL}: skipped (no OPENAI_API_KEY)`);

    const grokKey = readNonEmptyEnv('XAI_API_KEY') ?? readNonEmptyEnv('GROK_API_KEY');
    if (grokKey && !hasImages) addCompatible('grok', 'https://api.x.ai/v1/chat/completions', grokKey, GROK_FALLBACK_MODEL);
    else if (!grokKey) notConfigured.push(`grok/${GROK_FALLBACK_MODEL}: skipped (no XAI_API_KEY/GROK_API_KEY)`);
  }

  try {
    const { result, record } = await runStageWithFallbackChain<StepOutput>({
      stage: params.stage ?? 'LLM call',
      steps,
      // Bounded: at most two attempt windows, and never past the caller's
      // remaining pipeline budget. One retry max — no unbounded retries.
      deadlineMs: Math.max(1_500, Math.min(timeoutMs * 2, budgetMs ?? timeoutMs * 2)),
      attemptTimeoutMs: timeoutMs,
      maxRetries: 1,
      stopGroupOn429: true,
      // Batch 18: a Gemini 429 stops every remaining Gemini step in
      // this chain (no second model, no key-2 bypass — same rule the
      // ears lane got in batch 17). Non-Gemini seats continue: Groq's
      // per-model free quota is a different pool.
      stopProviderOn429: (provider) => provider === 'gemini',
      // Vision (18 Dec): a model-specific hang must not block the
      // sibling Gemini model — eyes has no other configured vision
      // provider on panel days, so provider-scoped timeout blocking
      // turned one hung seat into a blind cell. The sibling attempt
      // still reserves quota first (floor-denied = disclosed, no
      // call), and 429 still stops the provider above.
      timeoutScope: hasImages ? 'step' : 'provider',
      // Batch 84 seat budget: every provider attempt (Gemini and
      // non-Gemini, retries included) reserves against one bounded
      // per-chain budget before the call — 16 uncounted calls from
      // one chain call can no longer happen. Gemini attempts also
      // reserve shared quota (owner-issued or lane) on top.
      reserveAttempt: (() => {
        let seatAttempts = 0;
        return (step: { provider: string }, attempt: number) => {
          if (seatAttempts >= MULTI_LLM_MAX_PROVIDER_ATTEMPTS) {
            return {
              allowed: false,
              disclosure: `seat budget exhausted (${MULTI_LLM_MAX_PROVIDER_ATTEMPTS} provider attempts per chain call)`,
            };
          }
          if (step.provider === 'gemini') {
            const lane: QuotaLane =
              params.quotaLane ?? (hasImages ? 'vision' : 'generation');
            const reservation = params.reserveAttempt
              ? params.reserveAttempt(attempt)
              : getSharedQuotaBudget().reserveAttempt(lane)(attempt);
            if (!reservation || reservation.allowed !== true) return reservation;
            seatAttempts += 1;
            return {
              allowed: true,
              disclosure: `${reservation.disclosure}; seat ${seatAttempts}/${MULTI_LLM_MAX_PROVIDER_ATTEMPTS}`,
            };
          }
          seatAttempts += 1;
          return {
            allowed: true,
            disclosure: `seat budget ${seatAttempts}/${MULTI_LLM_MAX_PROVIDER_ATTEMPTS} (non-Gemini pool)`,
          };
        };
      })(),
      stopChainOnQuotaDenial: params.stopOnQuotaDenial === true,
      breaker,
      overloadMessage: FAILURE_MODE_26.userMessage,
      onAttempt: (a) => {
        const healthKey =
          a.provider === 'gemini'
            ? `gemini:${a.step.match(/\((Google Key #\d)\)/)?.[1] ?? 'Google Key #1'}`
            : a.provider;
        if (a.status === 'ok') providerHealth.recordSuccess(healthKey, a.ms, a.model);
        else providerHealth.remember(
          healthKey,
          // No-balance 429 is account-level: bench 30m like 402,
          // not 60s seat cooling that re-taxes the next cell.
          a.status === 429 && /insufficient|balance/i.test(a.detail ?? '') ? 402 : a.status,
          a.model,
        );
        try {
          params.onAttempt?.({
            stage: params.stage ?? 'LLM call',
            provider: a.provider,
            model: a.model,
            status: a.status,
            ms: a.ms,
            detail: a.detail,
          });
        } catch { /* observer faults never mask the chain */ }
      },
    });
    return {
      ...result,
      provider: record.providerUsed as LlmProviderId,
      model: record.modelUsed as string,
      attemptedChain: [
        ...(record.quotaDisclosures ?? []),
        ...summarizeAttempts(record),
        ...notConfigured,
        ...transportDisclosures,
      ],
      quotaDisclosures: record.quotaDisclosures ?? [],
      transportDisclosures,
      usedFallback: record.fellBack,
      fallbackSummary: record.fellBack
        ? [record.userMessage, `Fallback from ${record.modelRequested}: ${record.fallbackReason}`].filter(Boolean).join(' ')
        : undefined,
      elapsedMs: record.elapsedMs,
      resilience: record,
      providerAttempts: record.attempts.map((a) => ({
        stage: record.stage,
        provider: a.provider,
        model: a.model,
        status: a.status,
        ms: a.ms,
        detail: a.detail,
      })),
    };
  } catch (err) {
    if (!(err instanceof StageChainError)) throw err;
    throw new StageChainError(
      `All configured Multi-LLM providers failed or were unavailable. ${err.message} ${(err.record.quotaDisclosures ?? []).join(' | ')} ${notConfigured.join(' | ')}`.trim(),
      err.record
    );
  }
}
