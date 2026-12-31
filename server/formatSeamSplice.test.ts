// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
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

import {
  planFormatSeamSplice, remapFormatSeamGraph, selectFormatSeam,
} from './formatSeamSplice';
import { verifyFormatSeamGraph } from './formatRenderSeams';
import { renderRunToServerMp4 } from './serverRender';

const opts = { inputOffset: 5, totalDurationSec: 4, assetCount: 0 };

describe('format seam selection + approval gate', () => {
  test('auto by niche/goal; override preserved over plan/auto', () => {
    expect(selectFormatSeam({ niche: 'finance data', goal: 'rank compare' }))
      .toEqual({ format: 'sorted_bar_reveal', source: 'auto', blocks: [] });
    expect(selectFormatSeam({
      niche: 'finance data', userOverrideFormat: 'relight_pass',
      formatPlan: { format: 'manga_panel' },
    }).source).toBe('user_override');
    expect(selectFormatSeam({ niche: 'cooking', goal: 'tasty' }).format).toBeNull();
  });
  test('invalid override / screened niche blocks, never substituted/echoed', () => {
    const bad = selectFormatSeam({ userOverrideFormat: 'movie=/etc/passwd' });
    expect(bad.format).toBeNull();
    expect(bad.blocks.join(' ')).not.toContain('/etc/passwd');
    const screened = selectFormatSeam({ niche: 'guaranteed returns 9876543210' });
    expect(screened.blocks.length).toBe(1);
    expect(JSON.stringify(screened)).not.toContain('9876543210');
  });
  test('unapproved supplied format blocks; plan fail blocks screened', () => {
    const unapproved = planFormatSeamSplice(
      { niche: 'data rank', formatPlan: { rows: [] } }, opts);
    expect(unapproved.applied).toBe(false);
    expect(unapproved.blocks.join(' ')).toContain('not human-approved');
    const screened = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'diegetic_wall_text',
      formatPlan: { titleText: 'guaranteed returns, call 9876543210' },
    }, opts);
    expect(screened.applied).toBe(false);
    expect(screened.filterGraph).toBeNull();
    expect(JSON.stringify(screened)).not.toContain('9876543210');
  });
  test('getter input fails closed', () => {
    const evil = {};
    Object.defineProperty(evil, 'approved', {
      get() { throw new Error('guaranteed 9876543210'); },
    });
    const r = planFormatSeamSplice(evil, opts);
    expect(r.applied).toBe(false);
    expect(JSON.stringify(r)).not.toContain('9876543210');
  });
  test('remap is label-only; original graph passes allowlist', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'sorted_bar_reveal',
      formatPlan: {
        rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 }],
        sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15',
        licenceNote: 'caller data, not cleared',
      },
    }, opts);
    expect(r.applied).toBe(true);
    expect(r.filterGraph!.endsWith('[vfmtout]')).toBe(true);
    expect(r.assDocument).toContain('Source: Synthetic fixture');
    expect(r.humanApprovalRequired).toBe(true);
    expect(r.licenceCleared).toBe(false);
    expect(remapFormatSeamGraph('[0:v]scale=w=1080:h=1920[bg];[bg]format=yuv420p[vout]', 7))
      .toBe('[7:v]scale=w=1080:h=1920[fmt_bg];[fmt_bg]format=yuv420p[vfmtout]');
    expect(verifyFormatSeamGraph('[0:v]movie=/etc/passwd[vout]').ok).toBe(false);
  });
  test('window longer than reel blocks', () => {
    const r = planFormatSeamSplice({
      approved: true, userOverrideFormat: 'relight_pass',
      formatPlan: { style: 'window_soft', disclosed: true, durationSec: 9 },
    }, opts);
    expect(r.applied).toBe(false);
    expect(r.blocks.join(' ')).toContain('does not fit');
  });
});

const creatorId = `synthetic-fmtseam-${process.pid}`;
const scene = (n: number) => ({
  sceneNumber: n, durationSec: 2, visualSourceType: 'text_card',
  visualDescription: 'synthetic', onScreenCaption: `synthetic caption ${n}`,
  voiceoverLine: 'Synthetic voice line.', soundCue: 'none',
  safeZoneNote: 'center', transitionIn: 'crossfade',
  captionAnimation: 'word_stagger',
});
const run = { id: 'fmtseam-run', title: 'synthetic', scenes: [scene(1), scene(2)] } as never;

