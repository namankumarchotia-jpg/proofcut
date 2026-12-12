import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyVoiceTempoToWavBase64, planVoiceTempo } from './voiceChain';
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
  it('shortens a synthetic WAV by the tempo factor', () => {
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
