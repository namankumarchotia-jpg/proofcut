import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildAssCaptions,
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
});
