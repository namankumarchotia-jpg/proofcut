import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { cropWindowForFocalPoint, focalTargetFrac, frameInFrameLayout, isValidFocalPoint, scoreComposition, verticalCropWindow } from './compositionScore';

const VERTICAL = 9 / 16;

describe('scoreComposition', () => {
  test('subject centred on a thirds intersection scores high as thirds', () => {
    const r = scoreComposition({
      subjectBox: { x: 1 / 3 - 0.1, y: 1 / 3 - 0.1, w: 0.2, h: 0.2 },
      canvasAspect: VERTICAL,
    });
    assert.equal(r.focalPoint, 'thirds');
    assert.ok(r.score > 0.9, `score ${r.score}`);
  });

  test('golden-spiral eye scores high as spiral or thirds-adjacent', () => {
    const r = scoreComposition({
      subjectBox: { x: 0.618 - 0.08, y: 0.382 - 0.08, w: 0.16, h: 0.16 },
      canvasAspect: VERTICAL,
    });
    assert.ok(r.score > 0.85, `score ${r.score}`);
    assert.ok(['spiral', 'thirds'].includes(r.focalPoint));
  });

  test('dead-centre subject is centre, decent but below thirds', () => {
    const centre = scoreComposition({
      subjectBox: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 },
      canvasAspect: VERTICAL,
    });
    const thirds = scoreComposition({
      subjectBox: { x: 1 / 3 - 0.1, y: 1 / 3 - 0.1, w: 0.2, h: 0.2 },
      canvasAspect: VERTICAL,
    });
    assert.equal(centre.focalPoint, 'centre');
    assert.ok(centre.score < thirds.score);
    assert.ok(centre.score > 0.6, 'centred talking head is not punished to zero');
  });

  test('subject jammed in a corner is edge with a low score', () => {
    const r = scoreComposition({
      subjectBox: { x: 0, y: 0, w: 0.18, h: 0.18 },
      canvasAspect: VERTICAL,
    });
    assert.equal(r.focalPoint, 'edge');
    assert.ok(r.score < 0.45, `score ${r.score}`);
    assert.ok(r.reasons.some((s) => s.includes('edge')));
  });

  test('oversized subject is penalised with a reason', () => {
    const r = scoreComposition({
      subjectBox: { x: 0.05, y: 0.05, w: 0.9, h: 0.9 },
      canvasAspect: VERTICAL,
    });
    assert.ok(r.reasons.some((s) => s.includes('fills most')));
  });
});

describe('verticalCropWindow', () => {
  test('landscape source: crop is 9:16, even, in-frame, subject on a third not centre', () => {
    const crop = verticalCropWindow({
      sourceW: 1920,
      sourceH: 1080,
      subjectBox: { x: 0.18, y: 0.3, w: 0.14, h: 0.4 },
    });
    assert.equal(crop.h, 1080);
    assert.ok(Math.abs(crop.w / crop.h - 9 / 16) < 0.01);
    assert.equal(crop.w % 2, 0);
    assert.ok(crop.x >= 0 && crop.x + crop.w <= 1920);
    assert.ok(crop.fits);
    // Subject centre (x=0.25 of source) should sit near the left third
    // of the crop, not dead centre as a centre-crop would place it.
    assert.ok(Math.abs(crop.subjectFocalFrac.x - 1 / 3) < 0.05, `focal ${crop.subjectFocalFrac.x}`);
  });

  test('right-side subject biases to the right third and clamps in-frame', () => {
    const crop = verticalCropWindow({
      sourceW: 1920,
      sourceH: 1080,
      subjectBox: { x: 0.82, y: 0.3, w: 0.14, h: 0.4 },
    });
    assert.ok(crop.x + crop.w <= 1920);
    assert.ok(crop.subjectFocalFrac.x > 0.55, `focal ${crop.subjectFocalFrac.x}`);
  });

  test('subject wider than the crop reports fits=false instead of lying', () => {
    const crop = verticalCropWindow({
      sourceW: 1920,
      sourceH: 1080,
      subjectBox: { x: 0.1, y: 0.2, w: 0.8, h: 0.6 },
    });
    assert.equal(crop.fits, false);
  });

  test('already-vertical source crops to itself', () => {
    const crop = verticalCropWindow({
      sourceW: 1080,
      sourceH: 1920,
      subjectBox: { x: 0.3, y: 0.3, w: 0.4, h: 0.4 },
    });
    assert.deepEqual({ x: crop.x, y: crop.y, w: crop.w, h: crop.h }, { x: 0, y: 0, w: 1080, h: 1920 });
  });
});

