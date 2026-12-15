// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { planFormatSeamSplice } from './formatSeamSplice';
import {
  buildMangaPanelSeam, buildPipZoomPhotoSeam, buildSortedBarSeam,
  planFormatBeatPacing,
} from './formatRenderSeams';
import {
  captionBandContrastRatio, MIN_CAPTION_BACKING_ALPHA,
} from '../src/lib/captionRules';
import { captionBackingAlpha } from './serverRender';

const longOpts = {
  inputOffset: 0, totalDurationSec: 45, assetCount: 4,
  sceneDurationsSec: Array(15).fill(3),
};

describe('caption-band UI toggle (manga/depth)', () => {
  test('UI toggle exists, defaults full-frame disclosed, resets approval, sends mode', () => {
    const ui = fs.readFileSync(path.join(process.cwd(),
      'src/components/ReelCanvasPlayer.tsx'), 'utf8');
    expect(ui).toContain("useState<FormatCaptionBandMode>('full_frame_disclosed')");
    expect(ui).toContain('id="player-format-caption-band"');
    expect(ui).toContain('Full frame (default, disclosed)');
    expect(ui).toContain('Split reserve — original footage in caption band');
    // Toggle change resets approval.
    const toggleAt = ui.indexOf('player-format-caption-band');
    expect(ui.slice(toggleAt, toggleAt + 700)).toContain('setFormatApproved(false)');
    // Both manga and depth requests carry the chosen mode.
    expect(ui.match(/captionBandMode: formatCaptionBandMode/g)?.length).toBe(2);
  });

  test('server validation retained: split applies, junk/forced blocks no-echo', () => {
    const manga = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'manga_panel',
      assetIds: ['a1', 'a2'], placement: { mode: 'full_reel' },
      formatPlan: { artBuyerOwned: true, beatSec: 0.5,
        captionBandMode: 'split_reserve' },
    }, { ...longOpts, assetCount: 2 });
    expect(manga.applied).toBe(true);
    expect(manga.captionBandMode).toBe('split_reserve');
    const depthFull = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'depth_transition',
      formatPlan: { durationSec: 0.6, strength: 0.5,
        depthAvailable: true, captionBandMode: 'full_frame_disclosed' },
    }, { inputOffset: 0, totalDurationSec: 4, assetCount: 0,
      sceneDurationsSec: [2, 2] });
    expect(depthFull.applied).toBe(true);
    expect(depthFull.captionBandMode).toBe('full_frame_disclosed');
    expect(depthFull.disclosures.join(' ')).toContain('disclosed');
    const junk = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'depth_transition',
      formatPlan: { durationSec: 0.6, strength: 0.5,
        depthAvailable: true, captionBandMode: 'sideways' },
    }, { inputOffset: 0, totalDurationSec: 4, assetCount: 0,
      sceneDurationsSec: [2, 2] });
    expect(junk.applied).toBe(false);
    expect(JSON.stringify(junk)).not.toContain('sideways');
  });
});

