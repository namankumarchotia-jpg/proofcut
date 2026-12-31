import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  callMultiLlmChain,
  getProviderKeyPresenceList,
  resolveMetaModelApiKey,
  META_MODEL_API_CHAT_URL,
  META_MODEL_API_MODEL,
  providerHealth,
  resetMultiLlmCircuitBreaker,
} from './multiLlm';

const ENV_KEYS = [
  'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'USER_GEMINI_API_KEY', 'GOOGLE_API_KEY_2', 'GEMINI_API_KEY_2',
  'MODEL_API_KEY', 'META_MODEL_API_KEY', 'OPENAI_API_KEY', 'XAI_API_KEY', 'GROK_API_KEY', 'GROQ_API_KEY', 'OPENROUTER_API_KEY',
  'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'SAMBANOVA_API_KEY',
] as const;

const savedEnv = new Map<string, string | undefined>();
const realFetch = globalThis.fetch;

function okJson(text: string): Response {
  return new Response(
    JSON.stringify({ choices: [{ message: { content: text } }], usage: { prompt_tokens: 3, completion_tokens: 5 } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

beforeEach(() => {
  providerHealth.reset();
  resetMultiLlmCircuitBreaker();
  for (const k of ENV_KEYS) {
    savedEnv.set(k, process.env[k]);
    delete process.env[k];
  }
});

afterEach(() => {
  for (const k of ENV_KEYS) {
    const v = savedEnv.get(k);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  globalThis.fetch = realFetch;
});

describe('Meta Model API provider (paid, opt-in)', () => {
  it('key absent: skipped cleanly, chain uses next provider, no Meta fetch', async () => {
    process.env.OPENAI_API_KEY = 'test-openai-key';
    const urls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      urls.push(String(url));
      return okJson('openai answer');
    }) as typeof fetch;

    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'openai');
    assert.deepEqual(urls, ['https://api.openai.com/v1/chat/completions']);
    assert.ok(res.attemptedChain.some((a) => a.includes('meta/muse-spark-1.3: skipped (no MODEL_API_KEY')));
    const presence = getProviderKeyPresenceList().find((p) => p.id === 'meta');
    assert.equal(presence?.present, false);
  });

  it('key present: correct URL, auth header, model, and no unsupported params', async () => {
    process.env.MODEL_API_KEY = 'test-meta-key';
    let seenUrl = '';
    let seenInit: RequestInit | undefined;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      seenUrl = String(url);
      seenInit = init;
      return okJson('{"ok":true}');
    }) as typeof fetch;

    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', expectJson: true, timeoutMs: 2_000 });
    assert.equal(res.provider, 'meta');
    assert.equal(res.model, META_MODEL_API_MODEL);
    assert.equal(seenUrl, META_MODEL_API_CHAT_URL);
    assert.equal(seenUrl, 'https://api.meta.ai/v1/chat/completions');
    const headers = seenInit?.headers as Record<string, string>;
    assert.equal(headers.Authorization, 'Bearer test-meta-key');
    const body = JSON.parse(String(seenInit?.body)) as Record<string, unknown>;
    assert.equal(body.model, 'muse-spark-1.3');
    for (const unsupported of ['stop', 'logit_bias', 'logprobs', 'temperature', 'response_format']) {
      assert.equal(unsupported in body, false, `${unsupported} must not be sent to Meta Model API`);
    }
  });

  it('META_MODEL_API_KEY alias is accepted, MODEL_API_KEY wins', () => {
    process.env.META_MODEL_API_KEY = 'alias-key';
    assert.equal(resolveMetaModelApiKey(), 'alias-key');
    process.env.MODEL_API_KEY = 'primary-key';
    assert.equal(resolveMetaModelApiKey(), 'primary-key');
    assert.equal(getProviderKeyPresenceList().find((p) => p.id === 'meta')?.present, true);
  });

  it('Meta HTTP 429 surfaces as provider failure and chain continues to OpenAI', async () => {
    process.env.MODEL_API_KEY = 'test-meta-key';
    process.env.OPENAI_API_KEY = 'test-openai-key';
    const urls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      urls.push(String(url));
      if (String(url).includes('api.meta.ai')) {
        return new Response('rate limited', { status: 429 });
      }
      return okJson('openai after meta 429');
    }) as typeof fetch;

    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'openai');
    assert.equal(res.text, 'openai after meta 429');
    assert.ok(urls[0].includes('api.meta.ai'), 'Meta attempted before OpenAI');
    assert.ok(urls.some((u) => u.includes('api.openai.com')));
    assert.ok(res.attemptedChain.some((a) => a.toLowerCase().includes('meta') && a.includes('429')));
  });
});

