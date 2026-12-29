import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  applyVisionRanking,
  buildStockVisionPrompt,
  parseStockVisionResponse,
  scoreStockCandidatesWithVision,
  VISION_RELEVANCE_THRESHOLD,
  type VisionCandidate,
  type VisionScore,
} from './stockVision';
import { sourceRealVisualsForScenes, type StockCandidate } from './stockMedia';
import type { CreatorWorkspace, ReelScene } from '../src/types/studio';

const need = {
  concreteNouns: ['cash', 'money'],
  visualDescription: 'cash money on a desk',
  onScreenCaption: 'cash loses value',
};

function cand(id: string, overrides: Partial<VisionCandidate> = {}): VisionCandidate {
  return {
    id,
    title: `Cash money ${id}`,
    mediaUrl: `https://images.example.com/${id}.jpg`,
    sourcePageUrl: `https://example.com/photos/${id}`,
    mediaType: 'image',
    thumbnailUrl: `https://images.example.com/${id}-thumb.jpg`,
    ...overrides,
  };
}

const thumb = async () => ({ mimeType: 'image/jpeg', dataBase64: 'AAAA' });

function tempCache(): string {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'stock-vision-')), 'cache.json');
}

describe('parseStockVisionResponse', () => {
  it('parses scores, clamps numbers, drops bad indexes and duplicates', () => {
    const candidates = [cand('a'), cand('b')];
    const scores = parseStockVisionResponse(
      JSON.stringify({
        scores: [
          { index: 0, relevance: 1.4, focalX: -0.2, focalY: 0.5, reason: 'banknotes visible' },
          { index: 0, relevance: 0.1, focalX: 0.5, focalY: 0.5, reason: 'duplicate' },
          { index: 7, relevance: 0.9, focalX: 0.5, focalY: 0.5, reason: 'out of range' },
          { index: 1, relevance: 'high', focalX: null, focalY: null, reason: 'bad number' },
        ],
      }),
      candidates
    );
    assert.equal(scores.size, 1);
    assert.equal(scores.get('a')?.relevance, 1);
    assert.deepEqual(scores.get('a')?.focal, { x: 0, y: 0.5 });
  });

  it('returns empty on unparseable reply (never a fabricated pass)', () => {
    assert.equal(parseStockVisionResponse('not json', [cand('a')]).size, 0);
    assert.equal(parseStockVisionResponse('', [cand('a')]).size, 0);
  });

  it('prompt names the required subject and asks for focal point', () => {
    const prompt = buildStockVisionPrompt(need, [cand('a')]);
    assert.match(prompt, /cash, money/);
    assert.match(prompt, /focalX\/focalY/);
    assert.match(prompt, /ONLY what is actually visible/);
  });
});

describe('applyVisionRanking', () => {
  const ranked = [
    { candidate: cand('tapir'), relevance: { score: 12, passesThreshold: true } },
    { candidate: cand('coins'), relevance: { score: 8, passesThreshold: true } },
    { candidate: cand('video-no-thumb'), relevance: { score: 10, passesThreshold: true } },
  ];
  const score = (id: string, relevance: number): VisionScore => ({
    candidateId: id, relevance, focal: { x: 0.2, y: 0.4 }, reason: '', fromCache: false,
  });

  it('rejects below-threshold pictures, vision-passed first, unscored after', () => {
    const scores = new Map([
      ['tapir', score('tapir', 0.1)],
      ['coins', score('coins', 0.9)],
    ]);
    const { ordered, visionRejected } = applyVisionRanking(ranked, scores);
    assert.deepEqual(ordered.map((o) => o.candidate.id), ['coins', 'video-no-thumb']);
    assert.deepEqual(visionRejected.map((o) => o.candidate.id), ['tapir']);
    assert.ok(0.1 < VISION_RELEVANCE_THRESHOLD);
  });

  it('all vision-rejected yields empty ordered (scene falls through)', () => {
    const scores = new Map(ranked.map((r) => [r.candidate.id, score(r.candidate.id, 0.2)]));
    const { ordered, visionRejected } = applyVisionRanking(ranked, scores);
    assert.equal(ordered.length, 0);
    assert.equal(visionRejected.length, 3);
  });
});

