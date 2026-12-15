import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  MAX_CORRECTION_OPACITY,
  castConsistencyAudit,
  complementaryCorrection,
  estimateCast,
} from './colourCast';

describe('estimateCast', () => {
  test('blue-heavy mean reads too_blue; yellow-heavy reads too_yellow', () => {
    assert.equal(estimateCast({ r: 90, g: 110, b: 190 }).direction, 'too_blue');
    assert.equal(estimateCast({ r: 200, g: 180, b: 80 }).direction, 'too_yellow');
  });

  test('green and magenta axes are detected', () => {
    assert.equal(estimateCast({ r: 90, g: 190, b: 90 }).direction, 'too_green');
    assert.equal(estimateCast({ r: 190, g: 90, b: 190 }).direction, 'too_magenta');
  });

  test('neutral grey is neutral with near-zero strength', () => {
    const cast = estimateCast({ r: 128, g: 128, b: 128 });
    assert.equal(cast.direction, 'neutral');
    assert.ok(cast.strength < 0.04);
  });

  test('0..1 means are accepted when the scale is declared', () => {
    // FLIP (batch46): undeclared all-<=1 used to be guessed 0..1.
    assert.equal(
      estimateCast({ r: 0.35, g: 0.43, b: 0.75 }, { scale: '0-1' }).direction,
      'too_blue');
    assert.equal(
      estimateCast({ r: 0.35, g: 0.43, b: 0.75, scale: '0-1' }).direction,
      'too_blue');
    assert.equal(estimateCast({ r: 0.35, g: 0.43, b: 0.75 }).measured, false,
      'undeclared ambiguous scale is unmeasured, not guessed');
    assert.equal(
      estimateCast({ r: 0.35, g: 0.43, b: 0.75 }, { scale: '0-255' }).measured,
      false, 'declared 0-255 with every channel <=1 must be re-declared');
  });
});

describe('complementaryCorrection', () => {
  test('too blue → yellow soft-light overlay, opacity scaled and capped', () => {
    const mild = complementaryCorrection(estimateCast({ r: 110, g: 120, b: 150 }));
    const strong = complementaryCorrection(estimateCast({ r: 40, g: 60, b: 240 }));
    assert.equal(mild.overlayColour, '#FFD84D');
    assert.ok(mild.ffmpegFilter.includes('blend=all_mode=softlight'));
    assert.ok(strong.opacity > mild.opacity, 'opacity scales with strength');
    assert.ok(strong.opacity <= MAX_CORRECTION_OPACITY, 'opacity is capped');
  });

  test('too green → purple overlay; too yellow → blue overlay', () => {
    assert.equal(
      complementaryCorrection(estimateCast({ r: 90, g: 190, b: 90 })).overlayColour,
      '#C44DFF',
    );
    assert.equal(
      complementaryCorrection(estimateCast({ r: 200, g: 180, b: 80 })).overlayColour,
      '#4D7DFF',
    );
  });

  test('neutral cast produces no filter and zero opacity', () => {
    const none = complementaryCorrection(estimateCast({ r: 128, g: 128, b: 128 }));
    assert.equal(none.opacity, 0);
    assert.equal(none.ffmpegFilter, '');
    assert.equal(none.overlayColour, null);
  });

  test('labels are parameterisable for splicing into serverRender graph', () => {
    const c = complementaryCorrection(estimateCast({ r: 90, g: 110, b: 190 }), {
      inputLabel: 'v3',
      outputLabel: 'v3cast',
    });
    assert.ok(c.ffmpegFilter.startsWith('[v3]split=2'));
    assert.ok(c.ffmpegFilter.endsWith('[v3cast]'));
  });
});

describe('castConsistencyAudit', () => {
  test('similar adjacent casts pass; opposite strong casts block-flag', () => {
    const calm = castConsistencyAudit([
      { r: 120, g: 125, b: 140 },
      { r: 118, g: 124, b: 142 },
      { r: 122, g: 126, b: 138 },
    ]);
    assert.equal(calm.length, 0);

    const jump = castConsistencyAudit([
      { r: 60, g: 80, b: 220 },
      { r: 220, g: 190, b: 60 },
    ]);
    assert.equal(jump.length, 1);
    assert.equal(jump[0].severity, 'block');
    assert.equal(jump[0].sceneIndex, 1);
  });

  test('a single scene discloses unmeasured, never clean-by-absence', () => {
    // FLIP (batch46): single/null/empty used to audit [] (clean).
    const single = castConsistencyAudit([{ r: 0, g: 0, b: 255 }]);
    assert.equal(single.length, 1);
    assert.equal(single[0].severity, 'block');
    assert.match(single[0].message, /unmeasured/);
    assert.equal(castConsistencyAudit(null as never)[0].severity, 'block');
    assert.equal(castConsistencyAudit([])[0].severity, 'block');
  });

  test('threshold is bounded: 1000 never audits opposite casts clean', () => {
    const issues = castConsistencyAudit(
      [{ r: 200, g: 40, b: 40 }, { r: 40, g: 40, b: 200 }],
      { divergenceThreshold: 1000 });
    assert.equal(issues.length, 1);
    assert.equal(issues[0].severity, 'block');
    assert.match(issues[0].message, /unmeasured/);
  });
});

describe('batch46 owner fixes: label injection / forged cast', () => {
  test('untrusted labels never splice into the filter graph', () => {
    const cast = estimateCast({ r: 40, g: 60, b: 200 });
    for (const opts of [
      { inputLabel: '0:v];evil[' },
      { outputLabel: 'v];drawtext=text=pwned[' },
      { inputLabel: 'castbase' },
      { inputLabel: 'v1', outputLabel: 'v1' },
      { inputLabel: '' },
    ]) {
      const c = complementaryCorrection(cast, opts);
      assert.equal(c.ffmpegFilter, '', JSON.stringify(opts));
      assert.equal(c.overlayColour, null);
      assert.match(c.note, /label/);
    }
  });

  test('forged direction/strength/axes degrade, never throw', () => {
    for (const forged of [
      { measured: true, direction: 'banana', strength: 0.5,
        mean: { r: 0, g: 0, b: 1 },
        axes: { blueYellow: 1, greenMagenta: 0, redCyan: 0 } },
      { measured: true, direction: 'too_blue', strength: 0.99,
        mean: { r: 0.5, g: 0.5, b: 0.5 },
        axes: { blueYellow: 0, greenMagenta: 0, redCyan: 0 } },
      { measured: 'true', direction: 'too_blue', strength: 0.5,
        mean: { r: 0.2, g: 0.3, b: 0.8 },
        axes: { blueYellow: 0.55, greenMagenta: -0.2, redCyan: -0.35 } },
    ]) {
      const c = complementaryCorrection(forged as never);
      assert.equal(c.ffmpegFilter, '');
      assert.equal(c.overlayColour, null);
    }
  });
});
