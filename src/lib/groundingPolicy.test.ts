import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  GroundingState, classifyGrounding429, createMemoryGroundingStore, scanUnverifiedClaims,
} from './groundingPolicy';
import { JUDGE_CHANGED_LABEL, describeJudgeChange } from './judgeRecord';

describe('Search Grounding policy', () => {
  it('4-T4: a quota or unclear 429 stops further grounded calls until the probe expires', () => {
    let t = Date.parse('2026-12-07T00:00:00Z');
    const state = new GroundingState(createMemoryGroundingStore(), () => t);
    const verdict = classifyGrounding429({ detail: 'RESOURCE_EXHAUSTED' });
    assert.equal(verdict.kind, 'quota_zero_or_exhausted');
    state.recordOutcome('platform', { ok: false, verdict, detail: 'x' });
    assert.equal(state.decide('platform', { callsThisRun: 0 }).useGrounding, false);
    t += 25 * 3600 * 1000;
    assert.equal(state.decide('platform', { callsThisRun: 0 }).useGrounding, true);
  });

  it('4-T5: only a clear per-minute payload is treated as per-minute', () => {
    assert.equal(classifyGrounding429({ detail: 'PerMinute limit', retryAfterSec: 5 }).kind, 'per_minute');
    assert.equal(classifyGrounding429({ detail: 'PerMinute and PerDay' }).kind, 'quota_zero_or_exhausted');
  });

  it('flags figures in ungrounded text', () => {
    assert.equal(scanUnverifiedClaims([{ where: 'hook', text: 'Index funds return 12% every year.' }]).length, 1);
  });

  it('4-T7: a different judge model or prompt is not comparable', () => {
    const a = { reviewerModel: 'gemini/a', judgePromptHash: '1' };
    assert.equal(describeJudgeChange(a, { ...a }), null);
    assert.equal(describeJudgeChange(a, { ...a, reviewerModel: 'gemini/b' }), JUDGE_CHANGED_LABEL);
  });
});
