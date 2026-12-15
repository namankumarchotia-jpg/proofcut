/**
 * Batch 18 worker B — vision-lane + generation/critique quota denials
 * honoured in the pipeline, same discipline as ears (batch 17):
 * reserveAttempt before every provider attempt, denial = NO call
 * made, 429 never retries (no key-2 / second-model bypass), auth and
 * transient retries counted against the ledger, reserve never
 * borrowed by capped/cap-only lanes, no spend when the lane doesn't
 * run, every denial disclosed with lane + reason.
 *
 * Mocked only: Gemini client factory + fetch are fakes, quota budgets
 * are in-memory/temp-file. No live API calls, no quota spent.
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { callMultiLlmChain, providerHealth } from './multiLlm';
import { createQuotaBudget, DEFAULT_QUOTA_CONFIG } from './quotaBudget';
import { scoreStockCandidatesWithVision, type VisionCandidate } from './stockVision';
import { runRealEyesAndEarsOnRun } from './eyesAndEars';
import type { CreatorWorkspace, ReelRun } from '../src/types/studio';

const ENV_KEYS = [
  'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'USER_GEMINI_API_KEY', 'GOOGLE_API_KEY_2', 'GEMINI_API_KEY_2',
  'MODEL_API_KEY', 'META_MODEL_API_KEY', 'OPENAI_API_KEY', 'XAI_API_KEY', 'GROK_API_KEY',
  'GROQ_API_KEY', 'OPENROUTER_API_KEY', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID',
] as const;
const saved = new Map<string, string | undefined>();
const realFetch = globalThis.fetch;

beforeEach(() => {
  providerHealth.reset();
  for (const k of ENV_KEYS) { saved.set(k, process.env[k]); delete process.env[k]; }
});
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const k of ENV_KEYS) {
    const v = saved.get(k);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

function okChat(text: string): Response {
  return new Response(
    JSON.stringify({ choices: [{ message: { content: text } }] }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

/** Gemini factory fake: records (key, model) per attempt, delegates outcome. */
function geminiFake(
  handler: (key: string, model: string, callNo: number) => Promise<{ text: string }>
) {
  const calls: Array<{ key: string; model: string }> = [];
  const factory = (apiKey: string) => ({
    models: {
      generateContent: async (req: { model: string }) => {
        calls.push({ key: apiKey, model: req.model });
        return handler(apiKey, req.model, calls.length);
      },
    },
  });
  return { calls, factory };
}

const httpErr = (status: number, msg: string) =>
  Object.assign(new Error(`${status} ${msg}`), { status });

