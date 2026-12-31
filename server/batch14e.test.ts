/**
 * Batch 14E — YouTube/Instagram sourcing rungs audit + silent-skip fixes.
 *
 * Mock/unit only: injected fetchers and rungs, no live network, no
 * Gemini. Covers rung firing across niches, disclosure of rungs that
 * do not fire (premise absent/off, Instagram pasted-URL only, Pexels
 * unwired, proof card without figures, missing stock keys, HTTP
 * search failures), scene source labelling, and licence honesty
 * (YouTube/Instagram always licence unknown, commercialAllowed false).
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
import {
  downloadInstagramReelClip,
  ensureYtDlp,
  searchYouTubeCandidates,
  sourceYouTubeClipForScene,
  type SpawnImpl,
} from './videoSourcing';
import type { AssetProvenance, CreatorWorkspace, ReelScene } from '../src/types/studio';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1024, 7), Buffer.from([0xff, 0xd9])]) // batch89 EOI tail;

// One real decodable clip, generated locally, copied wherever a mock
// rung needs a file that passes on-disk verification (ffprobe).
const clipDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-b14e-'));
const clipPath = path.join(clipDir, 'clip.mp4');
if (hasFfmpeg) {
  execFileSync(
    'ffmpeg',
    ['-y', '-f', 'lavfi', '-i', 'color=c=black:s=64x64:d=1:r=10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', clipPath],
    { stdio: 'ignore', timeout: 30_000 }
  );
}

function workspace(id: string): CreatorWorkspace {
  return { id, materials: [] } as unknown as CreatorWorkspace;
}

function cleanup(id: string): void {
  fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', id), { recursive: true, force: true });
}

function scene(n: number, nouns: string[], extra: Partial<ReelScene> = {}): ReelScene {
  return {
    sceneNumber: n,
    durationSec: 3,
    visualSourceType: 'licensed_stock',
    visualDescription: nouns.join(' '),
    onScreenCaption: nouns.join(' '),
    voiceoverLine: nouns.join(' '),
    soundCue: '',
    safeZoneNote: '',
    concreteNouns: nouns,
    ...extra,
  } as ReelScene;
}

/** Stock providers return nothing. */
const emptyStockFetch = (async () =>
  new Response(JSON.stringify({ hits: [], results: [] }), { status: 200 })) as unknown as typeof fetch;

function youtubeAsset(wsId: string, file: string, extra: Partial<AssetProvenance> = {}): AssetProvenance {
  const mediaDir = path.resolve(process.cwd(), 'data', 'creators', wsId, 'media');
  fs.mkdirSync(mediaDir, { recursive: true });
  fs.copyFileSync(clipPath, path.join(mediaDir, file));
  return {
    id: `asset-${file}`,
    title: 'Mock YouTube clip',
    kind: 'stock_fallback',
    origin: 'third_party_reference',
    source: 'YouTube Video (https://www.youtube.com/watch?v=mock1)',
    creatorCredit: 'Mock Channel',
    licence: 'licence unknown',
    commercialAllowed: false,
    addedAt: new Date().toISOString(),
    mediaUrl: `/api/creators/${wsId}/media/${file}`,
    mediaKind: 'video',
    sourcePageUrl: 'https://www.youtube.com/watch?v=mock1',
    tags: ['youtube_video', 'third_party_reference'],
    ...extra,
  } as AssetProvenance;
}

function withoutKeys<T>(fn: () => Promise<T>): Promise<T> {
  const saved = {
    PIXABAY_API_KEY: process.env.PIXABAY_API_KEY,
    PEXELS_API_KEY: process.env.PEXELS_API_KEY,
  };
  delete process.env.PIXABAY_API_KEY;
  delete process.env.PEXELS_API_KEY;
  return fn().finally(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v == null) delete process.env[k];
      else process.env[k] = v;
    }
  });
}

