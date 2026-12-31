import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { getYouTubeSourcingCapability, sourceRealVisualsForScenes } from '../../server/stockMedia';
import type { CreatorWorkspace, ReelScene } from '../types/studio';

describe('Footage sourcing (DIAGNOSIS 2-S5, 2-S6, 2-S8)', () => {
  it('searches the concrete nouns and uses a text card when nothing matches', async () => {
    const realFetch = globalThis.fetch;
    const queries: string[] = [];
    globalThis.fetch = (async (input: unknown) => {
      const url = new URL(String(input));
      queries.push(url.searchParams.get('q') ?? '');
      return new Response(JSON.stringify({ results: [], hits: [] }), { status: 200 });
    }) as typeof fetch;
    try {
      const scene = {
        sceneNumber: 1, durationSec: 3, visualSourceType: 'licensed_stock', visualDescription: 'a quiet desk',
        onScreenCaption: 'x', voiceoverLine: 'x', soundCue: '', safeZoneNote: '', concreteNouns: ['zzqx'],
      } as ReelScene;
      const out = await sourceRealVisualsForScenes({
        workspace: { id: 'test-ws', materials: [] } as unknown as CreatorWorkspace,
        scenes: [scene],
        reelTitle: 'Test', fetchImpl: globalThis.fetch,
      });
      assert.deepEqual(out.textCardScenes, [1]);
      assert.equal(out.scenes[0].fallbackRung, 'text_card');
      assert.ok(queries.includes('zzqx'));
    } finally {
      globalThis.fetch = realFetch;
    }
  });
  it('falls back to a labelled text card instead of throwing when the recipe disallows text cards (v4)', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ results: [], hits: [] }), { status: 200 })) as typeof fetch;
    try {
      const scene = {
        sceneNumber: 1, durationSec: 3, visualSourceType: 'licensed_stock', visualDescription: 'a quiet desk',
        onScreenCaption: 'rent first', voiceoverLine: 'rent leaves first', soundCue: '', safeZoneNote: '', concreteNouns: ['zzqx'],
      } as ReelScene;
      const recipe = { visual: { textCardAllowed: false } } as never;
      const out = await sourceRealVisualsForScenes({
        workspace: { id: 'test-ws', materials: [] } as unknown as CreatorWorkspace,
        scenes: [scene],
        reelTitle: 'Test',
        recipe, fetchImpl: globalThis.fetch,
      });
      assert.deepEqual(out.textCardScenes, [1]);
      assert.equal(out.scenes[0].visualSourceType, 'text_card');
      assert.ok(out.visualFallbackNotes.some((n) => n.includes('recipe disallows text cards')));
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('discloses skipped YouTube sourcing when YOUTUBE_API_KEY is missing and Instagram pasted-URL status', async () => {
    const prevKey = process.env.YOUTUBE_API_KEY;
    delete process.env.YOUTUBE_API_KEY;
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ results: [], hits: [] }), { status: 200 })) as typeof fetch;
    try {
      const scene = {
        sceneNumber: 1, durationSec: 3, visualSourceType: 'licensed_stock', visualDescription: 'a desk',
        onScreenCaption: 'start early', voiceoverLine: 'start early today', soundCue: '', safeZoneNote: '', concreteNouns: ['zzqx'],
      } as ReelScene;
      const out = await sourceRealVisualsForScenes({
        workspace: { id: 'test-ws', materials: [] } as unknown as CreatorWorkspace,
        scenes: [scene],
        reelTitle: 'Test',
      });
      assert.equal(out.visualSourcingStatus.youtube.status, 'skipped');
      assert.match(
        out.visualSourcingStatus.youtube.reason,
        /^YouTube sourcing skipped: YOUTUBE_API_KEY not set in Secrets/
      );
      assert.equal(out.visualSourcingStatus.instagram.status, 'pasted_only');
      assert.ok(
        out.visualFallbackNotes.some((n) =>
          /^YouTube sourcing skipped: YOUTUBE_API_KEY not set in Secrets/.test(n)
        )
      );
      assert.ok(
        out.visualFallbackNotes.some((n) => /Instagram sourcing: pasted URLs only/i.test(n))
      );
    } finally {
      globalThis.fetch = realFetch;
      if (prevKey !== undefined) process.env.YOUTUBE_API_KEY = prevKey;
    }
  });

  it('reports consistent boolean YOUTUBE_API_KEY and yt-dlp status lines without leaking values', () => {
    const prevKey = process.env.YOUTUBE_API_KEY;
    delete process.env.YOUTUBE_API_KEY;
    try {
      const unsetCap = getYouTubeSourcingCapability();
      assert.equal(unsetCap.apiKeyConfigured, false);
      assert.match(unsetCap.statusLine, /YOUTUBE_API_KEY: unset/);
      assert.ok(unsetCap.ownerAction && unsetCap.ownerAction.includes('YOUTUBE_API_KEY'));

      process.env.YOUTUBE_API_KEY = 'dummy-test-value-never-returned';
      const setCap = getYouTubeSourcingCapability();
      assert.equal(setCap.apiKeyConfigured, true);
      assert.match(setCap.statusLine, /YOUTUBE_API_KEY: set/);
      assert.equal(setCap.statusLine.includes('dummy-test-value'), false);
      assert.equal(setCap.detail.includes('dummy-test-value'), false);
    } finally {
      if (prevKey === undefined) delete process.env.YOUTUBE_API_KEY;
      else process.env.YOUTUBE_API_KEY = prevKey;
    }
  });
});

