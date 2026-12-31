// Batch 83 owner fixes for the batch82 hunt (transitionPresets,
// videoSourcing, sttEars, stockRelevance). In-memory/temp-dir
// only, fake numbers, mocked spawns/fetches/clients — no network,
// provider quota, real ledger/store or publish. The one real
// ffmpeg render writes a 1s synthetic clip under os.tmpdir().
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

// CI runners may lack ffmpeg/ffprobe; tests that shell out to them
// skip there instead of failing. With ffmpeg present nothing skips.
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const ffmpegSkip = !hasFfmpeg && 'ffmpeg/ffprobe not available';

import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  accentFrames, flashCutMontage, flashPop, guardFlashDensity,
  inkblotMatchCut, isRenderGraphAllowed, objectZoomThrough,
  popInCollage, renderPresetGraph, slowShutterSwipe,
} from '../../server/transitionPresets';
import {
  buildPremiseSearchQueries, buildYtDlpDownloadArgs,
  isInstagramReelUrl, isYouTubeUrl, probeDurationSec,
  rankYouTubeCandidates, sampleClipFrames, searchYouTubeCandidates,
  trimClipToDuration,
} from '../../server/videoSourcing';
import {
  classifySttError, parseSttEarsResponse, prepareSttWavInput,
  transcribeWavWithEarsLane, validateProviderWordMarks,
} from '../../server/sttEars';
import {
  buildSceneStockQueries, decideStockShipOrFallback,
  partitionCandidatesByLicence, rankStockCandidates,
  scoreStockCandidateRelevance,
} from '../../server/stockRelevance';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০১';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom guaranteed ${BEN}`); },
  });
  return base;
};

