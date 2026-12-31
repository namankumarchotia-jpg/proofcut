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

import { describe, it } from 'node:test';
import { applyVoiceTempoToWavBase64, auditMeasuredVoicePace, planVoiceTempo } from './voiceChain';
import { normalizeWavBase64 } from '../src/lib/audioProcessing';

/** Synthetic 16-bit PCM WAV (sine tone) — test media only. */
function syntheticWavBase64(seconds: number, rate = 24000): string {
  const frames = Math.round(seconds * rate);
  const buf = Buffer.alloc(44 + frames * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + frames * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    buf.writeInt16LE(Math.round(12000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2);
  }
  return buf.toString('base64');
}

describe('planVoiceTempo (rapid-list cadence correction)', () => {
  it('no target: audio untouched (ordinary runs unchanged)', () => {
    const plan = planVoiceTempo({ durationSec: 19.1 });
    assert.equal(plan.tempo, 1);
    assert.equal(plan.applied, false);
  });

  it('within 3% of target: untouched', () => {
    const plan = planVoiceTempo({ durationSec: 10.7, targetDurationSec: 10.5, maxTempo: 1.18 });
    assert.equal(plan.applied, false);
    assert.equal(plan.tempo, 1);
  });

  it('moderately long voice reaches the target under the cap', () => {
    const plan = planVoiceTempo({ durationSec: 11.55, targetDurationSec: 10.5, maxTempo: 1.18 });
    assert.equal(plan.applied, true);
    assert.equal(plan.capped, false);
    assert.ok(Math.abs(plan.tempo - 1.1) < 0.001, `tempo ${plan.tempo}`);
    assert.ok(Math.abs(plan.expectedDurationSec - 10.5) < 0.05);
  });

  it('live-test pace with the new word budget: capped, disclosed, inside pacing band', () => {
    // 28 budgeted words at the live calm pace (36 words / 19.1s) ≈ 14.8s
    // raw vs 10.5s target. Cap ×1.18 → ~12.5s = 1.79s/point, inside the
    // pacing acceptance band (≤1.875s) without rushing speech further.
    const rawSec = 28 / (36 / 19.1);
    const plan = planVoiceTempo({ durationSec: rawSec, targetDurationSec: 10.5, maxTempo: 1.18 });
    assert.equal(plan.applied, true);
    assert.equal(plan.capped, true);
    assert.equal(plan.tempo, 1.18);
    assert.ok(plan.expectedDurationSec / 7 <= 1.875, `avg ${plan.expectedDurationSec / 7}`);
    assert.match(plan.note, /not rushed further/);
  });

  it('tempo cap is clamped even if a caller asks for more', () => {
    const plan = planVoiceTempo({ durationSec: 30, targetDurationSec: 10, maxTempo: 3 });
    assert.ok(plan.tempo <= 1.25, `tempo ${plan.tempo}`);
  });
});

describe('applyVoiceTempoToWavBase64', () => {
  it('shortens a synthetic WAV by the tempo factor', { skip: ffmpegSkip }, () => {
    const sped = applyVoiceTempoToWavBase64(syntheticWavBase64(2), 1.18);
    const report = normalizeWavBase64(sped, { targetRmsDb: -19, peakCeilingDb: -1.5 }).report;
    // 2s / 1.18 ≈ 1.69s (report rounds to 0.1s).
    assert.ok(Math.abs(report.durationSec - 1.7) <= 0.1, `duration ${report.durationSec}`);
  });

  it('tempo 1 is a no-op', () => {
    const wav = syntheticWavBase64(1);
    assert.equal(applyVoiceTempoToWavBase64(wav, 1), wav);
  });
});

describe('auditMeasuredVoicePace (19 Dec: voice scored deaf, pace unchecked)', () => {
  const words = (n: number) => Array.from({ length: n }, () => 'money').join(' ');
  it('in band / rushed / dragging by measured duration', () => {
    assert.equal(auditMeasuredVoicePace({ text: words(30), durationSec: 12 }).verdict, 'in_band'); // 150wpm
    const rushed = auditMeasuredVoicePace({ text: words(40), durationSec: 10 });
    assert.equal(rushed.verdict, 'rushed'); assert.equal(rushed.wordsPerMinute, 240);
    assert.match(rushed.note, /not re-rendered or squeezed/);
    assert.equal(auditMeasuredVoicePace({ text: words(20), durationSec: 15 }).verdict, 'dragging'); // 80wpm
  });
  it('corrupt input is unmeasured, never invented', () => {
    for (const bad of [{ text: '', durationSec: 10 }, { text: words(5), durationSec: NaN },
      { text: null, durationSec: 10 }, { text: words(5), durationSec: 0 }]) {
      const a = auditMeasuredVoicePace(bad as never);
      assert.equal(a.verdict, 'unmeasured'); assert.equal(a.wordsPerMinute, null);
    }
  });
  it('punctuation-only tokens do not inflate word count', () => {
    assert.equal(auditMeasuredVoicePace({ text: 'one … two — three.', durationSec: 1.2 }).words, 3);
  });
});
