import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { GeminiKeySource, LlmProviderId, ProviderKeyPresence } from '../src/types/studio';

export const GEMINI_PRIMARY_MODEL = 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
export const OPENAI_FALLBACK_MODEL = 'gpt-4o-mini';
export const GROK_FALLBACK_MODEL = 'grok-3-mini';
export const OPENROUTER_FREE_MODELS = [
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemma-3-27b-it:free',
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
  const openai = Boolean(readNonEmptyEnv('OPENAI_API_KEY'));
  const grok = Boolean(readNonEmptyEnv('XAI_API_KEY') || readNonEmptyEnv('GROK_API_KEY'));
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
      id: 'openai',
      providerName: 'OpenAI',
      role: 'Multi-LLM Council fallback #2 (gpt-4o-mini text & vision)',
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
      role: 'Multi-LLM Council fallback #3 (grok-3-mini)',
      envVarsChecked: ['XAI_API_KEY', 'GROK_API_KEY'],
      present: grok,
      covers: ['Clip ranking / council fallback', 'Hook & caption rewrites'],
      howToConfigure: grok
        ? 'Present in server runtime environment.'
        : 'Add XAI_API_KEY (or GROK_API_KEY) in AI Studio Settings > Secrets (or local .env on desktop) and restart.',
    },
    {
      id: 'openrouter',
      providerName: 'OpenRouter (Free Models)',
      role: 'Multi-LLM Council fallback #4 (free-tier Llama / Gemma models)',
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
  provider: 'openai' | 'grok' | 'openrouter';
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

  if (params.expectJson && params.provider !== 'openrouter') {
    payload.response_format = { type: 'json_object' };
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

  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const text = data.choices?.[0]?.message?.content?.trim() ?? '';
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
}

/**
 * Multi-LLM Fallback Chain:
 *   1. Gemini (Google Key #1: gemini-4-hydrogen -> gemini-3.1-flash-lite; Google Key #2 if present)
 *   2. OpenAI (gpt-4o-mini)
 *   3. Grok / xAI (grok-3-mini)
 *   4. OpenRouter Free Models (llama-3.3-70b-instruct:free, gemma-3-27b-it:free)
 *
 * Every attempted model and reason is logged in attemptedChain (zero API key characters ever logged).
 */
export async function callMultiLlmChain(params: {
  prompt: string;
  keySource?: GeminiKeySource;
  expectJson?: boolean;
  geminiResponseSchema?: unknown;
  timeoutMs?: number;
  imageParts?: Array<{ mimeType: string; dataBase64: string }>;
}): Promise<MultiLlmResult> {
  const startAll = Date.now();
  const timeoutMs = params.timeoutMs ?? 24_000;
  const keySource = params.keySource ?? 'platform';
  const attemptedChain: string[] = [];
  const failureNotes: string[] = [];

  const googleKeys: Array<{ label: string; key: string }> = [];
  const k1 = resolveGoogleKeyPrimary(keySource);
  if (k1) googleKeys.push({ label: 'Google Key #1', key: k1 });
  const k2 = resolveGoogleKeySecondary(keySource);
  if (k2 && k2 !== k1) googleKeys.push({ label: 'Google Key #2', key: k2 });

  // 1. Gemini (Google) — Primary then Flash-Lite fallback
  if (googleKeys.length === 0) {
    attemptedChain.push('gemini: skipped (no Google key configured)');
    failureNotes.push('Google Gemini key not present in server environment.');
  } else {
    for (const gk of googleKeys) {
      const ai = makeGeminiClient(gk.key);
      for (const model of [GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL]) {
        const label = `gemini/${model} (${gk.label})`;
        try {
          const contents =
            params.imageParts && params.imageParts.length > 0
              ? {
                  parts: [
                    ...params.imageParts.map((img) => ({
                      inlineData: { mimeType: img.mimeType, data: img.dataBase64 },
                    })),
                    { text: params.prompt },
                  ],
                }
              : params.prompt;

          const config: Record<string, unknown> = {};
          if (model === GEMINI_PRIMARY_MODEL) {
            config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }
          if (params.expectJson) {
            config.responseMimeType = 'application/json';
            if (params.geminiResponseSchema) {
              config.responseSchema = params.geminiResponseSchema;
            }
          }

          const res = await Promise.race([
            ai.models.generateContent({ model, contents, config }),
            new Promise<never>((_r, reject) =>
              setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs)
            ),
          ]);

          const text = (res.text ?? '').trim();
          if (!text) throw new Error(`${label} returned empty response.`);

          attemptedChain.push(`${label}: OK`);
          const usedFallback = failureNotes.length > 0 || model !== GEMINI_PRIMARY_MODEL;
          return {
            text,
            provider: 'gemini',
            model,
            attemptedChain,
            usedFallback,
            fallbackSummary: usedFallback ? failureNotes.join(' -> ') : undefined,
            inputTokens: res.usageMetadata?.promptTokenCount ?? 0,
            outputTokens: res.usageMetadata?.candidatesTokenCount ?? 0,
            thoughtTokens: res.usageMetadata?.thoughtsTokenCount ?? 0,
            elapsedMs: Date.now() - startAll,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const is429 = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
          const shortErr = is429
            ? `${label} hit HTTP 429 quota/rate limit`
            : `${label} failed (${msg.replace(/\s+/g, ' ').slice(0, 140)})`;
          attemptedChain.push(`${label}: FAIL (${is429 ? 'HTTP 429' : 'error'})`);
          failureNotes.push(shortErr);
        }
      }
    }
  }

  // 2. OpenAI fallback (text + vision)
  const openaiKey = readNonEmptyEnv('OPENAI_API_KEY');
  if (openaiKey) {
    const label = `openai/${OPENAI_FALLBACK_MODEL}`;
    try {
      const res = await callOpenAiCompatibleChat({
        provider: 'openai',
        url: 'https://api.openai.com/v1/chat/completions',
        apiKey: openaiKey,
        model: OPENAI_FALLBACK_MODEL,
        prompt: params.prompt,
        expectJson: params.expectJson,
        timeoutMs,
        imageParts: params.imageParts,
      });
      attemptedChain.push(`${label}: OK`);
      return {
        text: res.text,
        provider: 'openai',
        model: OPENAI_FALLBACK_MODEL,
        attemptedChain,
        usedFallback: true,
        fallbackSummary: `${failureNotes.join(' -> ')} -> switched cleanly to OpenAI (${OPENAI_FALLBACK_MODEL}).`,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        thoughtTokens: 0,
        elapsedMs: Date.now() - startAll,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      attemptedChain.push(`${label}: FAIL`);
      failureNotes.push(msg);
    }
  } else {
    attemptedChain.push(`openai/${OPENAI_FALLBACK_MODEL}: skipped (no OPENAI_API_KEY)`);
  }

  // 3. Grok / xAI fallback (text)
  const grokKey = readNonEmptyEnv('XAI_API_KEY') ?? readNonEmptyEnv('GROK_API_KEY');
  if (grokKey && (!params.imageParts || params.imageParts.length === 0)) {
    const label = `grok/${GROK_FALLBACK_MODEL}`;
    try {
      const res = await callOpenAiCompatibleChat({
        provider: 'grok',
        url: 'https://api.x.ai/v1/chat/completions',
        apiKey: grokKey,
        model: GROK_FALLBACK_MODEL,
        prompt: params.prompt,
        expectJson: params.expectJson,
        timeoutMs,
      });
      attemptedChain.push(`${label}: OK`);
      return {
        text: res.text,
        provider: 'grok',
        model: GROK_FALLBACK_MODEL,
        attemptedChain,
        usedFallback: true,
        fallbackSummary: `${failureNotes.join(' -> ')} -> switched cleanly to Grok (${GROK_FALLBACK_MODEL}).`,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        thoughtTokens: 0,
        elapsedMs: Date.now() - startAll,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      attemptedChain.push(`${label}: FAIL`);
      failureNotes.push(msg);
    }
  } else if (!grokKey) {
    attemptedChain.push(`grok/${GROK_FALLBACK_MODEL}: skipped (no XAI_API_KEY/GROK_API_KEY)`);
  }

  // 4. OpenRouter Free Models fallback (text)
  const openRouterKey = readNonEmptyEnv('OPENROUTER_API_KEY');
  if (openRouterKey && (!params.imageParts || params.imageParts.length === 0)) {
    for (const freeModel of OPENROUTER_FREE_MODELS) {
      const label = `openrouter/${freeModel}`;
      try {
        const res = await callOpenAiCompatibleChat({
          provider: 'openrouter',
          url: 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: openRouterKey,
          model: freeModel,
          prompt: params.prompt,
          expectJson: params.expectJson,
          timeoutMs,
          extraHeaders: {
            'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
            'X-Title': 'ProofCut Creator Studio',
          },
        });
        attemptedChain.push(`${label}: OK`);
        return {
          text: res.text,
          provider: 'openrouter',
          model: freeModel,
          attemptedChain,
          usedFallback: true,
          fallbackSummary: `${failureNotes.join(' -> ')} -> switched cleanly to OpenRouter Free (${freeModel}).`,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          thoughtTokens: 0,
          elapsedMs: Date.now() - startAll,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        attemptedChain.push(`${label}: FAIL`);
        failureNotes.push(msg);
      }
    }
  } else if (!openRouterKey) {
    attemptedChain.push('openrouter/free: skipped (no OPENROUTER_API_KEY)');
  }

  throw new Error(
    `All configured Multi-LLM providers failed or were unavailable. Chain tried: ${attemptedChain.join(' | ')}. Details: ${failureNotes.join('; ')}`
  );
}
