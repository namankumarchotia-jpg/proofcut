import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildAssCaptions,
  buildSinglePassLoudnormFilter,
  buildTwoPassLoudnormFilter,
  cloudflareConfigDetail,
  estimateFocalFromGrayFrames,
  parseLoudnormJson,
  parseSceneDetectOutput,
  snapSegmentBoundaries,
} from './qualityPipeline';
import type { UploadSceneSegment } from './uploadReel';

const segs = (bounds: number[]): UploadSceneSegment[] =>
  bounds.slice(0, -1).map((start, i) => ({
    startSec: start,
    endSec: bounds[i + 1],
    durationSec: bounds[i + 1] - start,
  }));

describe('snapSegmentBoundaries', () => {
  it('snaps pacing boundaries to detected cuts within tolerance', () => {
    const out = snapSegmentBoundaries(segs([0, 2.8, 5.6, 8.4]), [3.0, 5.5, 9.9]);
    assert.equal(out.snappedCount, 2);
    assert.deepEqual(
      out.segments.map((s) => s.endSec),
      [3.0, 5.5, 8.4]
    );
  });

  it('keeps the pacing grid when no cuts are detected', () => {
    const input = segs([0, 3, 6, 9]);
    const out = snapSegmentBoundaries(input, []);
    assert.equal(out.snappedCount, 0);
    assert.deepEqual(out.segments, input);
  });

  it('ignores cuts outside tolerance and never collapses a scene', () => {
    const out = snapSegmentBoundaries(segs([0, 1, 2, 3]), [0.2, 1.9], 0.75, 0.5);
    for (const s of out.segments) assert.ok(s.durationSec >= 0.5, JSON.stringify(s));
    assert.equal(out.segments[out.segments.length - 1].endSec, 3);
  });
});

describe('parseSceneDetectOutput', () => {
  it('extracts cut timestamps and drops the first frame', () => {
    const stderr = [
      '[Parsed_showinfo_1] n:0 pts:0 pts_time:0 pos:0',
      '[Parsed_showinfo_1] n:1 pts:72000 pts_time:3 pos:100',
      '[Parsed_showinfo_1] n:2 pts:144000 pts_time:6.04 pos:200',
    ].join('\n');
    assert.deepEqual(parseSceneDetectOutput(stderr), [3, 6.04]);
  });
});

describe('estimateFocalFromGrayFrames', () => {
  it('finds an off-centre moving block', () => {
    const w = 64;
    const h = 36;
    const frames: Uint8Array[] = [];
    for (let f = 0; f < 6; f++) {
      const frame = new Uint8Array(w * h).fill(20);
      const bx = 44 + f; // block on the right side, moving
      for (let y = 8; y < 18; y++) {
        for (let x = bx; x < bx + 8; x++) frame[y * w + x] = 230;
      }
      frames.push(frame);
    }
    const est = estimateFocalFromGrayFrames(frames, w, h);
    assert.ok(est);
    assert.ok(est.xNorm > 0.65, `x=${est.xNorm}`);
    assert.ok(est.yNorm < 0.5, `y=${est.yNorm}`);
    assert.ok(est.confidence > 0);
  });

  it('returns null for a flat frame (no signal)', () => {
    const frame = new Uint8Array(64 * 36).fill(128);
    assert.equal(estimateFocalFromGrayFrames([frame, frame], 64, 36), null);
  });
});

describe('buildAssCaptions', () => {
  it('emits caption + small credit events at 1080x1920 with safe-zone margins', () => {
    const ass = buildAssCaptions({
      scenes: [
        { startSec: 0, endSec: 2.8, onScreenCaption: 'Hook {here}' },
        { startSec: 2.8, endSec: 5.6, onScreenCaption: 'second line' },
      ],
      creditOverlayText: 'Credit: Test Creator',
      totalDurationSec: 5.6,
    });
    assert.match(ass, /PlayResX: 1080/);
    assert.match(ass, /PlayResY: 1920/);
    assert.match(ass, /Style: Caption,DejaVu Sans,64/);
    assert.match(ass, /Style: Credit,DejaVu Sans,30/);
    assert.match(ass, /Dialogue: 0,0:00:00\.00,0:00:02\.80,Caption,,0,0,0,,Hook \\\{here\\\}/);
    assert.match(ass, /Dialogue: 1,0:00:00\.00,0:00:05\.60,Credit,,0,0,0,,Credit: Test Creator/);
  });
});

