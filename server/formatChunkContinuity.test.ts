// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { planFormatSeamSplice } from './formatSeamSplice';
import {
  buildPipZoomPhotoSeam, buildMangaPanelSeam, buildSortedBarSeam,
} from './formatRenderSeams';

const longOpts = {
  inputOffset: 0, totalDurationSec: 45, assetCount: 4,
  sceneDurationsSec: Array(15).fill(3),
};

describe('chunk beat continuity (global timeline, no restart)', () => {
  test('pip 45s: second chunk flashes/zoom continue globally', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'pip_zoom_photo',
      assetIds: ['a0', 'a1', 'a2', 'a3'],
      placement: { mode: 'full_reel' },
      formatPlan: { photosBuyerOwned: true, flashSec: 0.5 },
    }, longOpts);
    expect(r.applied).toBe(true);
    expect(r.chunks.length).toBe(2);
    // Chunk 2 (offset 22.5s = frame 675): background zoom phase
    // continues at global frame 675, not restarted at 1.0.
    expect(r.filterGraph).toContain('on+676');
    // Long-window pacing (15 Dec): flash 2s requested over 45s
    // distributes to 10.267s beats; chunk 2 (offset 22.5) carries
    // photo 2 mid-window and photo 3 at local 8.25s — no restart.
    expect(r.pacingPlan?.effectiveBeatSec).toBe(10.267);
    expect(r.filterGraph).toContain('between(t,8.3,18.567)');
    expect(r.disclosures.join(' ')).toContain('no restart');
  });

  test('pip segment mid-flash: zoom phase + local window clipped', () => {
    // Global timeline 4s, segment [1.25, 2.25): photo 2 flash
    // [1.0,1.5) is mid-flight at segment start (phase 0.25s=7.5f
    // -> frame grid 8), photo 3 flash [1.5,2.0) starts local 0.25.
    const r = buildPipZoomPhotoSeam({
      photoCount: 4, photosBuyerOwned: true, flashSec: 0.5,
      durationSec: 1, timelineOffsetSec: 1.2, timelineDurationSec: 4,
    });
    expect(r.ok).toBe(true);
    expect(r.filterGraph).toContain('between(t,-0.2,0.3)');
    expect(r.filterGraph).toContain('between(t,0.3,0.8)');
  });

  test('manga 45s: reveals use global beat, chunk 2 stays revealed', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'manga_panel',
      assetIds: ['a0', 'a1', 'a2', 'a3'],
      placement: { mode: 'full_reel' },
      formatPlan: { artBuyerOwned: true, beatSec: 0.5 },
    }, longOpts);
    expect(r.applied).toBe(true);
    // Long-window pacing: beat 2s requested over 45s distributes
    // to 10.267s reveals (0/10.267/20.533/30.8); chunk 2 keeps
    // the global schedule — last panel reveals at global 30.8.
    expect(r.pacingPlan?.effectiveBeatSec).toBe(10.267);
    expect(r.filterGraph).toContain("enable='gte(t+22.5,30.8)'");
    expect(r.filterGraph).toContain("enable='gte(t+0,20.533)'");
  });

  test('manga segment before later beats keeps global schedule', () => {
    const r = buildMangaPanelSeam({
      panelCount: 4, artBuyerOwned: true, beatSec: 0.5,
      durationSec: 1, timelineOffsetSec: 0.75, timelineDurationSec: 4,
    });
    expect(r.ok).toBe(true);
    expect(r.filterGraph).toContain("enable='gte(t+0.75,1.5)'");
  });

  test('bars 40s: step divides global window, labels clipped', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'sorted_bar_reveal',
      placement: { mode: 'full_reel' },
      formatPlan: {
        durationSec: 40,
        rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 }],
        sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15',
      },
    }, longOpts);
    expect(r.applied).toBe(true);
    // Global step = 40/3 = 13.333s; chunk 2 offset 20s.
    expect(r.filterGraph).toContain("enable='gte(t+20,13.333)'");
    // Beta label (global 13.333) already revealed in chunk 2:
    // its chunk-2 event starts at the chunk boundary 20.00, and
    // no label event restarts the reveal inside chunk 2.
    expect(r.assDocument).toContain('0:00:20.00');
    expect(r.assDocument).not.toContain('0:00:33.33');
  });

  test('bars segment ASS: future label waits, past label present', () => {
    const r = buildSortedBarSeam({
      rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 },
        { label: 'Gamma', value: 3 }],
      sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15',
      durationSec: 10, timelineOffsetSec: 10, timelineDurationSec: 40,
    });
    expect(r.ok).toBe(true);
    // Sorted Alpha/Gamma/Beta, global step 10s: Alpha+Gamma
    // revealed by offset, Beta at global 20 = segment end.
    expect(r.assDocument).toContain('Alpha');
    expect(r.assDocument).toContain('Gamma');
    expect(r.assDocument).not.toContain('Beta');
  });

  test('corrupt timeline fails closed, no echo', () => {
    const r = buildMangaPanelSeam({
      panelCount: 4, artBuyerOwned: true, beatSec: 0.5,
      durationSec: 2, timelineOffsetSec: 39, timelineDurationSec: 40,
    });
    expect(r.ok).toBe(false);
    expect(r.filterGraph).toBeNull();
    const nan = buildPipZoomPhotoSeam({
      photoCount: 2, photosBuyerOwned: true, flashSec: 0.5,
      durationSec: 2, timelineOffsetSec: Number.NaN,
    });
    expect(nan.ok).toBe(false);
  });
});