describe('generation failure fix (8 Dec 2026)', () => {
  it('Meta proven funded: Meta first with reasoning_effort low, Gemini not called', async () => {
    providerHealth.recordSuccess('meta', 200); // measured success = funded (idea #21)
    process.env.MODEL_API_KEY = 'test-meta-key';
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    const urls: string[] = [];
    let body: Record<string, unknown> = {};
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      urls.push(String(url));
      body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return okJson('meta first');
    }) as typeof fetch;
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'meta');
    assert.deepEqual(urls, ['https://api.meta.ai/v1/chat/completions']);
    assert.equal(body.reasoning_effort, 'low');
  });

  it('Meta empty content and malformed JSON fall through, never crash', async () => {
    process.env.MODEL_API_KEY = 'test-meta-key';
    process.env.OPENAI_API_KEY = 'test-openai-key';
    let metaCalls = 0;
    globalThis.fetch = (async (url: string) => {
      if (String(url).includes('api.meta.ai')) {
        metaCalls += 1;
        return metaCalls === 1
          ? new Response(JSON.stringify({ choices: [{ message: { content: '' } }] }), { status: 200 })
          : new Response('not json{', { status: 200 });
      }
      return okJson('openai fallback');
    }) as typeof fetch;
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'openai');
  });

  it('Meta content as parts array is parsed', async () => {
    process.env.MODEL_API_KEY = 'test-meta-key';
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content: [{ type: 'text', text: '{"a":' }, { type: 'text', text: '1}' }] } }] }),
        { status: 200 }
      )) as typeof fetch;
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', expectJson: true, timeoutMs: 2_000 });
    assert.equal(res.text, '{"a":1}');
  });

  it('hung Meta call times out per-call and chain continues', async () => {
    process.env.MODEL_API_KEY = 'test-meta-key';
    process.env.OPENAI_API_KEY = 'test-openai-key';
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      if (String(url).includes('api.meta.ai')) {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted due to timeout'), { name: 'TimeoutError' }))
          );
        });
      }
      return Promise.resolve(okJson('after timeout'));
    }) as typeof fetch;
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 1_600 });
    assert.equal(res.provider, 'openai');
    assert.equal(res.text, 'after timeout');
  });
});

describe('free fallback chain repair', () => {
  it('Groq free provider wired, clean skip without key, used with key', async () => {
    const urls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      urls.push(String(url));
      return okJson('groq answer');
    }) as typeof fetch;
    process.env.GROQ_API_KEY = 'test-groq-key';
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'groq');
    assert.deepEqual(urls, ['https://api.groq.com/openai/v1/chat/completions']);
    delete process.env.GROQ_API_KEY;
    process.env.OPENROUTER_API_KEY = 'test-or-key';
    const res2 = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.ok(res2.attemptedChain.some((a) => a.includes('groq/') && a.includes('skipped')));
  });

  it('OpenRouter uses free router first, dead 404 ids gone; Grok model current', async () => {
    const { OPENROUTER_FREE_MODELS, GROK_FALLBACK_MODEL } = await import('./multiLlm');
    assert.equal(OPENROUTER_FREE_MODELS[0], 'openrouter/free');
    assert.ok(!OPENROUTER_FREE_MODELS.some((m) => m.includes('llama-3.3-70b-instruct') || m.includes('gemma-3')));
    assert.equal(GROK_FALLBACK_MODEL, 'grok-4.3');
    process.env.OPENROUTER_API_KEY = 'test-or-key';
    const bodies: Array<Record<string, unknown>> = [];
    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return okJson('or free answer');
    }) as typeof fetch;
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'openrouter');
    assert.equal(bodies[0].model, 'openrouter/free');
  });
});

