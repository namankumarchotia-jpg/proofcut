import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BEAT_DETECTOR_METHOD_LABEL,
  alignScenesToBeatGrid,
  detectBeatTimestampsFromPcm16,
  detectBpmFromPcm16,
  encodeWavPcm16,
  isSafeOpenverseAudioUrl,
  measureWavBase64Loudness,
  normalizeWavBase64,
  parseWavPcm16,
} from './audioProcessing';
import type { ReelScene } from '../types/studio';

function makeClippedVoiceWavBase64(): string {
  const sampleRate = 24000;
  const durationSec = 2;
  const samples = new Int16Array(sampleRate * durationSec);
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    // Quiet speech body (~-22 dBFS) plus sharp transient spikes hitting 0 dBFS (clipped)
    let val = Math.sin(2 * Math.PI * 220 * t) * 0.08 + Math.sin(2 * Math.PI * 440 * t) * 0.04;
    if (i % 6000 >= 0 && i % 6000 < 4) {
      val = 1.0; // hard digital clip (32767)
    }
    samples[i] = Math.round(Math.max(-1, Math.min(1, val)) * 32767);
  }
  const wav = encodeWavPcm16(samples, sampleRate, 1);
  return Buffer.from(wav).toString('base64');
}

function makePulseTrainPcm16(bpm: number, sampleRate = 22050, durationSec = 12): Int16Array {
  const total = sampleRate * durationSec;
  const samples = new Int16Array(total);
  const beatIntervalSamples = (60 / bpm) * sampleRate;

  for (let beatIdx = 0; beatIdx * beatIntervalSamples < total; beatIdx++) {
    const start = Math.round(beatIdx * beatIntervalSamples);
    // Short 45ms percussive kick burst with clean exponential decay
    const burstLen = Math.floor(sampleRate * 0.045);
    for (let j = 0; j < burstLen && start + j < total; j++) {
      const env = Math.exp(-j / (sampleRate * 0.012));
      const freq = 95 - (j / burstLen) * 40;
      const sample = Math.sin((2 * Math.PI * freq * j) / sampleRate) * env * 0.85;
      samples[start + j] = Math.round(sample * 32767);
    }
  }
  return samples;
}

test('normalizeWavBase64 eliminates clipping and hits target speech loudness cleanly', () => {
  const clippedWav = makeClippedVoiceWavBase64();
  const before = measureWavBase64Loudness(clippedWav);
  assert.equal(before.hasAudio, true);
  assert.ok(before.clippedSamples > 0, `expected clipped samples before normalization, got ${before.clippedSamples}`);
  assert.ok(before.peakDb > -0.2, `expected clipped peak near 0 dBFS, got ${before.peakDb}`);

  const { normalizedBase64, report } = normalizeWavBase64(clippedWav, {
    targetRmsDb: -19.0,
    peakCeilingDb: -1.5,
  });

  assert.equal(report.normalized, true);
  assert.equal(report.clippedSamples, 0, 'normalized WAV must have 0 clipped samples');
  assert.ok(report.peakDb <= -1.4, `expected peak <= -1.4 dBFS, got ${report.peakDb}`);
  assert.ok(report.rmsDb >= -23 && report.rmsDb <= -15, `expected RMS near -19 dBFS, got ${report.rmsDb}`);

  // Verify re-parsing normalized WAV produces identical clean metrics
  const reparsed = measureWavBase64Loudness(normalizedBase64);
  assert.equal(reparsed.clippedSamples, 0);
  assert.equal(reparsed.peakDb, report.peakDb);
  assert.equal(reparsed.rmsDb, report.rmsDb);
});

test('parseWavPcm16 handles extra non-data metadata chunks before data chunk', () => {
  const sampleRate = 24000;
  const pcm = new Int16Array(1200);
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.round(Math.sin(i * 0.1) * 5000);
  const stdWav = encodeWavPcm16(pcm, sampleRate, 1);

  // Inject an 8-byte JUNK chunk (16 bytes total) between fmt (offset 36) and data
  const junk = Buffer.alloc(16);
  junk.write('JUNK', 0);
  junk.writeUInt32LE(8, 4);
  const withJunk = Buffer.concat([
    Buffer.from(stdWav.subarray(0, 36)),
    junk,
    Buffer.from(stdWav.subarray(36)),
  ]);
  withJunk.writeUInt32LE(withJunk.length - 8, 4);

  const parsed = parseWavPcm16(new Uint8Array(withJunk));
  assert.ok(parsed, 'should parse WAV containing JUNK chunk');
  assert.equal(parsed.sampleRate, 24000);
  assert.equal(parsed.samples.length, pcm.length);
  assert.equal(parsed.samples[10], pcm[10]);
});

