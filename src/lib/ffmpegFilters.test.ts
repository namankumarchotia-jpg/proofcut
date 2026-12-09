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
    assert.equal(easingExpr('linear', 'q'), '(q)');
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
  it('single/empty keyframes degrade safely', () => {
    assert.equal(keyframeExpr([]), '0');
    assert.equal(keyframeExpr([{ tSec: 0, value: 2 }]), '2.000');
  });
});

describe('xfade transitions', () => {
  it('clamps duration to half the shorter clip and computes offset', () => {
    const s = buildXfadeStep({ transition: 'slideleft', accumulatedSec: 4, nextClipSec: 0.6, durationSec: 1 });
    assert.equal(s.durationSec, 0.3);
    assert.equal(s.offsetSec, 3.7);
    assert.match(s.filter, /xfade=transition=slideleft:duration=0\.300:offset=3\.700/);
  });
  it('unknown transition falls back to fade, never a parse error', () => {
    assert.match(
      buildXfadeStep({ transition: 'spinny_3d', accumulatedSec: 4, nextClipSec: 4 }).filter,
      /transition=fade/
    );
  });
  it('total duration subtracts overlaps', () => {
    assert.equal(xfadeTotalDuration([4, 4, 4], [0.4, 0.4]), 11.2);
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
});

describe('crop / blur-fill / mask / safe zones', () => {
  it('focal crop stays in bounds at frame edges', () => {
    const f = buildFocalCropScale({ srcWidth: 1920, srcHeight: 1080, focalXNorm: 1, focalYNorm: 0.5 });
    // crop 608x1080 at x=1920-608=1312
    assert.match(f, /crop=608:1080:1312:0,scale=1080:1920/);
  });
  it('blur-fill splits, blurs background, overlays fitted foreground', () => {
    const f = buildBlurFillReframe({});
    assert.match(f, /split=2\[bg\]\[fg\]/);
    assert.match(f, /gblur=sigma=40/);
    assert.match(f, /overlay=\(W-w\)\/2:\(H-h\)\/2/);
  });
  it('luma key clamps parameters', () => {
    assert.match(buildLumaKeyMask({ threshold: 5 }), /threshold=1\.000/);
  });
  it('safe-zone guides draw tray, rail and top bar', () => {
    const f = buildSafeZoneGuides({});
    assert.equal((f.match(/drawbox/g) ?? []).length, 3);
    assert.match(f, /y=1590:w=1080:h=330/); // tray: 1920-330
  });
});
