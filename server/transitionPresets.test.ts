import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  TRANSITION_PRESETS,
  accentFrames,
  flashCutMontage,
  flashPop,
  guardFlashDensity,
  inkblotMatchCut,
  objectZoomThrough,
  popInCollage,
  slowShutterSwipe,
  speedRampGate,
} from './transitionPresets';

describe('inkblotMatchCut', () => {
  test('builds an xfade custom luma-matte expression with angular lobes', () => {
    const built = inkblotMatchCut({ inputLabels: ['v0', 'v1'], offsetSec: 2.5, durationSec: 0.7 });
    assert.ok(built.filterComplex.includes('xfade=transition=custom'));
    assert.ok(built.filterComplex.includes('atan2'), 'ink edge is irregular, not a plain circle');
    assert.ok(built.filterComplex.includes('offset=2.5'));
    assert.equal(built.outputLabel, 'vinkblot');
  });

  test('duration is clamped with a warning', () => {
    const built = inkblotMatchCut({ inputLabels: ['[v0]', '[v1]'], offsetSec: 1, durationSec: 5 });
    assert.ok(built.filterComplex.includes('duration=1.2'));
    assert.ok(built.warnings.length > 0);
  });

  test('rejects label injection into the filter graph', () => {
    assert.throws(() => inkblotMatchCut({ inputLabels: ['v0];evil', 'v1'], offsetSec: 1 }));
  });
});

describe('slowShutterSwipe', () => {
  test('blur window is 3–6 frames and both sides are windowed', () => {
    const built = slowShutterSwipe({
      inputLabels: ['v0', 'v1'], offsetSec: 3, width: 1080, height: 1920, fps: 25, blurFrames: 99,
    });
    assert.ok(built.warnings.some((w) => w.includes('clamped to 6 frames')));
    assert.ok(built.filterComplex.includes('boxblur'));
    assert.ok(built.filterComplex.includes("enable='between(t,"));
    assert.ok(built.filterComplex.includes('xfade=transition=smoothleft:duration=0.24'));
    assert.ok(built.filterComplex.includes('sin(clip((t-'), 'arc pan crop x/y sweep per frame');
  });

  test('batch 4: xfade duration decouples from blur window (padded overlap, no caption drift)', () => {
    const built = slowShutterSwipe({
      inputLabels: ['v0', 'v1'], offsetSec: 3, width: 1080, height: 1920, fps: 25, blurFrames: 5, durationSec: 0.28,
    });
    assert.ok(built.filterComplex.includes('xfade=transition=smoothleft:duration=0.28:offset=3'));
    assert.ok(built.filterComplex.includes("between(t,3,3.2)"), 'A blur = 5 frames inside overlap');
    assert.ok(built.filterComplex.includes('between(t,0,0.2)'), 'B blur = 5 frames on head');
  });
});

describe('flashCutMontage + flash-density guard', () => {
  test('exactly one inverted and one blurred clip, white flash joins', () => {
    const built = flashCutMontage({
      inputLabels: ['a', 'b', 'c', 'd', 'e'],
      clipDurationsSec: [0.5, 0.5, 0.5, 0.5, 0.5],
      width: 540, height: 960, fps: 25,
    });
    assert.equal((built.filterComplex.match(/negate/g) ?? []).length, 1);
    assert.equal((built.filterComplex.match(/tmix/g) ?? []).length, 1);
    assert.equal((built.filterComplex.match(/color=c=white/g) ?? []).length, 4);
    assert.ok(built.filterComplex.includes('concat=n=9'));
    assert.equal(guardFlashDensity(built.flashStartTimesSec).ok, true);
  });

  test('invert and blur are never rationed onto the same clip', () => {
    const built = flashCutMontage({
      inputLabels: ['a', 'b', 'c'],
      clipDurationsSec: [0.5, 0.5, 0.5],
      width: 540, height: 960, invertIndex: 1, blurIndex: 1,
    });
    assert.ok(built.warnings.some((w) => w.includes('different clips')));
  });

  test('short clips are extended by the density guard, never flashing >3/sec', () => {
    const built = flashCutMontage({
      inputLabels: ['a', 'b', 'c', 'd', 'e', 'f'],
      clipDurationsSec: [0.3, 0.3, 0.3, 0.3, 0.3, 0.3],
      width: 540, height: 960, fps: 25, flashFrames: 2,
    });
    const verdict = guardFlashDensity(built.flashStartTimesSec);
    assert.equal(verdict.ok, true, verdict.violations.join('; '));
    assert.ok(verdict.maxInAnySecond <= 3);
  });

  test('guardFlashDensity catches a strobing sequence', () => {
    const verdict = guardFlashDensity([0, 0.1, 0.2, 0.3, 0.4]);
    assert.equal(verdict.ok, false);
    assert.ok(verdict.violations.length > 0);
  });
});

