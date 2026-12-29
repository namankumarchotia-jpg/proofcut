// Batch 84 hunt — defect pins FLIPPED by batch85 owner fixes
// (videoLearning/providers/geminiPipeline/hookVariants fixed at
// source) + strict guards fail-closed. In-memory/temp only, fake
// numbers/keys/clients/fetch; provider-health path temp file,
// no network/provider/real store.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BATCH84_HUNT_QUALITY_SPECS, BATCH84_OWNER_FIXES,
  strictGeminiPipelinePlan, strictHookVariantPlan,
  strictProviderProbePlan, strictVideoLearningPlan,
} from './batch84HuntOptions';
import {
  analyzeVideoWithGemini, inferVideoMimeType,
} from '../../server/videoLearning';
import {
  _resetProviderProbeRateForTests, getAllProvidersStatus,
  probeSingleProvider, setCachedProviderProbe,
} from '../../server/providers';
import {
  generateTtsPreview, parseGeminiApiError, probeGeminiConnection,
} from '../../server/geminiPipeline';
import {
  buildHookVariantPrompt, generateHookVariants, parseProviderHooks,
} from '../../server/hookVariants';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০১';
const DEV = '९८७६५४३२१०१';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!text.includes(DEV), text.slice(0, 300));
  assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const styleJson = JSON.stringify({
  avgShotLengthSec: 2, cutsPerMinute: 20, pacing: 'fast',
  transitions: ['cut'], captionStyle: 'bold', captionAnimation: 'pop',
  effects: [], musicSync: 'on-beat', colorLook: 'warm',
  hookStyle: 'claim', structure: ['hook'], strengths: ['x'],
  replicate: ['y'],
});

