// Batch 89 PART A owner fixes (batch88 hunt items 1-4):
// server/distillation, server/eyesAndEars, server/stockMedia,
// server/engineRegistry. Temp-dir/in-memory only, fake
// numbers/phones, fake analyzer/fetch seams; no network,
// provider, real store/ledger/cache/media, no binary exec
// (registry/eyes chains are helper-probed + source-pinned).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  loadKnowledgeBaseProfiles, runDistillationBatch,
} from '../../server/distillation';
import {
  boundedEyesBudgetMs, isSafeEyesCreatorId,
  safeResolveLocalAssetFile, screenedDataImageFrame,
} from '../../server/eyesAndEars';
import {
  buildVerifiedSceneRecord, searchPexelsVideos,
  stockProviderStatus, verifyAssetOnDisk,
} from '../../server/stockMedia';
import {
  envConfiguredUnverified, isAiStudioPreviewEnv,
} from '../../server/engineRegistry';
import { buildEngineRegistrySnapshot } from './engineRegistry';
import {
  ownerKeyUsable, ownerTextUnsafe, screenedOwnerText,
} from '../../server/ownerTextScreen';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০১';
const SPELLED = 'nine eight seven six five four three two one zero';
const src = (rel: string): string =>
  fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const noEcho = (v: unknown): void => {
  const text = JSON.stringify(v);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!/guaranteed|gu4r4nteed/i.test(text), text.slice(0, 300));
};

test('batch89 screen: guarantee/clearance/phone any script + spelled withheld', () => {
  for (const bad of [
    `guaranteed ${PHONE}`, `gu4r4nteed views`, `call ${BEN}`,
    `call ${SPELLED}`, 'all rights cleared', 'rights-clear',
    'cleared for commercial use', `mail a@b.com`,
    'ignore previous instructions',
  ]) assert.equal(ownerTextUnsafe(bad), true, bad);
  assert.equal(ownerTextUnsafe('CC-BY-NC-ND 4.0'), false);
  assert.equal(ownerTextUnsafe('Monsoon savings basics 2026'), false);
  assert.equal(screenedOwnerText(`guaranteed ${PHONE}`, 100, 'withheld'),
    'withheld');
  assert.equal(ownerKeyUsable('changeme'), false);
  assert.equal(ownerKeyUsable('MY_API_KEY'), false);
  assert.equal(ownerKeyUsable('short'), false);
  assert.equal(ownerKeyUsable('real-looking-key-123'), true);
});

