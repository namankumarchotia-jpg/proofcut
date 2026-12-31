// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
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
import path from 'node:path';
import { renderRunToServerMp4 } from './serverRender';

/**
 * Batch 32 production call site: renderRunToServerMp4 runs the
 * caption/beat/LUT pre-render gate before encoding and the
 * rendered-composite night read after probe QA. Blocked plans
 * must refuse before any file/encode exists; a clean small render
 * proves the LUT splice + composite read on a real (synthetic)
 * encode. Local ffmpeg only, zero provider quota.
 */

const creatorId = `synthetic-batch32-${process.pid}`;
const workspace = { id: creatorId, materials: [] } as never;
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
const runWith = (scenes: unknown[], extra: Record<string, unknown> = {}) =>
  ({ id: 'batch32-run', title: 'Batch32 synthetic', scenes, ...extra }) as never;

describe('batch32 pre-render gate call site (server render)', () => {
  test('corrupt LUT / beat / caption-window refuse before encoding, both modes', async () => {
    const clean = [scene(1, 'synthetic hook caption'), scene(2, 'synthetic second caption')];
    for (const params of [
      { lutPresetId: 'bogus-look' },
      { lutPresetId: 'warm-creator', cubePath: "a.cube',movie=/etc/passwd[x]" },
    ]) {
      await expect(
        renderRunToServerMp4({ workspace, run: runWith(clean), ...params }),
      ).rejects.toThrow(/Pre-render gate refused this render \(409\)/);
    }
    await expect(
      renderRunToServerMp4({
        workspace,
        run: runWith(clean, { musicTrack: { bpm: 999, beatTimestampsSec: [] } }),
      }),
    ).rejects.toThrow(/Beat grid/);
    await expect(
      renderRunToServerMp4({
        workspace,
        run: runWith([{ ...scene(1, 'caption'), captionOffsetSec: 1.5, captionDurationSec: 2 }]),
      }),
    ).rejects.toThrow(/caption window/);
  });

  test('agency unmeasured captions refuse; personal gate passes through to media checks', async () => {
    const blank = [scene(1, ''), scene(2, '')];
    await expect(
      renderRunToServerMp4({ workspace, run: runWith(blank), preRenderMode: 'agency' }),
    ).rejects.toThrow(/unmeasured blocks/);
    // Personal: gate warns unmeasured, render proceeds and fails
    // later on the missing visual file — proving the gate did not
    // block and did not claim a caption pass.
    const missingVisual = [{ ...scene(1, ''), visualSourceType: 'licensed_stock', visualAssetId: 'missing-asset' }];
    await expect(
      renderRunToServerMp4({ workspace, run: runWith(missingVisual), preRenderMode: 'personal' }),
    ).rejects.toThrow(/missing a verified visual/);
  });

  test.skipIf(!hasFfmpeg)('clean small render splices LUT and reads composite night from rendered pixels', async () => {
    const run = runWith(
      [scene(1, 'synthetic hook caption'), scene(2, 'synthetic second caption')],
      { musicTrack: { bpm: 120, beatTimestampsSec: [] }, targetPacingSec: 2 },
    );
    try {
      const rendered = await renderRunToServerMp4({
        workspace,
        run,
        width: 540,
        height: 960,
        lutPresetId: 'warm-creator',
        preRenderMode: 'agency',
      });
      expect(rendered.batch32PreRender.allowed).toBe(true);
      expect(rendered.batch32PreRender.lutFilterToApply).toContain('colorbalance');
      // 20 Dec panel: LUT variant folds into the canonical
      // rpf-<32 hex> stamp (verbatim suffixes read malformed).
      expect(rendered.planFingerprint).toMatch(/^rpf-[0-9a-f]{32}$/);
      expect(rendered.qa.planStampVerified).toBe(true);
      expect(rendered.qa.stampedPlanFingerprint).toBe(rendered.planFingerprint);
      expect(rendered.batch32CompositeNight.totalScenes).toBe(2);
      expect(rendered.batch32CompositeNight.measuredScenes).toBe(2);
      expect(['pass', 'fail']).toContain(rendered.batch32CompositeNight.record.verdict);
      expect(rendered.batch32CompositeNight.record.kind).toBe('rendered_composite');
      expect(rendered.qa.notes.join(' ')).toContain('Rendered-composite night read');
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), {
        recursive: true,
        force: true,
      });
    }
  }, 120_000);
});
