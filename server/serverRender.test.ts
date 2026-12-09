import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  deriveRenderCreditOverlay,
  parseRenderProbeJson,
  planSeamlessLoop,
  renderRunToServerMp4,
  serverRenderTimeoutMs,
} from './serverRender';
import { buildAssSubtitleForRun } from '../src/lib/assBuilder';

/** Synthetic 16-bit PCM WAV (sine tone) — test media only, no real voice. */
function syntheticWavBase64(seconds: number, freq = 440): string {
  const rate = 48000;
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
    buf.writeInt16LE(Math.round(12000 * Math.sin((2 * Math.PI * freq * i) / rate)), 44 + i * 2);
  }
  return buf.toString('base64');
}

describe('server render helpers (pure)', () => {
  it('timeout scales with duration and is capped', () => {
    assert.ok(serverRenderTimeoutMs(30) > serverRenderTimeoutMs(10));
    assert.ok(serverRenderTimeoutMs(30) > 45_000, 'old fixed 45s cap is gone');
    assert.equal(serverRenderTimeoutMs(10_000), 600_000);
  });

  it('parses ffprobe JSON into QA fields', () => {
    const probe = parseRenderProbeJson(
      JSON.stringify({
        streams: [
          { codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920 },
          { codec_type: 'audio', codec_name: 'aac' },
        ],
        format: { duration: '24.02' },
      })
    );
    assert.deepEqual(probe, {
      width: 1080, height: 1920, durationSec: 24.02,
      videoCodec: 'h264', audioCodec: 'aac', hasAudio: true,
    });
  });

  it('derives credit overlay from provenance, null when nothing to credit', () => {
    const run = {
      musicTrack: { creatorCredit: 'Synthetic Music Credit' },
      scenes: [{ visualAssetId: 'a1' }, {}],
    } as never;
    const ws = { materials: [{ id: 'a1', creatorCredit: 'Synthetic Visual Credit' }] } as never;
    assert.equal(
      deriveRenderCreditOverlay(run, ws),
      'Credit: Synthetic Music Credit; Synthetic Visual Credit'
    );
    assert.equal(deriveRenderCreditOverlay({ scenes: [] } as never, { materials: [] } as never), null);
  });

  it('ASS is authored at 1080x1920 with a small-font credit event', () => {
    const run = {
      title: 'Synthetic',
      scenes: [{
        sceneNumber: 1, durationSec: 2, onScreenCaption: 'synthetic caption',
        voiceoverLine: 'Synthetic voice line.', captionAnimation: 'word_stagger',
      }],
    } as never;
    const ass = buildAssSubtitleForRun({
      run, creditOverlayText: 'Credit: Synthetic Test', totalDurationSec: 2,
    });
    assert.match(ass, /PlayResX: 1080/);
    assert.match(ass, /PlayResY: 1920/);
    assert.match(ass, /Style: Credit,.*30,/);
    assert.match(ass, /Credit,,0,0,0,,Credit: Synthetic Test/);
  });
});

describe('server render MP4 (synthetic media only)', () => {
  it('renders 1080x1920 H.264 MP4 with loudnorm audio and probe QA', { timeout: 120_000 }, () => {
    const creatorId = `synthetic-render-test-${process.pid}`;
    const scene = (n: number, caption: string) => ({
      sceneNumber: n,
      durationSec: 2,
      visualSourceType: 'text_card',
      visualDescription: 'synthetic text card',
      onScreenCaption: caption,
      voiceoverLine: 'Synthetic voice line for loudness measurement.',
      soundCue: 'none',
      safeZoneNote: 'center',
      transitionIn: 'crossfade',
      captionAnimation: 'word_stagger',
    });
    const run = {
      id: 'synthetic-run',
      title: 'Synthetic render test',
      scenes: [scene(1, 'synthetic hook caption'), scene(2, 'synthetic second caption')],
      audioWavBase64: syntheticWavBase64(4),
      musicTrack: { creatorCredit: 'Synthetic Test Credit' },
    } as never;
    const workspace = { id: creatorId, materials: [] } as never;
    try {
      const rendered = renderRunToServerMp4({ workspace, run });
      assert.equal(rendered.format, 'mp4');
      assert.ok(rendered.filename.endsWith('.mp4'), rendered.filename);
      assert.equal(rendered.width, 1080);
      assert.equal(rendered.height, 1920);
      assert.equal(rendered.qa.videoCodec, 'h264');
      assert.equal(rendered.qa.audioCodec, 'aac');
      assert.equal(rendered.qa.hasAudio, true);
      assert.ok(
        rendered.qa.durationSec != null && Math.abs(rendered.qa.durationSec - 4) <= 0.75,
        `duration ${rendered.qa.durationSec}`
      );
      // Synthetic sine voice, loudnormed: measured LUFS near -14 target.
      assert.ok(rendered.qa.measuredLufs != null, 'LUFS measured, not invented');
      assert.ok(
        Math.abs((rendered.qa.measuredLufs as number) - -14) <= 2.5,
        `synthetic measured LUFS ${rendered.qa.measuredLufs}`
      );
      assert.equal(rendered.creditOverlayText, 'Credit: Synthetic Test Credit');
      assert.ok(rendered.sizeBytes > 0);
      console.log(
        `synthetic render QA: ${rendered.width}x${rendered.height} ${rendered.qa.videoCodec}/${rendered.qa.audioCodec} ` +
        `${rendered.qa.durationSec}s measured ${rendered.qa.measuredLufs} LUFS / ${rendered.qa.measuredTruePeakDb} dBTP ` +
        `${rendered.sizeBytes} bytes (synthetic media)`
      );
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), {
        recursive: true, force: true,
      });
    }
  });
});

