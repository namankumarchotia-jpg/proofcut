// Batch 86 owner fixes for the batch85 hunt, ranked:
// audioHookStemMeasure, bgmAnalysis, videoReframe,
// loudnessMeasure. Temp/in-memory fakes only: fake ffmpeg via
// PATH, synthetic PCM/WAV; staged fixtures under
// data/test-staging (gitignored) and removed. No network,
// provider, real store/ledger/media.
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

import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  bgmStemDecodeArgs, decodeBgmStemForHookMeasure,
  decodeBgmStemForHookMeasureSync,
} from '../../server/audioHookStemMeasure';
import {
  analyzeBgmFile, analyzeBgmPcm16, bgmAudioMoodFit,
  BGM_ANALYSIS_SAMPLE_RATE, MOOD_TEMPO_BANDS,
} from '../../server/bgmAnalysis';
import {
  detectBeats, detectShotCuts, detectSilenceStarts,
  estimateSubjectFocal, framingRetainedPct, measureLoudness,
} from '../../server/videoReframe';
import {
  measureLoudnessWithFfmpeg, measureLoudnessWithFfmpegAsync,
} from '../../server/loudnessMeasure';
import { confinedStagedPath } from '../../server/ffprobeVerify';
import { encodeWavPcm16 } from './audioProcessing';