describe('frameInFrameLayout', () => {
  test('inner picture is inset, centred horizontally, caption band clear of it', () => {
    const l = frameInFrameLayout();
    assert.ok(l.inner.x > 0 && l.inner.x + l.inner.w < 1);
    assert.ok(Math.abs(l.inner.x - (1 - (l.inner.x + l.inner.w))) < 0.001);
    assert.ok(l.captionBand.y >= l.inner.y + l.inner.h, 'caption band below inner picture');
    assert.ok(l.borderFrac > 0);
  });

  test('inner width is clamped to sane bounds', () => {
    // Wide inner aspect: clamp is observable without the caption-band
    // reserve shrinking the picture (batch46 owner fix 7).
    assert.equal(
      frameInFrameLayout({ innerWidthFrac: 2, innerAspect: 2 }).inner.w,
      0.94,
    );
    assert.equal(frameInFrameLayout({ innerWidthFrac: 0.05 }).inner.w, 0.4);
    // Default aspects at width 0.94 would overflow the caption band,
    // so the picture shrinks (aspect preserved) and discloses it.
    const tall = frameInFrameLayout({ innerWidthFrac: 2 });
    assert.ok(tall.inner.w < 0.94);
    assert.ok(tall.captionBand.y + tall.captionBand.h <= 1);
    assert.ok(tall.reasons.some((r) => r.includes('shrunk')));
  });
});

describe('cropWindowForFocalPoint (vision focal -> vertical crop)', () => {
  test('left-of-centre focal lands on the left third of the crop', () => {
    // 1920x1080 landscape -> 9:16 crop is 606x1080; focal x=0.35*1920=672,
    // ideal x = 672 - 606/3 = 470, in-frame.
    const w = cropWindowForFocalPoint({ sourceW: 1920, sourceH: 1080, focal: { x: 0.35, y: 0.4 } });
    assert.equal(w.h, 1080);
    assert.ok(Math.abs(w.subjectFocalFrac.x - 1 / 3) < 0.01, `frac ${w.subjectFocalFrac.x}`);
    assert.equal(w.fits, true);
  });

  test('right-of-centre focal lands on the right third', () => {
    const w = cropWindowForFocalPoint({ sourceW: 1920, sourceH: 1080, focal: { x: 0.65, y: 0.6 } });
    assert.ok(Math.abs(w.subjectFocalFrac.x - 2 / 3) < 0.01, `frac ${w.subjectFocalFrac.x}`);
  });

  test('edge focal clamps in-frame and stays inside the crop', () => {
    const w = cropWindowForFocalPoint({ sourceW: 1920, sourceH: 1080, focal: { x: 0.02, y: 0.98 } });
    assert.equal(w.x, 0);
    assert.ok(w.x + w.w <= 1920 && w.y + w.h <= 1080);
    assert.ok(w.subjectFocalFrac.x >= 0 && w.subjectFocalFrac.x < 0.1);
    assert.equal(w.fits, true);
  });

  test('already-vertical source: crop is the full frame', () => {
    const w = cropWindowForFocalPoint({ sourceW: 1080, sourceH: 1920, focal: { x: 0.2, y: 0.3 } });
    assert.deepEqual([w.x, w.y, w.w, w.h], [0, 0, 1080, 1920]);
  });

  test('focalTargetFrac + isValidFocalPoint', () => {
    assert.equal(focalTargetFrac({ x: 0.2, y: 0.2 }).x, 1 / 3);
    assert.equal(focalTargetFrac({ x: 0.8, y: 0.8 }).x, 2 / 3);
    assert.equal(isValidFocalPoint({ x: 0.5, y: 0.5 }), true);
    assert.equal(isValidFocalPoint({ x: 1.2, y: 0.5 }), false);
    assert.equal(isValidFocalPoint(null), false);
    assert.equal(isValidFocalPoint({ x: '0.5', y: 0.5 }), false);
  });
});

describe('batch34 clipped subject box is unmeasured, never re-centred', () => {
  test('left-clipped box invents no centre focal point', () => {
    const r = scoreComposition({
      subjectBox: { x: -0.5, y: 0.25, w: 1, h: 0.5 },
      canvasAspect: VERTICAL,
    });
    assert.equal(r.measured, false);
    assert.equal(r.focalPoint, 'unmeasured');
    assert.ok(Number.isNaN(r.score));
    assert.ok(Number.isNaN(r.centre.x));
    assert.match(r.reasons.join(' '), /clipped/);
  });

  test('right/bottom-clipped boxes and clipped crop are unmeasured; full-frame box still measures', () => {
    for (const subjectBox of [
      { x: 0.8, y: 0.2, w: 0.3, h: 0.3 },
      { x: 0.2, y: -0.1, w: 0.3, h: 0.3 },
      { x: 0.2, y: 0.8, w: 0.3, h: 0.3 },
    ]) {
      assert.equal(scoreComposition({ subjectBox, canvasAspect: VERTICAL }).measured, false);
      const crop = verticalCropWindow({ sourceW: 1080, sourceH: 1920, subjectBox });
      assert.equal(crop.measured, false);
      assert.equal(crop.fits, false);
    }
    const full = scoreComposition({
      subjectBox: { x: 0, y: 0, w: 1, h: 1 },
      canvasAspect: VERTICAL,
    });
    assert.equal(full.measured, true);
    assert.equal(full.centre.x, 0.5);
  });
});
