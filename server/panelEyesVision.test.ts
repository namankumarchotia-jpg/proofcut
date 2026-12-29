import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { runRealEyesAndEarsOnRun } from './eyesAndEars';
import { providerHealth } from './multiLlm';
import {
  createQuotaBudget,
  PANEL_NEXT_CELL_VISION_FLOOR_ENV,
} from './quotaBudget';
import {
  nextCellVisionFloor,
  PANEL_CELL_VISION_BUDGET,
  PANEL_DAY_CAPS,
  PANEL_DAY_RESERVE,
  panelReserveCheck,
} from './panelQuota';
import type { CreatorWorkspace, ReelRun } from '../src/types/studio';

// 18 Dec 2026 eyes-vision failure, mock proof only: in-memory
// quota (stateFile null), mocked Gemini client, zero provider
// calls, real ledger never touched.
const KEYS = [
  'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'USER_GEMINI_API_KEY',
  'GOOGLE_API_KEY_2', 'GEMINI_API_KEY_2', 'OPENAI_API_KEY',
  'OPENROUTER_API_KEY', 'GROQ_API_KEY', 'MODEL_API_KEY',
  'META_MODEL_API_KEY', 'XAI_API_KEY', 'GROK_API_KEY',
  'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID',
  'PROOFCUT_PANEL_VERIFIED_FALLBACKS_ONLY', 'PROOFCUT_VERIFIED_FALLBACKS',
  PANEL_NEXT_CELL_VISION_FLOOR_ENV,
] as const;
const saved = new Map<string, string | undefined>();
beforeEach(() => {
  providerHealth.reset();
  for (const k of KEYS) { saved.set(k, process.env[k]); delete process.env[k]; }
});
afterEach(() => {
  for (const k of KEYS) {
    const v = saved.get(k);
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

const panelQuota = () => createQuotaBudget({
  stateFile: null,
  config: { totalDaily: 20, reserve: PANEL_DAY_RESERVE, caps: { ...PANEL_DAY_CAPS } },
});

const FRAME_DATA_URL = `data:image/jpeg;base64,${
  Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    Buffer.alloc(1024, 7),
    Buffer.from([0xff, 0xd9]),
  ]).toString('base64')}`;

function eyesFixture() {
  const workspace = {
    id: 'test-ws-eyes-vision',
    geminiKeySource: 'platform',
    materials: [{
      id: 'm1', kind: 'creator_image', origin: 'creator_original',
      title: 'frame', mediaUrl: FRAME_DATA_URL, licence: 'creator owned',
    }],
    reframedClips: [],
  } as unknown as CreatorWorkspace;
  const run = {
    id: 'run-eyes-vision', title: 'Savings verdict',
    scenes: [1, 2].map((sceneNumber) => ({
      sceneNumber, durationSec: 3, visualAssetId: 'm1',
      onScreenCaption: 'savings verdict', voiceoverLine: 'idle savings lose value',
    })),
  } as unknown as ReelRun;
  return { workspace, run };
}

const VISION_JSON = JSON.stringify({
  frames: [{
    frameIndex: 0, action: 'a plain savings frame',
    facesAndEmotion: 'No human face visible',
    onScreenText: 'savings verdict', sceneChangeDetected: true,
    thumbnailScore: 7, visualHookNote: 'clear but plain',
  }],
});

describe('18 Dec panel vision arithmetic', () => {
  it('reserve check funds premise+stock+eyes per cell; blind day fails', () => {
    const quota = panelQuota();
    assert.equal(PANEL_CELL_VISION_BUDGET, 2);
    assert.equal(panelReserveCheck(quota.snapshot(), 2).required.vision, 4);
    assert.equal(panelReserveCheck(quota.snapshot(), 2).ok, true);
    // Cell 1 full burn incl. eyes: cell 2 still fully funded.
    for (let i = 0; i < 4; i++) quota.trySpend('generation');
    quota.trySpend('critique');
    for (let i = 0; i < 2; i++) assert.equal(quota.trySpend('vision').allowed, true);
    quota.trySpend('stt');
    assert.equal(panelReserveCheck(quota.snapshot(), 1).ok, true);
    // One extra vision spend (the old starvation shape) fails honestly.
    quota.trySpend('vision');
    const check = panelReserveCheck(quota.snapshot(), 1);
    assert.equal(check.ok, false);
    assert.match(check.reasons.join('; '), /vision remaining 1 < required 2/);
  });

  it('vision floor: sourcing leaves eyes + next cell, eyes leaves next cell', () => {
    process.env[PANEL_NEXT_CELL_VISION_FLOOR_ENV] = '2'; // cell 1 of 2
    assert.equal(nextCellVisionFloor(), 2);
    const quota = panelQuota();
    // Stock spend; a second sourcing call would eat eyes.
    assert.equal(quota.trySpend('vision').allowed, true);
    const third = quota.trySpend('vision');
    assert.equal(third.allowed, false);
    assert.match(third.disclosure, /eyes inspection \(1\) plus the next panel cell/);
    // Eyes spends its protected slot.
    assert.equal(quota.reserveAttempt('vision')(1).allowed, true);
    // Eyes fallback / extra sourcing cannot raid cell 2's 2.
    const fallback = quota.reserveAttempt('vision')(2);
    assert.equal(fallback.allowed, false);
    assert.match(fallback.disclosure, /next panel cell's premise\+stock\+eyes \(2\)/);
    assert.equal(quota.trySpend('vision').allowed, false);
    assert.equal(quota.snapshot().lanes.vision.remainingInCap, 2);

    // Cell 2 (floor 0): sourcing still leaves the eyes slot.
    process.env[PANEL_NEXT_CELL_VISION_FLOOR_ENV] = '0';
    assert.equal(quota.trySpend('vision').allowed, true); // stock
    assert.equal(quota.trySpend('vision').allowed, false); // would eat eyes
    assert.equal(quota.reserveAttempt('vision')(1).allowed, true); // eyes
    assert.equal(quota.snapshot().lanes.vision.remainingInCap, 0);
  });

  it('corrupt vision floor denies sourcing disclosed, eyes still spends', () => {
    process.env[PANEL_NEXT_CELL_VISION_FLOOR_ENV] = 'banana';
    const quota = panelQuota();
    const sourcing = quota.trySpend('vision');
    assert.equal(sourcing.allowed, false);
    assert.match(sourcing.disclosure, /corrupt/);
    assert.equal(quota.reserveAttempt('vision')(1).allowed, true);
    // Absent env = generic run, no panel protection.
    delete process.env[PANEL_NEXT_CELL_VISION_FLOOR_ENV];
    assert.equal(quota.trySpend('vision').allowed, true);
  });
});

describe('18 Dec eyes vision seat behaviour (mock)', () => {
  it('frames reach flash-lite first, identical frame attached once, both scenes observed', async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-key-123456';
    const quota = panelQuota();
    const seen: Array<{ model: string; images: number; prompt: string }> = [];
    const { workspace, run } = eyesFixture();
    const report = await runRealEyesAndEarsOnRun({
      workspace, run, budgetMs: 90_000,
      reserveVisionAttempt: quota.reserveAttempt('vision'),
      visionClientFactory: () => ({
        models: {
          generateContent: async (req) => {
            const parts = (req.contents as { parts: Array<Record<string, unknown>> }).parts;
            seen.push({
              model: req.model,
              images: parts.filter((p) => 'inlineData' in p).length,
              prompt: String(parts.find((p) => 'text' in p)?.text ?? ''),
            });
            return { text: VISION_JSON, usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } };
          },
        },
      }),
    });
    assert.equal(seen.length, 1);
    assert.equal(seen[0].model, 'gemini-3.1-flash-lite');
    assert.equal(seen[0].images, 1, 'identical sampled frames attached once, not duplicated');
    assert.match(seen[0].prompt, /attached 1 REAL sampled frame/);
    assert.equal(report.visionModelUsed, 'gemini/gemini-3.1-flash-lite');
    assert.ok(report.visionProviderChain.some((e) => /1 unique frame\(s\) attached/.test(e)));
    assert.equal(report.frames.length, 2);
    assert.ok(report.frames.every((f) => f.thumbnailScore === 7),
      'identical pixels share the observation');
    assert.ok(report.frames.every((f) => f.sceneChangeDetected === false));
    assert.equal(quota.snapshot().lanes.vision.spentToday, 1);
  });

  it('hung first seat times out, sibling model still gets its attempt', async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-key-123456';
    const quota = panelQuota();
    const models: string[] = [];
    const { workspace, run } = eyesFixture();
    const report = await runRealEyesAndEarsOnRun({
      // 1.6s/seat: chain deadline 3.2s leaves the sibling >1.5s
      // (the chain's minimum attempt budget), like 14s/30s live.
      workspace, run, budgetMs: 90_000, visionAttemptTimeoutMs: 1_600,
      reserveVisionAttempt: quota.reserveAttempt('vision'),
      visionClientFactory: () => ({
        models: {
          generateContent: async (req) => {
            models.push(req.model);
            if (req.model === 'gemini-3.1-flash-lite') {
              return new Promise(() => {}); // hung seat
            }
            return { text: VISION_JSON, usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } };
          },
        },
      }),
    });
    assert.deepEqual(models, ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']);
    assert.equal(report.visionModelUsed, 'gemini/gemini-4-hydrogen');
    assert.ok(report.frames.every((f) => f.thumbnailScore === 7));
    assert.equal(quota.snapshot().lanes.vision.spentToday, 2,
      'fallback attempt counted before the call, on genuine slack only');
  });

  it('sub-8s vision window spends no quota and discloses the real reason', async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-key-123456';
    const quota = panelQuota();
    let calls = 0;
    const { workspace, run } = eyesFixture();
    const report = await runRealEyesAndEarsOnRun({
      workspace, run, budgetMs: 55_000,
      reserveVisionAttempt: quota.reserveAttempt('vision'),
      visionClientFactory: () => ({
        models: {
          generateContent: async () => {
            calls += 1;
            return { text: VISION_JSON };
          },
        },
      }),
    });
    assert.equal(calls, 0);
    assert.equal(quota.snapshot().lanes.vision.spentToday, 0);
    assert.equal(report.visionModelUsed, 'unavailable');
    assert.match(report.unavailableReason ?? '', /insufficient stage time for eyes vision/);
    assert.match(report.unavailableReason ?? '', /no vision quota spent/);
  });
});
