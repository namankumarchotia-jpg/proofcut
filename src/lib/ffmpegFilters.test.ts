import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  atempoChain,
  buildBlurFillReframe,
  buildFocalCropScale,
  buildKeyframedOverlay,
  buildKeyframedZoom,
  buildLumaKeyMask,
  buildOpacityFilter,
  buildSafeZoneGuides,
  buildSpeedRamp,
  buildXfadeStep,
  easingExpr,
  keyframeExpr,
  xfadeTotalDuration,
} from './ffmpegFilters';

describe('easing + keyframes', () => {
  it('ease_in_out is smoothstep, linear is identity', () => {
    assert.match(easingExpr('ease_in_out'), /3-2/);
    assert.equal(easingExpr('linear', 't'), '(t)');
  });
  it('expression variables are allow-listed (no filter injection)', () => {
    assert.throws(() => easingExpr('ease_in', 'p);movie=/etc/passwd[p'), /not allow-listed/);
    assert.throws(() => easingExpr('linear', 'q'), /not allow-listed/);
    assert.throws(() => keyframeExpr([{ tSec: 0, value: 1 }], 'linear', 't);movie=/etc/passwd[t'), /not allow-listed/);
    assert.throws(() => easingExpr('bounce' as never), /Unknown easing/);
  });
  it('keyframe expression holds ends and eases between', () => {
    const e = keyframeExpr(
      [
        { tSec: 1, value: 1 },
        { tSec: 3, value: 1.2 },
      ],
      'ease_in_out'
    );
    assert.match(e, /if\(lt\(t,1\.000\),1\.000,/);
    assert.match(e, /1\.000\+\(0\.200\)/);
    assert.match(e, /1\.200\)\)$/);
  });
  it('single keyframe is constant; empty/corrupt keyframes throw', () => {
    assert.equal(keyframeExpr([{ tSec: 0, value: 2 }]), '2.000');
    assert.throws(() => keyframeExpr([]), /at least one keyframe/);
    assert.throws(() => keyframeExpr([{ tSec: NaN, value: 1 }]), /finite/);
    assert.throws(() => keyframeExpr([{ tSec: 0, value: Infinity }]), /finite|between/);
    assert.throws(() => keyframeExpr([{ tSec: -1, value: 1 }]), /between/);
    assert.throws(
      () => keyframeExpr([{ tSec: 1, value: 1 }, { tSec: 1, value: 2 }]),
      /strictly increase/
    );
  });
});

describe('xfade transitions', () => {
  it('clamps duration to half the shorter clip and computes offset', () => {
    const s = buildXfadeStep({ transition: 'slideleft', accumulatedSec: 4, nextClipSec: 0.6, durationSec: 1 });
    assert.equal(s.durationSec, 0.3);
    assert.equal(s.offsetSec, 3.7);
    assert.match(s.filter, /xfade=transition=slideleft:duration=0\.300:offset=3\.700/);
  });
  it('unknown transition throws instead of silently substituting fade', () => {
    assert.throws(
      () => buildXfadeStep({ transition: 'spinny_3d', accumulatedSec: 4, nextClipSec: 4 }),
      /Unknown xfade transition/
    );
  });
  it('corrupt clip durations throw instead of emitting NaN filters', () => {
    assert.throws(() => buildXfadeStep({ transition: 'fade', accumulatedSec: NaN, nextClipSec: 5 }), /finite/);
    assert.throws(() => buildXfadeStep({ transition: 'fade', accumulatedSec: 5, nextClipSec: Infinity }), /finite/);
    assert.throws(() => buildXfadeStep({ transition: 'fade', accumulatedSec: -1, nextClipSec: 5 }), /positive/);
    assert.throws(
      () => buildXfadeStep({ transition: 'fade', accumulatedSec: 5, nextClipSec: 5, durationSec: NaN }),
      /finite/
    );
    assert.throws(() => buildXfadeStep({ transition: 'fade', accumulatedSec: 0.08, nextClipSec: 5 }), /too short/);
  });
  it('total duration subtracts overlaps', () => {
    assert.equal(xfadeTotalDuration([4, 4, 4], [0.4, 0.4]), 11.2);
    assert.throws(() => xfadeTotalDuration([4, NaN], [0.4]), /finite/);
    assert.throws(() => xfadeTotalDuration([4, -1], []), /positive/);
    assert.throws(() => xfadeTotalDuration([1], [2]), /exceed/);
  });
});