describe('popInCollage / objectZoomThrough', () => {
  test('single input duplicates into 4 staggered panels with first-frame flash', () => {
    const built = popInCollage({ inputLabels: ['v0'], width: 1080, height: 1920, durationSec: 2 });
    assert.ok(built.filterComplex.includes('split=4'));
    assert.equal((built.filterComplex.match(/overlay=/g) ?? []).length, 4);
    assert.ok(built.filterComplex.includes("enable='gte(t,0.36)'"), 'fourth panel staggered');
    assert.ok(built.filterComplex.includes('color=white@0.85'));
  });

  test('object zoom crops toward the object centre with smoothstep', () => {
    const built = objectZoomThrough({
      inputLabel: 'v0', width: 1080, height: 1920, durationSec: 0.8,
      objectBox: { x: 0.4, y: 0.45, w: 0.2, h: 0.1 }, zoomFactor: 99,
    });
    assert.ok(built.warnings.some((w) => w.includes('clamped to 6x')));
    assert.ok(built.filterComplex.includes('eval=frame'));
    assert.ok(built.filterComplex.includes('0.5*iw'), 'centred on object x');
  });
});

describe('accentFrames / flashPop', () => {
  test('density cap drops excess accents with warnings', () => {
    const built = accentFrames({
      inputLabel: 'v0', reelDurationSec: 10,
      accents: Array.from({ length: 9 }, (_, i) => ({ atSec: i * 1.1, kind: 'glow_pulse' as const })),
    });
    assert.equal(built.appliedAccents, 4, 'cap = 1 per 2.5s of a 10s reel');
    assert.ok(built.warnings.length >= 5);
  });

  test('flashing accents closer than 0.34s are dropped', () => {
    const built = accentFrames({
      inputLabel: 'v0', reelDurationSec: 30,
      accents: [
        { atSec: 1, kind: 'invert_flash' },
        { atSec: 1.1, kind: 'xray' },
        { atSec: 3, kind: 'lens_distort' },
      ],
    });
    assert.equal(built.appliedAccents, 2);
    assert.ok(built.filterComplex.includes('lenscorrection'));
  });

  test('flash pop decays over ~4 frames with capped peak', () => {
    const built = flashPop({ inputLabel: 'v0', atSec: 1.2, fps: 25, peakBrightness: 2 });
    assert.equal((built.filterComplex.match(/eq=brightness/g) ?? []).length, 4);
    assert.ok(built.filterComplex.includes('brightness=0.45'), 'peak capped');
    assert.ok(built.warnings.length > 0);
  });
});

describe('speedRampGate', () => {
  test('120fps at 4x slowdown is allowed without interpolation', () => {
    const v = speedRampGate({ sourceFps: 120, slowdownFactor: 4 });
    assert.equal(v.verdict, 'allowed');
    assert.equal(v.effectiveFps, 30);
    assert.equal(v.minterpolateFilter, null);
  });

  test('60fps at 4x warns and advises optical flow', () => {
    const v = speedRampGate({ sourceFps: 60, slowdownFactor: 4 });
    assert.equal(v.verdict, 'warn');
    assert.ok(v.minterpolateFilter?.includes('minterpolate'));
    assert.ok(v.advice.some((a) => a.includes('optical-flow')));
  });

  test('30fps at 8x is blocked; speed-up is always allowed', () => {
    assert.equal(speedRampGate({ sourceFps: 30, slowdownFactor: 8 }).verdict, 'block');
    assert.equal(speedRampGate({ sourceFps: 24, slowdownFactor: 0.5 }).verdict, 'allowed');
    assert.equal(speedRampGate({ sourceFps: 0, slowdownFactor: 2 }).verdict, 'block');
  });
});

describe('registry', () => {
  test('every preset carries niche fit and guardrails', () => {
    assert.equal(TRANSITION_PRESETS.length, 8);
    for (const preset of TRANSITION_PRESETS) {
      assert.ok(preset.nicheFit.length > 0, preset.id);
      assert.ok(preset.guardrails.length > 0, preset.id);
    }
  });
});