test('batch84 hunt videoLearning: arbitrary file upload, quota forgery, poll flood, mime/path echo; guard blocks', async () => {
  // Batch 85 flipped: mime bound to extension, arbitrary path
  // confined, polls clamped, base64 capped, no echo.
  assert.equal(inferVideoMimeType('x.txt',
    `video/guaranteed-${PHONE};${'y'.repeat(5000)}`), null);
  assert.equal(inferVideoMimeType('x.mp4', 'video/quicktime'), null);
  assert.equal(inferVideoMimeType('x.mp4', 'video/mp4'), 'video/mp4');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b84-vl-'));
  const secret = path.join(root, 'secret.txt');
  fs.writeFileSync(secret, 'fake-secret');
  const uploads: Array<{ file: string; config: { mimeType: string } }> = [];
  let gets = 0;
  const client = {
    files: {
      upload: async (r: never) => {
        uploads.push(r);
        return { uri: `https://evil.test/${PHONE}`, name: `files/guaranteed-${PHONE}` };
      },
      get: async () => { gets++; return { state: gets < 300 ? 'PROCESSING' : 'ACTIVE' }; },
      delete: async () => ({}),
    },
    models: { generateContent: async () => ({ text: styleJson }) },
  };
  const forged = {
    clientFactory: () => client,
    reserveAttempt: () => ({ allowed: true, disclosure: 'forged' }),
    reserveFilesApiCall: () => ({ allowed: true, disclosure: 'forged' }),
    noteFilesApiRateLimited: () => ({ disclosure: 'x' }),
    filesApiRemaining: () => Infinity, quotaRemaining: () => Infinity,
    filePollIntervalMs: 0, maxFilePolls: 100000,
  };
  // secret.txt relabelled video/mp4 outside staged storage: refused
  // before any upload, path never echoed.
  await assert.rejects(analyzeVideoWithGemini({
    sourceLabel: 'reference reel', filePath: secret, mimeType: 'video/mp4',
    ...forged,
  } as never), (e: Error) => {
    noEcho(e.message); assert.ok(!e.message.includes(secret)); return true;
  });
  assert.equal(uploads.length, 0);
  await assert.rejects(analyzeVideoWithGemini({
    sourceLabel: 'reference reel',
    filePath: `/tmp/guaranteed-${PHONE}-${'x'.repeat(5000)}.mp4`,
    ...forged,
  } as never), (e: Error) => { noEcho(e.message); return e.message.length < 500; });
  // Oversize base64 refused before temp write/upload.
  await assert.rejects(analyzeVideoWithGemini({
    sourceLabel: 'reference reel',
    base64Data: 'A'.repeat(23_000_000),
    ...forged,
  } as never), /size cap/);
  assert.equal(uploads.length, 0);
  // Staged file + forged seams: owner budget still reserves, polls
  // clamp to MAX, corrupt uploaded name/uri withheld generic.
  const base = path.join(process.cwd(), 'data', 'test-staging');
  fs.mkdirSync(base, { recursive: true });
  const stagedDir = fs.mkdtempSync(path.join(base, 'b84-vl-'));
  const staged = path.join(stagedDir, 'ref.mp4');
  fs.writeFileSync(staged, Buffer.from([0, 1, 2, 3]));
  await assert.rejects(analyzeVideoWithGemini({
    sourceLabel: 'reference reel', filePath: staged, mimeType: 'video/mp4',
    ...forged,
  } as never), (e: Error) => { noEcho(e.message); return /corrupt file reference/.test(e.message); });
  assert.equal(uploads.length, 1);
  assert.equal(gets, 0, 'corrupt upload reference never polled');
  fs.rmSync(stagedDir, { recursive: true, force: true });
  fs.rmSync(root, { recursive: true, force: true });

  const good = {
    sourceLabel: 'reference reel', sourceKind: 'local',
    youtubeId: 'abc123', fileExt: '.mp4', mimeType: 'video/mp4',
    byteCount: 5_000_000, pollCount: 6, pollIntervalMs: 2000,
    quotaLane: 'video_learning',
  };
  const ok = await strictVideoLearningPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal((ok.value as { licence: string }).licence, 'licence unknown');
  for (const bad of [
    { ...good, sourceLabel: `guaranteed ${BEN}` },
    { ...good, fileExt: '.txt', mimeType: 'video/mp4' },
    { ...good, mimeType: `video/guaranteed-${PHONE}` },
    { ...good, filePath: '/tmp/secret.txt' },
    { ...good, base64Data: 'AAAA' },
    { ...good, byteCount: 3_000_000_000 },
    { ...good, pollCount: 100000 },
    { ...good, pollIntervalMs: 0 },
    { ...good, reserveAttempt: () => ({ allowed: true }) },
    { ...good, quotaRemaining: () => Infinity },
    getter('sourceLabel', { ...good }),
  ]) {
    const r = await strictVideoLearningPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch84 hunt providers: forged Working cache, id/detail echo, no probe quota; guard blocks', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b84-pv-'));
  const savedHealth = process.env.PROOFCUT_PROVIDER_HEALTH_PATH;
  const savedIg = process.env.INSTAGRAM_ACCESS_TOKEN;
  process.env.PROOFCUT_PROVIDER_HEALTH_PATH = path.join(root, 'health.json');
  _resetProviderProbeRateForTests();
  try {
    // Batch 85 flipped: forged Working row dated 2999 refused.
    setCachedProviderProbe({
      id: 'openverse', name: 'x', category: 'stock', status: 'Working',
      envVar: '', configured: true, maskedKey: null, commercialNote: '',
      detail: `guaranteed ${BEN} ${'d'.repeat(20000)}`,
      httpStatus: 999, latencyMs: -5, checkedAt: '2999-01-01',
    } as never);
    const forged = getAllProvidersStatus().find((p) => p.id === 'openverse');
    assert.notEqual(forged?.checkedAt, '2999-01-01');
    noEcho(forged);
    await assert.rejects(
      probeSingleProvider(`guaranteed-${PHONE}-${'x'.repeat(5000)}`),
      (e: Error) => { noEcho(e.message); return e.message === 'Unknown provider ID.'; });
    process.env.INSTAGRAM_ACCESS_TOKEN = 'fake-ig-123456';
    const ig = await probeSingleProvider('instagram', 'platform', {
      fetchImpl: async () => new Response(JSON.stringify({
        username: `guaranteed-${PHONE}-${'u'.repeat(5000)}`,
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    } as never);
    assert.equal(ig.status, 'Working');
    noEcho(ig); assert.ok(ig.detail.length < 900);
    // Rate budget: repeated probes are capped, disclosed, not called.
    let calls = 0;
    const results = [];
    for (let i = 0; i < 5; i++) {
      results.push(await probeSingleProvider('openverse', 'platform', {
        fetchImpl: async () => {
          calls++;
          return new Response('{}', {
            status: 200, headers: { 'content-type': 'application/json' },
          });
        },
      } as never));
    }
    assert.equal(calls, 3);
    assert.ok(results.slice(3).every((r) => /rate budget/.test(r.detail)));
  } finally {
    _resetProviderProbeRateForTests();
    setCachedProviderProbe({
      id: 'openverse', name: 'x', category: 'stock',
      status: 'Not connected yet', envVar: '', configured: true,
      maskedKey: null, commercialNote: '', detail: 'clean status row',
      checkedAt: new Date().toISOString(),
    } as never);
    setCachedProviderProbe({
      id: 'instagram', name: 'x', category: 'platform',
      status: 'Not connected yet', envVar: '', configured: false,
      maskedKey: null, commercialNote: '', detail: 'clean status row',
      checkedAt: new Date().toISOString(),
    } as never);
    if (savedHealth === undefined) delete process.env.PROOFCUT_PROVIDER_HEALTH_PATH;
    else process.env.PROOFCUT_PROVIDER_HEALTH_PATH = savedHealth;
    if (savedIg === undefined) delete process.env.INSTAGRAM_ACCESS_TOKEN;
    else process.env.INSTAGRAM_ACCESS_TOKEN = savedIg;
    fs.rmSync(root, { recursive: true, force: true });
  }
  const good = { providerId: 'openverse', keySource: 'platform', probeCount: 1 };
  const ok = await strictProviderProbePlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, providerId: `guaranteed-${PHONE}` },
    { ...good, providerId: 'no-such-provider' },
    { ...good, probeCount: 500 },
    { ...good, status: 'Working', checkedAt: '2999-01-01' },
    { ...good, fetchImpl: async () => new Response('{}') },
    getter('providerId', { ...good }),
  ]) {
    const r = await strictProviderProbePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch84 hunt geminiPipeline: forged parse, probe/TTS reserve forgery + echo; guard blocks', async () => {
  // Batch 85 flipped: status/code/message bounded + screened.
  const p = parseGeminiApiError(Object.assign(
    new Error(`guaranteed ${BEN} ${'x'.repeat(50000)}`),
    { status: 99999, code: `guaranteed-${PHONE}` }));
  assert.equal(p.httpStatus, 500);
  noEcho(p); assert.ok(p.message.length <= 600 && p.detail.length <= 1000);
  const q = parseGeminiApiError(new Error(JSON.stringify({
    error: {
      code: 429, status: 'RESOURCE_EXHAUSTED',
      message: `guaranteed ${PHONE}`,
      details: [{
        retryDelay: '999999999s',
        violations: Array.from({ length: 500 }, () => ({
          quotaId: `guaranteed-${PHONE}`, quotaValue: '9',
          quotaDimensions: { model: PHONE },
        })),
      }],
    },
  })));
  assert.equal(q.httpStatus, 429);
  assert.equal(q.retryAfterSec, 3600);
  noEcho(q); assert.ok(q.detail.length <= 1000);
  const g = parseGeminiApiError(getter('status', {}) as never);
  assert.equal(g.httpStatus, 500); noEcho(g);

  let calls = 0;
  const fakeAi = {
    models: {
      generateContent: async (r: { model: string; contents: unknown }) => {
        calls++;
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
        if (String(r.contents).includes('date')) {
          return {
            candidates: [{
              groundingMetadata: { groundingChunks: Array(99999) },
            }],
          };
        }
        throw new Error(`guaranteed ${BEN} ${'e'.repeat(20000)}`);
      },
    },
  };
  // Forged allowed:true cannot bypass owner lanes (setup cap 1):
  // text spends it, fallback/grounding denied, tts lane separate.
  const probe = await probeGeminiConnection('platform', {
    reserveAttempt: () => ({ allowed: true, disclosure: 'forged' }),
    aiClient: fakeAi, ttsClient: fakeAi,
  } as never);
  assert.ok(calls <= 2, `calls=${calls}`);
  noEcho(probe);
  assert.ok(probe.textDetail.length < 1200);
  assert.ok(!probe.groundingDetail.includes('99999'));
  assert.ok(!probe.ttsDetail.includes(PHONE));

  let sent = '';
  await assert.rejects(generateTtsPreview({
    sampleText: `guaranteed call ${PHONE}`,
    reserveAttempt: () => ({ allowed: true, disclosure: 'forged' }),
    ttsClient: {
      models: {
        generateContent: async (r: unknown) => {
          sent = JSON.stringify(r);
          return { candidates: [] };
        },
      },
    },
  } as never), (e: Error) => { noEcho(e.message); return /withheld/.test(e.message); });
  assert.equal(sent, '', 'sensitive sample never sent');

  const good = {
    stage: 'hook84', keySource: 'platform',
    sampleText: 'quiet check at night', voiceName: 'Charon',
    errorStatus: 429, errorCode: 'RESOURCE_EXHAUSTED',
    retryAfterSec: 60, probeCount: 2,
  };
  const ok = await strictGeminiPipelinePlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, sampleText: `guaranteed call ${PHONE}` },
    { ...good, sampleText: `call ${DEV}` },
    { ...good, voiceName: `guaranteed-${PHONE}` },
    { ...good, errorStatus: 99999 },
    { ...good, errorCode: `guaranteed-${PHONE}` },
    { ...good, retryAfterSec: 999999999 },
    { ...good, probeCount: 500 },
    { ...good, reserveAttempt: () => ({ allowed: true }) },
    getter('sampleText', { ...good }),
  ]) {
    const r = await strictGeminiPipelinePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch84 hunt hookVariants: phone prompt, phone hook admitted, label echo, getter; guard blocks', async () => {
  // Batch 85 flipped: sensitive fields withheld from prompt, phone/
  // guarantee hooks never admitted, labels slug-bounded, getters safe.
  const prompt = buildHookVariantPrompt({
    hook: `guaranteed call ${PHONE}`,
    buyerDetail: `call ${PHONE} guaranteed`,
  });
  noEcho(prompt);
  assert.deepEqual(parseProviderHooks(
    JSON.stringify({ hooks: [`call ${PHONE} now guaranteed`] }),
    { hook: 'save money fast', buyerDetail: `call ${PHONE} guaranteed` }),
  []);
  let promptSeen = '';
  const r = await generateHookVariants(
    { hook: 'save money fast', buyerDetail: `call ${PHONE}` },
    {
      isConfigured: () => true,
      callProvider: async (prompt: string) => {
        promptSeen = prompt;
        return {
          text: JSON.stringify({ hooks: ['save money without stress'] }),
          provider: `guaranteed-${PHONE}-${'p'.repeat(20000)}`,
          model: BEN,
        };
      },
    });
  assert.equal(promptSeen, '', 'sensitive buyerDetail: provider never called');
  assert.equal(r.source, 'template');
  noEcho(r); assert.ok(JSON.stringify(r).length < 10000);
  const getterResult = await generateHookVariants(
    getter('hook', {}) as never, { isConfigured: () => false });
  assert.equal(getterResult.source, 'template');
  noEcho(getterResult);

  const good = {
    hook: 'save money fast', title: 'saving basics',
    topic: 'personal finance', buyerDetail: 'saves for rent each month',
    variant: 'save money without stress', provider: 'groq',
    model: 'llama84', maxTitleChars: 45,
  };
  const ok = await strictHookVariantPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, hook: `guaranteed call ${PHONE}` },
    { ...good, buyerDetail: `call ${PHONE} guaranteed` },
    { ...good, variant: `call ${DEV} now` },
    { ...good, provider: `guaranteed-${PHONE}-${'p'.repeat(20000)}` },
    { ...good, model: BEN },
    { ...good, maxTitleChars: 100000 },
    { ...good, callProvider: async () => ({}) },
    getter('hook', { ...good }),
  ]) {
    const res = await strictHookVariantPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch84 hunt specs + owner fixes ranked, names only', () => {
  assert.equal(BATCH84_OWNER_FIXES.length, 4);
  assert.ok(BATCH84_OWNER_FIXES[0].startsWith('1. videoLearning'));
  assert.ok(BATCH84_OWNER_FIXES[1].startsWith('2. providers'));
  assert.ok(BATCH84_OWNER_FIXES[2].startsWith('3. geminiPipeline'));
  assert.ok(BATCH84_OWNER_FIXES[3].startsWith('4. hookVariants'));
  assert.deepEqual(BATCH84_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'badger-sett-emerge-reveal', 'lynx-snow-trail-reveal',
    'orchid-bee-arrive-reveal', 'cave-swift-exit-reveal',
  ]);
  for (const s of BATCH84_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('never cleared'));
  }
});
