import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { callMultiLlmChain, fallbackSeatVerified, providerHealth } from './multiLlm';
import { createQuotaBudget } from './quotaBudget';
import { PANEL_DAY_CAPS, PANEL_DAY_RESERVE, panelDayEnv, panelReserveCheck } from './panelQuota';

// 17 Dec 2026 panel failure simulation (dry/mock, zero quota):
// grounding 429 + script OK + cadence retry died on OpenRouter 503
// timeout + OpenAI no-balance 429, no Gemini seat in retry.
const KEYS = [
  'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'USER_GEMINI_API_KEY', 'GOOGLE_API_KEY_2',
  'GEMINI_API_KEY_2', 'OPENAI_API_KEY', 'OPENROUTER_API_KEY', 'GROQ_API_KEY',
  'MODEL_API_KEY', 'META_MODEL_API_KEY', 'XAI_API_KEY', 'GROK_API_KEY',
  'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID',
  'PROOFCUT_PANEL_VERIFIED_FALLBACKS_ONLY', 'PROOFCUT_VERIFIED_FALLBACKS',
] as const;
const saved = new Map<string, string | undefined>();
beforeEach(() => {
  providerHealth.reset();
  for (const k of KEYS) { saved.set(k, process.env[k]); delete process.env[k]; }
});
afterEach(() => {
  for (const k of KEYS) {
    const v = saved.get(k);
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

describe('17 Dec panel 429 resilience', () => {
  it('panel caps: vision 4 funds stock+eyes x2, tts 2, setup 0, reserve 1', () => {
    // 18 Dec: vision 4 funded 2/cell but a cell burns premise +
    // stock + eyes = 3, so cell 2 eyes was quota-denied blind.
    assert.equal(PANEL_DAY_CAPS.setup, 0);
    assert.equal(PANEL_DAY_CAPS.vision, 4);
    assert.equal(PANEL_DAY_RESERVE, 1);
    assert.equal((Object.values(PANEL_DAY_CAPS) as number[]).reduce((a, b) => a + b, 0), 19);
    assert.equal(panelDayEnv().PROOFCUT_QUOTA_SETUP_CAP, '0');
    assert.equal(panelDayEnv().PROOFCUT_QUOTA_VISION_CAP, '4');
    assert.equal(panelDayEnv().PROOFCUT_QUOTA_RESERVE, '1');
    assert.equal(panelDayEnv().PROOFCUT_PANEL_VERIFIED_FALLBACKS_ONLY, '1');
    const quota = createQuotaBudget({
      stateFile: null,
      config: { totalDaily: 20, reserve: PANEL_DAY_RESERVE, caps: { ...PANEL_DAY_CAPS } },
    });
    // Grounding on panel day: setup lane disabled, denied disclosed
    // for both cells equally, generation untouched, no 429 seat tax.
    assert.equal(quota.trySpend('setup').allowed, false);
    assert.equal(quota.snapshot().lanes.generation.remainingInCap, 8);
    assert.equal(panelReserveCheck(quota.snapshot(), 2).ok, true);
    assert.equal(panelReserveCheck(quota.snapshot(), 2).required.vision, 4);
  });

  it('retry reserve arithmetic: script+retry+repairs fit cell budget 4', () => {
    const quota = createQuotaBudget({
      stateFile: null,
      config: { totalDaily: 20, reserve: PANEL_DAY_RESERVE, caps: { ...PANEL_DAY_CAPS } },
    });
    // Script 1 (floor: next cell 4).
    assert.equal(quota.trySpend('generation', 1, undefined, { protectRemaining: 4 }).allowed, true);
    // Cadence retry protects next cell 4 + stance 1 + first-second 1 = 6;
    // remaining 7 -> allowed (17 Dec bug: floor 7 vs remaining 6 denied).
    assert.equal(quota.trySpend('generation', 1, undefined, { protectRemaining: 6 }).allowed, true);
    // Stance repair protects next cell + first-second = 5; remaining 6.
    assert.equal(quota.trySpend('generation', 1, undefined, { protectRemaining: 5 }).allowed, true);
    // First-second repair protects next cell = 4; remaining 5.
    assert.equal(quota.trySpend('generation', 1, undefined, { protectRemaining: 4 }).allowed, true);
    assert.equal(quota.snapshot().lanes.generation.remainingInCap, 4);
  });

  it('panel day: unverified OpenRouter/OpenAI skipped disclosed, Gemini retry answers', async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-key-123456';
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key-123456';
    process.env.OPENAI_API_KEY = 'test-openai-key-123456';
    process.env.PROOFCUT_PANEL_VERIFIED_FALLBACKS_ONLY = '1';
    let fetches = 0;
    const fetchImpl = (async () => {
      fetches += 1;
      return new Response('{"error":"dead"}', { status: 503 });
    }) as typeof fetch;
    const geminiClientFactory = () => ({
      models: {
        generateContent: async () => ({
          text: '{"ok":true}',
          usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 5 },
        }),
      },
    });
    // Hermetic (18 Dec phantom ledger spend): reservations come
    // from an in-memory budget, never the shared real ledger.
    const quota = createQuotaBudget({
      stateFile: null,
      config: { totalDaily: 20, reserve: PANEL_DAY_RESERVE, caps: { ...PANEL_DAY_CAPS } },
    });
    // Script + retry both answer on Gemini; dead seats never attempted.
    for (let i = 0; i < 2; i++) {
      const res = await callMultiLlmChain({
        prompt: 'script please', expectJson: true, timeoutMs: 2_000,
        fetchImpl, geminiClientFactory,
        reserveAttempt: quota.reserveAttempt('generation'),
      });
      assert.equal(res.provider, 'gemini');
      assert.ok(res.attemptedChain.some((a) => a.includes('openrouter/free: skipped (panel day')));
      assert.ok(res.attemptedChain.some((a) => a.includes('skipped (panel day')));
    }
    assert.equal(fetches, 0);
    assert.equal(fallbackSeatVerified('openai'), false);
    process.env.PROOFCUT_VERIFIED_FALLBACKS = 'openai';
    assert.equal(fallbackSeatVerified('openai'), true);
    assert.equal(fallbackSeatVerified('openrouter'), false);
  });

  it('no-balance 429 benches account 30m, not 60s seat cooling', async () => {
    process.env.OPENAI_API_KEY = 'test-openai-key-123456';
    process.env.PROOFCUT_PANEL_VERIFIED_FALLBACKS_ONLY = '1';
    process.env.PROOFCUT_VERIFIED_FALLBACKS = 'openai';
    const fetchImpl = (async () => new Response(
      JSON.stringify({ error: { message: 'insufficient balance' } }),
      { status: 429, headers: { 'Content-Type': 'application/json' } },
    )) as typeof fetch;
    const quota = createQuotaBudget({
      stateFile: null,
      config: { totalDaily: 20, reserve: PANEL_DAY_RESERVE, caps: { ...PANEL_DAY_CAPS } },
    });
    await assert.rejects(callMultiLlmChain({
      prompt: 'hi', timeoutMs: 2_000, fetchImpl,
      reserveAttempt: quota.reserveAttempt('generation'),
    }));
    const dead = providerHealth.deadEntry('openai');
    assert.ok(dead);
    assert.equal(dead.httpStatus, 402);
    assert.ok(dead.retryAt - dead.rememberedAt >= 29 * 60_000);
  });
});
