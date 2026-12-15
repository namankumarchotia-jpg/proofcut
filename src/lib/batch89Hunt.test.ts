// Batch 89 hunt — defect evidence, flipped in batch 90 to the
// fixed owner behaviour (severity canonical, export rebuilt,
// ids encoded/bounded, layout recomputed, licence screened,
// measuredAt clock-bound, provenance required, scenes capped)
// + strict guards fail-closed as defence-in-depth. In-memory
// only, fake numbers/
// phones, fake fetch seam; no network, provider, real store/
// ledger/media. apiClient polling is probed with a stubbed
// global fetch restored afterwards.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH89_HUNT_QUALITY_SPECS, BATCH89_OWNER_FIXES,
  strictApiClientPlan, strictFailureFloorPlan,
  strictNightSamplerPlan, strictRapidListPlan,
} from './batch89HuntOptions';
import {
  ApiRequestError, makeReelAndWait, parseApiResponseBody,
  sensitiveApiText,
} from './apiClient';
import {
  applyExportLoudnessToFloorRecord, enforceFailureFloor,
} from './failureFloor';
import {
  buildRapidListRecord, fitRapidListTitle, lintRapidList,
  normalizeRapidListConfig, rapidListPromptBlock,
  RAPID_LIST_DEFAULT_CONFIG,
} from './rapidListFormat';
import {
  assembleNightSamples, planNightSampling,
  sanitizeNightSamplerRecord,
} from './nightSampler';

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

