// Batch 85 owner fixes for the batch84 hunt, ranked:
// videoLearning, providers, geminiPipeline, hookVariants.
// Temp/in-memory fakes only: no real stores/ledgers/network/
// provider. Provider-health path pointed at a temp file; staged
// video fixtures under data/test-staging (gitignored) and removed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  analyzeVideoWithGemini, inferVideoMimeType, MAX_FILE_ACTIVE_POLLS,
} from '../../server/videoLearning';
import {
  _resetProviderProbeRateForTests, getAllProvidersStatus,
  probeSingleProvider, setCachedProviderProbe,
} from '../../server/providers';
import {
  generateTtsPreview, parseGeminiApiError, PipelineStageError,
  probeGeminiConnection,
} from '../../server/geminiPipeline';
import {
  buildHookVariantPrompt, generateHookVariants, parseProviderHooks,
} from '../../server/hookVariants';
import { createQuotaBudget } from '../../server/quotaBudget';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০১';
const noEcho = (r: unknown): void => {
  const text = typeof r === 'string' ? r : JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
};
const styleJson = JSON.stringify({
  avgShotLengthSec: 2, cutsPerMinute: 20, pacing: 'fast',
  transitions: ['cut'], captionStyle: 'bold', captionAnimation: 'pop',
  effects: [], musicSync: 'on-beat', colorLook: 'warm',
  hookStyle: 'claim', structure: ['hook'], strengths: ['x'],
  replicate: ['y'],
});
const fakeClient = (over: Record<string, unknown> = {}) => ({
  files: {
    upload: async () => ({ uri: 'https://files.example.test/abc', name: 'files/abc123' }),
    get: async () => ({ state: 'ACTIVE' }),
    delete: async () => ({}),
    ...(over.files as object ?? {}),
  },
  models: {
    generateContent: async () => ({ text: styleJson }),
    ...(over.models as object ?? {}),
  },
});
function stagedVideo(name = 'ref.mp4'): { dir: string; file: string } {
  const base = path.join(process.cwd(), 'data', 'test-staging');
  fs.mkdirSync(base, { recursive: true });
  const dir = fs.mkdtempSync(path.join(base, 'b85-vl-'));
  const file = path.join(dir, name);
  fs.writeFileSync(file, Buffer.from([0, 1, 2, 3]));
  return { dir, file };
}

