import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import {
  analyzeBgmFile,
  analyzeBgmPcm16,
  bgmAudioMoodFit,
  BGM_ANALYSIS_SAMPLE_RATE,
  type BgmAudioAnalysis,
} from './bgmAnalysis';
import { alignToBeat, buildBgmFilterGraph } from './bgmArranger';
import { encodeWavPcm16 } from '../src/lib/audioProcessing';

let hasFfmpeg = true;
try {
  execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
} catch {
  hasFfmpeg = false;
}

/** Synthetic click track at a known BPM (decaying 180 Hz bursts on each beat). */
function clickTrack(bpm: number, seconds = 14, amplitude = 0.85): Int16Array {
  const sr = BGM_ANALYSIS_SAMPLE_RATE;
  const samples = new Int16Array(Math.round(seconds * sr));
  const beatSec = 60 / bpm;
  for (let beat = 0; beat * beatSec < seconds; beat++) {
    const start = Math.round(beat * beatSec * sr);
    const burst = Math.round(0.09 * sr);
    for (let i = 0; i < burst && start + i < samples.length; i++) {
      const decay = Math.exp(-i / (0.02 * sr));
      const v = amplitude * decay * Math.sin((2 * Math.PI * 180 * i) / sr);
      samples[start + i] = Math.max(-32767, Math.min(32767, Math.round(v * 32767)));
    }
  }
  return samples;
}

function steadyTone(seconds = 10, amplitude = 0.3): Int16Array {
  const sr = BGM_ANALYSIS_SAMPLE_RATE;
  const samples = new Int16Array(Math.round(seconds * sr));
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.round(amplitude * 32767 * Math.sin((2 * Math.PI * 220 * i) / sr));
  }
  return samples;
}

describe('analyzeBgmPcm16 (synthetic click tracks, known BPM)', () => {
  it('detects 120 BPM within tolerance, with beat timestamps', () => {
    const a = analyzeBgmPcm16(clickTrack(120));
    assert.ok(a.bpm !== null, `expected BPM, note: ${a.note}`);
    assert.ok(Math.abs((a.bpm as number) - 120) <= 4, `bpm ${a.bpm}`);
    assert.ok(a.beatTimestampsSec.length >= 10);
    assert.ok(a.onsetDensityPerSec > 1);
    assert.ok(a.energy01 > 0 && a.energy01 <= 1);
  });

  it('detects 90 BPM within tolerance', () => {
    const a = analyzeBgmPcm16(clickTrack(90));
    assert.ok(a.bpm !== null, `expected BPM, note: ${a.note}`);
    assert.ok(Math.abs((a.bpm as number) - 90) <= 4, `bpm ${a.bpm}`);
  });

  it('steady ambient tone: bpm honestly null, never invented', () => {
    const a = analyzeBgmPcm16(steadyTone());
    assert.equal(a.bpm, null);
    assert.deepEqual(a.beatTimestampsSec, []);
    assert.ok(a.rmsDb !== null);
  });

  it('silence: null bpm, null RMS, zero energy', () => {
    const a = analyzeBgmPcm16(new Int16Array(BGM_ANALYSIS_SAMPLE_RATE * 6));
    assert.equal(a.bpm, null);
    assert.equal(a.rmsDb, null);
    assert.equal(a.energy01, 0);
  });

  it('louder track measures higher energy', () => {
    const loud = analyzeBgmPcm16(clickTrack(120, 10, 0.9));
    const quiet = analyzeBgmPcm16(clickTrack(120, 10, 0.08));
    assert.ok(loud.energy01 > quiet.energy01);
    assert.ok((loud.rmsDb as number) > (quiet.rmsDb as number));
  });
});

describe('bgmAudioMoodFit', () => {
  const base: BgmAudioAnalysis = {
    bpm: 120, bpmConfidence: 0.9, beatIntervalSec: 0.5,
    beatTimestampsSec: [0, 0.5, 1], rmsDb: -12, crestDb: 10,
    energy01: 0.8, onsetDensityPerSec: 2, brightnessZcr: 0.05,
    analyzedSec: 14, method: 'test', note: '',
  };

  it('120 BPM energetic track fits punchy, mismatches calm', () => {
    assert.ok(bgmAudioMoodFit(base, { mood: 'punchy' }).score > 2);
    assert.ok(bgmAudioMoodFit(base, { mood: 'calm' }).score < 0);
  });

  it('half-time reading credited (70 BPM read fits punchy as 140)', () => {
    const fit = bgmAudioMoodFit({ ...base, bpm: 70 }, { mood: 'punchy' });
    assert.ok(fit.reasons.some((r) => r.includes('half/double-time')));
    assert.ok(fit.score > 0);
  });

  it('no detected tempo is neutral and disclosed, energy still scored', () => {
    const fit = bgmAudioMoodFit({ ...base, bpm: null, energy01: 0.3 }, { mood: 'calm' });
    assert.ok(fit.reasons.some((r) => r.includes('no tempo detected')));
    assert.ok(fit.score >= 0);
  });
});

describe('alignToBeat + arranger drop snapping', () => {
  const beats = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4];

  it('snaps drop forward to the next beat within one interval', () => {
    const r = alignToBeat(2.2, beats, { bpm: 120 });
    assert.equal(r.sec, 2.5);
    assert.equal(r.snapped, true);
  });

  it('already on a beat: no snap claimed', () => {
    const r = alignToBeat(2.5, beats, { bpm: 120 });
    assert.equal(r.sec, 2.5);
    assert.equal(r.snapped, false);
  });

  it('no beats: target unchanged', () => {
    assert.deepEqual(alignToBeat(2.2, []), { sec: 2.2, snapped: false });
    assert.deepEqual(alignToBeat(2.2, undefined), { sec: 2.2, snapped: false });
  });

  it('tonal_buildup graph drops on the beat and discloses it', () => {
    const graph = buildBgmFilterGraph({
      intro: 'tonal_buildup',
      reelDurationSec: 12,
      dropSec: 2.2,
      beatTimestampsSec: beats,
      bpm: 120,
    });
    assert.equal(graph.dropSec, 2.5);
    assert.equal(graph.beatAlignedDrop, true);
    assert.match(graph.description, /snapped to measured beat/);
    assert.match(graph.filterComplex, /atrim=start=2\.5/);
  });

  it('without beats the planned drop is unchanged', () => {
    const graph = buildBgmFilterGraph({
      intro: 'tonal_buildup', reelDurationSec: 12, dropSec: 2.2,
    });
    assert.equal(graph.dropSec, 2.2);
    assert.equal(graph.beatAlignedDrop, false);
  });
});

describe('analyzeBgmFile (ffmpeg decode)', { skip: !hasFfmpeg && 'ffmpeg not available' }, () => {
  it('decodes a synthetic 120 BPM WAV and detects tempo', async () => {
    // Batch 86: analyzeBgmFile confines to staged creator
    // storage, so the fixture stages under data/test-staging.
    const base = path.join(process.cwd(), 'data', 'test-staging');
    fs.mkdirSync(base, { recursive: true });
    const dir = fs.mkdtempSync(path.join(base, 'bgm-analysis-'));
    const file = path.join(dir, 'click120.wav');
    fs.writeFileSync(file, encodeWavPcm16(clickTrack(120), BGM_ANALYSIS_SAMPLE_RATE, 1));
    const a = await analyzeBgmFile({ filePath: file });
    assert.ok(a.bpm !== null, a.note);
    assert.ok(Math.abs((a.bpm as number) - 120) <= 4, `bpm ${a.bpm}`);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
