import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ApiRequestError, formatApiErrorForUi, parseApiResponseBody } from './apiClient.ts';

describe('apiClient', () => {
  it('handles non-JSON 504 gateway HTML cleanly instead of throwing SyntaxError', () => {
    const res = parseApiResponseBody('<html><body>504 Gateway Time-out</body></html>', 504);
    assert.equal(res.okJson, false);
    assert.match(res.errorPayload?.error ?? '', /504/);
  });

  it('formats structured stage, HTTP status, model, and retry delay clearly for UI', () => {
    const err = new ApiRequestError({
      message: 'Quota exceeded on current key.',
      status: 429,
      stage: '2. Orchestrator, Council & Script',
      model: 'gemini-4-hydrogen',
      retryAfterSec: 45,
    });
    const text = formatApiErrorForUi(err);
    assert.match(text, /Stage: 2\. Orchestrator, Council & Script/);
    assert.match(text, /HTTP 429/);
    assert.match(text, /gemini-4-hydrogen/);
    assert.match(text, /45s/);
  });
});

import { makeReelAndWait } from './apiClient.ts';

describe('makeReelAndWait polling', () => {
  it('posts, polls running, returns done body; error job throws structured error', async () => {
    const realFetch = globalThis.fetch;
    let polls = 0;
    globalThis.fetch = (async (url: string) => {
      const u = String(url);
      if (u.endsWith('/studio/make-reel')) {
        return new Response(JSON.stringify({ jobId: 'job-1', status: 'running' }), { status: 202 });
      }
      polls += 1;
      return polls < 2
        ? new Response(JSON.stringify({ jobId: 'job-1', status: 'running' }), { status: 200 })
        : new Response(JSON.stringify({ jobId: 'job-1', status: 'done', run: { id: 'r9' } }), { status: 200 });
    }) as typeof fetch;
    try {
      const data = await makeReelAndWait<{ run: { id: string } }>('creator-a', { topic: 'x' }, {
        pollMs: 1,
        sleep: async () => {},
      });
      assert.equal(data.run.id, 'r9');

      globalThis.fetch = (async (url: string) =>
        String(url).endsWith('/studio/make-reel')
          ? new Response(JSON.stringify({ jobId: 'job-2', status: 'running' }), { status: 202 })
          : new Response(
              JSON.stringify({ status: 'error', error: 'quota hit', stage: 'Script', statusCode: 429 }),
              { status: 200 }
            )) as typeof fetch;
      await assert.rejects(
        makeReelAndWait('creator-a', {}, { pollMs: 1, sleep: async () => {} }),
        (err: unknown) => err instanceof ApiRequestError && err.status === 429 && err.stage === 'Script'
      );
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
