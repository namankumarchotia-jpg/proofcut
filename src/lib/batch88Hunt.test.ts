// Batch 88 hunt — strict guards fail-closed. Batch 89 owner
// fixes flipped the pinned defect assertions below to the fixed
// behaviour (each flip justified inline); guard assertions are
// unchanged defence-in-depth. Temp-dir/in-memory only, fake
// numbers/phones, fake analyzer/fetch seams; no network,
// provider, real store/ledger/cache/media. eyesAndEars and
// engineRegistry are source-pinned (calling them execs ~20
// binary probes / vision chain); distillation and stockMedia
// are probed live in temp dirs / with fake fetch.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BATCH88_HUNT_QUALITY_SPECS, BATCH88_OWNER_FIXES,
  strictDistillationBatchPlan, strictEngineRegistryPlan,
  strictEyesAndEarsPlan, strictStockMediaPlan,
} from './batch88HuntOptions';
import { runDistillationBatch } from '../../server/distillation';
import {
  buildVerifiedSceneRecord, searchOpenverseImages,
  searchPexelsVideos, stockProviderStatus, verifyAssetOnDisk,
} from '../../server/stockMedia';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০১';
const DEV = '९८७६५४३२१०१';
const SPELLED = 'nine eight seven six five four three two one zero';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!text.includes(DEV), text.slice(0, 300));
  assert.ok(!/guaranteed|gu4r4nteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const src = (rel: string): string =>
  fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

test('batch88 hunt server/distillation: traversal/symlink write outside KB, run-log echo, any-scheme URL, quota burn; guard blocks', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'b88-hunt-'));
  try {
    const kb = path.join(tmp, 'kb');
    let analyzerCalls = 0;
    // FLIPPED batch89: file:// + sensitive label is a recorded
    // per-entry failure; analyzer never sees it, run log and
    // manifest persist no guarantee/phone/clearance verbatim.
    const r = await runDistillationBatch({
      entries: [{
        sourceLabel: `guaranteed ${PHONE}`,
        sourceUrl: `file:///etc/passwd?x=${PHONE}`,
        category: 'cat', source: 'youtube',
      }],
      knowledgeBaseDir: kb, delayMsBetweenCalls: 0, maxPerRun: 10,
      analyzer: async () => { analyzerCalls += 1; throw new Error('x'); },
    });
    assert.equal(analyzerCalls, 0);
    assert.equal(r.failed, 1);
    assert.ok(!fs.readFileSync(r.runLogPath, 'utf8').includes(PHONE));
    assert.ok(!/guaranteed/i.test(fs.readFileSync(r.runLogPath, 'utf8')));
    assert.ok(!fs.readFileSync(r.manifestPath, 'utf8').includes(PHONE));
    // FLIPPED batch89: forged keySource fails closed generic.
    await assert.rejects(runDistillationBatch({
      entries: [{
        sourceLabel: 'a', sourceUrl: 'https://youtube.com/watch?v=abc',
        category: 'cat', source: 'youtube',
      }],
      knowledgeBaseDir: kb, delayMsBetweenCalls: 0,
      keySource: 'forged' as never,
      analyzer: async () => { throw new Error('x'); },
    }), /corrupt or out of bounds/);
    // FLIPPED batch89: traversed category rejected before any
    // write; the pre-planted outside manifest is untouched.
    const outside = path.join(tmp, 'outside', 'cat2');
    fs.mkdirSync(outside, { recursive: true });
    fs.writeFileSync(path.join(outside, 'manifest.json'), JSON.stringify({
      version: 1, source: 'youtube', category: 'cat', videoCount: 0,
      models: [], updatedAt: new Date().toISOString(), videos: [],
      failures: [],
    }));
    await assert.rejects(runDistillationBatch({
      entries: [{
        sourceLabel: 'a', sourceUrl: 'https://youtube.com/watch?v=abc',
        category: '../../outside/cat2', source: 'youtube',
      }],
      knowledgeBaseDir: kb, delayMsBetweenCalls: 0,
      analyzer: async () => { throw new Error('x'); },
    }), /corrupt or out of bounds/);
    assert.ok(!fs.existsSync(path.join(outside, 'run-log.jsonl')));
    // FLIPPED batch89: symlinked category dir escaping the KB
    // is refused; nothing lands in the link target.
    const kb3 = path.join(tmp, 'kb3');
    const target = path.join(tmp, 'symtarget');
    fs.mkdirSync(path.join(kb3, 'youtube'), { recursive: true });
    fs.mkdirSync(target);
    fs.symlinkSync(target, path.join(kb3, 'youtube', 'cat'));
    await assert.rejects(runDistillationBatch({
      entries: [{
        sourceLabel: 'a', sourceUrl: 'https://youtube.com/watch?v=abc',
        category: 'cat', source: 'youtube',
      }],
      knowledgeBaseDir: kb3, delayMsBetweenCalls: 0,
      analyzer: async () => { throw new Error('x'); },
    }), /corrupt or out of bounds/);
    assert.ok(!fs.existsSync(path.join(target, 'manifest.json')));
    // FLIPPED batch89: maxPerRun/delay bounds fail closed.
    for (const bad of [
      { maxPerRun: Infinity }, { maxPerRun: -1 }, { maxPerRun: 2.5 },
      { delayMsBetweenCalls: Infinity }, { delayMsBetweenCalls: -1 },
    ]) {
      await assert.rejects(runDistillationBatch({
        entries: [1, 2, 3].map((i) => ({
          sourceLabel: `a${i}`,
          sourceUrl: `https://youtube.com/watch?v=x${i}`,
          category: 'c', source: 'youtube',
        })),
        knowledgeBaseDir: path.join(tmp, 'kb-bad'),
        delayMsBetweenCalls: 0,
        analyzer: async () => { throw new Error('x'); },
        ...bad,
      }), /corrupt or out of bounds/);
    }
    await assert.rejects(runDistillationBatch({
      entries: [null] as never, knowledgeBaseDir: kb,
      delayMsBetweenCalls: 0,
      analyzer: async () => { throw new Error('x'); },
    }), /corrupt or out of bounds/);
    const g: Record<string, unknown> = {
      sourceUrl: 'https://youtube.com/watch?v=a',
      category: 'cat', source: 'youtube',
    };
    Object.defineProperty(g, 'sourceLabel', {
      get() { throw new Error(`boom ${PHONE}`); },
    });
    // FLIPPED batch89: throwing getter fails closed, no echo.
    await assert.rejects(runDistillationBatch({
      entries: [g] as never, knowledgeBaseDir: path.join(tmp, 'kbg'),
      delayMsBetweenCalls: 0,
      analyzer: async () => { throw new Error('x'); },
    }), (err: Error) => !err.message.includes(PHONE));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const good = {
    entries: [{
      sourceLabel: 'Finance basics reel',
      sourceUrl: 'https://www.youtube.com/watch?v=abc123',
      source: 'youtube', category: 'finance',
    }],
    knowledgeBaseConfined: true, symlinkFree: true,
    maxPerRun: 10, delayMsBetweenCalls: 15_000, keySource: 'platform',
  };
  const ok = await strictDistillationBatchPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal((ok.value as { licence: string }).licence, 'licence unknown');
  for (const bad of [
    { ...good, entries: [{ ...good.entries[0], sourceLabel: `guaranteed ${PHONE}` }] },
    { ...good, entries: [{ ...good.entries[0], sourceUrl: 'file:///etc/passwd' }] },
    { ...good, entries: [{ ...good.entries[0], category: '../../outside' }] },
    { ...good, entries: [{ ...good.entries[0], source: `guaranteed-${BEN}` }] },
    { ...good, knowledgeBaseConfined: false },
    { ...good, symlinkFree: false },
    { ...good, maxPerRun: Infinity },
    { ...good, maxPerRun: -1 },
    { ...good, delayMsBetweenCalls: Infinity },
    { ...good, keySource: 'forged' },
    { ...good, entries: Array.from({ length: 500 }, () => good.entries[0]) },
    getter('entries', { ...good }),
  ]) {
    const res = await strictDistillationBatchPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch88 hunt server/eyesAndEars: creatorId traversal, unsniffed data:image, NaN budget, forged bpm/loudness, fabricated silence; guard blocks', async () => {
  const eyes = src('../../server/eyesAndEars.ts');
  // FLIPPED batch89: creatorId slug-validated, realpath-confined.
  assert.ok(eyes.includes('isSafeEyesCreatorId'));
  assert.ok(eyes.includes('realpathSync'));
  assert.ok(!eyes.includes("path.resolve(DATA_ROOT, creatorId, 'media')"));
  // FLIPPED batch89: data:image bounded + sniffed before vision;
  // dedupe by full-content hash, not prefix+length.
  assert.ok(eyes.includes('screenedDataImageFrame(asset.mediaUrl)'));
  assert.ok(eyes.includes("createHash('sha256')"));
  assert.ok(!eyes.includes('sf.jpegBase64.slice(0, 64)'));
  // FLIPPED batch89: finite budget; forged bpm/loudness not
  // trusted; unmeasured silence is null, never fabricated 100.
  assert.ok(eyes.includes('boundedEyesBudgetMs(params.budgetMs)'));
  assert.ok(!eyes.includes('run.musicTrack?.bpm'));
  assert.ok(!eyes.includes('run.audioLoudness'));
  assert.ok(!eyes.includes('nonSpeech?.silenceRatioPct ?? 100'));
  assert.ok(eyes.includes('silenceRatioPct,'));
  // FLIPPED batch89: NaN score unmeasured; no last-obs reuse;
  // sceneChange only on explicit true.
  assert.ok(!eyes.includes('Math.max(1, Math.min(10, Number(obs?.thumbnailScore'));
  assert.ok(!eyes.includes('rawFrames[Math.min(idx'));
  assert.ok(eyes.includes('obs.sceneChangeDetected === true'));
  const good = {
    creatorId: 'creator_workspace', title: 'Monsoon savings basics',
    sceneCount: 3, sceneDurationsSec: [4, 4, 4], budgetMs: 90_000,
    sampledFrameCount: 3, frameSource: 'local-file-realpath-confined',
    frameBytes: 120_000, measuredBpm: null, loudnessRmsDb: -18,
    silenceRatioPct: null, thumbnailScore: null, visionFrameCount: 3,
  };
  const ok = await strictEyesAndEarsPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal((ok.value as { silenceRatioPct: unknown }).silenceRatioPct, null);
  for (const bad of [
    { ...good, creatorId: '../../escape' },
    { ...good, creatorId: `guaranteed-${PHONE}` },
    { ...good, title: `guaranteed ${DEV}` },
    { ...good, budgetMs: NaN },
    { ...good, budgetMs: Infinity },
    { ...good, sceneDurationsSec: [4, NaN, 4] },
    { ...good, frameSource: 'data-image-inline' },
    { ...good, frameBytes: 500_000_000 },
    { ...good, measuredBpm: 999 },
    { ...good, measuredBpm: 120 },
    { ...good, loudnessRmsDb: 999 },
    { ...good, silenceRatioPct: 101 },
    { ...good, thumbnailScore: NaN },
    { ...good, visionFrameCount: 1 },
    getter('creatorId', { ...good }),
  ]) {
    const res = await strictEyesAndEarsPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch88 hunt server/stockMedia: forged 2999 verification, javascript pageUrl, header-only decodeChecked, unbounded hits; guard blocks', async () => {
  const rec = buildVerifiedSceneRecord({
    sceneIndex: 1e9,
    asset: {
      id: `guaranteed-${PHONE}`, mediaUrl: 'https://example.com/a.mp4',
      sourcePageUrl: 'javascript:alert(1)',
      licence: `guaranteed all rights cleared ${PHONE}`,
      creatorCredit: `call ${PHONE}`, mediaKind: 'video',
    } as never,
    verification: {
      ok: true, decodeChecked: true, reason: 'ok', kind: 'video',
      bytes: 999_999_999, checkedAt: '2999-01-01T00:00:00.000Z',
    },
  });
  // FLIPPED batch89: forged verification recomputed from disk —
  // no verifiedAt, javascript pageUrl blanked, bounds applied,
  // sensitive licence/credit withheld generic.
  assert.equal(rec.verifiedAt, '');
  assert.equal(rec.verification.ok, false);
  assert.equal(rec.pageUrl, '');
  assert.equal(rec.sceneIndex, 0);
  assert.equal(rec.bytes, 0);
  noEcho(rec);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'b88-stock-'));
  try {
    const img = path.join(tmp, 'x.jpg');
    const ib = Buffer.alloc(2048);
    ib[0] = 0xff; ib[1] = 0xd8; ib[2] = 0xff;
    fs.writeFileSync(img, ib);
    // FLIPPED batch89: header-only JPEG never decodeChecked-ok.
    const v = verifyAssetOnDisk(img, 'image');
    assert.equal(v.ok, false);
    assert.equal(v.reason, 'decode_failed');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const mk = (body: unknown) => async () => new Response(
    JSON.stringify(body),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
  const items = await searchOpenverseImages(`guaranteed ${PHONE}`, {
    fetchImpl: mk({
      results: Array.from({ length: 500 }, (_, i) => ({
        id: i, url: `https://example.com/a${i}.jpg`,
        title: `guaranteed ${PHONE}`,
        foreign_landing_url: 'javascript:alert(1)',
        creator: `call ${PHONE}`, license: 'by-nc-nd',
        license_version: '4.0',
        tags: Array.from({ length: 100 }, () => ({ name: `tag-${PHONE}` })),
      })),
    }) as never,
  });
  // FLIPPED batch89: hits/tags bounded, text screened, https page.
  assert.ok(items.length <= 12);
  assert.ok(items[0].tags.length <= 5);
  noEcho(items);
  assert.ok(items[0].sourcePageUrl.startsWith('https://'));
  assert.ok(items[0].licence.includes('NC'));
  // FLIPPED batch89: non-string fields skipped/screened, no throw.
  const odd = await searchOpenverseImages('cat', {
    fetchImpl: mk({
      results: [{ id: 1, url: 'https://example.com/a.jpg', title: 123, creator: 456, license: 'by', tags: 'nope' }],
    }) as never,
  });
  assert.equal(odd.length, 1);
  assert.deepEqual(await searchOpenverseImages(null as never, {
    fetchImpl: mk({ results: [] }) as never,
  }), []);
  const prevPexels = process.env.PEXELS_API_KEY;
  try {
    // FLIPPED batch89: placeholder key reads needs_key.
    process.env.PEXELS_API_KEY = 'changeme';
    assert.equal(stockProviderStatus().pexels, 'needs_key');
    process.env.PEXELS_API_KEY = 'pxl-real-looking-key-123';
    const px = await searchPexelsVideos('cat', {
      fetchImpl: mk({
        videos: Array.from({ length: 500 }, (_, i) => ({
          id: i, url: 'javascript:alert(1)',
          user: { name: `guaranteed ${PHONE}` },
          image: 'https://example.com/t.jpg',
          video_files: [{ link: 'https://example.com/v.mp4', width: 720 }],
        })),
      }) as never,
    });
    assert.ok(px.length <= 12);
    // FLIPPED batch89: no per-hit licence => licence unknown,
    // never hard-coded free commercial use.
    assert.equal(px[0].licence, 'licence unknown');
    assert.ok(px[0].sourcePageUrl.startsWith('https://'));
    noEcho(px);
  } finally {
    if (prevPexels === undefined) delete process.env.PEXELS_API_KEY;
    else process.env.PEXELS_API_KEY = prevPexels;
  }
  // FLIPPED batch89: cache clock validated, no hard-coded
  // commercial licence anywhere in the owner.
  const stock = src('../../server/stockMedia.ts');
  assert.ok(stock.includes('cacheEntryFresh'));
  assert.ok(!stock.includes('Free Commercial Use'));
  assert.ok(!stock.includes('Date.now() - cached.cachedAt'));
  const good = {
    provider: 'Openverse Image', query: 'monsoon street',
    hitCount: 8, tagCount: 3, title: 'Monsoon street photo',
    creatorCredit: 'A Creator',
    mediaUrl: 'https://live.staticflickr.com/a.jpg',
    sourcePageUrl: 'https://www.flickr.com/photos/a',
    licence: 'CC-BY-NC-ND 4.0', sceneIndex: 1,
    verificationOk: true, decodeChecked: true,
    verificationRecomputed: true, bytes: 500_000,
    checkedAtMs: Date.now(), cacheCachedAtMs: null, apiKeyUsable: true,
  };
  const ok = await strictStockMediaPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal((ok.value as { licence: string }).licence, 'CC-BY-NC-ND 4.0');
  assert.equal((ok.value as { commercialAllowed: boolean }).commercialAllowed, false);
  for (const bad of [
    { ...good, checkedAtMs: Date.UTC(2999, 0, 1) },
    { ...good, cacheCachedAtMs: Date.UTC(2999, 0, 1) },
    { ...good, sourcePageUrl: 'javascript:alert(1)' },
    { ...good, sceneIndex: 1e9 },
    { ...good, bytes: 999_999_999 },
    { ...good, hitCount: 500 },
    { ...good, tagCount: 100 },
    { ...good, title: `guaranteed ${PHONE}` },
    { ...good, creatorCredit: `call ${BEN}` },
    { ...good, licence: 'Pexels License (Free Commercial Use)' },
    { ...good, licence: `all rights cleared ${SPELLED}` },
    { ...good, verificationRecomputed: false },
    { ...good, apiKeyUsable: false },
    getter('provider', { ...good }),
  ]) {
    const res = await strictStockMediaPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch88 hunt server/engineRegistry: blocking probe storm, shared mutable cache, env presence as connected; guard blocks', async () => {
  const reg = src('../../server/engineRegistry.ts');
  // FLIPPED batch89: total probe budget + maxBuffer, frozen
  // copy cache, env presence configured-unverified, exact-host
  // preview, allowlisted module/filter names.
  assert.ok(reg.includes('TOTAL_PROBE_BUDGET_MS'));
  assert.ok(reg.includes('maxBuffer'));
  assert.ok(reg.includes('structuredClone'));
  assert.ok(reg.includes('deepFreeze'));
  assert.ok(!reg.includes('return cachedRegistry.data'));
  assert.ok(reg.includes('envConfiguredUnverified'));
  assert.ok(!reg.includes("process.env.APP_URL.includes('run.app')"));
  assert.ok(reg.includes("endsWith('.run.app')"));
  assert.ok(reg.includes('PYTHON_MODULES'));
  assert.ok(!reg.includes('new RegExp'));
  assert.ok(reg.includes('FORCE_REFRESH_MIN_INTERVAL_MS'));
  const good = {
    probeCount: 20, totalProbeBudgetMs: 4_000, perProbeTimeoutMs: 2_500,
    blockingExec: false, snapshotFrozenCopy: true,
    cachedAtMs: Date.now(), cacheAgeMs: 1_000, forceRefresh: false,
    envPresenceLabel: 'configured-unverified',
    previewDetection: 'exact-host', ffmpegVersion: 'ffmpeg version 6.1',
  };
  const ok = await strictEngineRegistryPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, blockingExec: true },
    { ...good, totalProbeBudgetMs: Infinity },
    { ...good, snapshotFrozenCopy: false },
    { ...good, cachedAtMs: Date.UTC(2999, 0, 1) },
    { ...good, cacheAgeMs: 999_999 },
    { ...good, forceRefresh: true },
    { ...good, envPresenceLabel: 'connected' },
    { ...good, previewDetection: 'substring' },
    { ...good, ffmpegVersion: `guaranteed ${PHONE}` },
    { ...good, ffmpegVersion: `ffmpeg ${DEV}` },
    getter('probeCount', { ...good }),
  ]) {
    const res = await strictEngineRegistryPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch88 hunt specs: 4 nature-reveal names, dry, approval gate, licence verbatim', () => {
  assert.deepEqual(BATCH88_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'otter-slide-splash-reveal',
    'baobab-pod-drop-reveal',
    'hornbill-casque-tap-reveal',
    'marmot-whistle-stand-reveal',
  ]);
  for (const s of BATCH88_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('never cleared'));
  }
  assert.equal(BATCH88_OWNER_FIXES.length, 4);
  assert.ok(BATCH88_OWNER_FIXES[0].startsWith('1. server/distillation'));
});