describe('batch14e rung disclosure summary', () => {
  it('discloses premise absent, Instagram pasted-only, Pexels wired keyless-skip, proof absent, Pixabay key missing', async () => {
    const id = 'test-ws-b14e-summary';
    try {
      const out = await withoutKeys(() =>
        sourceRealVisualsForScenes({
          workspace: workspace(id),
          scenes: [scene(1, ['zzqx'])],
          reelTitle: 'Test',
          videoSourcing: true,
          fetchImpl: emptyStockFetch,
          youtubeRung: async () => ({ asset: null, note: 'Scene 1: YouTube rung unavailable in test.' }),
        })
      );
      const notes = out.visualFallbackNotes.join('\n');
      assert.match(notes, /Sourcing rungs this run:/);
      assert.match(notes, /premise YouTube not attempted — no premise hook plan supplied/);
      assert.match(notes, /Instagram pasted-URL only \(no public search API; no Instagram search is attempted in auto generation/);
      assert.match(notes, /Pexels Video \(PEXELS_API_KEY not set — disclosed skip per search\)/);
      assert.match(notes, /proof card not attempted — no buyer detail\/figures supplied/);
      assert.match(notes, /PIXABAY_API_KEY is not set/);
      assert.match(notes, /Pixabay Video search skipped — PIXABAY_API_KEY is not set/);
      assert.equal(out.scenes[0].fallbackRung, 'text_card');
    } finally {
      cleanup(id);
    }
  });

  it('videoSourcing off with a premise plan: neither premise nor generic rung fires, disclosed honestly', async () => {
    const id = 'test-ws-b14e-off';
    let premiseCalls = 0;
    let youtubeCalls = 0;
    try {
      const out = await withoutKeys(() =>
        sourceRealVisualsForScenes({
          workspace: workspace(id),
          scenes: [scene(1, ['cash', 'money']), scene(2, ['cash', 'money'])],
          reelTitle: 'Savings',
          videoSourcing: false,
          premiseHook: { query: 'cash idle', hookText: 'idle cash loses value' },
          premiseRung: async () => {
            premiseCalls += 1;
            return { asset: null, note: 'should not run' };
          },
          youtubeRung: async () => {
            youtubeCalls += 1;
            return { asset: null, note: 'should not run' };
          },
          fetchImpl: emptyStockFetch,
        })
      );
      assert.equal(premiseCalls, 0);
      assert.equal(youtubeCalls, 0);
      const notes = out.visualFallbackNotes.join('\n');
      assert.match(notes, /premise YouTube not attempted — creator explicitly turned YouTube clip downloading off/);
      assert.match(notes, /generic YouTube OFF for this run/);
      // The old misleading disclosure must not appear: no premise
      // verification ever ran.
      assert.doesNotMatch(notes, /generic YouTube rung skipped after premise verification/);
    } finally {
      cleanup(id);
    }
  });
});

describe('batch14e generic YouTube rung across niches', { skip: ffmpegSkip }, () => {
  it('fires per scene after stock fails (finance, fitness, skincare) with correct labelling', async () => {
    const id = 'test-ws-b14e-niches';
    const ws = workspace(id);
    const rungScenes: number[] = [];
    try {
      const out = await withoutKeys(() =>
        sourceRealVisualsForScenes({
          workspace: ws,
          scenes: [
            scene(1, ['cash', 'bank']),
            scene(2, ['gym', 'workout']),
            scene(3, ['skin', 'sunscreen']),
          ],
          reelTitle: 'Mixed niches',
          videoSourcing: true,
          fetchImpl: emptyStockFetch,
          youtubeRung: async (args) => {
            rungScenes.push(args.sceneNumber);
            // Scene 2 asset arrives mislabelled; the ladder must
            // correct licence honesty before recording it.
            const asset = youtubeAsset(
              id,
              `youtube-scene${args.sceneNumber}-mock.mp4`,
              args.sceneNumber === 2
                ? { licence: 'CC-BY 4.0', commercialAllowed: true }
                : {}
            );
            ws.materials.unshift(asset);
            return { asset, note: `Scene ${args.sceneNumber}: YouTube clip sourced; licence unknown.` };
          },
        })
      );
      assert.deepEqual(rungScenes, [1, 2, 3]);
      for (const sc of out.scenes) {
        assert.equal(sc.fallbackRung, 'youtube');
        assert.equal(sc.visualSourceType, 'third_party_reference');
      }
      assert.deepEqual(out.textCardScenes, []);
      assert.ok(out.providersUsed.includes('YouTube Video'));
      for (const asset of out.fetchedAssets) {
        assert.equal(asset.licence, 'licence unknown');
        assert.equal(asset.commercialAllowed, false);
      }
      assert.match(out.visualFallbackNotes.join('\n'), /licence corrected to licence unknown/);
      assert.equal(out.sceneVisualRecords.length, 3);
    } finally {
      cleanup(id);
    }
  });

  it('premise attempt blocks generic YouTube on scene 1 only; scene 2 still fires', async () => {
    const id = 'test-ws-b14e-premise-block';
    const ws = workspace(id);
    const rungScenes: number[] = [];
    try {
      const out = await withoutKeys(() =>
        sourceRealVisualsForScenes({
          workspace: ws,
          scenes: [scene(1, ['cash', 'bank']), scene(2, ['cash', 'bank'])],
          reelTitle: 'Savings',
          videoSourcing: true,
          premiseHook: { query: 'cash idle bank', hookText: 'idle cash loses value' },
          premiseRung: async () => ({
            asset: null,
            note: 'Scene 1: premise clip NOT accepted — vision rejected the sampled frames.',
          }),
          fetchImpl: emptyStockFetch,
          youtubeRung: async (args) => {
            rungScenes.push(args.sceneNumber);
            const asset = youtubeAsset(id, `youtube-scene${args.sceneNumber}-mock.mp4`);
            ws.materials.unshift(asset);
            return { asset, note: `Scene ${args.sceneNumber}: YouTube clip sourced; licence unknown.` };
          },
        })
      );
      assert.deepEqual(rungScenes, [2], 'generic rung skipped scene 1, fired scene 2');
      assert.equal(out.scenes[0].fallbackRung, 'text_card');
      assert.equal(out.scenes[1].fallbackRung, 'youtube');
      const notes = out.visualFallbackNotes.join('\n');
      assert.match(notes, /premise YouTube attempted for scene 1 only/);
      assert.match(notes, /generic YouTube rung skipped after premise verification did not accept a clip/);
    } finally {
      cleanup(id);
    }
  });

  it('script text-card scene: no stock search, generic YouTube not attempted, disclosed', async () => {
    const id = 'test-ws-b14e-textcard';
    let fetchCalls = 0;
    let youtubeCalls = 0;
    try {
      const out = await withoutKeys(() =>
        sourceRealVisualsForScenes({
          workspace: workspace(id),
          scenes: [scene(1, ['cash'], { visualIntent: 'textCard' })],
          reelTitle: 'Savings',
          videoSourcing: true,
          fetchImpl: (async () => {
            fetchCalls += 1;
            return new Response(JSON.stringify({ hits: [], results: [] }), { status: 200 });
          }) as unknown as typeof fetch,
          youtubeRung: async () => {
            youtubeCalls += 1;
            return { asset: null, note: 'should not run' };
          },
        })
      );
      assert.equal(fetchCalls, 0);
      assert.equal(youtubeCalls, 0);
      assert.equal(out.scenes[0].fallbackRung, 'text_card');
      assert.match(
        out.visualFallbackNotes.join('\n'),
        /script marked this scene as a text card; no stock search was run and the generic YouTube rung was not attempted/
      );
    } finally {
      cleanup(id);
    }
  });

  it('YouTube asset failing on-disk verification is not credited', async () => {
    const id = 'test-ws-b14e-badyt';
    const ws = workspace(id);
    try {
      const out = await withoutKeys(() =>
        sourceRealVisualsForScenes({
          workspace: ws,
          scenes: [scene(1, ['robot', 'keyboard'])],
          reelTitle: 'Robots',
          videoSourcing: true,
          fetchImpl: emptyStockFetch,
          youtubeRung: async () => {
            const asset = youtubeAsset(id, 'youtube-scene1-gone.mp4');
            fs.rmSync(
              path.resolve(process.cwd(), 'data', 'creators', id, 'media', 'youtube-scene1-gone.mp4'),
              { force: true }
            );
            ws.materials.unshift(asset);
            return { asset, note: 'Scene 1: YouTube clip sourced; licence unknown.' };
          },
        })
      );
      assert.equal(out.scenes[0].fallbackRung, 'text_card');
      assert.ok(!out.providersUsed.includes('YouTube Video'));
      assert.equal(out.sceneVisualRecords.length, 0);
      assert.equal(out.fetchedAssets.length, 0);
      assert.match(out.visualFallbackNotes.join('\n'), /failed on-disk verification.*not used and not credited/);
    } finally {
      cleanup(id);
    }
  });
});

describe('batch14e stock search failure disclosure', { skip: ffmpegSkip }, () => {
  it('HTTP search failure and thrown search are disclosed, including when YouTube fills the scene', async () => {
    const id = 'test-ws-b14e-searchfail';
    const ws = workspace(id);
    const savedPixabay = process.env.PIXABAY_API_KEY;
    process.env.PIXABAY_API_KEY = 'test-key';
    try {
      const out = await sourceRealVisualsForScenes({
          workspace: ws,
          scenes: [scene(1, ['quixotic', 'cash'])],
          reelTitle: 'Savings',
          videoSourcing: true,
          fetchImpl: (async (input: unknown) => {
            const url = new URL(String(input));
            if (url.hostname === 'commons.wikimedia.org') {
        return new Response(JSON.stringify({ query: { pages: {} } }), { status: 200 });
      }
      if (url.hostname === 'api.openverse.org') {
              return new Response('rate limited', { status: 429 });
            }
            throw new Error('socket reset');
          }) as unknown as typeof fetch,
          youtubeRung: async () => {
            const asset = youtubeAsset(id, 'youtube-scene1-mock.mp4');
            ws.materials.unshift(asset);
            return { asset, note: 'Scene 1: YouTube clip sourced; licence unknown.' };
          },
        });
      assert.equal(out.scenes[0].fallbackRung, 'youtube');
      const notes = out.visualFallbackNotes.join('\n');
      assert.match(notes, /Openverse Image search failed \(HTTP 429\)/);
      assert.match(notes, /Pixabay (Video|Photo) search failed \(socket reset\)/);
      assert.match(notes, /stock rung did not fill this scene cleanly/);
    } finally {
      if (savedPixabay == null) delete process.env.PIXABAY_API_KEY;
      else process.env.PIXABAY_API_KEY = savedPixabay;
      cleanup(id);
    }
  });

  it('stock-demotion cap demotes generic YouTube too, disclosed per scene', async () => {
    const id = 'test-ws-b14e-cap';
    const ws = workspace(id);
    let openverseCalls = 0;
    const rungScenes: number[] = [];
    try {
      const out = await withoutKeys(() =>
        sourceRealVisualsForScenes({
          workspace: ws,
          scenes: [1, 2, 3, 4].map((n) => scene(n, ['cash', 'money'])),
          reelTitle: 'Savings',
          videoSourcing: true,
          stockVision: false,
          premiseHook: { query: 'cash idle bank', hookText: 'idle cash loses value' },
          premiseRung: async () => {
            const asset = youtubeAsset(id, 'youtube-scene1-premise.mp4', {
              tags: ['youtube_video', 'third_party_reference', 'premise_clip', 'premise_vision_verified'],
            });
            ws.materials.unshift(asset);
            return { asset, note: 'Scene 1: premise clip sourced; licence unknown.' };
          },
          fetchImpl: (async (input: unknown) => {
            const url = new URL(String(input));
            if (url.hostname === 'commons.wikimedia.org') {
        return new Response(JSON.stringify({ query: { pages: {} } }), { status: 200 });
      }
      if (url.hostname === 'api.openverse.org') {
              openverseCalls += 1;
              return new Response(
                JSON.stringify({
                  results: [
                    {
                      id: `cash${openverseCalls}`,
                      title: 'Cash money banknotes',
                      creator: 'Test Creator',
                      license: 'by',
                      license_version: '4.0',
                      foreign_landing_url: `https://example.com/photos/cash${openverseCalls}`,
                      url: `https://images.example.com/cash${openverseCalls}.jpg`,
                      tags: [{ name: 'cash' }, { name: 'money' }],
                    },
                  ],
                }),
                { status: 200 }
              );
            }
            return new Response(JPEG, { status: 200, headers: { 'content-type': 'image/jpeg' } });
          }) as unknown as typeof fetch,
          youtubeRung: async (args) => {
            rungScenes.push(args.sceneNumber);
            return { asset: null, note: 'should not run on capped scene' };
          },
        })
      );
      assert.equal(out.scenes[0].fallbackRung, 'premise_youtube');
      assert.equal(out.scenes[0].visualSourceType, 'third_party_reference');
      // Cap = floor(4 * 0.5) = 2 stock scenes (scenes 2-3); scene 4 capped.
      assert.equal(out.scenes[3].fallbackRung, 'text_card');
      assert.deepEqual(rungScenes, [], 'generic YouTube demoted by the same cap');
      assert.match(
        out.visualFallbackNotes.join('\n'),
        /generic YouTube rung is demoted by the same cap \(not attempted for this scene\)/
      );
    } finally {
      cleanup(id);
    }
  });
});

describe('batch14e videoSourcing disclosure + licence honesty', { skip: ffmpegSkip }, () => {
  it('YouTube search quota 403 is disclosed as quota, missing key as off', async () => {
    const quota = await searchYouTubeCandidates({
      query: 'cash',
      apiKey: 'test-key',
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({ error: { errors: [{ reason: 'quotaExceeded' }], message: 'quota' } }),
          { status: 403 }
        )) as unknown as typeof fetch,
    });
    assert.equal(quota.candidates.length, 0);
    assert.match(quota.note ?? '', /HTTP 403 \(quotaExceeded\)/);
    assert.match(quota.note ?? '', /daily quota appears exhausted/);

    const noKey = await searchYouTubeCandidates({ query: 'cash', apiKey: '' });
    assert.match(noKey.note ?? '', /YOUTUBE_API_KEY is not set/);
  });

  it('broken PROOFCUT_YTDLP_PATH is disclosed when system yt-dlp is used instead', async () => {
    const spawnImpl: SpawnImpl = async (cmd) =>
      cmd === 'yt-dlp'
        ? { code: 0, stdout: '2026.12.06\n', stderr: '' }
        : { code: -1, stdout: '', stderr: 'not found' };
    const status = await ensureYtDlp({
      spawnImpl,
      allowDownload: false,
      env: { PROOFCUT_YTDLP_PATH: '/opt/broken/yt-dlp' },
    });
    assert.equal(status.available, true);
    assert.equal(status.source, 'system');
    assert.match(status.note, /PROOFCUT_YTDLP_PATH is set \(\/opt\/broken\/yt-dlp\) but that binary did not run/);
  });

  it('generic YouTube scene sourcing records licence unknown (mock search + download)', async () => {
    const id = 'test-ws-b14e-ytunit';
    const ws = workspace(id);
    const spawnImpl: SpawnImpl = async (cmd, args) => {
      if (args.includes('--version')) return { code: 0, stdout: '2026.12.06\n', stderr: '' };
      if (cmd === 'ffprobe') return { code: 0, stdout: '3.0\n', stderr: '' };
      // yt-dlp download: write the clip at the output template path.
      const outIdx = args.indexOf('-o');
      const template = args[outIdx + 1];
      const dest = template.replace('.%(ext)s', '.mp4');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(clipPath, dest);
      return { code: 0, stdout: '', stderr: '' };
    };
    try {
      const result = await sourceYouTubeClipForScene({
        workspace: ws,
        sceneNumber: 2,
        query: 'gym workout',
        durationSec: 3,
        deps: {
          apiKey: 'test-key',
          spawnImpl,
          allowYtDlpDownload: false,
          fetchImpl: (async () =>
            new Response(
              JSON.stringify({
                items: [
                  {
                    id: { videoId: 'vid123' },
                    snippet: { title: 'Gym workout form', channelTitle: 'Mock Channel' },
                  },
                ],
              }),
              { status: 200 }
            )) as unknown as typeof fetch,
        },
      });
      assert.ok(result.asset);
      assert.equal(result.asset.licence, 'licence unknown');
      assert.equal(result.asset.commercialAllowed, false);
      assert.equal(result.asset.origin, 'third_party_reference');
      assert.match(result.note, /licence unknown, human approval is the control/);
    } finally {
      cleanup(id);
    }
  });

  it('candidate attempt cap (3) is disclosed when downloads keep failing', async () => {
    const id = 'test-ws-b14e-cap3';
    const ws = workspace(id);
    const spawnImpl: SpawnImpl = async (_cmd, args) => {
      if (args.includes('--version')) return { code: 0, stdout: '2026.12.06\n', stderr: '' };
      return { code: 1, stdout: '', stderr: 'download boom' };
    };
    try {
      const result = await sourceYouTubeClipForScene({
        workspace: ws,
        sceneNumber: 2,
        query: 'gym workout',
        durationSec: 3,
        deps: {
          apiKey: 'test-key',
          spawnImpl,
          allowYtDlpDownload: false,
          fetchImpl: (async () =>
            new Response(
              JSON.stringify({
                items: [1, 2, 3, 4, 5].map((n) => ({
                  id: { videoId: `vid${n}` },
                  snippet: { title: `Gym ${n}`, channelTitle: 'Mock' },
                })),
              }),
              { status: 200 }
            )) as unknown as typeof fetch,
        },
      });
      assert.equal(result.asset, null);
      assert.match(result.note, /tried 3 of 5 candidate\(s\); attempt cap is 3 per scene/);
    } finally {
      cleanup(id);
    }
  });

  it('Instagram pasted-URL pull records licence unknown; stale file is not reused on failure', async () => {
    const id = 'test-ws-b14e-ig';
    const ws = workspace(id);
    const okSpawn: SpawnImpl = async (cmd, args) => {
      if (args.includes('--version')) return { code: 0, stdout: '2026.12.06\n', stderr: '' };
      if (cmd === 'ffprobe') return { code: 0, stdout: '3.0\n', stderr: '' };
      const outIdx = args.indexOf('-o');
      const dest = args[outIdx + 1].replace('.%(ext)s', '.mp4');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(clipPath, dest);
      return { code: 0, stdout: '', stderr: '' };
    };
    try {
      const pulled = await downloadInstagramReelClip({
        workspace: ws,
        url: 'https://www.instagram.com/reel/ABC123_-x/',
        deps: { spawnImpl: okSpawn, allowYtDlpDownload: false },
      });
      assert.equal(pulled.asset.licence, 'licence unknown');
      assert.equal(pulled.asset.commercialAllowed, false);
      assert.equal(pulled.asset.origin, 'third_party_reference');
      assert.match(pulled.note, /pasted URL; licence unknown/);

      // Same shortcode again, but yt-dlp now fails: the file from the
      // first pull must not be silently re-accepted as a new download.
      const failSpawn: SpawnImpl = async (_cmd, args) => {
        if (args.includes('--version')) return { code: 0, stdout: '2026.12.06\n', stderr: '' };
        return { code: 1, stdout: '', stderr: 'login required' };
      };
      await assert.rejects(
        downloadInstagramReelClip({
          workspace: ws,
          url: 'https://www.instagram.com/reel/ABC123_-x/',
          deps: { spawnImpl: failSpawn, allowYtDlpDownload: false },
        }),
        /pre-existing file at the destination was NOT reused/
      );
    } finally {
      cleanup(id);
    }
  });
});

