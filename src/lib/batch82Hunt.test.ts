// Batch 82 hunt — strict guards fail-closed. Batch 83 flip: the
// defect-evidence pins below now assert the FIXED owner
// behaviour (source fixes in transitionPresets/videoSourcing/
// sttEars/stockRelevance); guards stay as defence-in-depth.
// In-memory/temp only, fake numbers; renderPresetGraph is NOT
// executed here; no provider/network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH82_HUNT_QUALITY_SPECS, BATCH82_OWNER_FIXES,
  strictStockRelevance, strictSttEarsParse,
  strictTransitionAccent, strictVideoSourcingPlan,
} from './batch82HuntOptions';
import {
  accentFrames, guardFlashDensity, inkblotMatchCut,
} from '../../server/transitionPresets';
import {
  buildPremiseSearchQueries, buildYtDlpDownloadArgs,
  rankYouTubeCandidates, searchYouTubeCandidates,
  trimClipToDuration,
} from '../../server/videoSourcing';
import {
  classifySttError, parseSttEarsResponse, prepareSttWavInput,
  transcribeWavWithEarsLane,
} from '../../server/sttEars';
import {
  buildSceneStockQueries, decideStockShipOrFallback,
  rankStockCandidates, scoreStockCandidateRelevance,
} from '../../server/stockRelevance';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০১';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};

