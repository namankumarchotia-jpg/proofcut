import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { transcribeWavWithEarsLane, type SttEarsClient } from './sttEars';
import { createQuotaBudget } from './quotaBudget';

// Batch 17 lane A — ears quota fiction fixes. Mocked transport only:
// no provider call leaves the process, no quota spend. Denial honoured
// (no call), 429 never retried on the second key/model, and the daily
// cap binds every attempt including retries.

function wavFixture(): string {
  const frames = 16000;
  const buf = Buffer.alloc(44 + frames * 2);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + frames * 2, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(16000, 24);
  buf.writeUInt32LE(16000 * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(frames * 2, 40);
  return buf.toString('base64');
}

function withTwoKeys<T>(fn: () => Promise<T>): Promise<T> {
  const prevA = process.env.GEMINI_API_KEY;
  const prevB = process.env.USER_GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-primary-key';
  process.env.USER_GEMINI_API_KEY = 'test-secondary-key';
  return fn().finally(() => {
    if (prevA === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevA;
    if (prevB === undefined) delete process.env.USER_GEMINI_API_KEY;
    else process.env.USER_GEMINI_API_KEY = prevB;
  });
}

describe('batch17a ears quota enforcement', () => {
  it('adversarial: quota denial = NO provider call, ears unavailable disclosed', async () => {
    let calls = 0;
    const budget = createQuotaBudget({
      stateFile: null,
      config: {
        totalDaily: 20,
        reserve: 2,
        caps: { generation: 7, critique: 4, vision: 3, stt: 0, sweep_ml: 2 },
      },
    });
    const res = await transcribeWavWithEarsLane({
      wavBase64: wavFixture(),
      keySource: 'platform',
      totalDurationSec: 1,
      retryBackoffMs: 0,
      reserveAttempt: () => budget.trySpend('stt'),
      clientFactory: (): SttEarsClient => ({
        models: {
          generateContent: async () => {
            calls += 1;
            return { text: '{"lines":[{"startSec":0,"endSec":1,"text":"must never be heard"}]}' };
          },
        },
      }),
    });
    assert.equal(calls, 0, 'denied reservation makes no provider call');
    assert.equal(res.providerAttempts, 0);
    assert.equal(res.quotaDenied, true);
    assert.equal(res.lines.length, 0);
    assert.match(res.sttEngine, /^Unavailable \(quota budget denied/);
    assert.match(res.attemptedChain.join(' '), /ears quota DENIED.*no provider call made/);
  });

  it('adversarial: HTTP 429 never retries on the second key or fallback model', async () => {
    await withTwoKeys(async () => {
      const seen: string[] = [];
      const budget = createQuotaBudget({ stateFile: null });
      const res = await transcribeWavWithEarsLane({
        wavBase64: wavFixture(),
        keySource: 'platform',
        totalDurationSec: 1,
        retryBackoffMs: 0,
        reserveAttempt: () => budget.trySpend('stt'),
        clientFactory: (apiKey): SttEarsClient => ({
          models: {
            generateContent: async (req) => {
              seen.push(`${apiKey}:${req.model}`);
              throw Object.assign(new Error('429 RESOURCE_EXHAUSTED quota exceeded'), { status: 429 });
            },
          },
        }),
      });
      assert.deepEqual(seen, ['test-primary-key:gemini-3.1-flash-lite'], 'exactly one call, no key-2 retry');
      assert.equal(res.providerAttempts, 1);
      assert.equal(res.lines.length, 0);
      assert.match(res.attemptedChain.join(' '), /429.*no retry on the second key/);
      // The one attempt was counted before the call.
      assert.equal(budget.snapshot().lanes.stt.spentToday, 1);
    });
  });

  it('cap binds retries: second attempt denied at cap 1, exactly one call total', async () => {
    let calls = 0;
    const budget = createQuotaBudget({
      stateFile: null,
      config: {
        totalDaily: 20,
        reserve: 2,
        caps: { generation: 7, critique: 4, vision: 3, stt: 1, sweep_ml: 2 },
      },
    });
    const res = await transcribeWavWithEarsLane({
      wavBase64: wavFixture(),
      keySource: 'platform',
      totalDurationSec: 1,
      retryBackoffMs: 0,
      reserveAttempt: () => budget.trySpend('stt'),
      clientFactory: (): SttEarsClient => ({
        models: {
          generateContent: async (req) => {
            calls += 1;
            if (req.model === 'gemini-3.1-flash-lite') {
              throw Object.assign(new Error('404 NOT_FOUND model not found'), { status: 404 });
            }
            return { text: '{"lines":[{"startSec":0,"endSec":1,"text":"fallback must not run"}]}' };
          },
        },
      }),
    });
    assert.equal(calls, 1, 'retry denied by cap, fallback model never called');
    assert.equal(res.providerAttempts, 1);
    assert.equal(res.quotaDenied, true);
    assert.equal(res.lines.length, 0);
    assert.match(res.attemptedChain.join(' '), /ears quota DENIED for attempt 2/);
    assert.equal(budget.snapshot().lanes.stt.spentToday, 1);
  });

  it('auth retry on key 2 still works and BOTH attempts are quota-counted', async () => {
    await withTwoKeys(async () => {
      const seen: string[] = [];
      const budget = createQuotaBudget({ stateFile: null });
      const res = await transcribeWavWithEarsLane({
        wavBase64: wavFixture(),
        keySource: 'platform',
        totalDurationSec: 1,
        retryBackoffMs: 0,
        reserveAttempt: () => budget.trySpend('stt'),
        clientFactory: (apiKey): SttEarsClient => ({
          models: {
            generateContent: async (req) => {
              seen.push(`${apiKey}:${req.model}`);
              if (apiKey === 'test-primary-key') {
                throw Object.assign(new Error('401 UNAUTHENTICATED'), { status: 401 });
              }
              return { text: '{"lines":[{"startSec":0,"endSec":1,"text":"heard on key two"}]}' };
            },
          },
        }),
      });
      assert.deepEqual(seen, [
        'test-primary-key:gemini-3.1-flash-lite',
        'test-secondary-key:gemini-3.1-flash-lite',
      ]);
      assert.equal(res.lines.length, 1);
      assert.equal(res.providerAttempts, 2);
      assert.equal(budget.snapshot().lanes.stt.spentToday, 2, 'retry counted, not free');
    });
  });

  it('capped lane cannot draw the protected reserve', async () => {
    const budget = createQuotaBudget({ stateFile: null });
    assert.equal(budget.trySpend('stt').allowed, true);
    assert.equal(budget.trySpend('stt').allowed, true);
    const third = budget.trySpend('stt');
    assert.equal(third.allowed, false, 'stt cap 2 binds despite reserve remaining');
    assert.equal(third.fromReserve, 0);
    assert.ok(budget.snapshot().reserveRemaining > 0);
  });
});