describe('batch18b generation/critique quota denials (multi-LLM chain)', () => {
  it('generation denial = NO Gemini call; non-Gemini seat answers, denial disclosed with lane + reason', async () => {
    process.env.GEMINI_API_KEY = 'fake-key-1';
    process.env.USER_GEMINI_API_KEY = 'fake-key-2';
    process.env.GROQ_API_KEY = 'fake-groq';
    globalThis.fetch = (async () => okChat('groq script')) as typeof fetch;
    const gem = geminiFake(async () => ({ text: 'gemini script' }));
    const budget = createQuotaBudget({
      config: { ...DEFAULT_QUOTA_CONFIG, caps: { ...DEFAULT_QUOTA_CONFIG.caps, generation: 0 } },
      stateFile: null,
    });
    const res = await callMultiLlmChain({
      fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, 
      prompt: 'hi',
      stage: 'Script',
      timeoutMs: 2_000,
      geminiClientFactory: gem.factory,
      reserveAttempt: budget.reserveAttempt('generation'),
    });
    assert.equal(res.provider, 'groq');
    assert.equal(gem.calls.length, 0, 'denial means no Gemini provider call');
    assert.equal(budget.snapshot().lanes.generation.spentToday, 0, 'no spend recorded');
    assert.ok(
      res.quotaDisclosures.some((d) => /DENIED/.test(d) && /generation/.test(d)),
      `denial disclosed with lane: ${res.quotaDisclosures.join(' | ')}`
    );
    assert.ok(res.attemptedChain.join(' ').includes('quota DENIED'));
  });

  it('denial with no other seat: chain fails, still zero provider calls, quota named', async () => {
    process.env.GEMINI_API_KEY = 'fake-key-1';
    const gem = geminiFake(async () => ({ text: 'never' }));
    const res = await callMultiLlmChain({
      fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, 
      prompt: 'hi',
      stage: 'Critique',
      timeoutMs: 2_000,
      geminiClientFactory: gem.factory,
      // Batch 84: forged reservations are refused; denial comes
      // from an owner-issued in-memory budget with critique cap 0.
      reserveAttempt: createQuotaBudget({
        config: { ...DEFAULT_QUOTA_CONFIG, caps: { ...DEFAULT_QUOTA_CONFIG.caps, critique: 0 } },
        stateFile: null,
      }).reserveAttempt('critique'),
    }).catch((err: unknown) => err as Error & { record?: { quotaDisclosures?: string[] } });
    assert.ok(res instanceof Error);
    assert.equal(gem.calls.length, 0);
    assert.match(res.message, /quota DENIED/);
    assert.match(res.message, /critique/);
    assert.ok((res.record?.quotaDisclosures ?? []).length >= 1);
  });

  it('Gemini 429 never retries: no second model, no key-2 bypass; exactly one counted attempt', async () => {
    process.env.GEMINI_API_KEY = 'fake-key-1';
    process.env.USER_GEMINI_API_KEY = 'fake-key-2';
    process.env.GROQ_API_KEY = 'fake-groq';
    globalThis.fetch = (async () => okChat('groq fallback')) as typeof fetch;
    const gem = geminiFake(async () => { throw httpErr(429, 'RESOURCE_EXHAUSTED'); });
    const budget = createQuotaBudget({ stateFile: null });
    const res = await callMultiLlmChain({
      fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, 
      prompt: 'hi',
      stage: 'Script',
      timeoutMs: 2_000,
      geminiClientFactory: gem.factory,
      reserveAttempt: budget.reserveAttempt('generation'),
    });
    assert.equal(res.provider, 'groq');
    assert.equal(gem.calls.length, 1, `one Gemini attempt only, got ${JSON.stringify(gem.calls)}`);
    assert.equal(budget.snapshot().lanes.generation.spentToday, 1, 'the 429 attempt was counted');
    assert.ok(res.attemptedChain.join(' ').match(/no retry on another model or the second key/));
  });

  it('auth 401 on key 1 retries key 2 and BOTH attempts are quota-counted', async () => {
    process.env.GEMINI_API_KEY = 'fake-key-1';
    process.env.USER_GEMINI_API_KEY = 'fake-key-2';
    const gem = geminiFake(async (key) => {
      if (key === 'fake-key-1') throw httpErr(401, 'UNAUTHENTICATED');
      return { text: 'key2 script' };
    });
    const budget = createQuotaBudget({ stateFile: null });
    const res = await callMultiLlmChain({
      fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, 
      prompt: 'hi',
      stage: 'Script',
      timeoutMs: 2_000,
      geminiClientFactory: gem.factory,
      reserveAttempt: budget.reserveAttempt('generation'),
    });
    assert.equal(res.provider, 'gemini');
    assert.equal(res.text, 'key2 script');
    assert.ok(gem.calls.some((c) => c.key === 'fake-key-2'), 'key-2 auth retry happened');
    assert.equal(
      budget.snapshot().lanes.generation.spentToday,
      gem.calls.length,
      'every provider attempt counted against the ledger'
    );
    assert.ok(gem.calls.length >= 2);
  });

  it('transient 503 retry is counted: two attempts, two spends', async () => {
    process.env.GEMINI_API_KEY = 'fake-key-1';
    const gem = geminiFake(async (_key, _model, callNo) => {
      if (callNo === 1) throw httpErr(503, 'UNAVAILABLE');
      return { text: 'recovered' };
    });
    const budget = createQuotaBudget({ stateFile: null });
    const res = await callMultiLlmChain({
      fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, 
      prompt: 'hi',
      stage: 'Script',
      timeoutMs: 2_000,
      geminiClientFactory: gem.factory,
      reserveAttempt: budget.reserveAttempt('generation'),
    });
    assert.equal(res.text, 'recovered');
    assert.equal(gem.calls.length, 2);
    assert.equal(budget.snapshot().lanes.generation.spentToday, 2);
  });

  it('critique lane binds independently: cap spent = no Gemini critique, generation untouched', async () => {
    process.env.GEMINI_API_KEY = 'fake-key-1';
    process.env.GROQ_API_KEY = 'fake-groq';
    globalThis.fetch = (async () => okChat('groq critique')) as typeof fetch;
    const gem = geminiFake(async () => ({ text: 'gemini critique' }));
    const budget = createQuotaBudget({
      config: { ...DEFAULT_QUOTA_CONFIG, caps: { ...DEFAULT_QUOTA_CONFIG.caps, critique: 1 } },
      stateFile: null,
    });
    const first = await callMultiLlmChain({
      fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, 
      prompt: 'judge', stage: 'Critique', timeoutMs: 2_000,
      geminiClientFactory: gem.factory,
      reserveAttempt: budget.reserveAttempt('critique'),
    });
    assert.equal(first.provider, 'gemini');
    // Critique is protected: cap 1 spent, reserve 2 still drawable.
    const second = await callMultiLlmChain({
      fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, 
      prompt: 'judge', stage: 'Critique', timeoutMs: 2_000,
      geminiClientFactory: gem.factory,
      reserveAttempt: budget.reserveAttempt('critique'),
    });
    assert.equal(second.provider, 'gemini', 'protected lane draws reserve after cap');
    const third = await callMultiLlmChain({
      fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, 
      prompt: 'judge', stage: 'Critique', timeoutMs: 2_000,
      geminiClientFactory: gem.factory,
      reserveAttempt: budget.reserveAttempt('critique'),
    });
    assert.equal(third.provider, 'gemini', 'second reserve call');
    const callsBefore = gem.calls.length;
    const fourth = await callMultiLlmChain({
      fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, 
      prompt: 'judge', stage: 'Critique', timeoutMs: 2_000,
      geminiClientFactory: gem.factory,
      reserveAttempt: budget.reserveAttempt('critique'),
    });
    assert.equal(fourth.provider, 'groq', 'cap+reserve spent: Gemini critique denied');
    assert.equal(gem.calls.length, callsBefore, 'denial made no Gemini call');
    assert.equal(budget.snapshot().lanes.generation.spentToday, 0, 'critique never borrows generation');
    assert.ok(fourth.quotaDisclosures.some((d) => /DENIED/.test(d) && /critique/.test(d)));
  });
});

