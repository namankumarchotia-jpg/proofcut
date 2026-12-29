// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifyKeylessZero,
  classifyOpenverseZero,
  searchKeylessImagesWithFallback,
  wikimediaFallbackQueries,
} from './openverseFallback';
import { resolveKeylessPacing } from './keylessQueryLadder';
import { sourceRealVisualsForScenes, type StockCandidate } from './stockMedia';

const cand = (provider: StockCandidate['provider'], licence: string): StockCandidate => ({
  id: 'x1', title: 'Piggy bank coins', mediaUrl: 'https://images.example.com/a.jpg',
  sourcePageUrl: 'https://example.com/a', creatorCredit: 'T', provider,
  mediaType: 'image', licence, tags: ['piggy', 'bank'],
});
const noSleep = async () => {};

describe('wikimediaFallbackQueries (concrete-noun ladder, 21 Dec)', () => {
  test('abstract scene query leads with concrete pair, singles last', () => {
    // Old ladder burned 3 rungs before "inflation money" and never
    // tried a single noun; panel smoke zeroed twice on it.
    expect(wikimediaFallbackQueries('savings account inflation money')).toEqual([
      'inflation money',
      'savings account inflation money',
      'account inflation',
      'savings account',
      'money',
      'savings',
      'inflation',
    ]);
    expect(wikimediaFallbackQueries('piggy bank coins')[0]).toBe('bank coins');
    expect(wikimediaFallbackQueries('piggy bank')).toEqual([
      'piggy bank', 'piggy', 'bank',
    ]);
    // Generic noun never becomes a single-noun rung.
    expect(wikimediaFallbackQueries('face camera')).toEqual(['face camera', 'camera']);
    expect(wikimediaFallbackQueries('money')).toEqual(['money']);
    expect(wikimediaFallbackQueries('')).toEqual([]);
  });
});

describe('classifyKeylessZero', () => {
  test('429 throttling is named, not read as empty', () => {
    expect(classifyOpenverseZero(['Openverse Image search failed (HTTP 429); treated as no candidates, disclosed.']))
      .toBe('throttled_429');
    expect(classifyKeylessZero(['Wikimedia Image search failed (API error maxlag: Waiting for lag); treated as no candidates, disclosed.']))
      .toBe('throttled_429');
    expect(classifyKeylessZero(['Openverse Image search failed (HTTP 503); treated as no candidates, disclosed.']))
      .toBe('http_error');
    expect(classifyKeylessZero(['Wikimedia Image returned 12 raw page(s) for "money" but 0 usable candidates (screened out: 12 mime/url/screen); disclosed.']))
      .toBe('screened_out');
    expect(classifyKeylessZero([])).toBe('empty_results');
  });
});

