import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  BGM_ARRANGE_CAP_MS,
  BGM_SOURCING_CAP_MS,
  CRITIQUE_CAP_MS,
  CRITIQUE_FLOOR_MS,
  EYES_EARS_CAP_MS,
  EYES_EARS_FLOOR_MS,
  FINALIZE_RESERVE_MS,
  JOB_WATCHDOG_MS,
  MEME_CARD_CAP_MS,
  OPTIONAL_STAGE_MIN_MS,
  PIPELINE_STAGE_LABELS,
  RESERVE_AFTER_BGM_MS,
  RESERVE_AFTER_EYES_MS,
  RESERVE_AFTER_MEME_MS,
  RESERVE_AFTER_SOURCING_MS,
  RESERVE_AFTER_VOICE_MS,
  SOURCING_FLOOR_MS,
  VOICE_CHAIN_CAP_MS,
  VOICE_FLOOR_MS,
  critiqueBudgetMs,
  stageBudgetMs,
} from './jobDeadline';
import {
  SOURCING_PREMISE_BUDGET_MS,
  SOURCING_TOTAL_BUDGET_MS,
  createSourcingBudget,
} from './sourcingDeadline';
import { sourceBgmForReel, type FetchFn } from './bgmSourcing';
import { _resetMemeCardCacheForTests, sourceMemeCardsForPoints } from './memeCard';
import { transcribeWavWithEarsLane, type SttEarsClient } from './sttEars';
import { generateVoiceoverWithChain } from './voiceChain';
import { MakeReelJobStore, DEFAULT_MAX_JOB_MS } from './makeReelJobs';
import type { CreatorWorkspace } from '../src/types/studio';
import type { RapidListPoint } from '../src/lib/rapidListFormat';

// Batch 12D: whole-job deadline budgeting. Live defect 14 Dec attempt 2:
// BGM ~2min + sourcing 240s left <3min for voice/eyes/meme/critique,
// JOB_TIMEOUT at a stale "2A" label, critique spend 0. No live/quota
// calls here — hangs are mocked fetch/client seams.