describe('parseLoudnormJson', () => {
  it('parses measured loudness', () => {
    const stderr = 'noise\n{\n"input_i" : "-23.50",\n"input_tp" : "-4.20",\n"input_lra" : "6.10",\n"input_thresh" : "-34.00"\n}\n';
    const m = parseLoudnormJson(stderr);
    assert.equal(m?.inputI, -23.5);
    assert.equal(m?.inputTp, -4.2);
  });
  it('returns null without a measurement', () => {
    assert.equal(parseLoudnormJson('no json here'), null);
  });
});

describe('cloudflareConfigDetail', () => {
  it('names the exact missing secret for partial config', () => {
    assert.match(cloudflareConfigDetail(true, false), /CLOUDFLARE_ACCOUNT_ID is missing/);
    assert.match(cloudflareConfigDetail(false, true), /CLOUDFLARE_API_TOKEN is missing/);
    assert.match(cloudflareConfigDetail(false, false), /BOTH/);
    assert.match(cloudflareConfigDetail(true, true), /present/);
  });
});

describe('buildShotSegments', () => {
  it('uses true cuts as boundaries and subdivides at pacing rate', async () => {
    const { buildShotSegments } = await import('./qualityPipeline');
    const out = buildShotSegments(24, 2.8, [6, 12, 18]);
    assert.ok(out);
    const bounds = out.segments.map((s) => s.endSec);
    for (const cut of [6, 12, 18]) assert.ok(bounds.includes(cut), `missing ${cut}`);
    assert.equal(out.cutsUsed, 3);
  });
  it('returns null with no cuts', async () => {
    const { buildShotSegments } = await import('./qualityPipeline');
    assert.equal(buildShotSegments(24, 2.8, []), null);
  });
  it('merges near-duplicate cuts so no flash scene is produced', async () => {
    const { buildShotSegments } = await import('./qualityPipeline');
    // Shot cut at 3.0 + silence start at 3.2 previously made a 0.2s scene.
    const out = buildShotSegments(12, 3, [3, 3.2, 6, 9]);
    assert.ok(out);
    for (const seg of out.segments) assert.ok(seg.durationSec >= 0.8, JSON.stringify(seg));
    assert.equal(out.segments[out.segments.length - 1].endSec, 12);
  });
  it('thins many real cuts instead of discarding them all', async () => {
    const { buildShotSegments } = await import('./qualityPipeline');
    const cuts = Array.from({ length: 20 }, (_, i) => i * 1.4 + 0.7);
    const out = buildShotSegments(30, 2.8, cuts);
    assert.ok(out, 'many-cut footage must keep real boundaries, not null');
    assert.ok(out.segments.length <= 12, `${out.segments.length} scenes`);
    assert.ok(out.cutsUsed >= 3, `cutsUsed=${out.cutsUsed}`);
    for (const seg of out.segments) assert.ok(seg.durationSec >= 0.8, JSON.stringify(seg));
  });
});

describe('loudnorm filter builders', () => {
  it('two-pass filter carries measured values and pins 48 kHz + duration', () => {
    const f = buildTwoPassLoudnormFilter(
      { inputI: -23.5, inputTp: -4.2, inputLra: 6.1, inputThresh: -34, targetOffset: 0.3 },
      24
    );
    assert.match(f, /measured_I=-23\.50/);
    assert.match(f, /measured_thresh=-34\.00/);
    assert.match(f, /offset=0\.30:linear=true/);
    assert.match(f, /aresample=48000/);
    assert.match(f, /atrim=end=24\.000/);
  });
  it('single-pass fallback also resamples to 48 kHz', () => {
    assert.match(buildSinglePassLoudnormFilter(10), /aresample=48000/);
  });
  it('burned captions/credit sit above tray and clear of action rail', () => {
    const ass = buildAssCaptions({
      scenes: [{ startSec: 0, endSec: 3, onScreenCaption: 'hello' }],
      creditOverlayText: 'Credit: example',
      totalDurationSec: 3,
    });
    // Caption MarginR=150 (rail), MarginV=430 (tray); credit MarginV=330.
    assert.match(ass, /Style: Caption,[^\n]*,2,60,150,430,1/);
    assert.match(ass, /Style: Credit,[^\n]*,2,60,150,330,1/);
  });
});