describe('batch18b quota budget cap-only + cross-process honesty', () => {
  it('cap-only spend never draws the protected reserve (repair discipline)', () => {
    const budget = createQuotaBudget({
      config: { ...DEFAULT_QUOTA_CONFIG, caps: { ...DEFAULT_QUOTA_CONFIG.caps, generation: 1 } },
      stateFile: null,
    });
    assert.equal(budget.trySpend('generation', 1, undefined, { capOnly: true }).allowed, true);
    const denied = budget.trySpend('generation', 1, undefined, { capOnly: true });
    assert.equal(denied.allowed, false, 'cap spent: cap-only denied despite reserve room');
    assert.match(denied.disclosure, /cap-only/);
    assert.match(denied.disclosure, /generation/);
    assert.equal(budget.snapshot().reserveSpentToday, 0, 'reserve untouched');
    const protectedSpend = budget.trySpend('generation');
    assert.equal(protectedSpend.allowed, true, 'script/critique may still draw the reserve');
    assert.equal(protectedSpend.fromReserve, 1);
  });

  it('a second budget instance on the same ledger file sees the first instance spend (no stale borrowing)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-quota-'));
    const file = path.join(dir, 'quota_budget.json');
    try {
      const a = createQuotaBudget({ stateFile: file });
      const b = createQuotaBudget({ stateFile: file });
      // Vision cap is 2 (batch 19 reallocation): A spends both after B was constructed.
      for (let i = 0; i < 2; i++) assert.equal(a.trySpend('vision').allowed, true);
      assert.equal(b.snapshot().lanes.vision.spentToday, 2, 'B reloads the shared ledger');
      const denied = b.trySpend('vision');
      assert.equal(denied.allowed, false, 'B cannot borrow quota A already spent');
      assert.match(denied.disclosure, /stock vision/);
      assert.equal(b.snapshot().reserveSpentToday, 0, 'capped lane never drew the reserve');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('reserveAttempt closure counts one spend per attempt and discloses denial lane + reason', () => {
    const budget = createQuotaBudget({
      config: { ...DEFAULT_QUOTA_CONFIG, caps: { ...DEFAULT_QUOTA_CONFIG.caps, vision: 1 } },
      stateFile: null,
    });
    const reserve = budget.reserveAttempt('vision');
    assert.equal(reserve(1).allowed, true);
    const denied = reserve(2);
    assert.equal(denied.allowed, false);
    assert.equal(denied.lane, 'vision');
    assert.match(denied.disclosure, /stock vision skipped for quota budget/);
    assert.equal(budget.snapshot().lanes.vision.spentToday, 1);
  });
});