describe('scoreStockCandidatesWithVision (mocked model)', () => {
  it('batches candidates into ONE call and caches (second run: 0 calls)', async () => {
    const cacheFile = tempCache();
    let calls = 0;
    const callModel = async ({ images }: { images: unknown[] }) => {
      calls += 1;
      assert.equal(images.length, 3);
      return JSON.stringify({
        scores: [
          { index: 0, relevance: 0.9, focalX: 0.25, focalY: 0.4, reason: 'coins' },
          { index: 1, relevance: 0.2, focalX: 0.5, focalY: 0.5, reason: 'a tapir' },
          { index: 2, relevance: 0.7, focalX: 0.8, focalY: 0.3, reason: 'wallet' },
        ],
      });
    };
    const candidates = [cand('a'), cand('b'), cand('c')];
    const first = await scoreStockCandidatesWithVision({
      candidates, need, callModel, fetchThumbnail: thumb, cacheFile,
    });
    assert.equal(first.status, 'ok');
    assert.equal(first.callsUsed, 1);
    assert.equal(first.scores.get('b')?.relevance, 0.2);
    assert.deepEqual(first.scores.get('a')?.focal, { x: 0.25, y: 0.4 });

    const second = await scoreStockCandidatesWithVision({
      candidates, need, callModel, fetchThumbnail: thumb, cacheFile,
    });
    assert.equal(calls, 1, 'cache must prevent a second Gemini call');
    assert.equal(second.callsUsed, 0);
    assert.equal(second.cacheHits, 3);
    assert.equal(second.scores.get('a')?.fromCache, true);
  });

  it('daily cap reached -> unavailable, no call, disclosed', async () => {
    const cacheFile = tempCache();
    let calls = 0;
    const callModel = async () => {
      calls += 1;
      return '{"scores":[]}';
    };
    const args = {
      candidates: [cand('a')], need, callModel, fetchThumbnail: thumb, cacheFile, dailyCap: 1,
    };
    await scoreStockCandidatesWithVision(args);
    const capped = await scoreStockCandidatesWithVision({
      ...args, candidates: [cand('different')],
    });
    assert.equal(calls, 1);
    assert.equal(capped.status, 'unavailable');
    assert.match(capped.note, /daily cap reached \(1\/1/);
    assert.match(capped.note, /tag ranking used/);
  });

  it('429 -> unavailable with quota disclosure, tag fallback', async () => {
    const result = await scoreStockCandidatesWithVision({
      candidates: [cand('a')],
      need,
      callModel: async () => { throw new Error('HTTP 429 quota exceeded'); },
      fetchThumbnail: thumb,
      cacheFile: tempCache(),
    });
    assert.equal(result.status, 'unavailable');
    assert.equal(result.callsUsed, 1);
    assert.match(result.note, /quota\/rate limit/);
    assert.equal(result.scores.size, 0);
  });

  it('video candidates without thumbnails are unscored, not rejected', async () => {
    const result = await scoreStockCandidatesWithVision({
      candidates: [cand('v', { mediaType: 'video', thumbnailUrl: undefined })],
      need,
      callModel: async () => { throw new Error('must not be called'); },
      fetchThumbnail: thumb,
      cacheFile: tempCache(),
    });
    assert.equal(result.status, 'no-thumbnails');
    assert.equal(result.callsUsed, 0);
  });

  it('cap 0 disables vision without a call', async () => {
    const result = await scoreStockCandidatesWithVision({
      candidates: [cand('a')],
      need,
      callModel: async () => { throw new Error('must not be called'); },
      fetchThumbnail: thumb,
      cacheFile: tempCache(),
      dailyCap: 0,
    });
    assert.equal(result.status, 'unavailable');
    assert.match(result.note, /disabled/);
  });
});

describe('vision wiring in sourceRealVisualsForScenes', () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1024, 7), Buffer.from([0xff, 0xd9])]) // batch89 EOI tail;

  async function runWithVision(visionRelevance: Record<string, number>) {
    const realFetch = globalThis.fetch;
    const savedPixabay = process.env.PIXABAY_API_KEY;
    delete process.env.PIXABAY_API_KEY;
    const results = ['tapir', 'coins'].map((id) => ({
      id,
      title: `Cash money ${id}`,
      creator: 'Test Creator',
      license: 'by',
      license_version: '4.0',
      foreign_landing_url: `https://example.com/photos/${id}`,
      url: `https://images.example.com/${id}.jpg`,
      thumbnail: `https://images.example.com/${id}-thumb.jpg`,
      tags: [{ name: 'cash' }, { name: 'money' }],
    }));
    globalThis.fetch = (async (input: unknown) => {
      const url = new URL(String(input));
      if (url.hostname === 'api.openverse.org') {
        return new Response(JSON.stringify({ results }), { status: 200 });
      }
      return new Response(jpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }) as typeof fetch;
    const workspace = { id: 'test-ws-vision', materials: [] } as unknown as CreatorWorkspace;
    const scene = {
      sceneNumber: 1, durationSec: 3, visualSourceType: 'licensed_stock',
      visualDescription: 'cash money on a desk', onScreenCaption: 'cash loses value',
      voiceoverLine: 'idle cash loses value', soundCue: '', safeZoneNote: '',
      concreteNouns: ['cash', 'money'],
    } as ReelScene;
    try {
      return await sourceRealVisualsForScenes({
        workspace, scenes: [scene], reelTitle: 'Savings', fetchImpl: globalThis.fetch,
        visionScorer: async ({ candidates }: { candidates: StockCandidate[] }) => ({
          status: 'ok' as const,
          scores: new Map(
            candidates.map((c) => {
              const key = c.sourcePageUrl.split('/').pop() ?? '';
              return [c.id, {
                candidateId: c.id,
                relevance: visionRelevance[key] ?? 0,
                focal: { x: 0.2, y: 0.4 },
                reason: 'mocked',
                fromCache: false,
              }] as const;
            })
          ),
          note: 'stock vision (mocked): scored',
          callsUsed: 1,
          cacheHits: 0,
        }),
      });
    } finally {
      globalThis.fetch = realFetch;
      if (savedPixabay != null) process.env.PIXABAY_API_KEY = savedPixabay;
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', 'test-ws-vision'), {
        recursive: true, force: true,
      });
    }
  }

  it('vision-rejected top candidate is skipped; focal point rides on the scene', async () => {
    const out = await runWithVision({ tapir: 0.1, coins: 0.9 });
    assert.deepEqual(out.textCardScenes, []);
    const scene = out.scenes[0] as ReelScene & { focalPoint?: { x: number; y: number }; visionRelevance?: number };
    assert.deepEqual(scene.focalPoint, { x: 0.2, y: 0.4 });
    assert.equal(scene.visionRelevance, 0.9);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('vision rejected 1')));
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('focal point (0.20, 0.40)')));
    // Chosen asset is the coins candidate, not the tag-first tapir.
    assert.ok(out.fetchedAssets[0]?.sourcePageUrl?.includes('coins'));
  });

  it('all vision-rejected falls through every query to the text card', async () => {
    const out = await runWithVision({ tapir: 0.1, coins: 0.2 });
    assert.deepEqual(out.textCardScenes, [1]);
    assert.equal(out.scenes[0].fallbackRung, 'text_card');
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('vision rejected')));
  });
});
