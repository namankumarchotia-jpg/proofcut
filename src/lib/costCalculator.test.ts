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
  resolveModelRate,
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

// Batch 27 regression: batch26 defect 1 — NaN/Infinity/negative cost
// numbers failed open (allowed past any cap, NaN totals, $NaN).
import { formatInr, formatUsd } from './costCalculator';

test('checkCostLimits blocks corrupt spent/estimate/limits instead of failing open', () => {
  const limits = { maxPerReelUsd: 0.25, maxDailyUsd: 2, maxMonthlyUsd: 5 };
  const cases = [
    { spentThisMonthUsd: 999, estimatedNextStepUsd: NaN, limits },
    { spentThisMonthUsd: NaN, estimatedNextStepUsd: 999, limits },
    { spentThisMonthUsd: Infinity, estimatedNextStepUsd: 0.01, limits },
    { spentThisMonthUsd: -1, estimatedNextStepUsd: 0.01, limits },
    { spentThisMonthUsd: 4.99, estimatedNextStepUsd: -100, limits },
    { spentThisMonthUsd: 0, estimatedNextStepUsd: Infinity, limits },
    { spentTodayUsd: NaN, spentThisMonthUsd: 0, estimatedNextStepUsd: 0.01, limits },
    { currentRunSpentUsd: NaN, spentThisMonthUsd: 0, estimatedNextStepUsd: 0.01, limits },
    { spentThisMonthUsd: 0, estimatedNextStepUsd: 0.01, limits: { maxPerReelUsd: NaN, maxDailyUsd: NaN, maxMonthlyUsd: NaN } },
    { spentThisMonthUsd: 0, estimatedNextStepUsd: 0.01, limits: { maxPerReelUsd: -1, maxDailyUsd: 2, maxMonthlyUsd: 5 } },
    { spentThisMonthUsd: 0, estimatedNextStepUsd: 0.01, limits: { maxPerReelUsd: Infinity, maxDailyUsd: 2, maxMonthlyUsd: 5 } },
  ];
  for (const c of cases) {
    // Explicit zero spend for the fields each case is not probing:
    // omitted spend now blocks on its own (batch33), which would
    // otherwise mask the corrupt field under test.
    const r = checkCostLimits({ spentTodayUsd: 0, currentRunSpentUsd: 0, ...c });
    assert.equal(r.allowed, false, JSON.stringify(c));
    assert.equal(r.blockedBy, 'corrupt_input');
    assert.match(r.reason ?? '', /Blocked before spending/);
  }
  // Batch 92 flip (batch91 hunt #1): all three caps at 0 used to
  // allow ANY spend silently — now an explicit caps_disabled
  // block. A single 0 still disables only that period's cap.
  const allZero = checkCostLimits({ spentTodayUsd: 999, spentThisMonthUsd: 999, currentRunSpentUsd: 0, estimatedNextStepUsd: 1, limits: { maxPerReelUsd: 0, maxDailyUsd: 0, maxMonthlyUsd: 0 } });
  assert.equal(allZero.allowed, false);
  assert.equal(allZero.blockedBy, 'caps_disabled');
  assert.equal(
    checkCostLimits({ spentTodayUsd: 999, spentThisMonthUsd: 999, currentRunSpentUsd: 0, estimatedNextStepUsd: 1, limits: { maxPerReelUsd: 0, maxDailyUsd: 0, maxMonthlyUsd: 5000 } }).allowed,
    true
  );
  assert.equal(checkCostLimits({ spentTodayUsd: 1, spentThisMonthUsd: 1, currentRunSpentUsd: 0, estimatedNextStepUsd: 0.01, limits }).allowed, true);
});

test('calculateStageCost never records NaN/Infinity/negative-derived cost', () => {
  for (const bad of [NaN, Infinity, -Infinity, -500]) {
    const item = calculateStageCost({ stage: 'S', model: 'gemini-3.5-flash', inputTokens: bad, outputTokens: 100 });
    assert.ok(Number.isFinite(item.costUsd) && item.costUsd >= 0, String(bad));
    assert.equal(item.inputTokens, 0);
    assert.match(item.errorMessage ?? '', /Cost corrupt.*lower bound/);
  }
  const est = calculateStageCost({ stage: 'S', model: 'gemini-3.5-flash', inputTokens: 10, estimatedBeforeUsd: NaN, durationMs: -1 });
  assert.equal(est.estimatedBeforeUsd, undefined);
  assert.equal(est.durationMs, undefined);
  assert.match(est.errorMessage ?? '', /Cost corrupt/);
});

