import type { CostLimits, GeminiKeySource, StageCostBreakdown } from '../types/studio';
import { captionHasSensitivePattern } from './captionRules';
import { hasUnsafeClaimText } from './proofCard';

export const USD_TO_INR_RATE = 85.0;

// Batch 58 (batch57 hunt #6): model/stage/error text is screened
// for guarantee/injection/clearance as well as sensitive patterns
// — summarizeRunModels previously echoed a phone+guarantee+
// injection model string verbatim into the run summary.
// Batch 92 (batch91 hunt #1): spelled-digit phones, mathematical-
// digit phones and leet guarantee / rights-clear prose previously
// survived in errorMessage verbatim. Screen on an NFKC digit-folded
// copy (math digits fold via NFKC) plus spelled/leet patterns.
const COST_DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66,
  0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0,
  0xf20, 0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80,
  0x1a90, 0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900,
  0xa9d0, 0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0,
  0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0,
  0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50,
  0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldCostDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of COST_DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED_PHONE_COST =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const unsafeCostText = (v: unknown): boolean => {
  if (typeof v !== 'string') return false;
  const folded = foldCostDigits(v);
  return captionHasSensitivePattern(v) || captionHasSensitivePattern(folded)
    || hasUnsafeClaimText(v) || SPELLED_PHONE_COST.test(v)
    || /guarantee[ds]?|guar[a4]nteed|gu[a4]r[a4]ntee/i.test(folded)
    || /\b(all[-\s]rights[-\s]cleared|rights[-\s]cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i.test(folded)
    || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(v);
};
/** Model ids are single tokens: '@cf/openai/gpt-oss-20b', 'gemini-3.5-flash'. */
const MODEL_ID = /^@?[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/;
const cleanModelId = (v: unknown): v is string =>
  typeof v === 'string' && MODEL_ID.test(v) && !unsafeCostText(v);

/**
 * Sensible default cost caps per workspace (token-count estimates, not a payment).
 * Never set per-reel to $0.01 where a normal run silently fails.
 */
// Batch 48A (batch47 hunt #3): cost tables are deep-frozen — a
// mutated cap/rate used to reprice or re-authorise every later run.
export const DEFAULT_COST_LIMITS: CostLimits = Object.freeze({
  maxPerReelUsd: 0.25,
  maxDailyUsd: 2.0,
  maxMonthlyUsd: 5.0,
});

/**
 * Conservative pre-flight and stage estimates used BEFORE calling Gemini APIs.
 */
export const ESTIMATED_REEL_START_USD = 0.03;
export const ESTIMATED_TEXT_STAGE_USD = 0.012;
export const ESTIMATED_FALLBACK_TEXT_STAGE_USD = 0.008;
export const ESTIMATED_TTS_STAGE_USD = 0.015;

/**
 * Batch 27 source fix (batch26 defect 1): a cost amount is usable only
 * when finite and non-negative. NaN/Infinity/negative values are corrupt
 * records, not $0 and not "cap disabled" — every entry point below
 * fails closed on them instead of letting Math.max(0, NaN) === NaN make
 * every `>` cap comparison false (allowed:true past any spend).
 */
export function isValidCostAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/**
 * Batch 40 sane bounds (batch39 hunt #5): finite is not enough —
 * 1e308 tokens recorded costUsd Infinity / costInr NaN with status
 * 'ok', and a 1e308 cap projected Infinity. Every money/count field
 * now also has a generous-but-sane ceiling; past it the record is
 * corrupt (disclosed / fail-closed), never an exact figure. Bounds
 * sit far above real ProofCut stages (context windows ~1M tokens,
 * caps default $0.25/$2/$5) so legitimate records never trip them.
 */
export const MAX_TOKENS_PER_STAGE = 10_000_000;
export const MAX_GROUNDING_REQUESTS_PER_STAGE = 1_000;
export const MAX_STAGE_COST_USD = 10_000;
export const MAX_COST_LIMIT_USD = 10_000;
export const MAX_SPEND_USD = 1_000_000;
export const MAX_COST_INR = 100_000_000;
export const MAX_STAGE_DURATION_MS = 24 * 60 * 60 * 1000;

/** Finite, non-negative AND within the sane ceiling for its field. */
export function isSaneCostAmount(value: unknown, max: number = MAX_SPEND_USD): value is number {
  return isValidCostAmount(value) && value <= max;
}

export interface ModelRateCard {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  groundingPerRequestUsd: number;
  sourceNote: string;
}

/**
 * Conservative commercial Paid-Tier rate estimates used for measured cost accounting.
 * Exact token counts come directly from Gemini API response.usageMetadata.
 */
export const MODEL_RATES: Record<string, ModelRateCard> = {
  'gemini-4-hydrogen': {
    inputPerMillionUsd: 0.75,
    outputPerMillionUsd: 3.75,
    groundingPerRequestUsd: 0.035,
    sourceNote: 'Paid-tier Flash-class rate card + Search Grounding per-request estimate (verify in GCP billing console before pricing)',
  },
  'gemini-3.8-flash-lite-tts': {
    inputPerMillionUsd: 0.30,
    outputPerMillionUsd: 10.0,
    groundingPerRequestUsd: 0,
    sourceNote: 'Paid-tier Flash-Lite TTS audio output token estimate',
  },
  'gemini-3.1-flash-lite': {
    inputPerMillionUsd: 0.25,
    outputPerMillionUsd: 1.50,
    groundingPerRequestUsd: 0.035,
    sourceNote: 'Paid-tier Flash-Lite rate card',
  },
  'gemini-3.5-flash': {
    inputPerMillionUsd: 0.30,
    outputPerMillionUsd: 2.50,
    groundingPerRequestUsd: 0.035,
    sourceNote: 'Paid-tier Flash rate estimate; audio-understanding ears lane',
  },
  'gemini-3.5-transcribe': {
    inputPerMillionUsd: 0.30,
    outputPerMillionUsd: 1.50,
    groundingPerRequestUsd: 0,
    sourceNote: 'Gemini audio transcription rate estimate',
  },
  'gpt-4o-mini': {
    inputPerMillionUsd: 0.15,
    outputPerMillionUsd: 0.60,
    groundingPerRequestUsd: 0,
    sourceNote: 'OpenAI gpt-4o-mini token rate estimate',
  },
  'grok-3-mini': {
    inputPerMillionUsd: 0.30,
    outputPerMillionUsd: 0.50,
    groundingPerRequestUsd: 0,
    sourceNote: 'xAI Grok mini token rate estimate',
  },
  'meta-llama/llama-3.3-70b-instruct:free': {
    inputPerMillionUsd: 0,
    outputPerMillionUsd: 0,
    groundingPerRequestUsd: 0,
    sourceNote: 'OpenRouter free-tier model ($0.00 token estimate)',
  },
  'google/gemma-3-27b-it:free': {
    inputPerMillionUsd: 0,
    outputPerMillionUsd: 0,
    groundingPerRequestUsd: 0,
    sourceNote: 'OpenRouter free-tier model ($0.00 token estimate)',
  },
  'eleven_multilingual_v2': {
    inputPerMillionUsd: 180.0, // ~$0.18 per 1k chars approximation
    outputPerMillionUsd: 0,
    groundingPerRequestUsd: 0,
    sourceNote: 'ElevenLabs Paid tier character credit estimate',
  },
  'edge-tts': {
    inputPerMillionUsd: 0,
    outputPerMillionUsd: 0,
    groundingPerRequestUsd: 0,
    sourceNote: 'edge-tts free fallback via local CLI to Microsoft online service — not local synthesis ($0.00)',
  },
};

for (const card of Object.values(MODEL_RATES)) Object.freeze(card);
Object.freeze(MODEL_RATES);

export function calculateStageCost(
  params: Parameters<typeof calculateStageCostInner>[0],
): StageCostBreakdown {
  // Batch 92: a throwing getter in params must fail closed as a
  // disclosed unmeasured stage, never throw echoing the value.
  try {
    return calculateStageCostInner(params);
  } catch {
    return {
      stage: '(corrupt stage)', provider: undefined, model: '',
      inputTokens: 0, outputTokens: 0, thoughtTokens: 0,
      groundingRequests: 0, costUsd: 0, costInr: 0, status: 'failed',
      errorMessage: 'Cost corrupt (unreadable input) — recorded $0 lower bound, not an exact cost; repair the usage record before trusting caps or totals.',
    };
  }
}

function calculateStageCostInner(params: {
  stage: string;
  provider?: StageCostBreakdown['provider'];
  model: string;
  attemptedChain?: string[];
  estimatedBeforeUsd?: number;
  inputTokens?: number;
  outputTokens?: number;
  thoughtTokens?: number;
  groundingRequests?: number;
  durationMs?: number;
  status?: 'ok' | 'fallback' | 'failed';
  errorMessage?: string;
}): StageCostBreakdown {
  // Never throw on a corrupt params record either: a non-object /
  // non-string stage or model degrades to a disclosed unknown-cost
  // stage instead of bricking the run that is recording it.
  const p = (params && typeof params === 'object' && !Array.isArray(params)
    ? params : {}) as typeof params;
  // Batch 48A: sensitive/over-long/invisible stage or model text is
  // corrupt and withheld from the record, never echoed in errors.
  const cleanLabel = (v: unknown, max: number): v is string =>
    typeof v === 'string' && v.trim().length > 0 && v.length <= max
    && !/[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]/u.test(v)
    && !unsafeCostText(v);
  const stage = cleanLabel(p.stage, 200) ? p.stage : '(corrupt stage)';
  const model = cleanModelId(p.model) ? p.model : '';
  const PROVIDERS: readonly string[] = [
    'gemini', 'meta', 'openai', 'grok', 'groq', 'cloudflare',
    'openrouter', 'sambanova', 'elevenlabs', 'edge_tts', 'local_dsp',
  ];
  const providerOk = p.provider === undefined || PROVIDERS.includes(p.provider);
  const provider = providerOk ? p.provider : undefined;
  const resolved = resolveModelRate(model, provider);
  const rate = resolved.rate;
  // Corrupt counts (NaN/Infinity/negative/absurd — batch40: 1e308
  // tokens) must never record a NaN or Infinity cost that poisons
  // totals and disables caps downstream. The corrupt field records
  // 0 as an explicit lower bound with the corruption named, exactly
  // like an unknown rate — never as an exact measured cost.
  const corruptFields: string[] = [];
  if (stage === '(corrupt stage)' && p.stage !== stage) corruptFields.push('stage');
  if (!model) corruptFields.push('model');
  if (!providerOk) corruptFields.push('provider');
  const cleanCount = (name: string, value: number | undefined, max: number): number => {
    if (value === undefined) return 0;
    // Fractional token counts are corrupt, not silently rounded.
    if (!Number.isInteger(value) || !isSaneCostAmount(value, max)) {
      corruptFields.push(name);
      return 0;
    }
    return value;
  };
  const inputTokens = cleanCount('inputTokens', p.inputTokens, MAX_TOKENS_PER_STAGE);
  const outputTokens = cleanCount('outputTokens', p.outputTokens, MAX_TOKENS_PER_STAGE);
  const thoughtTokens = cleanCount('thoughtTokens', p.thoughtTokens, MAX_TOKENS_PER_STAGE);
  const groundingRequests = cleanCount('groundingRequests', p.groundingRequests, MAX_GROUNDING_REQUESTS_PER_STAGE);
  const estimatedBeforeUsd = isSaneCostAmount(p.estimatedBeforeUsd, MAX_STAGE_COST_USD)
    ? p.estimatedBeforeUsd
    : undefined;
  if (p.estimatedBeforeUsd !== undefined && estimatedBeforeUsd === undefined) {
    corruptFields.push('estimatedBeforeUsd');
  }
  const durationMs = isSaneCostAmount(p.durationMs, MAX_STAGE_DURATION_MS) ? p.durationMs : undefined;
  if (p.durationMs !== undefined && durationMs === undefined) {
    corruptFields.push('durationMs');
  }
  const attemptedChain = Array.isArray(p.attemptedChain)
    ? p.attemptedChain.filter((x): x is string => cleanLabel(x, 200)).slice(0, 50)
    : undefined;
  if (p.attemptedChain !== undefined && attemptedChain?.length !== (p.attemptedChain as unknown[])?.length) {
    corruptFields.push('attemptedChain');
  }
  const status = p.status === 'ok' || p.status === 'fallback' || p.status === 'failed' ? p.status : undefined;
  if (p.status !== undefined && status === undefined) corruptFields.push('status');

  // Reasoning/thought tokens are billed at output rate on Gemini paid tier.
  // Unknown rate fields are NaN (unmeasured, batch 48A): the recorded
  // cost is the explicit $0 lower bound below, never a computed $0
  // that reads as a free seat.
  const billedOutputTokens = outputTokens + thoughtTokens;
  const tokenCostUsd = resolved.known
    ? (inputTokens / 1_000_000) * rate.inputPerMillionUsd +
      (billedOutputTokens / 1_000_000) * rate.outputPerMillionUsd
    : 0;
  const groundingCostUsd = resolved.known
    ? groundingRequests * rate.groundingPerRequestUsd
    : 0;

  // Defence in depth: even with bounded counts, a computed cost past
  // the sane stage ceiling is corrupt, not a figure — record the $0
  // lower bound and name it, so costInr can never come out NaN.
  const rawCostUsd = tokenCostUsd + groundingCostUsd;
  const costSane = isSaneCostAmount(rawCostUsd, MAX_STAGE_COST_USD);
  if (!costSane) corruptFields.push('computedCostUsd');
  const costUsd = costSane ? roundCurrency(rawCostUsd, 6) : 0;
  const costInr = roundCurrency(costUsd * USD_TO_INR_RATE, 4);

  // Batch 48A: a corrupt or unknown-rate cost record is never
  // status 'ok' at $0 (the stage may have run; its COST record
  // failed). Explicit fallback/failed caller status is preserved.
  const costRecordOk = resolved.known && corruptFields.length === 0;
  return {
    stage,
    provider,
    model,
    attemptedChain,
    estimatedBeforeUsd,
    inputTokens,
    outputTokens,
    thoughtTokens,
    groundingRequests,
    durationMs,
    costUsd,
    costInr,
    status: costRecordOk ? (status ?? 'ok') : (status === 'fallback' || status === 'failed' ? status : 'failed'),
    // Unknown rate: recorded as $0 with the gap named, never priced at an
    // unrelated model's rate and never presented as a free seat
    // (resolveModelRate reports known:false/free:false; the strict
    // batch32 gate blocks unknown models before spend unless the
    // caller attests a free seat).
    errorMessage: [
      typeof p.errorMessage === 'string' && !unsafeCostText(p.errorMessage)
        ? p.errorMessage.slice(0, 1000)
        : typeof p.errorMessage === 'string'
          ? 'Caller error message withheld: sensitive/guarantee/injection pattern.'
          : undefined,
      corruptFields.length
        ? `Cost corrupt (${corruptFields.join(', ')}) — recorded $0 lower bound, not an exact cost; repair the usage record before trusting caps or totals.`
        : undefined,
      resolved.known
        ? undefined
        : `Cost unknown for model ${model || '(missing/withheld)'}${provider ? ` via ${provider}` : ''} — cost unmeasured, recorded $0 lower bound only, never free and not estimated.`,
    ]
      .filter(Boolean)
      .join(' ') || undefined,
  };
}

const FREE_RATE: ModelRateCard = Object.freeze({
  inputPerMillionUsd: 0,
  outputPerMillionUsd: 0,
  groundingPerRequestUsd: 0,
  sourceNote: 'Verified free tier seat ($0.00)',
});
/**
 * Batch 48A: unknown is NaN/unmeasured, never the $0 free-seat card.
 * Callers that price from rate fields get NaN (fail-closed), and the
 * source note can never be quoted as "Free tier seat".
 */
const UNKNOWN_RATE: ModelRateCard = Object.freeze({
  inputPerMillionUsd: NaN,
  outputPerMillionUsd: NaN,
  groundingPerRequestUsd: NaN,
  sourceNote: 'Unknown model rate — cost unmeasured, never free',
});

/**
 * Exact provider+model seats verified free in this product (multiLlm
 * free-fallback chain). A provider name alone never makes a model
 * free: Groq/Cloudflare/OpenRouter all sell paid models too, and the
 * same model id can be paid on another provider (e.g. gpt-oss on
 * OpenRouter without the ':free' variant), so the provider must match.
 */
const KNOWN_FREE_SEAT_LIST: readonly string[] = Object.freeze([
  'groq:openai/gpt-oss-120b',
  'groq:openai/gpt-oss-20b',
  'cloudflare:@cf/openai/gpt-oss-20b',
  'edge_tts:edge-tts',
]);

/**
 * Batch 40 (batch39 hunt #5): a ':free' suffix alone freed ANY model
 * on ANY provider ('gpt-5-pro:free' via openai, 'some/model:free'
 * via openrouter) — paid spend recorded $0 and caps never tripped.
 * ':free' is an OpenRouter catalogue variant, so it frees only the
 * exact catalogued free models below AND only on the openrouter
 * provider. Keep in sync with OPENROUTER_FREE_MODELS in
 * server/multiLlm.ts (the two legacy rate-card ids stay listed: if
 * an old record names them on OpenRouter they were $0 seats).
 * Anything else ending ':free' is UNKNOWN, never free.
 */
const KNOWN_OPENROUTER_FREE_MODEL_LIST: readonly string[] = Object.freeze([
  'openrouter/free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemma-3-27b-it:free',
]);
/** Snapshot for readers; pricing reads the frozen list above, so
 *  mutating this set can never free a model (batch 48A). */
export const KNOWN_OPENROUTER_FREE_MODELS: ReadonlySet<string> =
  new Set(KNOWN_OPENROUTER_FREE_MODEL_LIST);

/** True only for an exact verified free provider+model seat. */
export function isKnownFreeSeat(model: unknown, provider?: unknown): boolean {
  if (typeof model !== 'string' || typeof provider !== 'string') return false;
  if (provider === 'openrouter' && KNOWN_OPENROUTER_FREE_MODEL_LIST.includes(model)) return true;
  return KNOWN_FREE_SEAT_LIST.includes(`${provider}:${model}`);
}

/**
 * Rate lookup that never invents a price (batch33 source fix for the
 * batch32 cost defects): a model is priced only from its own rate
 * card, recognised as an explicit free seat ($0), or reported
 * UNKNOWN — known:false, free:false. Unknown is never free: batch32
 * pinned every openrouter/groq/cloudflare model (e.g. a paid
 * 'openai/gpt-5-pro' via OpenRouter) resolving known+free, so paid
 * spend recorded $0 and caps could never trip. Prototype keys
 * ('constructor', 'toString', '__proto__') are not rate cards: the
 * old bare `MODEL_RATES[model]` lookup returned inherited Object
 * members and priced them as NaN.
 */
/**
 * Batch 92 (batch91 hunt #1): a rate card is bound to its provider.
 * gemini-3.5-flash via openrouter previously priced at the Gemini
 * card status ok. An explicit provider that does not own the card
 * reads UNKNOWN (unmeasured), never the other provider's price.
 * Provider omitted keeps the legacy implied-provider pricing for
 * existing call sites that record Gemini stages without a provider
 * field (residual: omitted is unbound, explicit mismatch is not).
 */
const RATE_CARD_PROVIDER: Record<string, string> = Object.freeze({
  'gemini-4-hydrogen': 'gemini',
  'gemini-3.8-flash-lite-tts': 'gemini',
  'gemini-3.1-flash-lite': 'gemini',
  'gemini-3.5-flash': 'gemini',
  'gemini-3.5-transcribe': 'gemini',
  'gpt-4o-mini': 'openai',
  'grok-3-mini': 'grok',
  'meta-llama/llama-3.3-70b-instruct:free': 'openrouter',
  'google/gemma-3-27b-it:free': 'openrouter',
  'eleven_multilingual_v2': 'elevenlabs',
  'edge-tts': 'edge_tts',
});

export function resolveModelRate(
  model: string,
  provider?: StageCostBreakdown['provider']
): { rate: ModelRateCard; known: boolean; free: boolean } {
  if (!cleanModelId(model)) {
    return { rate: UNKNOWN_RATE, known: false, free: false };
  }
  if (Object.prototype.hasOwnProperty.call(MODEL_RATES, model)) {
    const boundProvider = RATE_CARD_PROVIDER[model];
    if (provider !== undefined && boundProvider !== undefined
      && provider !== boundProvider) {
      return { rate: UNKNOWN_RATE, known: false, free: false };
    }
    const card = MODEL_RATES[model];
    if (
      card &&
      isSaneCostAmount(card.inputPerMillionUsd, 100_000) &&
      isSaneCostAmount(card.outputPerMillionUsd, 100_000) &&
      isSaneCostAmount(card.groundingPerRequestUsd, 1_000)
    ) {
      const free = card.inputPerMillionUsd === 0 && card.outputPerMillionUsd === 0 && card.groundingPerRequestUsd === 0;
      // A $0 rate card is a free SEAT, not a free model id: the
      // ':free' cards are OpenRouter seats and 'edge-tts' is the
      // edge_tts seat (local CLI, Microsoft online synthesis). On any
      // other (or no) provider the same id is unknown — never
      // known+free (batch40).
      if (free && !isKnownFreeSeat(model, provider)) {
        return { rate: UNKNOWN_RATE, known: false, free: false };
      }
      return { rate: card, known: true, free };
    }
    // A corrupt/absurd rate card is unknown, never priced from its fields.
    return { rate: UNKNOWN_RATE, known: false, free: false };
  }
  // Exact verified free seats only (catalogued OpenRouter ':free'
  // models on openrouter, Groq/Cloudflare gpt-oss, edge-tts via local CLI).
  // A ':free' suffix on anything else is unknown, not free.
  if (isKnownFreeSeat(model, provider)) return { rate: FREE_RATE, known: true, free: true };
  return { rate: UNKNOWN_RATE, known: false, free: false };
}

export function sumCostBreakdown(
  items: StageCostBreakdown[],
): ReturnType<typeof sumCostBreakdownInner> {
  // Batch 92: throwing getters fail closed unmeasured, never echo.
  try {
    return sumCostBreakdownInner(items);
  } catch {
    return { totalCostUsd: NaN, totalCostInr: NaN, corruptStageCount: 1, isLowerBound: true };
  }
}

function sumCostBreakdownInner(items: StageCostBreakdown[]): {
  totalCostUsd: number;
  totalCostInr: number;
  /** Stages whose recorded cost was NaN/Infinity/negative. */
  corruptStageCount: number;
  /** True when the total cannot be presented as exact (corrupt stage). */
  isLowerBound: boolean;
} {
  const list = Array.isArray(items) ? items : [];
  // Absurd stage costs (1e308) are corrupt too, and an absurdly long
  // breakdown cannot be totalled honestly in one pass.
  // Batch 48A: an unknown-rate/corrupt stage recorded at the $0
  // lower bound (status failed + named error) also makes the total
  // unmeasured — summing it as $0 presented a lower bound as exact.
  // Batch 92 (batch91 hunt #1): an empty breakdown and a forged
  // failed/unknown-rate $0 stage previously read as exact $0
  // isLowerBound:false. No stages = unmeasured, and a failed $0
  // stage (or any unknown-rate/unmeasured wording) is a lower
  // bound, never an exact free total.
  const corruptStageCount = list.filter((item) =>
    !isSaneCostAmount(item?.costUsd, MAX_STAGE_COST_USD)
    || /cost (corrupt|unknown)|unknown rate|rate unknown|unmeasured|lower bound/i
      .test(typeof item?.errorMessage === 'string' ? item.errorMessage : '')
    || (item?.status === 'failed' && item?.costUsd === 0)).length;
  if (corruptStageCount > 0 || !Array.isArray(items)
    || list.length === 0 || list.length > 100_000) {
    // Fail closed: a corrupt stage makes the total unmeasured (NaN),
    // so checkCostLimits blocks on it and formatUsd reads "unknown".
    // Silently dropping the stage would present a lower bound as exact
    // and let spend continue under the caps.
    return { totalCostUsd: NaN, totalCostInr: NaN, corruptStageCount, isLowerBound: true };
  }
  const totalUsd = list.reduce((acc, item) => acc + item.costUsd, 0);
  if (!isSaneCostAmount(totalUsd, MAX_SPEND_USD)) {
    return { totalCostUsd: NaN, totalCostInr: NaN, corruptStageCount: 0, isLowerBound: true };
  }
  const roundedUsd = roundCurrency(totalUsd, 6);
  return {
    totalCostUsd: roundedUsd,
    totalCostInr: roundCurrency(roundedUsd * USD_TO_INR_RATE, 4),
    corruptStageCount: 0,
    isLowerBound: false,
  };
}

export interface CostCapCheckResult {
  allowed: boolean;
  blockedBy?: 'per_reel' | 'daily' | 'monthly' | 'corrupt_input' | 'caps_disabled';
  capUsd?: number;
  projectedUsd?: number;
  estimatedStepUsd?: number;
  settingLabel?: string;
  reason?: string;
}

/**
 * Enforces hard per-reel, daily, and monthly cost estimates BEFORE spending.
 * Always names the exact cap, projected cost, and which setting to adjust.
 */
export function checkCostLimits(
  params: Parameters<typeof checkCostLimitsInner>[0],
): CostCapCheckResult {
  // Batch 92: throwing getters block corrupt_input, never throw
  // echoing the corrupt value into a reason or an exception.
  try {
    return checkCostLimitsInner(params);
  } catch {
    return {
      allowed: false, blockedBy: 'corrupt_input',
      settingLabel: 'Cost record (repair required)',
      reason: 'Blocked before spending: the cost record is unreadable (corrupt input withheld) — a corrupt or unmeasured cost number cannot be checked against any cap. Repair the cost record or reset the caps in Setup & Health; spend stays blocked until then. Nothing was charged.',
    };
  }
}

function checkCostLimitsInner(params: {
  /**
   * Required at runtime (batch33): omitted spend fails closed.
   * Typed optional only so legacy call sites that omit a field still
   * compile — they now block with blockedBy 'corrupt_input' instead
   * of silently reading unknown spend as $0. Pass an explicit 0 when
   * nothing has been spent.
   */
  spentTodayUsd?: number;
  spentThisMonthUsd: number;
  /** Required at runtime; see spentTodayUsd. */
  currentRunSpentUsd?: number;
  estimatedNextStepUsd: number;
  limits: CostLimits;
}): CostCapCheckResult {
  // Fail closed on corrupt OR omitted numbers BEFORE any cap
  // comparison: NaN made every `>` false (allowed past $999 spent),
  // a negative estimate manufactured headroom, a NaN/negative limit
  // read as "disabled", and omitted spentToday/currentRun read as $0
  // (batch32: daily/per-reel caps checked against invented zero
  // spend). Unknown spend is not zero spend. An explicit limit of
  // exactly 0 disables that single cap only; ALL three at 0 is
  // the explicit caps_disabled block below (batch 92), never a
  // silent allow past any spend.
  // Batch 40: absurd-but-finite values are corrupt too — a 1e308
  // cap projected Infinity and a 1e308 spend formatted as a figure.
  // A single explicit-0 cap is disabled for that period only;
  // all three at 0 blocks as caps_disabled (batch 92). Past
  // MAX_COST_LIMIT_USD a cap is a
  // forged/corrupt record, not a setting.
  const fields: Array<[string, unknown, number]> = [
    ['spentTodayUsd', params?.spentTodayUsd, MAX_SPEND_USD],
    ['spentThisMonthUsd', params?.spentThisMonthUsd, MAX_SPEND_USD],
    ['currentRunSpentUsd', params?.currentRunSpentUsd, MAX_SPEND_USD],
    ['estimatedNextStepUsd', params?.estimatedNextStepUsd, MAX_STAGE_COST_USD],
    ['maxPerReelUsd', params?.limits?.maxPerReelUsd, MAX_COST_LIMIT_USD],
    ['maxDailyUsd', params?.limits?.maxDailyUsd, MAX_COST_LIMIT_USD],
    ['maxMonthlyUsd', params?.limits?.maxMonthlyUsd, MAX_COST_LIMIT_USD],
  ];
  for (const [name, value, max] of fields) {
    if (!isSaneCostAmount(value, max)) {
      return {
        allowed: false,
        blockedBy: 'corrupt_input',
        settingLabel: 'Cost record (repair required)',
        reason: `Blocked before spending: ${name} is ${value === undefined ? 'omitted (unknown spend is not $0 — pass an explicit 0 if nothing was spent)' : 'corrupt (value withheld)'} — a corrupt or unmeasured cost number cannot be checked against any cap. Repair the cost record or reset the caps in Setup & Health; spend stays blocked until then. Nothing was charged.`,
      };
    }
  }
  const currentRun = params.currentRunSpentUsd as number;
  const est = params.estimatedNextStepUsd;
  const todaySpent = params.spentTodayUsd as number;
  const monthSpent = params.spentThisMonthUsd;

  // Period totals must nest (run ⊆ today ⊆ month). Inconsistent
  // totals are a corrupt record (batch32 guard, now at source):
  // checking caps against them would understate at least one period.
  if (monthSpent + 1e-9 < todaySpent || todaySpent + 1e-9 < currentRun) {
    return {
      allowed: false,
      blockedBy: 'corrupt_input',
      settingLabel: 'Cost record (repair required)',
      reason: `Blocked before spending: period spend totals are inconsistent (current run ${formatUsd(currentRun)}, today ${formatUsd(todaySpent)}, this month ${formatUsd(monthSpent)} — a shorter period cannot exceed a longer one). Repair the cost record; spend stays blocked until then. Nothing was charged.`,
    };
  }

  // Batch 92 (batch91 hunt #1): all three caps at 0 previously
  // allowed ANY spend silently. That is an explicit disclosed
  // disabled state, not authorisation: spend blocks until at
  // least one real cap is set. A single 0 still disables only
  // that period's cap.
  if (params.limits.maxPerReelUsd === 0
    && params.limits.maxDailyUsd === 0
    && params.limits.maxMonthlyUsd === 0) {
    return {
      allowed: false,
      blockedBy: 'caps_disabled',
      capUsd: 0,
      projectedUsd: roundCurrency(currentRun + est, 6),
      estimatedStepUsd: est,
      settingLabel: 'Cost caps (all disabled)',
      reason: 'Blocked before spending: all three cost caps are $0 (caps disabled) — disabled caps do not authorise uncapped spend. Set at least one real cap (Max Cost / Reel, Max Daily Cost or Max Monthly Cost) in Setup & Health; spend stays blocked until then. Nothing was charged.',
    };
  }

  // Batch 92: compare the UNROUNDED projection to the cap — a
  // sub-micro overage (0.2500004 vs a 0.25 cap) previously
  // rounded to the cap and allowed. 1e-12 absorbs binary float
  // error only (0.1 + 0.15), never a real overage.
  const projectedReel = roundCurrency(currentRun + est, 6);
  if (params.limits.maxPerReelUsd > 0
    && currentRun + est > params.limits.maxPerReelUsd + 1e-12) {
    return {
      allowed: false,
      blockedBy: 'per_reel',
      capUsd: params.limits.maxPerReelUsd,
      projectedUsd: projectedReel,
      estimatedStepUsd: est,
      settingLabel: 'Max Cost / Reel (USD)',
      reason: `Blocked before spending by Max Cost / Reel cap: projected ${formatUsd(projectedReel)} (estimated next step ${formatUsd(est)}) exceeds your ${formatUsd(params.limits.maxPerReelUsd)}/reel cap. Change "Max Cost / Reel (USD)" in Setup & Health or Runs & Results.`,
    };
  }

  const projectedDay = roundCurrency(todaySpent + est, 6);
  if (params.limits.maxDailyUsd > 0
    && todaySpent + est > params.limits.maxDailyUsd + 1e-12) {
    return {
      allowed: false,
      blockedBy: 'daily',
      capUsd: params.limits.maxDailyUsd,
      projectedUsd: projectedDay,
      estimatedStepUsd: est,
      settingLabel: 'Max Daily Cost (USD)',
      reason: `Blocked before spending by Max Daily Cost cap: projected today spend ${formatUsd(projectedDay)} (today ${formatUsd(todaySpent)} + est. ${formatUsd(est)}) exceeds your ${formatUsd(params.limits.maxDailyUsd)}/day cap. Change "Max Daily Cost (USD)" in Setup & Health or Runs & Results.`,
    };
  }

  const projectedMonth = roundCurrency(monthSpent + est, 6);
  if (params.limits.maxMonthlyUsd > 0
    && monthSpent + est > params.limits.maxMonthlyUsd + 1e-12) {
    return {
      allowed: false,
      blockedBy: 'monthly',
      capUsd: params.limits.maxMonthlyUsd,
      projectedUsd: projectedMonth,
      estimatedStepUsd: est,
      settingLabel: 'Max Monthly Cost (USD)',
      reason: `Blocked before spending by Max Monthly Cost cap: projected month spend ${formatUsd(projectedMonth)} (MTD ${formatUsd(monthSpent)} + est. ${formatUsd(est)}) exceeds your ${formatUsd(params.limits.maxMonthlyUsd)}/month cap. Change "Max Monthly Cost (USD)" in Setup & Health or Runs & Results.`,
    };
  }

  return { allowed: true };
}

/** True for a real calendar date prefix YYYY-MM-DD (rejects 2026-13-40). */
function isRealDatePrefix(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/**
 * Batch 40: a spend timestamp must be a whole valid ISO datetime,
 * not just a date prefix — '2026-12-14T99:99:99Z' and
 * '2026-12-14garbage' previously counted by prefix. Date-only is
 * accepted (period assignment is still exact); any time part must
 * be in-range with an explicit zone.
 */
function isStrictSpendTimestamp(value: unknown): value is string {
  if (!isRealDatePrefix(value)) return false;
  if (value.length === 10) return true;
  const m = /^\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2}):(\d{2})(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!m) return false;
  const [hh, mm, ss] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (hh > 23 || mm > 59 || ss > 60) return false;
  // Batch 92: an absurd UTC offset (+99:99) is corrupt spelling,
  // not a timezone.
  const off = /([+-])(\d{2}):(\d{2})$/.exec(value);
  if (off && (Number(off[2]) > 14 || Number(off[3]) > 59)) return false;
  return Number.isFinite(Date.parse(value));
}

export function computeSpendTotals(
  auditLog: Array<{ timestamp: string; costUsd: number }>,
  nowIso: string = new Date().toISOString()
): {
  todayKey: string;
  monthKey: string;
  todaySpentUsd: number;
  monthSpentUsd: number;
  todaySpentInr: number;
  monthSpentInr: number;
} {
  // Batch 92: throwing getters in the log fail closed unmeasured.
  try {
    return computeSpendTotalsInner(auditLog, nowIso);
  } catch {
    return {
      todayKey: '', monthKey: '',
      todaySpentUsd: NaN, monthSpentUsd: NaN,
      todaySpentInr: NaN, monthSpentInr: NaN,
    };
  }
}

function computeSpendTotalsInner(
  auditLog: Array<{ timestamp: string; costUsd: number }>,
  nowIso: string,
): ReturnType<typeof computeSpendTotals> {
  const unmeasured = {
    todayKey: '', monthKey: '',
    todaySpentUsd: NaN, monthSpentUsd: NaN,
    todaySpentInr: NaN, monthSpentInr: NaN,
  };
  // An unparseable "now" previously produced $0 today/month (string
  // slices matching nothing) — caps then allowed spend. Unmeasured
  // spend reads NaN so checkCostLimits blocks and formatUsd says
  // "unknown"; it is never presented as $0 spent.
  // Batch 92 (batch91 hunt #1): the caller clock is also bounded
  // to a sane range — a 2999 "now" read $0 today/month over real
  // spend, so caps allowed. Periods are assigned by INSTANT in
  // one declared timezone (UTC), never by string prefix: the same
  // instant spelled +05:30 or Z counts in the same period.
  if (!isStrictSpendTimestamp(nowIso)) return unmeasured;
  const nowMs = Date.parse(
    nowIso.length === 10 ? `${nowIso}T23:59:59Z` : nowIso);
  const CLOCK_MIN_MS = Date.UTC(2020, 0, 1);
  if (!Number.isFinite(nowMs) || nowMs < CLOCK_MIN_MS
    || nowMs > Date.now() + 5 * 60_000) return unmeasured;
  const nowDate = new Date(nowMs);
  const todayKey = nowDate.toISOString().slice(0, 10); // UTC YYYY-MM-DD
  const monthKey = todayKey.slice(0, 7); // UTC YYYY-MM

  let todaySum = 0;
  let monthSum = 0;
  let todayCorrupt = false;
  let monthCorrupt = false;
  for (const ev of Array.isArray(auditLog) ? auditLog : []) {
    const ts = ev?.timestamp;
    if (!isStrictSpendTimestamp(ts)) {
      // Cannot assign this event to a period; if it carried (or may
      // have carried) spend, period totals are unmeasured, not $0.
      if (ev?.costUsd !== 0) {
        todayCorrupt = true;
        monthCorrupt = true;
      }
      continue;
    }
    const evMs = Date.parse(ts.length === 10 ? `${ts}T00:00:00Z` : ts);
    // Future-dated spend (beyond clock skew) is a corrupt record:
    // it has not happened, so no period total containing it is exact.
    if (ev.costUsd !== 0 && evMs > nowMs + 5 * 60_000) {
      todayCorrupt = true;
      monthCorrupt = true;
      continue;
    }
    const evKey = new Date(evMs).toISOString().slice(0, 10);
    const inMonth = evKey.startsWith(monthKey);
    const inToday = evKey === todayKey;
    if (!inMonth && !inToday) continue;
    if (!isSaneCostAmount(ev.costUsd, MAX_SPEND_USD)) {
      // NaN/Infinity/negative/absurd cost inside the period:
      // previously skipped via `Number(cost) || 0`, understating spend.
      if (inMonth) monthCorrupt = true;
      if (inToday) todayCorrupt = true;
      continue;
    }
    if (inMonth) monthSum += ev.costUsd;
    if (inToday) todaySum += ev.costUsd;
  }
  if (!Array.isArray(auditLog) || auditLog.length > 100_000
      || !isSaneCostAmount(todaySum, MAX_SPEND_USD) || !isSaneCostAmount(monthSum, MAX_SPEND_USD)) {
    todayCorrupt = true;
    monthCorrupt = true;
  }

  const todaySpentUsd = todayCorrupt ? NaN : roundCurrency(todaySum, 6);
  const monthSpentUsd = monthCorrupt ? NaN : roundCurrency(monthSum, 6);

  return {
    todayKey,
    monthKey,
    todaySpentUsd,
    monthSpentUsd,
    todaySpentInr: roundCurrency(todaySpentUsd * USD_TO_INR_RATE, 2),
    monthSpentInr: roundCurrency(monthSpentUsd * USD_TO_INR_RATE, 2),
  };
}

export function computeCapProgressPct(spentUsd: number, capUsd: number): number {
  // Corrupt/absurd spent/cap reads as a full bar (blocked), never
  // NaN and never 0%. An explicit cap of exactly 0 still means
  // "disabled".
  if (!isSaneCostAmount(spentUsd, MAX_SPEND_USD) || !isSaneCostAmount(capUsd, MAX_COST_LIMIT_USD)) return 100;
  if (capUsd === 0) return 0;
  const raw = (spentUsd / capUsd) * 100;
  return Math.min(100, Math.round(raw * 10) / 10);
}

export function getKeySourceDisplayLabel(source?: GeminiKeySource): string {
  if (source === 'user_env') return 'My Own Local Key (USER_GEMINI_API_KEY)';
  if (source === 'platform') return 'Platform Gemini Key (GEMINI_API_KEY)';
  // Batch 40: a corrupt/omitted source is unknown — labelling it the
  // platform key invents which key paid.
  return 'Unknown key source (corrupt or unrecorded)';
}

export function summarizeRunModels(costBreakdown: StageCostBreakdown[]): string {
  if (!Array.isArray(costBreakdown) || costBreakdown.length === 0) return 'No model calls recorded';
  const models: string[] = [];
  let withheld = false;
  for (const st of costBreakdown.slice(0, 1000)) {
    const model = (st as StageCostBreakdown | null)?.model;
    if (cleanModelId(model)) {
      if (!models.includes(model)) models.push(model);
    } else if (typeof model === 'string' && (model as string).trim()) {
      withheld = true; // corrupt/unsafe model text, never echoed
    }
  }
  if (withheld) models.push('(withheld model)');
  return models.length ? models.join(' + ') : 'No model calls recorded';
}

export function projectMonthlyCreatorCost(params: {
  avgCostPerReelUsd: number;
  reelsPerMonth: number;
  inboxDraftsPerMonth: number;
  avgCostPerInboxDraftUsd: number;
  hostingOverheadPerCreatorUsd: number;
}): { monthlyUsd: number; monthlyInr: number; suggestedFloorPriceUsd: number; suggestedFloorPriceInr: number } {
  // Any corrupt/absurd input (negative average previously yielded a
  // negative suggested floor price; 1e308 yielded Infinity) makes
  // the projection unmeasured, not cheap and not a figure.
  const bounded: Array<[unknown, number]> = [
    [params?.avgCostPerReelUsd, MAX_STAGE_COST_USD],
    [params?.reelsPerMonth, 1_000_000],
    [params?.inboxDraftsPerMonth, 1_000_000],
    [params?.avgCostPerInboxDraftUsd, MAX_STAGE_COST_USD],
    [params?.hostingOverheadPerCreatorUsd, MAX_SPEND_USD],
  ];
  if (!bounded.every(([v, max]) => isSaneCostAmount(v, max))) {
    return {
      monthlyUsd: NaN,
      monthlyInr: NaN,
      suggestedFloorPriceUsd: NaN,
      suggestedFloorPriceInr: NaN,
    };
  }
  const variableUsd =
    params.avgCostPerReelUsd * params.reelsPerMonth +
    params.avgCostPerInboxDraftUsd * params.inboxDraftsPerMonth;
  const rawMonthlyUsd = variableUsd + params.hostingOverheadPerCreatorUsd;
  if (!isSaneCostAmount(rawMonthlyUsd, 1_000_000_000)) {
    return {
      monthlyUsd: NaN,
      monthlyInr: NaN,
      suggestedFloorPriceUsd: NaN,
      suggestedFloorPriceInr: NaN,
    };
  }
  const monthlyUsd = roundCurrency(rawMonthlyUsd, 2);
  const suggestedFloorPriceUsd = roundCurrency(monthlyUsd * 4, 2);
  return {
    monthlyUsd,
    monthlyInr: roundCurrency(monthlyUsd * USD_TO_INR_RATE, 0),
    suggestedFloorPriceUsd,
    suggestedFloorPriceInr: roundCurrency(suggestedFloorPriceUsd * USD_TO_INR_RATE, 0),
  };
}

export function roundCurrency(value: number, decimals: number): number {
  // Absurd magnitudes are unmeasured, not figures: rounding 1e308
  // previously produced Infinity downstream (costInr NaN).
  if (!Number.isFinite(value) || Math.abs(value) > 1e12
      || !Number.isInteger(decimals) || decimals < 0 || decimals > 10) {
    return NaN;
  }
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Corrupt/absurd amounts read "unknown" — never "$NaN"/"$1e+308". */
export function formatUsd(value: number): string {
  if (!isSaneCostAmount(value, MAX_SPEND_USD)) return '$unknown';
  if (value === 0) return '$0.00';
  if (value < 0.01) return `$${value.toFixed(6)}`;
  return `$${value.toFixed(2)}`;
}

export function formatInr(value: number): string {
  if (!isSaneCostAmount(value, MAX_COST_INR)) return '₹unknown';
  if (value === 0) return '₹0.00';
  return `₹${value.toFixed(2)}`;
}
