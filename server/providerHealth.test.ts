import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ProviderHealthRegistry, deadProviderTtlMs } from './providerHealth';

describe('ProviderHealthRegistry (dead-seat memory)', () => {
  it('remembers 402 for 30m and 400 for 5m, expires on TTL', () => {
    let now = 1_000_000;
    const reg = new ProviderHealthRegistry(() => now);
    reg.remember('meta', 402);
    reg.remember('grok', 400);
    assert.equal(reg.isDead('meta'), true);
    assert.equal(reg.isDead('grok'), true);
    now += 5 * 60_000; // 400 TTL elapsed, 402 still benched
    assert.equal(reg.isDead('grok'), false);
    assert.equal(reg.isDead('meta'), true);
    now += 25 * 60_000; // 402 TTL elapsed: seat is probed again
    assert.equal(reg.isDead('meta'), false);
    assert.deepEqual(reg.snapshot(), []);
  });

  it('429 benches only that provider/model seat briefly; 503 is not remembered', () => {
    let now = 0;
    const reg = new ProviderHealthRegistry(() => now);
    reg.remember('groq', 429, 'openai/gpt-oss-120b');
    assert.equal(reg.isDead('groq/openai/gpt-oss-120b'), true);
    assert.equal(reg.isDead('groq'), false, 'sibling model quota stays usable');
    assert.equal(reg.remember('gemini', 503), null);
    now += 60_000;
    assert.equal(reg.isDead('groq/openai/gpt-oss-120b'), false);
    assert.equal(deadProviderTtlMs(503), null);
  });

  it('plain-language health + measured reliability stats (ideas #4/#21)', () => {
    let now = 1_000;
    const reg = new ProviderHealthRegistry(() => now);
    reg.remember('meta', 402);
    reg.recordSuccess('groq', 163);
    reg.recordSuccess('groq', 237);
    const summary = reg.plainSummary();
    const meta = summary.find((x) => x.provider === 'meta');
    assert.equal(meta?.state, 'benched');
    assert.match(meta?.plainMessage ?? '', /No balance/);
    assert.ok((meta?.retryInSec ?? 0) > 0);
    const groq = summary.find((x) => x.provider === 'groq');
    assert.equal(groq?.state, 'working');
    assert.equal(groq?.avgLatencyMs, 200);
    assert.equal(reg.recentlySuccessful('groq', 30 * 60_000), true);
    now += 31 * 60_000;
    assert.equal(reg.recentlySuccessful('groq', 30 * 60_000), false);
  });

  it('success and explicit reset clear a benched seat immediately', () => {
    const reg = new ProviderHealthRegistry(() => 0);
    reg.remember('meta', 402);
    reg.recordSuccess('meta');
    assert.equal(reg.isDead('meta'), false);
    reg.remember('meta', 402);
    reg.remember('grok', 400);
    reg.reset('meta');
    assert.equal(reg.isDead('meta'), false);
    assert.equal(reg.isDead('grok'), true);
    reg.reset();
    assert.equal(reg.isDead('grok'), false);
  });

  it('a fresh failure re-arms the TTL from the latest failure', () => {
    let now = 0;
    const reg = new ProviderHealthRegistry(() => now);
    reg.remember('meta', 402);
    now += 29 * 60_000;
    reg.remember('meta', 402);
    now += 29 * 60_000;
    assert.equal(reg.isDead('meta'), true);
    now += 60_000;
    assert.equal(reg.isDead('meta'), false);
  });
});
