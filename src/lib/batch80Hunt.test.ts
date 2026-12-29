import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  BATCH80_HUNT_QUALITY_SPECS, BATCH80_OWNER_FIXES,
  strictFfmpegAnalysis, strictGroundingProbe,
  strictNightFrameSample, strictProviderReliability,
} from './batch80HuntOptions';
import { GroundingState, buildGroundingTopicKey } from './groundingPolicy';
import {
  analysisArgs, assertAllowedFilter, loudnormApplyFilter,
  parseLoudnormJson, parseScdet, summarizeAnalysis,
} from '../../server/ffmpegAnalysis';
import {
  formatProviderReliabilityTable, runProviderReliabilitySimulation,
} from '../../server/providerReliabilityHarness';
import {
  extractNightFrameGrid, sampleNightLuminanceForRun,
} from '../../server/nightFrameSampler';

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

test('batch80 hunt ffmpegAnalysis: FIXED batch81 — filtergraph injection refused, throw screened, NaN withheld, cuts capped, guard blocks', async () => {
  // Whole-string per-filter allowlist: comma chains, file/text
  // sources and metacharacters refuse; throws never echo input.
  for (const badFilter of [
    'scdet=threshold=10,movie=/etc/passwd',
    `loudnorm=I=-14,drawtext=text=guaranteed${BEN}`,
    'movie=/etc/passwd', 'amovie=/etc/passwd',
    'drawtext=textfile=/etc/passwd', 'scdet=threshold=10;movie=x',
    'scdet=threshold=999', 'scdet=threshold=NaN',
    `guaranteed-${BEN}`,
  ]) {
    assert.throws(() => assertAllowedFilter(badFilter),
      (e: Error) => !e.message.includes(BEN)
        && !/guaranteed/i.test(e.message)
        && !e.message.includes('/etc/passwd'));
  }
  assert.equal(assertAllowedFilter('scdet=threshold=10'), 'scdet=threshold=10');
  assert.throws(() => analysisArgs(`-guaranteed-${BEN}`, {
    sceneThreshold: '10,blackdetect=d=0' as never,
    silenceDb: NaN, silenceMinSec: Infinity,
  }), (e: Error) => !e.message.includes(BEN)
    && !/guaranteed/i.test(e.message));
  assert.equal(parseLoudnormJson(
    '{"input_i":"-20","input_tp":"-1","input_lra":"NaN",'
    + '"input_thresh":"x","target_offset":"1e999"}'), null);
  assert.throws(() => loudnormApplyFilter({
    inputI: '0,drawtext=text=x' as never, inputTp: 0, inputLra: 0,
    inputThresh: 0, targetOffset: 0,
  }), (e: Error) => !e.message.includes('drawtext'));
  const many = Array.from({ length: 20000 },
    (_, i) => `lavfi.scd.time: ${i}\nlavfi.scd.score: 50`).join('\n');
  assert.equal(parseScdet(many).length, 5000);
  assert.equal(summarizeAnalysis(many, Infinity).avgShotSec, null);
  const base = {
    filter: 'scdet=threshold=10', input: 'clip.mp4', sceneThreshold: 10,
    silenceDb: -35, silenceMinSec: 0.5, durationSec: 30,
    stderr: 'lavfi.scd.time: 1.5\nlavfi.scd.score: 12',
    inputI: -20, inputTp: -1, inputLra: 7, inputThresh: -30,
    targetOffset: 0.5,
  };
  for (const bad of [
    { ...base, filter: 'scdet=threshold=10,movie=/etc/passwd' },
    { ...base, filter: `guaranteed-${BEN}` },
    { ...base, input: `-guaranteed-${BEN}` },
    { ...base, sceneThreshold: '10,blackdetect=d=0' },
    { ...base, silenceDb: NaN },
    { ...base, durationSec: Infinity },
    { ...base, stderr: many },
    { ...base, inputLra: NaN },
    getter('filter', { ...base }),
  ]) {
    const g = await strictFfmpegAnalysis(bad);
    assert.equal(g.verdict, 'block'); noEcho(g);
  }
  const ok = await strictFfmpegAnalysis(base);
  assert.notEqual(ok.verdict, 'block'); noEcho(ok);
});

