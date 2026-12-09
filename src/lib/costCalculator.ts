import type { CostLimits, GeminiKeySource, StageCostBreakdown } from '../types/studio';

export const USD_TO_INR_RATE = 85.0;

/**
 * Sensible default cost caps per workspace (token-count estimates, not a payment).
 * Never set per-reel to $0.01 where a normal run silently fails.
 */
export const DEFAULT_COST_LIMITS: CostLimits = {
  maxPerReelUsd: 0.25,
  maxDailyUsd: 2.0,
  maxMonthlyUsd: 5.0,
};

/**
 * Conservative pre-flight and stage estimates used BEFORE calling Gemini APIs.
 */
export const ESTIMATED_REEL_START_USD = 0.03;
export const ESTIMATED_TEXT_STAGE_USD = 0.012;
export const ESTIMATED_FALLBACK_TEXT_STAGE_USD = 0.008;
export const ESTIMATED_TTS_STAGE_USD = 0.015;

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
    sourceNote: 'Free local edge-tts fallback ($0.00)',
  },
};

export function calculateStageCost(params: {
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
  const resolved = resolveModelRate(params.model, params.provider);
  const rate = resolved.rate;
  const inputTokens = Math.max(0, Math.round(params.inputTokens ?? 0));
  const outputTokens = Math.max(0, Math.round(params.outputTokens ?? 0));
  const thoughtTokens = Math.max(0, Math.round(params.thoughtTokens ?? 0));
  const groundingRequests = Math.max(0, Math.round(params.groundingRequests ?? 0));

  // Reasoning/thought tokens are billed at output rate on Gemini paid tier.
  const billedOutputTokens = outputTokens + thoughtTokens;
  const tokenCostUsd =
    (inputTokens / 1_000_000) * rate.inputPerMillionUsd +
    (billedOutputTokens / 1_000_000) * rate.outputPerMillionUsd;
  const groundingCostUsd = groundingRequests * rate.groundingPerRequestUsd;

  const costUsd = roundCurrency(tokenCostUsd + groundingCostUsd, 6);
  const costInr = roundCurrency(costUsd * USD_TO_INR_RATE, 4);

  return {
    stage: params.stage,
    provider: params.provider,
    model: params.model,
    attemptedChain: params.attemptedChain,
    estimatedBeforeUsd: params.estimatedBeforeUsd,
    inputTokens,
    outputTokens,
    thoughtTokens,
    groundingRequests,
    durationMs: params.durationMs,
    costUsd,
    costInr,
    status: params.status ?? 'ok',
    // Unknown rate: recorded as $0 with the gap named, never priced at an
    // unrelated model's rate (previously every unknown model — Groq,
    // Cloudflare, OpenRouter free router, Meta, Grok 4.3 — was silently
    // billed at Gemini paid rates, inventing spend and tripping caps).
    errorMessage: resolved.known
      ? params.errorMessage
      : [params.errorMessage, `Cost unknown for model ${params.model} — recorded $0, not estimated.`]
          .filter(Boolean)
          .join(' '),
  };
}

const FREE_RATE: ModelRateCard = {
  inputPerMillionUsd: 0,
  outputPerMillionUsd: 0,
  groundingPerRequestUsd: 0,
  sourceNote: 'Free tier seat ($0.00)',
};

/**
 * Rate lookup that never invents a price: a model is priced only from the
 * rate card, recognised as a free-tier seat ($0), or reported unknown.
 */
export function resolveModelRate(
  model: string,
  provider?: StageCostBreakdown['provider']
): { rate: ModelRateCard; known: boolean; free: boolean } {
  const card = MODEL_RATES[model];
  if (card) return { rate: card, known: true, free: card.inputPerMillionUsd === 0 && card.outputPerMillionUsd === 0 };
  const isFreeSeat =
    model.endsWith(':free') ||
    model === 'openrouter/free' ||
    provider === 'groq' ||
    provider === 'cloudflare' ||
    provider === 'openrouter' ||
    model.startsWith('@cf/') ||
    model.startsWith('openai/gpt-oss-');
  if (isFreeSeat) return { rate: FREE_RATE, known: true, free: true };
  return { rate: FREE_RATE, known: false, free: false };
}

export function sumCostBreakdown(items: StageCostBreakdown[]): { totalCostUsd: number; totalCostInr: number } {
  const totalUsd = items.reduce((acc, item) => acc + item.costUsd, 0);
  const roundedUsd = roundCurrency(totalUsd, 6);
  return {
    totalCostUsd: roundedUsd,
    totalCostInr: roundCurrency(roundedUsd * USD_TO_INR_RATE, 4),
  };
}

export interface CostCapCheckResult {
  allowed: boolean;
  blockedBy?: 'per_reel' | 'daily' | 'monthly';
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
export function checkCostLimits(params: {
  spentTodayUsd?: number;
  spentThisMonthUsd: number;
  currentRunSpentUsd?: number;
  estimatedNextStepUsd: number;
  limits: CostLimits;
}): CostCapCheckResult {
  const currentRun = Math.max(0, params.currentRunSpentUsd ?? 0);
  const est = Math.max(0, params.estimatedNextStepUsd);
  const todaySpent = Math.max(0, params.spentTodayUsd ?? 0);
  const monthSpent = Math.max(0, params.spentThisMonthUsd);

  const projectedReel = roundCurrency(currentRun + est, 6);
  if (params.limits.maxPerReelUsd > 0 && projectedReel > params.limits.maxPerReelUsd) {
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
  if (params.limits.maxDailyUsd > 0 && projectedDay > params.limits.maxDailyUsd) {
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
  if (params.limits.maxMonthlyUsd > 0 && projectedMonth > params.limits.maxMonthlyUsd) {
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
  const todayKey = nowIso.slice(0, 10); // YYYY-MM-DD
  const monthKey = nowIso.slice(0, 7); // YYYY-MM

  let todaySum = 0;
  let monthSum = 0;
  for (const ev of auditLog) {
    const cost = Number(ev.costUsd) || 0;
    if (cost <= 0) continue;
    if (ev.timestamp.startsWith(monthKey)) {
      monthSum += cost;
    }
    if (ev.timestamp.startsWith(todayKey)) {
      todaySum += cost;
    }
  }

  const todaySpentUsd = roundCurrency(todaySum, 6);
  const monthSpentUsd = roundCurrency(monthSum, 6);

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
  if (capUsd <= 0) return 0;
  const raw = (Math.max(0, spentUsd) / capUsd) * 100;
  return Math.min(100, Math.round(raw * 10) / 10);
}

export function getKeySourceDisplayLabel(source?: GeminiKeySource): string {
  if (source === 'user_env') {
    return 'My Own Local Key (USER_GEMINI_API_KEY)';
  }
  return 'Platform Gemini Key (GEMINI_API_KEY)';
}

export function summarizeRunModels(costBreakdown: StageCostBreakdown[]): string {
  if (!costBreakdown || costBreakdown.length === 0) return 'No model calls recorded';
  const models: string[] = [];
  for (const st of costBreakdown) {
    if (st.model && !models.includes(st.model)) {
      models.push(st.model);
    }
  }
  return models.join(' + ');
}

export function projectMonthlyCreatorCost(params: {
  avgCostPerReelUsd: number;
  reelsPerMonth: number;
  inboxDraftsPerMonth: number;
  avgCostPerInboxDraftUsd: number;
  hostingOverheadPerCreatorUsd: number;
}): { monthlyUsd: number; monthlyInr: number; suggestedFloorPriceUsd: number; suggestedFloorPriceInr: number } {
  const variableUsd =
    params.avgCostPerReelUsd * Math.max(0, params.reelsPerMonth) +
    params.avgCostPerInboxDraftUsd * Math.max(0, params.inboxDraftsPerMonth);
  const monthlyUsd = roundCurrency(variableUsd + Math.max(0, params.hostingOverheadPerCreatorUsd), 2);
  const suggestedFloorPriceUsd = roundCurrency(monthlyUsd * 4, 2);
  return {
    monthlyUsd,
    monthlyInr: roundCurrency(monthlyUsd * USD_TO_INR_RATE, 0),
    suggestedFloorPriceUsd,
    suggestedFloorPriceInr: roundCurrency(suggestedFloorPriceUsd * USD_TO_INR_RATE, 0),
  };
}

export function roundCurrency(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatUsd(value: number): string {
  if (value === 0) return '$0.00';
  if (value < 0.01) return `$${value.toFixed(6)}`;
  return `$${value.toFixed(2)}`;
}

export function formatInr(value: number): string {
  if (value === 0) return '₹0.00';
  return `₹${value.toFixed(2)}`;
}
