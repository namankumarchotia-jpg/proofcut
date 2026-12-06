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
