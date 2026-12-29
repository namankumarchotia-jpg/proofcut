import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  buildYtDlpDownloadArgs,
  CLIP_DOWNLOAD_MAX_MS,
  defaultSpawn,
  downloadClipWithYtDlp,
  MAX_VIDEO_DOWNLOAD_BYTES,
} from './videoSourcing';
import {
  SOURCING_PER_SCENE_YOUTUBE_BUDGET_MS,
  SOURCING_PREMISE_BUDGET_MS,
  SOURCING_TOTAL_BUDGET_MS,
} from './sourcingDeadline';
import { createQuotaBudget } from './quotaBudget';
import {
  nextCellGenerationFloor,
  PANEL_CELL_GENERATION_BUDGET,
  PANEL_CELL_VISION_BUDGET,
  PANEL_DAY_CAPS,
  PANEL_DAY_RESERVE,
  panelDayEnv,
  panelReserveCheck,
} from './panelQuota';

describe('16 Dec premise download cap', () => {
  it('args: <=720p, 25M, section only, bounded retries/socket', () => {
    const args = buildYtDlpDownloadArgs({
      url: 'https://www.youtube.com/watch?v=abc123',
      outputTemplate: '/tmp/out.%(ext)s',
      sectionStartSec: 2,
      sectionDurationSec: 3.5,
    });
    const format = args[args.indexOf('-f') + 1];
    assert.match(format, /height<=720/);
    assert.doesNotMatch(format, /1080/);
    assert.ok(args.includes('25M'));
    assert.equal(args[args.indexOf('--download-sections') + 1], '*2-5.5');
    assert.equal(args[args.indexOf('--socket-timeout') + 1], '15');
    assert.equal(args[args.indexOf('--fragment-retries') + 1], '1');
    assert.ok(args.includes('--no-part'));
    assert.throws(
      () => buildYtDlpDownloadArgs({
        url: 'https://www.youtube.com/watch?v=abc123',
        outputTemplate: '/tmp/out.%(ext)s',
        sectionStartSec: 0,
        sectionDurationSec: 999,
      }),
      /section is corrupt/
    );
  });

  it('sourcing never blocks a cell over 120s', () => {
    assert.equal(SOURCING_TOTAL_BUDGET_MS, 120_000);
    assert.equal(SOURCING_PREMISE_BUDGET_MS, 75_000);
    assert.equal(SOURCING_PER_SCENE_YOUTUBE_BUDGET_MS, 45_000);
    assert.equal(CLIP_DOWNLOAD_MAX_MS, 60_000);
  });

  it('hanging spawn ignoring timeout: hard cap returns, partial cleaned', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-cap-'));
    const dest = path.join(dir, 'youtube-scene1-abc.mp4');
    const started = Date.now();
    const result = await downloadClipWithYtDlp({
      ytDlpPath: 'yt-dlp',
      url: 'https://www.youtube.com/watch?v=abc123',
      destPath: dest,
      sectionStartSec: 2,
      sectionDurationSec: 3,
      maxDownloadMs: 300,
      spawnImpl: async () => {
        fs.writeFileSync(`${dest}.part`, Buffer.alloc(1024));
        await new Promise((r) => setTimeout(r, 10_000));
        return { code: 0, stdout: '', stderr: '' };
      },
    });
    assert.ok(Date.now() - started < 3_000, 'returned at hard cap, not spawn end');
    assert.equal(result.ok, false);
    assert.equal(result.timedOut, true);
    assert.match(result.note, /partial cleaned up/);
    assert.equal(fs.existsSync(`${dest}.part`), false);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('oversize partial aborts and cleans up', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-cap-'));
    const dest = path.join(dir, 'youtube-scene1-big.mp4');
    const result = await downloadClipWithYtDlp({
      ytDlpPath: 'yt-dlp',
      url: 'https://www.youtube.com/watch?v=abc123',
      destPath: dest,
      maxDownloadMs: 10_000,
      spawnImpl: async (_cmd, _args, opts) => {
        fs.writeFileSync(dest, Buffer.alloc(MAX_VIDEO_DOWNLOAD_BYTES + 1));
        await new Promise((r) => {
          opts?.signal?.addEventListener('abort', () => r(undefined), { once: true });
          setTimeout(r, 5_000);
        });
        return { code: -1, stdout: '', stderr: '', timedOut: true };
      },
    });
    assert.equal(result.ok, false);
    assert.match(result.note, /25 MB cap; partial cleaned up/);
    assert.equal(fs.existsSync(dest), false);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('defaultSpawn resolves on timeout even when grandchild holds pipes', async () => {
    const started = Date.now();
    const result = await defaultSpawn(
      process.execPath,
      ['-e', "require('child_process').spawn(process.execPath,['-e','setTimeout(()=>{},10000)'],{stdio:'inherit'}); setTimeout(()=>{},10000);"],
      { timeoutMs: 300 }
    );
    assert.ok(Date.now() - started < 3_000);
    assert.equal(result.timedOut, true);
  });
});

describe('16 Dec panel reserve arithmetic', () => {
  it('caps sum to 19 + reserve 1 = 20, generation/vision fund 2 cells', () => {
    const sum = (Object.values(PANEL_DAY_CAPS) as number[]).reduce((a, b) => a + b, 0);
    assert.equal(sum, 19);
    assert.equal(sum + PANEL_DAY_RESERVE, 20);
    assert.equal(PANEL_DAY_CAPS.generation, PANEL_CELL_GENERATION_BUDGET * 2);
    // Premise + stock + eyes = 3/cell (18 Dec blind-cell fix).
    assert.equal(PANEL_DAY_CAPS.vision, PANEL_CELL_VISION_BUDGET * 2);
    assert.equal(panelDayEnv().PROOFCUT_QUOTA_GENERATION_CAP, '8');
    assert.equal(panelDayEnv().PROOFCUT_QUOTA_VISION_CAP, '4');
  });

  it('fresh day passes 2 cells; after cell1 burn 4, cell2 still passes', () => {
    const quota = createQuotaBudget({
      stateFile: null,
      config: {
        totalDaily: 20,
        reserve: PANEL_DAY_RESERVE,
        caps: { ...PANEL_DAY_CAPS },
      },
    });
    assert.equal(panelReserveCheck(quota.snapshot(), 2).ok, true);
    // Cell 1 actual 16 Dec burn: grounding + script x2 + repair.
    for (let i = 0; i < 4; i++) {
      assert.equal(
        quota.trySpend('generation', 1, undefined, {
          protectRemaining: 4,
          protectLabel: 'next panel cell',
        }).allowed,
        true
      );
    }
    // A 5th generation spend in cell 1 denies: next cell protected.
    assert.equal(
      quota.trySpend('generation', 1, undefined, {
        protectRemaining: 4,
        protectLabel: 'next panel cell',
      }).allowed,
      false
    );
    quota.trySpend('critique');
    // Cell 1 vision burn: stock + eyes (premise dropped 21 Dec).
    quota.trySpend('vision');
    quota.trySpend('vision');
    quota.trySpend('stt');
    const check = panelReserveCheck(quota.snapshot(), 1);
    assert.equal(check.ok, true, check.reasons.join('; '));
  });

  it('today-shaped ledger (gen remaining 2) fails honestly', () => {
    const quota = createQuotaBudget({
      stateFile: null,
      config: { totalDaily: 20, reserve: PANEL_DAY_RESERVE, caps: { ...PANEL_DAY_CAPS } },
    });
    for (let i = 0; i < 6; i++) quota.trySpend('generation');
    const check = panelReserveCheck(quota.snapshot(), 1);
    assert.equal(check.ok, false);
    assert.match(check.reasons.join('; '), /generation remaining 2 < required 4/);
  });

  it('next-cell floor env bounded, corrupt = 0', () => {
    assert.equal(nextCellGenerationFloor({ PROOFCUT_PANEL_NEXT_CELL_GENERATION_FLOOR: '4' } as NodeJS.ProcessEnv), 4);
    assert.equal(nextCellGenerationFloor({ PROOFCUT_PANEL_NEXT_CELL_GENERATION_FLOOR: '99' } as NodeJS.ProcessEnv), 0);
    assert.equal(nextCellGenerationFloor({} as NodeJS.ProcessEnv), 0);
  });
});