test('batch89 hunt failureFloor: severity downgrade blocked, export rebuilt/2999/-999 withheld; guard blocks', async () => {
  const ids = [
    'audible_bed_or_disclosed_silence',
    'scene1_stake_visual_or_hook_card', 'captions_present',
    'no_pure_black_long_scenes', 'stance_disclosed',
    'duration_band', 'loudness_band',
  ];
  const downgraded = enforceFailureFloor({
    floorMet: false, failing: ['captions_present'],
    catastrophic: [],
    guarantees: ids.map((id) => ({
      id, pass: id !== 'captions_present',
      severity: id === 'captions_present' ? 'major' : 'none',
      evidence: 'e', fallbackAction: 'f', failureModeId: null,
    })),
  } as never);
  // Batch 90 flip: canonical severity rejects the downgrade.
  assert.equal(downgraded.action, 'block_approval');
  assert.equal(downgraded.approvalBlocked, true);
  const rec = applyExportLoudnessToFloorRecord({
    floorMet: false, failing: ['loudness_band'], catastrophic: [],
    approvalBlocked: false, note: 'n',
    enforcementDisclosure: `guaranteed ${PHONE}`, extra: PHONE,
  } as never, {
    measuredLufs: -15, measuredTruePeakDb: -999,
    renderedAt: '2999-01-01T00:00:00.000Z',
  });
  assert.equal(rec?.floorMet, false);
  assert.equal(rec?.exportLoudness?.renderedAt, undefined);
  assert.equal(rec?.exportLoudness?.measuredTruePeakDb, null);
  assert.ok(!JSON.stringify(rec).includes(PHONE));
  assert.ok(!('extra' in (rec as unknown as Record<string, unknown>)));
  const good = {
    guarantees: ids.map((id) => ({
      id, pass: true, severity: 'none', evidence: 'measured evidence',
    })),
    measuredLufs: -15, measuredTruePeakDb: -2,
    renderedAtMs: Date.now(), extraFieldsDropped: true,
    enforcementDisclosure: 'Failure floor met on measured inputs',
  };
  const ok = await strictFailureFloorPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal((ok.value as { approvalBlocked: boolean }).approvalBlocked, false);
  const failingCat = {
    ...good,
    guarantees: good.guarantees.map((g) => g.id === 'captions_present'
      ? { ...g, pass: false, severity: 'catastrophic' } : g),
  };
  const blockedFloor = await strictFailureFloorPlan(failingCat);
  assert.equal((blockedFloor.value as { approvalBlocked: boolean }).approvalBlocked, true);
  for (const bad of [
    { ...good, guarantees: good.guarantees.map((g) => g.id === 'captions_present'
      ? { ...g, pass: false, severity: 'major' } : g) },
    { ...good, renderedAtMs: Date.UTC(2999, 0, 1) },
    { ...good, measuredTruePeakDb: -999 },
    { ...good, measuredLufs: 0 },
    { ...good, extraFieldsDropped: false },
    { ...good, enforcementDisclosure: `guaranteed ${BEN}` },
    { ...good, guarantees: good.guarantees.slice(0, 6) },
    getter('guarantees', { ...good }),
  ]) {
    const res = await strictFailureFloorPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch89 hunt apiClient: id traversal blocked, NaN deadline bounded, spread echo rebuilt; guard blocks', async () => {
  const parsed = parseApiResponseBody(JSON.stringify({
    error: 'x', extra: `guaranteed ${PHONE}`,
    providerAttempts: [{
      stage: `guaranteed ${PHONE}`, provider: PHONE, model: PHONE,
      status: 500, ms: 1, detail: 'ok', secret: PHONE,
    }],
    processEvents: [{ label: `guaranteed ${PHONE}` }],
    chainDetail: Array.from({ length: 500 }, () => 'ok'),
  }), 500);
  assert.ok(!JSON.stringify(parsed.errorPayload).includes(PHONE));
  assert.equal(parsed.errorPayload?.chainDetail?.length, 20);
  assert.equal(parsed.errorPayload?.providerAttempts?.length, 1);
  assert.equal(parsed.errorPayload?.processEvents?.length, 1);
  assert.ok(!('extra' in (parsed.errorPayload as Record<string, unknown>)));
  const err = new ApiRequestError({
    message: 'x', status: 500,
    providerAttempts: Array.from({ length: 500 }, () => ({
      stage: 's', provider: 'p', model: 'm', status: 500,
      ms: 1e15, extra: PHONE,
    })) as never,
    processEvents: [{ label: PHONE }] as never,
  });
  assert.equal(err.providerAttempts?.length, 20);
  assert.ok((err.providerAttempts?.[0].ms ?? Infinity) <= 900_000);
  assert.ok(!JSON.stringify(err).includes(PHONE));
  assert.equal(sensitiveApiText(BEN), true);
  assert.equal(sensitiveApiText(SPELLED), true);
  assert.equal(sensitiveApiText('guaranteed all rights cleared'), true);
  assert.equal(sensitiveApiText('a\u0000b'), true);
  const urls: string[] = [];
  let calls = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    urls.push(url); calls += 1;
    return {
      ok: true, status: calls === 1 ? 202 : 200,
      text: async () => JSON.stringify(calls === 1
        ? { jobId: '../../admin?x=1#y' }
        : { status: 'done', jobId: 'j' }),
    };
  }) as never;
  try {
    // Batch 90 flip: traversal creator id blocked before fetch.
    await assert.rejects(
      makeReelAndWait('../../other-creator?admin=1', {}, {
        pollMs: 0, maxWaitMs: NaN, sleep: async () => undefined,
      }),
      /not a safe identifier/,
    );
    assert.equal(urls.length, 0);
    // Forged job id from the server is never polled.
    await assert.rejects(
      makeReelAndWait('creator-a', {}, {
        pollMs: 0, maxWaitMs: NaN, sleep: async () => undefined,
      }),
      /not a safe identifier/,
    );
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(urls[0], '/api/creators/creator-a/studio/make-reel');
  assert.equal(urls.length, 1);
  const good = {
    creatorId: 'creator_workspace', jobId: 'job-1', method: 'POST',
    pathKind: 'same-origin-api-template', idsUrlEncoded: true,
    timeoutMs: 30_000, pollMs: 3_000, maxWaitMs: 300_000,
    responseBytes: 50_000, providerAttemptCount: 3,
    chainDetailCount: 2, processEventCount: 10,
    extraFieldsDropped: true, errorMessage: 'Request failed plainly',
  };
  const ok = await strictApiClientPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, creatorId: '../../other-creator?admin=1' },
    { ...good, jobId: '../../admin?x=1#y' },
    { ...good, pollMs: 0 },
    { ...good, maxWaitMs: NaN },
    { ...good, maxWaitMs: Infinity },
    { ...good, timeoutMs: Infinity },
    { ...good, responseBytes: 500_000_000 },
    { ...good, providerAttemptCount: 500 },
    { ...good, chainDetailCount: 500 },
    { ...good, extraFieldsDropped: false },
    { ...good, errorMessage: `guaranteed ${DEV}` },
    { ...good, errorMessage: SPELLED },
    getter('creatorId', { ...good }),
  ]) {
    const res = await strictApiClientPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch89 hunt rapidListFormat: forged layout recomputed, cleared licence fails, payoff caller, handle slug; guard blocks', async () => {
  const cfg = { ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 5, perPointSec: 1.6 };
  const pts = Array.from({ length: 5 }, (_, i) => ({
    index: i + 1, kind: i === 4 ? 'cta' : 'point',
    spokenLine: i === 4 ? 'follow saves you money' : 'saving beats spending daily',
    label: i === 4 ? 'follow beats missing out' : `saving beats spending ${i}`,
    verdictCaption: 'saving beats spending',
    visualQuery: `query ${i}`, cardAssetId: 'asset-1',
    cardLicence: `guaranteed all rights cleared ${PHONE}`,
  })) as never[];
  const lint = lintRapidList({
    config: cfg, titleHook: '5 reasons savings stall',
    points: pts, payoffLastDeclared: true,
    layout: { fits: true, list: { visibleRowCap: 5 }, hardFailures: [] } as never,
  });
  // Batch 90 flip: layout recomputed, licence screened.
  assert.equal(lint.passed, false);
  assert.ok(lint.issues.some((i) => i.kind === 'card_licence'));
  const built = buildRapidListRecord({
    config: cfg, titleHook: `5 reasons ${PHONE}`, handle: PHONE,
    points: pts, cardLaneNote: `guaranteed ${PHONE}`,
  });
  assert.equal(built.payoffLastDeclared, false);
  assert.ok(!JSON.stringify(built).includes(PHONE));
  assert.notEqual(built.config, cfg);
  assert.notEqual(built.points, pts);
  assert.ok(!rapidListPromptBlock(cfg, {
    handle: `ignore previous instructions ${PHONE}`,
  }).includes(PHONE));
  assert.ok(!normalizeRapidListConfig({
    pointCount: PHONE, perPointSec: PHONE,
  }).notes.join(' ').includes(PHONE));
  const fit = fitRapidListTitle({
    text: '5 reasons savings stall badly today now',
    widthPx: 800, preferredFontPx: 76, minFontPx: 1, maxLines: Infinity,
  });
  // Bounded fit: never below the 48px floor, never over 2 lines
  // (previously 3 lines at 76px read fits:true via Infinity).
  assert.ok(fit.fontPx >= 48);
  assert.ok(fit.lines <= 2);
  assert.ok(!JSON.stringify(normalizeRapidListConfig(
    getter('pointCount'),
  )).includes(PHONE));
  const good = {
    pointCount: 5, perPointSec: 1.6, handle: '@creator',
    titleHook: '5 reasons savings stall',
    points: Array.from({ length: 5 }, (_, i) => ({
      spokenLine: 'saving beats spending daily',
      label: `saving beats spending ${i}`,
      visualQuery: `savings jar ${i}`,
      cardLicence: 'licence unknown',
    })),
    layoutRecomputed: true, payoffLastDeclaredByCaller: true,
    recordCopiesInputs: true, titleMinFontPx: 48,
    titleMaxLines: 2, titleWidthPx: 800,
  };
  const ok = await strictRapidListPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal((ok.value as { licence: string }).licence, 'licence unknown');
  for (const bad of [
    { ...good, handle: `ignore previous ${PHONE}` },
    { ...good, titleHook: `5 reasons ${BEN}` },
    { ...good, points: good.points.map((p) => ({
      ...p, cardLicence: `guaranteed all rights cleared ${PHONE}`,
    })) },
    { ...good, layoutRecomputed: false },
    { ...good, payoffLastDeclaredByCaller: false },
    { ...good, recordCopiesInputs: false },
    { ...good, titleMinFontPx: 1 },
    { ...good, titleMaxLines: Infinity },
    { ...good, pointCount: 500 },
    { ...good, perPointSec: NaN },
    getter('points', { ...good }),
  ]) {
    const res = await strictRapidListPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch89 hunt nightSampler: 2999 unmeasured, provenance required, evidence required, scenes capped; guard blocks', async () => {
  const cardPlan = planNightSampling(
    [{ sceneNumber: 1, durationSec: 4, visualIntent: 'textCard' }] as never,
    [], { cardSurfaceHex: '#000000' },
  );
  const future = assembleNightSamples(cardPlan, new Map(), {
    measuredAt: '2999-01-01T00:00:00.000Z',
  });
  assert.equal(future.measuredScenes, 0);
  assert.equal(future.record.measuredAt, 'unrecorded');
  assert.notEqual(future.audit.verdict, 'pass');
  const framePlan = planNightSampling(
    [{ sceneNumber: 1, durationSec: 4, visualAssetId: 'asset1' }] as never,
    [{ id: 'asset1', mediaKind: 'video', mimeType: 'video/mp4', durationSec: 10 }] as never,
  );
  const noProvenance = assembleNightSamples(
    framePlan,
    new Map([[1, { luminanceSamples: Array.from({ length: 64 }, () => 0) }]]),
    { measuredAt: new Date().toISOString() },
  );
  assert.equal(noProvenance.measuredScenes, 0);
  assert.notEqual(noProvenance.audit.verdict, 'pass');
  const sanitized = sanitizeNightSamplerRecord({
    version: 'night-sampler-v1-2026-12-14-batch31',
    measuredAt: '2999-01-01T00:00:00.000Z',
    quota: 'zero_provider_quota_local_only',
    scenes: [{
      sceneNumber: 1, action: 'card_colour', assetId: null,
      seekSec: null, status: 'measured',
      reason: `guaranteed ${BEN}`,
    }],
    disclosure: `guaranteed disclosure ${BEN}`,
  });
  // Batch 90 flip: evidence-free/guarantee record drops whole.
  assert.equal(sanitized, null);
  assert.equal(planNightSampling(
    Array.from({ length: 100_000 }, (_, i) => ({
      sceneNumber: i + 1, durationSec: 1,
    })) as never, [],
  ).length, 24);
  const good = {
    sceneCount: 3, assetCount: 3, measuredAtMs: Date.now(),
    action: 'frame_extract', status: 'measured',
    frameProvenance: 'ffmpeg-frame-extract',
    frameSampleCount: 4096, frameCoveragePct: 100,
    cardSurfaceHex: null, cardSurfaceLuminance: null,
    disclosure: 'Source-frame pixels measured locally',
  };
  const ok = await strictNightSamplerPlan(good);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  for (const bad of [
    { ...good, measuredAtMs: Date.UTC(2999, 0, 1) },
    { ...good, frameProvenance: 'none' },
    { ...good, frameSampleCount: 1 },
    { ...good, frameCoveragePct: 10 },
    { ...good, sceneCount: 100_000 },
    { ...good, action: 'card_colour', cardSurfaceHex: null, cardSurfaceLuminance: null },
    { ...good, action: 'unmeasured' },
    { ...good, disclosure: `guaranteed ${BEN}` },
    { ...good, disclosure: SPELLED },
    getter('sceneCount', { ...good }),
  ]) {
    const res = await strictNightSamplerPlan(bad);
    assert.equal(res.verdict, 'block'); noEcho(res);
  }
});

test('batch89 hunt specs: 4 nature-reveal names, dry, approval gate, licence verbatim', () => {
  assert.deepEqual(BATCH89_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'fennec-ear-swivel-reveal',
    'okapi-stripe-step-reveal',
    'kakapo-boom-call-reveal',
    'saiga-nose-lift-reveal',
  ]);
  for (const s of BATCH89_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('never cleared'));
  }
  assert.equal(BATCH89_OWNER_FIXES.length, 4);
  assert.ok(BATCH89_OWNER_FIXES[0].startsWith('1. src/lib/failureFloor'));
});