describe('seamless loop rendering (synthetic media only)', () => {
  it('plans blend inside total duration only when loop is requested', () => {
    assert.deepEqual(planSeamlessLoop({ loopStrategy: 'seamless_loop' } as never, 10, 4),
      { enabled: true, blendSec: 0.4, offsetSec: 9.6 });
    assert.equal(planSeamlessLoop({ loopStrategy: 'clean_payoff_end' } as never, 10, 4).enabled, false);
    assert.equal(planSeamlessLoop({ loopStrategy: 'seamless_loop' } as never, 10, 1).enabled, false);
  });

  it('renders loop blend back to opening frame without extending duration', { timeout: 120_000 }, () => {
    const creatorId = `synthetic-loop-test-${process.pid}`;
    const scene = (n: number, caption: string) => ({
      sceneNumber: n, durationSec: 2, visualSourceType: 'text_card',
      visualDescription: 'synthetic text card', onScreenCaption: caption,
      voiceoverLine: 'Synthetic voice line.', soundCue: 'none', safeZoneNote: 'center',
      transitionIn: 'crossfade', captionAnimation: 'word_stagger',
    });
    const run = {
      id: 'synthetic-loop-run', title: 'Synthetic loop test', loopStrategy: 'seamless_loop',
      scenes: [scene(1, 'synthetic hook caption'), scene(2, 'synthetic payoff caption')],
      audioWavBase64: syntheticWavBase64(4),
    } as never;
    const workspace = { id: creatorId, materials: [] } as never;
    try {
      const rendered = renderRunToServerMp4({ workspace, run });
      assert.equal(rendered.loopBlendSec, 0.4);
      assert.equal(rendered.editPlanExecution.loopBlendSec, 0.4);
      assert.ok(rendered.qa.durationSec != null && Math.abs(rendered.qa.durationSec - 4) <= 0.75,
        `loop render duration ${rendered.qa.durationSec}`);
      assert.equal(rendered.qa.videoCodec, 'h264');
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
    }
  });
});

describe('fast learned pacing survives render (synthetic media only)', () => {
  it('renders 1.4s scenes at 1.4s, not floored to 1.8s', { timeout: 120_000 }, () => {
    const creatorId = `synthetic-fast-test-${process.pid}`;
    const scene = (n: number) => ({
      sceneNumber: n, durationSec: 1.4, visualSourceType: 'text_card',
      visualDescription: 'synthetic text card', onScreenCaption: `fast caption ${n}`,
      voiceoverLine: 'Synthetic voice line.', soundCue: 'none', safeZoneNote: 'center',
      transitionIn: 'crossfade', captionAnimation: 'word_stagger',
    });
    const run = {
      id: 'synthetic-fast-run', title: 'Synthetic fast pacing test',
      scenes: [scene(1), scene(2), scene(3), scene(4), scene(5)],
      audioWavBase64: syntheticWavBase64(7),
    } as never;
    const workspace = { id: creatorId, materials: [] } as never;
    try {
      const rendered = renderRunToServerMp4({ workspace, run });
      assert.equal(rendered.totalDurationSec, 7);
      assert.ok(rendered.qa.durationSec != null && Math.abs(rendered.qa.durationSec - 7) <= 0.75,
        `fast render duration ${rendered.qa.durationSec} (1.8s floor would give 9s)`);
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
    }
  });
});
