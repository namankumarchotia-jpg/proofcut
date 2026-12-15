import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assertHookIsFresh, assertHookQuality, collectAllPackExemplars, ensureFreshHook,
  fallbackHookFromTopic, repairHook, runWithHookGuard, HookFreshnessError,
} from './hookGuard';

const exemplars = collectAllPackExemplars();
// Exact live failure, 11 Dec: Stage 2 HOOK_NOT_FRESH 502 on this hook.
const REJECTED = 'Stop hauling massive bags you never actually use.';
const TOPIC = 'packing light for travel';

describe('hook repair (generation must not hard-fail on freshness)', () => {
  it('exact rejected hook: guard rejects it, repair names the topic within 9 words', () => {
    assert.throws(
      () => assertHookIsFresh(REJECTED, exemplars, TOPIC),
      (err: unknown) => err instanceof HookFreshnessError && /topic keyword/.test(err.reason),
    );
    const ensured = repairHook(REJECTED, exemplars, TOPIC);
    assert.equal(ensured.source, 'repaired');
    assert.ok(ensured.hook.split(/\s+/).length <= 9, ensured.hook);
    assert.match(ensured.hook.toLowerCase(), /packing|light|travel/);
    // Repaired hook passes the same guard that rejected the original.
    assertHookIsFresh(ensured.hook, exemplars, TOPIC);
    assertHookQuality(ensured.hook);
    assert.match(ensured.note ?? '', /repaired deterministically/);
  });

  it('provider twice bad -> fallback/repair succeeds, no throw, retry instruction names keywords', async () => {
    let calls = 0;
    let retryInstruction = '';
    const ensured = await ensureFreshHook(
      async (_rejected, instruction) => {
        calls += 1;
        if (instruction) retryInstruction = instruction;
        return REJECTED;
      },
      exemplars,
      TOPIC,
    );
    assert.equal(calls, 2, 'one provider retry, then repair — not endless retries');
    assert.match(retryInstruction, /topic keywords or a concrete synonym of it.*: packing, light, travel/); // batch 9 synonym widening
    assert.equal(ensured.source, 'repaired');
    assertHookIsFresh(ensured.hook, exemplars, TOPIC);
  });

  it('provider twice empty/generic -> labelled fallback template naming the topic', async () => {
    const ensured = await ensureFreshHook(async () => 'Did you know this thing', exemplars, TOPIC);
    assert.ok(ensured.source === 'repaired' || ensured.source === 'fallback_template');
    assertHookIsFresh(ensured.hook, exemplars, TOPIC);
    assertHookQuality(ensured.hook);
    const empty = await ensureFreshHook(async () => '', exemplars, TOPIC);
    assert.equal(empty.source, 'fallback_template');
    assert.match(empty.note ?? '', /Fallback template hook/);
    assertHookIsFresh(empty.hook, exemplars, TOPIC);
  });

  it('guard still catches empty and generic hooks (quality check unchanged)', () => {
    assert.throws(() => assertHookIsFresh('', exemplars, TOPIC), HookFreshnessError);
    assert.throws(() => assertHookQuality('Did you know saving works'), HookFreshnessError);
    assert.throws(
      () => assertHookQuality('Most people treat index funds like a casino rather than a machine.'),
      HookFreshnessError,
    );
  });

  it('good provider hook passes untouched; banned opener is stripped in repair', async () => {
    const good = await ensureFreshHook(async () => 'Packing light saves your back', exemplars, TOPIC);
    assert.deepEqual([good.hook, good.source], ['Packing light saves your back', 'provider']);
    const repaired = repairHook(
      'Most people treat index funds like a casino rather than a machine.',
      exemplars,
      'index funds for beginners',
    );
    assert.ok(repaired.hook.split(/\s+/).length <= 9, repaired.hook);
    assertHookIsFresh(repaired.hook, exemplars, 'index funds for beginners');
    assertHookQuality(repaired.hook);
  });

  it('fallback hook is <=9 words, names topic, passes guard', () => {
    const fb = fallbackHookFromTopic('personal finance index funds and inflation', exemplars);
    assert.ok(fb.split(/\s+/).length <= 9, fb);
    assertHookIsFresh(fb, exemplars, 'personal finance index funds and inflation');
  });

  it('runWithHookGuard no longer rejects on canned output — it repairs/falls back', async () => {
    let calls = 0;
    const hook = await runWithHookGuard(
      async () => { calls += 1; return REJECTED; },
      exemplars,
      TOPIC,
    );
    assert.equal(calls, 2);
    assertHookIsFresh(hook, exemplars, TOPIC);
  });
});