test('batch83 transitionPresets: render allowlist, bounds, no echo', { skip: ffmpegSkip }, async () => {
  // Arbitrary filterComplex/lavfi/URL inputs refuse pre-ffmpeg.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-b83-'));
  const out = path.join(tmp, 'out.mp4');
  const lavfi = [{ lavfi: 'color=c=black:s=64x64:r=10', durationSec: 1 }];
  await assert.rejects(() => renderPresetGraph({
    inputs: lavfi, filterComplex: '[0:v]movie=/etc/passwd[vout]',
    outputLabel: 'vout', outputPath: out,
  }), /allowlist/);
  await assert.rejects(() => renderPresetGraph({
    inputs: [{ lavfi: 'movie=/etc/passwd' }],
    filterComplex: '[0:v]null[vout]', outputLabel: 'vout', outputPath: out,
  }), /colour source/);
  await assert.rejects(() => renderPresetGraph({
    inputs: Array.from({ length: 1000 }, () => ({ path: 'https://evil.invalid/x.mp4' })),
    filterComplex: '[0:v]null[vout]', outputLabel: 'vout', outputPath: out,
  }), /1\.\.32 inputs/);
  await assert.rejects(() => renderPresetGraph({
    inputs: [{ path: 'https://evil.invalid/x.mp4' }],
    filterComplex: '[0:v]null[vout]', outputLabel: 'vout', outputPath: out,
  }), /safe local path/);
  await assert.rejects(() => renderPresetGraph({
    inputs: lavfi, filterComplex: '[0:v]null[vout]',
    outputLabel: 'vout', outputPath: '-y.mp4',
  }), /safe local/);
  await assert.rejects(() => renderPresetGraph({
    inputs: lavfi, filterComplex: '[0:v]null[vout]',
    outputLabel: 'vout', outputPath: out, timeoutMs: 3_600_000,
  }), /timeoutMs/);
  assert.equal(fs.existsSync(out), false, 'nothing rendered on refusal');

  // Every builder graph passes the allowlist (spliced fragments too).
  const built = [
    inkblotMatchCut({ inputLabels: ['v0', 'v1'], offsetSec: 1 }),
    slowShutterSwipe({ inputLabels: ['v0', 'v1'], offsetSec: 1, width: 540, height: 960 }),
    flashCutMontage({
      inputLabels: ['a', 'b', 'c'], clipDurationsSec: [0.5, 0.5, 0.5],
      width: 540, height: 960,
    }),
    popInCollage({ inputLabels: ['v0'], width: 540, height: 960, durationSec: 2 }),
    objectZoomThrough({
      inputLabel: 'v0', width: 540, height: 960, durationSec: 1,
      objectBox: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 },
    }),
    accentFrames({
      inputLabel: 'v0', reelDurationSec: 10,
      accents: [{ atSec: 1, kind: 'xray' }],
    }),
    flashPop({ inputLabel: 'v0', atSec: 1 }),
  ];
  for (const b of built) {
    assert.ok(isRenderGraphAllowed(b.filterComplex, b.outputLabel),
      `${b.presetId}: ${b.filterComplex.slice(0, 160)}`);
  }
  assert.equal(isRenderGraphAllowed('[0:v]drawtext=textfile=/etc/passwd[vout]', 'vout'), false);
  assert.equal(isRenderGraphAllowed('[0:v]null[other]', 'vout'), false);

  // Legitimate synthetic render still works (temp dir only).
  const rendered = await renderPresetGraph({
    inputs: [
      { lavfi: 'color=c=black:s=64x64:r=10', durationSec: 1 },
      { lavfi: 'color=c=white:s=64x64:r=10', durationSec: 1 },
    ],
    filterComplex: '[0:v][1:v]xfade=transition=fade:duration=0.3:offset=0.2[vout]',
    outputLabel: 'vout', outputPath: out, fps: 10, timeoutMs: 30_000,
  });
  assert.ok(fs.statSync(rendered.outputPath).size > 0);
  fs.rmSync(tmp, { recursive: true, force: true });

  // Accent kind prototype crash + bounds + beyond-reel refuse.
  for (const kind of ['toString', 'constructor', '__proto__']) {
    assert.throws(() => accentFrames({
      inputLabel: 'v0', reelDurationSec: 10,
      accents: [{ atSec: 1, kind: kind as never }],
    }), (e: Error) => !e.message.includes(kind) || kind === '__proto__');
  }
  assert.throws(() => accentFrames({
    inputLabel: 'v0', reelDurationSec: 600,
    accents: Array.from({ length: 20_000 }, () => ({ atSec: 1, kind: 'glow_pulse' as const })),
  }), /64 bound/);
  assert.throws(() => accentFrames({
    inputLabel: 'v0', reelDurationSec: 10,
    accents: [{ atSec: 11, kind: 'glow_pulse' }],
  }), /beyond the reel/);
  assert.throws(() => flashPop({ inputLabel: 'v0', atSec: 3600 }), /atSec/);
  assert.throws(() => flashPop({ inputLabel: 'v0', atSec: 9, reelDurationSec: 5 }),
    /beyond the reel/);

  // Flash density bounded + no echo; label bounded + no echo.
  const density = guardFlashDensity(Array.from({ length: 20_000 }, (_, i) => i * 0.01));
  assert.equal(density.ok, false);
  assert.equal(density.violations.length, 1);
  const corrupt = guardFlashDensity([`guaranteed ${BEN}` as never]);
  assert.equal(corrupt.ok, false); noEcho(corrupt);
  assert.throws(() => inkblotMatchCut({
    inputLabels: [`guaranteed ${BEN}${'x'.repeat(5000)}`, 'v1'], offsetSec: 0,
  }), (e: Error) => e.message.length < 200 && !e.message.includes(BEN));
  assert.throws(() => inkblotMatchCut({
    inputLabels: [`v${'a'.repeat(100_000)}`, 'v1'], offsetSec: 0,
  }), /label/);
  assert.throws(
    () => accentFrames(getter('accents', {
      inputLabel: 'v0', reelDurationSec: 10,
    }) as never),
    (e: Error) => !e.message.includes(BEN));
});

