import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  parseRenderProbeJson,
  planSeamlessLoop,
  renderRunToServerMp4,
  resolveCaptionBacking,
  resolveLocalMediaFile,
  serverRenderTimeoutMs,
} from './serverRender';
import { createDefaultBrandKit } from '../src/lib/desktopFeatures';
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
  it('resolves stock visuals under the media/ prefix (live-test regression)', () => {
    const creatorId = `synthetic-media-prefix-${process.pid}`;
    const dir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'media');
    fs.mkdirSync(dir, { recursive: true });
    try {
      fs.writeFileSync(path.join(dir, 'mat-stock-1.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
      fs.writeFileSync(path.join(dir, 'mat-stock-2.mp4'), Buffer.from([0, 0, 0, 24]));
      const img = resolveLocalMediaFile(creatorId, `/api/creators/${creatorId}/media/mat-stock-1.jpg`, dir, 0);
      assert.ok(img && img.isVideo === false && img.filePath.endsWith('mat-stock-1.jpg'));
      const vid = resolveLocalMediaFile(creatorId, `/api/creators/${creatorId}/media/mat-stock-2.mp4`, dir, 1);
      assert.ok(vid && vid.isVideo === true && vid.filePath.endsWith('mat-stock-2.mp4'));
      assert.equal(resolveLocalMediaFile(creatorId, `/api/creators/${creatorId}/media/../workspace.json`, dir, 2), null);
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
    }
  });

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

  it('ASS is authored at 1080x1920 with caption events and no credit event', () => {
    const run = {
      title: 'Synthetic',
      scenes: [{
        sceneNumber: 1, durationSec: 2, onScreenCaption: 'synthetic caption',
        voiceoverLine: 'Synthetic voice line.', captionAnimation: 'word_stagger',
      }],
    } as never;
    const ass = buildAssSubtitleForRun({
      run, totalDurationSec: 2,
    });
    assert.match(ass, /PlayResX: 1080/);
    assert.match(ass, /PlayResY: 1920/);
    assert.doesNotMatch(ass, /Style: Credit/);
    assert.match(ass, /synthetic/);
  });
});

describe('server render MP4 (synthetic media only)', () => {
  it('renders 1080x1920 H.264 MP4 with loudnorm audio and probe QA', { timeout: 120_000 }, async () => {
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
    } as never;
    const workspace = { id: creatorId, materials: [] } as never;
    try {
      const rendered = await renderRunToServerMp4({ workspace, run });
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

  it('renders loop blend back to opening frame without extending duration', { timeout: 120_000 }, async () => {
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
      const rendered = await renderRunToServerMp4({ workspace, run });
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
  it('renders 1.4s scenes at 1.4s, not floored to 1.8s', { timeout: 120_000 }, async () => {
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
      const rendered = await renderRunToServerMp4({ workspace, run });
      assert.equal(rendered.totalDurationSec, 7);
      assert.ok(rendered.qa.durationSec != null && Math.abs(rendered.qa.durationSec - 7) <= 0.75,
        `fast render duration ${rendered.qa.durationSec} (1.8s floor would give 9s)`);
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
    }
  });
});

describe('square + landscape export reflow (synthetic media only)', () => {
  it('renders 1080x1080 and 1920x1080 with measured voice loudness, null music', { timeout: 180_000 }, async () => {
    const creatorId = `synthetic-reflow-test-${process.pid}`;
    const run = {
      id: 'synthetic-reflow-run',
      title: 'Synthetic reflow test',
      scenes: [{
        sceneNumber: 1, durationSec: 2, visualSourceType: 'text_card',
        visualDescription: 'synthetic text card',
        onScreenCaption: 'a longer synthetic caption that must wrap inside the safe zone',
        voiceoverLine: 'Synthetic voice line for loudness measurement.',
        soundCue: 'none', safeZoneNote: 'center',
        transitionIn: 'crossfade', captionAnimation: 'word_stagger',
      }],
      audioWavBase64: syntheticWavBase64(2),
    } as never;
    const workspace = { id: creatorId, materials: [] } as never;
    try {
      for (const [width, height] of [[1080, 1080], [1920, 1080]] as const) {
        const rendered = await renderRunToServerMp4({ workspace, run, width, height });
        assert.equal(rendered.width, width);
        assert.equal(rendered.height, height);
        assert.equal(rendered.qa.videoCodec, 'h264');
        assert.equal(rendered.qa.hasAudio, true);
        assert.ok(rendered.qa.measuredLufs != null, 'mix LUFS measured');
        assert.ok(rendered.sourceLoudness.voice.measurement, 'voice source measured pre-mix');
        assert.equal(rendered.sourceLoudness.music.measurement, null, 'no music: honest null');
        console.log(
          `synthetic reflow QA: ${rendered.width}x${rendered.height} ${rendered.qa.durationSec}s ` +
          `mix ${rendered.qa.measuredLufs} LUFS, voice source ${rendered.sourceLoudness.voice.measurement?.integratedLufs} LUFS, ` +
          `music null (synthetic media)`,
        );
      }
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
    }
  });
});

describe('caption backing resolution (live-test defect: floating band)', () => {
  const brandKit = createDefaultBrandKit();
  const scenes = [{ voiceoverLine: 'Banks pay almost nothing' }] as never;
  const rapidRun = { rapidList: {}, scenes, karaokeStyle: 'quiet_11pm' } as never;
  const standardRun = { scenes, karaokeStyle: 'quiet_11pm' } as never;

  it('rapid list + spoken subtitle: band behind the 88% subtitle', () => {
    const backing = resolveCaptionBacking({
      run: rapidRun, brandKit, renderW: 1080, renderH: 1920,
    });
    assert.ok(backing);
    assert.ok(backing.yFrac > 0.8, `yFrac ${backing.yFrac} (old floating band was 0.395)`);
    assert.ok(backing.yFrac < 0.88 && 0.88 < backing.yFrac + backing.hFrac);
  });

  it('rapid list + style without spoken subtitle: no band drawn', () => {
    const backing = resolveCaptionBacking({
      run: rapidRun, karaokeStyle: 'bold_pop', brandKit, renderW: 1080, renderH: 1920,
    });
    assert.equal(backing, null);
  });

  it('standard run keeps the mid-frame headline band', () => {
    const backing = resolveCaptionBacking({
      run: standardRun, brandKit, renderW: 1080, renderH: 1920,
    });
    assert.deepEqual(backing, { xFrac: 0.04, yFrac: 0.395, wFrac: 0.82, hFrac: 0.17 });
  });
});
