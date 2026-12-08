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

export { providerHealth } from './providerHealth';

export const GEMINI_PRIMARY_MODEL = 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
/**
 * Text stages try Flash-Lite first: FREE_PROVIDERS.md (8 Dec 2026) found
 * full-Flash free quota is the binding constraint (~20/day observed) while
 * Flash-Lite is free-of-charge on official pricing with a reportedly much
 * higher free allowance (exact per-model limits unpublished — unverified).
 * Vision stages keep the primary model first for image quality.
 */
export function geminiModelOrder(hasImages: boolean): string[] {
  return hasImages
    ? [GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL]
    : [GEMINI_FALLBACK_MODEL, GEMINI_PRIMARY_MODEL];
}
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
export const GROQ_FREE_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'] as const;
export const GROQ_FREE_MODEL = GROQ_FREE_MODELS[0];
export const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
// Cloudflare Workers AI: free 10,000 Neurons/day. Needs BOTH an API token
// and the account id (embedded in the URL); skipped unless both are present.
// Model id verified in FREE_PROVIDERS.md / Cloudflare pricing page.
export const CLOUDFLARE_FREE_MODEL = '@cf/openai/gpt-oss-20b';
export function cloudflareChatUrl(accountId: string): string {
  return `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1/chat/completions`;
}
export function resolveCloudflareConfig(): { apiToken: string; accountId: string } | null {
  const apiToken = readNonEmptyEnv('CLOUDFLARE_API_TOKEN');
  const accountId = readNonEmptyEnv('CLOUDFLARE_ACCOUNT_ID');
  return apiToken && accountId ? { apiToken, accountId } : null;
}
// SambaNova (SambaCloud): free tier, no card while no payment method linked.
// Preview models, 20 RPD each — last-resort spillover only (FREE_PROVIDERS.md).
export const SAMBANOVA_FREE_MODELS = ['gpt-oss-120b', 'gemma-4-31B-it'] as const;
export const SAMBANOVA_CHAT_URL = 'https://api.sambanova.ai/v1/chat/completions';
// Old ids (llama-3.3-70b-instruct:free, gemma-3-27b-it:free) returned
// HTTP 404 live on 8 Dec 2026 — removed from OpenRouter's free catalogue.
// openrouter/free is the documented free router (auto-selects a free model),
// so it survives catalogue churn; concrete ids verified in the Nov/Dec 2026
// free catalogue follow as backups.
export const OPENROUTER_FREE_MODELS = [
  'openrouter/free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
] as const;

function readNonEmptyEnv(name: string): string | null {
  const raw = process.env[name]?.trim();
  if (!raw || /^MY_[A-Z0-9_]+$/.test(raw)) return null;
  return raw;
}

export function resolveGoogleKeyPrimary(keySource: GeminiKeySource = 'platform'): string | null {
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
  const sambanova = Boolean(readNonEmptyEnv('SAMBANOVA_API_KEY'));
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
      id: 'sambanova',
      providerName: 'SambaNova (Free Tier, Preview)',
      role: 'Multi-LLM free fallback #4, last-resort spillover (gpt-oss-120b, 20 req/day free)',
      envVarsChecked: ['SAMBANOVA_API_KEY'],
      present: sambanova,
      covers: ['Free-tier spillover when other free seats are exhausted'],
      howToConfigure: sambanova
        ? 'Present in server runtime environment.'
        : 'Free: create a key at cloud.sambanova.ai and add SAMBANOVA_API_KEY in AI Studio Settings > Secrets. Skipped cleanly when absent.',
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
  const clean = bodyText.replace(/\s+/g, ' ').trim().slice(0, 220);
  if (status === 401 || status === 403) {
    return `${providerLabel}: key rejected (HTTP ${status}) — check provider key permissions.`;
  }
  if (status === 402 || /insufficient|quota|balance|credit|billing/i.test(clean)) {
    return `${providerLabel}: insufficient balance or quota exhausted (HTTP ${status}) — moving to next fallback.`;
  }
  if (status === 429) {
    return `${providerLabel}: rate-limited (HTTP 429) — moving to next fallback.`;
  }
  return `${providerLabel}: HTTP ${status}${clean ? ` (${clean})` : ''}`;
}

