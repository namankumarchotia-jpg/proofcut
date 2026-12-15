import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MIN_READABLE_CAPTION_PX,
  TYPE_SCALE_PRESETS,
  deriveTypeScale,
  suggestTypeScalePreset,
  typeScaleSize,
} from './typeScale';

describe('typeScale presets', () => {
  it('carries the reference ratios with standard names', () => {
    assert.equal(TYPE_SCALE_PRESETS.golden.ratio, 1.618);
    assert.equal(TYPE_SCALE_PRESETS.silver.ratio, 1.414);
    assert.equal(TYPE_SCALE_PRESETS.perfect_fourth.ratio, 1.333);
    assert.equal(TYPE_SCALE_PRESETS.minor_third.ratio, 1.2);
    // The reference reel labels 1.25 "Perfect Fifth"; standard typography
    // names 1.25 Major Third and 1.5 Perfect Fifth.
    assert.equal(TYPE_SCALE_PRESETS.major_third.ratio, 1.25);
    assert.equal(TYPE_SCALE_PRESETS.major_third.name, 'Major Third');
    assert.equal(TYPE_SCALE_PRESETS.perfect_fifth.ratio, 1.5);
    assert.equal(TYPE_SCALE_PRESETS.perfect_fifth.name, 'Perfect Fifth');
  });

  it('every preset carries vibe and best-use metadata', () => {
    for (const preset of Object.values(TYPE_SCALE_PRESETS)) {
      assert.ok(preset.vibe.length > 0, preset.id);
      assert.ok(preset.bestUse.length > 0, preset.id);
    }
  });
});

describe('typeScale math', () => {
  it('level n size = base × ratio^n, rounded to whole px', () => {
    assert.equal(typeScaleSize(48, 1.333, 0), 48);
    assert.equal(typeScaleSize(48, 1.333, 1), 64); // 63.984
    assert.equal(typeScaleSize(48, 1.333, 2), 85); // 85.29
    assert.equal(typeScaleSize(48, 1.333, 3), 114); // 113.69
    // Worked example shape from the reference: 200 stepped down by golden.
    assert.equal(typeScaleSize(200, 1.618, -1), 124); // 123.6
  });

  it('role ordering: title > heading = cta > label > caption', () => {
    for (const presetId of Object.keys(TYPE_SCALE_PRESETS) as (keyof typeof TYPE_SCALE_PRESETS)[]) {
      const { sizes } = deriveTypeScale({ basePx: 48, preset: presetId });
      assert.ok(sizes.hookTitle > sizes.heading, presetId);
      assert.equal(sizes.heading, sizes.cta, presetId);
      assert.ok(sizes.heading > sizes.numberedLabel, presetId);
      assert.ok(sizes.numberedLabel >= sizes.caption, presetId);
      assert.equal(sizes.caption, 48, presetId);
    }
  });

  it('defaults to Perfect Fourth', () => {
    const result = deriveTypeScale({ basePx: 48 });
    assert.equal(result.preset.id, 'perfect_fourth');
    assert.deepEqual(result.sizes, {
      caption: 48,
      numberedLabel: 64,
      heading: 85,
      cta: 85,
      hookTitle: 114,
    });
  });
});

describe('typeScale guard rails', () => {
  it('flags a caption below the readable floor instead of shrinking silently', () => {
    const result = deriveTypeScale({ basePx: MIN_READABLE_CAPTION_PX - 8 });
    assert.ok(result.warnings.some((w) => /readable floor/.test(w)));
    assert.equal(result.sizes.caption, MIN_READABLE_CAPTION_PX - 8);
  });

  it('flags title overflow against the safe width', () => {
    const result = deriveTypeScale({
      basePx: 64,
      preset: 'golden',
      safeWidthPx: 876,
      titleText: '7 reasons your content is stuck below one thousand followers forever',
    });
    assert.ok(result.warnings.some((w) => /Title/.test(w)), result.warnings.join(' | '));
  });

  it('no overflow warning for a short title at Perfect Fourth', () => {
    const result = deriveTypeScale({
      basePx: 48,
      preset: 'perfect_fourth',
      safeWidthPx: 876,
      titleText: '7 reasons you are stuck',
    });
    assert.deepEqual(result.warnings, []);
  });
});

describe('suggestTypeScalePreset', () => {
  it('maps niche signals to presets; no-signal text reads hasSignal:false (batch 68)', () => {
    assert.equal(suggestTypeScalePreset('luxury-wealth-display').presetId, 'golden');
    assert.equal(suggestTypeScalePreset('tech app UI grids').presetId, 'silver');
    assert.equal(suggestTypeScalePreset('editorial magazine').presetId, 'minor_third');
    assert.equal(suggestTypeScalePreset('calm wellness sleep').presetId, 'major_third');
    const noSignal = suggestTypeScalePreset('personal finance tips');
    assert.equal(noSignal.presetId, 'perfect_fourth'); // shape-compat default only
    assert.equal(noSignal.hasSignal, false);
    assert.equal(suggestTypeScalePreset('luxury-wealth-display').hasSignal, true);
  });
});
