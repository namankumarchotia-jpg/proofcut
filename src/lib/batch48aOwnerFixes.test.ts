// Batch 48A owner fixes for the batch47 hunt (ranked list in
// server/batch47HuntOptions BATCH47_OWNER_FIXES). Fake numbers only.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { auditRapidStackGeometry } from './rapidStackGeometryAudit';
import {
  TYPE_SCALE_PRESETS, TYPE_SCALE_PRESET_IDS, deriveTypeScale, typeScaleSize,
} from './typeScale';
import {
  DEFAULT_COST_LIMITS, MODEL_RATES, calculateStageCost, resolveModelRate,
  sumCostBreakdown,
} from './costCalculator';
import {
  buildBlurFillReframe, buildLumaKeyMask, buildOpacityFilter, buildSafeZoneGuides,
} from './ffmpegFilters';
import {
  compositeOver, contrastRatio, parseCssRgbAlpha, parseHex, pickReadableText,
  relativeLuminance,
} from './contrast';
import {
  auditNightLuminance, relativeLuminanceOfHex, sanitizeNightLuminanceSamples,
} from './nightLuminance';
import {
  TEXT_CARD_HAIRLINE_Y_FRACS, textCardRuleFilledSegments, textCardScaleAt,
  textCardSettleOffsetFrac,
} from './textCardTreatment';

describe('batch48A rapid geometry (sensitive first)', () => {
  it('phone title/label/handle/CTA never audit measured/fits, never echoed', () => {
    for (const params of [
      { titleText: 'Call 9876543210 now', labels: ['a'] },
      { titleText: 'Costs', labels: ['call 9876543210'] },
      { titleText: 'Costs', labels: ['a'], handle: 'x@example.com' },
      { titleText: 'Costs', labels: ['a'], endCardCtaText: 'otp 123456' },
      { titleText: '[your hook]', labels: ['a'] },
      { titleText: 'Costs\u200b', labels: ['a'] },
    ]) {
      const a = auditRapidStackGeometry(params);
      assert.equal(a.measured, false, JSON.stringify(params));
      assert.equal(a.fits, false);
      assert.equal(a.verdict, 'fail');
      assert.ok(!a.disclosure.includes('9876543210'));
      assert.ok(!a.disclosure.includes('example.com'));
    }
  });
  it('labels bounded, frame/config bounded, garbage degrades', () => {
    assert.equal(auditRapidStackGeometry({ titleText: 'T', labels: Array(13).fill('x') }).measured, false);
    assert.equal(auditRapidStackGeometry({ titleText: 'T', labels: ['a'], frameW: 100000 }).measured, false);
    assert.equal(auditRapidStackGeometry({ titleText: 'T', labels: ['a'], frameW: 1080.5 }).measured, false);
    assert.equal(auditRapidStackGeometry({
      titleText: 'T', labels: ['a'], config: { typeScalePreset: 'evil' as never },
    }).measured, false);
    assert.equal(auditRapidStackGeometry(null as never).measured, false);
    const ok = auditRapidStackGeometry({ titleText: 'Stall costs', labels: ['rent', 'stock', 'help'] });
    assert.equal(ok.measured, true);
  });
});

describe('batch48A typeScale', () => {
  it('garbage preset/ratio/base unmeasured NaN, no silent default', () => {
    for (const params of [
      { basePx: 40, preset: 'evil' as never },
      { basePx: 40, preset: 'constructor' as never },
      { basePx: 40, ratio: 1 },
      { basePx: 40, ratio: 99 },
      { basePx: 10000 },
      { basePx: NaN },
      null as never,
    ]) {
      const s = deriveTypeScale(params as never);
      assert.equal(s.measured, false, JSON.stringify(params));
      assert.ok(Number.isNaN(s.sizes.caption));
    }
    assert.equal(deriveTypeScale({ basePx: 40 }).measured, true);
    assert.equal(deriveTypeScale({ basePx: 40, titleText: 'call 9876543210' }).measured, false);
  });
  it('level bounded, presets deep-frozen', () => {
    assert.ok(Number.isNaN(typeScaleSize(40, 1.333, 100)));
    assert.ok(Number.isNaN(typeScaleSize(40, 1.333, 2.5)));
    assert.equal(typeScaleSize(48, 1.333, 2), 85);
    assert.equal(typeScaleSize(200, 1.618, -1), 124);
    assert.ok(Object.isFrozen(TYPE_SCALE_PRESETS));
    assert.ok(Object.isFrozen(TYPE_SCALE_PRESETS.golden));
    assert.ok(Object.isFrozen(TYPE_SCALE_PRESET_IDS));
    assert.throws(() => {
      (TYPE_SCALE_PRESETS.golden as { ratio: number }).ratio = 9;
    });
    assert.equal(TYPE_SCALE_PRESETS.golden.ratio, 1.618);
  });
});

