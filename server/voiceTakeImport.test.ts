import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import {
  alignSegmentsToScenes,
  auditVoiceTakeQuality,
  deriveSpeechSegments,
  importVoiceTake,
  parseSilenceDetectOutput,
  type SpeechSegment,
} from './voiceTakeImport';

function seg(index: number, startSec: number, endSec: number): SpeechSegment {
  return { index, startSec, endSec, durationSec: endSec - startSec };
}

describe('parseSilenceDetectOutput + deriveSpeechSegments', () => {
  it('parses spans and inverts them into speech segments', () => {
    const stderr = [
      '[silencedetect] silence_start: -0.001',
      '[silencedetect] silence_end: 2.0 | silence_duration: 2.0',
      '[silencedetect] silence_start: 5.0',
      '[silencedetect] silence_end: 5.6 | silence_duration: 0.6',
      '[silencedetect] silence_start: 9.0',
    ].join('\n');
    const silences = parseSilenceDetectOutput(stderr, 10);
    assert.equal(silences.length, 3);
    const { segments } = deriveSpeechSegments(silences, 10);
    assert.deepEqual(segments, [
      { startSec: 2, endSec: 5 },
      { startSec: 5.6, endSec: 9 },
    ]);
  });

  it('drops sub-0.25s clicks and counts them', () => {
    const { segments, dropped } = deriveSpeechSegments(
      [
        { startSec: 0, endSec: 1 },
        { startSec: 1.1, endSec: 2 },
        { startSec: 5, endSec: 6 },
      ],
      6
    );
    assert.equal(segments.length, 1);
    assert.equal(dropped, 1);
  });
});

describe('alignSegmentsToScenes', () => {
  it('merges extra segments into scenes by duration fit, order preserved', () => {
    const segments = [seg(0, 0, 1.5), seg(1, 1.9, 3.4), seg(2, 3.8, 6.8), seg(3, 7.2, 10.2)];
    const { sceneSegments, unplacedSegmentIndexes } = alignSegmentsToScenes(segments, [
      { durationSec: 3.4 },
      { durationSec: 3.2 },
      { durationSec: 3.2 },
    ]);
    assert.deepEqual(sceneSegments, [[0, 1], [2], [3]]);
    assert.deepEqual(unplacedSegmentIndexes, []);
  });

  it('leaves a scene unmatched rather than forcing a bad fit, and reports unplaced speech', () => {
    const segments = [seg(0, 0, 3), seg(1, 3.4, 6.4), seg(2, 6.8, 9.8)];
    const { sceneSegments } = alignSegmentsToScenes(segments, [
      { durationSec: 3 },
      { durationSec: 3 },
      { durationSec: 3 },
      { durationSec: 3 },
    ]);
    assert.equal(sceneSegments.flat().length, 3);
    assert.equal(sceneSegments.filter((s) => s.length === 0).length, 1);
  });
});