describe('format seam splice end-to-end (synthetic)', () => {
  test.skipIf(!hasFfmpeg)('sorted bars + ASS splice renders through pipeline', async () => {
    const workspace = { id: creatorId, materials: [] } as never;
    try {
      const rendered = await renderRunToServerMp4({
        workspace, run, width: 540, height: 960,
        formatSeam: {
          approved: true, niche: 'finance data', goal: 'rank compare',
          formatPlan: {
            rows: [{ label: 'Alpha', value: 2 }, { label: 'Beta', value: 5 }],
            sourceLabel: 'Synthetic fixture', sourceDate: '2026-12-15',
          },
        },
      });
      expect(rendered.formatSeam?.applied).toBe(true);
      expect(rendered.formatSeam?.format).toBe('sorted_bar_reveal');
      expect(rendered.formatSeam?.selectionSource).toBe('auto');
      expect(rendered.presetsUsed).toContain('format_sorted_bar_reveal@opening');
      // 20 Dec panel: format variant folds into the canonical
      // rpf-<32 hex> stamp (verbatim suffixes read malformed).
      expect(rendered.planFingerprint).toMatch(/^rpf-[0-9a-f]{32}$/);
      expect(rendered.qa.planStampVerified).toBe(true);
      expect(rendered.qa.width).toBe(540);
      expect(rendered.qa.notes.join(' ')).toContain('spliced over opening');
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId),
        { recursive: true, force: true });
    }
  }, 120_000);

  test('unapproved / plan-fail refuse before encoding', async () => {
    const workspace = { id: creatorId, materials: [] } as never;
    await expect(renderRunToServerMp4({
      workspace, run, width: 540, height: 960,
      formatSeam: { userOverrideFormat: 'relight_pass',
        formatPlan: { style: 'window_soft', disclosed: true } },
    })).rejects.toThrow(/Format-seam gate refused.*not human-approved/);
    await expect(renderRunToServerMp4({
      workspace, run, width: 540, height: 960,
      formatSeam: { approved: true, userOverrideFormat: 'sorted_bar_reveal',
        formatPlan: { rows: [{ label: 'A', value: 1 }, { label: 'B', value: 2 }] } },
    })).rejects.toThrow(/Format-seam gate refused/);
  });

  test.skipIf(!hasFfmpeg)('pip with buyer asset files renders; missing asset blocks', async () => {
    const imgDir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'images');
    fs.mkdirSync(imgDir, { recursive: true });
    const materials = [0, 1, 2].map((i) => {
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi',
        '-i', `color=c=0x${['334455', '553344', '445533'][i]}:s=540x960`,
        '-frames:v', '1', path.join(imgDir, `photo${i}.png`)]);
      return { id: `photo${i}`, mediaUrl: `/api/creators/${creatorId}/images/photo${i}.png` };
    });
    const workspace = { id: creatorId, materials } as never;
    try {
      const rendered = await renderRunToServerMp4({
        workspace, run, width: 540, height: 960,
        formatSeam: {
          approved: true, userOverrideFormat: 'pip_zoom_photo',
          assetIds: ['photo0', 'photo1', 'photo2'],
          formatPlan: { photosBuyerOwned: true, flashSec: 0.5,
            licenceNote: 'synthetic buyer photos' },
        },
      });
      expect(rendered.formatSeam?.applied).toBe(true);
      expect(rendered.formatSeam?.inputCount).toBe(3);
      await expect(renderRunToServerMp4({
        workspace, run, width: 540, height: 960,
        formatSeam: {
          approved: true, userOverrideFormat: 'pip_zoom_photo',
          assetIds: ['photo0', 'missing1', 'photo2'],
          formatPlan: { photosBuyerOwned: true, flashSec: 0.5 },
        },
      })).rejects.toThrow(/no verified local file/);
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId),
        { recursive: true, force: true });
    }
  }, 120_000);
});
