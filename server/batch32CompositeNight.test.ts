// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  assembleCompositeNightSamples,
  planCompositeNightSampling,
  sanitizeCompositeNightRecord,
} from '../src/lib/nightSampler';
import {
  NIGHT_FRAME_GRID_H,
  NIGHT_FRAME_GRID_W,
  sampleCompositeNightForRender,
} from './nightFrameSampler';

const darkGrid = { width: 8, height: 8, luminance: Array(64).fill(0.05), provenance: 'fake composite' };
const brightGrid = { width: 8, height: 8, luminance: Array(64).fill(0.95), provenance: 'fake composite' };
const renderedFile = {
  filename: 'run-1080x1920.mp4',
  sha256: 'a'.repeat(64),
  width: 1080,
  height: 1920,
  durationSec: 6,
};
const scenes = [
  { sceneNumber: 1, durationSec: 3 },
  { sceneNumber: 2, durationSec: 3 },
];

describe('batch32 rendered-composite night read (dry, fakes only)', () => {
  test('plan seeks scene midpoints on the rendered timeline; mismatch/corrupt unmeasured', () => {
    const plan = planCompositeNightSampling(scenes, { renderedDurationSec: 6 });
    expect(plan.map((p) => p.seekSec)).toEqual([1.5, 4.5]);
    expect(plan[0].reason).toContain('captions/scrim/crop/cards/grade in frame');
    const short = planCompositeNightSampling(scenes, { renderedDurationSec: 4 });
    expect(short[1].seekSec).toBeNull();
    expect(short[1].reason).toContain('timeline mismatch');
    expect(short[1].reason).toContain('not clamped');
    const corrupt = planCompositeNightSampling(
      [{ sceneNumber: 1, durationSec: NaN }],
      { renderedDurationSec: 6 },
    );
    expect(corrupt[0].seekSec).toBeNull();
    expect(corrupt[0].reason).toContain('hard-blocks');
  });

  test('all-dark composite passes; bright composite fails; partial/unmeasured never pass', () => {
    const plan = planCompositeNightSampling(scenes, { renderedDurationSec: 6 });
    const dark = assembleCompositeNightSamples(
      plan,
      new Map([[1, { grid: darkGrid }], [2, { grid: darkGrid }]]),
      {
        measuredAt: '2026-12-14T12:00:00.000Z',
        renderedFile,
        sourceSamples: [
          { sceneNumber: 1, durationSec: 3, meanLuminance: 0.02, p95Luminance: 0.03, source: 'frame_sample' },
          { sceneNumber: 2, durationSec: 3, meanLuminance: null, p95Luminance: null, source: 'declared_only' },
        ],
      },
    );
    expect(dark.record.verdict).toBe('pass');
    expect(dark.record.kind).toBe('rendered_composite');
    expect(dark.record.scenes[0].sourceDeltaMean).toBe(0.03);
    expect(dark.record.scenes[1].sourceDeltaMean).toBeNull();
    expect(dark.disclosure).toContain('scene 1 +0.03');

    const bright = assembleCompositeNightSamples(
      plan,
      new Map([[1, { grid: brightGrid }], [2, { grid: darkGrid }]]),
      { measuredAt: '2026-12-14T12:00:00.000Z', renderedFile },
    );
    expect(bright.record.verdict).toBe('fail');
    expect(bright.audit.glareScenes).toEqual([1]);

    const partial = assembleCompositeNightSamples(
      plan,
      new Map([[1, { grid: darkGrid }], [2, { error: 'ffmpeg not available on this machine' }]]),
      { measuredAt: '2026-12-14T12:00:00.000Z', renderedFile },
    );
    expect(partial.record.verdict).toBe('fail');
    expect(partial.measuredScenes).toBe(1);
    expect(partial.record.scenes[1].status).toBe('unmeasured');
    expect(partial.disclosure).toContain('never assumed dark');

    const none = assembleCompositeNightSamples(plan, new Map(), {
      measuredAt: '2026-12-14T12:00:00.000Z',
      renderedFile,
    });
    expect(none.record.verdict).toBe('unmeasured');
    expect(none.record.brightShare).toBeNull();
  });

  test('server sampler runs on fake exec; missing file/short decode unmeasured by name', () => {
    const frameBytes = Buffer.alloc(NIGHT_FRAME_GRID_W * NIGHT_FRAME_GRID_H * 3, 16);
    const seeks: string[] = [];
    const ok = sampleCompositeNightForRender({
      filePath: '/fake/render.mp4',
      scenes,
      renderedFile,
      fileExists: () => true,
      exec: (_file, args) => {
        seeks.push(args[args.indexOf('-ss') + 1]);
        return frameBytes;
      },
    });
    expect(seeks).toEqual(['1.5', '4.5']);
    expect(ok.record.verdict).toBe('pass');
    expect(ok.measuredScenes).toBe(2);

    const missing = sampleCompositeNightForRender({
      filePath: '/fake/nope.mp4',
      scenes,
      renderedFile,
      fileExists: () => false,
      exec: () => frameBytes,
    });
    expect(missing.record.verdict).toBe('unmeasured');
    expect(missing.record.scenes[0].reason).toContain('asset file not on disk');

    const short = sampleCompositeNightForRender({
      filePath: '/fake/render.mp4',
      scenes,
      renderedFile,
      fileExists: () => true,
      exec: () => Buffer.alloc(10),
    });
    expect(short.record.verdict).toBe('unmeasured');
    expect(short.record.scenes[0].reason).toContain('no usable pixels');
  });

  test('persisted record sanitizes strict; tampered verdict recomputes from samples', () => {
    const plan = planCompositeNightSampling(scenes, { renderedDurationSec: 6 });
    const bright = assembleCompositeNightSamples(
      plan,
      new Map([[1, { grid: brightGrid }], [2, { grid: brightGrid }]]),
      { measuredAt: '2026-12-14T12:00:00.000Z', renderedFile },
    );
    const tampered = { ...bright.record, verdict: 'pass', brightShare: 0 };
    const sanitized = sanitizeCompositeNightRecord(tampered);
    expect(sanitized?.verdict).toBe('fail');
    expect(sanitized?.brightShare).toBe(1);
    expect(sanitizeCompositeNightRecord({ ...bright.record, kind: 'source_frame' })).toBeNull();
    expect(sanitizeCompositeNightRecord({
      ...bright.record,
      renderedFile: { ...renderedFile, sha256: 'not-a-sha' },
    })).toBeNull();
    expect(sanitizeCompositeNightRecord(null)).toBeNull();
    expect(sanitizeCompositeNightRecord({ ...bright.record, samples: [] })).toBeNull();
  });
});
