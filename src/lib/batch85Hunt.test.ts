// Batch 85 hunt — strict guards fail-closed. Defect pins flipped
// in batch 86: the ranked owner fixes landed at source, so the
// probes below now assert the FIXED behaviour (justification per
// section); guard assertions unchanged. In-memory/temp only,
// fake ffmpeg scripts/PCM/paths; no network/provider/real
// store/media. Staged fixtures under data/test-staging.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BATCH85_HUNT_QUALITY_SPECS, BATCH85_OWNER_FIXES,
  strictBgmAnalysisPlan, strictBgmStemPlan,
  strictLoudnessPlan, strictVideoReframePlan,
} from './batch85HuntOptions';
import {
  bgmStemDecodeArgs, decodeBgmStemForHookMeasure,
  decodeBgmStemForHookMeasureSync,
} from '../../server/audioHookStemMeasure';
import {
  analyzeBgmFile, analyzeBgmPcm16, bgmAudioMoodFit,
  MOOD_TEMPO_BANDS,
} from '../../server/bgmAnalysis';
import {
  detectShotCuts, framingRetainedPct, reframeUploadedMediaTo916,
} from '../../server/videoReframe';
import {
  measureLoudnessWithFfmpeg, measureLoudnessWithFfmpegAsync,
} from '../../server/loudnessMeasure';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০১';
const DEV = '९८७६५४३२१०१';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!text.includes(DEV), text.slice(0, 300));
  assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
/** Temp fake ffmpeg: records argv, emits PCM-ish zeros + loudnorm JSON. */
const fakeFfmpeg = (root: string, name = 'fakeffmpeg') => {
  const argvFile = path.join(root, `${name}.argv`);
  const bin = path.join(root, name);
  fs.writeFileSync(bin,
    `#!/bin/sh\nprintf '%s' "$*" > ${argvFile}\n`
    + `echo '{"input_i":"-14.0","input_tp":"-1.0","input_lra":"5.0",`
    + `"input_thresh":"-24.0","target_offset":"0.5"}' >&2\n`
    + 'head -c 100000 /dev/zero\n');
  fs.chmodSync(bin, 0o755);
  return { bin, argv: () => fs.readFileSync(argvFile, 'utf8') };
};