describe('focal confidence concentration (Round 3)', () => {
  it('busy uniform energy scores lower than a concentrated subject', async () => {
    const { estimateFocalFromGrayFrames } = await import('./qualityPipeline');
    const w = 64, h = 36;
    // Uniform checkerboard everywhere: lots of edge energy, no subject.
    const uniform = Array.from({ length: 4 }, () => {
      const f = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f[y * w + x] = ((x * 37 + y * 91) % 200) + 30; // deterministic busy noise everywhere
      return f;
    });
    // Concentrated moving block.
    const block = Array.from({ length: 6 }, (_, i) => {
      const f = new Uint8Array(w * h).fill(20);
      for (let y = 8; y < 18; y++) for (let x = 44 + i; x < 52 + i; x++) f[y * w + x] = 230;
      return f;
    });
    const u = estimateFocalFromGrayFrames(uniform, w, h);
    const b = estimateFocalFromGrayFrames(block, w, h);
    assert.ok(u && b);
    assert.ok((b.concentration ?? 0) > (u.concentration ?? 0), `block ${b.concentration} vs uniform ${u.concentration}`);
    assert.ok(b.confidence > u.confidence, `block ${b.confidence} vs uniform ${u.confidence}`);
  });
});

describe('black/freeze QA (Round 3)', () => {
  it('parses blackdetect and freezedetect output', async () => {
    const { parseBlackDetectOutput, parseFreezeDetectOutput, assessBlackFreeze } = await import('./qualityPipeline');
    const stderr = [
      '[blackdetect @ 0x1] black_start:2 black_end:4.5 black_duration:2.5',
      '[Parsed_freezedetect_1 @ 0x2] lavfi.freezedetect.freeze_start: 5',
      '[Parsed_freezedetect_1 @ 0x2] lavfi.freezedetect.freeze_duration: 4',
      '[Parsed_freezedetect_1 @ 0x2] lavfi.freezedetect.freeze_end: 9',
    ].join('\n');
    assert.deepEqual(parseBlackDetectOutput(stderr), [{ startSec: 2, endSec: 4.5, durationSec: 2.5 }]);
    assert.deepEqual(parseFreezeDetectOutput(stderr), [{ startSec: 5, endSec: 9, durationSec: 4 }]);
    const a = assessBlackFreeze({
      black: parseBlackDetectOutput(stderr), freeze: parseFreezeDetectOutput(stderr), totalDurationSec: 12,
    });
    assert.equal(a.warnings.length, 2);
    // Animated still: freeze expected, black still warned.
    const still = assessBlackFreeze({
      black: [], freeze: parseFreezeDetectOutput(stderr), totalDurationSec: 12, expectFreeze: true,
    });
    assert.equal(still.warnings.length, 0);
  });
  it('clean export produces no warnings', async () => {
    const { assessBlackFreeze } = await import('./qualityPipeline');
    assert.equal(assessBlackFreeze({ black: [], freeze: [], totalDurationSec: 24 }).warnings.length, 0);
  });
});

describe('isLoudnormFailure (Round 3)', () => {
  it('only loudnorm-specific failures qualify for fallback', async () => {
    const { isLoudnormFailure } = await import('./qualityPipeline');
    assert.equal(isLoudnormFailure({ stderr: "No such filter: 'loudnorm'" }), true);
    assert.equal(isLoudnormFailure({ stderr: '[loudnorm] Error initializing filter' }), true);
    assert.equal(isLoudnormFailure({ stderr: 'Invalid data found when processing input' }), false);
    assert.equal(isLoudnormFailure({ stderr: 'loudnorm', killed: true }), false);
    assert.equal(isLoudnormFailure(new Error('crop area outside frame')), false);
    assert.equal(isLoudnormFailure(null), false);
  });
});
