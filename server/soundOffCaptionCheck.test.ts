// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { checkSoundOffCaptions } from './soundOffCaptionCheck';

// 18 Dec 2026 panel finance scenes (captions present, rapid-list).
const FINANCE = [
  { sceneNumber: 1, durationSec: 4.03, onScreenCaption: 'profit while you stay idle', voiceoverLine: 'Banks profit while you stay idle.' },
  { sceneNumber: 2, durationSec: 2.4, onScreenCaption: 'I kept 40,000 rupees', voiceoverLine: 'I kept forty thousand rupees in a savings account for' },
  { sceneNumber: 3, durationSec: 2.72, onScreenCaption: 'year and earned one thousand', voiceoverLine: 'a year and earned one thousand six hundred rupees interest.' },
  { sceneNumber: 4, durationSec: 4.31, onScreenCaption: '3. Inflation eats your purchasing power.', voiceoverLine: 'Inflation is burning your wealth daily Bank interest is a silent robbery' },
  { sceneNumber: 5, durationSec: 3.91, onScreenCaption: '5. Follow, stop letting banks steal.', voiceoverLine: 'Follow, stop letting banks steal wealth.' },
];
// 18 Dec fitness scene 1 shipped an empty caption, unflagged.
const FITNESS = [
  { sceneNumber: 1, durationSec: 1.92, onScreenCaption: '', voiceoverLine: 'Five mistakes ruin squats.' },
  { sceneNumber: 2, durationSec: 1.6, onScreenCaption: 'Stop lifting', voiceoverLine: 'Stop lifting your heels.' },
];

describe('checkSoundOffCaptions (pre-critique/render gate)', () => {
  test('panel finance: presence/band verified, CPS fail + x-height assumption disclosed', () => {
    const r = checkSoundOffCaptions(FINANCE, { rapidList: true });
    expect(r.captionedScenes).toBe(5);
    expect(r.sceneCount).toBe(5);
    expect(r.maxCps).toBeGreaterThan(0);
    // Real panel defect: scenes 2-3 spoken lines run 22.1 CPS,
    // above the 20 ceiling — a sound-off fail nobody flagged.
    expect(r.maxCps).toBe(22.1);
    expect(r.issues.some((i) => i.code === 'cps-too-fast')).toBe(true);
    expect(r.reserveBand).not.toBeNull();
    // Reserve band inside safe column and above subtitle zone edge.
    expect(r.reserveBand!.xFrac * 1080).toBeGreaterThanOrEqual(119);
    expect((r.reserveBand!.yFrac + r.reserveBand!.hFrac) * 1920).toBeLessThanOrEqual(1249);
    expect(r.xHeightPx).toBeGreaterThanOrEqual(18);
    expect(r.xHeightMeasured).toBe(false);
    expect(r.verdict).toBe('fail');
    expect(r.passed).toBe(false);
    expect(r.disclosure).toContain('assumed 0.5');
  });

  test('measured x-height ratio: clean pass possible', () => {
    const slow = FINANCE.slice(0, 2).map((sc) => ({ ...sc, durationSec: sc.durationSec * 2 }));
    const r = checkSoundOffCaptions(slow, { rapidList: true, xHeightRatio: 0.52 });
    expect(r.xHeightMeasured).toBe(true);
    expect(r.verdict).toBe('pass');
  });

  test('panel fitness empty scene-1 caption fails disclosed, not silent', () => {
    const r = checkSoundOffCaptions(FITNESS, { rapidList: true, xHeightRatio: 0.52 });
    expect(r.verdict).toBe('fail');
    expect(r.passed).toBe(false);
    expect(r.captionedScenes).toBe(1);
    expect(r.issues.some((i) => i.code === 'caption-missing' && i.sceneNumber === 1)).toBe(true);
    expect(r.disclosure).toContain('Scene 1');
  });

  test('CPS over ceiling and corrupt duration fail; no scenes fail', () => {
    const fast = checkSoundOffCaptions(
      [{ sceneNumber: 1, durationSec: 1, onScreenCaption: 'x'.repeat(40), voiceoverLine: 'x'.repeat(40) }],
      { rapidList: true, xHeightRatio: 0.52 },
    );
    expect(fast.verdict).toBe('fail');
    expect(fast.issues.some((i) => i.code === 'cps-too-fast')).toBe(true);
    const corrupt = checkSoundOffCaptions(
      [{ sceneNumber: 1, durationSec: Number.NaN, onScreenCaption: 'hi', voiceoverLine: 'hi' }],
      { rapidList: true },
    );
    expect(corrupt.verdict).toBe('fail');
    expect(checkSoundOffCaptions([]).verdict).toBe('fail');
    expect(checkSoundOffCaptions(null).verdict).toBe('fail');
  });

  test('tiny font fails x-height floor (never shrink below floor)', () => {
    const r = checkSoundOffCaptions(FINANCE, {
      rapidList: true, baseFontSizePx: 8, xHeightRatio: 0.4,
    });
    // Spoken size is layout-fixed (20*scale); headline path check:
    const std = checkSoundOffCaptions(FINANCE, {
      rapidList: false, baseFontSizePx: 8, xHeightRatio: 0.4,
    });
    expect(std.issues.some((i) => i.code === 'xheight-below-floor')).toBe(true);
    expect(std.verdict).toBe('fail');
    expect(r.reserveBand).not.toBeNull();
  });
});