test('sumCostBreakdown with a corrupt stage is unmeasured, not a silent lower bound', () => {
  const good = calculateStageCost({ stage: 'A', model: 'gemini-3.5-flash', inputTokens: 1000 });
  const corrupt = { ...good, stage: 'B', costUsd: NaN };
  const total = sumCostBreakdown([good, corrupt]);
  assert.ok(Number.isNaN(total.totalCostUsd));
  assert.equal(total.corruptStageCount, 1);
  assert.equal(total.isLowerBound, true);
  // And that NaN total blocks the next preflight instead of allowing it.
  assert.equal(
    checkCostLimits({ spentTodayUsd: total.totalCostUsd, spentThisMonthUsd: total.totalCostUsd, currentRunSpentUsd: 0, estimatedNextStepUsd: 0.01, limits: DEFAULT_COST_LIMITS }).allowed,
    false
  );
  const clean = sumCostBreakdown([good]);
  assert.equal(clean.corruptStageCount, 0);
  assert.equal(clean.isLowerBound, false);
});

test('computeSpendTotals: invalid now / corrupt in-period cost reads unmeasured, not $0', () => {
  const log = [{ timestamp: '2026-12-05T10:00:00.000Z', costUsd: 0.5 }];
  const badNow = computeSpendTotals(log, 'not-a-date');
  assert.ok(Number.isNaN(badNow.todaySpentUsd) && Number.isNaN(badNow.monthSpentUsd));
  const corrupt = computeSpendTotals(
    [...log, { timestamp: '2026-12-05T11:00:00.000Z', costUsd: NaN }],
    '2026-12-05T22:00:00.000Z'
  );
  assert.ok(Number.isNaN(corrupt.todaySpentUsd) && Number.isNaN(corrupt.monthSpentUsd));
  const negative = computeSpendTotals(
    [{ timestamp: '2026-12-01T11:00:00.000Z', costUsd: -2 }],
    '2026-12-05T22:00:00.000Z'
  );
  assert.ok(Number.isNaN(negative.monthSpentUsd));
  assert.equal(negative.todaySpentUsd, 0);
  // Corrupt cost outside the period does not poison current totals.
  const old = computeSpendTotals(
    [...log, { timestamp: '2026-11-01T11:00:00.000Z', costUsd: NaN }],
    '2026-12-05T22:00:00.000Z'
  );
  assert.equal(old.monthSpentUsd, 0.5);
});

test('cap progress, projection and formatting never emit NaN/negative money', () => {
  assert.equal(computeCapProgressPct(NaN, 5), 100);
  assert.equal(computeCapProgressPct(1, NaN), 100);
  assert.equal(computeCapProgressPct(-1, 5), 100);
  assert.equal(computeCapProgressPct(1, 0), 0); // explicit disabled cap
  const p = projectMonthlyCreatorCost({
    avgCostPerReelUsd: -0.05, reelsPerMonth: 20, inboxDraftsPerMonth: 0,
    avgCostPerInboxDraftUsd: 0, hostingOverheadPerCreatorUsd: 1,
  });
  assert.ok(Number.isNaN(p.monthlyUsd) && Number.isNaN(p.suggestedFloorPriceUsd));
  assert.equal(formatUsd(NaN), '$unknown');
  assert.equal(formatUsd(Infinity), '$unknown');
  assert.equal(formatUsd(-5), '$unknown');
  assert.equal(formatInr(NaN), '₹unknown');
  assert.equal(formatUsd(0), '$0.00');
  assert.equal(formatUsd(1.5), '$1.50');
});

// Batch 33 regressions: batch32 cost defects fixed at source —
// unknown model read as known-free, prototype keys priced NaN,
// omitted spend read as $0, inconsistent period totals passed.
test('batch33: unknown model is never a free seat, whatever the provider', () => {
  for (const [provider, model] of [
    ['openrouter', 'openai/gpt-5-pro'],
    ['groq', 'llama-3.3-70b-versatile'],
    ['cloudflare', '@cf/meta/llama-3.1-8b-instruct'],
    ['openrouter', 'openai/gpt-oss-120b'], // exact free seat is Groq-only
    ['groq', '@cf/openai/gpt-oss-20b'], // exact free seat is Cloudflare-only
    [undefined, 'openai/gpt-oss-120b'],
  ] as const) {
    const r = resolveModelRate(model, provider);
    assert.equal(r.known, false, `${provider}/${model}`);
    assert.equal(r.free, false, `${provider}/${model} must not read free`);
    const item = calculateStageCost({ stage: 'S', provider, model, inputTokens: 100_000 });
    assert.equal(item.costUsd, 0);
    assert.match(item.errorMessage ?? '', /Cost unknown/);
  }
  // Verified exact seats stay known-free. Batch 40: a ':free'
  // suffix alone frees nothing — only catalogued OpenRouter free
  // models on the openrouter provider.
  assert.deepEqual(
    (({ known, free }) => ({ known, free }))(resolveModelRate('openai/gpt-oss-120b', 'groq')),
    { known: true, free: true }
  );
  assert.equal(resolveModelRate('some/model:free', 'openrouter').free, false);
  assert.equal(resolveModelRate('google/gemma-4-31b-it:free', 'openrouter').free, true);
});

