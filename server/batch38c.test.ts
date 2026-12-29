// Batch 38 worker C — source fixes for BATCH37_OWNER_FIXES #5/#6/#7:
// resourceGuards, transitionPresets, voiceTakeImport. Temp dirs /
// in-memory only; nothing publishes, spends, or touches real data.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkUploadCapacity, freeDiskBytes, sweepExpiredTempEntries } from './resourceGuards';
import {
  accentFrames, flashCutMontage, flashPop, guardFlashDensity, inkblotMatchCut,
  objectZoomThrough, popInCollage, slowShutterSwipe, speedRampGate,
} from './transitionPresets';
import {
  alignSegmentsToScenes, deriveSpeechSegments, importVoiceTake, parseSilenceDetectOutput,
} from './voiceTakeImport';
import { strictFlashCutMontage, strictInkblotMatchCut, strictParseSilenceDetect } from './batch37Options';

describe('batch38 resourceGuards', () => {
  test('sweep refuses broad/corrupt guards and deletes nothing', () => {
    const td = fs.mkdtempSync(path.join(os.tmpdir(), 'b38-res-'));
    try {
      const old = new Date(Date.now() - 48 * 3600e3);
      for (const name of ['keep.txt', 'staged-old', 'ab-old']) {
        fs.writeFileSync(path.join(td, name), 'x');
        fs.utimesSync(path.join(td, name), old, old);
      }
      for (const opts of [
        { prefixes: [''] }, { prefixes: [] }, { prefixes: ['ab'] },
        { prefixes: ['../'] }, { prefixes: ['staged-'], maxAgeMs: 0 },
        { prefixes: ['staged-'], maxAgeMs: NaN },
        { prefixes: ['staged-'], maxAgeMs: Infinity },
        { prefixes: ['staged-'], now: NaN },
        { prefixes: ['staged-'], now: -1 },
      ] as never[]) {
        const res = sweepExpiredTempEntries(td, opts);
        expect(res.removed).toEqual([]);
        expect(res.errors.length).toBeGreaterThan(0);
      }
      expect(fs.readdirSync(td).sort()).toEqual(['ab-old', 'keep.txt', 'staged-old']);
      // Valid sweep still works and only takes its prefix family.
      expect(sweepExpiredTempEntries(td, { prefixes: ['staged-'] }).removed).toEqual(['staged-old']);
      expect(fs.existsSync(path.join(td, 'keep.txt'))).toBe(true);
    } finally { fs.rmSync(td, { recursive: true, force: true }); }
  });

  test('capacity: NaN/Infinity/null/negative numbers never ok', () => {
    const max = 3 * 1024 ** 3;
    expect(checkUploadCapacity({ sizeBytes: 1e12, maxBytes: NaN, freeBytes: 1e15 }).ok).toBe(false);
    expect(checkUploadCapacity({ sizeBytes: 100, maxBytes: Infinity, freeBytes: 1e15 }).ok).toBe(false);
    expect(checkUploadCapacity({ sizeBytes: 100, maxBytes: 0, freeBytes: 1e15 }).ok).toBe(false);
    expect(checkUploadCapacity({ sizeBytes: 100, maxBytes: max, freeBytes: NaN }).status).toBe(507);
    expect(checkUploadCapacity({ sizeBytes: 100, maxBytes: max, freeBytes: Infinity }).status).toBe(507);
    expect(checkUploadCapacity({ sizeBytes: 100, maxBytes: max, freeBytes: null }).status).toBe(507);
    expect(checkUploadCapacity({ sizeBytes: 100, maxBytes: max, freeBytes: -5 }).ok).toBe(false);
    expect(checkUploadCapacity({ sizeBytes: 100, maxBytes: max, freeBytes: 1e12, headroomBytes: NaN }).ok).toBe(false);
    expect(checkUploadCapacity({ sizeBytes: 100, maxBytes: max, freeBytes: 1e12, headroomBytes: -1000 }).ok).toBe(false);
    const ok = checkUploadCapacity({ sizeBytes: 100, maxBytes: max, freeBytes: 1e12, headroomBytes: 0 });
    expect(ok.ok).toBe(true);
    expect(ok.neededBytes).toBe(100);
    expect(freeDiskBytes('/nonexistent-b38-xyz')).toBeNull();
    expect(freeDiskBytes('')).toBeNull();
    const measured = freeDiskBytes(os.tmpdir());
    expect(measured === null || (Number.isFinite(measured) && measured >= 0)).toBe(true);
  });
});

