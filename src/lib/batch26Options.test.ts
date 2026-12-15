import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  auditAssPrimitives, auditContrastInputs, auditCostLedger, auditFingerprintSafety,
  auditLicenceProse, auditSelfDuplicate, strictCheckCostLimits, strictStableStringify,
  strictWrapCaption,
} from './batch26Options';

// Batch 26 piece D — dry fixtures only; no network/quota/publish.
// Each block pins a probed defect from docs/batch26-new-options.md.

const LIMITS = { maxPerReelUsd: 0.25, maxDailyUsd: 2, maxMonthlyUsd: 5 };

describe('strictCheckCostLimits (costCalculator NaN fail-open)', () => {
  it('blocks NaN estimate / spent / limits that legacy allows', () => {
    assert.equal(strictCheckCostLimits({ spentThisMonthUsd: 999, estimatedNextStepUsd: NaN, limits: LIMITS }).allowed, false);
    assert.equal(strictCheckCostLimits({ spentThisMonthUsd: NaN, estimatedNextStepUsd: 999, limits: LIMITS }).allowed, false);
    assert.equal(strictCheckCostLimits({ spentThisMonthUsd: 0, estimatedNextStepUsd: 0.01, limits: { maxPerReelUsd: NaN, maxDailyUsd: NaN, maxMonthlyUsd: NaN } }).allowed, false);
  });
  it('blocks negative estimate, allows sane spend, still enforces caps', () => {
    assert.equal(strictCheckCostLimits({ spentThisMonthUsd: 4.99, estimatedNextStepUsd: -100, limits: LIMITS }).allowed, false);
    assert.equal(strictCheckCostLimits({ spentTodayUsd: 0.5, currentRunSpentUsd: 0.1, spentThisMonthUsd: 1, estimatedNextStepUsd: 0.01, limits: LIMITS }).allowed, true);
    const capped = strictCheckCostLimits({ spentTodayUsd: 0.5, currentRunSpentUsd: 0.1, spentThisMonthUsd: 4.99, estimatedNextStepUsd: 0.02, limits: LIMITS });
    assert.equal(capped.allowed, false);
    assert.equal(capped.blockedBy, 'monthly');
    assert.equal(strictCheckCostLimits({ spentThisMonthUsd: 1, estimatedNextStepUsd: 0.01, limits: LIMITS }).blockedBy, 'corrupt_input');
  });
});

describe('auditCostLedger', () => {
  it('reconciles clean ledger', () => {
    const r = auditCostLedger({ stages: [{ stage: 'script', model: 'gemini-3.5-flash', costUsd: 0.01, inputTokens: 100 }], declaredTotalUsd: 0.01 });
    assert.equal(r.verdict, 'pass');
    assert.equal(r.reconciledTotalUsd, 0.01);
  });
  it('blocks NaN cost and declared-total mismatch', () => {
    assert.equal(auditCostLedger({ stages: [{ stage: 'x', costUsd: NaN }] }).verdict, 'block');
    assert.equal(auditCostLedger({ stages: [{ stage: 'x', costUsd: 0.01 }], declaredTotalUsd: 0.02 }).verdict, 'block');
  });
  it('flags unknown-rate $0 stage as lower bound, not exact', () => {
    const r = auditCostLedger({ stages: [{ stage: 'vision', model: 'mystery-model', costUsd: 0, inputTokens: 500, errorMessage: 'Cost unknown for model mystery-model — recorded $0, not estimated.' }] });
    assert.equal(r.verdict, 'warn');
    assert.deepEqual(r.unknownCostStages, ['vision']);
  });
  it('does not flag a genuinely free seat', () => {
    const r = auditCostLedger({ stages: [{ stage: 'tts', model: 'edge-tts', provider: 'edge_tts', costUsd: 0, inputTokens: 500 }] });
    assert.equal(r.verdict, 'pass');
    // Batch 40: the id alone (no verified seat) is a lower bound.
    const unseated = auditCostLedger({ stages: [{ stage: 'tts', model: 'edge-tts', costUsd: 0, inputTokens: 500 }] });
    assert.equal(unseated.verdict, 'warn');
    const suffix = auditCostLedger({ stages: [{ stage: 'x', model: 'gpt-5-pro:free', provider: 'openai', costUsd: 0, inputTokens: 500 }] });
    assert.equal(suffix.verdict, 'warn');
  });
});

describe('auditLicenceProse (prose restriction leak)', () => {
  it('blocks permissive token contradicted by prose, agency mode', () => {
    for (const label of [
      'CC-BY 4.0, no commercial use',
      'CC-BY 4.0 editorial use only',
      'CC-BY 4.0, personal use only',
      'Pixabay License - editorial use only',
      'CC BY 4.0, derivatives not allowed',
      'Public Domain, commercial use prohibited',
    ]) assert.equal(auditLicenceProse(label).verdict, 'block', label);
  });
  it('personal mode warns instead of blocking; clean CC-BY passes', () => {
    assert.equal(auditLicenceProse('CC-BY 4.0, no commercial use', 'personal').verdict, 'warn');
    assert.equal(auditLicenceProse('CC-BY 4.0').verdict, 'pass');
    assert.equal(auditLicenceProse('licence unknown').verdict, 'block');
  });
  it('attribution-required warns, does not block', () => {
    const r = auditLicenceProse('CC-BY 4.0, attribution required');
    assert.equal(r.verdict, 'warn');
    assert.ok(r.restrictions.includes('attribution-required'));
  });
});