describe('Licence filtering + relevance threshold at sourcing time', () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1024, 7), Buffer.from([0xff, 0xd9])]) // batch89 EOI tail;

  function openverseItem(id: string, title: string, license: string, tags: string[]) {
    return {
      id, title, creator: 'Test Creator', license, license_version: '4.0',
      foreign_landing_url: `https://example.com/photos/${id}`,
      url: `https://images.example.com/${id}.jpg`,
      tags: tags.map((name) => ({ name })),
    };
  }

  async function runSourcing(opts: {
    wsId: string;
    results: ReturnType<typeof openverseItem>[];
    scene: Partial<ReelScene>;
    mode?: 'personal' | 'agency';
    videoSourcing?: boolean;
    youtubeRung?: never;
  }) {
    const realFetch = globalThis.fetch;
    const savedPixabay = process.env.PIXABAY_API_KEY;
    delete process.env.PIXABAY_API_KEY;
    const urls: string[] = [];
    globalThis.fetch = (async (input: unknown) => {
      const url = new URL(String(input));
      urls.push(url.toString());
      if (url.hostname === 'commons.wikimedia.org') {
        return new Response(JSON.stringify({ query: { pages: {} } }), { status: 200 });
      }
      if (url.hostname === 'api.openverse.org') {
        return new Response(JSON.stringify({ results: opts.results }), { status: 200 });
      }
      return new Response(jpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }) as typeof fetch;
    const workspace = { id: opts.wsId, materials: [] } as unknown as CreatorWorkspace;
    const scene = {
      sceneNumber: 1, durationSec: 3, visualSourceType: 'licensed_stock',
      visualDescription: 'cash money on a desk', onScreenCaption: 'cash loses value',
      voiceoverLine: 'idle cash loses value', soundCue: '', safeZoneNote: '',
      concreteNouns: ['cash', 'money'],
      ...opts.scene,
    } as ReelScene;
    try {
      const out = await sourceRealVisualsForScenes({
        workspace, scenes: [scene], reelTitle: 'Savings vs inflation',
        mode: opts.mode, videoSourcing: opts.videoSourcing,
        youtubeRung: opts.youtubeRung as never, fetchImpl: globalThis.fetch,
      });
      return { out, workspace, urls };
    } finally {
      globalThis.fetch = realFetch;
      if (savedPixabay != null) process.env.PIXABAY_API_KEY = savedPixabay;
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', opts.wsId), { recursive: true, force: true });
    }
  }

  it('agency (default) filters CC-BY-NC at sourcing and fills with usable stock', async () => {
    const { out, workspace, urls } = await runSourcing({
      wsId: 'test-ws-agency-nc',
      results: [
        openverseItem('nc1', 'Cash money banknotes', 'by-nc', ['cash', 'money', 'banknotes']),
        openverseItem('by1', 'Cash money coins', 'by', ['cash', 'money', 'coins']),
      ],
      scene: {},
    });
    assert.deepEqual(out.textCardScenes, []);
    const materials = (workspace as unknown as { materials: Array<{ licence: string; commercialAllowed: boolean }> }).materials;
    assert.equal(materials[0].licence, 'CC-BY 4.0');
    assert.equal(materials[0].commercialAllowed, true);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('filtered') && n.includes('CC-BY-NC')));
    assert.ok(urls.some((u) => u.includes('license_type=commercial')));
  });

  it('agency with only NC stock falls through to the YouTube rung, then text card', async () => {
    let rungCalls = 0;
    const { out } = await runSourcing({
      wsId: 'test-ws-agency-nc-only',
      results: [openverseItem('nc2', 'Cash money banknotes', 'by-nc-nd', ['cash', 'money'])],
      scene: {},
      videoSourcing: true,
      youtubeRung: (async () => {
        rungCalls += 1;
        return { asset: null, note: 'Scene 1: YouTube rung unavailable in test.' };
      }) as never,
    });
    assert.equal(rungCalls, 1);
    assert.deepEqual(out.textCardScenes, [1]);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('filtered') && n.includes('CC-BY-NC-ND')));
  });

  it('personal mode keeps NC stock, recorded honestly with a warning note', async () => {
    const { out, workspace, urls } = await runSourcing({
      wsId: 'test-ws-personal-nc',
      results: [openverseItem('nc3', 'Cash money banknotes', 'by-nc', ['cash', 'money'])],
      scene: {},
      mode: 'personal',
    });
    assert.deepEqual(out.textCardScenes, []);
    const materials = (workspace as unknown as { materials: Array<{ licence: string; commercialAllowed: boolean }> }).materials;
    assert.equal(materials[0].licence, 'CC-BY-NC 4.0');
    assert.equal(materials[0].commercialAllowed, false);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('personal mode kept')));
    assert.ok(!urls.some((u) => u.includes('license_type=commercial')));
  });

  it('irrelevant stock below threshold falls through instead of filling', async () => {
    const { out } = await runSourcing({
      wsId: 'test-ws-irrelevant',
      results: [
        openverseItem('bass1', 'Double bass player fingers', 'by', ['double bass', 'musician', 'fingers', 'instrument']),
      ],
      scene: {
        concreteNouns: ['cash', 'fingers'],
        visualDescription: 'hands holding cash',
        onScreenCaption: 'cash loses value',
        voiceoverLine: 'idle cash loses value',
      },
    });
    assert.deepEqual(out.textCardScenes, [1]);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('relevance threshold')));
  });

  it('relevant synonym stock fills the scene', async () => {
    const { out } = await runSourcing({
      wsId: 'test-ws-synonym',
      results: [
        openverseItem('coins1', 'Coins and piggy bank', 'by', ['coins', 'piggy bank', 'finance']),
      ],
      scene: {
        concreteNouns: ['money', 'savings'],
        visualDescription: 'savings growing over time',
        onScreenCaption: 'savings grow',
        voiceoverLine: 'your savings grow slowly',
      },
    });
    assert.deepEqual(out.textCardScenes, []);
    assert.equal(out.scenes[0].fallbackRung, 'candidate');
  });
});