describe('batch12d budget math vs remaining job time', () => {
  it('caps and reserves sum inside the 600s watchdog', () => {
    assert.equal(JOB_WATCHDOG_MS, 600_000);
    assert.equal(DEFAULT_MAX_JOB_MS, JOB_WATCHDOG_MS);
    assert.equal(BGM_SOURCING_CAP_MS, 45_000);
    assert.equal(MEME_CARD_CAP_MS, 45_000);
    assert.equal(
      RESERVE_AFTER_SOURCING_MS,
      VOICE_CHAIN_CAP_MS + BGM_ARRANGE_CAP_MS + EYES_EARS_CAP_MS +
        MEME_CARD_CAP_MS + CRITIQUE_CAP_MS + FINALIZE_RESERVE_MS
    );
    assert.equal(RESERVE_AFTER_SOURCING_MS, 280_000);
    assert.equal(RESERVE_AFTER_BGM_MS, SOURCING_FLOOR_MS + RESERVE_AFTER_SOURCING_MS);
    // Even BGM + full sourcing + full reserve fits the watchdog when
    // script work is quick; when it is not, budgets shrink (below).
    assert.ok(
      BGM_SOURCING_CAP_MS + SOURCING_TOTAL_BUDGET_MS + RESERVE_AFTER_SOURCING_MS <=
        JOB_WATCHDOG_MS
    );
  });

  it('attempt-2 timeline: sourcing shrinks so critique reserve survives', () => {
    // Sourcing starting ~150s into the job (BGM/script already spent).
    const remaining = JOB_WATCHDOG_MS - 150_000;
    const sourcing = stageBudgetMs({
      capMs: SOURCING_TOTAL_BUDGET_MS,
      remainingMs: remaining,
      reserveAfterMs: RESERVE_AFTER_SOURCING_MS,
      floorMs: SOURCING_FLOOR_MS,
    });
    assert.equal(sourcing, 120_000); // 16 Dec cap, under remaining-reserve 170s
    assert.ok(remaining - sourcing >= RESERVE_AFTER_SOURCING_MS);
    // Premise child is clamped by the shrunk total.
    const budget = createSourcingBudget({ budgetMs: sourcing });
    assert.equal(
      budget.child(SOURCING_PREMISE_BUDGET_MS, 'premise sourcing').budgetMs,
      SOURCING_PREMISE_BUDGET_MS
    );
    const squeezed = createSourcingBudget({ budgetMs: SOURCING_FLOOR_MS });
    assert.equal(
      squeezed.child(SOURCING_PREMISE_BUDGET_MS, 'premise sourcing').budgetMs,
      SOURCING_FLOOR_MS
    );
  });

  it('early stages get their full cap; late optional stages shrink to skip', () => {
    assert.equal(
      stageBudgetMs({ capMs: BGM_SOURCING_CAP_MS, remainingMs: 540_000, reserveAfterMs: RESERVE_AFTER_BGM_MS }),
      BGM_SOURCING_CAP_MS
    );
    // Script ate the job: BGM (optional) gets nothing, meme likewise.
    assert.ok(
      stageBudgetMs({ capMs: BGM_SOURCING_CAP_MS, remainingMs: 300_000, reserveAfterMs: RESERVE_AFTER_BGM_MS }) <
        OPTIONAL_STAGE_MIN_MS
    );
    assert.ok(
      stageBudgetMs({ capMs: MEME_CARD_CAP_MS, remainingMs: 60_000, reserveAfterMs: RESERVE_AFTER_MEME_MS }) <
        OPTIONAL_STAGE_MIN_MS
    );
    assert.equal(
      stageBudgetMs({ capMs: MEME_CARD_CAP_MS, remainingMs: 200_000, reserveAfterMs: RESERVE_AFTER_MEME_MS }),
      MEME_CARD_CAP_MS
    );
  });

  it('floors: sourcing/voice/eyes still attempt; never above cap or remaining', () => {
    assert.equal(
      stageBudgetMs({
        capMs: SOURCING_TOTAL_BUDGET_MS, remainingMs: 120_000,
        reserveAfterMs: RESERVE_AFTER_SOURCING_MS, floorMs: SOURCING_FLOOR_MS,
      }),
      SOURCING_FLOOR_MS
    );
    assert.equal(
      stageBudgetMs({
        capMs: VOICE_CHAIN_CAP_MS, remainingMs: 100_000,
        reserveAfterMs: RESERVE_AFTER_VOICE_MS, floorMs: VOICE_FLOOR_MS,
      }),
      VOICE_FLOOR_MS
    );
    assert.equal(
      stageBudgetMs({
        capMs: EYES_EARS_CAP_MS, remainingMs: 90_000,
        reserveAfterMs: RESERVE_AFTER_EYES_MS, floorMs: EYES_EARS_FLOOR_MS,
      }),
      EYES_EARS_FLOOR_MS
    );
    assert.equal(stageBudgetMs({ capMs: 45_000, remainingMs: 0, reserveAfterMs: 0 }), 0);
    assert.equal(
      stageBudgetMs({ capMs: 45_000, remainingMs: 10_000, reserveAfterMs: 0, floorMs: 60_000 }),
      10_000
    );
  });

  it('critique reserve sizing, two windows when reserve held, capped; no invented floor (b37)', () => {
    assert.equal(CRITIQUE_FLOOR_MS, 22_000);
    // Batch 37: exhausted/corrupt remaining is a disclosed skip (0),
    // never a 22s window invented past the watchdog.
    assert.equal(critiqueBudgetMs(0), 0);
    assert.equal(critiqueBudgetMs(NaN), 0);
    assert.equal(critiqueBudgetMs(30_000), 30_000 - FINALIZE_RESERVE_MS);
    assert.equal(critiqueBudgetMs(CRITIQUE_FLOOR_MS + FINALIZE_RESERVE_MS), CRITIQUE_FLOOR_MS);
    assert.equal(critiqueBudgetMs(CRITIQUE_CAP_MS + FINALIZE_RESERVE_MS), CRITIQUE_CAP_MS);
    assert.equal(critiqueBudgetMs(600_000), CRITIQUE_CAP_MS);
  });
});

