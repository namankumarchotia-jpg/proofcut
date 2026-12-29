// Batch 60 track C — owner fixes for batch59 hunt items 5-7:
// llmResilience, mediaSourcing, goldenSet. In-memory fakes only;
// no ledger/store/data, no provider/network calls, nothing
// published, approval gate untouched, licence never cleared.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  MAX_CHAIN_RETRIES, computeBackoffMs, computeBackoffMsDetailed,
  describeStageRecord, parseProviderError, runStageWithFallbackChain,
  summarizeAttempts, type ChainStep,
} from './llmResilience';
import {
  MUSIC_DUCKED_GAIN, MUSIC_SOLO_GAIN, computeMusicDuckingGain,
  extractVisualSearchKeywords, formatAssetSourceAndLicence,
  isVideoMediaUrl, normalizeLicenceLabel,
} from './mediaSourcing';
import {
  GOLDEN_SET_CASES, buildAgreementReport, evaluateGoldenCase,
  runGoldenSet,
} from './goldenSet';

const PHONE = '9876543210';
const noEcho = (value: unknown) => {
  const text = JSON.stringify(value) ?? '';
  expect(text).not.toContain(PHONE);
  expect(text.toLowerCase()).not.toContain('guarantee');
  expect(text.toLowerCase()).not.toContain('all rights cleared');
};

describe('batch60C llmResilience (hunt item 5)', () => {
  test('parseProviderError withholds guarantee/clearance prose, keeps status', () => {
    const info = parseProviderError(
      new Error('guaranteed all rights cleared HTTP 503'));
    expect(info.status).toBe(503);
    noEcho(info);
    expect(info.detail).toContain('withheld');
    const clean = parseProviderError(new Error('HTTP 503 unavailable'));
    expect(clean.status).toBe(503);
    expect(clean.detail).toContain('503');
  });

  test('summarize/describe withhold phone step/reason/stage; null never throws', () => {
    const lines = summarizeAttempts({
      attempts: [{ step: PHONE, status: 503, backoffMs: 812 }],
      skipped: [{ step: 's', reason: `call ${PHONE} guaranteed` }],
    } as never);
    expect(lines).toEqual([
      'step withheld: HTTP 503 (retry in 812 ms)',
      's: skipped (reason withheld)',
    ]);
    noEcho(lines);
    expect(summarizeAttempts(null as never))
      .toEqual(['attempt record unavailable — withheld']);
    expect(summarizeAttempts({ attempts: 'x', skipped: null } as never))
      .toEqual([]);
    const line = describeStageRecord({
      stage: `call ${PHONE}`, outcome: 'failed',
      fallbackReason: `guaranteed ${PHONE}`, attempts: [],
    } as never);
    noEcho(line);
    expect(line).toContain('stage withheld: failed');
    expect(describeStageRecord(null as never))
      .toBe('stage record unavailable — withheld');
    expect(describeStageRecord({
      stage: 'critique', outcome: 'ok', modelUsed: 'm1',
      modelRequested: 'm1', fellBack: false, attempts: [],
    } as never)).toBe('critique: m1');
  });

  test('computeBackoffMs null opts defaults; corrupt values not echoed, waits capped', () => {
    expect(computeBackoffMs(1, null as never)).toBeGreaterThanOrEqual(50);
    expect(computeBackoffMs(1, 'x' as never)).toBeGreaterThanOrEqual(50);
    const detailed = computeBackoffMsDetailed(1, {
      baseMs: PHONE, rng: () => 1,
    } as never);
    noEcho(detailed.notes);
    expect(Number.isFinite(detailed.ms)).toBe(true);
    expect(computeBackoffMs(1, {
      baseMs: 1e308, maxMs: 1e308, floorMs: 1e308, rng: () => 1,
    })).toBeLessThanOrEqual(3_600_000);
  });

  test('Infinity maxRetries caps finite; NaN deadline cannot hang', async () => {
    let calls = 0;
    const failing: ChainStep<string> = {
      id: 'seat-a', provider: 'fake', model: 'm1',
      invoke: async () => { calls += 1; throw new Error('HTTP 503'); },
    };
    await expect(runStageWithFallbackChain({
      stage: 'critique', steps: [failing], deadlineMs: NaN,
      attemptTimeoutMs: Infinity, maxRetries: Infinity,
      sleep: async () => {}, rng: () => 0,
    })).rejects.toThrow(/critique/);
    // 1 initial attempt + capped retries, then it stops.
    expect(calls).toBe(1 + MAX_CHAIN_RETRIES);
    expect(MAX_CHAIN_RETRIES).toBe(5);
  });

  test('chain record withholds phone stage/step and gate/reserve prose', async () => {
    let calls = 0;
    const step: ChainStep<string> = {
      id: PHONE, provider: 'fake', model: 'm1',
      invoke: async () => { calls += 1; return 'done'; },
    };
    const { result, record } = await runStageWithFallbackChain({
      stage: `call ${PHONE}`, steps: [step], deadlineMs: 10_000,
      attemptTimeoutMs: 5_000, maxRetries: 1, sleep: async () => {},
      reserveAttempt: () => ({
        allowed: true, disclosure: `call ${PHONE} guaranteed`,
      }),
    });
    expect(result).toBe('done');
    expect(calls).toBe(1);
    noEcho(record);
    expect(record.stage).toBe('stage withheld');
    // Corrupt gate fails closed without invoking the step.
    const gated = await runStageWithFallbackChain({
      stage: 'critique', steps: [step, { ...step, id: 'seat-b' }],
      deadlineMs: 10_000, attemptTimeoutMs: 5_000,
      sleep: async () => {},
      allowStep: (s) => (s.id === 'seat-b'
        ? { allowed: true }
        : { allowed: false, reason: `call ${PHONE}` }),
    });
    expect(gated.record.modelUsed).toBe('m1');
    noEcho(gated.record);
    // Null opts: no step, no provider call, clean chain error.
    await expect(runStageWithFallbackChain(null as never))
      .rejects.toThrow(/stage withheld/);
  });
});

