// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  SPECIALISTS, specialistsFor, usableSpecialists,
  captionQc, beatGridPlan, hookHeuristic,
  LUT_PRESETS, lutPreset, lutFilter, escapeFilterPath,
} from './specialists';

describe('specialist registry', () => {
  test('every entry has licence and honest status', () => {
    for (const s of SPECIALISTS) {
      expect(s.licence.length).toBeGreaterThan(0);
      expect(['integrated', 'planned', 'excluded']).toContain(s.status);
    }
  });
  test('licence traps excluded, usable excludes them', () => {
    const excluded = SPECIALISTS.filter((s) => s.status === 'excluded').map((s) => s.tool);
    expect(excluded.join(' ')).toContain('WhisperX');
    expect(excluded.join(' ')).toContain('Remotion');
    expect(usableSpecialists().every((s) => s.status !== 'excluded')).toBe(true);
  });
  test('caption QC and beat planner are integrated, ASR only planned', () => {
    expect(specialistsFor('caption-qc')[0].status).toBe('integrated');
    expect(specialistsFor('captions-asr').find((s) => s.tool === 'whisper.cpp')?.status).toBe('planned');
  });
});

describe('captionQc', () => {
  test('clean cues pass', () => {
    const r = captionQc([
      { startSec: 0, endSec: 2, text: 'Rent is due again' },
      { startSec: 2.2, endSec: 4.2, text: 'Here is the split' },
    ]);
    expect(r.passed).toBe(true);
    expect(r.issues).toHaveLength(0);
  });
  test('overlap and empty are errors', () => {
    const r = captionQc([
      { startSec: 0, endSec: 3, text: 'First line here' },
      { startSec: 2.5, endSec: 4, text: '' },
    ]);
    expect(r.passed).toBe(false);
    expect(r.issues.map((i) => i.code)).toContain('overlap');
    expect(r.issues.map((i) => i.code)).toContain('empty');
  });
  test('fast CPS, long line, many lines warn', () => {
    const r = captionQc([{ startSec: 0, endSec: 1, text: 'This caption is far too long to read in one second flat\nsecond line here\nthird line' }]);
    const codes = r.issues.map((i) => i.code);
    expect(codes).toContain('cps');
    expect(codes).toContain('line-length');
    expect(codes).toContain('lines');
    expect(r.maxCps).toBeGreaterThan(20);
  });
  test('no cues labelled honestly and blocked (unmeasured never passes)', () => {
    expect(captionQc([]).label).toContain('no cues');
    expect(captionQc([]).passed).toBe(false);
  });
  test('corrupt timing/options are errors, maxCps stays finite', () => {
    for (const cues of [
      [{ startSec: NaN, endSec: 2, text: 'hi' }],
      [{ startSec: -1, endSec: 1, text: 'hi' }],
      [{ startSec: 2, endSec: 2, text: 'hi' }],
    ]) {
      const r = captionQc(cues);
      expect(r.passed).toBe(false);
      expect(Number.isFinite(r.maxCps)).toBe(true);
    }
    expect(captionQc([{ startSec: 0, endSec: 2, text: 'hi there' }], { maxCps: Infinity }).passed).toBe(false);
    expect(captionQc([{ startSec: 0, endSec: 2, text: 'hi there' }], { maxLines: 0 }).passed).toBe(false);
  });
});