describe('long-sequence beat pacing (45s representative)', () => {
  test('plan: distributes, flash-safe, minimum holds, final hold', () => {
    const plan = planFormatBeatPacing({
      count: 4, requestedBeatSec: 0.5, totalSec: 45 });
    expect(plan.mode).toBe('distributed_long_window');
    // final hold 4; beat (45-4)/4 frame-aligned = 308f = 10.267
    expect(plan.effectiveBeatSec).toBe(10.267);
    expect(plan.beatStartsSec).toEqual([0, 10.267, 20.533, 30.8]);
    expect(plan.sequenceEndSec).toBe(41.067);
    expect(plan.finalHoldSec).toBe(3.933);
    expect(plan.flashesPerSec).toBeLessThanOrEqual(3);
    expect(plan.effectiveBeatSec).toBeGreaterThanOrEqual(0.34);
    const short = planFormatBeatPacing({
      count: 4, requestedBeatSec: 0.5, totalSec: 2.5 });
    expect(short.mode).toBe('requested');
    expect(short.effectiveBeatSec).toBe(0.5);
  });

  test('pip 45s splice: flashes span window, no restart in chunk 2', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'pip_zoom_photo',
      assetIds: ['a0', 'a1', 'a2', 'a3'],
      placement: { mode: 'full_reel' },
      formatPlan: { photosBuyerOwned: true, flashSec: 0.5 },
    }, longOpts);
    expect(r.applied).toBe(true);
    expect(r.pacingPlan?.mode).toBe('distributed_long_window');
    expect(r.pacingPlan?.beatStartsSec).toEqual([0, 10.267, 20.533, 30.8]);
    // Chunk 2 offset 22.5: photo 3 window [30.8,41.067) local 8.3..18.567
    expect(r.filterGraph).toContain('between(t,8.3,18.567)');
    expect(r.disclosures.join(' ')).toContain('Beat pacing plan');
    expect(r.disclosures.join(' ')).toContain('distribute across the full window');
  });

  test('manga 45s splice: reveals spread, last reveal late', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'manga_panel',
      assetIds: ['a0', 'a1', 'a2', 'a3'],
      placement: { mode: 'full_reel' },
      formatPlan: { artBuyerOwned: true, beatSec: 0.5 },
    }, longOpts);
    expect(r.applied).toBe(true);
    expect(r.pacingPlan?.effectiveBeatSec).toBe(10.267);
    expect(r.filterGraph).toContain("enable='gte(t+22.5,30.8)'");
    expect(r.filterGraph).toContain("enable='gte(t+0,20.533)'");
  });

  test('bars 45s: steps divide full window with final hold', () => {
    const r = buildSortedBarSeam({
      rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 },
        { label: 'Gamma', value: 3 }, { label: 'Delta', value: 4 }],
      sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15',
      durationSec: 22.5, timelineOffsetSec: 22.5, timelineDurationSec: 45,
    });
    expect(r.ok).toBe(true);
    expect(r.pacingPlan?.mode).toBe('distributed_long_window');
    expect(r.pacingPlan?.effectiveBeatSec).toBe(9);
    expect(r.pacingPlan?.beatStartsSec).toEqual([0, 9, 18, 27]);
    expect(r.pacingPlan?.finalHoldSec).toBe(9);
    expect(r.pacingPlan?.flashesPerSec).toBeLessThanOrEqual(3);
    expect(r.disclosures.join(' ')).toContain('Beat pacing plan');
  });

  test('segment builders keep global schedule (no restart)', () => {
    const pip = buildPipZoomPhotoSeam({
      photoCount: 4, photosBuyerOwned: true, flashSec: 0.5,
      durationSec: 22.5, timelineOffsetSec: 22.5, timelineDurationSec: 45,
    });
    expect(pip.ok).toBe(true);
    expect(pip.filterGraph).toContain('between(t,8.3,18.567)');
    const manga = buildMangaPanelSeam({
      panelCount: 4, artBuyerOwned: true, beatSec: 0.5,
      durationSec: 22.5, timelineOffsetSec: 22.5, timelineDurationSec: 45,
    });
    expect(manga.ok).toBe(true);
    expect(manga.filterGraph).toContain("enable='gte(t+22.5,30.8)'");
  });

  test('flash floor still blocks sub-0.34 requested pace', () => {
    const r = buildPipZoomPhotoSeam({
      photoCount: 4, photosBuyerOwned: true, flashSec: 0.1,
      durationSec: 22.5, timelineOffsetSec: 0, timelineDurationSec: 45,
    });
    expect(r.ok).toBe(false);
  });
});

describe('caption backing edge by design + contrast gates', () => {
  test('backing alpha floor passes WCAG contrast on bright stock', () => {
    // Hard backing edge is intentional (sized to text); contrast
    // gates must still pass at the enforced alpha floor/defaults.
    for (const scrim of [0, 0.3, 0.35, 0.58, 0.85, 1]) {
      const alpha = captionBackingAlpha(scrim);
      expect(alpha).toBeGreaterThanOrEqual(MIN_CAPTION_BACKING_ALPHA);
      expect(captionBandContrastRatio(alpha)).toBeGreaterThanOrEqual(4.5);
    }
    expect(captionBandContrastRatio(0.3)).toBeLessThan(4.5);
  });
});
