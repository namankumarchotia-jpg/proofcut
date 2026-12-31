import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildMasterAudioChain,
  buildMotionCropForVideo,
  buildUnifiedPunchFilter,
  buildZoompanFilterForImage,
  parseRenderProbeJson,
  planLoudnessCorrection,
  planScenePunches,
  planSeamlessLoop,
  renderRunToServerMp4,
  captionBackingAlpha,
  resolveCaptionBacking,
  resolveLocalMediaFile,
  serverRenderTimeoutMs,
} from './serverRender';
import {
  buildRapidListRecord,
  rapidListPointsFromScenes,
  RAPID_LIST_DEFAULT_CONFIG,
} from '../src/lib/rapidListFormat';
import { createDefaultBrandKit } from '../src/lib/desktopFeatures';
import { buildAssSubtitleForRun } from '../src/lib/assBuilder';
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

import os from 'node:os';
import { measureLoudnessWithFfmpeg } from './loudnessMeasure';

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
      // Batch 18A: unstamped file reports null, never a match.
      stampedPlanFingerprint: null,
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
  it('renders 1080x1920 H.264 MP4 with loudnorm audio and probe QA', { skip: ffmpegSkip, timeout: 120_000 }, async () => {
    const creatorId = `synthetic-render-test-${process.pid}`;
    const scene = (n: number, caption: string) => ({
      sceneNumber: n,
      durationSec: 2,
      visualSourceType: 'text_card',
      visualDescription: 'synthetic text card',
      onScreenCaption: caption,
      voiceoverLine: 'Synthetic voice line.',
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
      // Batch 18A: artefact carries the plan fingerprint stamp and
      // probe QA verifies it against the rendered plan.
      assert.match(rendered.planFingerprint, /^rpf-[0-9a-f]{32}$/);
      assert.equal(rendered.qa.stampedPlanFingerprint, rendered.planFingerprint);
      assert.equal(rendered.qa.planStampVerified, true);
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

  it('renders loop blend back to opening frame without extending duration', { skip: ffmpegSkip, timeout: 120_000 }, async () => {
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
  it('renders 1.4s scenes at 1.4s, not floored to 1.8s', { skip: ffmpegSkip, timeout: 120_000 }, async () => {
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
  it('renders 1080x1080 and 1920x1080 with measured voice loudness, null music', { skip: ffmpegSkip, timeout: 180_000 }, async () => {
    const creatorId = `synthetic-reflow-test-${process.pid}`;
    const run = {
      id: 'synthetic-reflow-run',
      title: 'Synthetic reflow test',
      scenes: [{
        sceneNumber: 1, durationSec: 4, visualSourceType: 'text_card',
        visualDescription: 'synthetic text card',
        onScreenCaption: 'a longer synthetic caption that must wrap inside the safe zone',
        voiceoverLine: 'Synthetic voice line.',
        soundCue: 'none', safeZoneNote: 'center',
        transitionIn: 'crossfade', captionAnimation: 'word_stagger',
      }],
      audioWavBase64: syntheticWavBase64(4),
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

  it('rapid list + spoken subtitle: band behind the subtitle zone', () => {
    const backing = resolveCaptionBacking({
      run: rapidRun, brandKit, renderW: 1080, renderH: 1920,
    });
    assert.ok(backing);
    // Batch 19: band sized to the spoken text, centred on subtitle
    // centre 1194 and wholly inside subtitle zone 1140..1248 (safe
    // bottom edge); a 1-line caption does not fill the whole zone.
    assert.ok(backing.yFrac * 1920 >= 1140, `band top ${backing.yFrac * 1920}`);
    assert.ok((backing.yFrac + backing.hFrac) * 1920 <= 1248);
    assert.ok(Math.abs((backing.yFrac + backing.hFrac / 2) * 1920 - 1194) < 1);
    assert.ok(backing.xFrac * 1080 >= 120 && (backing.xFrac + backing.wFrac) * 1080 <= 888);
  });

  it('rapid list + style without spoken subtitle: no band drawn', () => {
    const backing = resolveCaptionBacking({
      run: rapidRun, karaokeStyle: 'bold_pop', brandKit, renderW: 1080, renderH: 1920,
    });
    assert.equal(backing, null);
  });

  it('standard run keeps the headline band inside the safe column', () => {
    const backing = resolveCaptionBacking({
      run: standardRun, brandKit, renderW: 1080, renderH: 1920,
    });
    // Batch 19: band spans the safe text column around caption
    // centre 1020 (was x 0.04 w 0.82, outside the safe insets).
    assert.deepEqual(backing, {
      xFrac: 120 / 1080, yFrac: (1020 - 128) / 1920,
      wFrac: 768 / 1080, hFrac: 256 / 1920,
    });
  });
});

describe('batch 3 preset seams (synthetic media only)', () => {
  it('renders inkblot on matched-noun crossfade + flash pop at payoff', { skip: ffmpegSkip, timeout: 180_000 }, async () => {
    const creatorId = `synthetic-preset-test-${process.pid}`;
    const scene = (n: number, nouns: string[]) => ({
      sceneNumber: n, durationSec: 1.6, visualSourceType: 'text_card',
      visualDescription: 'synthetic text card', onScreenCaption: `preset caption ${n}`,
      voiceoverLine: 'Synthetic voice line.', soundCue: 'none', safeZoneNote: 'center',
      transitionIn: 'crossfade', captionAnimation: 'word_stagger', concreteNouns: nouns,
    });
    const run = {
      id: 'synthetic-preset-run', title: 'Synthetic preset seam test',
      scenes: [scene(1, ['phone']), scene(2, ['phone', 'desk']), scene(3, ['window'])],
      audioWavBase64: syntheticWavBase64(5),
    } as never;
    const workspace = { id: creatorId, materials: [] } as never;
    try {
      const rendered = await renderRunToServerMp4({ workspace, run, width: 540, height: 960 });
      assert.ok(rendered.presetsUsed.includes('inkblot_match_cut@scene2'), rendered.presetsUsed.join(','));
      assert.ok(rendered.presetsUsed.includes('flash_pop@payoff'), rendered.presetsUsed.join(','));
      assert.ok(rendered.qa.durationSec != null && Math.abs(rendered.qa.durationSec - 4.8) <= 0.75,
        `preset render duration ${rendered.qa.durationSec}`);
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
    }
  });
});

describe('true-peak master chain (batch 5 human-take defect)', () => {
  it('chain is loudnorm TP=-1.5 + 48k limiter with auto-level OFF (batch 6: oversampled limiter overshot)', () => {
    const chain = buildMasterAudioChain();
    // Batch 8: single-pass fallback aims at band centre -15, not -14 edge.
    assert.match(chain, /loudnorm=I=-15:TP=-1\.5/);
    assert.match(chain, /aresample=48000,alimiter=limit=0\.75:[^,]*level=false/); // batch 6: 192k limiter overshot on quiet human take
    assert.match(chain, /alimiter=[^,]*level=false$/);
  });

  it('hot human-take-style mix renders at <= -1 dBTP and -14..-16 LUFS after AAC', { skip: ffmpegSkip, timeout: 120_000 }, () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-tp-'));
    try {
      // Real recorded take when present (the batch-4 +2.3 dBTP path);
      // otherwise a hot synthetic voice. Either way the voice is driven
      // to a -1.5 dBFS sample ceiling like voiceTakeImport normalisation,
      // mixed with music, mastered, and AAC-encoded like the render.
      const takePath = path.resolve(os.homedir(), 'workspace/user/files/Recording__5.m4a');
      const voicePath = path.join(tmp, 'voice.wav');
      if (fs.existsSync(takePath)) {
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', takePath, '-t', '12', '-ac', '1', '-ar', '24000',
          '-af', 'volume=24dB,alimiter=limit=0.84:level=false', voicePath], { timeout: 60_000 });
      } else {
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=180:duration=12',
          '-af', 'volume=16dB,alimiter=limit=0.84:level=false', voicePath], { timeout: 60_000 });
      }
      const outPath = path.join(tmp, 'mastered.m4a');
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', voicePath,
        '-f', 'lavfi', '-i', 'sine=frequency=220:duration=12',
        '-filter_complex',
        `[0:a]aresample=48000,volume=1.0[av];[1:a]aresample=48000,volume=0.4[am];` +
        `[av][am]amix=inputs=2:duration=longest:dropout_transition=1,apad,atrim=end=12,${buildMasterAudioChain()}[aout]`,
        '-map', '[aout]', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', outPath], { timeout: 60_000 });
      const loud = measureLoudnessWithFfmpeg(outPath, 'mastered mix');
      assert.ok(loud.measurement, loud.note);
      console.log(`master chain fixture: ${loud.measurement!.integratedLufs} LUFS / ${loud.measurement!.truePeakDb} dBTP`);
      assert.ok(
        loud.measurement!.truePeakDb <= -1,
        `true peak ${loud.measurement!.truePeakDb} dBTP exceeds -1 dBTP ceiling`
      );
      assert.ok(
        loud.measurement!.integratedLufs >= -16 && loud.measurement!.integratedLufs <= -14,
        `LUFS ${loud.measurement!.integratedLufs} outside -14..-16 band`
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('focal-biased crop (batch 5C)', () => {
  it('no focal point keeps the exact centre crop', async () => {
    const { focalCropFilter, buildZoompanFilterForImage, buildMotionCropForVideo } =
      await import('./serverRender');
    assert.equal(focalCropFilter(1080, 1920), 'crop=1080:1920');
    assert.equal(focalCropFilter(1080, 1920, null), 'crop=1080:1920');
    const img = buildZoompanFilterForImage({ preset: 'zoom_in_center', clipDurationSec: 3, punchInAtSec: null });
    assert.ok(img.includes('crop=1080:1920,setsar=1'));
    const vid = buildMotionCropForVideo({ preset: 'zoom_in_center', clipDurationSec: 3, punchInAtSec: null });
    assert.ok(vid.includes('crop=1080:1920,setsar=1'));
  });

  it('focal point biases crop offset and zoompan/motion centre', async () => {
    const { focalCropFilter, buildZoompanFilterForImage, buildMotionCropForVideo } =
      await import('./serverRender');
    const focal = { x: 0.15, y: 0.4 };
    const crop = focalCropFilter(1080, 1920, focal);
    assert.match(crop, /crop=1080:1920:x='min\(max\(iw\*0\.1500-1080\*0\.3333,0\),iw-1080\)'/);
    const img = buildZoompanFilterForImage({
      preset: 'zoom_in_center', clipDurationSec: 3, punchInAtSec: null, focalPoint: focal,
    });
    assert.ok(img.includes("x='(iw-iw/zoom)*(0.3333)'"), img);
    const vid = buildMotionCropForVideo({
      preset: 'zoom_in_center', clipDurationSec: 3, punchInAtSec: null, focalPoint: focal,
    });
    assert.ok(vid.includes('iw*0.1500'), vid);
  });

  it('synthetic frame proof: focal crop keeps the left subject centre crop loses', async () => {
    const { execFileSync } = await import('node:child_process');
    let ffmpegOk = true;
    try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ffmpegOk = false; }
    if (!ffmpegOk) return;
    const { focalCropFilter } = await import('./serverRender');
    // 1280x720 black frame, red subject box at far left (x 40..200).
    const source = 'color=c=black:s=1280x720,drawbox=x=40:y=260:w=160:h=200:color=red:t=fill';
    const countRed = (filter: string): number => {
      const raw = execFileSync('ffmpeg', [
        '-v', 'error', '-f', 'lavfi', '-i', source, '-frames:v', '1',
        '-vf', `scale=270:480:force_original_aspect_ratio=increase,${filter}`,
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
      ], { maxBuffer: 4 * 1024 * 1024 });
      let red = 0;
      for (let i = 0; i + 2 < raw.length; i += 3) {
        if (raw[i] > 180 && raw[i + 1] < 80 && raw[i + 2] < 80) red += 1;
      }
      return red;
    };
    const centreRed = countRed('crop=270:480');
    const focalRed = countRed(focalCropFilter(270, 480, { x: 0.09, y: 0.5 }));
    assert.equal(centreRed, 0, 'centre crop should lose the left subject');
    assert.ok(focalRed > 1000, `focal crop should keep the subject, red px=${focalRed}`);
  });
});


describe('caption band contrast (batch 6)', () => {
  it('backing alpha floors at readable contrast and honours the brand kit', async () => {
    const { captionBandContrastRatio, MIN_CAPTION_BACKING_ALPHA } = await import('../src/lib/captionRules');
    // Old behaviour capped alpha at 0.30 (~2.3:1 on bright stock).
    assert.equal(captionBackingAlpha(0.12), MIN_CAPTION_BACKING_ALPHA);
    assert.equal(captionBackingAlpha(0.3), MIN_CAPTION_BACKING_ALPHA);
    assert.equal(captionBackingAlpha(0.58), 0.58); // brand-kit default passes through
    assert.equal(captionBackingAlpha(0.85), 0.78); // cap keeps footage visible
    assert.equal(captionBackingAlpha(Number.NaN), MIN_CAPTION_BACKING_ALPHA);
    for (const scrim of [0.35, 0.58, 0.85]) {
      assert.ok(captionBandContrastRatio(captionBackingAlpha(scrim)) >= 4.5, `scrim ${scrim}`);
    }
  });
});

/** High-crest synthetic take: brief loud bursts + quiet body + pauses.
 * This crest shape is what makes loudnorm linear fall back to dynamic
 * and undershoot (live B7 -16.2 vs -15 centre). */
function crestWavBase64(seconds: number, bodyAmp: number, burstAmp: number): string {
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
    const t = i / rate;
    const ph = t % 2.4;
    const amp = ph < 0.12 ? burstAmp : ph < 1.6 ? bodyAmp : 0.001;
    const v = amp * (0.8 * Math.sin(2 * Math.PI * 160 * t) + 0.2 * Math.sin(2 * Math.PI * 320 * t));
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(32767 * v))), 44 + i * 2);
  }
  return buf.toString('base64');
}

describe('batch 8 unified punch plan + filter (pure)', () => {
  it('verdict scenes >=2.0s punch at exact midpoint, every scene type alike', () => {
    // Durations stand for video / text-card / image scenes: the plan
    // does not distinguish them, unlike the old per-type paths.
    const punches = planScenePunches(
      [
        { durationSec: 2.4, punchInAtSec: null },
        { durationSec: 2.4, punchInAtSec: null },
        { durationSec: 3.0, punchInAtSec: 0.4 }, // stale stored punch ignored
        { durationSec: 1.9, punchInAtSec: null }, // below 2.0s: no interrupt
      ],
      { verdictVariant: true },
    );
    assert.deepEqual(punches.map((p) => p.atSec), [1.2, 3.6, 6.3]);
    assert.ok(punches.every((p) => p.source === 'verdict_midpoint'));
  });

  it('re-centres after voice re-timing: midpoint follows final durations', () => {
    const before = planScenePunches([{ durationSec: 2.4 }], { verdictVariant: true });
    const retimed = planScenePunches([{ durationSec: 4.03 }], { verdictVariant: true });
    assert.equal(before[0].atSec, 1.2);
    assert.equal(retimed[0].atSec, 2.015);
  });

  it('non-verdict runs keep stored key-line punch, clamped in-window', () => {
    const punches = planScenePunches([
      { durationSec: 2.4, punchInAtSec: 0.91 },
      { durationSec: 2.4, punchInAtSec: 99 },
      { durationSec: 2.4, punchInAtSec: null },
    ]);
    assert.deepEqual(punches.map((p) => p.atSec), [0.91, 4.5]);
    assert.ok(punches.every((p) => p.source === 'stored'));
  });

  it('one filter graph for all scene types; null when no punches', () => {
    const f = buildUnifiedPunchFilter([1.2, 3.6, 6.0], 540, 960);
    assert.ok(f);
    // Decay-end regression (21 Dec): envelope clamped at 0 and
    // scaled dims clamped at crop size, so the t=6.360 frame
    // cannot scale to 538x958 under crop=540:960.
    assert.match(f, /scale=w='max\(540,trunc\(iw\*\(1\+if\(between\(t,1\.200,1\.560\),0\.1\*max\(0,1-\(t-1\.200\)\/0\.36\)/);
    assert.match(f, /h='max\(960,trunc\(ih\*\(1\+/);
    assert.match(f, /between\(t,3\.600,3\.960\)/);
    assert.match(f, /between\(t,6\.000,6\.360\)/);
    assert.match(f, /eval=frame/);
    assert.match(f, /crop=540:960:\(iw-ow\)\/2:\(ih-oh\)\/2,setsar=1,format=yuv420p$/);
    assert.equal(buildUnifiedPunchFilter([], 540, 960), null);
  });

  it('per-scene builders no longer embed a punch (no double / no silent drop)', () => {
    const img = buildZoompanFilterForImage({ preset: 'zoom_in_center', clipDurationSec: 2.4, punchInAtSec: 1.2 });
    const vid = buildMotionCropForVideo({ preset: 'zoom_in_center', clipDurationSec: 2.4, punchInAtSec: 1.2 });
    assert.doesNotMatch(img, /between\(on\//);
    assert.doesNotMatch(vid, /between\(t,1\.20/);
  });
});

describe('batch 8 LUFS correction planner (pure)', () => {
  it('centred final mix needs no pass; off-centre plans gain to -15', () => {
    assert.equal(planLoudnessCorrection(-15.2, -2), null);
    assert.equal(planLoudnessCorrection(null, -2), null);
    // B7 live shape: -16.2 LUFS, TP -2.4 -> constrained overshoot gain.
    const b7 = planLoudnessCorrection(-16.2, -2.4);
    assert.ok(b7 && b7.truePeakConstrained && b7.gainDb > 1.2 && b7.gainDb <= 4, JSON.stringify(b7));
    // Headroom available: exact gain, no overshoot.
    assert.deepEqual(planLoudnessCorrection(-16.2, -6), { gainDb: 1.2, neededDb: 1.2, truePeakConstrained: false });
    // Too loud: plain negative gain.
    assert.deepEqual(planLoudnessCorrection(-13.8, -1.8), { gainDb: -1.2, neededDb: -1.2, truePeakConstrained: false });
    // Extreme undershoot capped per pass.
    const extreme = planLoudnessCorrection(-20, -2);
    assert.ok(extreme && extreme.gainDb === 4, JSON.stringify(extreme));
  });
});

describe('batch 8 verdict render: punch fires on video + text-card + image (synthetic)', () => {
  it('pixel-checks punch visible at each midpoint in the real render path', { skip: ffmpegSkip, timeout: 180_000 }, async () => {
    const creatorId = `synthetic-batch8-punch-${process.pid}`;
    const mediaDir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    try {
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i',
        'color=c=0x181818:s=540x960:r=25:d=4,drawbox=x=120:y=320:w=200:h=200:color=red:t=fill',
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(mediaDir, 'vid.mp4')], { timeout: 60_000 });
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i',
        'color=c=0x181818:s=540x960,drawbox=x=120:y=320:w=200:h=200:color=blue:t=fill',
        '-frames:v', '1', path.join(mediaDir, 'img.png')], { timeout: 60_000 });
      const defs = [
        { caption: 'Savings verdict one', line: 'Your savings quietly lose to inflation.', type: 'licensed_stock', asset: 'vid-1' },
        { caption: 'Fees verdict two', line: 'Hidden fees eat your interest first.', type: 'text_card', asset: undefined },
        { caption: 'Cash verdict three', line: 'Cash at home is a slow certain loss.', type: 'licensed_stock', asset: 'img-1' },
      ];
      const scenes = defs.map((s, i) => ({
        sceneNumber: i + 1, durationSec: 2.4, visualSourceType: s.type, visualAssetId: s.asset,
        visualDescription: 'synthetic proof scene', onScreenCaption: s.caption, voiceoverLine: s.line,
        soundCue: 'none', safeZoneNote: 'center', transitionIn: 'crossfade',
        captionAnimation: 'word_stagger', kenBurnsPreset: 'zoom_in_center',
      }));
      const rapidList = buildRapidListRecord({
        config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 3, variant: 'verdict_5' },
        titleHook: '3 savings verdicts', handle: '@proof',
        points: rapidListPointsFromScenes(scenes), cardLaneNote: 'synthetic, no cards',
      });
      const run = {
        id: 'batch8-punch-run', title: 'Batch 8 punch proof', scenes, rapidList,
        audioWavBase64: crestWavBase64(7.2, 0.1, 0.92),
      } as never;
      const workspace = {
        id: creatorId,
        materials: [
          { id: 'vid-1', mediaUrl: `/api/creators/${creatorId}/media/vid.mp4` },
          { id: 'img-1', mediaUrl: `/api/creators/${creatorId}/media/img.png` },
        ],
      } as never;
      const rendered = await renderRunToServerMp4({ workspace, run, width: 540, height: 960 });
      assert.deepEqual(rendered.punchTimesSec, [1.2, 3.6, 6]);
      const outPath = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'videos', rendered.filename);
      const count = (t: number, pred: (r: number, g: number, b: number) => boolean) => {
        const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', outPath,
          '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 8 * 1024 * 1024 });
        let n = 0;
        for (let i = 0; i + 2 < raw.length; i += 3) if (pred(raw[i], raw[i + 1], raw[i + 2])) n++;
        return n;
      };
      const checks = [
        { name: 'video', mid: 1.2, pred: (r: number, g: number, b: number) => r > 180 && g < 80 && b < 80 },
        // Batch 19: type is smaller inside the safe box, so at
        // 540 wide the punch's bilinear upscale dilutes thin
        // strokes below a >200 peak; count near-white (>150,
        // incl. anti-aliased edges) so the probe measures the
        // punched text AREA. Ratios required are unchanged.
        { name: 'text-card', mid: 3.6, pred: (r: number, g: number, b: number) => r > 150 && g > 150 && b > 150 },
        { name: 'image', mid: 6.0, pred: (r: number, g: number, b: number) => b > 150 && r < 80 && g < 80 },
      ];
      for (const c of checks) {
        const before = count(c.mid - 0.5, c.pred);
        const at = count(c.mid, c.pred);
        const after = count(c.mid + 0.7, c.pred);
        console.log(`batch8 punch ${c.name}: before=${before} at=${at} after=${after}`);
        assert.ok(at > before * 1.05, `${c.name} punch not visible: before=${before} at=${at}`);
        assert.ok(at > after * 1.03, `${c.name} punch did not decay: at=${at} after=${after}`);
      }
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
    }
  });
});

describe('batch 8 LUFS centring fixtures through real render (synthetic)', () => {
  it('quiet take, loud take, music+voice ducking all land -16..-14, TP <= -1', { skip: ffmpegSkip, timeout: 300_000 }, async () => {
    const creatorId = `synthetic-batch8-lufs-${process.pid}`;
    const mediaDir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    try {
      execFileSync('ffmpeg', ['-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'sine=frequency=220:duration=8:sample_rate=48000',
        '-f', 'lavfi', '-i', 'sine=frequency=331:duration=8:sample_rate=48000',
        '-filter_complex', '[0:a]volume=0.5[a];[1:a]volume=0.4[b];[a][b]amix=inputs=2:normalize=0[m]',
        '-map', '[m]', path.join(mediaDir, 'music.wav')], { timeout: 60_000 });
      const scene = (n: number) => ({
        sceneNumber: n, durationSec: 2.4, visualSourceType: 'text_card',
        visualDescription: 'synthetic text card', onScreenCaption: `verdict caption ${n}`,
        voiceoverLine: 'Synthetic voice line for loudness centring.', soundCue: 'none',
        safeZoneNote: 'center', transitionIn: 'crossfade', captionAnimation: 'word_stagger',
      });
      const workspace = {
        id: creatorId,
        materials: [{ id: 'music-1', mediaUrl: `/api/creators/${creatorId}/media/music.wav` }],
      } as never;
      const fixtures = [
        { name: 'quiet-take', audioWavBase64: crestWavBase64(7.2, 0.02, 0.25) },
        { name: 'loud-take', audioWavBase64: crestWavBase64(7.2, 0.45, 0.98) },
        { name: 'music-voice-ducking', audioWavBase64: crestWavBase64(7.2, 0.1, 0.92), licensedMusicAssetId: 'music-1' },
      ];
      for (const fx of fixtures) {
        const run = {
          id: `batch8-lufs-${fx.name}`, title: `Batch 8 ${fx.name}`,
          scenes: [scene(1), scene(2), scene(3)], ...fx,
        } as never;
        const rendered = await renderRunToServerMp4({ workspace, run, width: 540, height: 960 });
        console.log(
          `batch8 LUFS ${fx.name}: final ${rendered.qa.measuredLufs} LUFS / ${rendered.qa.measuredTruePeakDb} dBTP, ` +
          `correction ${rendered.loudnessCorrection.beforeLufs} -> ${rendered.loudnessCorrection.afterLufs} ` +
          `in ${rendered.loudnessCorrection.passes} pass(es) gains [${rendered.loudnessCorrection.gainsDb.join(', ')}]`,
        );
        assert.ok(
          rendered.qa.measuredLufs != null && rendered.qa.measuredLufs >= -16 && rendered.qa.measuredLufs <= -14,
          `${fx.name} final LUFS ${rendered.qa.measuredLufs} outside -16..-14`,
        );
        assert.ok(
          rendered.qa.measuredTruePeakDb != null && rendered.qa.measuredTruePeakDb <= -1,
          `${fx.name} true peak ${rendered.qa.measuredTruePeakDb} exceeds -1 dBTP`,
        );
        assert.equal(rendered.qa.loudnessWithinTolerance, true);
      }
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
    }
  });
});