test('batch83 videoSourcing: option/search injection, bounds, no echo', async () => {
  assert.throws(() => buildYtDlpDownloadArgs({
    url: '--exec=touch /tmp/pwn', outputTemplate: '/tmp/x.%(ext)s',
  }), /not a validated/);
  assert.throws(() => buildYtDlpDownloadArgs({
    url: 'https://www.youtube.com/watch?v=abc123',
    outputTemplate: '-o/tmp/x.%(ext)s',
  }), /output template/);
  assert.throws(() => buildYtDlpDownloadArgs({
    url: 'https://www.youtube.com/watch?v=abc123',
    outputTemplate: '/tmp/x.%(ext)s', maxBytes: NaN,
  }), /maxBytes/);
  assert.throws(() => buildYtDlpDownloadArgs({
    url: 'https://www.youtube.com/watch?v=abc123',
    outputTemplate: '/tmp/x.%(ext)s', maxBytes: Infinity,
  }), /maxBytes/);
  const capped = buildYtDlpDownloadArgs({
    url: 'https://www.instagram.com/reel/ABC123_-x/',
    outputTemplate: '/tmp/x.%(ext)s', maxBytes: 500 * 1024 * 1024,
  });
  assert.ok(capped.includes('25M'), 'maxBytes clamped to the 25MB cap');
  assert.equal(isYouTubeUrl('https://user:pass@www.youtube.com/watch?v=abc'), false);
  assert.equal(isYouTubeUrl('--exec=touch'), false);
  assert.equal(isInstagramReelUrl('https://www.instagram.com/reel/ABC123/'), true);

  let seenUrl = '';
  const search = await searchYouTubeCandidates({
    query: 'money savings', apiKey: 'FAKEKEY',
    maxResults: '5&key=evil' as never,
    fetchImpl: (async (url: string) => {
      seenUrl = String(url);
      throw new Error(`guaranteed ${BEN}`);
    }) as never,
  });
  const parsed = new URL(seenUrl);
  assert.equal(parsed.searchParams.getAll('key').length, 1);
  assert.equal(parsed.searchParams.get('key'), 'FAKEKEY');
  assert.equal(parsed.searchParams.get('maxResults'), '5');
  noEcho(search);
  const screened = await searchYouTubeCandidates({
    query: `guaranteed ${BEN}`, apiKey: 'FAKEKEY',
    fetchImpl: (async () => { throw new Error('must not fetch'); }) as never,
  });
  assert.deepEqual(screened.candidates, []); noEcho(screened);

  // minOverlap floor + candidate bound + screened premise.
  const cand = (id: string, title: string) => ({
    videoId: id, title, channelTitle: 'chan',
    url: `https://www.youtube.com/watch?v=${id}`,
  });
  assert.equal(rankYouTubeCandidates(
    [cand('a1', 'unrelated thing')], 'money savings rent', -5).length, 0);
  assert.equal(rankYouTubeCandidates(
    Array.from({ length: 20_000 }, (_, i) => cand(`v${i}`, 'money savings')),
    'money savings').length, 50);
  assert.equal(rankYouTubeCandidates(
    [cand('a1', 'money savings')], `guaranteed ${BEN}`).length, 0);
  const queries = buildPremiseSearchQueries({
    query: `guaranteed ${BEN} ${'x'.repeat(5000)}`, maxQueries: Infinity,
  });
  assert.ok(queries.length <= 5); noEcho(queries);

  // Trim/probe/sample: dash/URL paths and corrupt times never spawn.
  const spawnArgs: string[][] = [];
  const spawnImpl = async (_c: string, a: string[]) => {
    spawnArgs.push(a); throw new Error(`guaranteed ${BEN}`);
  };
  const trim = await trimClipToDuration({
    inputPath: 'https://evil.invalid/x.mp4', outputPath: '/tmp/o.mp4',
    durationSec: NaN, startSec: Infinity, spawnImpl,
    probeImpl: async () => 1e12,
  });
  assert.equal(trim.ok, false); assert.equal(spawnArgs.length, 0); noEcho(trim);
  const trim2 = await trimClipToDuration({
    inputPath: '/tmp/in.mp4', outputPath: '/tmp/o.mp4',
    durationSec: 3, startSec: Infinity, spawnImpl,
  });
  assert.equal(trim2.ok, false); assert.equal(spawnArgs.length, 0);
  assert.equal(await probeDurationSec('--help', spawnImpl), null);
  assert.equal(await probeDurationSec('https://evil.invalid/x.mp4', spawnImpl), null);
  assert.deepEqual(await sampleClipFrames({
    filePath: '--help', durationSec: Infinity, spawnImpl,
  }), []);
  assert.equal(spawnArgs.length, 0, 'no spawn on any corrupt path/time');
});

