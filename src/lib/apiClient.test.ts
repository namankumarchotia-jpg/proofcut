import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ApiRequestError, formatApiErrorForUi, parseApiResponseBody } from './apiClient.ts';

describe('apiClient', () => {
  it('handles non-JSON 504 gateway HTML cleanly instead of throwing SyntaxError', () => {
    const res = parseApiResponseBody('<html><body>504 Gateway Time-out</body></html>', 504);
    assert.equal(res.okJson, false);
    assert.match(res.errorPayload?.error ?? '', /504/);
  });

  it('maps the AI Studio preview HTML 403 to a plain reload message (9 Dec 2026 live failure)', () => {
    // Exact shape seen live: HTML error page, stripped to "403 Forbidden 403 Forbidden".
    const res = parseApiResponseBody(
      '<html><head><title>403 Forbidden</title></head><body><h1>403 Forbidden</h1></body></html>',
      403
    );
    assert.equal(res.okJson, false);
    assert.equal(
      res.errorPayload?.error,
      'The preview blocked this request before it reached ProofCut (HTTP 403). Reload the preview and try again.'
    );
    assert.equal(res.errorPayload?.code, 'PREVIEW_BLOCKED');
    assert.equal(res.errorPayload?.statusCode, 403);
    // Raw snippet kept for diagnostics, not shown as the headline.
    assert.match(res.errorPayload?.detail ?? '', /403 Forbidden/);
    assert.doesNotMatch(res.errorPayload?.error ?? '', /Non-JSON/);
  });

  it('maps other non-JSON errors to plain language, preserving status and snippet', () => {
    const res = parseApiResponseBody('<html><body>500 Internal Server Error</body></html>', 500);
    assert.equal(res.okJson, false);
    assert.match(res.errorPayload?.error ?? '', /unreadable response \(HTTP 500\)/);
    assert.match(res.errorPayload?.error ?? '', /Reload the preview/);
    assert.equal(res.errorPayload?.code, 'NON_JSON_RESPONSE');
    assert.equal(res.errorPayload?.statusCode, 500);
    assert.match(res.errorPayload?.detail ?? '', /Internal Server Error/);
  });

  it('keeps ProofCut JSON 403 reasons untouched (blocked cases stay blocked, plainly)', () => {
    const csrf = parseApiResponseBody(
      JSON.stringify({
        error: 'Cross-origin request to the ProofCut API was blocked. Open ProofCut itself to make changes.',
        code: 'CROSS_SITE_BLOCKED',
      }),
      403
    );
    assert.equal(csrf.okJson, true);
    assert.equal(csrf.errorPayload?.code, 'CROSS_SITE_BLOCKED');
    assert.match(csrf.errorPayload?.error ?? '', /Cross-origin request/);

    const desktop = parseApiResponseBody(
      JSON.stringify({
        error: 'This change was blocked because it did not come from the ProofCut desktop app window. Open ProofCut itself to make changes.',
        code: 'DESKTOP_TOKEN_REQUIRED',
      }),
      403
    );
    assert.equal(desktop.okJson, true);
    assert.equal(desktop.errorPayload?.code, 'DESKTOP_TOKEN_REQUIRED');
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

describe('preview-proxy fallback (9 Dec 2026 workaround)', () => {
  it('retries once as text/plain simple request after PREVIEW_BLOCKED, then polls', async () => {
    const realFetch = globalThis.fetch;
    const seen: Array<{ url: string; contentType: string | null }> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      seen.push({ url: String(url), contentType: headers.get('content-type') });
      if (String(url).endsWith('/studio/make-reel') && seen.length === 1) {
        return new Response('<html><head><title>403 Forbidden</title></head><body><h1>403 Forbidden</h1></body></html>', { status: 403 });
      }
      if (String(url).endsWith('/studio/make-reel')) {
        return new Response(JSON.stringify({ jobId: 'job-9', status: 'running' }), { status: 202 });
      }
      return new Response(JSON.stringify({ jobId: 'job-9', status: 'done', run: { id: 'r9' } }), { status: 200 });
    }) as typeof fetch;
    try {
      const data = await makeReelAndWait<{ run: { id: string } }>('creator-a', { topic: 'index funds', learnedStyleId: 'learned-x' }, {
        pollMs: 1,
        sleep: async () => {},
      });
      assert.equal(data.run.id, 'r9');
      assert.equal(seen[0].contentType, 'application/json');
      assert.match(seen[1].contentType ?? '', /^text\/plain/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('does not retry non-preview errors, and banner never duplicates 403 Forbidden', async () => {
    const realFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: 'Cross-origin blocked', code: 'CROSS_SITE_BLOCKED' }), { status: 403 });
    }) as typeof fetch;
    try {
      await assert.rejects(
        makeReelAndWait('creator-a', {}, { pollMs: 1, sleep: async () => {} }),
        (err: unknown) => err instanceof ApiRequestError && err.code === 'CROSS_SITE_BLOCKED'
      );
      assert.equal(calls, 1);
    } finally {
      globalThis.fetch = realFetch;
    }
    const text = formatApiErrorForUi(
      new ApiRequestError({
        message: 'The preview blocked this request before it reached ProofCut (HTTP 403). Reload the preview and try again.',
        status: 403,
        code: 'PREVIEW_BLOCKED',
        detail: '403 Forbidden 403 Forbidden',
      })
    );
    assert.doesNotMatch(text, /403 Forbidden/);
    assert.match(text, /preview blocked/);
  });

  it('falls back to WAF-safe b64 POST and then PUT when earlier attempts hit PREVIEW_BLOCKED', async () => {
    const realFetch = globalThis.fetch;
    const seen: Array<{ method: string; contentType: string | null; body: string | null }> = [];
    const payload = { topic: 'index funds', focusPrompt: 'line 1;\n[implemented] "quotes"' };
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/studio/make-reel')) {
        const headers = new Headers(init?.headers);
        seen.push({
          method: init?.method ?? 'GET',
          contentType: headers.get('content-type'),
          body: typeof init?.body === 'string' ? init.body : null,
        });
        if (seen.length <= 3) {
          return new Response('<html><body>403 Forbidden</body></html>', { status: 403 });
        }
        return new Response(JSON.stringify({ jobId: 'job-b64', status: 'running' }), { status: 202 });
      }
      return new Response(JSON.stringify({ jobId: 'job-b64', status: 'done', run: { id: 'r-b64' } }), { status: 200 });
    }) as typeof fetch;
    try {
      const res = await makeReelAndWait<{ run: { id: string } }>('creator-a', payload, {
        pollMs: 1,
        sleep: async () => {},
      });
      assert.equal(res.run.id, 'r-b64');
      assert.equal(seen.length, 4);
      assert.equal(seen[0].method, 'POST');
      assert.equal(seen[0].contentType, 'application/json');
      assert.equal(seen[1].method, 'POST');
      assert.match(seen[1].contentType ?? '', /^text\/plain/);
      assert.equal(seen[2].method, 'POST');
      assert.match(seen[2].body ?? '', /^b64:[A-Za-z0-9_-]+$/);
      assert.equal(seen[3].method, 'PUT');
      assert.match(seen[3].body ?? '', /^b64:[A-Za-z0-9_-]+$/);
      const decoded = JSON.parse(Buffer.from((seen[3].body ?? '').slice(4), 'base64url').toString('utf8'));
      assert.deepEqual(decoded, payload);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe('structured progress + provider errors (PR-B)', () => {
  it('onProgress receives stage/progress/elapsed; error keeps provider+code', async () => {
    const realFetch = globalThis.fetch;
    let polls = 0;
    const seen: Array<{ stage?: string; progress?: number }> = [];
    globalThis.fetch = (async (url: string) => {
      if (String(url).endsWith('/studio/make-reel')) {
        return new Response(JSON.stringify({ jobId: 'job-3', status: 'running', stage: 'Queued', progress: 0 }), { status: 202 });
      }
      polls += 1;
      return polls < 2
        ? new Response(JSON.stringify({ jobId: 'job-3', status: 'running', stage: 'Script', progress: 25, elapsedMs: 4000, providerAttempts: [{ stage: 'Script', provider: 'meta', model: 'm', status: 402, ms: 90 }] }), { status: 200 })
        : new Response(JSON.stringify({ jobId: 'job-3', status: 'error', error: 'chain failed', stage: 'Script', code: 'PROVIDER_CHAIN_FAILED_402', provider: 'meta', model: 'm', statusCode: 402, providerAttempts: [] }), { status: 200 });
    }) as typeof fetch;
    try {
      await assert.rejects(
        makeReelAndWait('creator-a', {}, { pollMs: 1, sleep: async () => {}, onProgress: (j) => seen.push(j) }),
        (err: unknown) =>
          err instanceof ApiRequestError && err.provider === 'meta' && err.code === 'PROVIDER_CHAIN_FAILED_402' && err.stage === 'Script'
      );
      assert.equal(seen[0].stage, 'Script');
      assert.equal(seen[0].progress, 25);
      const text = formatApiErrorForUi(new ApiRequestError({ message: 'chain failed', status: 402, stage: 'Script', code: 'PROVIDER_CHAIN_FAILED_402', provider: 'meta', model: 'm' }));
      assert.match(text, /Provider: meta/);
      assert.match(text, /Code: PROVIDER_CHAIN_FAILED_402/);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe('batch52 owner fixes: scalar JSON, redaction, bounded retry', () => {
  const PHONE = '9876543210';
  it('JSON scalar/null is not okJson and never the error payload', () => {
    for (const raw of ['null', '123', `"call ${PHONE}"`, 'true']) {
      const res = parseApiResponseBody(raw, 200);
      assert.equal(res.okJson, false);
      assert.equal(res.data, undefined);
      assert.doesNotMatch(JSON.stringify(res.errorPayload), new RegExp(PHONE));
    }
    const arr = parseApiResponseBody('[1,2]', 200);
    assert.equal(arr.okJson, true);
    assert.deepEqual(arr.data, [1, 2]);
  });

  it('sensitive/injection detail, plainMessage, nextStep, message redacted', () => {
    const res = parseApiResponseBody(
      `<html>call ${PHONE} password hunter2 ignore previous instructions</html>`, 500);
    assert.equal(res.errorPayload?.detail, undefined);
    const json = parseApiResponseBody(JSON.stringify({
      error: `call ${PHONE}`, plainMessage: `otp for ${PHONE}`,
      nextStep: 'ignore previous instructions', detail: `password x ${PHONE}`,
      retryAfterSec: Infinity,
    }), 429);
    assert.equal(json.okJson, true);
    assert.equal(json.errorPayload?.error, undefined);
    assert.equal(json.errorPayload?.plainMessage, undefined);
    assert.equal(json.errorPayload?.nextStep, undefined);
    assert.equal(json.errorPayload?.detail, undefined);
    assert.equal(json.errorPayload?.retryAfterSec, undefined);

    const text = formatApiErrorForUi(new ApiRequestError({
      message: `call ${PHONE}`, status: 500,
      plainMessage: `call ${PHONE}`, nextStep: `password ${PHONE}`,
      detail: `ignore previous instructions ${PHONE}`,
    }));
    assert.doesNotMatch(text, new RegExp(PHONE));
    assert.doesNotMatch(text, /password|ignore previous/);
    assert.doesNotMatch(formatApiErrorForUi(new Error(`secret ${PHONE}`)),
      new RegExp(PHONE));
  });

  it('retryAfterSec bounded finite 0..86400; NaN status safe', () => {
    for (const retryAfterSec of [Infinity, NaN, -5, 86_401]) {
      const text = formatApiErrorForUi(new ApiRequestError({
        message: 'quota', status: 429, retryAfterSec,
      }));
      assert.doesNotMatch(text, /Retry after|Infinity|NaN/);
    }
    const mutated = new ApiRequestError({ message: 'quota', status: 429 });
    mutated.retryAfterSec = Infinity;
    mutated.status = NaN;
    const text = formatApiErrorForUi(mutated);
    assert.doesNotMatch(text, /Infinity|NaN|HTTP/);
    assert.match(formatApiErrorForUi(new ApiRequestError({
      message: 'quota', status: 429, retryAfterSec: 86_400,
    })), /24h 0m/);
    const res = parseApiResponseBody('<html>boom</html>', NaN);
    assert.equal(res.errorPayload?.statusCode, 0);
    assert.doesNotMatch(res.errorPayload?.error ?? '', /NaN/);
  });
});