describe('searchKeylessImagesWithFallback', () => {
  test('Openverse hits: no fallback, licence verbatim untouched', async () => {
    let wmCalls = 0;
    const r = await searchKeylessImagesWithFallback('piggy bank', {
      openverseFn: async () => [cand('Openverse Image', 'CC BY-NC 4.0')],
      wikimediaFn: async () => { wmCalls += 1; return []; },
      sleepFn: noSleep,
    });
    expect(r.providerUsed).toBe('Openverse Image');
    expect(r.fallbackUsed).toBe(false);
    expect(wmCalls).toBe(0);
    expect(r.candidates[0].licence).toBe('CC BY-NC 4.0');
  });

  test('Openverse 429 zero: concrete pair first, licence verbatim', async () => {
    const tried: string[] = [];
    const sleeps: number[] = [];
    const r = await searchKeylessImagesWithFallback('savings account inflation money', {
      openverseFn: async (_q, opts) => {
        opts?.onNote?.('Openverse Image search failed (HTTP 429); treated as no candidates, disclosed.');
        return [];
      },
      wikimediaFn: async (q) => {
        tried.push(q);
        return q === 'savings account inflation money'
          ? [cand('Wikimedia Image', 'CC BY-SA 4.0')] : [];
      },
      sleepFn: async (ms) => { sleeps.push(ms); },
    });
    expect(r.openverseCount).toBe(0);
    expect(r.openverseZeroReason).toBe('throttled_429');
    expect(r.fallbackUsed).toBe(true);
    expect(tried).toEqual(['inflation money', 'savings account inflation money']);
    expect(sleeps).toEqual([350]); // rung spacing, no back-to-back burn
    expect(r.providerUsed).toBe('Wikimedia Image');
    expect(r.wikimediaZeroReason).toBeNull();
    expect(r.candidates[0].licence).toBe('CC BY-SA 4.0');
    expect(r.disclosure).toContain('HTTP 429');
    expect(r.notes.join(' ')).toContain('retrying shortened concrete-noun query');
  });

  test('transient Wikimedia 429: one backoff retry of same rung recovers', async () => {
    let calls = 0;
    const sleeps: number[] = [];
    const r = await searchKeylessImagesWithFallback('piggy bank coins', {
      openverseFn: async (_q, opts) => {
        opts?.onNote?.('Openverse Image search failed (HTTP 429); treated as no candidates, disclosed.');
        return [];
      },
      wikimediaFn: async (_q, opts) => {
        calls += 1;
        if (calls === 1) {
          opts?.onNote?.('Wikimedia Image search failed (HTTP 429); treated as no candidates, disclosed.');
          return [];
        }
        return [cand('Wikimedia Image', 'Public domain')];
      },
      sleepFn: async (ms) => { sleeps.push(ms); },
    });
    expect(calls).toBe(2);
    expect(r.retries).toBe(1);
    expect(sleeps).toEqual([1500]);
    expect(r.wikimediaCount).toBe(1);
    expect(r.candidates[0].licence).toBe('Public domain');
    expect(r.notes.join(' ')).toContain('backing off 1500ms');
  });

  test('pairs empty: single concrete noun last resort still returns', async () => {
    const r = await searchKeylessImagesWithFallback('savings account inflation money', {
      openverseFn: async () => [],
      wikimediaFn: async (q) =>
        q === 'money' ? [cand('Wikimedia Image', 'CC0')] : [],
      sleepFn: noSleep,
    });
    expect(r.wikimediaQueriesTried).toContain('money');
    expect(r.wikimediaCount).toBe(1);
    expect(r.candidates[0].licence).toBe('CC0');
  });

  test('Openverse throw + Wikimedia zero: disclosed empty with reason, never silent', async () => {
    const r = await searchKeylessImagesWithFallback('piggy bank', {
      openverseFn: async () => { throw new Error('socket reset'); },
      wikimediaFn: async () => [],
      sleepFn: noSleep,
    });
    expect(r.candidates).toEqual([]);
    expect(r.providerUsed).toBeNull();
    expect(r.openverseZeroReason).toBe('search_error');
    expect(r.wikimediaZeroReason).toBe('empty_results');
    expect(r.disclosure).toContain('also returned 0 (empty_results)');
    expect(r.notes.join(' ')).toContain('socket reset');
  });

  // 21 Dec regression: pacing is provider etiquette, not a unit
  // test tax. Mocked search fns with NO sleeper must run the same
  // rungs + transient retry instantly (was 350ms/rung + 1.5s
  // backoff of real sleep; batch9b/10b/12a/14e timed out at 5s).
  test('mocked transport, no sleeper: retry + spacing do not really sleep', async () => {
    let wmCalls = 0;
    const started = Date.now();
    const r = await searchKeylessImagesWithFallback('piggy bank coins', {
      openverseFn: async (_q, opts) => {
        opts?.onNote?.('Openverse Image search failed (HTTP 429); treated as no candidates, disclosed.');
        return [];
      },
      wikimediaFn: async (q, opts) => {
        wmCalls += 1;
        if (wmCalls === 1) {
          opts?.onNote?.('Wikimedia Image search failed (HTTP 429); treated as no candidates, disclosed.');
          return [];
        }
        return q === 'piggy bank coins'
          ? [cand('Wikimedia Image', 'CC BY-SA 4.0')] : [];
      },
      // deliberately no sleepFn
    });
    // Live pacing would cost >= 1500ms backoff + 350ms spacing.
    expect(Date.now() - started).toBeLessThan(1000);
    expect(r.retries).toBe(1);
    expect(r.wikimediaCount).toBe(1);
    expect(r.candidates[0].licence).toBe('CC BY-SA 4.0');
    // Honest note: the delay that actually happened, not 1500ms.
    expect(r.notes.join(' ')).toContain('backing off 0ms');
  });
});