describe('importVoiceTake (synthetic take, ffmpeg)', () => {
  function syntheticTake(): string | null {
    try {
      execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    } catch {
      return null;
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voicetake-test-'));
    const file = path.join(dir, 'take.wav');
    // 1s silence, 2.6s tone, 0.7s silence, 2.6s tone, 1s silence.
    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono',
      '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=24000',
      '-filter_complex',
      '[0]atrim=0:1[a];[1]atrim=0:2.6,volume=0.5[b];[0]atrim=0:0.7[c];[1]atrim=0:2.6,volume=0.5[d];[0]atrim=0:1[e];[a][b][c][d][e]concat=n=5:v=0:a=1[out]',
      '-map', '[out]', '-sample_fmt', 's16', file,
    ]);
    return file;
  }

  it('trims, normalises, aligns and pads to scene slots', () => {
    const file = syntheticTake();
    if (!file) return; // ffmpeg unavailable in this environment
    const result = importVoiceTake(file, [
      { sceneNumber: 1, durationSec: 3, voiceoverLine: 'First line here' },
      { sceneNumber: 2, durationSec: 3, voiceoverLine: 'Second line here' },
    ]);
    assert.equal(result.ok, true, result.ok ? '' : result.reason);
    if (!result.ok) return;
    assert.ok(result.report.headTrimSec > 0.7, `head trim ${result.report.headTrimSec}`);
    assert.ok(result.report.tailTrimSec > 0.7, `tail trim ${result.report.tailTrimSec}`);
    assert.equal(result.report.segments.length, 2);
    assert.deepEqual(result.report.scenes.map((s) => s.segmentIndexes), [[0], [1]]);
    assert.ok(Math.abs(result.report.alignedDurationSec - 6) <= 0.15);
    assert.equal(result.report.loudness.clippedSamples, 0);
    assert.ok(result.report.limits.some((l) => /word-level/.test(l)));
    // Caption windows end at speech end, inside the slot; pace from script/span.
    for (const sc of result.report.scenes) {
      assert.ok(sc.captionStartSec !== null && sc.captionEndSec !== null);
      assert.ok(sc.captionEndSec! > sc.captionStartSec!);
      assert.ok(sc.captionEndSec! <= sc.captionStartSec! + (sc.slotDurationSec ?? sc.targetDurationSec) + 0.01);
      assert.ok(sc.wordsPerMinute !== null && sc.wordsPerMinute > 0);
    }
    assert.equal(result.report.scenes[1].captionStartSec, 3);
  });

  it('unmatched scene gets disclosed silence, not invented speech', () => {
    const file = syntheticTake();
    if (!file) return;
    const result = importVoiceTake(file, [
      { durationSec: 3 },
      { durationSec: 3 },
      { durationSec: 3 },
    ]);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.ok(result.report.scenes.some((s) => s.status === 'unmatched_silence'));
    assert.ok(result.report.warnings.some((w) => /no matching speech/.test(w)));
  });

  it('never throws on bad input — honest failure reasons', () => {
    assert.equal(importVoiceTake('/nonexistent/take.m4a', [{ durationSec: 3 }]).ok, false);
    assert.equal(importVoiceTake(__filename, [{ durationSec: 3 }]).ok, false); // .ts unsupported
    const file = syntheticTake();
    if (file) assert.equal(importVoiceTake(file, []).ok, false);
    const corrupt = path.join(os.tmpdir(), 'corrupt-take.m4a');
    fs.writeFileSync(corrupt, 'not audio at all');
    const res = importVoiceTake(corrupt, [{ durationSec: 3 }]);
    assert.equal(res.ok, false);
    if (!res.ok) assert.ok(res.reason.length > 10);
  });
});

describe('auditVoiceTakeQuality (pace/loudness/trim disclosure)', () => {
  const scene = (over: Record<string, unknown>) => ({
    sceneNumber: 1, wordsPerMinute: 150, padSec: 0.2, slotDurationSec: 3,
    targetDurationSec: 3, status: 'aligned' as const, ...over,
  });
  it('clean take: no warnings', () => {
    assert.deepEqual(auditVoiceTakeQuality({
      scenes: [scene({}), scene({ sceneNumber: 2 })],
      loudness: { rmsDb: -19, peakDb: -3, clippedSamples: 0 },
      headTrimSec: 0.5, tailTrimSec: 0.5,
    }), []);
  });
  it('rushed scene, pad-heavy track, clipping, hot peak, excess trim all named', () => {
    const w = auditVoiceTakeQuality({
      scenes: [scene({ wordsPerMinute: 240, padSec: 2 })],
      loudness: { rmsDb: -30, peakDb: -0.2, clippedSamples: 12 },
      headTrimSec: 3.1, tailTrimSec: 2.5,
    }).join(' ');
    assert.match(w, /rushed/); assert.match(w, /pad silence/);
    assert.match(w, /clipped/); assert.match(w, /peak/);
    assert.match(w, /head silence/); assert.match(w, /tail silence/);
  });
  it('unmatched/null pace never invents a pace warning', () => {
    const w = auditVoiceTakeQuality({
      scenes: [scene({ wordsPerMinute: null, status: 'unmatched_silence' })],
      loudness: { rmsDb: -19, peakDb: -3, clippedSamples: 0 },
      headTrimSec: 0, tailTrimSec: 0,
    });
    assert.ok(!w.some((x) => /wpm/.test(x)));
  });
});