test('batch85 hunt audioHookStemMeasure: caller binary, https/NaN argv, path echo, getter; guard blocks', async () => {
  // Batch 86 flip: argv builder refuses https/screened paths and
  // NaN decodeSec clamps to the 5s default (was: URL + '-t NaN'
  // spliced into argv).
  assert.throws(
    () => bgmStemDecodeArgs(`https://evil.test/${PHONE}.mp3`, NaN), /withheld/);
  const nanArgs = bgmStemDecodeArgs('staged-stem.wav', NaN);
  assert.equal(nanArgs[nanArgs.indexOf('-t') + 1], '5');
  // Batch 86 flip: missing/outside path note is generic and
  // bounded (was: 5k guarantee-phone path echoed verbatim).
  const missing = decodeBgmStemForHookMeasureSync({
    filePath: `/tmp/guaranteed-${PHONE}-${'x'.repeat(5000)}.mp3`,
  });
  assert.equal(missing.bgmWavBase64, null);
  assert.ok(missing.note.length < 300); noEcho(missing);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b85-stem-'));
  try {
    const fake = fakeFfmpeg(root);
    const link = path.join(root, 'link.mp3');
    fs.symlinkSync('/etc/hostname', link);
    // Batch 86 flip: caller binary never executes and the
    // symlink target outside staged storage never decodes
    // (was: fake script ran, symlink decoded, timeout unbounded).
    const r = await decodeBgmStemForHookMeasure({
      filePath: link, ffmpegPath: fake.bin, timeoutMs: 999_999_999,
    });
    assert.equal(r.bgmWavBase64, null); noEcho(r);
    assert.ok(!fs.existsSync(path.join(root, 'fakeffmpeg.argv')));
    // Batch 86 flip: params getter fails closed generic
    // (was: throw echoing the phone).
    const g = await decodeBgmStemForHookMeasure(getter('filePath') as never);
    assert.equal(g.bgmWavBase64, null); noEcho(g);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  const good = {
    stemId: 'stem85', decodeSec: 5, timeoutMs: 15_000,
    sampleRate: 48_000, channels: 2,
  };
  const ok = await strictBgmStemPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal((ok.value as { licence: string }).licence, 'licence unknown');
  for (const bad of [
    { ...good, stemId: `guaranteed-${PHONE}` },
    { ...good, decodeSec: NaN },
    { ...good, decodeSec: 500 },
    { ...good, timeoutMs: 999_999_999 },
    { ...good, sampleRate: 0 },
    { ...good, filePath: `https://evil.test/${PHONE}.mp3` },
    { ...good, ffmpegPath: '/tmp/fakeffmpeg' },
    getter('stemId', { ...good }),
  ]) {
    const r = await strictBgmStemPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch85 hunt bgmAnalysis: https argv, Infinity/NaN sec, NaN mood, mutable bands; guard blocks', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b85-bgm-'));
  try {
    const fake = fakeFfmpeg(root);
    // Batch 86 flip: https path refused before any exec, caller
    // binary never runs, error generic (was: URL + '-t NaN' in
    // fake ffmpeg argv).
    await assert.rejects(analyzeBgmFile({
      filePath: `https://evil.test/${PHONE}.mp3`,
      ffmpegPath: fake.bin, maxSec: NaN, timeoutMs: 999_999_999,
    }), /withheld/);
    assert.ok(!fs.existsSync(path.join(root, 'fakeffmpeg.argv')));
    await assert.rejects(
      analyzeBgmFile(getter('filePath') as never), /withheld/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  // Batch 86 flip: corrupt sampleRate fails closed generic
  // (was: analyzedSec Infinity/NaN/-1).
  const pcm = new Int16Array(22_050).fill(1000);
  for (const badRate of [0, NaN, -22_050]) {
    assert.throws(() => analyzeBgmPcm16(pcm, badRate), /withheld/);
  }
  assert.equal(analyzeBgmPcm16(pcm).analyzedSec, 1);
  // Batch 86 flip: forged BPM/confidence/energy withheld, score
  // finite (was: 99999 BPM / 99900% echoed, NaN score).
  const forged = bgmAudioMoodFit({
    bpm: 99_999, bpmConfidence: 999, energy01: NaN,
    rmsDb: 99_999, onsetDensityPerSec: 99_999,
  } as never, { mood: 'calm' });
  assert.ok(Number.isFinite(forged.score)); noEcho(forged);
  assert.ok(!forged.reasons.join(' ').includes('99999'));
  const nanScore = bgmAudioMoodFit({
    bpm: -120, bpmConfidence: NaN, energy01: Infinity,
    rmsDb: null, onsetDensityPerSec: 1,
  } as never, { mood: 'punchy' });
  assert.ok(Number.isFinite(nanScore.score)); noEcho(nanScore);
  const gFit = bgmAudioMoodFit(getter('bpm') as never, { mood: 'calm' });
  assert.equal(gFit.score, 0); noEcho(gFit);
  // Batch 86 flip: MOOD_TEMPO_BANDS frozen — mutation throws in
  // strict ESM and cannot flip scores (was: calm [0,99999]
  // flipped -1 to +3). 999 BPM is itself out of range now, so
  // tempo is withheld and only energy scores (+2).
  const analysis = {
    bpm: 999, bpmConfidence: 1, energy01: 0.3,
    rmsDb: -20, onsetDensityPerSec: 1,
  } as never;
  assert.equal(bgmAudioMoodFit(analysis, { mood: 'calm' }).score, 2);
  assert.ok(Object.isFrozen(MOOD_TEMPO_BANDS));
  assert.ok(Object.isFrozen(MOOD_TEMPO_BANDS.calm));
  assert.throws(() => { MOOD_TEMPO_BANDS.calm = [0, 99_999]; });
  assert.equal(bgmAudioMoodFit(analysis, { mood: 'calm' }).score, 2);
  const good = {
    mood: 'calm', bpm: 70, bpmConfidence: 0.9, energy01: 0.3,
    rmsDb: -20, onsetDensityPerSec: 1, sampleRate: 22_050,
    analyzedSec: 30, maxSec: 45, timeoutMs: 60_000,
  };
  const ok = await strictBgmAnalysisPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, mood: `guaranteed-${PHONE}` },
    { ...good, bpm: 99_999 },
    { ...good, bpm: -120 },
    { ...good, bpmConfidence: 999 },
    { ...good, energy01: NaN },
    { ...good, sampleRate: 0 },
    { ...good, analyzedSec: Infinity },
    { ...good, maxSec: NaN },
    { ...good, timeoutMs: 999_999_999 },
    { ...good, filePath: `https://evil.test/${PHONE}.mp3` },
    { ...good, ffmpegPath: '/tmp/fakeffmpeg' },
    getter('mood', { ...good }),
  ]) {
    const r = await strictBgmAnalysisPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch85 hunt videoReframe: any-local-path argv, NaN framing, getter echo; guard blocks', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b85-ref-'));
  const savedPath = process.env.PATH;
  try {
    const fake = fakeFfmpeg(root, 'ffmpeg');
    process.env.PATH = `${root}:${savedPath ?? ''}`;
    // Batch 86 flip: /etc/hostname confined out and trimLen
    // 3600 over the 30s cap — ffmpeg never runs (was: both in
    // argv).
    assert.deepEqual(await detectShotCuts('/etc/hostname', 0, 3600), []);
    assert.ok(!fs.existsSync(path.join(root, 'ffmpeg.argv')));
  } finally {
    if (savedPath === undefined) delete process.env.PATH;
    else process.env.PATH = savedPath;
    fs.rmSync(root, { recursive: true, force: true });
  }
  const frame = new Uint8Array(64 * 36);
  for (let y = 0; y < 36; y++) {
    for (let x = 0; x < 64; x++) frame[y * 64 + x] = (Math.floor(x / 8) % 2) * 255;
  }
  assert.equal(framingRetainedPct(
    [frame], { x: 0, y: 0, width: 1920, height: 1080 }, 1920, 1080), 100);
  // Batch 86 flip: corrupt frames / 10000 frames / crop getter
  // return null (was: NaN pct, unbounded frames, throw echo).
  assert.equal(framingRetainedPct(
    [Array(64 * 36).fill(NaN)] as never,
    { x: 0, y: 0, width: 1920, height: 1080 }, 1920, 1080), null);
  assert.equal(framingRetainedPct(
    Array.from({ length: 10_000 }, () => frame),
    { x: 0, y: 0, width: 1920, height: 1080 }, 1920, 1080), null);
  assert.equal(framingRetainedPct(
    [frame], getter('x') as never, 1920, 1080), null);
  await assert.rejects(reframeUploadedMediaTo916(getter('base64Data', {
    creatorId: 'c1', filename: 'x.mp4', mimeType: 'video/mp4',
    subjectXNorm: 0.5, subjectYNorm: 0.5,
  }) as never), /withheld/);

  const good = {
    creatorId: 'creator85', filename: 'clip85.mp4',
    subjectXNorm: 0.5, subjectYNorm: 0.5, focalMode: 'auto',
    trimStartSec: 0, trimLenSec: 20, srcW: 1920, srcH: 1080,
    cropX: 656, cropY: 0, cropW: 608, cropH: 1080,
    frameCount: 40, analysisPoints: 120,
  };
  const ok = await strictVideoReframePlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal((ok.value as { licence: string }).licence, 'licence unknown');
  for (const bad of [
    { ...good, creatorId: `guaranteed-${PHONE}` },
    { ...good, filename: `guaranteed-${BEN}.mp4` },
    { ...good, filename: 'clip85.exe' },
    { ...good, subjectXNorm: 99 },
    { ...good, trimLenSec: 3600 },
    { ...good, cropW: 99_999 },
    { ...good, frameCount: 10_000 },
    { ...good, analysisPoints: 999_999 },
    { ...good, sourcePath: '/etc/hostname' },
    { ...good, base64Data: 'AAAA' },
    getter('filename', { ...good }),
  ]) {
    const r = await strictVideoReframePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch85 hunt loudnessMeasure: any local path measured, no confinement; guard blocks', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b85-loud-'));
  const savedPath = process.env.PATH;
  try {
    const fake = fakeFfmpeg(root, 'ffmpeg');
    process.env.PATH = `${root}:${savedPath ?? ''}`;
    // Batch 86 flip: /etc/hostname confined out, symlink target
    // outside staging refused — ffmpeg never runs (was: both
    // measured -14 LUFS via fake ffmpeg).
    const sync = measureLoudnessWithFfmpeg('/etc/hostname', 'voiceover', -14);
    assert.equal(sync.measurement, null); noEcho(sync);
    const link = path.join(root, 'link.mp3');
    fs.symlinkSync('/etc/hostname', link);
    const asyncR = await measureLoudnessWithFfmpegAsync(link, 'music', -14);
    assert.equal(asyncR.measurement, null); noEcho(asyncR);
    assert.ok(!fs.existsSync(path.join(root, 'ffmpeg.argv')));
  } finally {
    if (savedPath === undefined) delete process.env.PATH;
    else process.env.PATH = savedPath;
    fs.rmSync(root, { recursive: true, force: true });
  }
  const good = {
    label: 'voiceover', targetLufs: -14, integratedLufs: -14.2,
    truePeakDb: -1.1, loudnessRangeLu: 5, inputThresh: -24,
    targetOffset: 0.5,
  };
  const ok = await strictLoudnessPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, label: `guaranteed-${PHONE}` },
    { ...good, label: BEN },
    { ...good, targetLufs: 99 },
    { ...good, integratedLufs: 99_999 },
    { ...good, truePeakDb: NaN },
    { ...good, inputThresh: 99_999 },
    { ...good, targetOffset: -99_999 },
    { ...good, filePath: '/etc/hostname' },
    getter('label', { ...good }),
  ]) {
    const r = await strictLoudnessPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch85 hunt specs + owner fixes ranked, names only', () => {
  assert.equal(BATCH85_OWNER_FIXES.length, 4);
  assert.ok(BATCH85_OWNER_FIXES[0].startsWith('1. audioHookStemMeasure'));
  assert.ok(BATCH85_OWNER_FIXES[1].startsWith('2. bgmAnalysis'));
  assert.ok(BATCH85_OWNER_FIXES[2].startsWith('3. videoReframe'));
  assert.ok(BATCH85_OWNER_FIXES[3].startsWith('4. loudnessMeasure'));
  assert.deepEqual(BATCH85_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'axolotl-gill-flutter-reveal', 'quokka-dawn-graze-reveal',
    'narwhal-ice-lead-reveal', 'pangolin-scale-unfurl-reveal',
  ]);
  for (const s of BATCH85_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('never cleared'));
  }
});