describe('caption render integrity', () => {
  it('strict wrap preserves every character and blocks corrupt width', () => {
    const ok = strictWrapCaption('hello brave new world of captions', 10);
    assert.equal(ok.verdict, 'pass');
    assert.equal((ok.wrapped ?? '').replace(/\s+/g, ''), 'hellobravenewworldofcaptions');
    // Legacy wrapCaptionLines(text, NaN) === '' — silent caption loss.
    assert.equal(strictWrapCaption('hello world', NaN).verdict, 'block');
    assert.equal(strictWrapCaption('hello world', -1).verdict, 'block');
    assert.equal(strictWrapCaption('   ', 20).verdict, 'block');
  });
  it('blocks bidi controls, bad ASS colour/alpha/timestamps', () => {
    assert.equal(strictWrapCaption('pay\u202Etxt now please', 20).verdict, 'block');
    assert.equal(auditAssPrimitives({ hex: 'red' }).verdict, 'block');
    assert.equal(auditAssPrimitives({ hex: '#ffffff', alphaHex: 'ZZ' }).verdict, 'block');
    assert.equal(auditAssPrimitives({ startSec: NaN, endSec: 2 }).verdict, 'block');
    assert.equal(auditAssPrimitives({ startSec: 2, endSec: 2 }).verdict, 'block');
    assert.equal(auditAssPrimitives({ hex: '#ffffff', alphaHex: '00', startSec: 0, endSec: 2 }).verdict, 'pass');
  });
  it('blocks out-of-range contrast inputs (ratio 482.97 probed)', () => {
    assert.equal(auditContrastInputs({ r: 999, g: 999, b: 999 }).verdict, 'block');
    assert.equal(auditContrastInputs({ r: 255, g: 255, b: 255 }, NaN).verdict, 'block');
    assert.equal(auditContrastInputs({ r: 255, g: 255, b: 255 }, 0.5).verdict, 'pass');
  });
});

describe('strict approval fingerprint', () => {
  it('distinguishes states legacy stringify collapses', () => {
    assert.notEqual(strictStableStringify({ a: NaN }), strictStableStringify({ a: null }));
    assert.notEqual(strictStableStringify({ a: Infinity }), strictStableStringify({ a: -Infinity }));
    assert.notEqual(strictStableStringify({ a: undefined }), strictStableStringify({}));
    assert.notEqual(strictStableStringify({ a: -0 }), strictStableStringify({ a: 0 }));
    assert.equal(strictStableStringify({ b: 1, a: 2 }), strictStableStringify({ a: 2, b: 1 }));
  });
  it('throws on circular instead of collapsing', () => {
    const circ: Record<string, unknown> = { a: 1 };
    circ.self = circ;
    assert.throws(() => strictStableStringify(circ));
  });
  it('safety audit names unsafe paths', () => {
    const r = auditFingerprintSafety({ scenes: [{ durationSec: NaN }, { durationSec: 3, note: undefined }] });
    assert.equal(r.safe, false);
    assert.equal(r.unsafePaths.length, 2);
    assert.equal(auditFingerprintSafety({ scenes: [{ durationSec: 3 }] }).safe, true);
  });
});

describe('auditSelfDuplicate', () => {
  const script = 'three mistakes kill your savings account every single month without you noticing the fees quietly';
  it('blocks near-identical draft vs own catalogue', () => {
    const r = auditSelfDuplicate({ draft: { id: 'new', hook: 'Stop this', scriptText: script }, catalogue: [{ id: 'old', hook: 'Stop this', scriptText: script }] });
    assert.equal(r.verdict, 'block');
    assert.equal(r.matches[0].jaccard, 1);
  });
  it('passes distinct draft, warns on identical hook alone', () => {
    const distinct = auditSelfDuplicate({
      draft: { id: 'new', hook: 'A different opening', scriptText: 'how monsoon travel in odisha changes train bookings and hotel prices across coastal towns' },
      catalogue: [{ id: 'old', hook: 'Stop this', scriptText: script }],
    });
    assert.equal(distinct.verdict, 'pass');
    const sameHook = auditSelfDuplicate({
      draft: { id: 'new', hook: 'Stop this', scriptText: 'how monsoon travel in odisha changes train bookings and hotel prices across coastal towns' },
      catalogue: [{ id: 'old', hook: 'stop  this', scriptText: script }],
    });
    assert.equal(sameHook.verdict, 'warn');
  });
  it('empty draft blocks; empty catalogue entry is excluded with finding', () => {
    assert.equal(auditSelfDuplicate({ draft: { id: 'n', scriptText: '' }, catalogue: [] }).verdict, 'block');
    const r = auditSelfDuplicate({ draft: { id: 'n', scriptText: script }, catalogue: [{ id: 'old', scriptText: '' }] });
    assert.equal(r.verdict, 'warn');
  });
});