describe('Licence filtering + relevance threshold at sourcing time', () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1024, 7), Buffer.from([0xff, 0xd9])]) // batch89 EOI tail;

  function openverseItem(id: string, title: string, license: string, tags: string[]) {
    return {
      id, title, creator: 'Test Creator', license, license_version: '4.0',
      foreign_landing_url: `https://example.com/photos/${id}`,
      url: `https://images.example.com/${id}.jpg`,
      tags: tags.map((name) => ({ name })),
    };
  }

  async function runSourcing(opts: {
    wsId: string;
    results: ReturnType<typeof openverseItem>[];
    scene: Partial<ReelScene>;
    mode?: 'personal' | 'agency';
    videoSourcing?: boolean;
    youtubeRung?: never;
  }) {
    const realFetch = globalThis.fetch;
    const savedPixabay = process.env.PIXABAY_API_KEY;
    delete process.env.PIXABAY_API_KEY;
    const urls: string[] = [];
    globalThis.fetch = (async (input: unknown) => {
      const url = new URL(String(input));
      urls.push(url.toString());
      if (url.hostname === 'commons.wikimedia.org') {
        return new Response(JSON.stringify({ query: { pages: {} } }), { status: 200 });
      }
      if (url.hostname === 'api.openverse.org') {
        return new Response(JSON.stringify({ results: opts.results }), { status: 200 });
      }
      return new Response(jpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }) as typeof fetch;
    const workspace = { id: opts.wsId, materials: [] } as unknown as CreatorWorkspace;
    const scene = {
      sceneNumber: 1, durationSec: 3, visualSourceType: 'licensed_stock',
      visualDescription: 'cash money on a desk', onScreenCaption: 'cash loses value',
      voiceoverLine: 'idle cash loses value', soundCue: '', safeZoneNote: '',
      concreteNouns: ['cash', 'money'],
      ...opts.scene,
    } as ReelScene;
    try {
      const out = await sourceRealVisualsForScenes({
        workspace, scenes: [scene], reelTitle: 'Savings vs inflation',
        mode: opts.mode, videoSourcing: opts.videoSourcing,
        youtubeRung: opts.youtubeRung as never, fetchImpl: globalThis.fetch,
      });
      return { out, workspace, urls };
    } finally {
      globalThis.fetch = realFetch;
      if (savedPixabay != null) process.env.PIXABAY_API_KEY = savedPixabay;
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', opts.wsId), { recursive: true, force: true });
    }
  }

  it('agency (default) filters CC-BY-NC at sourcing and fills with usable stock', async () => {
    const { out, workspace, urls } = await runSourcing({
      wsId: 'test-ws-agency-nc',
      results: [
        openverseItem('nc1', 'Cash money banknotes', 'by-nc', ['cash', 'money', 'banknotes']),
        openverseItem('by1', 'Cash money coins', 'by', ['cash', 'money', 'coins']),
      ],
      scene: {},
    });
    assert.deepEqual(out.textCardScenes, []);
    const materials = (workspace as unknown as { materials: Array<{ licence: string; commercialAllowed: boolean }> }).materials;
    assert.equal(materials[0].licence, 'CC-BY 4.0');
    assert.equal(materials[0].commercialAllowed, true);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('filtered') && n.includes('CC-BY-NC')));
    assert.ok(urls.some((u) => u.includes('license_type=commercial')));
  });

  it('agency with only NC stock falls through to the YouTube rung, then text card', async () => {
    let rungCalls = 0;
    const { out } = await runSourcing({
      wsId: 'test-ws-agency-nc-only',
      results: [openverseItem('nc2', 'Cash money banknotes', 'by-nc-nd', ['cash', 'money'])],
      scene: {},
      videoSourcing: true,
      youtubeRung: (async () => {
        rungCalls += 1;
        return { asset: null, note: 'Scene 1: YouTube rung unavailable in test.' };
      }) as never,
    });
    assert.equal(rungCalls, 1);
    assert.deepEqual(out.textCardScenes, [1]);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('filtered') && n.includes('CC-BY-NC-ND')));
  });

  it('personal mode keeps NC stock, recorded honestly with a warning note', async () => {
    const { out, workspace, urls } = await runSourcing({
      wsId: 'test-ws-personal-nc',
      results: [openverseItem('nc3', 'Cash money banknotes', 'by-nc', ['cash', 'money'])],
      scene: {},
      mode: 'personal',
    });
    assert.deepEqual(out.textCardScenes, []);
    const materials = (workspace as unknown as { materials: Array<{ licence: string; commercialAllowed: boolean }> }).materials;
    assert.equal(materials[0].licence, 'CC-BY-NC 4.0');
    assert.equal(materials[0].commercialAllowed, false);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('personal mode kept')));
    assert.ok(!urls.some((u) => u.includes('license_type=commercial')));
  });

  it('irrelevant stock below threshold falls through instead of filling', async () => {
    const { out } = await runSourcing({
      wsId: 'test-ws-irrelevant',
      results: [
        openverseItem('bass1', 'Double bass player fingers', 'by', ['double bass', 'musician', 'fingers', 'instrument']),
      ],
      scene: {
        concreteNouns: ['cash', 'fingers'],
        visualDescription: 'hands holding cash',
        onScreenCaption: 'cash loses value',
        voiceoverLine: 'idle cash loses value',
      },
    });
    assert.deepEqual(out.textCardScenes, [1]);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('relevance threshold')));
  });

  it('relevant synonym stock fills the scene', async () => {
    const { out } = await runSourcing({
      wsId: 'test-ws-synonym',
      results: [
        openverseItem('coins1', 'Coins and piggy bank', 'by', ['coins', 'piggy bank', 'finance']),
      ],
      scene: {
        concreteNouns: ['money', 'savings'],
        visualDescription: 'savings growing over time',
        onScreenCaption: 'savings grow',
        voiceoverLine: 'your savings grow slowly',
      },
    });
    assert.deepEqual(out.textCardScenes, []);
    assert.equal(out.scenes[0].fallbackRung, 'candidate');
  });
});