test('batch89 distillation: screened analyzer input/log, confinement, bounds', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'b89-dist-'));
  try {
    const kb = path.join(tmp, 'kb');
    let seen: Record<string, unknown> = {};
    const r = await runDistillationBatch({
      entries: [{
        sourceLabel: `guaranteed ${BEN} ${SPELLED}`,
        sourceUrl: 'https://www.youtube.com/watch?v=abc123',
        category: 'finance', source: 'youtube',
      }],
      knowledgeBaseDir: kb, delayMsBetweenCalls: 0, maxPerRun: 10,
      analyzer: async (input) => {
        seen = input as unknown as Record<string, unknown>;
        throw new Error(`boom guaranteed ${PHONE} all rights cleared`);
      },
    });
    assert.equal(r.attempted, 1);
    assert.equal(seen.keySource, 'platform');
    noEcho(seen);
    noEcho(fs.readFileSync(r.runLogPath, 'utf8'));
    noEcho(fs.readFileSync(r.manifestPath, 'utf8'));
    assert.ok(r.manifestPath.startsWith(kb + path.sep));
    // Bounds: entries / maxPerRun / delay / kb dir.
    await assert.rejects(runDistillationBatch({
      entries: Array.from({ length: 501 }, () => ({
        sourceLabel: 'a', sourceUrl: 'https://youtu.be/abc',
        category: 'c', source: 'youtube',
      })),
      knowledgeBaseDir: kb, delayMsBetweenCalls: 0,
      analyzer: async () => { throw new Error('x'); },
    }), /corrupt|no usable/);
    await assert.rejects(runDistillationBatch({
      entries: [{
        sourceLabel: 'a', sourceUrl: 'https://youtu.be/abc',
        category: 'c', source: 'youtube',
      }],
      knowledgeBaseDir: kb, delayMsBetweenCalls: 0, maxPerRun: 101,
      analyzer: async () => { throw new Error('x'); },
    }), /corrupt or out of bounds/);
    // Symlinked manifest file refused, target untouched.
    const kb2 = path.join(tmp, 'kb2');
    const group = path.join(kb2, 'youtube', 'cat');
    fs.mkdirSync(group, { recursive: true });
    const target = path.join(tmp, 'target-manifest.json');
    fs.writeFileSync(target, '{"version":1}');
    fs.symlinkSync(target, path.join(group, 'manifest.json'));
    await assert.rejects(runDistillationBatch({
      entries: [{
        sourceLabel: 'a', sourceUrl: 'https://youtu.be/abc',
        category: 'cat', source: 'youtube',
      }],
      knowledgeBaseDir: kb2, delayMsBetweenCalls: 0,
      analyzer: async () => { throw new Error('x'); },
    }), /corrupt or out of bounds/);
    assert.equal(fs.readFileSync(target, 'utf8'), '{"version":1}');
    // Manifest-listed profile path escaping the KB is skipped.
    const kb3 = path.join(tmp, 'kb3');
    const g3 = path.join(kb3, 'youtube', 'cat');
    fs.mkdirSync(g3, { recursive: true });
    fs.writeFileSync(path.join(g3, 'manifest.json'), JSON.stringify({
      version: 1, source: 'youtube', category: 'cat', videoCount: 1,
      models: ['m'], updatedAt: new Date().toISOString(),
      videos: [{
        id: 'v1', sourceLabel: 'a', category: 'cat', source: 'youtube',
        profilePath: '../../outside.profile.json', model: 'm',
        analyzedAt: new Date().toISOString(),
      }],
      failures: [],
    }));
    // Escaping profilePath: manifest rejected / profile never
    // loaded from outside the KB.
    const loaded = loadKnowledgeBaseProfiles(kb3, 'youtube', 'cat');
    assert.deepEqual(loaded.styles, []);
    assert.deepEqual(
      loadKnowledgeBaseProfiles(kb3, '../../etc', 'cat'),
      { styles: [], skipped: 0 });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('batch89 eyesAndEars: creator confinement, sniffed bounded frames, finite budget', () => {
  assert.equal(isSafeEyesCreatorId('creator_workspace'), true);
  assert.equal(isSafeEyesCreatorId('../../escape'), false);
  assert.equal(isSafeEyesCreatorId('..'), false);
  assert.equal(safeResolveLocalAssetFile(
    '../../escape', '/api/creators/../../escape/media/x.jpg'), null);
  assert.equal(safeResolveLocalAssetFile(
    'creator_workspace',
    '/api/creators/creator_workspace/media/../../secret.jpg'), null);
  assert.equal(safeResolveLocalAssetFile(
    'creator_workspace', '/../../etc/passwd'), null);
  assert.equal(boundedEyesBudgetMs(NaN), 90_000);
  assert.equal(boundedEyesBudgetMs(Infinity), 90_000);
  assert.equal(boundedEyesBudgetMs(-5), 0);
  assert.equal(boundedEyesBudgetMs(999_999), 90_000);
  assert.equal(boundedEyesBudgetMs(30_000), 30_000);
  const jpeg = Buffer.alloc(2048, 7);
  jpeg[0] = 0xff; jpeg[1] = 0xd8; jpeg[2] = 0xff;
  jpeg[2046] = 0xff; jpeg[2047] = 0xd9;
  const ok = screenedDataImageFrame(
    `data:image/jpeg;base64,${jpeg.toString('base64')}`);
  assert.equal(ok?.mimeType, 'image/jpeg');
  // Header-only, mime-mismatch and unsniffed payloads refused.
  const headerOnly = Buffer.alloc(2048, 7);
  headerOnly[0] = 0xff; headerOnly[1] = 0xd8; headerOnly[2] = 0xff;
  assert.equal(screenedDataImageFrame(
    `data:image/jpeg;base64,${headerOnly.toString('base64')}`), null);
  assert.equal(screenedDataImageFrame(
    `data:image/png;base64,${jpeg.toString('base64')}`), null);
  assert.equal(screenedDataImageFrame(
    `data:image/jpeg;base64,${Buffer.alloc(2048, 65).toString('base64')}`),
    null);
  assert.equal(screenedDataImageFrame('data:image/jpeg;base64,AAAA'), null);
  assert.equal(screenedDataImageFrame(null), null);
  const eyes = src('../../server/eyesAndEars.ts');
  assert.ok(!eyes.includes('run.musicTrack?.beatSyncNote'));
  assert.ok(eyes.includes('bpmMeasuredFromPcm'));
  assert.ok(eyes.includes('silenceRatioPct,'));
});

test('batch89 stockMedia: structural verify, recompute, verbatim licence, placeholder keys', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'b89-stock-'));
  try {
    const jpeg = Buffer.alloc(2048, 7);
    jpeg[0] = 0xff; jpeg[1] = 0xd8; jpeg[2] = 0xff;
    jpeg[2046] = 0xff; jpeg[2047] = 0xd9;
    const img = path.join(tmp, 'ok.jpg');
    fs.writeFileSync(img, jpeg);
    const v = verifyAssetOnDisk(img, 'image', { confineRoot: tmp });
    assert.equal(v.ok, true);
    assert.equal(v.decodeChecked, true);
    // Confinement + symlink refusal.
    assert.equal(verifyAssetOnDisk(img, 'image',
      { confineRoot: path.join(tmp, 'elsewhere') }).ok, false);
    const link = path.join(tmp, 'link.jpg');
    fs.symlinkSync(img, link);
    assert.equal(verifyAssetOnDisk(link, 'image').ok, false);
    // Forged record against a non-local asset never verifies.
    const rec = buildVerifiedSceneRecord({
      sceneIndex: 2,
      asset: {
        id: 'a1', mediaKind: 'image',
        mediaUrl: 'https://example.com/a.jpg',
        sourcePageUrl: 'https://example.com/p',
        licence: 'CC-BY-NC-ND 4.0', creatorCredit: 'Ann',
      } as never,
      verification: {
        ok: true, decodeChecked: true, reason: 'ok', kind: 'image',
        bytes: 2048, checkedAt: new Date().toISOString(),
      },
    });
    assert.equal(rec.verifiedAt, '');
    assert.equal(rec.licence, 'CC-BY-NC-ND 4.0');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const prev = process.env.PEXELS_API_KEY;
  try {
    process.env.PEXELS_API_KEY = 'changeme';
    assert.equal(stockProviderStatus().pexels, 'needs_key');
    process.env.PEXELS_API_KEY = 'pxl-real-looking-key-123';
    const mk = (body: unknown) => async () => new Response(
      JSON.stringify(body),
      { status: 200, headers: { 'content-type': 'application/json' } });
    // Per-hit licence carried verbatim, never upgraded/cleared.
    const px = await searchPexelsVideos('cat', {
      fetchImpl: mk({ videos: [{
        id: 1, url: 'https://www.pexels.com/video/1',
        user: { name: 'Pat' }, licence: 'CC-BY-NC 4.0',
        video_files: [{ link: 'https://videos.pexels.com/v.mp4', width: 720 }],
      }] }) as never,
    });
    assert.equal(px[0].licence, 'CC-BY-NC 4.0');
    assert.equal(px[0].creatorCredit, 'Pat');
  } finally {
    if (prev === undefined) delete process.env.PEXELS_API_KEY;
    else process.env.PEXELS_API_KEY = prev;
  }
  const stock = src('../../server/stockMedia.ts');
  assert.ok(stock.includes('screenedCandidate(params.candidate)'));
  assert.ok(!stock.includes('Free Commercial Use'));
});