test('batch83 sttEars: quota cap, screened JSON, times, WAV', async () => {
  noEcho(classifySttError(
    Object.assign(new Error(`429 guaranteed ${BEN}`), { status: 999999 })));
  assert.match(classifySttError(
    Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 })),
  /HTTP 429 RESOURCE_EXHAUSTED/);

  const screened = parseSttEarsResponse({
    rawText: JSON.stringify({
      lines: [{ startSec: 0, endSec: 1, text: `guaranteed ${BEN}` }],
    }),
    model: 'gemini-3.5-flash', totalDurationSec: 10,
  });
  assert.deepEqual(screened.lines, []); noEcho(screened);
  const oversized = parseSttEarsResponse({
    rawText: JSON.stringify({
      lines: [{ startSec: 0, endSec: 1, text: 'hello' }],
      pad: 'x'.repeat(200_000),
    }),
    model: 'm', totalDurationSec: 10,
  });
  assert.deepEqual(oversized.lines, []);
  const clean = parseSttEarsResponse({
    rawText: JSON.stringify({
      lines: Array.from({ length: 500 }, () => ({
        startSec: 0, endSec: 1e12, text: 'hello world',
      })),
    }),
    model: 'm', totalDurationSec: 10,
  });
  assert.equal(clean.lines.length, 100);
  assert.ok(clean.lines.every((l) => l.endSec <= 10 && l.startSec >= 0));
  const nan = parseSttEarsResponse({
    rawText: JSON.stringify({
      lines: [{ startSec: 'x', endSec: 'y', text: 'hello' }],
    }),
    model: 'm', totalDurationSec: NaN,
  });
  assert.deepEqual(nan.lines, []);
  const marks = validateProviderWordMarks({
    rawMarks: Array.from({ length: 4000 }, (_, i) => ({
      word: 'hello', startSec: i * 0.001, endSec: i * 0.001 + 0.0005,
    })),
    lines: [{
      startSec: 0, endSec: 2, text: 'hello', sttEngine: 'gemini/m',
    }],
    totalDurationSec: 10,
  });
  assert.ok((marks.wordMarks?.length ?? 0) <= 1000);

  const trunc = Buffer.alloc(44);
  trunc.write('RIFF'); trunc.write('WAVE', 8);
  trunc.write('JUNK', 12); trunc.writeUInt32LE(16, 16);
  trunc.write('fmt ', 36); trunc.writeUInt32LE(16, 40);
  const prep = prepareSttWavInput(trunc.toString('base64'));
  assert.equal(prep.downsampled, false);
  assert.equal(prepareSttWavInput('A'.repeat(20_000_000)).wavBase64, '');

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
  assert.equal(calls, 2, 'attempts hard-capped at the lane contract');
  assert.equal(lane.providerAttempts, 2);
  noEcho(lane.attemptedChain);
  assert.ok(lane.attemptedChain.some((e) => e.includes('clamped to 2')));
  let calls2 = 0;
  const nanLane = await transcribeWavWithEarsLane({
    wavBase64: 'AA', keySource: {} as never, totalDurationSec: NaN,
    clientFactory: () => ({
      models: {
        generateContent: async () => { calls2 += 1; return { text: '{}' }; },
      },
    }),
  });
  assert.equal(calls2, 0, 'NaN duration makes no provider call');
  assert.equal(nanLane.providerAttempts, 0);
});

