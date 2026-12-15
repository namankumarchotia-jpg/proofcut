import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { apiNotFoundBody, jsonBodyError, plainErrorMessage } from './plainError';

describe('plain API errors (11 Dec P3)', () => {
  it('unknown /api route body is plain JSON with a code', () => {
    const body = apiNotFoundBody('/nope');
    assert.equal(body.code, 'API_NOT_FOUND');
    assert.match(body.error, /No such API route/);
  });
  it('malformed JSON maps to plain 400, oversized to 413, others pass through', () => {
    const syntax = Object.assign(new SyntaxError('Unexpected token'), { status: 400, type: 'entity.parse.failed' });
    assert.deepEqual(jsonBodyError(syntax), {
      status: 400,
      error: 'That request was not valid JSON. Check the body and try again.',
      code: 'INVALID_JSON',
    });
    assert.equal(jsonBodyError({ type: 'entity.too.large', status: 413 })?.status, 413);
    assert.equal(jsonBodyError({ type: 'entity.too.large' }), null); // forged type alone (batch49A)
    assert.equal(jsonBodyError(new Error('boom')), null);
    assert.equal(jsonBodyError(null), null);
  });
  it('plainErrorMessage still hides internals', () => {
    assert.equal(plainErrorMessage(new Error('/home/user/secret/path failed'), 'Fallback sentence.'), 'Fallback sentence.');
  });
});