/** Fetch that hangs until its abort signal fires (hung host). */
function hangingFetch(counter?: { calls: number }): FetchFn {
  return ((_url: string, init?: RequestInit) => {
    if (counter) counter.calls += 1;
    return new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) return; // hangs forever — the cap must prevent this path
      signal.addEventListener('abort', () =>
        reject(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }))
      );
    });
  }) as FetchFn;
}

function syntheticWav(seconds = 1, rate = 8000): Buffer {
  const frames = Math.round(seconds * rate);
  const buf = Buffer.alloc(44 + frames * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + frames * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(frames * 2, 40);
  return buf;
}

const OPENVERSE_ONE_TRACK = {
  result_count: 1,
  results: [
    {
      id: 'track-1',
      title: 'Test Track',
      foreign_landing_url: 'https://example.com/track/1',
      url: 'https://cdn.example.com/track.wav',
      creator: 'Test Creator',
      license: 'cc0',
      license_version: '1.0',
      license_url: 'https://creativecommons.org/publicdomain/zero/1.0/',
      provider: 'jamendo',
      category: 'music',
      duration: 120_000,
      tags: [],
    },
  ],
};

describe('batch12d BGM overall cap (mocked hang)', () => {
  it('hung search: cap fallthrough to honest no-music, disclosed', async () => {
    const counter = { calls: 0 };
    const t0 = Date.now();
    const out = await sourceBgmForReel({
      creatorId: 'test-ws-12d-bgm-search',
      mood: 'punchy',
      fetchFn: hangingFetch(counter),
      budgetMs: 400,
      analyzeAudio: false,
    });
    assert.ok(counter.calls >= 1, 'hung search was actually attempted');
    assert.ok(Date.now() - t0 < 3_000, 'returned inside the cap, not stacked queries');
    assert.equal(out.asset, null);
    assert.match(out.asset === null ? out.reason : '', /overall cap 0s exhausted|No usable licensed BGM/);
  });

  it('hung download: one clock across queries/candidates, honest null', async () => {
    const counter = { calls: 0 };
    const fetchFn: FetchFn = (async (url: string, init?: RequestInit) => {
      counter.calls += 1;
      if (String(url).includes('api.openverse.org')) {
        return new Response(JSON.stringify(OPENVERSE_ONE_TRACK), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return hangingFetch()(url, init);
    }) as FetchFn;
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-12d-bgm-'));
    try {
      const t0 = Date.now();
      const out = await sourceBgmForReel({
        creatorId: 'test-ws-12d-bgm-dl',
        mood: 'punchy',
        fetchFn,
        budgetMs: 500,
        analyzeAudio: false,
        dataRoot,
      });
      assert.ok(Date.now() - t0 < 3_000);
      assert.equal(out.asset, null);
      assert.match(out.asset === null ? out.reason : '', /cap .* exhausted/);
      // Search+download for query 1, then the cap stops further stacking.
      assert.ok(counter.calls >= 2 && counter.calls <= 3, `search+hung download attempted, then bounded; got ${counter.calls}`);
    } finally {
      fs.rmSync(dataRoot, { recursive: true, force: true });
    }
  });

  it('hung audio analysis: abandoned at cap, track kept metadata-only', async () => {
    const fetchFn: FetchFn = (async (url: string) => {
      if (String(url).includes('api.openverse.org')) {
        return new Response(JSON.stringify(OPENVERSE_ONE_TRACK), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(new Uint8Array(syntheticWav()), {
        status: 200,
        headers: { 'content-type': 'audio/wav' },
      });
    }) as FetchFn;
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-12d-bgm-an-'));
    try {
      const t0 = Date.now();
      const out = await sourceBgmForReel({
        creatorId: 'test-ws-12d-bgm-an',
        mood: 'punchy',
        fetchFn,
        budgetMs: 600,
        audioAnalyzer: () => new Promise<never>(() => undefined), // hangs
        dataRoot,
      });
      assert.ok(Date.now() - t0 < 3_000);
      assert.ok(out.asset, 'downloaded track still selected');
      assert.equal(out.asset ? out.analysis : 'x', null);
      assert.match(out.asset ? out.note : '', /audio analysis unavailable/);
    } finally {
      fs.rmSync(dataRoot, { recursive: true, force: true });
    }
  });

  it('zero budget: no fetch at all, honest null', async () => {
    const counter = { calls: 0 };
    const out = await sourceBgmForReel({
      creatorId: 'test-ws-12d-bgm-zero',
      fetchFn: hangingFetch(counter),
      budgetMs: 0,
    });
    assert.equal(counter.calls, 0);
    assert.equal(out.asset, null);
    assert.match(out.asset === null ? out.reason : '', /cap 0s exhausted/);
  });
});

describe('batch12d meme overall cap (mocked hang)', () => {
  it('hung card downloads: cap fallthrough, remaining points disclosed', async () => {
    _resetMemeCardCacheForTests();
    process.env.PROOFCUT_MEME_CACHE_FILE = `/tmp/imgflip-12d-${Date.now()}.json`;
    const catalogue = [
      'Waiting Skeleton', 'Disaster Girl', 'Two Buttons', 'This Is Fine',
    ].map((name, i) => ({
      id: String(2000 + i), name, url: `https://i.imgflip.com/${2000 + i}.jpg`,
      width: 600, height: 600,
    }));
    const catalogueFetch = (async () => ({
      ok: true,
      json: async () => ({ success: true, data: { memes: catalogue } }),
    })) as unknown as typeof fetch;
    const counter = { calls: 0 };
    const realFetch = globalThis.fetch;
    globalThis.fetch = hangingFetch(counter) as unknown as typeof fetch;
    const workspace = { id: 'test-ws-12d-meme', materials: [] } as unknown as CreatorWorkspace;
    const points: RapidListPoint[] = [
      { index: 1, kind: 'point', label: 'You wait too long to invest', spokenLine: 'Waiting too long costs years', visualQuery: 'face camera' },
      { index: 2, kind: 'point', label: 'Inflation eats your savings', spokenLine: 'Inflation eats your savings', visualQuery: 'clock time' },
      { index: 3, kind: 'point', label: 'Choose habits over motivation', spokenLine: 'Choose systems instead', visualQuery: 'desk' },
    ];
    try {
      const t0 = Date.now();
      const out = await sourceMemeCardsForPoints({
        workspace, points, fetchImpl: catalogueFetch, downloadFetchImpl: globalThis.fetch, budgetMs: 400,
      });
      assert.ok(Date.now() - t0 < 3_000, 'returned inside the cap');
      assert.equal(out.sourcedCount, 0);
      assert.ok(points.every((p) => !p.cardAssetId), 'no card claimed');
      assert.match(out.notes.join(' '), /cap|deadline|timed out/i);
      assert.match(points[2].cardNote ?? '', /cap .* exhausted|download failed/);
      assert.ok(counter.calls >= 1 && counter.calls <= 3, `hung download attempted, then bounded; got ${counter.calls}`);
    } finally {
      globalThis.fetch = realFetch;
      _resetMemeCardCacheForTests();
      delete process.env.PROOFCUT_MEME_CACHE_FILE;
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', 'test-ws-12d-meme'), {
        recursive: true, force: true,
      });
    }
  });
});

describe('batch12d eyes/STT + voice stacking caps (mocked hang)', () => {
  it('STT lane: hung primary bounded by total budget, retry skipped disclosed', async () => {
    let calls = 0;
    const clientFactory = (): SttEarsClient => ({
      models: {
        generateContent: () => {
          calls += 1;
          return new Promise<never>(() => undefined); // hangs; lane timer aborts
        },
      },
    });
    const t0 = Date.now();
    const res = await transcribeWavWithEarsLane({
      wavBase64: 'UklGRg==',
      keySource: 'platform',
      totalDurationSec: 6,
      clientFactory,
      totalBudgetMs: 2_100,
      retryBackoffMs: 0,
    });
    assert.ok(Date.now() - t0 < 3_000);
    assert.equal(calls, 1, 'retry never started past the total cap');
    assert.equal(res.lines.length, 0);
    assert.match(res.attemptedChain.join(' '), /timed out|budget/);
  });

  it('voice chain: exhausted total budget skips attempts to text-led, disclosed', async () => {
    const savedEleven = process.env.ELEVENLABS_API_KEY;
    delete process.env.ELEVENLABS_API_KEY;
    try {
      const t0 = Date.now();
      const out = await generateVoiceoverWithChain({
        text: 'seven reasons your savings lose value',
        styleDirection: 'calm conversational',
        totalBudgetMs: 0,
      });
      assert.ok(Date.now() - t0 < 3_000);
      assert.equal(out.voicePath, 'text_led');
      assert.match(out.budgetNote ?? '', /overall cap 0s exhausted/);
      assert.match(out.voicePathDetail, /Text-led fallback/);
    } finally {
      if (savedEleven != null) process.env.ELEVENLABS_API_KEY = savedEleven;
    }
  });
});

describe('batch12d stage label wiring', () => {
  it('labels are distinct and name the real stage', () => {
    const labels = Object.values(PIPELINE_STAGE_LABELS);
    assert.equal(new Set(labels).size, labels.length);
    assert.match(PIPELINE_STAGE_LABELS.bgmSourcing, /BGM/);
    assert.match(PIPELINE_STAGE_LABELS.sceneSourcing, /Scene Visual Sourcing/);
    assert.match(PIPELINE_STAGE_LABELS.memeSourcing, /Meme/);
    assert.match(PIPELINE_STAGE_LABELS.eyesEars, /Eyes & Ears/);
    assert.match(PIPELINE_STAGE_LABELS.critique, /Critique/);
  });

  it('pipeline reports every label and budgets every stage; server passes deadline', () => {
    const pipeline = fs.readFileSync(path.resolve(process.cwd(), 'server/geminiPipeline.ts'), 'utf8');
    for (const key of Object.keys(PIPELINE_STAGE_LABELS)) {
      assert.ok(
        pipeline.includes(`PIPELINE_STAGE_LABELS.${key}`),
        `geminiPipeline reports PIPELINE_STAGE_LABELS.${key}`
      );
    }
    for (const needle of [
      'budgetMs: bgmBudgetMs',
      'createSourcingBudget({ budgetMs: sourcingBudgetMs })',
      'totalBudgetMs: voiceBudgetMs',
      'timeoutMs: arrangeBudgetMs',
      'budgetMs: eyesBudgetMs',
      'budgetMs: memeBudgetMs',
      'critiqueBudgetMs(jobRemainingMs())',
      'jobDeadlineAtMs',
    ]) {
      assert.ok(pipeline.includes(needle), `geminiPipeline wiring: ${needle}`);
    }
    const server = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    assert.ok(server.includes('jobDeadlineAtMs: jobContext.jobDeadlineAtMs'));
  });

  it('watchdog timeout names the last reported stage, executor gets deadline', async () => {
    const store = new MakeReelJobStore({ dir: null, maxJobMs: 60 });
    let seenDeadline: number | undefined;
    let seenStarted: number | undefined;
    const job = store.start('creator-12d', async (report, _signal, context) => {
      seenDeadline = context.jobDeadlineAtMs;
      seenStarted = context.jobStartedAtMs;
      report({ stage: PIPELINE_STAGE_LABELS.sceneSourcing, progress: 48 });
      await new Promise((r) => setTimeout(r, 500)); // hangs past watchdog
      return { statusCode: 200, body: {} };
    });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(seenStarted, job.createdAt);
    assert.equal(seenDeadline, job.createdAt + 60);
    const done = store.get('creator-12d', job.id);
    assert.equal(done?.status, 'error');
    assert.equal(done?.result?.body.code, 'JOB_TIMEOUT');
    assert.equal(done?.result?.body.stage, PIPELINE_STAGE_LABELS.sceneSourcing);
  });
});