test('batch33: prototype-key models are unknown, never NaN-priced', () => {
  for (const model of ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf']) {
    const r = resolveModelRate(model);
    assert.equal(r.known, false, model);
    assert.equal(r.free, false, model);
    const item = calculateStageCost({ stage: 'S', model, inputTokens: 1_000_000, outputTokens: 1_000_000 });
    assert.ok(Number.isFinite(item.costUsd) && item.costUsd === 0, model);
    assert.ok(Number.isFinite(item.costInr), model);
    assert.match(item.errorMessage ?? '', /Cost unknown/);
  }
});

test('batch33: omitted spend fails closed; explicit zero spend passes', () => {
  const limits = { maxPerReelUsd: 0, maxDailyUsd: 0.5, maxMonthlyUsd: 0 };
  // Batch32 pin: this exact call used to allow (daily cap checked
  // against invented $0 today-spend).
  const omitted = checkCostLimits({ spentThisMonthUsd: 0, estimatedNextStepUsd: 0.1, limits });
  assert.equal(omitted.allowed, false);
  assert.equal(omitted.blockedBy, 'corrupt_input');
  assert.match(omitted.reason ?? '', /spentTodayUsd is omitted/);
  const omittedRun = checkCostLimits({ spentTodayUsd: 0, spentThisMonthUsd: 0, estimatedNextStepUsd: 0.1, limits });
  assert.equal(omittedRun.allowed, false);
  assert.match(omittedRun.reason ?? '', /currentRunSpentUsd is omitted/);
  assert.equal(
    checkCostLimits({ spentTodayUsd: 0, spentThisMonthUsd: 0, currentRunSpentUsd: 0, estimatedNextStepUsd: 0.1, limits }).allowed,
    true
  );
});

test('batch33: inconsistent period totals block instead of understating a period', () => {
  const limits = { maxPerReelUsd: 10, maxDailyUsd: 10, maxMonthlyUsd: 10 };
  for (const c of [
    { spentTodayUsd: 100, spentThisMonthUsd: 1, currentRunSpentUsd: 0 },
    { spentTodayUsd: 1, spentThisMonthUsd: 5, currentRunSpentUsd: 2 },
  ]) {
    const r = checkCostLimits({ ...c, estimatedNextStepUsd: 0.1, limits });
    assert.equal(r.allowed, false, JSON.stringify(c));
    assert.equal(r.blockedBy, 'corrupt_input');
    assert.match(r.reason ?? '', /inconsistent/);
  }
});