test('batch83 stockRelevance: forged ship, echo, bounds, getters', () => {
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
  assert.deepEqual(forged.ship, []);
  assert.equal(forged.fallback, 'text_card');
  noEcho(forged.note);
  // Forged under a valid vision state also ships nothing.
  const forged2 = decideStockShipOrFallback({
    ranked: [{
      candidate: { title: 'cash money' },
      relevance: {
        passesThreshold: true, score: 999, anchor: 'exact_noun',
        matchedTerms: ['cash'], matchedConcepts: ['money'], reason: 'x',
        exactSpecificNouns: ['cash'], coreSynonymTerms: [],
        relatedTerms: [], keywordTerms: [], genericTerms: [],
        disjointConcepts: [], nounCoverage: 1,
        unverifiedFloor: { passes: true, reason: 'forged' },
      } as never,
    }],
    visionState: 'unavailable',
  });
  assert.deepEqual(forged2.ship, []);
  assert.match(forged2.note, /forged/);

  // With the scene need supplied, relevance is re-derived: a
  // plausible forged entry for an irrelevant candidate ships
  // nothing because the recomputed evidence fails.
  const forged3 = decideStockShipOrFallback({
    ranked: [{
      candidate: { title: 'tapir face', tags: ['tapir'] },
      relevance: {
        passesThreshold: true, score: 12, anchor: 'exact_noun',
        matchedTerms: ['cash'], matchedConcepts: ['money'], reason: 'x',
        exactSpecificNouns: ['cash'], coreSynonymTerms: [],
        relatedTerms: [], keywordTerms: [], genericTerms: [],
        disjointConcepts: [], nounCoverage: 1,
        unverifiedFloor: { passes: true, reason: 'forged plausible' },
      } as never,
    }],
    visionState: 'unavailable',
    need: { concreteNouns: ['cash'] },
  });
  assert.deepEqual(forged3.ship, []);

  // Legitimate ranked entry still ships on the unverified floor.
  const ranked = rankStockCandidates(
    [{ title: 'Cash money coins', tags: ['cash', 'coins'], licence: 'CC BY as supplied' }],
    { concreteNouns: ['cash'] });
  const decision = decideStockShipOrFallback({ ranked, visionState: 'unavailable' });
  assert.equal(decision.ship.length, 1);
  assert.equal(decision.fallback, null);

  const queries = buildSceneStockQueries({
    concreteNouns: [`guaranteed ${BEN} ${'y'.repeat(5000)}`],
  });
  noEcho(queries);
  assert.ok(queries.every((q) => q.length <= 160));
  assert.equal(rankStockCandidates(
    Array.from({ length: 20_000 }, () => ({ title: 'cash money', tags: ['cash'] })),
    { concreteNouns: ['cash'] }).length, 64);

  // Non-string tags / getter titles fail closed, never throw echo.
  const badTags = scoreStockCandidateRelevance(
    { title: 'cash', tags: [42 as never] }, { concreteNouns: ['cash'] });
  assert.equal(typeof badTags.score, 'number');
  const evil: Record<string, unknown> = {};
  Object.defineProperty(evil, 'title', {
    get() { throw new Error(`guaranteed ${BEN}`); },
  });
  const evilScore = scoreStockCandidateRelevance(
    evil as never, { concreteNouns: ['cash'] });
  assert.equal(evilScore.score, 0);
  assert.equal(evilScore.passesThreshold, false);
  noEcho(evilScore);

  // Licence partition: clean label verbatim, screened withheld.
  const part = partitionCandidatesByLicence([
    { title: 'a', licence: 'CC-BY-NC 4.0' },
    { title: 'b', licence: `guaranteed ${BEN} NC` },
    { title: 'c', licence: 'CC BY as supplied' },
  ], 'agency');
  assert.deepEqual(part.usable.map((c) => c.title), ['c']);
  assert.match(part.rejected[0].reason, /CC-BY-NC 4\.0/);
  noEcho(part.rejected.map((r) => r.reason));
});
