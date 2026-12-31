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
import {
  planFormatSeamSplice, placeFormatAss,
} from './formatSeamSplice';
import { buildSortedBarSeam } from './formatRenderSeams';
import {
  autoFormatForText, resolveFormatPlacement, CAPTION_RESERVE,
} from '../src/lib/formatPlacement';
import { renderRunToServerMp4 } from './serverRender';

const scenes = [2, 3, 2];
const opts = { inputOffset: 5, totalDurationSec: 7, assetCount: 0,
  sceneDurationsSec: scenes };
const barsPlan = {
  rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 },
    { label: 'Gamma', value: 3 }, { label: 'Delta', value: 4 },
    { label: 'Epsilon', value: 1 }],
  sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15',
};

describe('format placement windows', () => {
  test('resolve opening/scene/range/full; out-of-bounds blocks, never clamps', () => {
    expect(resolveFormatPlacement(undefined, scenes, 7))
      .toMatchObject({ mode: 'opening', startSec: 0 });
    expect(resolveFormatPlacement({ mode: 'scene', sceneIndex: 1 }, scenes, 7))
      .toMatchObject({ startSec: 2, endSec: 5, startSceneIndex: 1 });
    expect(resolveFormatPlacement(
      { mode: 'range', startSceneIndex: 1, endSceneIndex: 2 }, scenes, 7))
      .toMatchObject({ startSec: 2, endSec: 7 });
    expect(resolveFormatPlacement({ mode: 'full_reel' }, scenes, 7))
      .toMatchObject({ startSec: 0, endSec: 7 });
    expect('error' in resolveFormatPlacement(
      { mode: 'scene', sceneIndex: 9 }, scenes, 7)).toBe(true);
    expect('error' in resolveFormatPlacement(
      { mode: 'range', startSceneIndex: 2, endSceneIndex: 1 }, scenes, 7)).toBe(true);
    expect(autoFormatForText('finance data', 'rank compare'))
      .toBe('sorted_bar_reveal');
  });

  test('per-scene splice: window, ASS shifted, caption-safe labels', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'sorted_bar_reveal',
      placement: { mode: 'scene', sceneIndex: 1 },
      formatPlan: { ...barsPlan },
    }, opts);
    expect(r.applied).toBe(true);
    expect(r.placementMode).toBe('scene');
    expect(r.startSec).toBe(2);
    expect(r.endSec).toBe(5); // fills the 3s scene
    expect(r.assDocument).toContain('0:00:02.00');
    const ys = [...(r.assDocument ?? '').matchAll(/\\pos\(\d+,(\d+)\)/g)]
      .map((m) => Number(m[1]));
    expect(ys.length).toBeGreaterThan(0);
    for (const y of ys) {
      expect(y < CAPTION_RESERVE.topY - 48 || y > CAPTION_RESERVE.bottomY)
        .toBe(true);
    }
    expect(r.disclosures.join(' ')).toContain('scene placement 2s-5s');
  });

  test('full-reel + range fit; plan longer than placement blocks', () => {
    const full = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'relight_pass',
      placement: { mode: 'full_reel' },
      formatPlan: { style: 'window_soft', disclosed: true },
    }, opts);
    expect(full.applied).toBe(true);
    expect(full.endSec).toBe(7);
    const tooLong = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'relight_pass',
      placement: { mode: 'scene', sceneIndex: 0 },
      formatPlan: { style: 'window_soft', disclosed: true, durationSec: 5 },
    }, opts);
    expect(tooLong.applied).toBe(false);
    expect(tooLong.blocks.join(' ')).toContain('does not fit');
    const badScene = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'relight_pass',
      placement: { mode: 'scene', sceneIndex: 99 },
      formatPlan: { style: 'window_soft', disclosed: true },
    }, opts);
    expect(badScene.applied).toBe(false);
  });

  test('screened plan / unapproved still block with placement', () => {
    const screened = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'diegetic_wall_text',
      placement: { mode: 'scene', sceneIndex: 1 },
      formatPlan: { titleText: 'guaranteed returns, call 9876543210' },
    }, opts);
    expect(screened.applied).toBe(false);
    expect(JSON.stringify(screened)).not.toContain('9876543210');
    const unapproved = planFormatSeamSplice({
      userOverrideFormat: 'relight_pass',
      placement: { mode: 'full_reel' },
      formatPlan: { style: 'window_soft', disclosed: true },
    }, opts);
    expect(unapproved.blocks.join(' ')).toContain('not human-approved');
  });

  test('placeFormatAss moves band labels above reserve + shrinks; corrupt fails', () => {
    const ass = [
      '[Script Info]', 'PlayResX: 1080', 'PlayResY: 1920', '',
      '[V4+ Styles]',
      'Style: Seam,Arial,44,&H00FFFFFF,&H0000FFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,3,1,5,40,40,40,1',
      '', '[Events]',
      'Dialogue: 0,0:00:00.00,0:00:02.00,Seam,,0,0,0,,{\\an7\\pos(120,1088)}Beta 5',
      'Dialogue: 0,0:00:00.00,0:00:02.00,Seam,,0,0,0,,{\\an7\\pos(120,420)}Alpha 2',
    ].join('\n');
    const placed = placeFormatAss(ass, 2);
    expect(placed?.movedLabels).toBe(1);
    expect(placed?.ass).toContain('\\pos(120,784)');
    expect(placed?.ass).toContain('Style: Seam,Arial,35');
    expect(placed?.ass).toContain('0:00:02.00,0:00:04.00');
    expect(placeFormatAss('Dialogue: 0,bad,bad,Seam,,0,0,0,,x', 0)).toBeNull();
  });

  test('sorted bars geometry: no label/source in caption reserve (5 + 8 rows)', () => {
    for (const rows of [barsPlan.rows,
      [...barsPlan.rows, { label: 'Zeta', value: 6 },
        { label: 'Eta', value: 7 }, { label: 'Theta', value: 8 }]]) {
      const r = buildSortedBarSeam({ ...barsPlan, rows,
        chartTitle: 'Synthetic ranking' });
      expect(r.ok).toBe(true);
      const ys = [...(r.assDocument ?? '').matchAll(/\\pos\(\d+,(\d+)\)/g)]
        .map((m) => Number(m[1]));
      expect(ys.length).toBe(rows.length + 2);
      for (const y of ys) expect(y).toBeLessThan(CAPTION_RESERVE.topY - 40);
      expect(r.disclosures.join(' ')).toContain('caption band');
    }
  });
});

