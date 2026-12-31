/**
 * Blocker B — YouTube/premise-clip downloading lane is OFF by
 * default in agency AND personal mode (reference-link only).
 * Only the creator's exact explicit opt-in enables a rung;
 * premise and generic opt-ins are separate; a corrupt mode
 * fails closed even with an opt-in. Mock/unit only: injected
 * rungs + empty stock fetch, no live network.
 */
import assert from 'node:assert/strict';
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
import { describe, it } from 'node:test';
import { sourceRealVisualsForScenes } from './stockMedia';
import { resolveYouTubeDownloadLane } from './videoSourcing';
import type { AssetProvenance, CreatorWorkspace, ReelScene } from '../src/types/studio';

describe('blocker B lane resolver', () => {
  it('default off in agency, personal and omitted mode', () => {
    for (const mode of ['agency', 'personal', undefined, null]) {
      const d = resolveYouTubeDownloadLane({ mode });
      assert.equal(d.enabled, false, String(mode));
      assert.equal(d.source, 'opt_in_required');
      assert.match(d.reason, /reference-link only/);
    }
    assert.equal(resolveYouTubeDownloadLane({}).mode, 'agency');
  });

  it('exact explicit opt-in enables in both modes; explicit off preserved', () => {
    assert.equal(resolveYouTubeDownloadLane({ mode: 'agency', explicit: true }).enabled, true);
    assert.equal(resolveYouTubeDownloadLane({ mode: 'personal', explicit: true }).enabled, true);
    const off = resolveYouTubeDownloadLane({ mode: 'personal', explicit: false });
    assert.equal(off.enabled, false);
    assert.equal(off.source, 'explicit_off');
  });

  it('non-boolean opt-in and corrupt mode fail closed', () => {
    for (const explicit of ['true', 1, {}, [true]]) {
      assert.equal(
        resolveYouTubeDownloadLane({ mode: 'agency', explicit }).enabled, false,
        JSON.stringify(explicit),
      );
    }
    for (const mode of ['Personal', 'AGENCY', 'agency ', '', 1, {}]) {
      const d = resolveYouTubeDownloadLane({ mode, explicit: true });
      assert.equal(d.enabled, false, JSON.stringify(mode));
      assert.equal(d.corruptMode, true);
      assert.equal(d.mode, 'agency');
      assert.equal(d.source, 'corrupt_mode');
    }
  });
});