describe('batch38 transitionPresets', () => {
  test('flash guard is not NaN-blind; clean density still passes', () => {
    expect(guardFlashDensity([NaN, NaN, NaN, NaN, NaN]).ok).toBe(false);
    expect(guardFlashDensity([0, Infinity]).ok).toBe(false);
    expect(guardFlashDensity([-1, 0.5]).ok).toBe(false);
    expect(guardFlashDensity('nope' as never).ok).toBe(false);
    expect(guardFlashDensity([0, 0.5, 1.0]).ok).toBe(true);
    expect(guardFlashDensity([0, 0.1, 0.2, 0.3]).ok).toBe(false);
  });

  test('builders throw on corrupt numerics/dims instead of splicing graphs', () => {
    expect(() => inkblotMatchCut({ inputLabels: ['v0', 'v1'], offsetSec: 1, centre: { x: NaN, y: 0.5 } })).toThrow();
    expect(() => inkblotMatchCut({ inputLabels: ['v0', 'v1'], offsetSec: -1 })).toThrow();
    expect(() => slowShutterSwipe({ inputLabels: ['v0', 'v1'], offsetSec: 0, width: 1080.5, height: 1920 })).toThrow();
    expect(() => slowShutterSwipe({ inputLabels: ['v0', 'v1'], offsetSec: 0, width: 1080, height: 1920, fps: 0 })).toThrow();
    expect(() => slowShutterSwipe({ inputLabels: ['v0', 'v1'], offsetSec: 0, width: 1080, height: 1920, durationSec: NaN })).toThrow();
    expect(() => flashCutMontage({ inputLabels: ['a', 'b', 'c'], clipDurationsSec: [0.5, 0.5], width: 540, height: 960 })).toThrow();
    expect(() => flashCutMontage({ inputLabels: ['a', 'b', 'c'], clipDurationsSec: [0.5, 0.5, 0.5], width: '540,evil' as never, height: 960 })).toThrow();
    expect(() => popInCollage({ inputLabels: ['v0'], width: 1080, height: 1920, durationSec: Infinity })).toThrow();
    expect(() => objectZoomThrough({ inputLabel: 'v0', width: 1080, height: 1920, durationSec: 1, objectBox: { x: NaN, y: 0, w: 0.2, h: 0.2 } })).toThrow();
    expect(() => accentFrames({ inputLabel: 'v0', reelDurationSec: NaN, accents: [] })).toThrow();
    expect(() => accentFrames({ inputLabel: 'v0', reelDurationSec: 10, accents: [{ atSec: 1, kind: 'evil' as never }] })).toThrow();
    expect(() => flashPop({ inputLabel: 'v0', atSec: 1, fps: 0 })).toThrow();
    expect(speedRampGate({ sourceFps: 120, slowdownFactor: 4, targetFps: NaN }).verdict).toBe('block');
    // Finite out-of-recipe values keep clamp+warning behaviour.
    const clamped = inkblotMatchCut({ inputLabels: ['v0', 'v1'], offsetSec: 1, durationSec: 5 });
    expect(clamped.filterComplex).toContain('duration=1.2');
    expect(clamped.warnings.length).toBeGreaterThan(0);
    const montage = flashCutMontage({ inputLabels: ['a', 'b', 'c'], clipDurationsSec: [0.5, 0.5, 0.5], width: 540, height: 960 });
    expect(Number.isFinite(montage.totalDurationSec)).toBe(true);
    expect(montage.filterComplex).not.toContain('NaN');
  });

  test('strict wrappers surface source refusal as block, never throw', () => {
    expect(strictInkblotMatchCut({ inputLabels: ['v0', 'v1'], offsetSec: 1, durationSec: 999 }).verdict).toBe('block');
    expect(strictFlashCutMontage({ inputLabels: ['a', 'b', 'c'], clipDurationsSec: [99, 0.5, 0.5], width: 540, height: 960 }).verdict).toBe('block');
    expect(strictParseSilenceDetect('silence_start: 5\nsilence_end: 99', 10).verdict).toBe('block');
  });
});

describe('batch38 voiceTakeImport', () => {
  test('pure helpers throw on corrupt spans/scenes, clean input unchanged', () => {
    expect(() => parseSilenceDetectOutput('silence_end: 2', 10)).toThrow();
    expect(() => parseSilenceDetectOutput('silence_start: 3\nsilence_end: 2', 10)).toThrow();
    expect(() => parseSilenceDetectOutput('silence_start: 20', 10)).toThrow();
    expect(parseSilenceDetectOutput('silence_start: 9.99\nsilence_end: 10.02', 10))
      .toEqual([{ startSec: 9.99, endSec: 10 }]); // rounding clamp
    expect(() => deriveSpeechSegments([{ startSec: 1, endSec: 3 }, { startSec: 2, endSec: 4 }], 10)).toThrow();
    expect(() => deriveSpeechSegments([], NaN)).toThrow();
    expect(deriveSpeechSegments([], 10).segments).toEqual([{ startSec: 0, endSec: 10 }]);
    const seg = [{ index: 0, startSec: 0, endSec: 2, durationSec: 2 }];
    expect(() => alignSegmentsToScenes(seg, [{ durationSec: -5 }])).toThrow();
    expect(() => alignSegmentsToScenes(
      [...seg, { index: 1, startSec: 1, endSec: 3, durationSec: 2 }],
      [{ durationSec: 2 }, { durationSec: 2 }])).toThrow();
    expect(alignSegmentsToScenes(seg, [{ durationSec: 2 }]).sceneSegments).toEqual([[0]]);
  });

  test('importVoiceTake rejects corrupt scenes/options honestly (no file needed)', () => {
    expect(importVoiceTake('/nonexistent-b38/take.m4a', [{ durationSec: 3 }]).ok).toBe(false);
    const td = fs.mkdtempSync(path.join(os.tmpdir(), 'b38-voice-'));
    try {
      const take = path.join(td, 'take.wav');
      fs.writeFileSync(take, 'not audio');
      const badScene = importVoiceTake(take, [{ durationSec: 3 }, { durationSec: NaN }]);
      expect(badScene.ok).toBe(false);
      if (!badScene.ok) expect(badScene.reason).toContain('Scene 2');
      const badOpts = importVoiceTake(take, [{ durationSec: 3 }], { silenceNoiseDb: NaN });
      expect(badOpts.ok).toBe(false);
    } finally { fs.rmSync(td, { recursive: true, force: true }); }
  });
});
