/**
 * Batch 19 worker B — quota completeness + STT word timestamps.
 *
 * TTS / setup / videoLearning reserve on the shared pool before
 * every Gemini attempt (denial = no call, disclosed; 429 stops the
 * lane, no key-2/model bypass); repair chain attempts cannot eat
 * protected stance/first-second reserves; the ledger read-modify-
 * write runs under a cross-process file lock (concurrent writers
 * lose no counts); STT asks the provider for word-level timestamps
 * and validates them (monotonic/in-range/coverage) with an honest
 * segment-mark fallback.
 *
 * Mocked only: client factories are fakes, budgets in-memory/temp.
 * No live API calls, no quota spent.
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createQuotaBudget,
  DEFAULT_LANE_CAPS,
  DEFAULT_QUOTA_CONFIG,
  QUOTA_LANES,
  quotaConfigFromEnv,
} from './quotaBudget';
import { generateVoiceoverWithChain } from './voiceChain';
import { analyzeVideoWithGemini } from './videoLearning';
import { generateTtsPreview, probeGeminiConnection } from './geminiPipeline';
import {
  buildSttEarsPrompt,
  parseSttEarsResponse,
  transcribeWavWithEarsLane,
} from './sttEars';
import { runRealEyesAndEarsOnRun } from './eyesAndEars';
import type { CreatorWorkspace, ReelRun } from '../src/types/studio';

const ENV_KEYS = [
  'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'USER_GEMINI_API_KEY', 'GOOGLE_API_KEY_2',
  'GEMINI_API_KEY_2', 'ELEVENLABS_API_KEY', 'ELEVENLABS_PAID_TIER',
] as const;
const saved = new Map<string, string | undefined>();
beforeEach(() => {
  for (const k of ENV_KEYS) { saved.set(k, process.env[k]); delete process.env[k]; }
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    const v = saved.get(k);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

const DAY = Date.UTC(2026, 11, 14, 10, 0, 0);
const inMemory = () => createQuotaBudget({ stateFile: null, now: () => DAY });

describe('batch19b new quota lanes (tts/setup/video_learning)', () => {
  it('caps still sum to 18 + reserve 2 = 20; new lanes capped, cannot draw reserve', () => {
    const sum = QUOTA_LANES.reduce((s, l) => s + DEFAULT_LANE_CAPS[l], 0);
    assert.equal(sum, 18);
    const b = inMemory();
    assert.equal(b.trySpend('tts', 2).allowed, true);
    const ttsDenied = b.trySpend('tts');
    assert.equal(ttsDenied.allowed, false);
    assert.match(ttsDenied.disclosure, /Gemini TTS skipped for quota budget/);
    assert.equal(b.trySpend('setup').allowed, true);
    assert.equal(b.trySpend('setup').allowed, false);
    assert.equal(b.trySpend('video_learning').allowed, true);
    const vlDenied = b.trySpend('video_learning');
    assert.equal(vlDenied.allowed, false);
    assert.match(vlDenied.disclosure, /video learning skipped for quota budget/);
    assert.equal(b.snapshot().reserveRemaining, 2, 'capped lanes never touch reserve');
  });

  it('env caps for new lanes apply; missing lanes in an old config normalize to disabled', () => {
    const cfg = quotaConfigFromEnv({
      PROOFCUT_QUOTA_TTS_CAP: '0',
      PROOFCUT_QUOTA_VIDEO_LEARNING_CAP: '0',
      PROOFCUT_QUOTA_SETUP_CAP: '0',
      PROOFCUT_QUOTA_GENERATION_CAP: '10',
    } as NodeJS.ProcessEnv);
    assert.equal(cfg.caps.tts, 0);
    assert.equal(cfg.caps.generation, 10);
    const old = createQuotaBudget({
      config: {
        totalDaily: 20,
        reserve: 2,
        caps: { generation: 7, critique: 4, vision: 3, stt: 2, sweep_ml: 2 },
      },
      stateFile: null,
      now: () => DAY,
    });
    assert.equal(old.trySpend('tts').allowed, false, 'unfunded lane is disabled, not invented');
    assert.match(old.trySpend('setup').disclosure, /daily cap 0/);
  });

  it('repair priority floor: extra chain attempts cannot eat protected reserves', () => {
    const b = inMemory(); // generation cap 6
    b.trySpend('generation', 3); // 3 left in cap
    // Originality chain protecting stance(2)+first-second(1)=3: denied.
    const denied = b.reserveAttempt('generation', {
      capOnly: true,
      protectRemaining: () => 3,
      protectLabel: 'stance floor repair + first-second stake repair',
    })(1);
    assert.equal(denied.allowed, false);
    assert.match(denied.disclosure, /protected reserve for stance floor repair/);
    assert.equal(b.snapshot().lanes.generation.spentToday, 3, 'denial spends nothing');
    // Stance chain protecting first-second(1): one attempt fits, next denied.
    const stance = b.reserveAttempt('generation', {
      capOnly: true,
      protectRemaining: () => 1,
      protectLabel: 'first-second stake repair',
    });
    assert.equal(stance(1).allowed, true);
    assert.equal(stance(2).allowed, true);
    const third = stance(3);
    assert.equal(third.allowed, false, 'last slot stays protected for first-second');
    assert.equal(b.snapshot().lanes.generation.remainingInCap, 1);
    // First-second itself (nothing higher held) may spend it.
    assert.equal(
      b.reserveAttempt('generation', { capOnly: true, protectRemaining: () => 0 })(1).allowed,
      true
    );
  });
});

describe('batch19b cross-process ledger lock', () => {
  it('concurrent writer processes lose no counts', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quota-lock-'));
    const file = path.join(dir, 'quota_budget.json');
    const script = `
      import { createQuotaBudget } from ${JSON.stringify(path.resolve('server/quotaBudget.ts'))};
      const b = createQuotaBudget({
        config: { totalDaily: 500, reserve: 0, caps: { generation: 400 } },
        stateFile: ${JSON.stringify(file)},
      });
      let allowed = 0;
      for (let i = 0; i < 25; i++) if (b.trySpend('generation').allowed) allowed += 1;
      console.log(allowed);
    `;
    const runOne = () =>
      new Promise<number>((resolve, reject) => {
        const child = spawn('bun', ['-e', script], { cwd: process.cwd() });
        let out = '';
        // Batch 30: bounded child — a hung writer is killed, never
        // leaked past the suite.
        const killer = setTimeout(() => child.kill('SIGKILL'), 30_000);
        child.stdout.on('data', (d) => (out += d));
        child.on('error', (err) => { clearTimeout(killer); reject(err); });
        child.on('close', (code) => {
          clearTimeout(killer);
          code === 0 ? resolve(Number(out.trim())) : reject(new Error(`exit ${code}: ${out}`));
        });
      });
    const results = await Promise.all([runOne(), runOne(), runOne(), runOne(), runOne(), runOne()]);
    const totalAllowed = results.reduce((a, b) => a + b, 0);
    assert.equal(totalAllowed, 150, 'every spend granted under the lock');
    const check = createQuotaBudget({
      config: { totalDaily: 500, reserve: 0, caps: { generation: 400 } },
      stateFile: file,
    });
    assert.equal(
      check.snapshot().lanes.generation.spentToday,
      150,
      'ledger count equals granted spends — none lost to a racing overwrite'
    );
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('stale lock is stolen; fresh lock times out fail-closed with disclosure', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quota-lock-'));
    const file = path.join(dir, 'quota_budget.json');
    const lockDir = `${file}.lock`;
    fs.mkdirSync(lockDir, { recursive: true });
    fs.writeFileSync(path.join(lockDir, 'owner'), 'dead-process');
    const old = new Date(Date.now() - 60_000);
    fs.utimesSync(lockDir, old, old);
    const b = createQuotaBudget({ stateFile: file, now: () => DAY, lockStaleMs: 1_000 });
    assert.equal(b.trySpend('generation').allowed, true, 'stale lock stolen, spend counted');
    assert.equal(fs.existsSync(lockDir), false, 'lock released after spend');

    fs.mkdirSync(lockDir);
    fs.writeFileSync(path.join(lockDir, 'owner'), 'live-process');
    const blocked = createQuotaBudget({
      stateFile: file,
      now: () => DAY,
      lockTimeoutMs: 120,
      lockStaleMs: 60_000,
    });
    const denied = blocked.trySpend('generation');
    assert.equal(denied.allowed, false);
    assert.match(denied.disclosure, /ledger lock could not be taken/);
    assert.match(denied.disclosure, /no provider call made/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('batch19b TTS lane (voiceChain)', () => {
  it('denial = no Gemini TTS call on either key, disclosed, falls back', async () => {
    process.env.GEMINI_API_KEY = 'test-key-1';
    process.env.GEMINI_API_KEY_2 = 'test-key-2';
    let factoryCalls = 0;
    const res = await generateVoiceoverWithChain({
      text: 'idle savings lose value',
      styleDirection: 'calm',
      reserveTtsAttempt: () => ({
        allowed: false,
        disclosure: 'Gemini TTS skipped for quota budget: Gemini TTS lane 2/2 used today (fake)',
      }),
      ttsClientFactory: () => {
        factoryCalls += 1;
        throw new Error('must not be called');
      },
    });
    assert.equal(factoryCalls, 0);
    assert.ok(res.attemptedChain.some((e) => /QUOTA DENIED/.test(e)));
    assert.ok(res.fallbackNotes.some((n) => /quota budget/.test(n)));
    assert.notEqual(res.voicePath, 'gemini_tts');
  });

  it('429 stops the TTS lane: no key-2 bypass', async () => {
    process.env.GEMINI_API_KEY = 'test-key-1';
    process.env.GEMINI_API_KEY_2 = 'test-key-2';
    let calls = 0;
    const res = await generateVoiceoverWithChain({
      text: 'idle savings lose value',
      styleDirection: 'calm',
      reserveTtsAttempt: () => ({ allowed: true, disclosure: 'counted (fake)' }),
      ttsClientFactory: () => ({
        models: {
          generateContent: async () => {
            calls += 1;
            throw Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 });
          },
        },
      }),
    });
    assert.equal(calls, 1, 'second key never attempted after 429');
    assert.ok(res.fallbackNotes.some((n) => /no key-2 bypass/.test(n)));
  });
});

describe('batch19b video learning lane', () => {
  const styleJson = JSON.stringify({
    avgShotLengthSec: 1.2,
    cutsPerMinute: 40,
    pacing: 'fast',
    transitions: ['hard cut'],
    captionStyle: 'bold caps',
    captionAnimation: 'karaoke',
    effects: ['zoom'],
    musicSync: 'on-beat',
    colorLook: 'dark',
    hookStyle: 'verdict',
    structure: ['hook', 'points'],
    strengths: ['pace'],
    replicate: ['cuts'],
  });

  it('denial = no generateContent call, QUOTA_BUDGET_DENIED disclosed', async () => {
    let calls = 0;
    await assert.rejects(
      analyzeVideoWithGemini({
        sourceLabel: 'ref',
        youtubeUrl: 'https://www.youtube.com/watch?v=abc123',
        reserveAttempt: () => ({
          allowed: false,
          disclosure: 'video learning lane 1/1 used today (fake)',
        }),
        quotaRemaining: () => 0,
        clientFactory: () => ({
          models: {
            generateContent: async () => {
              calls += 1;
              return { text: styleJson };
            },
          },
          files: {
            upload: async () => ({}),
            get: async () => ({}),
            delete: async () => ({}),
          },
        }),
      }),
      /QUOTA_BUDGET_DENIED|skipped for quota budget/
    );
    assert.equal(calls, 0);
  });

  it('429 stops the lane: no next-model/processing bypass; success reserves once', async () => {
    let calls = 0;
    let reserves = 0;
    await assert.rejects(
      analyzeVideoWithGemini({
        sourceLabel: 'ref',
        youtubeUrl: 'https://www.youtube.com/watch?v=abc123',
        reserveAttempt: () => {
          reserves += 1;
          return { allowed: true, disclosure: 'counted (fake)' };
        },
        quotaRemaining: () => 1,
        clientFactory: () => ({
          models: {
            generateContent: async () => {
              calls += 1;
              throw Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 });
            },
          },
          files: {
            upload: async () => ({}),
            get: async () => ({}),
            delete: async () => ({}),
          },
        }),
      })
    );
    assert.equal(calls, 1);
    assert.equal(reserves, 1);

    const style = await analyzeVideoWithGemini({
      sourceLabel: 'ref',
      youtubeUrl: 'https://www.youtube.com/watch?v=abc123',
      reserveAttempt: () => ({ allowed: true, disclosure: 'counted (fake)' }),
      quotaRemaining: () => 1,
      clientFactory: () => ({
        models: { generateContent: async () => ({ text: styleJson }) },
        files: {
          upload: async () => ({}),
          get: async () => ({}),
          delete: async () => ({}),
        },
      }),
    });
    assert.equal(style.patterns.pacing, 'fast');
  });
});

describe('batch19b setup probe + TTS preview lanes', () => {
  it('probe denial: nothing tested, no provider call, each detail disclosed', async () => {
    let calls = 0;
    const probe = await probeGeminiConnection('platform', {
      reserveAttempt: (lane) => ({
        allowed: false,
        disclosure: `${lane} lane spent today (fake)`,
      }),
      aiClient: {
        models: {
          generateContent: async () => {
            calls += 1;
            return { text: 'OK' };
          },
        },
      },
    });
    assert.equal(calls, 0);
    assert.equal(probe.textOk, false);
    assert.match(probe.textDetail, /Not tested.*no provider call made/);
    assert.match(probe.groundingDetail, /Not tested/);
    assert.match(probe.ttsDetail, /Not tested/);
  });

  it('probe 429 stops remaining probes; setup cap 1 funds text, grounding denied, tts lane separate', async () => {
    let calls = 0;
    const probe429 = await probeGeminiConnection('platform', {
      reserveAttempt: () => ({ allowed: true, disclosure: 'counted (fake)' }),
      aiClient: {
        models: {
          generateContent: async () => {
            calls += 1;
            throw Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 });
          },
        },
      },
    });
    assert.equal(calls, 1, 'fallback/grounding/tts probes never attempted after 429');
    assert.match(probe429.fallbackTextDetail, /Not tested.*429/);
    assert.match(probe429.ttsDetail, /Not tested.*429/);

    const budget = inMemory(); // setup cap 1, tts cap 2
    const probe = await probeGeminiConnection('platform', {
      reserveAttempt: (lane, attempt) => budget.reserveAttempt(lane)(attempt),
      aiClient: {
        models: {
          generateContent: async (req) => {
            const model = String(req.model);
            if (model.includes('tts')) {
              return {
                candidates: [
                  {
                    content: {
                      parts: [
                        { inlineData: { data: Buffer.alloc(100).toString('base64'), mimeType: 'audio/wav' } },
                      ],
                    },
                  },
                ],
              };
            }
            return { text: 'OK', candidates: [{ groundingMetadata: { groundingChunks: [{}] } }] };
          },
        },
      },
    });
    assert.equal(probe.textOk, true);
    assert.equal(probe.groundingOk, false);
    assert.match(probe.groundingDetail, /Not tested.*quota budget/);
    assert.equal(probe.ttsOk, true, 'tts probe draws its own lane');
    assert.equal(budget.snapshot().lanes.setup.spentToday, 1);
    assert.equal(budget.snapshot().lanes.tts.spentToday, 1);
  });

  it('TTS preview denial = no call, QUOTA_BUDGET_DENIED', async () => {
    let calls = 0;
    await assert.rejects(
      generateTtsPreview({
        reserveAttempt: () => ({
          allowed: false,
          disclosure: 'Gemini TTS lane 2/2 used today (fake)',
        }),
        ttsClient: {
          models: {
            generateContent: async () => {
              calls += 1;
              return {};
            },
          },
        },
      }),
      /Quota budget denied/
    );
    assert.equal(calls, 0);
  });
});

describe('batch19b STT word timestamps', () => {
  const heard = {
    lines: [
      {
        startSec: 0,
        endSec: 2.4,
        text: 'idle savings lose value',
        words: [
          { word: 'idle', startSec: 0.1, endSec: 0.5 },
          { word: 'savings', startSec: 0.5, endSec: 1.1 },
          { word: 'lose', startSec: 1.2, endSec: 1.6 },
          { word: 'value', startSec: 1.6, endSec: 2.3 },
        ],
      },
    ],
    deliveryNotes: 'measured',
  };

  it('prompt asks for per-word times and forbids spreading', () => {
    const prompt = buildSttEarsPrompt(12);
    assert.match(prompt, /EVERY individual word/);
    assert.match(prompt, /never evenly spread/);
    assert.match(prompt, /without "words" rather than inventing/);
  });

  it('valid provider word marks parse into EarsWordMark shape', () => {
    const parsed = parseSttEarsResponse({
      rawText: JSON.stringify(heard),
      model: 'gemini-3.5-flash',
      totalDurationSec: 3,
    });
    assert.equal(parsed.wordMarks?.length, 4);
    assert.deepEqual(parsed.wordMarks?.[1], { word: 'savings', startSec: 0.5, endSec: 1.1 });
    assert.match(parsed.wordMarksDisclosure, /4 provider word timestamp\(s\) validated/);
  });

  it('no word marks from provider = honest segment fallback, none fabricated', () => {
    const parsed = parseSttEarsResponse({
      rawText: JSON.stringify({
        lines: [{ startSec: 0, endSec: 2.4, text: 'idle savings lose value' }],
      }),
      model: 'gemini-3.5-flash',
      totalDurationSec: 3,
    });
    assert.equal(parsed.wordMarks, undefined);
    assert.match(parsed.wordMarksDisclosure, /no word-level timestamps; segment\/line marks only/);
    assert.equal(parsed.lines.length, 1, 'line evidence still stands');
  });

  it('non-monotonic / out-of-range / mismatched marks are discarded, not repaired', () => {
    const backwards = parseSttEarsResponse({
      rawText: JSON.stringify({
        lines: [
          {
            startSec: 0,
            endSec: 2.4,
            text: 'idle savings lose value',
            words: [
              { word: 'value', startSec: 2.0, endSec: 2.3 },
              { word: 'idle', startSec: 0.1, endSec: 0.5 },
              { word: 'savings', startSec: 0.5, endSec: 1.1 },
            ],
          },
        ],
      }),
      model: 'gemini-3.5-flash',
      totalDurationSec: 3,
    });
    // 'value' first breaks ordered coverage of the heard line.
    assert.equal(backwards.wordMarks, undefined);
    assert.match(backwards.wordMarksDisclosure, /failed validation/);

    const outOfRange = parseSttEarsResponse({
      rawText: JSON.stringify({
        lines: [
          {
            startSec: 0,
            endSec: 2.4,
            text: 'idle savings lose value',
            words: [
              { word: 'idle', startSec: 0.1, endSec: 0.5 },
              { word: 'savings', startSec: 0.5, endSec: 99 },
              { word: 'lose', startSec: 1.2, endSec: 1.6 },
              { word: 'value', startSec: 1.6, endSec: 2.3 },
            ],
          },
        ],
      }),
      model: 'gemini-3.5-flash',
      totalDurationSec: 3,
    });
    // One invalid mark dropped; remaining 3/4 coverage still validates.
    assert.equal(outOfRange.wordMarks?.length, 3);
    assert.match(outOfRange.wordMarksDisclosure, /1 invalid mark\(s\) dropped/);
  });

  it('mocked ears lane returns word marks + disclosure in the chain', async () => {
    const res = await transcribeWavWithEarsLane({
      wavBase64: 'UklGRg==',
      keySource: 'platform',
      totalDurationSec: 3,
      clientFactory: () => ({
        models: {
          generateContent: async (req) => {
            const parts = req.contents.parts as Array<Record<string, unknown>>;
            const prompt = String(parts.find((p) => 'text' in p)?.text ?? '');
            assert.match(prompt, /EVERY individual word/);
            return { text: JSON.stringify(heard) };
          },
        },
      }),
    });
    assert.equal(res.wordMarks?.length, 4);
    assert.ok(res.attemptedChain.some((e) => /STT word marks: 4 provider/.test(e)));
  });

  it('eyesAndEars persists validated word marks on the report', async () => {
    const workspace = {
      id: 'test-ws-19b',
      geminiKeySource: 'platform',
      materials: [],
      reframedClips: [],
    } as unknown as CreatorWorkspace;
    const run = {
      id: 'run-19b',
      title: 'Savings verdict',
      scenes: [
        {
          sceneNumber: 1,
          durationSec: 3,
          onScreenCaption: 'savings verdict',
          voiceoverLine: 'idle savings lose value',
        },
      ],
      audioWavBase64: 'UklGRg==',
    } as unknown as ReelRun;
    const report = await runRealEyesAndEarsOnRun({
      workspace,
      run,
      budgetMs: 90_000,
      reserveSttAttempt: () => ({ allowed: true, disclosure: 'counted (fake)' }),
      sttClientFactory: () => ({
        models: {
          generateContent: async () => ({ text: JSON.stringify(heard) }),
        },
      }),
    });
    assert.equal(report.wordMarks?.length, 4);
    assert.equal(report.transcriptLines.length, 1);
    // Persistence round-trip shape (batch 18A consumers read this).
    const roundTripped = JSON.parse(JSON.stringify(report)) as typeof report;
    assert.equal(roundTripped.wordMarks?.[0].word, 'idle');
  });
});

describe('batch19b default config sanity', () => {
  it('shared defaults unchanged total/reserve', () => {
    assert.equal(DEFAULT_QUOTA_CONFIG.totalDaily, 20);
    assert.equal(DEFAULT_QUOTA_CONFIG.reserve, 2);
  });
});