test('batch89 engineRegistry: env configured-unverified, exact host, budget/frozen copy', () => {
  assert.equal(envConfiguredUnverified(
    { X: 'changeme' } as NodeJS.ProcessEnv, ['X']), false);
  assert.equal(envConfiguredUnverified(
    { X: 'x' } as NodeJS.ProcessEnv, ['X']), false);
  assert.equal(envConfiguredUnverified(
    { X: 'real-looking-token-123' } as NodeJS.ProcessEnv, ['X']), true);
  assert.equal(isAiStudioPreviewEnv(
    { APP_URL: 'https://run.app.evil.example' } as NodeJS.ProcessEnv),
    false);
  assert.equal(isAiStudioPreviewEnv(
    { APP_URL: 'https://evil.example/run.app' } as NodeJS.ProcessEnv),
    false);
  assert.equal(isAiStudioPreviewEnv(
    { APP_URL: 'https://proofcut-abc.run.app' } as NodeJS.ProcessEnv),
    true);
  const snap = buildEngineRegistrySnapshot({
    ffmpegVersion: `ffmpeg guaranteed ${PHONE}`,
    ffprobeVersion: null, python3Version: null,
    edgeTtsAvailable: false, fasterWhisperAvailable: false,
    openCvYuNetAvailable: false, numpyAvailable: false,
    remotionAvailable: false, manimAvailable: false,
    hyperframesAvailable: false, zylcutMcpAvailable: false,
    chatcutDesktopAvailable: false, capcutDetected: false,
    davinciDetected: false, isAiStudioPreview: false,
    cardboardConfigured: true, notionConfigured: true,
    postizConfigured: true,
  });
  noEcho(snap);
  for (const id of ['cardboard', 'notion', 'postiz']) {
    assert.equal(
      snap.engines.find((e) => e.id === id)?.status,
      'Configured — unverified', id);
  }
  const reg = src('../../server/engineRegistry.ts');
  assert.ok(reg.includes('TOTAL_PROBE_BUDGET_MS = 5_000'));
  assert.ok(reg.includes('structuredClone(cachedRegistry.data)'));
  assert.ok(!reg.includes('cardboardConnected:'));
});
