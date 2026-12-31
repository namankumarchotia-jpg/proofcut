import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

// CI runners may lack ffmpeg/ffprobe; tests that shell out to them
// skip there instead of failing. With ffmpeg present nothing skips.
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const ffmpegSkip = !hasFfmpeg && 'ffmpeg/ffprobe not available';

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { measureLoudnessWithFfmpeg } from './loudnessMeasure';

function tmpFile(name: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-loud-'));
  return path.join(dir, name);
}

describe('ffmpeg loudnorm measurement (synthetic fixtures only)', () => {
  test('synthetic tone (voice-like) measures a real LUFS + true peak', { skip: ffmpegSkip, timeout: 60_000 }, () => {
    const file = tmpFile('tone.wav');
    execFileSync('ffmpeg', [
      '-y', '-v', 'error', '-f', 'lavfi',
      '-i', 'sine=frequency=440:duration=3:sample_rate=48000',
      '-af', 'volume=0.25', file,
    ]);
    const result = measureLoudnessWithFfmpeg(file, 'voiceover');
    assert.ok(result.measurement, result.note);
    // 0.25-amplitude sine: integrated loudness well above silence, below 0.
    assert.ok(result.measurement.integratedLufs > -40 && result.measurement.integratedLufs < 0);
    assert.ok(result.measurement.truePeakDb <= 0.5);
    assert.match(result.measurement.method, /loudnorm/);
  });

  test('synthetic music-like chord measures too', { skip: ffmpegSkip, timeout: 60_000 }, () => {
    const file = tmpFile('music.wav');
    execFileSync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'sine=frequency=220:duration=3:sample_rate=48000',
      '-f', 'lavfi', '-i', 'sine=frequency=330:duration=3:sample_rate=48000',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3:sample_rate=48000',
      '-filter_complex', '[0][1][2]amix=inputs=3:duration=first,volume=0.6[a]',
      '-map', '[a]', file,
    ]);
    const result = measureLoudnessWithFfmpeg(file, 'music');
    assert.ok(result.measurement, result.note);
    assert.ok(result.measurement.integratedLufs > -40);
  });

  test('no audio present: honest null, no LUFS claimed', () => {
    const result = measureLoudnessWithFfmpeg(null, 'music');
    assert.equal(result.measurement, null);
    assert.match(result.note, /No music present/);
    assert.match(result.note, /no loudness claimed/);
  });

  test('missing file and silent file: honest nulls', { skip: ffmpegSkip, timeout: 60_000 }, () => {
    assert.equal(measureLoudnessWithFfmpeg('/nonexistent/nope.wav', 'voiceover').measurement, null);
    const silent = tmpFile('silent.wav');
    execFileSync('ffmpeg', [
      '-y', '-v', 'error', '-f', 'lavfi',
      '-i', 'anullsrc=r=48000:cl=mono', '-t', '2', silent,
    ]);
    const result = measureLoudnessWithFfmpeg(silent, 'voiceover');
    assert.equal(result.measurement, null);
    assert.match(result.note, /no LUFS claimed/);
  });

  test('video with no audio stream: honest null', { skip: ffmpegSkip, timeout: 60_000 }, () => {
    const file = tmpFile('silent.mp4');
    execFileSync('ffmpeg', [
      '-y', '-v', 'error', '-f', 'lavfi',
      '-i', 'color=c=black:s=320x568:r=25:d=2',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', file,
    ]);
    const result = measureLoudnessWithFfmpeg(file, 'rendered mix');
    assert.equal(result.measurement, null);
    assert.match(result.note, /no loudness claimed|no LUFS claimed/);
  });
});