describe('batch14e Instagram pasted-URL lane', { skip: ffmpegSkip }, () => {
  function instagramAsset(wsId: string, addedAt: string): AssetProvenance {
    const asset = youtubeAsset(wsId, 'instagram-ABC123.mp4', {
      title: 'Instagram reel ABC123',
      source: 'Instagram Reel (https://www.instagram.com/reel/ABC123/)',
      sourcePageUrl: 'https://www.instagram.com/reel/ABC123/',
      tags: ['instagram_reel', 'third_party_reference'],
      addedAt,
    });
    return asset;
  }

  it('freshly pulled clip is assigned to an uncovered non-hook scene, licence unknown', async () => {
    const id = 'test-ws-b14e-iglane';
    const ws = workspace(id);
    ws.materials.unshift(instagramAsset(id, new Date().toISOString()));
    try {
      const out = await withoutKeys(() =>
        sourceRealVisualsForScenes({
          workspace: ws,
          scenes: [scene(1, ['cash', 'bank']), scene(2, ['cash', 'bank'])],
          reelTitle: 'Savings',
          videoSourcing: true,
          fetchImpl: emptyStockFetch,
          youtubeRung: async () => ({ asset: null, note: 'Scene 1: YouTube unavailable in test.' }),
        })
      );
      assert.equal(out.scenes[1].fallbackRung as string, 'instagram');
      assert.equal(out.scenes[1].visualSourceType, 'third_party_reference');
      assert.ok(out.providersUsed.includes('Instagram Reel'));
      const bound = ws.materials.find((m) => m.id === out.scenes[1].visualAssetId);
      assert.equal(bound?.licence, 'licence unknown');
      assert.equal(bound?.commercialAllowed, false);
      assert.match(out.visualFallbackNotes.join('\n'), /Instagram clip from pasted URL assigned/);
    } finally {
      cleanup(id);
    }
  });

  it('stale pulled clip (>24h) is not assigned and the skip is disclosed', async () => {
    const id = 'test-ws-b14e-igstale';
    const ws = workspace(id);
    ws.materials.unshift(
      instagramAsset(id, new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString())
    );
    try {
      const out = await withoutKeys(() =>
        sourceRealVisualsForScenes({
          workspace: ws,
          scenes: [scene(1, ['cash', 'bank']), scene(2, ['cash', 'bank'])],
          reelTitle: 'Savings',
          videoSourcing: true,
          fetchImpl: emptyStockFetch,
          youtubeRung: async () => ({ asset: null, note: 'YouTube unavailable in test.' }),
        })
      );
      assert.ok(out.scenes.every((sc) => (sc.fallbackRung as string) !== 'instagram'));
      assert.match(
        out.visualFallbackNotes.join('\n'),
        /previously pulled clip\(s\) in materials not assigned — pull is older than 24h/
      );
    } finally {
      cleanup(id);
    }
  });
});
