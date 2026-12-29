import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PIXEL_TEXT_ZONES,
  auditNightFromFrames,
  auditPixelGeometry,
  luminanceStats,
  pixelGridFromRgbBytes,
  relativeLuminanceOfRgb,
  sceneLuminanceSamplesFromFrames,
  type PixelGrid,
} from './framePixelSampling';

const FAKE_PHONE = '90000 00000';

test('batch47: pixel grid needs integer dims, exact bytes, bpp 3|4, clean provenance', () => {
  const ok = pixelGridFromRgbBytes({
    width: 2, height: 2, bytes: new Uint8Array(12).fill(255), provenance: 'test frame',
  });
  assert.equal(ok.luminance.length, 4);
  assert.ok(ok.luminance.every((v) => v !== null && v > 0.99));
  // Fractional width must not build a 5-cell grid for a 2.5x2 frame.
  const frac = pixelGridFromRgbBytes({
    width: 2.5, height: 2, bytes: new Uint8Array(15), provenance: 'test frame',
  } as never);
  assert.equal(frac.luminance.length, 0);
  assert.match(frac.provenance, /unmeasured/);
  // bytesPerPixel 5, extra bytes, and short bytes all unmeasured.
  for (const bad of [
    { width: 2, height: 2, bytes: new Uint8Array(20), bytesPerPixel: 5, provenance: 'test' },
    { width: 2, height: 2, bytes: new Uint8Array(13), provenance: 'test' },
    { width: 2, height: 2, bytes: new Uint8Array(11), provenance: 'test' },
    { width: 0, height: 2, bytes: new Uint8Array(0), provenance: 'test' },
    { width: 2, height: 2, bytes: [255, 255, 255], provenance: 'test' },
  ]) {
    assert.equal(pixelGridFromRgbBytes(bad as never).luminance.length, 0, JSON.stringify(bad.width));
  }
  // Sensitive provenance is withheld, never echoed into the grid record.
  const sensitive = pixelGridFromRgbBytes({
    width: 2, height: 2, bytes: new Uint8Array(12), provenance: `frame from ${FAKE_PHONE}`,
  });
  assert.equal(sensitive.luminance.length, 0);
  assert.ok(!sensitive.provenance.includes(FAKE_PHONE));
  // Null degrades.
  assert.equal(pixelGridFromRgbBytes(null as never).luminance.length, 0);
});

test('batch47: non-opaque alpha is unsampled, transparent white is not luminance 1', () => {
  const transparent = pixelGridFromRgbBytes({
    width: 2, height: 2,
    bytes: new Uint8Array([255, 255, 255, 0, 255, 255, 255, 0, 255, 255, 255, 0, 255, 255, 255, 0]),
    bytesPerPixel: 4, provenance: 'test rgba',
  });
  assert.deepEqual(transparent.luminance, [null, null, null, null]);
  assert.match(transparent.provenance, /non-opaque/);
  assert.equal(luminanceStats(transparent.luminance).measured, false);
  const opaque = pixelGridFromRgbBytes({
    width: 1, height: 1, bytes: new Uint8Array([255, 255, 255, 255]),
    bytesPerPixel: 4, provenance: 'test rgba',
  });
  assert.ok((opaque.luminance[0] ?? 0) > 0.99);
  assert.ok(Number.isNaN(relativeLuminanceOfRgb(Number.NaN, 0, 0)));
  assert.ok(Number.isNaN(relativeLuminanceOfRgb(999, 0, 0)));
});

test('batch47: luminanceStats coverage capped at 1, forged totals unmeasured', () => {
  const forged = luminanceStats([0.1, 0.2, 0.3], 1);
  assert.equal(forged.measured, false);
  assert.ok(forged.coverage <= 1);
  assert.match(forged.disclosure, /UNMEASURED/);
  assert.equal(luminanceStats([0.1, 0.2], 2.5).measured, false);
  assert.equal(luminanceStats(null as never).measured, false);
  const ok = luminanceStats([0.1, 0.2, 0.3, 0.4], 4);
  assert.equal(ok.measured, true);
  assert.equal(ok.coverage, 1);
});

test('batch47: forged grids audit unmeasured; zones frozen; null degrades', () => {
  assert.ok(Object.isFrozen(PIXEL_TEXT_ZONES));
  assert.ok(PIXEL_TEXT_ZONES.every((z) => Object.isFrozen(z)));
  const base: PixelGrid = {
    width: 108, height: 192,
    luminance: new Array(108 * 192).fill(0.05),
    provenance: 'test grid',
  };
  assert.equal(auditPixelGeometry(base).measured, true);
  for (const forged of [
    { ...base, width: 108.5 },
    { ...base, luminance: base.luminance.slice(0, 100) },
    { ...base, luminance: [...base.luminance.slice(0, -1), 5] },
    { ...base, luminance: [...base.luminance.slice(0, -1), Number.NaN] },
    { ...base, provenance: `grid ${FAKE_PHONE}` },
    { ...base, provenance: '' },
    { width: 4, height: 4, luminance: new Array(16).fill(0.05), provenance: 'test' },
  ]) {
    const audit = auditPixelGeometry(forged as PixelGrid);
    assert.equal(audit.verdict, 'unmeasured');
    assert.ok(!audit.disclosure.includes(FAKE_PHONE));
    assert.ok(!audit.issues.join(' ').includes(FAKE_PHONE));
  }
  assert.equal(auditPixelGeometry(null).verdict, 'unmeasured');
  assert.deepEqual(sceneLuminanceSamplesFromFrames(null as never), { samples: [], perScene: [] });
  assert.equal(auditNightFromFrames(null as never).audit.verdict, 'unmeasured');
  // Forged grid scene stays declared_only, never a frame sample.
  const { samples } = sceneLuminanceSamplesFromFrames([{
    sceneNumber: 1, durationSec: 3,
    grid: { width: 4, height: 4, luminance: [0.05], provenance: 'test' },
  }]);
  assert.equal(samples[0].source, 'declared_only');
});