const PHONE = '9876543210';
const noEcho = (r: unknown): void => {
  const text = typeof r === 'string' ? r : JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
function stagedDir(prefix: string): string {
  const base = path.join(process.cwd(), 'data', 'test-staging');
  fs.mkdirSync(base, { recursive: true });
  return fs.mkdtempSync(path.join(base, prefix));
}
function toneWav(dir: string, sec = 2, rate = 24_000): string {
  const samples = new Int16Array(sec * rate);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.round(Math.sin((i / rate) * 2 * Math.PI * 220) * 0.5 * 32767);
  }
  const file = path.join(dir, 'tone.wav');
  fs.writeFileSync(file, Buffer.from(encodeWavPcm16(samples, rate)));
  return file;
}
/** Fake ffmpeg on PATH: records argv, emits loudnorm JSON + PCM. */
function fakeFfmpegOnPath(): { dir: string; argv: () => string; restore: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b86-fake-'));
  const argvFile = path.join(dir, 'ffmpeg.argv');
  fs.writeFileSync(path.join(dir, 'ffmpeg'),
    `#!/bin/sh\nprintf '%s' "$*" > ${argvFile}\n`
    + `echo '{"input_i":"-14.0","input_tp":"-1.0","input_lra":"5.0",`
    + `"input_thresh":"-24.0","target_offset":"0.5"}' >&2\n`
    + 'head -c 200000 /dev/zero\n');
  fs.chmodSync(path.join(dir, 'ffmpeg'), 0o755);
  const saved = process.env.PATH;
  process.env.PATH = `${dir}:${saved ?? ''}`;
  return {
    dir,
    argv: () => fs.readFileSync(argvFile, 'utf8'),
    restore: () => {
      if (saved === undefined) delete process.env.PATH;
      else process.env.PATH = saved;
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('batch86 confinedStagedPath: staged ok, symlink escape refused', () => {
  const dir = stagedDir('b86-conf-');
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'b86-out-'));
  try {
    const file = toneWav(dir);
    assert.equal(confinedStagedPath(file), fs.realpathSync(file));
    // Batch116 integration: groundingPolicy belt now screens
    // secret-shaped path segments, so the outside fixture is
    // named for confinement only, not the secret screen.
    const secret = path.join(outside, 'outside.wav');
    fs.writeFileSync(secret, 'fake');
    const link = path.join(dir, 'link.wav');
    fs.symlinkSync(secret, link);
    assert.equal(confinedStagedPath(link), null);
    assert.equal(confinedStagedPath(secret), null);
    assert.equal(confinedStagedPath(secret, { allowTmpStaging: true }),
      fs.realpathSync(secret));
    assert.equal(confinedStagedPath('/etc/hostname',
      { allowTmpStaging: true }), null);
    assert.equal(confinedStagedPath(`https://evil.test/${PHONE}.wav`), null);
    assert.equal(confinedStagedPath(getter('x') as never), null);
    assert.equal(confinedStagedPath(file, { maxBytes: 1 }), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test('batch86 audioHookStemMeasure: staged decodes via system ffmpeg, caller binary ignored', { skip: ffmpegSkip }, async () => {
  const dir = stagedDir('b86-stem-');
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'b86-stem-out-'));
  try {
    const file = toneWav(dir);
    // Caller binary points at a nonexistent script: ignored,
    // system ffmpeg decodes the staged stem.
    const r = await decodeBgmStemForHookMeasure({
      filePath: file, ffmpegPath: path.join(outside, 'evil-bin'),
      timeoutMs: 999_999_999, decodeSec: NaN,
    });
    assert.ok(r.bgmWavBase64, r.note); noEcho(r);
    const sync = decodeBgmStemForHookMeasureSync({ filePath: file });
    assert.ok(sync.bgmWavBase64, sync.note);
    // Same file copied outside staging is refused, not decoded.
    const copy = path.join(outside, 'tone.wav');
    fs.copyFileSync(file, copy);
    const refused = decodeBgmStemForHookMeasureSync({ filePath: copy });
    assert.equal(refused.bgmWavBase64, null); noEcho(refused);
    // Args: decodeSec integer-clamped, screened path refused.
    assert.equal(bgmStemDecodeArgs('staged.wav', 99)[5], '10');
    assert.equal(bgmStemDecodeArgs('staged.wav', 0)[5], '1');
    assert.throws(() => bgmStemDecodeArgs(`pipe:${PHONE}`), /withheld/);
    const g = decodeBgmStemForHookMeasureSync(
      getter('timeoutMs', { filePath: file }) as never);
    assert.equal(g.bgmWavBase64, null); noEcho(g);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test('batch86 bgmAnalysis: staged file, NaN maxSec defaults, PCM/mood validated, bands frozen', async () => {
  const dir = stagedDir('b86-bgm-');
  const fake = fakeFfmpegOnPath();
  try {
    const file = toneWav(dir, 2, BGM_ANALYSIS_SAMPLE_RATE);
    const a = await analyzeBgmFile({
      filePath: file, ffmpegPath: '/tmp/evil-bin',
      maxSec: NaN, timeoutMs: 999_999_999,
    });
    assert.ok(Number.isFinite(a.analyzedSec));
    assert.ok(fake.argv().includes('-t 45'), fake.argv());
    assert.ok(fake.argv().includes(fs.realpathSync(file)));
    await assert.rejects(
      analyzeBgmFile({ filePath: '/etc/hostname' }), /withheld/);
  } finally {
    fake.restore();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  // Sample count bounded to 120s, disclosed via analyzedSec.
  const long = new Int16Array(BGM_ANALYSIS_SAMPLE_RATE * 200);
  assert.equal(analyzeBgmPcm16(long).analyzedSec, 120);
  assert.throws(() => analyzeBgmPcm16([1, 2, 3] as never), /withheld/);
  // Valid mood fit unchanged; prototype mood names do not score.
  const fit = bgmAudioMoodFit({
    bpm: 120, bpmConfidence: 0.9, energy01: 0.8,
    rmsDb: -12, onsetDensityPerSec: 2,
  } as never, { mood: 'punchy' });
  assert.ok(fit.score > 2, JSON.stringify(fit));
  assert.equal(bgmAudioMoodFit({
    bpm: 120, bpmConfidence: 0.9, energy01: 0.8,
    rmsDb: -12, onsetDensityPerSec: 2,
  } as never, { mood: 'constructor' }).score, 0);
  assert.deepEqual([...MOOD_TEMPO_BANDS.calm], [50, 90]);
});

test('batch86 videoReframe: analysis confined + 30s cap, framing null on corrupt', async () => {
  const dir = stagedDir('b86-ref-');
  const fake = fakeFfmpegOnPath();
  try {
    const file = path.join(dir, 'clip.mp4');
    fs.writeFileSync(file, 'fake-video-bytes');
    assert.deepEqual(await detectShotCuts(file, 0, 30), []);
    assert.ok(fake.argv().includes(`-i ${fs.realpathSync(file)}`));
    assert.ok(fake.argv().includes('-t 30'));
    // Over-cap trim and outside path never reach ffmpeg.
    fs.rmSync(path.join(fake.dir, 'ffmpeg.argv'), { force: true });
    assert.deepEqual(await detectShotCuts(file, 0, 31), []);
    assert.deepEqual(await detectSilenceStarts('/etc/hostname', 0, 10), []);
    assert.equal(await measureLoudness(file, 0, 3600), null);
    assert.deepEqual(await detectBeats('/etc/hostname', 0, 10),
      { beatTimestampsSec: [], bpm: null });
    assert.equal(await estimateSubjectFocal('/etc/hostname', false, 0, 10), null);
    assert.ok(!fs.existsSync(path.join(fake.dir, 'ffmpeg.argv')));
  } finally {
    fake.restore();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const frame = new Uint8Array(64 * 36).fill(128);
  const crop = { x: 0, y: 0, width: 608, height: 1080 };
  assert.equal(framingRetainedPct([new Uint8Array(10)], crop, 1920, 1080), null);
  assert.equal(framingRetainedPct([frame],
    { x: 1900, y: 0, width: 608, height: 1080 }, 1920, 1080), null);
  assert.equal(framingRetainedPct([frame],
    { x: 0, y: 0, width: 0, height: 1080 }, 1920, 1080), null);
  assert.equal(framingRetainedPct([frame], crop, NaN, 1080), null);
});

test('batch86 loudnessMeasure: staged + tmp staging measure, escape refused', async () => {
  const dir = stagedDir('b86-loud-');
  const fake = fakeFfmpegOnPath();
  try {
    const file = toneWav(dir);
    const sync = measureLoudnessWithFfmpeg(file, 'music', -14);
    assert.equal(sync.measurement?.integratedLufs, -14);
    assert.ok(fake.argv().includes(`-i ${fs.realpathSync(file)}`));
    // Render temp staging (os.tmpdir) still measures.
    const tmpFile = path.join(fake.dir, 'premix.wav');
    fs.copyFileSync(file, tmpFile);
    const asyncR = await measureLoudnessWithFfmpegAsync(tmpFile, 'premix', -14);
    assert.equal(asyncR.measurement?.integratedLufs, -14);
    // Symlink from tmp staging to /etc/hostname refused.
    const link = path.join(fake.dir, 'link.wav');
    fs.symlinkSync('/etc/hostname', link);
    assert.equal(measureLoudnessWithFfmpeg(link, 'music').measurement, null);
    assert.equal(
      (await measureLoudnessWithFfmpegAsync('/etc/hostname', 'music')).measurement,
      null);
  } finally {
    fake.restore();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