// Batch 40 regressions: batch39 hunt #5 fixed at source — absurd
// finite values are corrupt, ':free' is seat-only.
test('batch40: 1e308 counts/caps/spend never record or allow absurd figures', () => {
  const huge = calculateStageCost({ stage: 's', model: 'gemini-3.5-flash', inputTokens: 1e308, outputTokens: 1e308, groundingRequests: 1e308, estimatedBeforeUsd: 1e308, durationMs: 1e308 });
  assert.equal(huge.costUsd, 0);
  assert.equal(huge.costInr, 0);
  assert.equal(huge.inputTokens, 0);
  assert.match(huge.errorMessage ?? '', /Cost corrupt.*lower bound/);
  // Boundary values still price normally.
  const atBound = calculateStageCost({ stage: 's', model: 'gemini-3.5-flash', inputTokens: 10_000_000, groundingRequests: 1000 });
  assert.ok(atBound.costUsd > 0 && Number.isFinite(atBound.costInr));
  assert.equal(atBound.errorMessage, undefined);
  const overBound = calculateStageCost({ stage: 's', model: 'gemini-3.5-flash', inputTokens: 10_000_001 });
  assert.match(overBound.errorMessage ?? '', /Cost corrupt/);
  for (const limits of [
    { maxPerReelUsd: 1e308, maxDailyUsd: 2, maxMonthlyUsd: 5 },
    { maxPerReelUsd: 1, maxDailyUsd: 10_001, maxMonthlyUsd: 5 },
  ]) {
    const r = checkCostLimits({ spentTodayUsd: 0, spentThisMonthUsd: 0, currentRunSpentUsd: 0, estimatedNextStepUsd: 0.01, limits });
    assert.equal(r.allowed, false);
    assert.equal(r.blockedBy, 'corrupt_input');
  }
  assert.equal(checkCostLimits({ spentTodayUsd: 1e308, spentThisMonthUsd: 1e308, currentRunSpentUsd: 0, estimatedNextStepUsd: 0.01, limits: DEFAULT_COST_LIMITS }).allowed, false);
  assert.equal(formatUsd(1e308), '$unknown');
  assert.equal(formatInr(1e308), '₹unknown');
  assert.equal(computeCapProgressPct(1, 1e308), 100);
  const proj = projectMonthlyCreatorCost({ avgCostPerReelUsd: 1e308, reelsPerMonth: 20, inboxDraftsPerMonth: 0, avgCostPerInboxDraftUsd: 0, hostingOverheadPerCreatorUsd: 1 });
  assert.ok(Number.isNaN(proj.monthlyUsd));
  const corruptSum = sumCostBreakdown([{ ...atBound, costUsd: 1e308 }]);
  assert.ok(Number.isNaN(corruptSum.totalCostUsd));
  assert.equal(corruptSum.corruptStageCount, 1);
});

test('batch40: :free frees only catalogued OpenRouter models on openrouter', () => {
  for (const [provider, model] of [
    ['openai', 'gpt-5-pro:free'],
    ['openrouter', 'some/model:free'],
    ['openrouter', 'gpt-5-pro:free'],
    ['groq', 'google/gemma-4-31b-it:free'],
    [undefined, 'google/gemma-4-31b-it:free'],
    [undefined, 'openrouter/free'],
    ['openai', 'openrouter/free'],
    [undefined, 'meta-llama/llama-3.3-70b-instruct:free'],
    ['openai', 'meta-llama/llama-3.3-70b-instruct:free'],
    [undefined, 'edge-tts'],
    ['gemini', 'edge-tts'],
  ] as const) {
    const r = resolveModelRate(model, provider);
    assert.equal(r.known, false, `${provider}/${model}`);
    assert.equal(r.free, false, `${provider}/${model} must not read free`);
    const item = calculateStageCost({ stage: 'S', provider, model, inputTokens: 1000 });
    assert.match(item.errorMessage ?? '', /Cost unknown/, `${provider}/${model}`);
  }
  for (const [provider, model] of [
    ['openrouter', 'openrouter/free'],
    ['openrouter', 'google/gemma-4-31b-it:free'],
    ['openrouter', 'nvidia/nemotron-3.5-lightning:free'],
    ['openrouter', 'meta-llama/llama-3.3-70b-instruct:free'],
    ['edge_tts', 'edge-tts'],
  ] as const) {
    assert.deepEqual(
      (({ known, free }) => ({ known, free }))(resolveModelRate(model, provider)),
      { known: true, free: true },
      `${provider}/${model}`
    );
  }
});

test('batch40: spend totals reject garbage/future timestamps and absurd costs', () => {
  const now = '2026-12-14T12:00:00Z';
  for (const ev of [
    { timestamp: '2026-12-14T99:99:99Z', costUsd: 5 },
    { timestamp: '2026-12-14garbage', costUsd: 5 },
    { timestamp: '2026-12-14T13:00:00Z', costUsd: 5 },
    { timestamp: '2027-01-01T00:00:00Z', costUsd: 5 },
    { timestamp: '2026-12-14T10:00:00Z', costUsd: 1e308 },
  ]) {
    const t = computeSpendTotals([ev], now);
    assert.ok(Number.isNaN(t.todaySpentUsd), JSON.stringify(ev));
    assert.ok(Number.isNaN(t.monthSpentUsd), JSON.stringify(ev));
  }
  const ok = computeSpendTotals([{ timestamp: '2026-12-14T10:00:00Z', costUsd: 5 }], now);
  assert.equal(ok.todaySpentUsd, 5);
  // Null-safe summary + unknown key source.
  assert.equal(summarizeRunModels([null, undefined] as never), 'No model calls recorded');
  assert.match(getKeySourceDisplayLabel('bogus' as never), /Unknown key source/);
  assert.match(getKeySourceDisplayLabel(undefined), /Unknown key source/);
});
