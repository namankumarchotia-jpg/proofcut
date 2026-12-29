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
    const a = { reviewerModel: 'gemini/a', judgePromptHash: 'a1b2c3d4e5f6' };
    assert.equal(describeJudgeChange(a, { ...a }), null);
    assert.equal(describeJudgeChange(a, { ...a, reviewerModel: 'gemini/b' }), JUDGE_CHANGED_LABEL);
  });
});

describe('batch32 grounding fail-closed source fixes', () => {
  it('NaN/fractional/negative counts and caps never spend', async () => {
    const { decideGroundingFromProbe } = await import('./groundingPolicy');
    const nowMs = Date.parse('2026-12-14T00:00:00Z');
    assert.equal(decideGroundingFromProbe({ callsThisRun: NaN, nowMs }).useGrounding, false);
    assert.equal(decideGroundingFromProbe({ callsThisRun: 0, capPerRun: NaN, nowMs }).useGrounding, false);
    assert.equal(decideGroundingFromProbe({ callsThisRun: 0.5, nowMs }).useGrounding, false);
    assert.equal(decideGroundingFromProbe({ callsThisRun: -1, nowMs }).useGrounding, false);
    assert.equal(decideGroundingFromProbe({ callsThisRun: 0, nowMs: NaN }).useGrounding, false);
    assert.equal(decideGroundingFromProbe({ callsThisRun: 0, nowMs }).useGrounding, true);
  });

  it('future/corrupt probes untrusted; rate-limit junk retry never retries blind', async () => {
    const { decideGroundingFromProbe } = await import('./groundingPolicy');
    const nowMs = Date.parse('2026-12-14T00:00:00Z');
    const nowIso = new Date(nowMs).toISOString();
    assert.equal(decideGroundingFromProbe({
      callsThisRun: 0, nowMs,
      probe: { status: 'available', probedAt: '2099-01-01T00:00:00Z', detail: 'future' },
    }).useGrounding, false);
    assert.equal(decideGroundingFromProbe({
      callsThisRun: 0, nowMs, probe: { status: 'bogus', probedAt: nowIso, detail: 'x' } as never,
    }).useGrounding, false);
    assert.equal(decideGroundingFromProbe({
      callsThisRun: 0, nowMs,
      probe: { status: 'rate_limited_now', probedAt: nowIso, retryNotBefore: 'junk', detail: 'r' },
    }).useGrounding, false);
    assert.equal(decideGroundingFromProbe({
      callsThisRun: 0, nowMs,
      probe: { status: 'available', probedAt: nowIso, detail: 'ok' },
    }).useGrounding, true);
  });

  it('retryAfter -9999/Infinity sanitised to cooldown, never immediate or crash', async () => {
    const { sanitizeRetryAfterSec, buildGroundingRunRecord } = await import('./groundingPolicy');
    assert.equal(sanitizeRetryAfterSec(-9999), undefined);
    assert.equal(sanitizeRetryAfterSec(Infinity), undefined);
    assert.equal(sanitizeRetryAfterSec(30), 30);
    assert.equal(classifyGrounding429({ detail: 'per minute', retryAfterSec: -9999 }).retryAfterSec, undefined);
    const t = Date.parse('2026-12-14T00:00:00Z');
    const state = new GroundingState(createMemoryGroundingStore(), () => t);
    state.recordOutcome('k', {
      ok: false,
      verdict: { kind: 'per_minute', retryAfterSec: Infinity, reason: 'x' },
      detail: 'x',
    });
    assert.equal(state.decide('k', { callsThisRun: 0 }).useGrounding, false);
    const rec = buildGroundingRunRecord({ status: 'ok', reason: 'x', callsMade: NaN, callsCap: NaN });
    assert.equal(rec.factsNotSearchVerified, true);
    assert.equal(buildGroundingRunRecord({ status: 'ok', reason: 'x', callsMade: 0 }).factsNotSearchVerified, true);
    assert.equal(buildGroundingRunRecord({ status: 'ok', reason: 'x', callsMade: 0, cachedResult: true }).factsNotSearchVerified, true);
    assert.equal(buildGroundingRunRecord({ status: 'ok', reason: 'x', callsMade: 0, cachedResult: true, cacheEvidence: { topicKey: 'c|2026-12-14|t', cachedAt: '2026-12-14T00:00:00Z' }, nowMs: t }).factsNotSearchVerified, false);
    assert.equal(buildGroundingRunRecord({ status: 'ok', reason: 'x', callsMade: 1 }).factsNotSearchVerified, false);
    assert.equal(buildGroundingRunRecord({ status: 'ok', reason: 'x', callsMade: 5 }).factsNotSearchVerified, true);
  });
});