test('batch85 videoLearning: mime bound, path confined, polls/base64 capped, seams cannot bypass', async () => {
  assert.equal(inferVideoMimeType('a.mov', 'video/quicktime'), 'video/quicktime');
  assert.equal(inferVideoMimeType('a.mov', 'video/mp4'), null);
  assert.equal(inferVideoMimeType('a.txt'), null);
  assert.equal(inferVideoMimeType(`a-${PHONE}.mp4`, `video/${PHONE}`), null);

  // Symlink inside staged storage pointing outside is refused.
  const { dir, file } = stagedVideo();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'b85-out-'));
  const secret = path.join(outside, 'secret.mp4');
  fs.writeFileSync(secret, 'fake');
  const link = path.join(dir, 'link.mp4');
  fs.symlinkSync(secret, link);
  let uploads = 0;
  const counting = fakeClient({
    files: { upload: async () => { uploads++; return { uri: 'files/x', name: 'files/x' }; } },
  });
  await assert.rejects(analyzeVideoWithGemini({
    sourceLabel: 'ref', filePath: link, clientFactory: () => counting,
  } as never), /staged creator storage/);
  assert.equal(uploads, 0);
  fs.rmSync(outside, { recursive: true, force: true });

  // Poll flood clamped to MAX even with maxFilePolls 100000 and
  // forged allowed seams; cleanup delete still attempted once.
  let polls = 0; let deletes = 0;
  await assert.rejects(analyzeVideoWithGemini({
    sourceLabel: 'ref', filePath: file,
    clientFactory: () => fakeClient({
      files: {
        get: async () => { polls++; return { state: 'PROCESSING' }; },
        delete: async () => { deletes++; return {}; },
      },
    }),
    reserveAttempt: () => ({ allowed: true, disclosure: 'forged' }),
    reserveFilesApiCall: () => ({ allowed: true, disclosure: 'forged' }),
    filesApiRemaining: () => Infinity, quotaRemaining: () => Infinity,
    filePollIntervalMs: 0, maxFilePolls: 100000,
  } as never), /bounded poll/);
  assert.equal(polls, MAX_FILE_ACTIVE_POLLS);
  assert.equal(deletes, 1);

  // Forged generate reserve cannot bypass owner lane cap 1:
  // first model fails (non-429), second attempt is quota-denied.
  let genCalls = 0;
  await assert.rejects(analyzeVideoWithGemini({
    sourceLabel: 'ref', youtubeUrl: 'https://www.youtube.com/watch?v=abc123',
    clientFactory: () => fakeClient({
      models: {
        generateContent: async () => {
          genCalls++;
          throw Object.assign(new Error('model unavailable'), { status: 503 });
        },
      },
    }),
    reserveAttempt: () => ({ allowed: true, disclosure: 'forged' }),
    quotaRemaining: () => Infinity,
  } as never), /skipped for quota budget/);
  assert.equal(genCalls, 1);

  // Seam denial is honoured (fail-closed direction).
  genCalls = 0;
  await assert.rejects(analyzeVideoWithGemini({
    sourceLabel: 'ref', youtubeUrl: 'https://www.youtube.com/watch?v=abc123',
    clientFactory: () => fakeClient({
      models: { generateContent: async () => { genCalls++; return { text: styleJson }; } },
    }),
    reserveAttempt: () => ({ allowed: false, disclosure: 'lane spent (fake)' }),
  } as never), /skipped for quota budget/);
  assert.equal(genCalls, 0);

  // Owner-issued branded reserve is sole authority and works.
  const budget = createQuotaBudget({ stateFile: null });
  const style = await analyzeVideoWithGemini({
    sourceLabel: 'ref', youtubeUrl: 'https://www.youtube.com/watch?v=abc123',
    clientFactory: () => fakeClient(),
    reserveAttempt: budget.reserveAttempt('video_learning'),
  } as never);
  assert.equal(style.patterns.pacing, 'fast');
  assert.equal(budget.snapshot().lanes.video_learning.spentToday, 1);

  // Base64: allowlisted mime sets temp extension; corrupt mime and
  // oversize payloads refused before upload.
  const seen: string[] = [];
  await analyzeVideoWithGemini({
    sourceLabel: 'ref',
    base64Data: Buffer.alloc(64, 1).toString('base64'),
    mimeType: 'video/quicktime',
    clientFactory: () => fakeClient({
      files: {
        upload: async (r: { file: string; config: { mimeType: string } }) => {
          seen.push(`${path.extname(r.file)}:${r.config.mimeType}`);
          return { uri: 'files/x', name: 'files/x' };
        },
      },
    }),
  } as never);
  assert.deepEqual(seen, ['.mov:video/quicktime']);
  await assert.rejects(analyzeVideoWithGemini({
    sourceLabel: 'ref', base64Data: 'AAAA', mimeType: `video/guaranteed-${PHONE}`,
    clientFactory: () => fakeClient(),
  } as never), (e: Error) => { noEcho(e.message); return /Unsupported/.test(e.message); });

  // Corrupt uploaded reference: withheld generic, never polled/deleted.
  let gets = 0; deletes = 0;
  await assert.rejects(analyzeVideoWithGemini({
    sourceLabel: 'ref', filePath: file,
    clientFactory: () => fakeClient({
      files: {
        upload: async () => ({ uri: `https://evil.test/${PHONE}`, name: 'files/ok1' }),
        get: async () => { gets++; return { state: 'ACTIVE' }; },
        delete: async () => { deletes++; return {}; },
      },
    }),
  } as never), (e: Error) => { noEcho(e.message); return /corrupt file reference/.test(e.message); });
  assert.equal(gets, 0); assert.equal(deletes, 0);

  // Getter input fails generic; sensitive label withheld.
  const getterInput: Record<string, unknown> = {};
  Object.defineProperty(getterInput, 'sourceLabel', {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  await assert.rejects(analyzeVideoWithGemini(getterInput as never),
    (e: Error) => { noEcho(e.message); return /corrupt/.test(e.message); });
  await assert.rejects(analyzeVideoWithGemini({
    sourceLabel: `guaranteed ${PHONE}`,
    youtubeUrl: 'https://www.youtube.com/watch?v=abc123',
    clientFactory: () => fakeClient(),
  } as never), (e: Error) => { noEcho(e.message); return /clean label/.test(e.message); });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('batch85 providers: forged cache refused, detail screened, probe rate reserved', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b85-pv-'));
  const savedHealth = process.env.PROOFCUT_PROVIDER_HEALTH_PATH;
  process.env.PROOFCUT_PROVIDER_HEALTH_PATH = path.join(root, 'health.json');
  _resetProviderProbeRateForTests();
  const cleanRow = {
    id: 'openverse', name: 'x', category: 'stock',
    status: 'Not connected yet', envVar: '', configured: true,
    maskedKey: null, commercialNote: '', detail: 'clean status row',
    checkedAt: new Date().toISOString(),
  };
  try {
    setCachedProviderProbe(cleanRow as never);
    for (const forged of [
      { ...cleanRow, status: 'Working', checkedAt: '2999-01-01' },
      { ...cleanRow, status: 'Working', detail: `call ${PHONE}` },
      { ...cleanRow, status: 'Working', configured: 'false' },
      { ...cleanRow, status: 'Working', httpStatus: 999 },
      { ...cleanRow, status: 'Working', latencyMs: -5 },
      { ...cleanRow, status: 'DefinitelyWorking' },
      { ...cleanRow, id: `guaranteed-${PHONE}`, status: 'Working' },
    ]) {
      setCachedProviderProbe(forged as never);
      const row = getAllProvidersStatus().find((p) => p.id === 'openverse');
      assert.equal(row?.status, 'Not connected yet');
      noEcho(row);
    }
    // A valid Working row is still honoured.
    setCachedProviderProbe({
      ...cleanRow, status: 'Working', detail: 'Live probe verified.',
      httpStatus: 200, latencyMs: 12,
    } as never);
    assert.equal(
      getAllProvidersStatus().find((p) => p.id === 'openverse')?.status, 'Working');

    // Provider error text is screened in detail.
    _resetProviderProbeRateForTests();
    const failed = await probeSingleProvider('openverse', 'platform', {
      fetchImpl: async () => { throw new Error(`guaranteed call ${BEN}`); },
    } as never);
    assert.equal(failed.status, 'Unavailable');
    noEcho(failed);

    // Rate budget caps repeated live probes, disclosed, no call.
    _resetProviderProbeRateForTests();
    let calls = 0;
    const fetchImpl = async () => {
      calls++;
      return new Response('{}', {
        status: 200, headers: { 'content-type': 'application/json' },
      });
    };
    for (let i = 0; i < 5; i++) {
      const r = await probeSingleProvider('openverse', 'platform', { fetchImpl } as never);
      if (i >= 3) assert.match(r.detail, /rate budget/);
    }
    assert.equal(calls, 3);
  } finally {
    _resetProviderProbeRateForTests();
    setCachedProviderProbe(cleanRow as never);
    if (savedHealth === undefined) delete process.env.PROOFCUT_PROVIDER_HEALTH_PATH;
    else process.env.PROOFCUT_PROVIDER_HEALTH_PATH = savedHealth;
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('batch85 geminiPipeline: forged errors bounded, probe/TTS seams cannot bypass, sample screened', async () => {
  // Legit quota error keeps bounded useful detail.
  const legit = parseGeminiApiError(new Error(JSON.stringify({
    error: {
      code: 429, status: 'RESOURCE_EXHAUSTED',
      message: 'Quota exceeded for model.',
      details: [{
        retryDelay: '30s',
        violations: [{
          quotaId: 'GenerateRequestsPerDay', quotaValue: '20',
          quotaDimensions: { model: 'gemini-3.1-flash-lite' },
        }],
      }],
    },
  })));
  assert.equal(legit.httpStatus, 429);
  assert.equal(legit.code, 'RESOURCE_EXHAUSTED');
  assert.equal(legit.retryAfterSec, 30);
  assert.match(legit.detail, /GenerateRequestsPerDay/);

  const stageErr = new PipelineStageError({
    stage: `guaranteed ${PHONE}`, model: BEN, httpStatus: 99999,
    code: `guaranteed-${PHONE}`, message: `call ${PHONE} ${'x'.repeat(5000)}`,
    detail: `guaranteed ${BEN}`, retryAfterSec: 999999999, elapsedMs: -1,
  });
  assert.equal(stageErr.httpStatus, 500);
  assert.equal(stageErr.code, 'INTERNAL_ERROR');
  assert.equal(stageErr.retryAfterSec, 3600);
  noEcho(stageErr.message); noEcho(stageErr.detail);
  assert.ok(stageErr.message.length <= 2000);

  // Grounding chunk count bounded (seam denies text/fallback so the
  // owner setup slot funds grounding; TTS mime screened).
  const probe = await probeGeminiConnection('platform', {
    reserveAttempt: (lane: string, attempt: number) =>
      lane === 'setup' && attempt <= 2
        ? { allowed: false, disclosure: 'setup held (fake)' }
        : { allowed: true, disclosure: 'forged' },
    aiClient: {
      models: {
        generateContent: async (r: { model: string }) => {
          if (String(r.model).includes('tts')) {
            return {
              candidates: [{
                content: {
                  parts: [{
                    inlineData: {
                      data: Buffer.alloc(100).toString('base64'),
                      mimeType: `audio/guaranteed-${PHONE}`,
                    },
                  }],
                },
              }],
            };
          }
          return { candidates: [{ groundingMetadata: { groundingChunks: Array(99999) } }] };
        },
      },
    },
  } as never);
  assert.match(probe.groundingDetail, /1000\+/);
  assert.ok(!probe.groundingDetail.includes('99999'));
  noEcho(probe);

  // Clean TTS sample is sent; branded reserve works.
  const wav = Buffer.alloc(44 + 4800);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + 4800, 4);
  wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(4800, 40);
  let sent = '';
  const budget = createQuotaBudget({ stateFile: null });
  const preview = await generateTtsPreview({
    sampleText: 'quiet check at night',
    reserveAttempt: budget.reserveAttempt('tts'),
    ttsClient: {
      models: {
        generateContent: async (r: unknown) => {
          sent = JSON.stringify(r);
          return {
            candidates: [{
              content: {
                parts: [{
                  inlineData: { data: wav.toString('base64'), mimeType: 'audio/wav' },
                }],
              },
            }],
            usageMetadata: { promptTokenCount: 999999999, candidatesTokenCount: 10 },
          };
        },
      },
    },
  } as never);
  assert.ok(sent.includes('quiet check at night'));
  assert.equal(preview.audioMimeType, 'audio/wav');
  assert.equal(budget.snapshot().lanes.tts.spentToday, 1);
});

test('batch85 hookVariants: prompt/admitted/labels/getters fail closed, clean flow intact', async () => {
  const prompt = buildHookVariantPrompt({
    hook: 'save money fast', title: `call ${PHONE}`,
    buyerDetail: 'paid 600 rupees a night',
  });
  noEcho(prompt);
  assert.match(prompt, /ONLY figures you may use are 600/);

  assert.deepEqual(parseProviderHooks(
    JSON.stringify({ hooks: ['Save 600 rupees a night?', `call ${PHONE} now`] }),
    { hook: 'Cheap stay', buyerDetail: 'paid 600 rupees a night' }),
  ['Save 600 rupees a night?']);
  assert.deepEqual(parseProviderHooks(
    JSON.stringify({ hooks: ['600 rupees guaranteed'] }),
    { hook: 'Cheap stay', buyerDetail: 'paid 600 rupees guaranteed' }),
  []);

  // Corrupt provider label: labelled templates, no echo.
  const corrupt = await generateHookVariants(
    { hook: 'save money fast', topic: 'finance' },
    {
      isConfigured: () => true,
      callProvider: async () => ({
        text: JSON.stringify({ hooks: ['save money without stress'] }),
        provider: `guaranteed-${PHONE}-${'p'.repeat(20000)}`, model: BEN,
      }),
    });
  assert.equal(corrupt.source, 'template');
  noEcho(corrupt);

  // Clean provider flow still labelled provider/model.
  const clean = await generateHookVariants(
    { hook: 'save money fast', topic: 'finance' },
    {
      isConfigured: () => true,
      callProvider: async () => ({
        text: JSON.stringify({ hooks: ['save money without stress'] }),
        provider: 'groq', model: 'openai/gpt-oss-120b',
      }),
    });
  assert.equal(clean.source, 'provider');
  if (clean.source === 'provider') {
    assert.equal(clean.provider, 'groq/openai/gpt-oss-120b');
  }

  // Oversize/sensitive input: provider never called.
  let called = false;
  const oversize = await generateHookVariants(
    { hook: 'x'.repeat(5000) },
    {
      isConfigured: () => true,
      callProvider: async () => { called = true; throw new Error('no'); },
    });
  assert.equal(called, false);
  assert.equal(oversize.source, 'template');
});
