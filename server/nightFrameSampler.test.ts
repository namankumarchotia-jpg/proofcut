// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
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

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  extractNightFrameGrid,
  sampleNightLuminanceForRun,
  NIGHT_FRAME_GRID_H,
  NIGHT_FRAME_GRID_W,
} from './nightFrameSampler';

describe('batch31 night frame sampler (server)', () => {
  it('missing file / missing ffmpeg degrade to named unmeasured', () => {
    expect(
      extractNightFrameGrid({ filePath: '/nope/missing.mp4', seekSec: 0 }).error,
    ).toContain('not on disk');
    const noFfmpeg = extractNightFrameGrid({
      filePath: '/tmp/whatever.mp4',
      seekSec: 0,
      ffmpegPath: '/nope/ffmpeg-does-not-exist',
      fileExists: () => true,
    });
    expect(noFfmpeg.error).toContain('ffmpeg not available');
    const short = extractNightFrameGrid({
      filePath: '/tmp/whatever.mp4',
      seekSec: 0,
      fileExists: () => true,
      exec: () => Buffer.alloc(10),
    });
    expect(short.error).toContain('frame unmeasured');
  });

  it('injected exec bytes become a luminance grid; cap names unmeasured', () => {
    const bytes = Buffer.alloc(NIGHT_FRAME_GRID_W * NIGHT_FRAME_GRID_H * 3, 16);
    let clock = 0;
    const result = sampleNightLuminanceForRun({
      scenes: [
        { sceneNumber: 1, durationSec: 3, visualAssetId: 'a1' },
        { sceneNumber: 2, durationSec: 3, visualAssetId: 'a2' },
      ],
      assets: [
        { id: 'a1', mediaKind: 'video', durationSec: 10 },
        { id: 'a2', mediaKind: 'video', durationSec: 10 },
      ],
      resolveFile: (id) => `/tmp/${id}.mp4`,
      fileExists: () => true,
      exec: () => {
        clock += 20_000; // blow the total cap after scene 1
        return bytes;
      },
      nowMs: () => clock,
      measuredAt: '2026-12-14T12:00:00.000Z',
    });
    expect(result.samples[0].source).toBe('frame_sample');
    expect(result.samples[0].meanLuminance).not.toBeNull();
    expect(result.samples[0].meanLuminance!).toBeLessThan(0.1);
    expect(result.samples[1].source).toBe('declared_only');
    expect(result.record.scenes[1].reason).toContain('total cap');
    expect(result.audit.verdict).toBe('fail'); // partial cannot pass
  });

  it.skipIf(!hasFfmpeg)('real ffmpeg extraction measures a generated dark frame', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-night-test-'));
    const file = path.join(dir, 'dark.mp4');
    try {
      execFileSync(
        'ffmpeg',
        ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x101010:s=108x192:d=2:r=10', '-pix_fmt', 'yuv420p', '-y', file],
        { timeout: 15_000 },
      );
      const result = sampleNightLuminanceForRun({
        scenes: [{ sceneNumber: 1, durationSec: 2, visualAssetId: 'dark1' }],
        assets: [{ id: 'dark1', mediaKind: 'video', durationSec: 2 }],
        resolveFile: () => file,
        measuredAt: '2026-12-14T12:00:00.000Z',
      });
      expect(result.samples[0].source).toBe('frame_sample');
      expect(result.samples[0].meanLuminance!).toBeLessThan(0.05);
      expect(result.audit.verdict).toBe('pass');
      expect(result.disclosure).toContain('zero provider quota');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
