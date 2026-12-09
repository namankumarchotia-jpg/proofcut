import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_COST_LIMITS,
  ESTIMATED_FALLBACK_TEXT_STAGE_USD,
  ESTIMATED_REEL_START_USD,
  ESTIMATED_TTS_STAGE_USD,
  calculateStageCost,
  checkCostLimits,
  computeCapProgressPct,
  computeSpendTotals,
  getKeySourceDisplayLabel,
  projectMonthlyCreatorCost,
  sumCostBreakdown,
  summarizeRunModels,
} from './costCalculator';

test('default cost limits use realistic non-blocking values ($0.25/reel, $2.00/day, $5.00/month)', () => {
  assert.equal(DEFAULT_COST_LIMITS.maxPerReelUsd, 0.25);
  assert.equal(DEFAULT_COST_LIMITS.maxDailyUsd, 2.0);
  assert.equal(DEFAULT_COST_LIMITS.maxMonthlyUsd, 5.0);

  const preflight = checkCostLimits({
    spentTodayUsd: 0,
    spentThisMonthUsd: 0,
    currentRunSpentUsd: 0,
    estimatedNextStepUsd: ESTIMATED_REEL_START_USD,
    limits: DEFAULT_COST_LIMITS,
  });
  assert.equal(preflight.allowed, true);
});

test('calculateStageCost bills input, output, thought tokens, and grounding accurately', () => {
  const item = calculateStageCost({
    stage: 'Trend Check',
    model: 'gemini-4-hydrogen',
    inputTokens: 1000,
    outputTokens: 500,
    thoughtTokens: 500,
    groundingRequests: 1,
  });
  assert.equal(item.costUsd, 0.0395);
  assert.equal(item.costInr, 3.3575);
});

test('sumCostBreakdown totals stage costs cleanly', () => {
  const a = calculateStageCost({ stage: 'A', model: 'gemini-4-hydrogen', inputTokens: 2000, outputTokens: 1000 });
  const b = calculateStageCost({ stage: 'B', model: 'gemini-3.8-flash-lite-tts', inputTokens: 100, outputTokens: 1000 });
  const total = sumCostBreakdown([a, b]);
  assert.equal(total.totalCostUsd, 0.01528);
});

