import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CircuitBreaker, StageChainError, runStageWithFallbackChain, type ChainStep } from './llmResilience';
import { FAILURE_MODE_26 } from './failureModes';

const http = (n: number) => new Error(`HTTP ${n}`);
function step(model: string, outcomes: Array<Error | string>, keyGroup?: string): ChainStep<string> {
  return {
    id: model, provider: 'fake', model, keyGroup,
    invoke: async () => {
      const next = outcomes.shift() ?? 'ok';
      if (next instanceof Error) throw next;
      return next;
    },
  };
}
const run = (steps: ChainStep<string>[], extra: Partial<Parameters<typeof runStageWithFallbackChain>[0]> = {}) =>
  runStageWithFallbackChain<string>({
    stage: 'Script', steps, deadlineMs: 60_000, attemptTimeoutMs: 10_000, sleep: async () => {}, rng: () => 0,
    overloadMessage: FAILURE_MODE_26.userMessage, ...(extra as object),
  });

describe('LLM fallback chain (fault injection, DIAGNOSIS 4.4)', () => {
  it('4-T1: one 503 then success stays on the same model', async () => {
    const { record } = await run([step('a', [http(503), 'ok']), step('b', [])]);
    assert.equal(record.fellBack, false);
    assert.equal(record.attempts.length, 2);
  });

  it('4-T2: three 503s fall back and say so with failure mode #26', async () => {
    const { record } = await run([step('a', [http(503), http(503), http(503)]), step('b', ['ok'])]);
    assert.equal(record.modelUsed, 'b');
    assert.match(record.userMessage ?? '', /busy.*used b/);
  });

  it('4-T3: the circuit opens, then closes after a successful probe', async () => {
    let t = 0;
    const breaker = new CircuitBreaker({ now: () => t });
    await run([step('a', [http(503), http(503), http(503)]), step('b', [])], { breaker });
    const skipped = await run([step('a', []), step('b', [])], { breaker });
    assert.equal(skipped.record.modelUsed, 'b');
    t = 61_000;
    assert.equal((await run([step('a', []), step('b', [])], { breaker })).record.modelUsed, 'a');
  });

  it('a probe that ends in a non-retryable error does not leave the model stuck', async () => {
    let t = 0;
    const breaker = new CircuitBreaker({ now: () => t });
    await run([step('a', [http(503), http(503), http(503)]), step('b', [])], { breaker });
    t = 61_000;
    await run([step('a', [http(400)]), step('b', [])], { breaker });
    assert.equal((await run([step('a', []), step('b', [])], { breaker })).record.modelUsed, 'a');
  });

  it('4-T6: a rejected key is not retried and blocks its key group', async () => {
    await assert.rejects(
      run([step('a', [http(403)], 'k1'), step('b', [], 'k1')]),
      (e: unknown) => e instanceof StageChainError && e.record.attempts.length === 1 && e.record.skipped.length === 1
    );
  });
});

describe('account-level provider blocking (PR-B)', () => {
  it('402 benches the whole provider across per-model key groups in one stage', async () => {
    let secondModelCalls = 0;
    const steps: ChainStep<string>[] = [
      { id: 'groq/m1', provider: 'groq', model: 'm1', keyGroup: 'groq/m1', invoke: async () => { throw http(402); } },
      { id: 'groq/m2', provider: 'groq', model: 'm2', keyGroup: 'groq/m2', invoke: async () => { secondModelCalls += 1; return 'never'; } },
      { id: 'openai/m', provider: 'openai', model: 'm', invoke: async () => 'paid last' },
    ];
    const { result, record } = await run(steps);
    assert.equal(result, 'paid last');
    assert.equal(secondModelCalls, 0);
    assert.ok(record.skipped.some((x) => x.step === 'groq/m2' && x.reason.includes('402')));
  });

  it('400 blocks the key group but not other providers', async () => {
    const steps: ChainStep<string>[] = [
      step('a', [http(400)], 'g1'),
      step('b', ['never'], 'g1'),
      { id: 'c', provider: 'other', model: 'c', invoke: async () => 'ok-c' },
    ];
    const { result, record } = await run(steps);
    assert.equal(result, 'ok-c');
    assert.ok(record.skipped.some((x) => x.step === 'b'));
  });
});
