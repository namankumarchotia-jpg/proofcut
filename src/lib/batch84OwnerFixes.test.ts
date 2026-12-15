// Batch 84 owner fixes for the batch83 hunt (bgmSourcing,
// multiLlm, bgmArranger, memeCard). In-memory/temp-dir only,
// fake numbers/keys, fake fetch/factory/ffmpeg — no network,
// provider quota, real ledger/store or publish.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  assessTempoDetectability, bgmLicenceAgreement,
  downloadBgmCandidate, parseOpenverseAudioResults,
  pickReusableLicensedBgm, rankBgmCandidates,
  type BgmCandidate,
} from '../../server/bgmSourcing';
import {
  callMultiLlmChain, cloudflareChatUrl, providerHealth,
} from '../../server/multiLlm';
import { createQuotaBudget } from '../../server/quotaBudget';
import {
  buildBgmFilterGraph, buildGainEnvelopeExpr,
  measureAudioSegmentDb,
} from '../../server/bgmArranger';
import {
  _resetMemeCardCacheForTests, fetchImgflipMemes,
  isValidMemeTemplate, rankMemeTemplatesForPoint,
} from '../../server/memeCard';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০১';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
};
const cand = (extra: Partial<BgmCandidate> = {}): BgmCandidate => ({
  id: 'c1', title: 'calm piano', mediaUrl: 'https://example.com/a.wav',
  sourcePageUrl: 'https://example.com/track', creatorCredit: 'A Creator',
  provider: 'openverse', licence: 'CC-BY 4.0', licenceCode: 'by',
  durationSec: 60, genres: ['ambient'], tags: [], filetype: 'wav', ...extra,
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
  providerHealth.reset();
  try { await fn(); } finally {
    providerHealth.reset();
    for (const k of ENV_KEYS) {
      const v = saved.get(k);
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
};

test('batch84 bgmSourcing: legit agency/personal paths, agreement, tempo, reuse copy', async () => {
  assert.equal(bgmLicenceAgreement('CC-BY 4.0', 'by'), true);
  assert.equal(bgmLicenceAgreement('CC0 1.0 (Public Domain)', 'by-nc-nd'), false);
  assert.equal(bgmLicenceAgreement('CC-BY-NC 4.0', 'by-nc'), true);
  assert.equal(bgmLicenceAgreement('CC-BY 4.0', 'unknown-code'), false);

  const parsed = parseOpenverseAudioResults({
    results: [{
      id: 'abc-123', title: 'Calm Piano', url: 'https://example.com/a.mp3',
      license: 'by', license_version: '4.0', duration: 60000,
      creator: 'A Creator', foreign_landing_url: 'https://example.com/t',
      attribution: '"Calm Piano" by A Creator is licensed under CC BY 4.0.',
      genres: ['ambient'], tags: [{ name: 'calm' }],
    }],
  });
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].licence, 'CC-BY 4.0');
  assert.equal(rankBgmCandidates(parsed, { mode: 'agency' }).length, 1);
  // Personal keeps NC honestly; agency refuses it.
  const nc = cand({ licence: 'CC-BY-NC 4.0', licenceCode: 'by-nc' });
  assert.equal(rankBgmCandidates([nc], { mode: 'personal' }).length, 1);
  assert.equal(rankBgmCandidates([nc], { mode: 'agency' }).length, 0);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b84-src-'));
  const fetchFn = async () => new Response(
    new Uint8Array(wavBytes()) as BodyInit,
    { status: 200, headers: { 'content-type': 'audio/wav' } });
  const agency = await downloadBgmCandidate({
    creatorId: 'creator1', candidate: cand(), mode: 'agency',
    dataRoot: root, fetchFn,
  });
  assert.equal(agency.asset.commercialAllowed, true);
  assert.ok(agency.filePath.startsWith(path.join(root, 'creator1', 'audio')));
  const personal = await downloadBgmCandidate({
    creatorId: 'creator1', candidate: nc, mode: 'personal',
    dataRoot: root, fetchFn,
  });
  assert.equal(personal.asset.commercialAllowed, false);
  assert.equal(personal.asset.licence, 'CC-BY-NC 4.0');
  fs.rmSync(root, { recursive: true, force: true });

  const tempo = assessTempoDetectability({
    bpm: 120, bpmConfidence: 0.8, beatTimestampsSec: [0.5, 1, 1.5, 2],
  } as never);
  assert.equal(tempo.detectable, true);
  assert.equal(assessTempoDetectability({
    bpm: 120, bpmConfidence: 0.8, beatTimestampsSec: [2, 1, 0.5],
  } as never).detectable, false);

  const material = {
    id: 'mat-1', kind: 'licensed_music_track', licence: 'CC-BY 4.0',
    commercialAllowed: true, mediaUrl: '/api/creators/creator1/audio/x.mp3',
    title: 'calm piano', tags: ['calm'], moodTag: 'calm', bpm: 80,
    addedAt: new Date(Date.now() - 60_000).toISOString(),
  };
  const picked = pickReusableLicensedBgm([material as never], { mood: 'calm' });
  assert.equal(picked?.id, 'mat-1');
  picked!.title = 'mutated';
  assert.equal(material.title, 'calm piano', 'pick is a copy');
});

test('batch84 multiLlm: owner-issued quota, none rejected, text/usage bounds, fan-out rules', async () => {
  await withEnv({ GEMINI_API_KEY: 'fake-gem-123456' }, async () => {
    const budget = createQuotaBudget({ stateFile: null });
    const r = await callMultiLlmChain({
      prompt: 'hello', stage: 'b84',
      reserveAttempt: budget.reserveAttempt('generation'),
      geminiClientFactory: () => ({
        models: {
          generateContent: async () => ({
            text: 'gemini answer',
            usageMetadata: {
              promptTokenCount: 11, candidatesTokenCount: 7,
              thoughtsTokenCount: 3,
            },
          }),
        },
      }),
    });
    assert.equal(r.text, 'gemini answer');
    assert.equal(r.inputTokens, 11);
    assert.equal(r.outputTokens, 7);
    assert.equal(budget.snapshot().lanes.generation.spentToday, 1);
    // quotaLane 'none' is no longer an opt-out.
    await assert.rejects(callMultiLlmChain({
      prompt: 'hello', quotaLane: 'none' as never,
      geminiClientFactory: () => ({
        models: { generateContent: async () => ({ text: 'x' }) },
      }),
    }), /quotaLane unknown/);
    // Oversize Gemini text fails the seat, never returns verbatim.
    const budget2 = createQuotaBudget({ stateFile: null });
    await assert.rejects(callMultiLlmChain({
      prompt: 'hello', stage: 'b84',
      reserveAttempt: budget2.reserveAttempt('generation'),
      geminiClientFactory: () => ({
        models: {
          generateContent: async () => ({
            text: 'x'.repeat(5_000_000),
            usageMetadata: {
              promptTokenCount: NaN, candidatesTokenCount: Infinity,
            },
          }),
        },
      }),
    }));
  });
  // Sensitive prompt: Gemini answers, paid seat never sees it.
  await withEnv({
    GEMINI_API_KEY: 'fake-gem-123456', OPENAI_API_KEY: 'fake-oai-123456',
  }, async () => {
    let fetchCalls = 0;
    const budget = createQuotaBudget({ stateFile: null });
    const r = await callMultiLlmChain({
      prompt: `call ${PHONE} about the hook`, stage: 'b84',
      reserveAttempt: budget.reserveAttempt('generation'),
      fetchImpl: async () => {
        fetchCalls++;
        return new Response(JSON.stringify({
          choices: [{ message: { content: 'paid answer' } }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      },
      geminiClientFactory: () => ({
        models: { generateContent: async () => ({ text: 'gemini only' }) },
      }),
    });
    assert.equal(r.provider, 'gemini');
    assert.equal(fetchCalls, 0);
    assert.ok(r.attemptedChain.join(' ').includes('not fanned out'));
  });
  // Guarantee as a content word alone still fans out to free seats.
  await withEnv({ GROQ_API_KEY: 'fake-groq-123456' }, async () => {
    const r = await callMultiLlmChain({
      prompt: 'explain why guaranteed returns are a trap', stage: 'b84',
      fetchImpl: async () => new Response(JSON.stringify({
        choices: [{ message: { content: 'free answer' } }],
        usage: { prompt_tokens: 5, completion_tokens: 6 },
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    });
    assert.equal(r.provider, 'groq');
    assert.equal(r.inputTokens, 5);
  });
  assert.ok(cloudflareChatUrl('a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6')
    .includes('/accounts/a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6/'));
});

test('batch84 bgmArranger: legit licence survives, NC verbatim, allowlisted measure', async () => {
  const clean = buildBgmFilterGraph({
    intro: 'straight', reelDurationSec: 30,
    licenceNote: 'CC-BY 4.0', commercialAllowed: true,
  });
  assert.equal(clean.commercialAllowed, true);
  assert.equal(clean.licenceNote, 'CC-BY 4.0');
  const nc = buildBgmFilterGraph({
    intro: 'straight', reelDurationSec: 30,
    licenceNote: 'CC-BY-NC 4.0', commercialAllowed: true,
  });
  assert.equal(nc.commercialAllowed, false);
  assert.equal(nc.licenceNote, 'CC-BY-NC 4.0');
  const invented = buildBgmFilterGraph({
    intro: 'straight', reelDurationSec: 30,
    licenceNote: 'my own licence terms', commercialAllowed: true,
  });
  assert.equal(invented.commercialAllowed, false);
  noEcho(buildBgmFilterGraph({
    intro: 'straight', reelDurationSec: 30,
    licenceNote: `guaranteed ${BEN}`, commercialAllowed: true,
  }));
  assert.ok(buildGainEnvelopeExpr([
    { t: 0, gain: 0.2 }, { t: 2, gain: 0.8 },
  ]).includes('if(lt(t,'));

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b84-arr-'));
  const script = path.join(root, 'fakeffmpeg.sh');
  fs.writeFileSync(script,
    `#!/bin/sh\necho "$@" > ${root}/argv.txt\n`
    + 'echo "mean_volume: -20.0 dB" >&2\necho "max_volume: -3.0 dB" >&2\n',
    { mode: 0o755 });
  const measured = await measureAudioSegmentDb({
    filePath: path.join(root, 'a.mp3'), startSec: 0.2, endSec: 1.2,
    preFilter: 'highpass=f=4000', ffmpegPath: script,
  });
  assert.equal(measured.meanDb, -20);
  const argv = fs.readFileSync(path.join(root, 'argv.txt'), 'utf8');
  assert.ok(argv.includes('highpass=f=4000,volumedetect'), argv);
  assert.ok(argv.includes('-ss 0.2'), argv);
  fs.rmSync(root, { recursive: true, force: true });
});

test('batch84 memeCard: legit template, success:false + future cache rejected, limit cap', async () => {
  const tpl = {
    id: '181913649', name: 'Drake Hotline Bling',
    url: 'https://i.imgflip.com/30b1gx.jpg', width: 1200, height: 1200,
  };
  assert.equal(isValidMemeTemplate(tpl), true);
  assert.equal(isValidMemeTemplate({ ...tpl, url: 'https://i.imgflip.com/x.jpg?a=1' }), false);
  assert.ok(rankMemeTemplatesForPoint(
    Array.from({ length: 20 }, (_, i) => ({
      ...tpl, id: String(i + 1), name: `This Is Fine ${i}`,
      url: `https://i.imgflip.com/x${i}.jpg`,
    })),
    { label: 'danger risk trap' }, 50,
  ).length <= 8);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'b84-meme-'));
  const cacheFile = path.join(root, 'cache.json');
  const savedEnv = process.env.PROOFCUT_MEME_CACHE_FILE;
  process.env.PROOFCUT_MEME_CACHE_FILE = cacheFile;
  try {
    _resetMemeCardCacheForTests();
    // Future-dated disk cache is not trusted.
    fs.writeFileSync(cacheFile, JSON.stringify({
      cachedAt: Date.parse('2999-01-01'), memes: [tpl],
    }));
    const successFalse = async () => new Response(JSON.stringify({
      success: false, data: { memes: [tpl] },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
    assert.deepEqual(
      await fetchImgflipMemes(successFalse as typeof fetch, Date.now()), []);
    _resetMemeCardCacheForTests();
    fs.rmSync(cacheFile, { force: true });
    const ok = async () => new Response(JSON.stringify({
      success: true, data: { memes: [tpl] },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
    const memes = await fetchImgflipMemes(ok as typeof fetch, Date.now());
    assert.equal(memes.length, 1);
    memes[0].name = 'mutated';
    const again = await fetchImgflipMemes(ok as typeof fetch, Date.now());
    assert.equal(again[0].name, 'Drake Hotline Bling', 'cache copies only');
  } finally {
    _resetMemeCardCacheForTests();
    if (savedEnv === undefined) delete process.env.PROOFCUT_MEME_CACHE_FILE;
    else process.env.PROOFCUT_MEME_CACHE_FILE = savedEnv;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