describe('batch18b stock vision reservation point', () => {
  const candidate: VisionCandidate = {
    id: 'c1',
    title: 'Cash money closeup',
    mediaUrl: 'https://images.example.com/c1.jpg',
    sourcePageUrl: 'https://example.com/c1',
    mediaType: 'image',
    thumbnailUrl: 'https://images.example.com/c1-thumb.jpg',
  };
  const need = { concreteNouns: ['cash', 'money'], visualDescription: 'cash' } as never;
  const thumb = async () => ({ mimeType: 'image/jpeg', dataBase64: 'AAAA' });

  function tempCache(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-sv-'));
    return path.join(dir, 'cache.json');
  }

  it('denial = NO model call, quotaDenied disclosed, callsUsed 0', async () => {
    process.env.GEMINI_API_KEY = 'fake-key';
    let modelCalls = 0;
    const res = await scoreStockCandidatesWithVision({
      candidates: [candidate],
      need,
      cacheFile: tempCache(),
      fetchThumbnail: thumb,
      callModel: async () => { modelCalls += 1; return '{"scores":[]}'; },
      reserveAttempt: () => ({
        allowed: false,
        disclosure: 'stock vision skipped for quota budget: stock vision lane 3/3 used today (fake)',
      }),
    });
    assert.equal(modelCalls, 0);
    assert.equal(res.callsUsed, 0);
    assert.equal(res.quotaDenied, true);
    assert.match(res.note, /quota budget/);
    assert.match(res.note, /no provider call made/);
  });

  it('no spend when the lane does not run: no thumbnails = reservation never asked', async () => {
    process.env.GEMINI_API_KEY = 'fake-key';
    let asks = 0;
    const res = await scoreStockCandidatesWithVision({
      candidates: [candidate],
      need,
      cacheFile: tempCache(),
      fetchThumbnail: async () => null,
      callModel: async () => '{"scores":[]}',
      reserveAttempt: () => { asks += 1; return { allowed: true, disclosure: 'fake' }; },
    });
    assert.equal(res.callsUsed, 0);
    assert.equal(asks, 0, 'reservation not asked for a call that cannot happen');
  });

  it('allowed reservation is asked exactly once, immediately before the single model call', async () => {
    process.env.GEMINI_API_KEY = 'fake-key';
    const order: string[] = [];
    const res = await scoreStockCandidatesWithVision({
      candidates: [candidate],
      need,
      cacheFile: tempCache(),
      fetchThumbnail: thumb,
      callModel: async () => {
        order.push('call');
        return '{"scores":[{"index":0,"relevance":0.9,"focalX":0.5,"focalY":0.5,"reason":"cash"}]}';
      },
      reserveAttempt: () => { order.push('reserve'); return { allowed: true, disclosure: 'vision counted (fake)' }; },
    });
    assert.deepEqual(order, ['reserve', 'call']);
    assert.equal(res.callsUsed, 1);
    assert.equal(res.quotaDisclosure, 'vision counted (fake)');
  });
});

describe('batch18b eyes vision denial stops the lane', () => {
  it('vision denial = no Gemini call and no paid OpenAI fall-through, disclosed in the chain', async () => {
    process.env.GEMINI_API_KEY = 'fake-key-1';
    process.env.OPENAI_API_KEY = 'fake-openai';
    let fetchCalls = 0;
    globalThis.fetch = (async () => { fetchCalls += 1; return okChat('openai vision'); }) as typeof fetch;
    const workspace = {
      id: 'test-ws-18b-eyes',
      geminiKeySource: 'platform',
      materials: [
        {
          id: 'm1',
          kind: 'creator_image',
          origin: 'creator_original',
          title: 'frame',
          mediaUrl: `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]), Buffer.alloc(1024,7), Buffer.from([0xff,0xd9])]).toString('base64')}`, // batch89 structurally valid frame
          licence: 'creator owned',
        },
      ],
      reframedClips: [],
    } as unknown as CreatorWorkspace;
    const run = {
      id: 'run-18b',
      title: 'Savings verdict',
      scenes: [
        {
          sceneNumber: 1,
          durationSec: 3,
          visualAssetId: 'm1',
          onScreenCaption: 'savings verdict',
          voiceoverLine: 'idle savings lose value',
        },
      ],
    } as unknown as ReelRun;
    const report = await runRealEyesAndEarsOnRun({
      workspace,
      run,
      budgetMs: 90_000,
      // Batch 84: owner-issued in-memory budget, vision cap 0.
      reserveVisionAttempt: createQuotaBudget({
        config: { ...DEFAULT_QUOTA_CONFIG, caps: { ...DEFAULT_QUOTA_CONFIG.caps, vision: 0 } },
        stateFile: null,
      }).reserveAttempt('vision'),
    });
    assert.equal(fetchCalls, 0, 'denial does not fall through to a paid vision seat');
    assert.equal(report.visionModelUsed, 'unavailable');
    assert.ok(
      report.visionProviderChain.some((e) => /quota DENIED/.test(e) && /vision/.test(e)),
      `denial disclosed with lane + reason: ${report.visionProviderChain.join(' | ')}`
    );
    assert.ok(report.frames.every((f) => f.thumbnailScore === 0), 'no visual score invented');
  });
});