test('checkCostLimits blocks BEFORE spending on per-reel cap and names exact cap + setting to change', () => {
  const tightLimits = { maxPerReelUsd: 0.01, maxDailyUsd: 2.0, maxMonthlyUsd: 5.0 };

  const blocked = checkCostLimits({
    spentTodayUsd: 0,
    spentThisMonthUsd: 0,
    currentRunSpentUsd: 0,
    estimatedNextStepUsd: ESTIMATED_REEL_START_USD,
    limits: tightLimits,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.blockedBy, 'per_reel');
  assert.equal(blocked.capUsd, 0.01);
  assert.equal(blocked.projectedUsd, ESTIMATED_REEL_START_USD);
  assert.equal(blocked.settingLabel, 'Max Cost / Reel (USD)');
  assert.match(blocked.reason ?? '', /Max Cost \/ Reel/i);
  assert.match(blocked.reason ?? '', /\$0\.01/);
  assert.match(blocked.reason ?? '', /Setup & Health/i);
});

test('fallback model and TTS stages cannot exceed the per-reel cap mid-run', () => {
  const limits = { maxPerReelUsd: 0.25, maxDailyUsd: 2.0, maxMonthlyUsd: 5.0 };

  // Suppose earlier stages already spent $0.244; fallback text stage ($0.008) would push to $0.252 > $0.25
  const fallbackCheck = checkCostLimits({
    spentTodayUsd: 0.244,
    spentThisMonthUsd: 0.244,
    currentRunSpentUsd: 0.244,
    estimatedNextStepUsd: ESTIMATED_FALLBACK_TEXT_STAGE_USD,
    limits,
  });
  assert.equal(fallbackCheck.allowed, false);
  assert.equal(fallbackCheck.blockedBy, 'per_reel');
  assert.equal(fallbackCheck.projectedUsd, 0.252);

  // Suppose earlier stages spent $0.240; TTS ($0.015) would push to $0.255 > $0.25
  const ttsCheck = checkCostLimits({
    spentTodayUsd: 0.24,
    spentThisMonthUsd: 0.24,
    currentRunSpentUsd: 0.24,
    estimatedNextStepUsd: ESTIMATED_TTS_STAGE_USD,
    limits,
  });
  assert.equal(ttsCheck.allowed, false);
  assert.equal(ttsCheck.blockedBy, 'per_reel');
});

test('daily cap stops new runs before spending', () => {
  const limits = { maxPerReelUsd: 0.25, maxDailyUsd: 2.0, maxMonthlyUsd: 5.0 };

  const ok = checkCostLimits({
    spentTodayUsd: 1.95,
    spentThisMonthUsd: 1.95,
    currentRunSpentUsd: 0,
    estimatedNextStepUsd: 0.03,
    limits,
  });
  assert.equal(ok.allowed, true);

  const blocked = checkCostLimits({
    spentTodayUsd: 1.98,
    spentThisMonthUsd: 1.98,
    currentRunSpentUsd: 0,
    estimatedNextStepUsd: 0.03,
    limits,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.blockedBy, 'daily');
  assert.equal(blocked.capUsd, 2.0);
  assert.equal(blocked.settingLabel, 'Max Daily Cost (USD)');
  assert.match(blocked.reason ?? '', /Max Daily Cost/i);
});

test('monthly cap stops new runs before spending', () => {
  const limits = { maxPerReelUsd: 0.25, maxDailyUsd: 2.0, maxMonthlyUsd: 5.0 };

  const overMonth = checkCostLimits({
    spentTodayUsd: 0.05,
    spentThisMonthUsd: 4.98,
    currentRunSpentUsd: 0,
    estimatedNextStepUsd: 0.03,
    limits,
  });
  assert.equal(overMonth.allowed, false);
  assert.equal(overMonth.blockedBy, 'monthly');
  assert.equal(overMonth.capUsd, 5.0);
  assert.equal(overMonth.settingLabel, 'Max Monthly Cost (USD)');
  assert.match(overMonth.reason ?? '', /Max Monthly Cost/i);
});

test('computeSpendTotals separates today spend and month-to-date spend cleanly', () => {
  const log = [
    { timestamp: '2026-12-05T21:00:00.000Z', costUsd: 0.005733 },
    { timestamp: '2026-12-05T18:00:00.000Z', costUsd: 0.01 },
    { timestamp: '2026-12-02T10:00:00.000Z', costUsd: 0.25 },
    { timestamp: '2026-11-30T23:59:00.000Z', costUsd: 1.5 },
  ];
  const totals = computeSpendTotals(log, '2026-12-05T22:00:00.000Z');
  assert.equal(totals.todayKey, '2026-12-05');
  assert.equal(totals.monthKey, '2026-12');
  assert.equal(totals.todaySpentUsd, 0.015733);
  assert.equal(totals.monthSpentUsd, 0.265733);
  assert.equal(computeCapProgressPct(2.5, 5.0), 50);
  assert.equal(computeCapProgressPct(9.0, 5.0), 100);
});

test('key source label and model summary format clearly', () => {
  assert.match(getKeySourceDisplayLabel('platform'), /Platform Gemini Key/i);
  assert.match(getKeySourceDisplayLabel('user_env'), /USER_GEMINI_API_KEY/);
  const summary = summarizeRunModels([
    calculateStageCost({ stage: 'S2', model: 'gemini-3.1-flash-lite', inputTokens: 100, outputTokens: 50 }),
    calculateStageCost({ stage: 'S3', model: 'gemini-3.8-flash-lite-tts', inputTokens: 20, outputTokens: 50 }),
    calculateStageCost({ stage: 'S4', model: 'gemini-3.1-flash-lite', inputTokens: 100, outputTokens: 50 }),
  ]);
  assert.equal(summary, 'gemini-3.1-flash-lite + gemini-3.8-flash-lite-tts');
});

test('projectMonthlyCreatorCost calculates gross-margin floor price at 4x cost', () => {
  const p = projectMonthlyCreatorCost({
    avgCostPerReelUsd: 0.05,
    reelsPerMonth: 20,
    inboxDraftsPerMonth: 100,
    avgCostPerInboxDraftUsd: 0.002,
    hostingOverheadPerCreatorUsd: 1.8,
  });
  assert.equal(p.monthlyUsd, 3.0);
  assert.equal(p.suggestedFloorPriceUsd, 12.0);
});

test('free seats cost $0 and unknown models are never priced at Gemini rates', () => {
  for (const [provider, model] of [
    ['groq', 'openai/gpt-oss-120b'],
    ['groq', 'openai/gpt-oss-20b'],
    ['cloudflare', '@cf/openai/gpt-oss-20b'],
    ['openrouter', 'openrouter/free'],
    ['openrouter', 'google/gemma-4-31b-it:free'],
  ] as const) {
    const item = calculateStageCost({ stage: 'S', provider, model, inputTokens: 100_000, outputTokens: 50_000 });
    assert.equal(item.costUsd, 0, `${provider}/${model} must be $0`);
    assert.equal(item.errorMessage, undefined);
  }
  // Paid models with no rate card: unknown stays unknown ($0 + named gap),
  // not silently billed as gemini-4-hydrogen.
  for (const [provider, model] of [['meta', 'muse-spark-1.3'], ['grok', 'grok-4.3']] as const) {
    const item = calculateStageCost({ stage: 'S', provider, model, inputTokens: 100_000, outputTokens: 50_000 });
    assert.equal(item.costUsd, 0, `${provider}/${model} unknown rate must not invent spend`);
    assert.match(item.errorMessage ?? '', /Cost unknown/);
  }
});
