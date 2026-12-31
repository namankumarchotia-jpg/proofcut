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
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  bgmStemDecodeArgs,
  decodeBgmStemForHookMeasure,
  decodeBgmStemForHookMeasureSync,
} from './audioHookStemMeasure';
import { measureAudioHookEvidence } from '../src/lib/audioHookEvidence';
import { encodeWavPcm16, parseWavPcm16 } from '../src/lib/audioProcessing';

// Batch 27C — BGM stem decode for hook measurement. Local ffmpeg
// decode of a synthetic stem only; no provider calls, no quota.

function toneWavFile(sec: number, amp = 0.5, sampleRate = 24000): string {
  // Batch 86: stem decode confines to staged creator storage,
  // so fixtures stage under data/test-staging (was os.tmpdir).
  const base = path.join(process.cwd(), 'data', 'test-staging');
  fs.mkdirSync(base, { recursive: true });
  const dir = fs.mkdtempSync(path.join(base, 'proofcut-bgm-stem-'));
  const file = path.join(dir, 'stem.wav');
  const samples = new Int16Array(Math.round(sec * sampleRate));
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.round(Math.sin((i / sampleRate) * 2 * Math.PI * 220) * amp * 32767);
  }
  fs.writeFileSync(file, Buffer.from(encodeWavPcm16(samples, sampleRate)));
  return file;
}

describe('batch27c BGM stem decode', () => {
  it('decode args loop the input as render loops music, capped duration', () => {
    const args = bgmStemDecodeArgs('/tmp/track.mp3');
    assert.ok(args.includes('-stream_loop'));
    assert.equal(args[args.indexOf('-t') + 1], '5');
    assert.equal(bgmStemDecodeArgs('/tmp/track.mp3', 99)[args.indexOf('-t') + 1], '10');
  });

  it('missing / unresolved stem is an honest null with reason, never a claim', async () => {
    const none = await decodeBgmStemForHookMeasure({ filePath: null });
    assert.equal(none.bgmWavBase64, null);
    assert.match(none.note, /unmeasured, disclosed/);
    const missing = decodeBgmStemForHookMeasureSync({ filePath: '/tmp/does-not-exist-proofcut.wav' });
    assert.equal(missing.bgmWavBase64, null);
    assert.match(missing.note, /missing on disk/);
  });

  it('decodes a short stem looped to cover the hook window; evidence measures masking', { skip: ffmpegSkip }, async () => {
    // 1s stem looped to 5s decode, exactly as render loops music.
    const file = toneWavFile(1);
    const decoded = await decodeBgmStemForHookMeasure({ filePath: file });
    assert.ok(decoded.bgmWavBase64, decoded.note);
    const parsed = parseWavPcm16(new Uint8Array(Buffer.from(decoded.bgmWavBase64!, 'base64')));
    assert.ok(parsed);
    assert.equal(parsed.sampleRate, 48000);
    assert.ok(parsed.samples.length / parsed.channels / parsed.sampleRate >= 4.9);

    const voiceSamples = new Int16Array(24000 * 2);
    for (let i = Math.round(0.02 * 24000); i < voiceSamples.length; i++) {
      voiceSamples[i] = Math.round(Math.sin((i / 24000) * 2 * Math.PI * 440) * 0.5 * 32767);
    }
    const ev = measureAudioHookEvidence({
      audioWavBase64: Buffer.from(encodeWavPcm16(voiceSamples, 24000)).toString('base64'),
      bgmWavBase64: decoded.bgmWavBase64,
      bgmGain: 0.08,
      eyesAndEars: { wordMarks: [{ startSec: 0.05 }] },
      hasBgm: true,
      measuredAt: '2026-12-14T10:00:00.000Z',
    });
    assert.equal(ev.source, 'mix');
    assert.ok(ev.bgmStemLevelDbfs !== null && ev.bgmLevelDbfs !== null);
    assert.ok(ev.mixOnsetTimesSec && ev.mixOnsetTimesSec[0] <= 0.01);
    assert.ok(!ev.unmeasured.includes('bgmLevelDbfs'));
  });

  it('sync decode matches async for the guided-take re-measure', { skip: ffmpegSkip }, () => {
    const file = toneWavFile(2);
    const decoded = decodeBgmStemForHookMeasureSync({ filePath: file });
    assert.ok(decoded.bgmWavBase64, decoded.note);
    assert.match(decoded.note, /pre-gain/);
  });
});