async function callOpenAiCompatibleChat(params: {
  provider: 'meta' | 'openai' | 'grok' | 'groq' | 'cloudflare' | 'openrouter' | 'sambanova';
  url: string;
  apiKey: string;
  model: string;
  prompt: string;
  expectJson?: boolean;
  timeoutMs: number;
  extraHeaders?: Record<string, string>;
  imageParts?: Array<{ mimeType: string; dataBase64: string }>;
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

  if (params.expectJson && !['openrouter', 'meta', 'cloudflare', 'sambanova'].includes(params.provider)) {
    payload.response_format = { type: 'json_object' };
  }
  if (params.provider === 'meta') {
    // muse-spark-1.3 defaults to reasoning_effort "high" (dev.meta.ai/docs/reasoning),
    // which makes a script/critique call slow enough to blow stage timeouts.
    // "low" is a documented value; "none" returns HTTP 400 on Spark.
    payload.reasoning_effort = 'low';
  }

  const resp = await fetch(params.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
      ...(params.extraHeaders ?? {}),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(params.timeoutMs),
  });

  if (!resp.ok) {
    const rawBody = await resp.text().catch(() => '');
    throw new Error(summarizeExternalError(params.provider.toUpperCase(), resp.status, rawBody));
  }

  let data: {
    choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  try {
    data = await resp.json();
  } catch {
    throw new Error(`${params.provider.toUpperCase()} (${params.model}) returned a non-JSON response body.`);
  }
  const rawContent = data.choices?.[0]?.message?.content;
  const text = (typeof rawContent === 'string'
    ? rawContent
    : Array.isArray(rawContent)
      ? rawContent.map((part) => part?.text ?? '').join('')
      : ''
  ).trim();
  if (!text) {
    throw new Error(`${params.provider.toUpperCase()} (${params.model}) returned empty content.`);
  }

  return {
    text,
    inputTokens: data.usage?.prompt_tokens ?? 0,
    outputTokens: data.usage?.completion_tokens ?? 0,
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
 *   2. Gemini (text: gemini-3.1-flash-lite -> gemini-4-hydrogen; vision: reverse;
 *      Google Key #2 if present)
 *   3. Free seats, ranked (FREE_PROVIDERS.md): Groq (openai/gpt-oss-120b -> gpt-oss-20b)
 *      -> Cloudflare Workers AI (@cf/openai/gpt-oss-20b, needs token + account id)
 *      -> OpenRouter free router + free models -> SambaNova (gpt-oss-120b, spillover)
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
}): Promise<MultiLlmResult> {
  const timeoutMs = params.timeoutMs ?? 24_000;
  const keySource = params.keySource ?? 'platform';
  const hasImages = Boolean(params.imageParts && params.imageParts.length > 0);
  const steps: ChainStep<StepOutput>[] = [];
  const notConfigured: string[] = [];

  // When the user has deliberately added a paid Meta key, Meta goes FIRST.
  // Evidence 8 Dec 2026: Gemini keys were 429/503, and Meta behind 4 Gemini
  // steps (with 503 retries) never got a usable budget inside the stage
  // deadline, so generation died even though Meta tested HTTP 200.
  // Without a Meta key the order is unchanged (Gemini first, free tier).
  const metaKeyEarly = params.geminiOnly ? null : resolveMetaModelApiKey();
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

  const addCompatible = (provider: 'meta' | 'openai' | 'grok' | 'groq' | 'cloudflare' | 'openrouter' | 'sambanova', url: string, apiKey: string, model: string, extraHeaders?: Record<string, string>, keyGroup?: string) => {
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
          timeoutMs: budget,
          imageParts: provider === 'openai' ? params.imageParts : undefined,
          extraHeaders,
        })),
        thoughtTokens: 0,
      }),
    });
  };


  if (metaFirst && metaKeyEarly) {
    addCompatible('meta', META_MODEL_API_CHAT_URL, metaKeyEarly, META_MODEL_API_MODEL);
  }

  for (const gk of googleKeys) {
    const ai = makeGeminiClient(gk.key);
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
          const text = (res.text ?? '').trim();
          if (!text) throw new Error(`${id} returned empty response.`);
          return {
            text,
            inputTokens: res.usageMetadata?.promptTokenCount ?? 0,
            outputTokens: res.usageMetadata?.candidatesTokenCount ?? 0,
            thoughtTokens: res.usageMetadata?.thoughtsTokenCount ?? 0,
          };
        },
      });
    }
  }

  if (!params.geminiOnly) {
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
    if (openRouterKey && !hasImages) {
      for (const freeModel of OPENROUTER_FREE_MODELS) {
        addCompatible('openrouter', 'https://openrouter.ai/api/v1/chat/completions', openRouterKey, freeModel, {
          'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
          'X-Title': 'ProofCut Creator Studio',
        }, `openrouter/${freeModel}`);
      }
    } else if (!openRouterKey) notConfigured.push('openrouter/free: skipped (no OPENROUTER_API_KEY)');

    const sambanovaKey = readNonEmptyEnv('SAMBANOVA_API_KEY');
    if (sambanovaKey && !hasImages) {
      for (const model of SAMBANOVA_FREE_MODELS) {
        addCompatible('sambanova', SAMBANOVA_CHAT_URL, sambanovaKey, model, undefined, `sambanova/${model}`);
      }
    } else if (!sambanovaKey) notConfigured.push(`sambanova/${SAMBANOVA_FREE_MODELS[0]}: skipped (no SAMBANOVA_API_KEY — free tier, cloud.sambanova.ai)`);

    // Paid seats last (free-first): Meta (unless proven-funded and leading),
    // then OpenAI, then Grok.
    if (metaKey && !hasImages && !metaFirst) addCompatible('meta', META_MODEL_API_CHAT_URL, metaKey, META_MODEL_API_MODEL);

    const openaiKey = readNonEmptyEnv('OPENAI_API_KEY');
    if (openaiKey) addCompatible('openai', 'https://api.openai.com/v1/chat/completions', openaiKey, OPENAI_FALLBACK_MODEL);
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
      deadlineMs: Math.max(1_500, Math.min(timeoutMs * 2, params.budgetMs ?? timeoutMs * 2)),
      attemptTimeoutMs: timeoutMs,
      maxRetries: 1,
      stopGroupOn429: true,
      breaker,
      overloadMessage: FAILURE_MODE_26.userMessage,
      onAttempt: (a) => {
        const healthKey =
          a.provider === 'gemini'
            ? `gemini:${a.step.match(/\((Google Key #\d)\)/)?.[1] ?? 'Google Key #1'}`
            : a.provider;
        if (a.status === 'ok') providerHealth.recordSuccess(healthKey, a.ms, a.model);
        else providerHealth.remember(healthKey, a.status, a.model);
        params.onAttempt?.({
          stage: params.stage ?? 'LLM call',
          provider: a.provider,
          model: a.model,
          status: a.status,
          ms: a.ms,
          detail: a.detail,
        });
      },
    });
    return {
      ...result,
      provider: record.providerUsed as LlmProviderId,
      model: record.modelUsed as string,
      attemptedChain: [...summarizeAttempts(record), ...notConfigured],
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
      `All configured Multi-LLM providers failed or were unavailable. ${err.message} ${notConfigured.join(' | ')}`.trim(),
      err.record
    );
  }
}
