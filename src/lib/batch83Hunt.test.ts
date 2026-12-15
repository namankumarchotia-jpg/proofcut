// Batch 83 hunt — strict guards fail-closed. Batch 84 owner
// fixes flipped the defect pins below to fixed behaviour
// (justification per assertion); guards stay defence-in-depth.
// In-memory/temp only, fake numbers/keys, fake
// fetch/factory/ffmpeg scripts; no network/provider/real store.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BATCH83_HUNT_QUALITY_SPECS, BATCH83_OWNER_FIXES,
  strictBgmArrangePlan, strictBgmSourcingPlan,
  strictMemeCardPlan, strictMultiLlmPlan,
} from './batch83HuntOptions';
import {
  assessTempoDetectability, downloadBgmCandidate,
  parseOpenverseAudioResults, pickReusableLicensedBgm,
  rankBgmCandidates, searchOpenverseAudio, sourceBgmForReel,
  type BgmCandidate,
} from '../../server/bgmSourcing';
import { callMultiLlmChain, cloudflareChatUrl } from '../../server/multiLlm';
import {
  buildBgmFilterGraph, buildGainEnvelopeExpr, measureAudioSegmentDb,
} from '../../server/bgmArranger';
import {
  _resetMemeCardCacheForTests, cropMemeCardBlankPanel,
  isValidMemeTemplate, rankMemeTemplatesForPoint,
  sanitizeMemeTemplates, sourceMemeCardsForPoints,
} from '../../server/memeCard';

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
const cand = (i: number, extra: Partial<BgmCandidate> = {}): BgmCandidate => ({
  id: `c${i}`, title: 'calm piano', mediaUrl: 'https://example.com/a.wav',
  sourcePageUrl: 'https://example.com', creatorCredit: 'x', provider: 'p',
  licence: 'CC-BY 4.0', licenceCode: 'by', durationSec: 60,
  genres: [], tags: [], ...extra,
});
const wavBytes = (): Buffer => {
  const samples = 8000;
  const buf = Buffer.alloc(44 + samples * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + samples * 2, 4);
  buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(8000, 24); buf.writeUInt32LE(16000, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(samples * 2, 40);
  return buf;
};
const ENV_KEYS = [
  'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'USER_GEMINI_API_KEY',
  'GOOGLE_API_KEY_2', 'GEMINI_API_KEY_2', 'MODEL_API_KEY',
  'META_MODEL_API_KEY', 'OPENAI_API_KEY', 'XAI_API_KEY', 'GROK_API_KEY',
  'GROQ_API_KEY', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID',
  'OPENROUTER_API_KEY', 'ELEVENLABS_API_KEY',
];
const withEnv = async (
  set: Record<string, string>, fn: () => Promise<void>,
): Promise<void> => {
  const saved = new Map(ENV_KEYS.map((k) => [k, process.env[k]]));
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, set);
  try { await fn(); } finally {
    for (const k of ENV_KEYS) {
      const v = saved.get(k);
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
};

test('batch83 hunt bgmSourcing: traversal/forge/unbounded/NaN tempo fixed batch84; guard blocks', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b83-src-'));
  // Batch 84: ../../ creatorId refused before fetch/write.
  await assert.rejects(downloadBgmCandidate({
    creatorId: '../../escape83',
    candidate: cand(9, { licence: 'CC0 1.0 (Public Domain)', licenceCode: 'cc0', filetype: 'wav' }),
    dataRoot: path.join(root, 'data', 'creators'),
    fetchFn: async () => { throw new Error('must not fetch'); },
  }), /creator id corrupt/);
  assert.equal(fs.existsSync(path.join(root, 'escape83')), false);
  // Forged CC0 label over by-nc-nd: commercial mint refused,
  // phone attribution withheld, agency download refused.
  const dl = await downloadBgmCandidate({
    creatorId: 'creator1',
    candidate: cand(9, {
      licence: 'CC0 1.0 (Public Domain)', licenceCode: 'by-nc-nd',
      attribution: `call ${PHONE}`, filetype: 'wav',
    }),
    dataRoot: path.join(root, 'data', 'creators'),
    fetchFn: async () => new Response(new Uint8Array(wavBytes()) as BodyInit, {
      status: 200, headers: { 'content-type': 'audio/wav' },
    }),
  });
  assert.ok(dl.filePath.startsWith(path.join(root, 'data', 'creators', 'creator1')));
  assert.equal(dl.asset.commercialAllowed, false);
  assert.ok(!dl.asset.source.includes(PHONE));
  await assert.rejects(downloadBgmCandidate({
    creatorId: 'creator1', mode: 'agency',
    candidate: cand(9, { licence: 'CC0 1.0 (Public Domain)', licenceCode: 'by-nc-nd', filetype: 'wav' }),
    dataRoot: path.join(root, 'data', 'creators'),
    fetchFn: async () => { throw new Error('must not fetch'); },
  }), /not usable for agency/);
  fs.rmSync(root, { recursive: true, force: true });

  const parsed = parseOpenverseAudioResults({
    results: Array.from({ length: 2000 }, (_, i) => ({
      id: `id${i}${'x'.repeat(5000)}`, title: 't',
      url: 'https://example.com/a.mp3', license: 'by',
      duration: 1e15, attribution: `guaranteed ${BEN} ${'y'.repeat(50000)}`,
      foreign_landing_url: 'javascript:alert(1)',
      creator_url: `https://x.test/?key=secret${PHONE}`,
      genres: Array.from({ length: 500 }, () => 'g'),
    })),
  });
  // Batch 84: 5k ids dropped whole; nothing unbounded persists.
  assert.equal(parsed.length, 0);
  const parsedClean = parseOpenverseAudioResults({
    results: Array.from({ length: 2000 }, (_, i) => ({
      id: `id${i}`, title: 'calm track',
      url: 'https://example.com/a.mp3', license: 'by',
      duration: 1e15, attribution: `guaranteed ${BEN}`,
      foreign_landing_url: 'javascript:alert(1)',
      creator_url: `https://x.test/?key=secret${PHONE}`,
      genres: Array.from({ length: 500 }, () => 'g'),
    })),
  });
  assert.ok(parsedClean.length <= 50, String(parsedClean.length));
  assert.equal(parsedClean[0].attribution, undefined);
  assert.equal(parsedClean[0].durationSec, null);
  assert.equal(parsedClean[0].sourcePageUrl, 'https://example.com/a.mp3');
  assert.equal(parsedClean[0].creatorUrl, undefined);
  assert.ok(parsedClean[0].genres.length <= 12);
  assert.equal(assessTempoDetectability({
    bpm: NaN, bpmConfidence: NaN,
    beatTimestampsSec: [1e12, 2e12, 3e12],
  } as never).detectable, false);
  const conf999 = assessTempoDetectability({
    bpm: 120, bpmConfidence: 999, beatTimestampsSec: [-5, 0, 1e12],
  } as never);
  assert.equal(conf999.detectable, false);
  assert.ok(!conf999.reason.includes('99900%'));
  assert.ok(rankBgmCandidates(
    Array.from({ length: 20000 }, (_, i) => cand(i)), { mode: 'agency' },
  ).length <= 50);
  // Getter candidate drops, never throws echo.
  assert.deepEqual(
    rankBgmCandidates([getter('id', { ...cand(1) }) as never], {}), []);
  let seenUrl = '';
  await searchOpenverseAudio(`guaranteed ${PHONE}`, {
    pageSize: NaN, timeoutMs: 5000,
    fetchFn: async (u) => {
      seenUrl = String(u);
      return new Response(JSON.stringify({ results: [] }), {
        status: 200, headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.ok(!seenUrl.includes('page_size=NaN'), seenUrl);
  assert.ok(!seenUrl.includes(PHONE), seenUrl);
  const sourced = await sourceBgmForReel({
    creatorId: 'creator1', analyzeAudio: false,
    budgetMs: Infinity, now: () => Date.parse('2999-01-01'),
    dataRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'b83-sr-')),
    fetchFn: async (u) => {
      if (String(u).includes('openverse')) {
        return new Response(JSON.stringify({
          results: [{
            id: '1', title: `guaranteed ${BEN}`,
            url: 'https://example.com/a.mp3', license: 'by', duration: 60000,
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      throw new Error(`boom guaranteed ${PHONE}`);
    },
  });
  assert.equal(sourced.asset, null);
  assert.ok('reason' in sourced && !sourced.reason.includes(BEN)
    && !sourced.reason.includes(PHONE), sourced.reason);
  assert.equal(pickReusableLicensedBgm([{
    kind: 'licensed_music_track', licence: 'CC0 1.0',
    mediaUrl: `https://evil.test/x.mp3?key=${PHONE}`,
    title: `guaranteed ${BEN}`, tags: [], addedAt: '2999-01-01',
  } as never], { mood: 'calm' }), null);

  const good = {
    creatorId: 'creator1', title: 'calm piano track', licence: 'CC-BY 4.0',
    licenceCode: 'by', mode: 'agency', candidateCount: 3,
    durationSec: 60, bpm: 90, bpmConfidence: 0.8, beatCount: 20,
  };
  const ok = await strictBgmSourcingPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, creatorId: '../../escape83' },
    { ...good, title: `guaranteed ${BEN}` },
    { ...good, licence: `all rights cleared ${PHONE}` },
    { ...good, licenceCode: 'by-nc-nd' },
    { ...good, candidateCount: 20000 },
    { ...good, durationSec: 1e12 },
    { ...good, bpm: NaN },
    { ...good, bpmConfidence: 999 },
    getter('title', { ...good }),
  ]) {
    const r = await strictBgmSourcingPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch83 hunt multiLlm: seat budget/fan-out/quota bypass/tokens fixed batch84; guard blocks', async () => {
  await withEnv({
    GROQ_API_KEY: 'fake-groq-123456', OPENROUTER_API_KEY: 'fake-or-123456',
    OPENAI_API_KEY: 'fake-oai-123456', XAI_API_KEY: 'fake-xai-123456',
    MODEL_API_KEY: 'fake-meta-123456',
  }, async () => {
    const calls: string[] = [];
    const bodies: string[] = [];
    // Batch 84: sensitive prompt never fans out to non-Gemini
    // seats (no Gemini key here, so zero provider calls).
    await assert.rejects(callMultiLlmChain({
      prompt: `guaranteed ${PHONE} ${'p'.repeat(50000)}`,
      stage: 'hunt83', timeoutMs: 60000, budgetMs: 600000,
      fetchImpl: async (u, init) => {
        calls.push(String(u)); bodies.push(String(init?.body ?? ''));
        return new Response(JSON.stringify({ error: 'nope' }), {
          status: 500, headers: { 'content-type': 'application/json' },
        });
      },
    }));
    assert.equal(calls.length, 0, calls.join(','));
    assert.equal(bodies.length, 0);
    // Clean prompt: seat budget caps the chain at 8 attempts.
    await assert.rejects(callMultiLlmChain({
      prompt: 'write a calm hook about saving',
      stage: 'hunt83', timeoutMs: 60000, budgetMs: 600000,
      fetchImpl: async (u, init) => {
        calls.push(String(u)); bodies.push(String(init?.body ?? ''));
        return new Response(JSON.stringify({ error: 'nope' }), {
          status: 500, headers: { 'content-type': 'application/json' },
        });
      },
    }));
    assert.ok(calls.length <= 8, `${calls.length} calls`);
    assert.ok(bodies.every((b) => !b.includes(PHONE)));
  });
  await withEnv({ GROQ_API_KEY: 'fake-groq-123456' }, async () => {
    const r = await callMultiLlmChain({
      prompt: 'hello', stage: 'hunt83',
      fetchImpl: async () => new Response(JSON.stringify({
        choices: [{ message: { content: 'ok calm hook' } }],
        usage: { prompt_tokens: -5, completion_tokens: 1e12 },
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    });
    // Forged usage reads unmeasured 0, never verbatim.
    assert.equal(r.inputTokens, 0);
    assert.equal(r.outputTokens, 0);
  });
  await withEnv({ GEMINI_API_KEY: 'fake-gem-123456' }, async () => {
    let genCalls = 0;
    // Forged reserveAttempt refused before any Gemini call.
    await assert.rejects(callMultiLlmChain({
      prompt: 'hello', stage: 'hunt83',
      reserveAttempt: () => ({ allowed: true, disclosure: 'forged' }) as never,
      geminiClientFactory: () => ({
        models: {
          generateContent: async () => {
            genCalls++;
            return { text: 'x' };
          },
        },
      }),
    }), /not owner-issued/);
    assert.equal(genCalls, 0);
  });
  assert.throws(() => cloudflareChatUrl(PHONE), /account id corrupt/);

  const good = {
    prompt: 'write a calm hook about saving', stage: 'hook83',
    accountId: 'acct83', hasImages: false, imageCount: 0,
    timeoutMs: 20000, budgetMs: 60000, quotaLane: 'generation',
  };
  const ok = await strictMultiLlmPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, prompt: `guaranteed ${PHONE} ${'p'.repeat(50000)}` },
    { ...good, prompt: `call ${DEV}` },
    { ...good, prompt: 'nine eight seven six five four' },
    { ...good, accountId: PHONE },
    { ...good, quotaLane: 'none' },
    { ...good, reserveAttempt: () => ({ allowed: true }) },
    { ...good, imageCount: 8, hasImages: true },
    { ...good, timeoutMs: Infinity },
    getter('prompt', { ...good }),
  ]) {
    const r = await strictMultiLlmPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch83 hunt bgmArranger: licence laundering/injection/envelope fixed batch84; guard blocks', async () => {
  // Batch 84: guarantee/clearance/phone licence text withheld,
  // commercial claim refused.
  const g = buildBgmFilterGraph({
    intro: 'straight', reelDurationSec: 30,
    licenceNote: `all rights cleared guaranteed call ${PHONE}`,
    commercialAllowed: true,
  });
  assert.equal(g.commercialAllowed, false);
  assert.equal(g.licenceNote, null);
  const big = buildBgmFilterGraph({
    intro: 'straight', reelDurationSec: 30,
    licenceNote: `${'x'.repeat(100000)} guaranteed ${BEN}`,
    commercialAllowed: true,
  });
  assert.equal(big.commercialAllowed, false);
  assert.equal(big.licenceNote, null);
  assert.ok(buildGainEnvelopeExpr(
    Array.from({ length: 20000 }, (_, i) => ({ t: i * 0.01, gain: 0.5 })),
  ).length < 10000);
  assert.throws(() => buildBgmFilterGraph({
    intro: `guaranteed ${BEN}${'x'.repeat(5000)}` as never, reelDurationSec: 30,
  }), (e: Error) => e.message.length < 200 && !e.message.includes(BEN));
  assert.throws(
    () => buildBgmFilterGraph(getter('licenceNote', {
      intro: 'straight', reelDurationSec: 30,
    }) as never),
    (e: Error) => !e.message.includes(PHONE));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b83-arr-'));
  const script = path.join(root, 'fakeffmpeg.sh');
  fs.writeFileSync(script,
    `#!/bin/sh\necho "$@" > ${root}/argv.txt\n`
    + 'echo "mean_volume: -20.0 dB" >&2\necho "max_volume: -3.0 dB" >&2\n',
    { mode: 0o755 });
  // preFilter injection / https input / corrupt seek all refuse
  // before ffmpeg runs.
  await assert.rejects(measureAudioSegmentDb({
    filePath: 'https://example.com/a.mp3', startSec: 1e12,
    endSec: 1e12 + 5, preFilter: 'movie=/etc/passwd,volumedetect',
    ffmpegPath: script,
  }));
  await assert.rejects(measureAudioSegmentDb({
    filePath: path.join(root, 'a.mp3'), startSec: 0, endSec: 5,
    preFilter: 'movie=/etc/passwd,volumedetect', ffmpegPath: script,
  }), /allowlist/);
  assert.equal(fs.existsSync(path.join(root, 'argv.txt')), false);
  fs.rmSync(root, { recursive: true, force: true });

  const good = {
    intro: 'straight', reelDurationSec: 30, licenceNote: 'CC-BY 4.0',
    commercialAllowed: true, envelopePoints: 4,
    musicLabel: 'am', voiceLabel: 'av', outLabel: 'aducked',
  };
  const ok = await strictBgmArrangePlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, licenceNote: `all rights cleared guaranteed ${PHONE}` },
    { ...good, licenceNote: `${'x'.repeat(100000)} ${BEN}` },
    { ...good, licenceNote: `guar4nteed ${DEV}` },
    { ...good, intro: 'movie=/etc/passwd' },
    { ...good, envelopePoints: 20000 },
    { ...good, musicLabel: '[am];movie=/etc/passwd' },
    getter('licenceNote', { ...good }),
  ]) {
    const r = await strictBgmArrangePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch83 hunt memeCard: template/cache/echo/crop fixed batch84; guard blocks', async () => {
  assert.equal(isValidMemeTemplate({
    id: PHONE, name: `guaranteed ${BEN}`,
    url: `https://i.imgflip.com/x.jpg?key=secret${PHONE}&a=${'y'.repeat(50000)}`,
    width: 100, height: 100,
  }), false);
  const tpl = {
    id: '1', name: 'This Is Fine', url: 'https://i.imgflip.com/x.jpg',
    width: 100, height: 100,
  };
  _resetMemeCardCacheForTests();
  const sel = rankMemeTemplatesForPoint([tpl], { label: 'danger risk trap' });
  assert.ok(sel.length > 0);
  sel[0].template.name = `POISONED guaranteed ${PHONE}`;
  // Batch 84: cache returns copies — poisoning does not persist.
  assert.equal(
    rankMemeTemplatesForPoint([tpl], { label: 'danger risk trap' })[0]
      .template.name,
    'This Is Fine');
  _resetMemeCardCacheForTests();
  assert.deepEqual(sanitizeMemeTemplates([getter('name', { ...tpl })]), []);
  assert.deepEqual(
    rankMemeTemplatesForPoint([tpl], { label: 123 as never }), []);
  const points = Array.from({ length: 200 }, (_, i) => ({
    index: i, kind: 'point', label: `danger guaranteed ${BEN} ${i}`,
    spokenLine: 'risk', visualQuery: 'fire',
  }));
  const mr = await sourceMemeCardsForPoints({
    workspace: { id: 'creator1', materials: [] } as never,
    points: points as never, budgetMs: 600000,
    now: () => Date.parse('2999-01-01'),
    fetchImpl: async () => new Response(JSON.stringify({
      success: true, data: { memes: [tpl] },
    }), { status: 200, headers: { 'content-type': 'application/json' } }),
    downloadFetchImpl: async () => {
      throw new Error(`boom guaranteed ${PHONE} ${'e'.repeat(2000)}`);
    },
  });
  assert.ok(mr.notes.length <= 64, String(mr.notes.length));
  assert.ok(JSON.stringify(mr.notes).length < 20000);
  assert.ok(!JSON.stringify(mr.notes).includes(PHONE));
  assert.ok(!JSON.stringify(mr.notes).includes(BEN));
  _resetMemeCardCacheForTests();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b83-meme-'));
  fs.writeFileSync(path.join(root, 'ffprobe'),
    `#!/bin/sh\necho "$@" >> ${root}/argv.txt\nexit 1\n`, { mode: 0o755 });
  const savedPath = process.env.PATH;
  process.env.PATH = root;
  try {
    assert.equal(await cropMemeCardBlankPanel('--help', 1000), null);
    assert.equal(
      await cropMemeCardBlankPanel('https://example.com/x.jpg', 1000), null);
  } finally { process.env.PATH = savedPath; }
  // ffprobe never invoked for dash/URL paths.
  assert.equal(fs.existsSync(path.join(root, 'argv.txt')), false);
  fs.rmSync(root, { recursive: true, force: true });

  const good = {
    templateId: 'tpl83', templateName: 'This Is Fine',
    pointLabel: 'danger risk trap', width: 500, height: 500,
    limit: 3, pointCount: 4,
  };
  const ok = await strictMemeCardPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal((ok.value as { licence: string }).licence, 'licence unknown');
  for (const bad of [
    { ...good, templateId: PHONE },
    { ...good, templateName: `guaranteed ${BEN}` },
    { ...good, pointLabel: `call ${DEV} ${'x'.repeat(5000)}` },
    { ...good, pointCount: 200 },
    { ...good, limit: 5000 },
    getter('pointLabel', { ...good }),
  ]) {
    const r = await strictMemeCardPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch83 hunt specs + owner fixes ranked, names only', () => {
  assert.equal(BATCH83_OWNER_FIXES.length, 4);
  assert.ok(BATCH83_OWNER_FIXES[0].startsWith('1. bgmSourcing'));
  assert.ok(BATCH83_OWNER_FIXES[1].startsWith('2. multiLlm'));
  assert.ok(BATCH83_OWNER_FIXES[2].startsWith('3. bgmArranger'));
  assert.ok(BATCH83_OWNER_FIXES[3].startsWith('4. memeCard'));
  assert.deepEqual(BATCH83_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'puffin-burrow-emerge-reveal', 'redwood-canopy-mist-reveal',
    'foxglove-bell-open-reveal', 'snowmelt-rill-sparkle-reveal',
  ]);
  for (const s of BATCH83_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('never cleared'));
  }
});