describe('free providers: Cloudflare + Groq models; SambaNova removed as paid (9 Dec 2026)', () => {
  it('all free seats absent: skipped with zero fetch to them, chain uses OpenAI', async () => {
    process.env.OPENAI_API_KEY = 'test-openai-key';
    const urls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      urls.push(String(url));
      return okJson('openai answer');
    }) as typeof fetch;
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'openai');
    assert.deepEqual(urls, ['https://api.openai.com/v1/chat/completions']);
    for (const seat of ['groq/', 'cloudflare/']) {
      assert.ok(
        res.attemptedChain.some((a) => a.startsWith(seat) && a.includes('skipped')),
        `${seat} skip recorded`
      );
    }
    const presence = getProviderKeyPresenceList();
    assert.equal(presence.find((x) => x.id === 'cloudflare')?.present, false);
    assert.equal(presence.find((x) => x.id === 'sambanova'), undefined);
  });

  it('Cloudflare needs BOTH secrets: token alone skips with zero Cloudflare fetch', async () => {
    process.env.CLOUDFLARE_API_TOKEN = 'test-cf-token';
    process.env.OPENAI_API_KEY = 'test-openai-key';
    const urls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      urls.push(String(url));
      return okJson('openai answer');
    }) as typeof fetch;
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'openai');
    assert.ok(!urls.some((u) => u.includes('cloudflare.com')));
    assert.ok(res.attemptedChain.some((a) => a.includes('cloudflare/') && a.includes('BOTH')));
  });

  it('Cloudflare present: correct account URL, auth header, model, no response_format', async () => {
    process.env.CLOUDFLARE_API_TOKEN = 'test-cf-token';
    process.env.CLOUDFLARE_ACCOUNT_ID = 'acct123';
    let seenUrl = '';
    let seenInit: RequestInit | undefined;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      seenUrl = String(url);
      seenInit = init;
      return okJson('{"ok":true}');
    }) as typeof fetch;
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', expectJson: true, timeoutMs: 2_000 });
    assert.equal(res.provider, 'cloudflare');
    assert.equal(res.model, '@cf/openai/gpt-oss-20b');
    assert.equal(
      seenUrl,
      'https://api.cloudflare.com/client/v4/accounts/acct123/ai/v1/chat/completions'
    );
    const headers = seenInit?.headers as Record<string, string>;
    assert.equal(headers.Authorization, 'Bearer test-cf-token');
    const body = JSON.parse(String(seenInit?.body)) as Record<string, unknown>;
    assert.equal(body.model, '@cf/openai/gpt-oss-20b');
    assert.equal('response_format' in body, false);
    assert.equal(getProviderKeyPresenceList().find((x) => x.id === 'cloudflare')?.present, true);
  });

  it('SambaNova key present: never called (paid seat removed), chain uses OpenAI', async () => {
    process.env.SAMBANOVA_API_KEY = 'test-sambanova-key';
    process.env.OPENAI_API_KEY = 'test-openai-key';
    const urls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      urls.push(String(url));
      return okJson('openai answer');
    }) as typeof fetch;
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'openai');
    assert.ok(!urls.some((u) => u.includes('sambanova.ai')), 'SambaNova must not be called');
    assert.equal(getProviderKeyPresenceList().find((x) => x.id === 'sambanova'), undefined);
  });

  it('Groq uses gpt-oss-120b first, gpt-oss-20b fallback on 429 (per-model quota)', async () => {
    process.env.GROQ_API_KEY = 'test-groq-key';
    const models: unknown[] = [];
    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      models.push(body.model);
      return models.length === 1
        ? new Response('rate limited', { status: 429 })
        : okJson('groq 20b answer');
    }) as typeof fetch;
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'groq');
    assert.equal(res.model, 'openai/gpt-oss-20b');
    assert.deepEqual(models, ['openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
  });

  it('free seats run before paid OpenAI/Grok in ranked order', async () => {
    process.env.GROQ_API_KEY = 'test-groq-key';
    process.env.CLOUDFLARE_API_TOKEN = 'test-cf-token';
    process.env.CLOUDFLARE_ACCOUNT_ID = 'acct123';
    process.env.OPENROUTER_API_KEY = 'test-or-key';
    process.env.SAMBANOVA_API_KEY = 'test-sn-key';
    process.env.OPENAI_API_KEY = 'test-openai-key';
    const hosts: string[] = [];
    globalThis.fetch = (async (url: string) => {
      hosts.push(new URL(String(url)).host);
      return new Response('rate limited', { status: 429 });
    }) as typeof fetch;
    await assert.rejects(() => callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 }));
    const firstAt = (h: string) => hosts.indexOf(h);
    assert.ok(firstAt('api.groq.com') < firstAt('api.cloudflare.com'));
    assert.ok(firstAt('api.cloudflare.com') < firstAt('openrouter.ai'));
    assert.equal(firstAt('api.sambanova.ai'), -1, 'SambaNova removed (paid)');
    assert.ok(firstAt('openrouter.ai') < firstAt('api.openai.com'));
  });

  it('Gemini text and vision prefer Flash-Lite (18 Dec eyes timeout)', async () => {
    const { geminiModelOrder, GEMINI_PRIMARY_MODEL, GEMINI_FALLBACK_MODEL } = await import('./multiLlm');
    assert.deepEqual(geminiModelOrder(false), [GEMINI_FALLBACK_MODEL, GEMINI_PRIMARY_MODEL]);
    // Vision used to lead with hydrogen; it timed out on eyes
    // while Flash-Lite answered all day, blinding the cell.
    assert.deepEqual(geminiModelOrder(true), [GEMINI_FALLBACK_MODEL, GEMINI_PRIMARY_MODEL]);
  });
});