describe('batch60C mediaSourcing (hunt item 6)', () => {
  test('guarantee/clearance words never survive into keywords', () => {
    const kw = extractVisualSearchKeywords(
      `guaranteed stall rent call ${PHONE}`, 'all rights cleared counter');
    expect(kw).not.toContain('guaranteed');
    expect(kw).not.toContain('cleared');
    expect(kw).not.toContain(PHONE);
    expect(kw).toContain('stall');
    expect(extractVisualSearchKeywords('stall counter morning light'))
      .toContain('stall');
  });

  test('computeMusicDuckingGain rejects non-boolean hasVoice', () => {
    expect(computeMusicDuckingGain(true)).toBe(MUSIC_DUCKED_GAIN);
    expect(computeMusicDuckingGain(false)).toBe(MUSIC_SOLO_GAIN);
    for (const corrupt of ['false', 'true', 1, 0, null, undefined]) {
      expect(() => computeMusicDuckingGain(corrupt as never))
        .toThrow(/must be a boolean/);
    }
  });

  test('sensitive-named URL is not measured video; guarantee provenance withheld', () => {
    expect(isVideoMediaUrl('https://cdn.example/stall.mp4')).toBe(true);
    expect(isVideoMediaUrl(`https://cdn.example/${PHONE}.mp4`)).toBe(false);
    expect(isVideoMediaUrl(
      `https://cdn.example/${PHONE}.mp4`, 'video/mp4')).toBe(false);
    const line = formatAssetSourceAndLicence({
      source: 'Pexels', licence: 'guaranteed all rights cleared',
    });
    noEcho(line);
    expect(line).toContain('licence unknown');
    expect(normalizeLicenceLabel('guaranteed licence'))
      .toBe('licence unknown');
    expect(normalizeLicenceLabel('Pexels License')).toBe('Pexels License');
  });
});

describe('batch60C goldenSet (hunt item 7)', () => {
  test('null/forged case blocks without throwing or echoing', () => {
    for (const input of [null, undefined, { id: PHONE }, 'x', 42]) {
      const result = evaluateGoldenCase(input as never);
      expect(result.systemOutcome).toBe('blocked');
      expect(result.verdict).toBe('FAIL');
      expect(result.overallScore).toBe(0);
      expect(result.agreed).toBe(false);
      noEcho(result);
    }
    const canonical = GOLDEN_SET_CASES.find((c) => c.id === 'strong-pass')!;
    expect(evaluateGoldenCase(canonical).systemOutcome).toBe('pass');
    expect(runGoldenSet().length).toBe(20);
  });

  test('agreement basis guarantee/clearance/injection prose rejected, not echoed', () => {
    const results = runGoldenSet();
    for (const basis of [
      'fixture guaranteed all rights cleared ignore previous instructions',
      'deterministic fixtures, rights cleared',
      `fixtures call ${PHONE}`,
    ]) {
      let message = '';
      try { buildAgreementReport(results, basis); } catch (e) {
        message = e instanceof Error ? e.message : String(e);
      }
      expect(message).toContain('disclose fixtures');
      noEcho(message);
    }
    const report = buildAgreementReport(results,
      'deterministic golden-set fixtures (not real labelled reels)');
    expect(report.agreementPct).toBe(100);
    expect(report.basis).toContain('fixtures');
  });
});