describe('per-scene placement end-to-end (synthetic)', () => {
  test.skipIf(!hasFfmpeg)('wall title on scene 2 renders; duration unchanged', async () => {
    const creatorId = `synthetic-fmtplace-${process.pid}`;
    const scene = (n: number) => ({
      sceneNumber: n, durationSec: 2, visualSourceType: 'text_card',
      visualDescription: 'synthetic', onScreenCaption: `caption ${n}`,
      voiceoverLine: 'Synthetic voice line.', soundCue: 'none',
      safeZoneNote: 'center', transitionIn: 'crossfade',
      captionAnimation: 'word_stagger',
    });
    const run = { id: 'fmtplace-run', title: 'synthetic',
      scenes: [scene(1), scene(2), scene(3)] } as never;
    try {
      const rendered = await renderRunToServerMp4({
        workspace: { id: creatorId, materials: [] } as never,
        run, width: 540, height: 960,
        formatSeam: {
          approved: true, userOverrideFormat: 'diegetic_wall_text',
          placement: { mode: 'scene', sceneIndex: 1 },
          formatPlan: { titleText: 'Morning Market' },
        },
      });
      expect(rendered.formatSeam?.applied).toBe(true);
      expect(rendered.formatSeam?.startSec).toBe(2);
      expect(rendered.formatSeam?.endSec).toBe(4);
      expect(rendered.totalDurationSec).toBe(6);
      expect(rendered.presetsUsed).toContain('format_diegetic_wall_text@scene');
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId),
        { recursive: true, force: true });
    }
  }, 120_000);
});