describe('batch48A costCalculator', () => {
  it('unknown model is NaN/unmeasured, never $0 Free', () => {
    const r = resolveModelRate('evil-model-xyz');
    assert.deepEqual([r.known, r.free], [false, false]);
    assert.ok(Number.isNaN(r.rate.inputPerMillionUsd));
    assert.ok(!/free/i.test(r.rate.sourceNote.replace('never free', '')));
    const item = calculateStageCost({ stage: 's', model: 'evil-model-xyz', inputTokens: 1000 });
    assert.equal(item.status, 'failed');
    assert.match(item.errorMessage ?? '', /Cost unknown.*never free/);
    assert.ok(Number.isNaN(sumCostBreakdown([item]).totalCostUsd));
  });
  it('corrupt stage is not ok; legit/free stages stay ok', () => {
    const corrupt = calculateStageCost({ stage: 's', model: 'gemini-3.5-flash', inputTokens: -5 });
    assert.equal(corrupt.status, 'failed');
    assert.match(corrupt.errorMessage ?? '', /Cost corrupt/);
    const fractional = calculateStageCost({ stage: 's', model: 'gemini-3.5-flash', inputTokens: 1.5 });
    assert.equal(fractional.status, 'failed');
    const good = calculateStageCost({ stage: 's', model: 'gemini-3.5-flash', inputTokens: 1000 });
    assert.equal(good.status, 'ok');
    assert.ok(good.costUsd > 0);
    const free = calculateStageCost({
      stage: 's', provider: 'groq', model: 'openai/gpt-oss-120b', inputTokens: 1000,
    });
    assert.equal(free.status, 'ok');
    assert.equal(free.costUsd, 0);
    assert.equal(free.errorMessage, undefined);
  });
  it('tables deep-frozen; mutating free-model set frees nothing', () => {
    assert.ok(Object.isFrozen(DEFAULT_COST_LIMITS));
    assert.ok(Object.isFrozen(MODEL_RATES));
    assert.ok(Object.isFrozen(MODEL_RATES['gemini-3.5-flash']));
    assert.throws(() => {
      (DEFAULT_COST_LIMITS as { maxDailyUsd: number }).maxDailyUsd = 999;
    });
    assert.equal(DEFAULT_COST_LIMITS.maxDailyUsd, 2);
  });
});

describe('batch48A ffmpegFilters', () => {
  it('opacity alpha, blur dims, luma, guides frame', () => {
    assert.throws(() => buildOpacityFilter({}), /no-op/);
    assert.match(buildOpacityFilter({ constantAlpha: 0.5 }), /aa=0\.500/);
    assert.throws(() => buildBlurFillReframe({} as never), /explicit/);
    assert.match(buildBlurFillReframe({ outWidth: 720, outHeight: 1280 }), /scale=720:1280/);
    assert.throws(() => buildLumaKeyMask({ threshold: 5 }), /between 0 and 1/);
    assert.match(buildSafeZoneGuides({ outWidth: 540, outHeight: 960 }), /h=336/);
    assert.throws(() => buildSafeZoneGuides({} as never), /explicit/);
  });
});

describe('batch48A contrast degrade', () => {
  it('garbage degrades null, never throws, short hex rejected', () => {
    assert.equal(parseHex('#fff'), null);
    assert.equal(parseHex('garbage'), null);
    assert.equal(parseCssRgbAlpha('rgb(999 0 0 / 2)'), null);
    assert.equal(contrastRatio({ r: 999, g: 0, b: 0 }, { r: 0, g: 0, b: 0 }), null);
    assert.equal(relativeLuminance(null as never), null);
    assert.equal(compositeOver({ r: 0, g: 0, b: 0 }, NaN, { r: 1, g: 1, b: 1 }), null);
    assert.equal(pickReadableText({ r: 0, g: 0, b: 0 }, {} as never), null);
    assert.equal(contrastRatio({ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 }), 21);
  });
});

describe('batch48A nightLuminance', () => {
  it('sanitize preserves scene identity, garbage defined undefined', () => {
    const clean = sanitizeNightLuminanceSamples([
      { sceneNumber: 7, durationSec: 2, source: 'frame_sample', meanLuminance: 0.1 },
      { sceneNumber: 9, durationSec: 2, source: 'frame_sample', meanLuminance: 0.1 },
    ]);
    assert.deepEqual(clean?.map((s) => s.sceneNumber), [7, 9]);
    // A dropped entry used to shift identity: whole record absent.
    assert.equal(sanitizeNightLuminanceSamples([
      { sceneNumber: 7, durationSec: 2, source: 'frame_sample' }, 'garbage',
    ]), undefined);
    assert.equal(sanitizeNightLuminanceSamples('x'), undefined);
    assert.equal(sanitizeNightLuminanceSamples(null), undefined);
    assert.equal(relativeLuminanceOfHex(123 as never), null);
  });
  it('audit bounded, corrupt bounds fail closed', () => {
    const many = Array.from({ length: 201 }, (_, i) => ({
      sceneNumber: i + 1, durationSec: 1, source: 'frame_sample' as const, meanLuminance: 0.1,
    }));
    assert.equal(auditNightLuminance(many).verdict, 'fail');
    assert.equal(auditNightLuminance([
      { sceneNumber: 1, durationSec: 999999, source: 'frame_sample', meanLuminance: 0.1 },
    ]).verdict, 'fail');
    assert.equal(auditNightLuminance([
      { sceneNumber: 1, durationSec: 2, source: 'frame_sample', meanLuminance: 0.1 },
    ]).verdict, 'pass');
  });
});

describe('batch48A textCardTreatment', () => {
  it('NaN progress unmeasured, finite clamp disclosed, hairlines frozen', () => {
    // Batch 61 flip (batch60 hunt #6): NaN scale/rule now throw
    // RangeError instead of returning NaN geometry.
    assert.throws(() => textCardScaleAt(NaN), RangeError);
    assert.throws(() => textCardRuleFilledSegments(NaN), RangeError);
    assert.ok(Number.isNaN(textCardSettleOffsetFrac(NaN)));
    assert.equal(textCardScaleAt(0), 1);
    assert.equal(textCardScaleAt(2), 1.025); // disclosed clamp saturation
    assert.equal(textCardRuleFilledSegments(99), 12); // disclosed clamp
    assert.ok(Object.isFrozen(TEXT_CARD_HAIRLINE_Y_FRACS));
    assert.throws(() => {
      (TEXT_CARD_HAIRLINE_Y_FRACS as unknown as number[])[0] = 0.5;
    });
    assert.equal(TEXT_CARD_HAIRLINE_Y_FRACS[0], 0.18);
  });
});