describe('manga/depth caption-band split variant', () => {
  test('manga split_reserve variant applied + disclosed', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'manga_panel',
      assetIds: ['a1', 'a2'],
      formatPlan: { artBuyerOwned: true, beatSec: 0.5,
        captionBandMode: 'split_reserve' },
    }, { inputOffset: 0, totalDurationSec: 4, assetCount: 2,
      sceneDurationsSec: [2, 2] });
    expect(r.applied).toBe(true);
    expect(r.captionBandMode).toBe('split_reserve');
    expect(r.disclosures.join(' ')).toContain('Split-reserve variant');
    expect(r.disclosures.join(' ')).toContain('interrupted by the band');
  });

  test('depth split variant; forcing full-frame over captions blocks', () => {
    const depth = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'depth_transition',
      formatPlan: { durationSec: 0.6, strength: 0.5,
        depthAvailable: true, captionBandMode: 'split_reserve' },
    }, { inputOffset: 0, totalDurationSec: 4, assetCount: 0,
      sceneDurationsSec: [2, 2] });
    expect(depth.applied).toBe(true);
    expect(depth.captionBandMode).toBe('split_reserve');
    const forced = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'sorted_bar_reveal',
      formatPlan: {
        rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 }],
        sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15',
        captionBandMode: 'full_frame_disclosed',
      },
    }, { inputOffset: 0, totalDurationSec: 4, assetCount: 0,
      sceneDurationsSec: [2, 2] });
    expect(forced.applied).toBe(false);
    const junk = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'manga_panel',
      assetIds: ['a1', 'a2'],
      formatPlan: { artBuyerOwned: true, captionBandMode: 'whatever' },
    }, { inputOffset: 0, totalDurationSec: 4, assetCount: 2,
      sceneDurationsSec: [2, 2] });
    expect(junk.applied).toBe(false);
    expect(JSON.stringify(junk)).not.toContain('whatever');
  });

  test('relight split disclosure carries feather note', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'relight_pass',
      formatPlan: { style: 'golden_hour', disclosed: true },
    }, { inputOffset: 0, totalDurationSec: 4, assetCount: 0,
      sceneDurationsSec: [2, 2] });
    expect(r.applied).toBe(true);
    expect(r.disclosures.join(' ')).toContain('feathers across both band edges');
  });
});