describe('dead-seat circuit memory (PR-B, live 402/400 evidence)', () => {
  it('Meta 402 once: next stage/run skips Meta entirely, free Groq leads', async () => {
    providerHealth.recordSuccess('meta', 200); // was leading, then balance ran out
    process.env.MODEL_API_KEY = 'test-meta-key';
    process.env.GROQ_API_KEY = 'test-groq-key';
    const hosts: string[] = [];
    globalThis.fetch = (async (url: string) => {
      hosts.push(new URL(String(url)).host);
      if (String(url).includes('api.meta.ai')) return new Response('insufficient balance', { status: 402 });
      return okJson('groq free answer');
    }) as typeof fetch;
    const first = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(first.provider, 'groq');
    assert.deepEqual(hosts, ['api.meta.ai', 'api.groq.com']);
    hosts.length = 0;
    const second = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi again', timeoutMs: 2_000 });
    assert.equal(second.provider, 'groq');
    assert.deepEqual(hosts, ['api.groq.com'], 'benched Meta must not be re-tried');
    assert.ok(second.attemptedChain.some((a) => a.includes('meta/') && a.includes('circuit open after HTTP 402')));
    assert.ok(second.providerAttempts.some((a) => a.provider === 'groq' && a.status === 'ok'));
  });

  it('Grok 400 is remembered; reset (operator fix) re-admits the seat', async () => {
    process.env.XAI_API_KEY = 'test-grok-key';
    process.env.OPENAI_API_KEY = 'test-openai-key';
    const hosts: string[] = [];
    globalThis.fetch = (async (url: string) => {
      hosts.push(new URL(String(url)).host);
      return okJson('answer');
    }) as typeof fetch;
    providerHealth.remember('grok', 400);
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'openai');
    assert.ok(!hosts.includes('api.x.ai'));
    providerHealth.reset('grok');
    assert.equal(providerHealth.isDead('grok'), false);
  });

  it('budgetMs caps the chain deadline (no unbounded stage)', async () => {
    process.env.GROQ_API_KEY = 'test-groq-key';
    globalThis.fetch = (async () => new Response('rate limited', { status: 429 })) as typeof fetch;
    await assert.rejects(
      () => callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 30_000, budgetMs: 2_000 }),
      (err: unknown) => {
        const rec = (err as { record?: { deadlineMs: number } }).record;
        return rec?.deadlineMs === 2_000;
      }
    );
  });
});

describe('free-chain ordering by measured reliability (idea #21)', () => {
  it('unproven paid Meta does not lead: free Groq answers, Meta not called', async () => {
    process.env.MODEL_API_KEY = 'test-meta-key';
    process.env.GROQ_API_KEY = 'test-groq-key';
    const hosts: string[] = [];
    globalThis.fetch = (async (url: string) => {
      hosts.push(new URL(String(url)).host);
      return okJson('groq free first');
    }) as typeof fetch;
    const res = await callMultiLlmChain({ fetchImpl: ((...a: unknown[]) => (globalThis.fetch as (...x: unknown[]) => unknown)(...a)) as typeof fetch, prompt: 'hi', timeoutMs: 2_000 });
    assert.equal(res.provider, 'groq');
    assert.deepEqual(hosts, ['api.groq.com']);
  });
});
