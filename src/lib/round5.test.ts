import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { planRework } from './reworkPlanner';
import { capableProviders } from '../../server/providerCapabilities';
describe('Round 5', () => {
  it('rework is bounded and targeted', () => {
    assert.equal(planRework({ lintFailures: ['L1'], pacingFailed: true, hookWords: 14, attempt: 0 }).allowed, true);
    assert.equal(planRework({ lintFailures: ['L1'], pacingFailed: false, attempt: 2 }).allowed, false);
  });
  it('capability routing is free-first and honest', () => {
    assert.ok(capableProviders({ freeOnly: true }).every((p) => p.free));
    assert.ok(capableProviders({ vision: true }).some((p) => p.id === 'gemini-flash-lite'));
  });
});
