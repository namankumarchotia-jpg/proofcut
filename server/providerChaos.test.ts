import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { callMultiLlmChain, providerHealth, resetMultiLlmCircuitBreaker } from './multiLlm';
import { plainErrorMessage } from './plainError';

/**
 * Provider chaos fault injection (review-fix round): every classic
 * provider failure — 429, hang/timeout, malformed JSON, empty body,
 * socket disconnect — must fall through to the next seat inside a
 * bounded time, and total failure must be one plain stage error.
 * Seats used: Groq (first) -> OpenRouter (fallback), fetch mocked.
 */
const ENV_KEYS = [
  'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'USER_GEMINI_API_KEY', 'GOOGLE_API_KEY_2', 'GEMINI_API_KEY_2',
  'MODEL_API_KEY', 'META_MODEL_API_KEY', 'OPENAI_API_KEY', 'XAI_API_KEY', 'GROK_API_KEY',
  'GROQ_API_KEY', 'OPENROUTER_API_KEY', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID',
] as const;
const saved = new Map<string, string | undefined>();
const realFetch = globalThis.fetch;

function ok(text: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  providerHealth.reset();
  resetMultiLlmCircuitBreaker();
  for (const k of ENV_KEYS) { saved.set(k, process.env[k]); delete process.env[k]; }
  process.env.GROQ_API_KEY = 'chaos-fake-groq-key';
  process.env.OPENROUTER_API_KEY = 'chaos-fake-openrouter-key';
});
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const k of ENV_KEYS) {
    const v = saved.get(k);
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

type Handler = (url: string, init?: RequestInit) => Promise<Response>;
function mockFetch(handler: Handler): string[] {
  const calls: string[] = [];
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    return handler(url, init);
  }) as typeof fetch;
  return calls;
}
const isGroq = (url: string) => url.includes('api.groq.com');

describe('provider chaos: fault injection falls through to the next seat', () => {
  it('429 on every Groq model -> OpenRouter answers, labelled fallback', async () => {
    mockFetch(async (url) =>
      isGroq(url) ? new Response('rate limited', { status: 429 }) : ok('fallback answer'));
    const t0 = Date.now();
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', stage: 'Script writing', timeoutMs: 5_000 });
    assert.equal(res.text, 'fallback answer');
    assert.equal(res.provider, 'openrouter');
    assert.equal(res.usedFallback, true);
    assert.ok(res.providerAttempts.some((a) => a.provider === 'groq' && a.status === 429));
    assert.ok(Date.now() - t0 < 5_000, 'bounded time');
  });

  it('malformed JSON body -> next seat, no crash', async () => {
    mockFetch(async (url) =>
      isGroq(url)
        ? new Response('not json{{{', { status: 200, headers: { 'Content-Type': 'application/json' } })
        : ok('recovered'));
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', stage: 'Script writing', timeoutMs: 5_000 });
    assert.equal(res.text, 'recovered');
    assert.ok(res.attemptedChain.join(' ').match(/groq/i));
  });

  it('empty content -> next seat, empty is never returned as success', async () => {
    mockFetch(async (url) =>
      isGroq(url)
        ? new Response(JSON.stringify({ choices: [{ message: { content: '   ' } }] }), { status: 200 })
        : ok('non-empty'));
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', stage: 'Script writing', timeoutMs: 5_000 });
    assert.equal(res.text, 'non-empty');
  });

  it('disconnect (fetch throws) -> one bounded retry, then fallback seat', async () => {
    const calls = mockFetch(async (url) => {
      if (isGroq(url)) throw new TypeError('fetch failed');
      return ok('after disconnect');
    });
    const t0 = Date.now();
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', stage: 'Script writing', timeoutMs: 5_000 });
    assert.equal(res.text, 'after disconnect');
    assert.ok(calls.filter(isGroq).length <= 4, `groq calls bounded, got ${calls.filter(isGroq).length}`);
    assert.ok(Date.now() - t0 < 8_000, 'no hung job');
  });

  it('hung provider times out per-attempt and the chain still answers in budget', async () => {
    mockFetch(async (url, init) => {
      if (!isGroq(url)) return ok('answered after hang');
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError')));
      });
    });
    const t0 = Date.now();
    const res = await callMultiLlmChain({
      fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, 
      prompt: 'hi', stage: 'Script writing', timeoutMs: 1_600, budgetMs: 6_000,
    });
    const elapsed = Date.now() - t0;
    assert.equal(res.text, 'answered after hang');
    assert.ok(elapsed >= 1_500, `actually waited for the timeout (${elapsed}ms)`);
    assert.ok(elapsed < 6_500, `bounded by budget (${elapsed}ms)`);
  });

  it('every seat down -> one plain stage error, bounded, no key material', async () => {
    mockFetch(async () => new Response('slow down', { status: 429 }));
    const t0 = Date.now();
    await assert.rejects(
      callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', stage: 'Script writing', timeoutMs: 3_000, budgetMs: 6_000 }),
      (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        assert.match(msg, /Script writing/);
        assert.match(msg, /429|rate-limit/i);
        assert.ok(!msg.includes('chaos-fake'), 'no key material in the error');
        // Whatever reaches the client is a plain sentence or the plain fallback.
        const client = plainErrorMessage(err, 'Script writing failed. Generate again.');
        assert.ok(!/chaos-fake|api\.groq|Bearer/.test(client));
        return true;
      }
    );
    assert.ok(Date.now() - t0 < 7_000, 'total failure is bounded, job cannot hang');
  });
});