describe('resolveKeylessPacing (mocked paths never stall, live still paces)', () => {
  test('real transport: live 350ms spacing + 1.5s backoff', () => {
    const p = resolveKeylessPacing({ fetchSwapped: false, env: {} });
    expect(p).toMatchObject({
      spacingMs: 350, backoffMs: 1500, paced: true, reason: 'live_transport',
    });
  });

  test('mocked transport resolves to no wait, every injection route', () => {
    for (const opts of [
      { fetchImpl: async () => new Response('{}') },
      { pinnedResolver: async () => [] },
      { pinnedConnector: async () => { throw new Error('mock'); } },
      { searchFnInjected: true },
      { fetchSwapped: true },
    ]) {
      expect(resolveKeylessPacing({ ...opts, env: {} })).toMatchObject({
        spacingMs: 0, backoffMs: 0, paced: false, reason: 'mocked_transport',
      });
    }
  });

  test('explicit sleeper/values win over mocked detection and env', () => {
    const sleeps: number[] = [];
    const sleepFn = async (ms: number) => { sleeps.push(ms); };
    const p = resolveKeylessPacing({
      sleepFn, fetchImpl: async () => new Response('{}'),
      env: { PROOFCUT_KEYLESS_PACING: 'off' },
    });
    expect(p).toMatchObject({ spacingMs: 350, backoffMs: 1500, reason: 'explicit' });
    expect(p.sleep).toBe(sleepFn);
    expect(resolveKeylessPacing({
      querySpacingMs: 0, retryBackoffMs: 25, fetchSwapped: false,
      env: { PROOFCUT_KEYLESS_PACING: 'on' },
    })).toMatchObject({ spacingMs: 0, backoffMs: 25, reason: 'explicit' });
    // Corrupt explicit values are ignored, not slept on.
    expect(resolveKeylessPacing({
      querySpacingMs: Number.NaN, fetchSwapped: false, env: {},
    }).spacingMs).toBe(350);
  });

  test('env seam forces pacing off, or on for a live smoke under a harness', () => {
    expect(resolveKeylessPacing({
      fetchSwapped: false, env: { PROOFCUT_KEYLESS_PACING: 'off' },
    })).toMatchObject({ spacingMs: 0, backoffMs: 0, reason: 'env_off' });
    expect(resolveKeylessPacing({
      fetchImpl: async () => new Response('{}'),
      env: { PROOFCUT_KEYLESS_PACING: 'on' },
    })).toMatchObject({ spacingMs: 350, backoffMs: 1500, reason: 'env_on' });
  });

  test('stock pool: explicit recording sleeper observes 350ms rung spacing, no real wait', async () => {
    const id = 'test-ws-keyless-pacing';
    const sleeps: number[] = [];
    const started = Date.now();
    try {
      const out = await sourceRealVisualsForScenes({
        workspace: { id, materials: [] } as never,
        scenes: [{
          sceneNumber: 1, durationSec: 3, visualSourceType: 'licensed_stock',
          visualDescription: 'cash money', onScreenCaption: 'cash money',
          voiceoverLine: 'cash money', soundCue: '', safeZoneNote: '',
          concreteNouns: ['cash', 'money'],
        }] as never,
        reelTitle: 'Savings',
        stockVision: false,
        videoSourcing: false,
        fetchImpl: (async () =>
          new Response(JSON.stringify({ hits: [], results: [] }), { status: 200 })
        ) as typeof fetch,
        keylessSleepFn: async (ms) => { sleeps.push(ms); },
      });
      expect(Date.now() - started).toBeLessThan(2000);
      expect(sleeps.length).toBeGreaterThanOrEqual(1);
      expect(sleeps.every((ms) => ms === 350)).toBe(true);
      expect(out.visualFallbackNotes.join(' ')).toContain('Keyless fallback:');
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', id),
        { recursive: true, force: true });
    }
  });
});
