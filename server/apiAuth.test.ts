import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { apiTokenBootMessage, apiTokenEnvInput, checkApiToken } from './apiAuth';
import { RateLimiter } from './rateLimit';
import { plainErrorMessage } from './plainError';

const base = { method: 'POST', path: '/api/creators/x/pause', desktopMode: false };

describe('API token gate for non-loopback binds', () => {
  it('loopback and desktop mode are unaffected (W4 token still governs desktop)', () => {
    assert.equal(checkApiToken({ ...base, bindHost: '127.0.0.1' }).allowed, true);
    // Batch77: desktopMode no longer opens a non-loopback bind.
    assert.equal(checkApiToken({ ...base, bindHost: '0.0.0.0', desktopMode: true }).allowed, false);
    assert.equal(checkApiToken({ ...base, bindHost: '0.0.0.0', path: '/index.html' }).allowed, true);
  });
  it('non-loopback + token set: requires matching Bearer or header, reads too', () => {
    const opts = { ...base, bindHost: '0.0.0.0', apiToken: 's3cret-token-value' };
    assert.equal(checkApiToken(opts).allowed, false);
    assert.equal(checkApiToken({ ...opts, authorization: 'Bearer wrong' }).allowed, false);
    assert.equal(checkApiToken({ ...opts, authorization: 'Bearer s3cret-token-value' }).allowed, true);
    assert.equal(checkApiToken({ ...opts, headerToken: 's3cret-token-value' }).allowed, true);
    assert.equal(checkApiToken({ ...opts, method: 'GET' }).allowed, false);
  });
  it('non-loopback + no token: warns by default, fails closed when required', () => {
    const v = checkApiToken({ ...base, bindHost: '0.0.0.0' });
    assert.equal(v.allowed, false); // fail-closed by default
    const optedOut = checkApiToken({ ...base, bindHost: '0.0.0.0', allowUnauthenticated: true });
    assert.equal(optedOut.allowed, true);
    assert.match(optedOut.allowed ? (optedOut.warning ?? '') : '', /PROOFCUT_API_TOKEN/);
    // requireToken wins over the preview opt-out if both are set
    assert.equal(checkApiToken({ ...base, bindHost: '0.0.0.0', requireToken: true, allowUnauthenticated: true }).allowed, false);
    const closed = checkApiToken({ ...base, bindHost: '0.0.0.0', requireToken: true });
    assert.equal(closed.allowed, false);
    assert.equal(closed.allowed ? 0 : closed.status, 503);
  });
  it('Claude Fix 6A: boot message is loud/actionable; env input is shared', () => {
    const closed = checkApiToken({ ...base, bindHost: '0.0.0.0' });
    const msg = apiTokenBootMessage(closed, '0.0.0.0') ?? '';
    assert.match(msg, /CLOSED/);
    assert.match(msg, /HOST=127\.0\.0\.1/);
    assert.match(msg, /PROOFCUT_ALLOW_UNAUTHENTICATED_API=1/);
    const open = checkApiToken({ ...base, bindHost: '127.0.0.1' });
    assert.equal(apiTokenBootMessage(open, '127.0.0.1'), null);
    const env = apiTokenEnvInput(
      { PROOFCUT_REQUIRE_API_TOKEN: '1', PROOFCUT_ALLOW_UNAUTHENTICATED_API: '1' } as any, '0.0.0.0');
    assert.equal(env.requireToken, true);
    assert.equal(env.allowUnauthenticated, true);
    assert.equal(checkApiToken({ ...env, ...base }).allowed, false); // require wins
  });
});

describe('rate limiter', () => {
  it('limits provider-test/TTS/upload-init per client, window resets', () => {
    let t = 1_000_000;
    const rl = new RateLimiter(undefined, () => t);
    for (let i = 0; i < 10; i++) assert.equal(rl.check('POST', '/api/providers/groq/test', '1.2.3.4'), null);
    const limited = rl.check('POST', '/api/providers/groq/test', '1.2.3.4');
    assert.equal(limited?.bucket, 'provider-test');
    assert.ok((limited?.retryAfterSec ?? 0) > 0);
    assert.equal(rl.check('POST', '/api/providers/groq/test', '5.6.7.8'), null); // other client
    assert.equal(rl.check('GET', '/api/creators', '1.2.3.4'), null); // unlisted route
    t += 61_000;
    assert.equal(rl.check('POST', '/api/providers/groq/test', '1.2.3.4'), null);
  });
});

describe('plain error messages', () => {
  it('leaky internals fall back; user-facing copy passes', () => {
    assert.equal(plainErrorMessage(new Error('ENOENT /home/user/data/creators/x/workspace.json'), 'Failed.'), 'Failed.');
    assert.equal(plainErrorMessage(new Error('GEMINI_API_KEY rejected {"error":1}'), 'Failed.'), 'Failed.');
    assert.equal(plainErrorMessage(new Error('Creator workspace not found.'), 'Failed.'), 'Creator workspace not found.');
    assert.equal(plainErrorMessage('boom', 'Failed.'), 'Failed.');
  });
});
