import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import {
  arrangeBgm,
  buildBgmFilterGraph,
  buildDuckFactorExpr,
  buildGainEnvelopeExpr,
  buildSidechainDuckFragment,
  clickParamsForShotDistance,
  measureAudioSegmentDb,
} from './bgmArranger';

const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

/** Synthetic stereo WAV bed: low tone + high tone, constant level. */
function writeBedWav(filePath: string, seconds: number, opts?: { silent?: boolean }): void {
  const rate = 48000;
  const frames = Math.round(seconds * rate);
  const buf = Buffer.alloc(44 + frames * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + frames * 4, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const sample = opts?.silent
      ? 0
      : Math.round(9000 * Math.sin(2 * Math.PI * 220 * t) + 9000 * Math.sin(2 * Math.PI * 6600 * t));
    buf.writeInt16LE(sample, 44 + i * 4);
    buf.writeInt16LE(sample, 44 + i * 4 + 2);
  }
  fs.writeFileSync(filePath, buf);
}

describe('gain envelope + duck expressions (pure)', () => {
  it('envelope is piecewise-linear and gains are capped at 0.9', () => {
    const expr = buildGainEnvelopeExpr([
      { t: 0, gain: 5 },
      { t: 2, gain: 0.4 },
    ]);
    assert.match(expr, /if\(lt\(t,0\),0\.9,/);
    assert.ok(!expr.includes('5+') && !expr.includes(',5'));
  });

  it('duck factor: null without windows, nested min for overlaps, offset shifts', () => {
    assert.equal(buildDuckFactorExpr(undefined, 0.2), null);
    assert.equal(buildDuckFactorExpr([], 0.2), null);
    const single = buildDuckFactorExpr([{ startSec: 1, endSec: 3 }], 0.2);
    assert.match(single ?? '', /0\.2/);
    const overlap = buildDuckFactorExpr(
      [
        { startSec: 1, endSec: 3 },
        { startSec: 2, endSec: 4 },
      ],
      0.2
    );
    assert.match(overlap ?? '', /^min\(/);
    // Windows entirely before the offset (drop) vanish for the full segment.
    assert.equal(buildDuckFactorExpr([{ startSec: 0, endSec: 1 }], 0.2, 3), null);
  });

  it('shot distance: close is louder and brighter than wide', () => {
    const close = clickParamsForShotDistance('close');
    const wide = clickParamsForShotDistance('wide');
    assert.ok(close.gain > wide.gain);
    assert.ok(close.lowpassHz > wide.lowpassHz);
    assert.equal(clickParamsForShotDistance(0).gain, close.gain);
    assert.equal(clickParamsForShotDistance(1).gain, wide.gain);
  });
});

describe('buildBgmFilterGraph (pure)', () => {
  it('tonal_buildup: lowpassed ramped intro, full track at drop, no cold start', () => {
    const graph = buildBgmFilterGraph({ intro: 'tonal_buildup', reelDurationSec: 12, dropSec: 4 });
    assert.match(graph.filterComplex, /lowpass=f=650/);
    assert.match(graph.filterComplex, /acrossfade/);
    assert.match(graph.filterComplex, /atrim=start=4/);
    assert.match(graph.description, /never|lowpassed/);
    assert.equal(graph.dropSec, 4);
    assert.equal(graph.ducking, 'none');
  });

  it('diegetic_arc: one tick+transient per cut, breather + crescendo envelope', () => {
    const graph = buildBgmFilterGraph({
      intro: 'diegetic_arc',
      reelDurationSec: 12,
      payoffSec: 9,
      cutTimestampsSec: [2, 4, 6, 0, 99],
      shotDistance: 'close',
    });
    assert.equal(graph.clickCount, 3); // 0 and 99 filtered out
    assert.equal((graph.filterComplex.match(/sine=frequency=/g) ?? []).length, 3);
    assert.equal((graph.filterComplex.match(/anoisesrc/g) ?? []).length, 3);
    assert.match(graph.filterComplex, /adelay=2000:all=1/);
    assert.match(graph.description, /breather dip/);
  });

  it('straight: fade-in bed; voice windows switch ducking disclosure', () => {
    const plain = buildBgmFilterGraph({ intro: 'straight', reelDurationSec: 10 });
    assert.match(plain.filterComplex, /afade=t=in/);
    const ducked = buildBgmFilterGraph({
      intro: 'straight',
      reelDurationSec: 10,
      voiceWindows: [{ startSec: 1, endSec: 5 }],
    });
    assert.equal(ducked.ducking, 'pre-ducked-envelope');
  });

  it('sidechain fragment composes with render labels', () => {
    const fragment = buildSidechainDuckFragment({ musicLabel: '[am]', voiceLabel: '[av]', outLabel: '[aducked]' });
    assert.match(fragment, /sidechaincompress/);
    assert.match(fragment, /\[aducked\]$/);
  });
});

describe('arrangeBgm (synthetic ffmpeg proof)', { skip: !hasFfmpeg && 'ffmpeg not available' }, () => {
  it('tonal_buildup: intro measurably quieter and darker, drop lands full-band', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-arrange-'));
    const bed = path.join(dir, 'bed.wav');
    const out = path.join(dir, 'tonal.wav');
    writeBedWav(bed, 8);
    const arranged = await arrangeBgm({
      musicPath: bed,
      outputPath: out,
      plan: { intro: 'tonal_buildup', reelDurationSec: 8, dropSec: 3 },
    });
    assert.equal(arranged.clickCount, 0);

    const intro = await measureAudioSegmentDb({ filePath: out, startSec: 0.2, endSec: 1.2 });
    const postDrop = await measureAudioSegmentDb({ filePath: out, startSec: 4, endSec: 6 });
    assert.ok(intro.meanDb !== null && postDrop.meanDb !== null);
    assert.ok(
      (postDrop.meanDb as number) - (intro.meanDb as number) > 8,
      `intro ${intro.meanDb} dB vs post-drop ${postDrop.meanDb} dB`
    );

    // Darkness: high-band energy in the intro is far below post-drop.
    const introHigh = await measureAudioSegmentDb({
      filePath: out, startSec: 0.2, endSec: 1.2, preFilter: 'highpass=f=4000',
    });
    const postHigh = await measureAudioSegmentDb({
      filePath: out, startSec: 4, endSec: 6, preFilter: 'highpass=f=4000',
    });
    assert.ok(introHigh.meanDb !== null && postHigh.meanDb !== null);
    assert.ok(
      (postHigh.meanDb as number) - (introHigh.meanDb as number) > 15,
      `high-band intro ${introHigh.meanDb} dB vs post-drop ${postHigh.meanDb} dB`
    );
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('diegetic_arc: clicks audible at cuts over a silent bed, silence between', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-arrange-'));
    const bed = path.join(dir, 'silent.wav');
    const out = path.join(dir, 'diegetic.wav');
    writeBedWav(bed, 8, { silent: true });
    const arranged = await arrangeBgm({
      musicPath: bed,
      outputPath: out,
      plan: {
        intro: 'diegetic_arc',
        reelDurationSec: 8,
        payoffSec: 6,
        cutTimestampsSec: [2, 4],
        shotDistance: 'close',
      },
    });
    assert.equal(arranged.clickCount, 2);
    const atCut = await measureAudioSegmentDb({ filePath: out, startSec: 1.98, endSec: 2.2 });
    const between = await measureAudioSegmentDb({ filePath: out, startSec: 2.8, endSec: 3.4 });
    assert.ok(atCut.maxDb !== null && atCut.maxDb > -30, `click peak ${atCut.maxDb} dB`);
    assert.ok(
      between.maxDb === null || between.maxDb < (atCut.maxDb as number) - 20,
      `between-cuts peak ${between.maxDb} dB vs click ${atCut.maxDb} dB`
    );
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('pre-ducked envelope: music drops inside voice windows', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm-arrange-'));
    const bed = path.join(dir, 'bed.wav');
    const out = path.join(dir, 'ducked.wav');
    writeBedWav(bed, 8);
    await arrangeBgm({
      musicPath: bed,
      outputPath: out,
      plan: {
        intro: 'straight',
        reelDurationSec: 8,
        voiceWindows: [{ startSec: 2, endSec: 4 }],
        duckGain: 0.1,
      },
    });
    const ducked = await measureAudioSegmentDb({ filePath: out, startSec: 2.5, endSec: 3.5 });
    const open = await measureAudioSegmentDb({ filePath: out, startSec: 5, endSec: 6 });
    assert.ok(ducked.meanDb !== null && open.meanDb !== null);
    assert.ok(
      (open.meanDb as number) - (ducked.meanDb as number) > 10,
      `ducked ${ducked.meanDb} dB vs open ${open.meanDb} dB`
    );
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('missing music file fails loudly', async () => {
    await assert.rejects(
      arrangeBgm({
        musicPath: '/nonexistent/track.mp3',
        outputPath: '/tmp/never.wav',
        plan: { intro: 'straight', reelDurationSec: 8 },
      }),
      /not found/
    );
  });
});
