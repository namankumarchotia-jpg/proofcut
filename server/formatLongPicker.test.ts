// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { planFormatSeamSplice } from './formatSeamSplice';
import { buildPipZoomPhotoSeam } from './formatRenderSeams';
import {
  planFormatChunks, FORMAT_CAPTION_BAND_MODE,
} from '../src/lib/formatPlacement';

describe('format chunking >30s', () => {
  test('balanced frame-aligned chunks sum exactly, each <=30s', () => {
    const chunks = planFormatChunks(45);
    expect(chunks?.length).toBe(2);
    expect(chunks?.reduce((a, c) => a + c.durationSec, 0)).toBe(45);
    for (const c of chunks ?? []) expect(c.durationSec).toBeLessThanOrEqual(30);
    expect(planFormatChunks(30)?.length).toBe(1);
    expect(planFormatChunks(0)).toBeNull();
    expect(planFormatChunks(Number.NaN)).toBeNull();
    expect(planFormatChunks(3601)).toBeNull();
  });

  test('full-reel 45s relight chunks, concat graph, seamless boundary', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'relight_pass',
      placement: { mode: 'full_reel' },
      formatPlan: { style: 'window_soft', disclosed: true },
    }, {
      inputOffset: 3, totalDurationSec: 45, assetCount: 0,
      sceneDurationsSec: Array(15).fill(3),
    });
    expect(r.applied).toBe(true);
    expect(r.durationSec).toBe(45);
    expect(r.endSec).toBe(45);
    expect(r.chunks.length).toBe(2);
    expect(r.filterGraph).toContain('concat=n=2:v=1:a=0[vfmtout]');
    expect(r.filterGraph).toContain('[vfmtc0]');
    expect(r.disclosures.join(' ')).toContain('chunked into 2 seamless segments');
    // Base footage continues: second segment trims from 22.5s.
    expect(r.filterGraph).toContain('trim=start=22.5:end=45');
  });

  test('explicit >30s plan chunks inside placement; screened still blocks', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'sorted_bar_reveal',
      placement: { mode: 'full_reel' },
      formatPlan: {
        durationSec: 40,
        rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 }],
        sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15',
      },
    }, {
      inputOffset: 0, totalDurationSec: 45, assetCount: 0,
      sceneDurationsSec: Array(15).fill(3),
    });
    expect(r.applied).toBe(true);
    expect(r.durationSec).toBe(40);
    expect(r.chunks.length).toBe(2);
    // ASS merged across chunks with shifted second-segment events.
    expect(r.assDocument).toContain('0:00:20.00');
    const screened = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'diegetic_wall_text',
      placement: { mode: 'full_reel' },
      formatPlan: { titleText: 'guaranteed returns, call 9876543210' },
    }, {
      inputOffset: 0, totalDurationSec: 45, assetCount: 0,
      sceneDurationsSec: Array(15).fill(3),
    });
    expect(screened.applied).toBe(false);
    expect(JSON.stringify(screened)).not.toContain('9876543210');
  });
});

describe('caption-band footage modes', () => {
  test('split vs full-frame disclosed per format', () => {
    expect(FORMAT_CAPTION_BAND_MODE.sorted_bar_reveal).toBe('split_reserve');
    expect(FORMAT_CAPTION_BAND_MODE.pip_zoom_photo).toBe('split_reserve');
    expect(FORMAT_CAPTION_BAND_MODE.manga_panel).toBe('full_frame_disclosed');
    expect(FORMAT_CAPTION_BAND_MODE.depth_transition).toBe('full_frame_disclosed');
    const manga = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'manga_panel',
      assetIds: ['a1', 'a2'],
      formatPlan: { artBuyerOwned: true, beatSec: 0.5 },
    }, { inputOffset: 0, totalDurationSec: 4, assetCount: 2,
      sceneDurationsSec: [2, 2] });
    expect(manga.captionBandMode).toBe('full_frame_disclosed');
    expect(manga.disclosures.join(' ')).toContain('full-frame including the caption band');
  });

  test('pip window above caption band', () => {
    const r = buildPipZoomPhotoSeam({
      photoCount: 3, photosBuyerOwned: true, flashSec: 0.5,
    });
    expect(r.ok).toBe(true);
    expect(r.filterGraph).toContain('s=450x800');
    expect(r.filterGraph).toContain('overlay=x=315:y=40');
    expect(r.disclosures.join(' ')).toContain('above the reserved caption band');
  });
});

describe('per-asset picker declarations', () => {
  const base = {
    approved: true, userOverrideFormat: 'pip_zoom_photo',
    assetIds: ['photo2', 'photo0'],
    formatPlan: { photosBuyerOwned: true, flashSec: 0.5 },
  };
  const opts = { inputOffset: 0, totalDurationSec: 4, assetCount: 2,
    sceneDurationsSec: [2, 2] };

  test('ordered declarations pass, licences verbatim never cleared', () => {
    const r = planFormatSeamSplice({
      ...base,
      assetDeclarations: [
        { id: 'photo2', buyerOwned: true, licence: 'CC BY 4.0' },
        { id: 'photo0', buyerOwned: true, licence: 'licence unknown' },
      ],
    }, opts);
    expect(r.applied).toBe(true);
    expect(r.assetDeclarations.map((d) => d.id)).toEqual(['photo2', 'photo0']);
    expect(r.disclosures.join(' ')).toContain('#1 CC BY 4.0');
    expect(r.licenceCleared).toBe(false);
  });

  test('mismatch / undeclared / screened licence block, no echo', () => {
    const mismatch = planFormatSeamSplice({
      ...base,
      assetDeclarations: [
        { id: 'photo0', buyerOwned: true },
        { id: 'photo2', buyerOwned: true },
      ],
    }, opts);
    expect(mismatch.applied).toBe(false);
    const undeclared = planFormatSeamSplice({
      ...base,
      assetDeclarations: [
        { id: 'photo2', buyerOwned: true },
        { id: 'photo0', buyerOwned: false },
      ],
    }, opts);
    expect(undeclared.applied).toBe(false);
    expect(undeclared.blocks.join(' ')).toContain('declared buyer-owned');
    const screened = planFormatSeamSplice({
      ...base,
      assetDeclarations: [
        { id: 'photo2', buyerOwned: true, licence: 'call 9876543210' },
        { id: 'photo0', buyerOwned: true },
      ],
    }, opts);
    expect(screened.applied).toBe(false);
    expect(JSON.stringify(screened)).not.toContain('9876543210');
  });
});
