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

export const GEMINI_PRIMARY_MODEL = 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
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
// Groq (not Grok): free tier, no card, OpenAI-compatible. Opt-in via GROQ_API_KEY.
export const GROQ_FREE_MODEL = 'llama-3.3-70b-versatile';
export const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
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
      role: 'Multi-LLM Council free fallback (llama-3.3-70b-versatile)',
      envVarsChecked: ['GROQ_API_KEY'],
      present: groq,
      covers: ['Free-tier fallback when Gemini is rate-limited'],
      howToConfigure: groq
        ? 'Present in server runtime environment.'
        : 'Free: create a key at console.groq.com/keys (no card) and add GROQ_API_KEY in AI Studio Settings > Secrets. Skipped cleanly when absent.',
    },
    {
      id: 'openrouter',
      providerName: 'OpenRouter (Free Models)',
      role: 'Multi-LLM Council fallback #5 (free-tier Llama / Gemma models)',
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
  provider: 'meta' | 'openai' | 'grok' | 'groq' | 'openrouter';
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

  if (params.expectJson && params.provider !== 'openrouter' && params.provider !== 'meta') {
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
 *   2. Gemini (Google Key #1: gemini-4-hydrogen -> gemini-3.1-flash-lite; Google Key #2 if present)
 *   3. OpenAI (gpt-4o-mini)
 *   4. Grok / xAI (grok-4.3, paid) and Groq free tier (llama-3.3-70b-versatile, GROQ_API_KEY)
 *   5. OpenRouter free router + free models (openrouter/free, gemma-4-31b-it:free, nemotron-3.5-lightning:free)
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
  const metaFirst = Boolean(metaKeyEarly && !hasImages);

  const googleKeys: Array<{ label: string; key: string }> = [];
  const k1 = resolveGoogleKeyPrimary(keySource);
  if (k1) googleKeys.push({ label: 'Google Key #1', key: k1 });
  const k2 = resolveGoogleKeySecondary(keySource);
  if (k2 && k2 !== k1) googleKeys.push({ label: 'Google Key #2', key: k2 });
  if (googleKeys.length === 0) notConfigured.push('gemini: skipped (no Google key configured)');

  const addCompatible = (provider: 'meta' | 'openai' | 'grok' | 'groq' | 'openrouter', url: string, apiKey: string, model: string, extraHeaders?: Record<string, string>) => {
    steps.push({
      id: `${provider}/${model}`,
      provider,
      model,
      keyGroup: provider,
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
    for (const model of [GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL]) {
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
    if (metaKey && !hasImages && !metaFirst) addCompatible('meta', META_MODEL_API_CHAT_URL, metaKey, META_MODEL_API_MODEL);
    else if (!metaKey) notConfigured.push(`meta/${META_MODEL_API_MODEL}: skipped (no MODEL_API_KEY — optional paid provider)`);

    const openaiKey = readNonEmptyEnv('OPENAI_API_KEY');
    if (openaiKey) addCompatible('openai', 'https://api.openai.com/v1/chat/completions', openaiKey, OPENAI_FALLBACK_MODEL);
    else notConfigured.push(`openai/${OPENAI_FALLBACK_MODEL}: skipped (no OPENAI_API_KEY)`);

    const grokKey = readNonEmptyEnv('XAI_API_KEY') ?? readNonEmptyEnv('GROK_API_KEY');
    if (grokKey && !hasImages) addCompatible('grok', 'https://api.x.ai/v1/chat/completions', grokKey, GROK_FALLBACK_MODEL);
    else if (!grokKey) notConfigured.push(`grok/${GROK_FALLBACK_MODEL}: skipped (no XAI_API_KEY/GROK_API_KEY)`);

    const groqKey = readNonEmptyEnv('GROQ_API_KEY');
    if (groqKey && !hasImages) addCompatible('groq', GROQ_CHAT_URL, groqKey, GROQ_FREE_MODEL);
    else if (!groqKey) notConfigured.push(`groq/${GROQ_FREE_MODEL}: skipped (no GROQ_API_KEY — free tier, console.groq.com/keys)`);

    const openRouterKey = readNonEmptyEnv('OPENROUTER_API_KEY');
    if (openRouterKey && !hasImages) {
      for (const freeModel of OPENROUTER_FREE_MODELS) {
        addCompatible('openrouter', 'https://openrouter.ai/api/v1/chat/completions', openRouterKey, freeModel, {
          'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
          'X-Title': 'ProofCut Creator Studio',
        });
      }
    } else if (!openRouterKey) notConfigured.push('openrouter/free: skipped (no OPENROUTER_API_KEY)');
  }

  try {
    const { result, record } = await runStageWithFallbackChain<StepOutput>({
      stage: params.stage ?? 'LLM call',
      steps,
      // PLACEHOLDER until a baseline exists: three attempt windows per stage.
      deadlineMs: timeoutMs * 2,
      attemptTimeoutMs: timeoutMs,
      maxRetries: 1,
      stopGroupOn429: true,
      breaker,
      overloadMessage: FAILURE_MODE_26.userMessage,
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
    };
  } catch (err) {
    if (!(err instanceof StageChainError)) throw err;
    throw new StageChainError(
      `All configured Multi-LLM providers failed or were unavailable. ${err.message} ${notConfigured.join(' | ')}`.trim(),
      err.record
    );
  }
}