test('batch82 hunt transitionPresets: kind crash, unbounded, echo; guard blocks', async () => {
  // Batch 83 fixed: own-enum kind refuses (no crash), accents and
  // flash times bounded, corrupt text never echoed.
  assert.throws(() => accentFrames({
    inputLabel: 'v0', reelDurationSec: 10,
    accents: [{ atSec: 1, kind: 'toString' as never }],
  }), /accent kind is corrupt/);
  assert.throws(() => accentFrames({
    inputLabel: 'v0', reelDurationSec: 600,
    accents: Array.from({ length: 5000 }, (_, i) => ({
      atSec: (i % 350) + 0.5, kind: 'glow_pulse' as const,
    })),
  }), /64 bound/);
  const density = guardFlashDensity(
    Array.from({ length: 5000 }, (_, i) => i * 0.01));
  assert.equal(density.ok, false);
  assert.equal(density.violations.length, 1);
  assert.ok(!guardFlashDensity([`guaranteed ${BEN}` as never])
    .violations[0].includes(BEN));
  assert.throws(() => inkblotMatchCut({
    inputLabels: [`guaranteed ${BEN}${'x'.repeat(5000)}`, 'v1'],
    offsetSec: 0,
  }), (e: Error) => e.message.length < 200 && !e.message.includes(BEN));
  assert.throws(() => inkblotMatchCut({
    inputLabels: [`v${'a'.repeat(100000)}`, 'v1'], offsetSec: 0,
  }), /label/);

  const good = {
    inputLabel: 'v0', reelDurationSec: 30, accentCount: 2,
    accentAtSec: 1, accentKind: 'glow_pulse', flashCount: 3,
    flashIntervalSec: 0.5,
  };
  const ok = await strictTransitionAccent(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, accentKind: 'toString' },
    { ...good, accentKind: 'constructor' },
    { ...good, accentCount: 20000 },
    { ...good, flashCount: 20000 },
    { ...good, flashIntervalSec: 0.01 },
    { ...good, accentAtSec: 3600 },
    { ...good, inputLabel: `guaranteed ${BEN}` },
    getter('accentKind', { ...good }),
    null, 42, 'junk',
  ]) {
    const r = await strictTransitionAccent(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch82 hunt videoSourcing: option/search injection, echo; guard blocks', async () => {
  // Batch 83 fixed: option injection and corrupt maxBytes refuse.
  assert.throws(() => buildYtDlpDownloadArgs({
    url: '--exec=touch /tmp/pwn', outputTemplate: '-o/tmp/x.%(ext)s',
    maxBytes: NaN,
  }), /not a validated/);
  assert.throws(() => buildYtDlpDownloadArgs({
    url: 'https://www.youtube.com/watch?v=abc',
    outputTemplate: '/tmp/x.%(ext)s', maxBytes: Infinity,
  }), /maxBytes/);
  let seenUrl = '';
  const search = await searchYouTubeCandidates({
    query: 'money', apiKey: 'FAKEKEY',
    maxResults: '5&key=evil' as never,
    fetchImpl: (async (url: string) => {
      seenUrl = String(url);
      throw new Error(`guaranteed ${BEN}`);
    }) as never,
  });
  assert.ok(!seenUrl.includes('key=evil'));
  assert.equal(new URL(seenUrl).searchParams.getAll('key').length, 1);
  assert.ok(!search.note?.includes(BEN));
  assert.equal(rankYouTubeCandidates([{
    videoId: 'a', title: 'unrelated thing', channelTitle: 'chan',
    url: 'https://www.youtube.com/watch?v=a',
  }], 'money savings rent', -5).length, 0);
  assert.equal(rankYouTubeCandidates(
    Array.from({ length: 20000 }, (_, i) => ({
      videoId: `v${i}`, title: 'money savings',
      channelTitle: 'c', url: `https://www.youtube.com/watch?v=v${i}`,
    })), 'money savings').length, 50);
  const queries = buildPremiseSearchQueries({
    query: `guaranteed ${BEN} ${'x'.repeat(5000)}`,
    maxQueries: Infinity,
  });
  assert.ok(queries.length <= 5);
  assert.ok(queries.every((q) => !q.includes(BEN) && q.length <= 240));
  const spawnArgs: string[][] = [];
  const trim = await trimClipToDuration({
    inputPath: 'https://evil.invalid/x.mp4', outputPath: '/tmp/o.mp4',
    durationSec: NaN, startSec: Infinity,
    spawnImpl: async (_c: string, a: string[]) => {
      spawnArgs.push(a); throw new Error(`guaranteed ${BEN}`);
    },
    probeImpl: async () => 1e12,
  });
  assert.equal(spawnArgs.length, 0, 'corrupt trim never spawns');
  assert.equal(trim.ok, false);
  assert.ok(!trim.note.includes(BEN));

  const good = {
    query: 'cash savings', premiseText: 'money savings rent',
    title: 'money savings explained', channelTitle: 'finance desk',
    videoId: 'abc123XYZ_-', maxResults: 5, minOverlap: 2,
    maxBytes: 10 * 1024 * 1024,
  };
  const ok = await strictVideoSourcingPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, videoId: '--exec=touch' },
    { ...good, maxResults: '5&key=evil' },
    { ...good, maxResults: 10000 },
    { ...good, minOverlap: -5 },
    { ...good, maxBytes: NaN },
    { ...good, maxBytes: Infinity },
    { ...good, query: `guaranteed ${BEN}` },
    { ...good, title: 'x'.repeat(5000) },
    getter('query', { ...good }),
    null, [],
  ]) {
    const r = await strictVideoSourcingPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch82 hunt sttEars: quota attempts, JSON echo, NaN times; guard blocks', async () => {
  // Batch 83 fixed: screened text withheld, JSON fails closed,
  // times clamped/bounded, attempts hard-capped at 2.
  assert.ok(!classifySttError(
    Object.assign(new Error(`429 guaranteed ${BEN}`), { status: 999999 }),
  ).includes(BEN));
  const screened = parseSttEarsResponse({
    rawText: JSON.stringify({
      lines: [{ startSec: 0, endSec: 1, text: `guaranteed ${BEN}` }],
    }),
    model: 'gemini-3.5-flash', totalDurationSec: 10,
  });
  assert.deepEqual(screened.lines, []);
  const clean = parseSttEarsResponse({
    rawText: JSON.stringify({
      lines: Array.from({ length: 500 }, () => ({
        startSec: 0, endSec: 1e12, text: 'hello world',
      })),
    }),
    model: 'm', totalDurationSec: 10,
  });
  assert.equal(clean.lines.length, 100);
  assert.equal(clean.lines[0].endSec, 10);
  const nan = parseSttEarsResponse({
    rawText: JSON.stringify({
      lines: [{ startSec: 'x', endSec: 'y', text: 'hello' }],
    }),
    model: 'm', totalDurationSec: NaN,
  });
  assert.deepEqual(nan.lines, []);
  const trunc = Buffer.alloc(44);
  trunc.write('RIFF'); trunc.write('WAVE', 8);
  trunc.write('JUNK', 12); trunc.writeUInt32LE(16, 16);
  trunc.write('fmt ', 36); trunc.writeUInt32LE(16, 40);
  assert.equal(prepareSttWavInput(trunc.toString('base64')).downsampled, false);
  let calls = 0;
  const lane = await transcribeWavWithEarsLane({
    wavBase64: 'AA', keySource: {} as never, totalDurationSec: 10,
    maxAttempts: 50, retryBackoffMs: 0, sleep: async () => {},
    models: Array.from({ length: 50 }, (_, i) => `model-${i}`),
    clientFactory: () => ({
      models: {
        generateContent: async () => {
          calls += 1; throw new Error(`500 guaranteed ${BEN}`);
        },
      },
    }),
  });
  assert.equal(calls, 2);
  assert.equal(lane.providerAttempts, 2);
  assert.ok(!lane.attemptedChain.join(' ').includes(BEN));

  const good = {
    transcriptLine: 'hello world again', deliveryNotes: 'calm pace',
    model: 'gemini-3.5-flash', totalDurationSec: 10, lineCount: 2,
    lineEndSec: 2, maxAttempts: 2, wavBase64: 'AA==',
  };
  const ok = await strictSttEarsParse(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, maxAttempts: 50 },
    { ...good, model: `guaranteed ${BEN}` },
    { ...good, totalDurationSec: NaN },
    { ...good, lineCount: 500 },
    { ...good, lineEndSec: 1e12 },
    { ...good, transcriptLine: `guaranteed ${BEN}` },
    { ...good, wavBase64: 'A'.repeat(200000) },
    getter('model', { ...good }),
    null, 'junk',
  ]) {
    const r = await strictSttEarsParse(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch82 hunt stockRelevance: forged ship, echo, unbounded; guard blocks', async () => {
  // Batch 83 fixed: forged ranked entry ships nothing under any
  // vision state, queries bounded/screened, rank capped, getters
  // fail closed at zero instead of throwing echo.
  const forged = decideStockShipOrFallback({
    ranked: [{
      candidate: { title: `guaranteed ${BEN}${'x'.repeat(5000)}` },
      relevance: {
        passesThreshold: true, score: 999, anchor: 'exact_noun',
        unverifiedFloor: { passes: true, reason: 'forged' },
      } as never,
    }],
    visionState: 'bogus' as never,
  });
  assert.equal(forged.ship.length, 0);
  assert.ok(!forged.note.includes(BEN) && forged.note.length < 500);
  const queries = buildSceneStockQueries({
    concreteNouns: [`guaranteed ${BEN} ${'y'.repeat(5000)}`],
  });
  assert.ok(queries.every((q) => !q.includes(BEN) && q.length <= 160));
  assert.equal(rankStockCandidates(
    Array.from({ length: 5000 }, () => ({
      title: 'cash money', tags: ['cash'],
    })), { concreteNouns: ['cash'] }).length, 64);
  assert.equal(typeof scoreStockCandidateRelevance(
    { title: 'cash', tags: [42 as never] }, { concreteNouns: ['cash'] }).score,
  'number');
  const evil: Record<string, unknown> = {};
  Object.defineProperty(evil, 'title', {
    get() { throw new Error(`guaranteed ${BEN}`); },
  });
  const evilScore = scoreStockCandidateRelevance(
    evil as never, { concreteNouns: ['cash'] });
  assert.equal(evilScore.score, 0);
  assert.ok(!evilScore.reason.includes(BEN));

  const good = {
    title: 'cash money coins', tag: 'cash', noun: 'cash',
    licence: 'CC BY as supplied', mode: 'agency',
    visionState: 'unavailable', candidateCount: 3,
  };
  const ok = await strictStockRelevance(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, visionState: 'bogus' },
    { ...good, mode: 'bogus' },
    { ...good, candidateCount: 20000 },
    { ...good, title: `guaranteed ${BEN}${'x'.repeat(5000)}` },
    { ...good, noun: `guaranteed ${BEN}` },
    { ...good, licence: 'x'.repeat(5000) },
    getter('title', { ...good }),
    null, 7,
  ]) {
    const r = await strictStockRelevance(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch82 hunt owner fixes ranked + batch83 options names only', () => {
  assert.equal(BATCH82_OWNER_FIXES.length, 4);
  assert.ok(BATCH82_OWNER_FIXES[0].startsWith('1. transitionPresets'));
  assert.ok(BATCH82_OWNER_FIXES[1].startsWith('2. videoSourcing'));
  assert.ok(BATCH82_OWNER_FIXES[2].startsWith('3. sttEars'));
  assert.ok(BATCH82_OWNER_FIXES[3].startsWith('4. stockRelevance'));
  assert.deepEqual(BATCH82_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'seagrass-meadow-sway-reveal', 'waterfall-mist-rise-reveal',
    'moss-cushion-glow-reveal', 'anemone-tentacle-wave-reveal',
  ]);
  for (const s of BATCH82_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('never cleared'));
  }
});