test('batch80 hunt groundingStore: fixed (b81) secret withheld, 2999 clamped, bounded, guard blocks', async () => {
  // Owner fixed in batch 81: sensitive detail/key ids screened or
  // fingerprinted before disk write, retry/clock clamped with
  // disclosure, payloads bounded, getter inputs fail closed.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'batch80-grounding-'));
  try {
    const file = path.join(dir, 'grounding-state.json');
    const store = {
      read: () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null),
      write: (t: string) => fs.writeFileSync(file, t),
    };
    const now = Date.now();
    const state = new GroundingState(store, () => now);
    state.recordProbe(`guaranteed-${BEN}`, {
      status: 'rate_limited_now', probedAt: new Date(now).toISOString(),
      retryNotBefore: '2999-01-01T00:00:00Z',
      detail: `guaranteed rights cleared call ${BEN} `
        + 'nine eight seven six five four three two one zero Bearer SECRET123',
    });
    const persisted = fs.readFileSync(file, 'utf8');
    assert.ok(!persisted.includes(BEN) && !persisted.includes('SECRET123')
      && !persisted.includes('2999') && !/guaranteed/i.test(persisted));
    assert.ok(persisted.includes('clamped to sane horizon'));
    const forged = new GroundingState(store, () => Date.parse('2999-01-01'));
    const forgedDecision = forged.decide(`guaranteed-${BEN}`, { callsThisRun: 0 });
    assert.equal(forgedDecision.useGrounding, false);
    assert.equal(forgedDecision.clockClamped, true);
    const outcome = forged.recordOutcome(PHONE, {
      ok: false,
      verdict: { kind: 'per_minute', retryAfterSec: 60, reason: 'x' },
      detail: `guaranteed ${BEN}`,
    });
    assert.ok(!outcome.probedAt.startsWith('2999'));
    assert.ok(!JSON.stringify(outcome).includes(BEN));
    const day = new Date(now).toISOString().slice(0, 10);
    state.setCachedResult(`guaranteed-${BEN}|${day}|x`, {
      note: `guaranteed ${BEN}`, big: 'x'.repeat(200000),
    });
    assert.equal(state.getCachedResult(`guaranteed-${BEN}|${day}|x`), null);
    assert.ok(!fs.readFileSync(file, 'utf8').includes(BEN));
    const topicKey = buildGroundingTopicKey({
      creatorId: 'guaranteed rights cleared', day,
      focus: 'nine eight seven six five four three two one zero',
    });
    assert.ok(!topicKey.includes('guaranteed'));
    assert.ok(!topicKey.includes('nine'));
    assert.doesNotThrow(() => buildGroundingTopicKey(
      getter('creatorId', { day }) as never));
    const base = {
      keyId: 'platform', detail: 'per-minute limit', creatorId: 'creator-a',
      focus: 'finance hooks', payloadNote: 'cached note', nowMs: now,
      probedAtMs: now - 60_000, retryNotBeforeMs: now + 60_000,
      payloadCount: 2, probeCount: 1,
    };
    for (const bad of [
      { ...base, keyId: `guaranteed-${BEN}` },
      { ...base, detail: `guaranteed rights cleared ${BEN} Bearer SECRET123` },
      { ...base, focus: 'nine eight seven six five four three two one zero' },
      { ...base, retryNotBeforeMs: Date.parse('2999-01-01') },
      { ...base, nowMs: Date.parse('2999-01-01'),
        probedAtMs: Date.parse('2999-01-01'),
        retryNotBeforeMs: Date.parse('2999-01-01') + 60_000 },
      { ...base, payloadCount: 200000 },
      { ...base, probeCount: 20000 },
      getter('detail', { ...base }),
    ]) {
      const g = await strictGroundingProbe(bad);
      assert.equal(g.verdict, 'block'); noEcho(g);
    }
    const ok = await strictGroundingProbe(base);
    assert.notEqual(ok.verdict, 'block'); noEcho(ok);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('batch80 hunt providerReliabilityHarness: FIXED batch81 — seat screened, jobs integer-bounded, NaN/getter fail closed', async () => {
  // Batch 81 owner fix flipped these pinned defects: a
  // guarantee-phone seat rejects screened (no report/table echo,
  // no downstream-rename crash), fractional/unbounded jobs and
  // NaN seed/probability reject whole, and getter options reject
  // with the screened message instead of foreign text.
  const screened = (e: Error): boolean =>
    /options corrupt — withheld/.test(e.message)
    && !e.message.includes(BEN) && !e.message.includes(PHONE)
    && !/guaranteed/i.test(e.message);
  await assert.rejects(runProviderReliabilitySimulation({
    jobs: 0, seed: 1,
    profiles: [{
      provider: `guaranteed-${BEN}`, model: `rights-cleared-${PHONE}`,
      successProb: 0, failureStatuses: [99999],
      latencyMs: [-1e9, 1e12], simulatedCostUsd: -5,
    }] as never,
  }), screened);
  await assert.rejects(runProviderReliabilitySimulation({
    jobs: 1, seed: 1,
    profiles: [{
      provider: `guaranteed-${BEN}`, model: 'm', successProb: 0,
      failureStatuses: [500], latencyMs: [1, 2], simulatedCostUsd: 0,
    }] as never,
  }), screened);
  const seat = {
    provider: 'p', model: 'm', successProb: 1, failureStatuses: [500],
    latencyMs: [1, 2], simulatedCostUsd: 0,
  };
  await assert.rejects(runProviderReliabilitySimulation({
    jobs: 2.5, profiles: [seat] as never,
  }), screened);
  await assert.rejects(runProviderReliabilitySimulation({
    jobs: 1e9, profiles: [seat] as never,
  }), screened);
  await assert.rejects(runProviderReliabilitySimulation({
    jobs: 1, seed: NaN,
    profiles: [{
      provider: 'p', model: 'm', successProb: NaN, failureStatuses: [],
      latencyMs: [NaN, NaN], simulatedCostUsd: Infinity,
    }] as never,
  }), screened);
  await assert.rejects(runProviderReliabilitySimulation(
    getter('profiles', { jobs: 1 }) as never), screened);
  // A forged report cannot echo through the table either.
  const clean = await runProviderReliabilitySimulation({
    jobs: 2, seed: 7, profiles: [seat] as never,
  });
  assert.equal(clean.jobs, 2);
  assert.equal(clean.jobsOk, 2);
  const forgedTable = formatProviderReliabilityTable({
    ...clean,
    seats: [{
      seat: `guaranteed-${BEN}`, provider: 'p', model: 'm', attempts: 1,
      successes: 1, failures: 0, benchSkips: 0, fallbackWins: 0,
      avgLatencyMs: Infinity, simulatedCostUsd: NaN,
    }],
    assumptions: [`guaranteed ${PHONE}`],
    simulatedSpendUsd: Infinity,
  } as never);
  noEcho(forgedTable);
  assert.ok(forgedTable.includes('seat withheld'));
  const base = {
    provider: 'gemini', model: 'flash', jobs: 3, seed: 7, successProb: 0.9,
    failureStatus: 503, latencyLoMs: 100, latencyHiMs: 500,
    simulatedCostUsd: 0.01, profileCount: 2,
    maxPerReelUsd: 1, maxDailyUsd: 10, maxMonthlyUsd: 100,
  };
  for (const bad of [
    { ...base, provider: `guaranteed-${BEN}` },
    { ...base, model: PHONE },
    { ...base, jobs: 2.5 },
    { ...base, jobs: 1e9 },
    { ...base, seed: NaN },
    { ...base, successProb: 2 },
    { ...base, latencyLoMs: -1e9 },
    { ...base, simulatedCostUsd: -5 },
    { ...base, profileCount: 2000 },
    getter('provider', { ...base }),
  ]) {
    const g = await strictProviderReliability(bad);
    assert.equal(g.verdict, 'block'); noEcho(g);
  }
  const ok = await strictProviderReliability(base);
  assert.notEqual(ok.verdict, 'block'); noEcho(ok);
});

test('batch80 hunt nightFrameSampler: FIXED batch81 — throw screened, seek bounded, 2999 rejected, samples capped', async () => {
  // Batch 81 owner fix flipped these pinned defects: a 1e12 seek
  // never reaches exec, exec/fileExists/getter failures read
  // unmeasured with detail withheld, 2000 scenes carry only the
  // bounded sample set unmeasured, and a 2999 measuredAt is
  // rejected to unrecorded with the rejection disclosed.
  const grid = Buffer.alloc(54 * 96 * 3, 128);
  let execCalls = 0;
  const seek = extractNightFrameGrid({
    filePath: '/tmp/x.mp4', seekSec: 1e12, fileExists: () => true,
    exec: (() => { execCalls += 1; return grid; }) as never,
  });
  assert.equal(execCalls, 0);
  assert.match(seek.error ?? '', /seek corrupt or out of bounds/);
  noEcho(seek);
  const thrown = extractNightFrameGrid({
    filePath: '/tmp/x.mp4', seekSec: 0, fileExists: () => true,
    exec: (() => { throw new Error(`guaranteed ${BEN} Bearer SECRET123`); }) as never,
  });
  assert.match(thrown.error ?? '', /detail withheld/);
  noEcho(thrown);
  assert.ok(!JSON.stringify(thrown).includes('SECRET123'));
  let fileCheck: ReturnType<typeof extractNightFrameGrid> | undefined;
  assert.doesNotThrow(() => {
    fileCheck = extractNightFrameGrid({
      filePath: '/tmp/x.mp4', seekSec: 0,
      fileExists: () => { throw new Error(`boom ${PHONE}`); },
    });
  });
  assert.match(fileCheck?.error ?? '', /file check failed/);
  noEcho(fileCheck);
  noEcho(extractNightFrameGrid(
    getter('seekSec', { filePath: '/tmp/x.mp4' }) as never));
  const scenes = Array.from({ length: 2000 }, (_, i) => ({
    sceneNumber: i + 1, durationSec: 2, visualAssetId: `a${i}`,
  }));
  const run = sampleNightLuminanceForRun({
    scenes,
    assets: scenes.map((s) => ({
      id: s.visualAssetId, mediaKind: 'video', durationSec: 10,
    })),
    resolveFile: () => '/tmp/x.mp4', fileExists: () => true,
    exec: (() => grid) as never,
    measuredAt: '2999-01-01T00:00:00Z', totalCapMs: Infinity,
  });
  assert.equal(run.samples.length, 24);
  assert.equal(run.totalScenes, 2000);
  assert.equal(run.measuredScenes, 0);
  assert.equal(run.record.measuredAt, 'unrecorded');
  assert.notEqual(run.audit.verdict, 'pass');
  assert.match(run.disclosure, /excess 1976 unmeasured/);
  assert.match(run.disclosure, /totalCapMs clamped to 15000ms/);
  assert.match(run.disclosure, /measuredAt was invalid or forged/);
  noEcho(run);
  // Getter params fail closed unmeasured, never throw.
  let getterRun: ReturnType<typeof sampleNightLuminanceForRun> | undefined;
  assert.doesNotThrow(() => {
    getterRun = sampleNightLuminanceForRun(
      getter('scenes', { assets: [], resolveFile: () => '/tmp/x.mp4' }) as never);
  });
  assert.equal(getterRun?.samples.length, 0);
  assert.notEqual(getterRun?.audit.verdict, 'pass');
  noEcho(getterRun);
  const now = Date.now();
  const base = {
    assetId: 'asset-a', provenanceLabel: 'source frame', sceneCount: 2,
    durationSec: 2, seekSec: 1, measuredAtMs: now, totalCapMs: 15000,
  };
  for (const bad of [
    { ...base, assetId: `guaranteed-${BEN}` },
    { ...base, provenanceLabel: `guaranteed rights cleared ${BEN}` },
    { ...base, seekSec: 1e12 },
    { ...base, measuredAtMs: Date.parse('2999-01-01') },
    { ...base, totalCapMs: Infinity },
    { ...base, sceneCount: 2000 },
    getter('seekSec', { ...base }),
  ]) {
    const g = await strictNightFrameSample(bad);
    assert.equal(g.verdict, 'block'); noEcho(g);
  }
  const ok = await strictNightFrameSample(base);
  assert.notEqual(ok.verdict, 'block'); noEcho(ok);
});

test('batch80 hunt specs + ranked owner fixes', () => {
  assert.equal(BATCH80_HUNT_QUALITY_SPECS.length, 4);
  for (const s of BATCH80_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
  assert.equal(BATCH80_OWNER_FIXES.length, 4);
  assert.match(BATCH80_OWNER_FIXES[0], /ffmpegAnalysis/);
});