test('detectBpmFromPcm16 accurately detects 120 BPM and 132 BPM pulse trains and documents fallback method', () => {
  assert.match(BEAT_DETECTOR_METHOD_LABEL, /fallback/i);
  assert.match(BEAT_DETECTOR_METHOD_LABEL, /librosa/i);

  const pcm120 = makePulseTrainPcm16(120);
  const res120 = detectBpmFromPcm16(pcm120, 22050);
  assert.equal(res120.detected, true);
  assert.ok(res120.bpm !== null && Math.abs(res120.bpm - 120) <= 2, `expected ~120 BPM, got ${res120.bpm}`);
  assert.ok(Array.isArray(res120.beatTimestampsSec) && res120.beatTimestampsSec.length >= 16);
  assert.equal(res120.detectorMethod, BEAT_DETECTOR_METHOD_LABEL);

  const timestamps = detectBeatTimestampsFromPcm16(pcm120, 22050, 120);
  assert.ok(timestamps.length >= 16);

  const pcm132 = makePulseTrainPcm16(132);
  const res132 = detectBpmFromPcm16(pcm132, 22050);
  assert.equal(res132.detected, true);
  assert.ok(res132.bpm !== null && Math.abs(res132.bpm - 132) <= 2, `expected ~132 BPM, got ${res132.bpm}`);
});

test('detectBpmFromPcm16 honestly reports not detected on flat silence or steady sine drone', () => {
  const silence = new Int16Array(22050 * 8);
  const resSilence = detectBpmFromPcm16(silence, 22050);
  assert.equal(resSilence.detected, false);
  assert.equal(resSilence.bpm, null);

  // Constant unmodulated sine wave has zero percussive transients
  const drone = new Int16Array(22050 * 8);
  for (let i = 0; i < drone.length; i++) {
    drone[i] = Math.round(Math.sin((2 * Math.PI * 110 * i) / 22050) * 8000);
  }
  const resDrone = detectBpmFromPcm16(drone, 22050);
  assert.equal(resDrone.detected, false);
  assert.equal(resDrone.bpm, null);
});

test('alignScenesToBeatGrid snaps scene durations to exact musical bars, target pacing, and observed beats', () => {
  const scenes: ReelScene[] = [
    {
      sceneNumber: 1,
      durationSec: 5,
      visualSourceType: 'creator_original',
      visualDescription: 'Desk lamp',
      onScreenCaption: '12:30 am and still scrolling',
      voiceoverLine: '12:30 am and still scrolling.',
      soundCue: 'Track',
      safeZoneNote: 'Center',
    },
    {
      sceneNumber: 2,
      durationSec: 4,
      visualSourceType: 'creator_original',
      visualDescription: 'Phone glow',
      onScreenCaption: 'nothing left on the feed',
      voiceoverLine: 'nothing left on the feed.',
      soundCue: 'Track',
      safeZoneNote: 'Center',
    },
  ];

  // At 120 BPM, 1 beat = 0.5s, 4 beats = 2.0s -> 5s snaps to 4s or 6s (exact 4-beat multiple)
  const synced = alignScenesToBeatGrid(scenes, 120);
  assert.equal(synced.beatSynced, true);
  assert.equal(synced.scenes[0].beatSynced, true);
  assert.equal(synced.scenes[0].beatCount! % 4, 0);
  assert.equal(synced.scenes[1].durationSec, 4);
  assert.equal(synced.scenes[1].beatCount, 8);

  // Fast target pacing (2.2s/scene) without BPM applies target pacing cleanly
  const fastFallback = alignScenesToBeatGrid(scenes, null, { targetSceneSec: 2.2 });
  assert.equal(fastFallback.beatSynced, false);
  assert.equal(fastFallback.scenes[0].durationSec, 2.2);
  assert.equal(fastFallback.scenes[1].durationSec, 2.2);

  // Fine-snap to observed beat timestamps within +/-0.12s
  const snappedObserved = alignScenesToBeatGrid(scenes, 120, {
    targetSceneSec: 2.0,
    beatTimestampsSec: [0.0, 2.06, 4.02],
  });
  assert.equal(snappedObserved.beatSynced, true);
  assert.equal(snappedObserved.scenes[0].durationSec, 2.06);
});

test('isSafeOpenverseAudioUrl blocks SSRF local/private/non-https URLs and allows public HTTPS URLs', () => {
  assert.equal(isSafeOpenverseAudioUrl('https://cdn.freesound.org/previews/123/123456_lq.mp3'), true);
  assert.equal(isSafeOpenverseAudioUrl('http://cdn.freesound.org/previews/123/123456_lq.mp3'), false);
  assert.equal(isSafeOpenverseAudioUrl('https://127.0.0.1/secret.mp3'), false);
  assert.equal(isSafeOpenverseAudioUrl('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafeOpenverseAudioUrl('https://localhost/audio.wav'), false);
  assert.equal(isSafeOpenverseAudioUrl('https://192.168.1.5/audio.mp3'), false);
  assert.equal(isSafeOpenverseAudioUrl('file:///etc/passwd'), false);
});