describe('blocker B stockMedia rungs', { skip: ffmpegSkip }, () => {
  const clipDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-yt-optin-'));
  const clipPath = path.join(clipDir, 'clip.mp4');
  execFileSync(
    'ffmpeg',
    ['-y', '-f', 'lavfi', '-i', 'color=c=black:s=64x64:d=1:r=10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', clipPath],
    { stdio: 'ignore', timeout: 30_000 },
  );
  const emptyStockFetch = (async () =>
    new Response(JSON.stringify({ hits: [], results: [] }), { status: 200 })) as unknown as typeof fetch;

  let wsCounter = 0;
  function scene(sceneNumber: number): ReelScene {
    return {
      sceneNumber, durationSec: 3, visualSourceType: 'licensed_stock',
      visualDescription: 'passbook balance', onScreenCaption: 'cash dying',
      voiceoverLine: 'cash dying', soundCue: '', safeZoneNote: '',
      concreteNouns: ['passbook'],
    } as ReelScene;
  }
  function ytAsset(wsId: string, name: string): AssetProvenance {
    const mediaDir = path.resolve(process.cwd(), 'data', 'creators', wsId, 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.copyFileSync(clipPath, path.join(mediaDir, name));
    return {
      id: `asset-${name}`, title: 'Mock YouTube clip', kind: 'stock_fallback',
      origin: 'third_party_reference',
      source: 'YouTube Video (https://www.youtube.com/watch?v=mock1)',
      creatorCredit: 'Mock Channel', licence: 'licence unknown',
      commercialAllowed: false, addedAt: new Date().toISOString(),
      mediaUrl: `/api/creators/${wsId}/media/${name}`, mediaKind: 'video',
      sourcePageUrl: 'https://www.youtube.com/watch?v=mock1',
      tags: ['youtube_video', 'third_party_reference'],
    } as AssetProvenance;
  }

  async function run(over: Record<string, unknown>, sceneCount = 2) {
    wsCounter += 1;
    const id = `test-ws-yt-optin-${wsCounter}`;
    const calls = { premise: 0, generic: 0 };
    try {
      const out = await sourceRealVisualsForScenes({
        workspace: { id, materials: [] } as unknown as CreatorWorkspace,
        scenes: Array.from({ length: sceneCount }, (_, i) => scene(i + 1)),
        reelTitle: 'Savings',
        premiseHook: { query: 'savings bank', hookText: '5 savings verdicts' },
        fetchImpl: emptyStockFetch,
        premiseRung: async () => {
          calls.premise += 1;
          return { asset: ytAsset(id, 'premise-mock.mp4'), note: 'Scene 1: premise clip sourced; licence unknown.' };
        },
        youtubeRung: async (args: { sceneNumber: number }) => {
          calls.generic += 1;
          return {
            asset: ytAsset(id, `youtube-scene${args.sceneNumber}-mock.mp4`),
            note: `Scene ${args.sceneNumber}: YouTube clip sourced; licence unknown.`,
          };
        },
        ...over,
      } as Parameters<typeof sourceRealVisualsForScenes>[0]);
      return { out, calls };
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', id), { recursive: true, force: true });
    }
  }

  it('default agency run: zero downloads, zero licence-unknown assets from the lane', async () => {
    const { out, calls } = await run({ mode: 'agency' });
    assert.deepEqual(calls, { premise: 0, generic: 0 });
    assert.equal(out.fetchedAssets.filter((a) => a.licence === 'licence unknown').length, 0);
    assert.ok(!out.providersUsed.includes('YouTube Video'));
    assert.deepEqual(out.scenes.map((s) => s.fallbackRung), ['text_card', 'text_card']);
    const notes = out.visualFallbackNotes.join('\n');
    assert.match(notes, /premise YouTube not attempted/);
    assert.match(notes, /generic YouTube OFF/);
    assert.match(notes, /reference-link only/);
  });

  it('default personal run also downloads nothing without opt-in', async () => {
    const { out, calls } = await run({ mode: 'personal' });
    assert.deepEqual(calls, { premise: 0, generic: 0 });
    assert.equal(out.fetchedAssets.filter((a) => a.licence === 'licence unknown').length, 0);
  });

  it('agency premise opt-in enables premise only, not the generic rung', async () => {
    const { out, calls } = await run({ mode: 'agency', premiseClipOptIn: true });
    assert.deepEqual(calls, { premise: 1, generic: 0 });
    assert.equal(out.scenes[0].fallbackRung, 'premise_youtube');
    assert.equal(out.scenes[1].fallbackRung, 'text_card');
  });

  it('personal explicit generic opt-in enables the generic rung', async () => {
    const { out, calls } = await run(
      { mode: 'personal', videoSourcing: true, premiseClipOptIn: false }, 1,
    );
    assert.deepEqual(calls, { premise: 0, generic: 1 });
    assert.equal(out.scenes[0].fallbackRung, 'youtube');
    assert.equal(out.fetchedAssets[0]?.licence, 'licence unknown');
  });

  it('explicit premise off is preserved even when generic is opted in', async () => {
    const { calls } = await run(
      { mode: 'agency', videoSourcing: true, premiseClipOptIn: false }, 1,
    );
    assert.equal(calls.premise, 0);
    assert.equal(calls.generic, 1);
  });

  it('corrupt mode fails closed: opt-ins do not download', async () => {
    const { out, calls } = await run({
      mode: 'Personal', videoSourcing: true, premiseClipOptIn: true,
    });
    assert.deepEqual(calls, { premise: 0, generic: 0 });
    assert.equal(out.fetchedAssets.filter((a) => a.licence === 'licence unknown').length, 0);
    assert.match(out.visualFallbackNotes.join('\n'), /corrupt.*fails closed/);
  });
});
