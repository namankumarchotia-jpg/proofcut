/**
 * Batch 15A — sourcing/premise lane.
 *
 * Mock/unit only: injected spawn/fetch/vision/quota, no live
 * network, no Gemini. Covers (1) scene-1 generic YouTube hook
 * scoring (kept / partial-floor rejected / quota-blocked unscored /
 * provider-error unscored, one call max, reserve-protecting capped
 * lane, no premise credit), stockMedia carry-through of the score
 * as visionRelevance; (2) premise opt-in policy (blocker B: off
 * by default in both modes incl. rapid-list stance shapes,
 * explicit opt-in wins, quota budget + n=1 evidence disclosed);
 * (3) comedy/food/travel
 * premise synonyms, presenter markers, niche templates/exclusions,
 * no finance leakage.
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
  buildPremiseSearchQueries,
  premiseClipDefaultForShape,
  premisePresenterMarkers,
  rankYouTubeCandidates,
  resolvePremiseClipHook,
  sourceYouTubeClipForScene,
  PREMISE_QUERY_EXCLUSIONS,
  type SpawnImpl,
  type YouTubeCandidate,
} from './videoSourcing';
import { buildNichePremiseQueries } from '../src/lib/nicheGenerality';
import type { AssetProvenance, CreatorWorkspace, ReelScene } from '../src/types/studio';

const FTYP = Buffer.concat([
  Buffer.from([0, 0, 0, 24]),
  Buffer.from('ftypisom'),
  Buffer.alloc(2048, 3),
]);

function fakeSpawn(): SpawnImpl {
  return async (cmd, args) => {
    if (args.includes('--version')) return { code: 0, stdout: '2026.01.01', stderr: '' };
    if (cmd === 'ffprobe') {
      const file = args[args.length - 1];
      return { code: 0, stdout: file.includes('-trim') ? '2.5' : '30', stderr: '' };
    }
    if (cmd === 'ffmpeg') {
      const out = args[args.length - 1];
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, FTYP);
      return { code: 0, stdout: '', stderr: '' };
    }
    const tplIdx = args.indexOf('-o');
    if (tplIdx >= 0) {
      const dest = args[tplIdx + 1].replace('.%(ext)s', '.mp4');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, FTYP);
      return { code: 0, stdout: '', stderr: '' };
    }
    return { code: 0, stdout: '', stderr: '' };
  };
}

function fakeFetch(titles: string[]): typeof fetch {
  return (async () =>
    new Response(
      JSON.stringify({
        items: titles.map((title, i) => ({
          id: { videoId: `vid${i + 1}` },
          snippet: { title, channelTitle: 'Chan' },
        })),
      }),
      { status: 200 }
    )) as unknown as typeof fetch;
}

let wsCounter = 0;
function fakeWorkspace(): { workspace: CreatorWorkspace; cleanup: () => void } {
  wsCounter += 1;
  const id = `test-creator-batch15a-${wsCounter}`;
  return {
    workspace: { id, materials: [] } as unknown as CreatorWorkspace,
    cleanup: () =>
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', id), {
        recursive: true,
        force: true,
      }),
  };
}

const FAKE_FRAMES = [{ mimeType: 'image/jpeg', dataBase64: 'AAAA' }];
const verdict = (match: string, relevance: number, subjects = ['passbook']) =>
  JSON.stringify({ match, relevance, visibleSubjects: subjects, reason: 'test verdict' });

function genericDeps(over: Record<string, unknown> = {}) {
  return {
    spawnImpl: fakeSpawn(),
    fetchImpl: fakeFetch(['Bank passbook balance close up']),
    apiKey: 'test-key',
    allowYtDlpDownload: false,
    premiseFrameSampler: async () => FAKE_FRAMES,
    premiseQuotaSpend: () => ({ allowed: true, disclosure: 'vision lane counted (fake)' }),
    ...over,
  };
}

const FINANCE_LEAK =
  /\b(money|cash|savings|bank|invest\w*|rupees?|salary|income|inflation|deposit|loan|debt|emi|gst|tax\w*|finance|financial)\b/i;

describe('batch15a scene-1 generic YouTube hook scoring', () => {
  it('clear match kept: 1 call, relevance carried, hook tag not premise credit', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    let quotaSpends = 0;
    let visionCalls = 0;
    try {
      const result = await sourceYouTubeClipForScene({
        workspace,
        sceneNumber: 1,
        query: 'passbook balance',
        durationSec: 2.5,
        hookScoreText: '40,000 rupees idle losing value',
        concreteNouns: ['passbook'],
        deps: genericDeps({
          premiseQuotaSpend: () => {
            quotaSpends += 1;
            return { allowed: true, disclosure: 'vision lane counted (fake)' };
          },
          premiseVisionCaller: async () => {
            visionCalls += 1;
            return verdict('premise', 0.8);
          },
        }),
      });
      assert.ok(result.asset);
      assert.equal(result.hookVisualScore?.status, 'kept');
      assert.equal(result.hookVisualScore?.relevance, 0.8);
      assert.equal(result.hookVisualScore?.callsUsed, 1);
      assert.equal(visionCalls, 1);
      assert.equal(quotaSpends, 1);
      assert.ok(result.asset!.tags?.includes('hook_vision_scored'));
      assert.ok(!result.asset!.tags?.includes('premise_vision_verified'));
      assert.equal(result.asset!.licence, 'licence unknown');
      assert.equal(result.asset!.commercialAllowed, false);
      assert.match(result.note, /vision-scored against the hook and KEPT/);
      assert.match(result.note, /no premise credit claimed/);
    } finally {
      cleanup();
    }
  });

  it('partial 0.6 rejected by the batch-13C 0.65 floor; hook-cards, no asset', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    try {
      const result = await sourceYouTubeClipForScene({
        workspace,
        sceneNumber: 1,
        query: 'passbook balance',
        durationSec: 2.5,
        hookScoreText: '40,000 rupees idle losing value',
        concreteNouns: ['passbook'],
        deps: genericDeps({
          premiseVisionCaller: async () => verdict('partial', 0.6, ['presenter profile']),
        }),
      });
      assert.equal(result.asset, null);
      assert.equal(result.hookVisualScore?.status, 'rejected_hook_card');
      assert.equal(result.hookVisualScore?.relevance, 0.6);
      assert.equal(result.hookVisualScore?.callsUsed, 1);
      assert.equal(workspace.materials.length, 0);
      assert.match(result.note, /REJECTED \(match partial, relevance 0\.60/);
      assert.match(result.note, /designed hook card/);
    } finally {
      cleanup();
    }
  });

  it('partial 0.7 kept (above the 0.65 partial floor)', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    try {
      const result = await sourceYouTubeClipForScene({
        workspace,
        sceneNumber: 1,
        query: 'passbook balance',
        durationSec: 2.5,
        hookScoreText: '40,000 rupees idle losing value',
        concreteNouns: ['passbook'],
        deps: genericDeps({
          premiseVisionCaller: async () => verdict('partial', 0.7, ['bank counter']),
        }),
      });
      assert.ok(result.asset);
      assert.equal(result.hookVisualScore?.status, 'kept');
      assert.equal(result.hookVisualScore?.relevance, 0.7);
    } finally {
      cleanup();
    }
  });

  it('quota-blocked: unscored, vision never called, hook-cards honestly', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    let visionCalls = 0;
    try {
      const result = await sourceYouTubeClipForScene({
        workspace,
        sceneNumber: 1,
        query: 'passbook balance',
        durationSec: 2.5,
        hookScoreText: '40,000 rupees idle losing value',
        concreteNouns: ['passbook'],
        deps: genericDeps({
          premiseQuotaSpend: () => ({
            allowed: false,
            disclosure: 'vision lane capped today (fake)',
          }),
          premiseVisionCaller: async () => {
            visionCalls += 1;
            return verdict('premise', 0.9);
          },
        }),
      });
      assert.equal(result.asset, null);
      assert.equal(result.hookVisualScore?.status, 'unscored_hook_card');
      assert.equal(result.hookVisualScore?.relevance, null);
      assert.equal(result.hookVisualScore?.callsUsed, 0);
      assert.equal(visionCalls, 0);
      assert.match(result.note, /not vision-scored/);
      assert.match(result.note, /reserve protected/);
      assert.match(result.note, /designed hook card/);
    } finally {
      cleanup();
    }
  });

  it('provider error: exactly one attempt, no retry, unscored hook-card', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    let visionCalls = 0;
    try {
      const result = await sourceYouTubeClipForScene({
        workspace,
        sceneNumber: 1,
        query: 'passbook balance',
        durationSec: 2.5,
        hookScoreText: '40,000 rupees idle losing value',
        concreteNouns: ['passbook'],
        deps: genericDeps({
          premiseVisionCaller: async () => {
            visionCalls += 1;
            throw new Error('429 RESOURCE_EXHAUSTED');
          },
        }),
      });
      assert.equal(result.asset, null);
      assert.equal(result.hookVisualScore?.status, 'unscored_hook_card');
      assert.equal(result.hookVisualScore?.callsUsed, 1);
      assert.equal(visionCalls, 1);
      assert.match(result.note, /no retry — one-call max/);
    } finally {
      cleanup();
    }
  });

  it('scene 2 generic clip is not hook-scored (scene-1 only)', async () => {
    const { workspace, cleanup } = fakeWorkspace();
    let visionCalls = 0;
    try {
      const result = await sourceYouTubeClipForScene({
        workspace,
        sceneNumber: 2,
        query: 'passbook balance',
        durationSec: 2.5,
        hookScoreText: '40,000 rupees idle losing value',
        deps: genericDeps({
          premiseVisionCaller: async () => {
            visionCalls += 1;
            return verdict('premise', 0.9);
          },
        }),
      });
      assert.ok(result.asset);
      assert.equal(result.hookVisualScore, undefined);
      assert.equal(visionCalls, 0);
    } finally {
      cleanup();
    }
  });
});

describe('batch15a stockMedia scene-1 score carry-through', { skip: ffmpegSkip }, () => {
  const clipDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-b15a-'));
  const clipPath = path.join(clipDir, 'clip.mp4');
  execFileSync(
    'ffmpeg',
    ['-y', '-f', 'lavfi', '-i', 'color=c=black:s=64x64:d=1:r=10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', clipPath],
    { stdio: 'ignore', timeout: 30_000 }
  );
  const emptyStockFetch = (async () =>
    new Response(JSON.stringify({ hits: [], results: [] }), { status: 200 })) as unknown as typeof fetch;

  function scene1(): ReelScene {
    return {
      sceneNumber: 1,
      durationSec: 3,
      visualSourceType: 'licensed_stock',
      visualDescription: 'passbook balance',
      onScreenCaption: 'cash dying',
      voiceoverLine: 'cash dying',
      soundCue: '',
      safeZoneNote: '',
      concreteNouns: ['passbook'],
    } as ReelScene;
  }
  function ytAsset(wsId: string): AssetProvenance {
    const mediaDir = path.resolve(process.cwd(), 'data', 'creators', wsId, 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.copyFileSync(clipPath, path.join(mediaDir, 'youtube-scene1-mock.mp4'));
    return {
      id: 'asset-yt1',
      title: 'Mock YouTube clip',
      kind: 'stock_fallback',
      origin: 'third_party_reference',
      source: 'YouTube Video (https://www.youtube.com/watch?v=mock1)',
      creatorCredit: 'Mock Channel',
      licence: 'licence unknown',
      commercialAllowed: false,
      addedAt: new Date().toISOString(),
      mediaUrl: `/api/creators/${wsId}/media/youtube-scene1-mock.mp4`,
      mediaKind: 'video',
      sourcePageUrl: 'https://www.youtube.com/watch?v=mock1',
      tags: ['youtube_video', 'third_party_reference', 'hook_vision_scored'],
    } as AssetProvenance;
  }

  it('kept score lands as visionRelevance; rung receives hook text', async () => {
    const id = 'test-ws-b15a-kept';
    let seenHookText: string | undefined;
    try {
      const out = await sourceRealVisualsForScenes({
        workspace: { id, materials: [] } as unknown as CreatorWorkspace,
        scenes: [scene1()],
        reelTitle: 'Savings',
        hookText: '5 reasons your cash is dying',
        videoSourcing: true,
        fetchImpl: emptyStockFetch,
        youtubeRung: async (args) => {
          seenHookText = args.hookScoreText;
          return {
            asset: ytAsset(id),
            note: 'Scene 1: generic clip vision-scored against the hook and KEPT (relevance 0.80).',
            hookVisualScore: {
              status: 'kept' as const,
              relevance: 0.8,
              match: 'premise' as const,
              callsUsed: 1,
              reason: 'shows passbook',
            },
          };
        },
      });
      assert.equal(seenHookText, '5 reasons your cash is dying');
      assert.equal(out.scenes[0].fallbackRung, 'youtube');
      assert.equal(
        (out.scenes[0] as ReelScene & { visionRelevance?: number }).visionRelevance,
        0.8
      );
      assert.match(out.visualFallbackNotes.join('\n'), /scene-1 generic candidates are vision-scored/);
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', id), { recursive: true, force: true });
    }
  });

  it('unscored rung asset stays unscored and disclosed as hook-card-bound', async () => {
    const id = 'test-ws-b15a-unscored';
    try {
      const out = await sourceRealVisualsForScenes({
        workspace: { id, materials: [] } as unknown as CreatorWorkspace,
        scenes: [scene1()],
        reelTitle: 'Savings',
        videoSourcing: true,
        fetchImpl: emptyStockFetch,
        youtubeRung: async () => ({
          asset: ytAsset(id),
          note: 'Scene 1: YouTube clip sourced; licence unknown.',
        }),
      });
      assert.equal(
        (out.scenes[0] as ReelScene & { visionRelevance?: number }).visionRelevance,
        undefined
      );
      assert.match(
        out.visualFallbackNotes.join('\n'),
        /without a hook vision score; it is unscored.*designed hook card/
      );
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', id), { recursive: true, force: true });
    }
  });
});

describe('batch15a premise opt-in policy (blocker B)', () => {
  it('defaults OFF for every shape and mode, rapid-list stance included', () => {
    for (const shape of [
      { variant: 'verdict_5' }, { variant: 'two_tier' },
      { variant: 'classic_terse' }, { rapidListEnabled: true },
      { rapidListEnabled: false }, {}, { variant: 'unknown_shape' },
      { variant: 'verdict_5', mode: 'personal' },
      { variant: 'verdict_5', mode: 'agency' },
    ]) {
      assert.equal(premiseClipDefaultForShape(shape).defaultOn, false, JSON.stringify(shape));
    }
    assert.match(
      premiseClipDefaultForShape({ variant: 'verdict_5' }).reason,
      /explicit opt-in.*defaults OFF/
    );
  });

  it('only exact explicit opt-in enables; absent/off/corrupt stay off', () => {
    const off = resolvePremiseClipHook({ explicit: false, variant: 'verdict_5' });
    assert.equal(off.enabled, false);
    assert.equal(off.source, 'explicit');
    const on = resolvePremiseClipHook({ explicit: true, rapidListEnabled: false });
    assert.equal(on.enabled, true);
    assert.equal(on.source, 'explicit');
    const personal = resolvePremiseClipHook({ explicit: true, mode: 'personal' });
    assert.equal(personal.enabled, true);
    const absent = resolvePremiseClipHook({ variant: 'verdict_5' });
    assert.equal(absent.enabled, false);
    assert.equal(absent.source, 'opt_in_required');
    const corrupt = resolvePremiseClipHook({ explicit: true, mode: 'Personal' });
    assert.equal(corrupt.enabled, false);
    assert.equal(corrupt.source, 'corrupt_mode');
  });

  it('quota budget and n=1 evidence disclosed in every decision', () => {
    for (const d of [
      premiseClipDefaultForShape({ variant: 'verdict_5' }),
      premiseClipDefaultForShape({}),
    ]) {
      assert.match(d.quotaNote, /at most 2 vision-lane call/);
      assert.match(d.quotaNote, /reserve is never drawn/);
      assert.match(d.evidenceNote, /n=1/);
      assert.match(d.evidenceNote, /originality 4 vs 2/);
      assert.match(d.evidenceNote, /off by default in agency and personal mode/);
    }
  });
});

describe('batch15a comedy/food/travel premise synonyms', () => {
  const cand = (id: string, title: string, channelTitle = 'Chan'): YouTubeCandidate => ({
    videoId: id,
    title,
    channelTitle,
    url: `https://www.youtube.com/watch?v=${id}`,
  });

  it('synonym queries generated per niche, exclusions first, no finance leakage', () => {
    const cases: Array<{ text: string; mate: string }> = [
      { text: 'awkward silence office', mate: 'reaction' },
      { text: 'crispy dosa breakfast', mate: 'cooking' },
      { text: 'last bus station', mate: 'walking' },
    ];
    for (const { text, mate } of cases) {
      const queries = buildPremiseSearchQueries({ query: text, premiseText: text });
      assert.ok(
        queries.some((q) => q.split(' ').includes(mate)),
        `${text}: expected synonym mate ${mate} in ${JSON.stringify(queries)}`
      );
      assert.ok(queries[0].includes('-podcast'), 'presenter exclusions on first query');
      assert.ok(queries[0].includes('-disclaimer'));
      for (const q of queries) {
        assert.ok(!FINANCE_LEAK.test(q.replace(PREMISE_QUERY_EXCLUSIONS, '')), `finance leak in "${q}"`);
      }
    }
  });

  it('title ranking matches synonym concepts per niche (>=2 threshold kept)', () => {
    assert.equal(
      rankYouTubeCandidates([cand('a', 'Funny reaction office meeting')], 'awkward silence office').length,
      1
    );
    assert.equal(
      rankYouTubeCandidates([cand('b', 'Cooking dosa kitchen morning')], 'crispy dosa breakfast').length,
      1
    );
    assert.equal(
      rankYouTubeCandidates([cand('c', 'Walking street journey morning')], 'last bus station night').length,
      1
    );
    // One concept alone still fails the threshold.
    assert.equal(
      rankYouTubeCandidates([cand('d', 'Funny moments')], 'awkward silence office').length,
      0
    );
    assert.equal(
      rankYouTubeCandidates([cand('e', 'Quantum telescope orbit')], 'crispy dosa breakfast').length,
      0
    );
  });

  it('presenter formats penalised: stand-up, mukbang, travel vlog', () => {
    assert.ok(premisePresenterMarkers(cand('a', 'Office reaction comedy stand-up special')).length >= 2);
    assert.ok(premisePresenterMarkers(cand('b', 'Dosa mukbang taste test')).length >= 2);
    assert.ok(premisePresenterMarkers(cand('c', 'Kasol travel vlog guided tour')).length >= 2);
    const ranked = rankYouTubeCandidates(
      [
        cand('clean', 'Funny reaction office meeting'),
        cand('stage', 'Funny reaction office stand-up special'),
      ],
      'awkward silence office'
    );
    assert.equal(ranked[0].candidate.videoId, 'clean');
    assert.ok(ranked[1].penalty > 0);
  });

  it('niche premise queries: new templates + exclusions, base kept, no finance leak', () => {
    const food = buildNichePremiseQueries('food', { dish: 'masala dosa', texture: 'crispy' });
    assert.ok(food.some((q) => q.includes('sizzling pan')), JSON.stringify(food));
    assert.ok(food[0].includes('-mukbang') && food[0].includes('-podcast'));
    assert.ok(food[0].includes('-challenge'));

    const comedy = buildNichePremiseQueries('comedy', { situation: 'office meeting' });
    assert.ok(comedy.some((q) => q.includes('awkward silence reaction')), JSON.stringify(comedy));
    assert.ok(comedy[0].includes('-standup') && comedy[0].includes('-podcast'));
    assert.ok(comedy[0].includes('-compilation'));

    const travel = buildNichePremiseQueries('travel', {
      place: 'Kasol',
      constraintObject: 'bus',
    });
    assert.ok(travel.some((q) => q.includes('market street walking')), JSON.stringify(travel));
    assert.ok(travel[0].includes('-vlog') && travel[0].includes('-podcast'));
    assert.ok(travel[0].includes('-itinerary'));

    for (const q of [...food, ...comedy, ...travel]) {
      assert.ok(!FINANCE_LEAK.test(q), `finance leak in "${q}"`);
    }
  });
});