describe('keyframed scale/position/opacity', () => {
  it('zoompan carries eased keyframes, even output, frame count', () => {
    const f = buildKeyframedZoom({
      keyframes: [
        { tSec: 0, value: 1 },
        { tSec: 4, value: 1.18 },
      ],
      durationSec: 4,
      fps: 25,
    });
    assert.match(f, /select='eq\(n,0\)',zoompan=z='if\(lt\(\(on\/25\),0\.000\)/);
    assert.match(f, /:d=100:s=1080x1920:fps=25/);
  });
  it('overlay position is clamped clear of rail and tray', () => {
    const f = buildKeyframedOverlay({
      xKeyframes: [{ tSec: 0, value: 2000 }],
      yKeyframes: [{ tSec: 0, value: 1900 }],
      overlayWidth: 300,
      overlayHeight: 200,
    });
    // maxX = 1080-300-150 = 630; maxY = 1920-200-330 = 1390
    assert.match(f, /min\(max\(2000\.000,0\),630\)/);
    assert.match(f, /min\(max\(1900\.000,0\),1390\)/);
  });
  it('opacity uses alpha fades + constant alpha', () => {
    const f = buildOpacityFilter({ fadeInSec: 0.5, fadeOutStartSec: 3.5, fadeOutSec: 0.5, constantAlpha: 0.9 });
    assert.match(f, /format=yuva420p,colorchannelmixer=aa=0\.900/);
    assert.match(f, /fade=t=in:st=0:d=0\.500:alpha=1/);
    assert.match(f, /fade=t=out:st=3\.500:d=0\.500:alpha=1/);
  });
  it('empty/out-of-range zoom keyframes throw (no zoompan z=0, no silent clamp)', () => {
    assert.throws(() => buildKeyframedZoom({ keyframes: [], durationSec: 4 }), /at least one keyframe/);
    assert.throws(
      () => buildKeyframedZoom({ keyframes: [{ tSec: 0, value: 0.5 }], durationSec: 4 }),
      /between 1 and 3/
    );
    assert.throws(
      () => buildKeyframedZoom({ keyframes: [{ tSec: 0, value: NaN }], durationSec: 4 }),
      /finite|between/
    );
    assert.throws(
      () => buildKeyframedZoom({ keyframes: [{ tSec: 0, value: 1 }], durationSec: NaN }),
      /finite/
    );
    assert.throws(
      () => buildKeyframedZoom({ keyframes: [{ tSec: 0, value: 1 }], durationSec: 4, fps: 500 }),
      /between 1 and 60/
    );
    assert.throws(
      () => buildKeyframedZoom({ keyframes: [{ tSec: 0, value: 1 }], durationSec: 4, outWidth: NaN }),
      /finite/
    );
  });
  it('corrupt overlay geometry throws instead of NaN min/max', () => {
    assert.throws(
      () => buildKeyframedOverlay({
        xKeyframes: [{ tSec: 0, value: 0 }], yKeyframes: [{ tSec: 0, value: 0 }],
        overlayWidth: NaN, overlayHeight: 200,
      }),
      /finite/
    );
    assert.throws(
      () => buildKeyframedOverlay({
        xKeyframes: [], yKeyframes: [{ tSec: 0, value: 0 }],
        overlayWidth: 300, overlayHeight: 200,
      }),
      /at least one keyframe/
    );
    assert.throws(
      () => buildKeyframedOverlay({
        xKeyframes: [{ tSec: 0, value: 0 }], yKeyframes: [{ tSec: 0, value: 0 }],
        overlayWidth: 1000, overlayHeight: 200,
      }),
      /does not fit/
    );
  });
  it('corrupt opacity values throw instead of st=NaN or silent omission', () => {
    assert.throws(() => buildOpacityFilter({ fadeOutStartSec: NaN, fadeOutSec: 0.5 }), /finite/);
    assert.throws(() => buildOpacityFilter({ fadeOutSec: 0.5 }), /fadeOutStartSec/);
    assert.throws(() => buildOpacityFilter({ fadeInSec: NaN }), /finite/);
    assert.throws(() => buildOpacityFilter({ constantAlpha: 2 }), /between 0 and 1/);
    assert.throws(() => buildOpacityFilter({ fadeOutStartSec: -1, fadeOutSec: 0.5 }), /between 0 and 3600/);
    // Batch 48A: no alpha/fade is a no-op, never emitted.
    assert.throws(() => buildOpacityFilter({}), /no-op/);
    assert.throws(() => buildOpacityFilter({ fadeInSec: 0, fadeOutSec: 0 }), /no-op/);
    assert.throws(() => buildOpacityFilter({ fadeInSec: 99 }), /between 0 and 5/);
    assert.match(buildOpacityFilter({ constantAlpha: 0.5 }), /aa=0\.500/);
  });
});

describe('speed ramps', () => {
  it('atempo decomposes outside 0.5..2 per stage', () => {
    assert.equal(atempoChain(3), 'atempo=2.000,atempo=1.500');
    assert.equal(atempoChain(0.25), 'atempo=0.500,atempo=0.500');
    assert.equal(atempoChain(1.5), 'atempo=1.500');
  });
  it('ramp plan trims, retimes, concats and reports output duration', () => {
    const plan = buildSpeedRamp({
      segments: [
        { startSec: 0, endSec: 2, speed: 2 },
        { startSec: 2, endSec: 4, speed: 0.5 },
      ],
      hasAudio: true,
    });
    assert.equal(plan.outputDurationSec, 5); // 1s + 4s
    assert.match(plan.filterComplex, /setpts=\(PTS-STARTPTS\)\/2\.000/);
    assert.match(plan.filterComplex, /atempo=0\.500/);
    assert.match(plan.filterComplex, /concat=n=2:v=1:a=0\[vramp\]/);
    assert.match(plan.filterComplex, /concat=n=2:v=0:a=1\[aramp\]/);
  });
  it('empty ramp is an explicit error, not a broken filter', () => {
    assert.throws(() => buildSpeedRamp({ segments: [], hasAudio: false }));
  });
  it('negative/overlapping/NaN-speed segments throw (no silent clamp)', () => {
    assert.throws(
      () => buildSpeedRamp({ segments: [{ startSec: -5, endSec: 5, speed: 1 }], hasAudio: false }),
      /non-negative/
    );
    assert.throws(
      () => buildSpeedRamp({
        segments: [
          { startSec: 0, endSec: 5, speed: 1 },
          { startSec: 3, endSec: 8, speed: 1 },
        ],
        hasAudio: false,
      }),
      /overlap/
    );
    assert.throws(
      () => buildSpeedRamp({ segments: [{ startSec: 0, endSec: 5, speed: NaN }], hasAudio: false }),
      /finite|between/
    );
    assert.throws(
      () => buildSpeedRamp({ segments: [{ startSec: 0, endSec: 5, speed: 10 }], hasAudio: false }),
      /between 0\.25 and 4/
    );
    assert.throws(
      () => buildSpeedRamp({ segments: [{ startSec: 2, endSec: 2, speed: 1 }], hasAudio: false }),
      /end after it starts/
    );
    assert.throws(() => atempoChain(NaN), /finite|between/);
    assert.throws(() => atempoChain(0.1), /between 0\.25 and 4/);
  });
  it('gaps remain an editorial choice with honest output duration', () => {
    const plan = buildSpeedRamp({
      segments: [
        { startSec: 0, endSec: 2, speed: 1 },
        { startSec: 4, endSec: 6, speed: 2 },
      ],
      hasAudio: false,
    });
    assert.equal(plan.outputDurationSec, 3);
  });
});

describe('crop / blur-fill / mask / safe zones', () => {
  it('focal crop stays in bounds at frame edges', () => {
    const f = buildFocalCropScale({ srcWidth: 1920, srcHeight: 1080, focalXNorm: 1, focalYNorm: 0.5 });
    // crop 608x1080 at x=1920-608=1312
    assert.match(f, /crop=608:1080:1312:0,scale=1080:1920/);
  });
  it('blur-fill splits, blurs background, overlays fitted foreground', () => {
    const f = buildBlurFillReframe({ outWidth: 1080, outHeight: 1920 });
    assert.match(f, /split=2\[bg\]\[fg\]/);
    assert.match(f, /scale=1080:1920/);
    assert.match(f, /gblur=sigma=40/);
    assert.match(f, /overlay=\(W-w\)\/2:\(H-h\)\/2/);
    // Batch 48A: missing/odd/huge dims throw, never default/even.
    assert.throws(() => buildBlurFillReframe({} as never), /explicit even integer/);
    assert.throws(() => buildBlurFillReframe({ outWidth: 721, outHeight: 1920 }), /explicit even integer/);
    assert.throws(() => buildBlurFillReframe({ outWidth: 1080, outHeight: 100000 }), /explicit even integer/);
    assert.throws(() => buildBlurFillReframe({ outWidth: 720, outHeight: 1280, blurSigma: 500 }), /between 1 and 100/);
    assert.throws(() => buildBlurFillReframe({ outWidth: 720, outHeight: 1280, darken: 2 }), /between 0 and 0.8/);
  });
  it('luma key throws out of range instead of clamping (batch 48A)', () => {
    assert.throws(() => buildLumaKeyMask({ threshold: 5 }), /between 0 and 1/);
    assert.throws(() => buildLumaKeyMask({ tolerance: -1 }), /between 0 and 1/);
    assert.match(buildLumaKeyMask({ threshold: 0.9 }), /threshold=0\.900/);
    assert.match(buildLumaKeyMask({}), /threshold=0\.900/);
  });
  it('safe-zone guides draw tray, rail and top bar, scaled to frame', () => {
    const f = buildSafeZoneGuides({ outWidth: 1080, outHeight: 1920 });
    assert.equal((f.match(/drawbox/g) ?? []).length, 3);
    assert.match(f, /y=1248:w=1080:h=672/); // tray: 1920-672 (SAFE_ZONES.all bottom, batch 19)
    // Batch 48A: insets scale with supplied frame; missing dims throw.
    const half = buildSafeZoneGuides({ outWidth: 540, outHeight: 960 });
    assert.match(half, /y=624:w=540:h=336/);
    assert.match(half, /x=444/); // rail 96 at half width
    assert.throws(() => buildSafeZoneGuides({} as never), /explicit even integer/);
  });
  it('corrupt crop/guide geometry throws instead of NaN/off-frame boxes', () => {
    assert.throws(() => buildFocalCropScale({ srcWidth: NaN, srcHeight: 1080 }), /finite|between/);
    assert.throws(() => buildFocalCropScale({ srcWidth: 8, srcHeight: 1080 }), /between 16/);
    assert.throws(
      () => buildFocalCropScale({ srcWidth: 1920, srcHeight: 1080, focalXNorm: 2 }),
      /between 0 and 1/
    );
    assert.throws(() => buildSafeZoneGuides({ outWidth: 1080, outHeight: 1920, trayHeightPx: -500 }), /between 0 and 1920/);
    assert.throws(() => buildSafeZoneGuides({ outWidth: 1080, outHeight: 1920, railWidthPx: 99999 }), /between 0 and 1080/);
    assert.throws(() => buildSafeZoneGuides({ outWidth: 1080, outHeight: 1920, topBarPx: NaN }), /finite|between/);
    assert.throws(() => buildBlurFillReframe({ outWidth: 1080, outHeight: 1920, blurSigma: NaN }), /finite|between/);
    assert.throws(() => buildLumaKeyMask({ threshold: NaN }), /finite/);
  });
});