describe('beatGridPlan', () => {
  test('snaps cuts to supplied beats within tolerance', () => {
    const beats = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5];
    const plan = beatGridPlan({ durationSec: 6, targetShotSec: 2, beatTimesSec: beats });
    expect(plan.cutsSec).toEqual([2, 4]);
    expect(plan.snappedCount).toBe(2);
    expect(plan.shotsSec).toEqual([2, 2, 2]);
  });
  test('BPM grid generated from user BPM', () => {
    const plan = beatGridPlan({ durationSec: 8, targetShotSec: 2.1, bpm: 120 });
    expect(plan.label).toContain('120 BPM');
    expect(plan.cutsSec.length).toBeGreaterThan(0);
    for (const c of plan.cutsSec) expect(Math.abs(c * 2 - Math.round(c * 2))).toBeLessThan(0.01);
  });
  test('no beats no BPM = labelled target grid, tempo not invented', () => {
    const plan = beatGridPlan({ durationSec: 9, targetShotSec: 3 });
    expect(plan.cutsSec).toEqual([3, 6]);
    expect(plan.snappedCount).toBe(0);
    expect(plan.label).toContain('Target grid only');
  });
  test('corrupt input blocks with no plan (no NaN shots, no clamp, no ignored BPM)', () => {
    for (const input of [
      { durationSec: NaN, targetShotSec: 2 },
      { durationSec: 10, targetShotSec: 0 },
      { durationSec: 10, targetShotSec: 2, bpm: 500 },
      { durationSec: 10, targetShotSec: 2, snapToleranceSec: Infinity },
      { durationSec: 10, targetShotSec: 2, beatTimesSec: [4, 2] },
      { durationSec: 10, targetShotSec: 2, beatTimesSec: [20] },
    ]) {
      const plan = beatGridPlan(input);
      expect(plan.blocked).toBe(true);
      expect(plan.shotsSec).toEqual([]);
      expect(plan.blocks.length).toBeGreaterThan(0);
    }
  });
  test('short duration yields no cuts, one shot', () => {
    const plan = beatGridPlan({ durationSec: 2, targetShotSec: 2.5, bpm: 120 });
    expect(plan.cutsSec).toEqual([]);
    expect(plan.shotsSec).toEqual([2]);
  });
});

describe('hookHeuristic', () => {
  test('specific open-loop hook scores high, labelled heuristic', () => {
    const h = hookHeuristic('Stop paying rent before you check this bill', 'rent bill');
    expect(h.score).toBeGreaterThanOrEqual(75);
    expect(h.label).toContain('not an engagement prediction');
  });
  test('hype vague hook scores low with notes', () => {
    const h = hookHeuristic('Unlock this shocking secret hack to transform everything you have ever known about success in life today now');
    expect(h.score).toBeLessThan(50);
    expect(h.notes.join(' ')).toContain('Hype');
  });
  test('empty hook scores near zero', () => {
    expect(hookHeuristic('').score).toBeLessThan(25);
  });
});

describe('LUT presets', () => {
  test('presets exist, unknown preset is null/blocked (no silent Neutral)', () => {
    expect(LUT_PRESETS.length).toBeGreaterThanOrEqual(5);
    expect(lutPreset('nope')).toBeNull();
    expect(lutPreset('neutral')?.id).toBe('neutral');
    expect(lutFilter('nope').blocked).toBe(true);
    expect(lutFilter('warm-creator', 'looks/warm.txt').blocked).toBe(true);
    expect(lutFilter('warm-creator', '').blocked).toBe(true);
  });
  test('cube path uses lut3d with escaped path', () => {
    const r = lutFilter('warm-creator', 'C:\\luts\\warm.cube');
    expect(r.filter).toContain('lut3d=file=');
    expect(r.filter).toContain('C\\:/luts/warm.cube');
  });
  test('fallback never emits GPL eq filter', () => {
    for (const p of LUT_PRESETS) {
      const r = lutFilter(p.id);
      expect(r.filter).not.toMatch(/(^|,)eq=/);
      expect(r.label).toContain('LUT:');
    }
  });
  test('escapeFilterPath handles colon, quote and filtergraph metacharacters', () => {
    expect(escapeFilterPath("a:b'c")).toBe("a\\:b\\'c");
    expect(escapeFilterPath('a,b;c[d]=e')).toBe('a\\,b\\;c\\[d\\]\\=e');
    expect(escapeFilterPath('a\nb')).toBe('ab');
  });
});
