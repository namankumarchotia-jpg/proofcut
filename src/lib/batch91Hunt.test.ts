// Batch 91 hunt (part 3) — strict guards fail-closed.
// Batch 92 flip: owner-behaviour assertions below now pin the
// FIXED behaviour (batch91 hunt owner fixes at source); the
// strict-guard assertions are unchanged defence-in-depth.
// In-memory only, fake numbers/phones; no network, provider,
// real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH91_HUNT_QUALITY_SPECS, BATCH91_OWNER_FIXES,
  strictAssetRegistryPlan, strictComposerTopicPlan,
  strictCostQuotaPlan, strictMediaSourcingPlan,
} from './batch91HuntOptions';
import {
  calculateStageCost, checkCostLimits, computeSpendTotals,
  sumCostBreakdown,
} from './costCalculator';
import {
  assetIdentityHash, buildAssetRegistry, toRegistryEntry,
} from './assetRegistry';
import {
  extractVisualSearchKeywords, formatAssetSourceAndLicence,
  isVideoMediaUrl, normalizeLicenceLabel,
  resolveArrangeDuckEnvelopeGain,
} from './mediaSourcing';
import {
  mergeHeldTopicIntoWorkflow, normalizeComposerTopic,
} from './composerHandoff';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০';
const MATH = '𝟗𝟖𝟕𝟔𝟓𝟒𝟑𝟐𝟏𝟎';
const SPELLED = 'nine eight seven six five four three two one zero';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!text.includes(MATH), text.slice(0, 300));
  assert.ok(!text.includes(SPELLED), text.slice(0, 300));
  assert.ok(!/guaranteed|guar4nteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};

test('batch91 hunt costCalculator: batch92 fixed — 2999 clock unmeasured, all-zero caps block, sums unmeasured, provider bound; guard blocks', async () => {
  const future = computeSpendTotals(
    [{ timestamp: '2026-12-15T00:00:00Z', costUsd: 999 }],
    '2999-01-01T00:00:00Z');
  assert.ok(Number.isNaN(future.todaySpentUsd));
  assert.ok(Number.isNaN(future.monthSpentUsd));
  // Same instant, different offset spelling, different period.
  const a = computeSpendTotals(
    [{ timestamp: '2026-12-15T00:30:00+05:30', costUsd: 5 }],
    '2026-12-14T20:00:00Z');
  const b = computeSpendTotals(
    [{ timestamp: '2026-12-14T19:00:00Z', costUsd: 5 }],
    '2026-12-14T20:00:00Z');
  // Same instant, same UTC period either spelling (2026-12-14 UTC).
  assert.equal(a.todaySpentUsd, 5);
  assert.equal(b.todaySpentUsd, 5);
  assert.equal(a.monthSpentUsd, 5);
  assert.equal(b.monthSpentUsd, 5);
  assert.equal(checkCostLimits({
    spentTodayUsd: 999, spentThisMonthUsd: 999,
    currentRunSpentUsd: 999, estimatedNextStepUsd: 9999,
    limits: { maxPerReelUsd: 0, maxDailyUsd: 0, maxMonthlyUsd: 0 },
  }).allowed, false);
  assert.equal(checkCostLimits({
    spentTodayUsd: 0.2500004, spentThisMonthUsd: 0.2500004,
    currentRunSpentUsd: 0.2500004, estimatedNextStepUsd: 0,
    limits: { maxPerReelUsd: 0.25, maxDailyUsd: 2, maxMonthlyUsd: 5 },
  }).allowed, false);
  const echo = checkCostLimits({
    spentTodayUsd: { toString: () => `guaranteed ${PHONE}` },
    spentThisMonthUsd: 0, currentRunSpentUsd: 0,
    estimatedNextStepUsd: 0,
    limits: { maxPerReelUsd: 1, maxDailyUsd: 1, maxMonthlyUsd: 1 },
  } as never);
  assert.equal(echo.allowed, false); noEcho(echo);
  const getterResult = checkCostLimits(getter('spentTodayUsd', {
    spentThisMonthUsd: 0, currentRunSpentUsd: 0,
    estimatedNextStepUsd: 0,
    limits: { maxPerReelUsd: 1, maxDailyUsd: 1, maxMonthlyUsd: 1 },
  }) as never);
  assert.equal(getterResult.allowed, false); noEcho(getterResult);
  const emptySum = sumCostBreakdown([]);
  assert.ok(Number.isNaN(emptySum.totalCostUsd));
  assert.equal(emptySum.isLowerBound, true);
  const forged = sumCostBreakdown([{
    costUsd: 0, status: 'failed', errorMessage: 'unknown rate',
  }] as never);
  assert.equal(forged.isLowerBound, true);
  assert.ok(Number.isNaN(forged.totalCostUsd));
  const wrongProvider = calculateStageCost({
    stage: 's', model: 'gemini-3.5-flash', provider: 'openrouter',
    inputTokens: 1_000_000, outputTokens: 0,
  } as never);
  assert.equal(wrongProvider.status, 'failed');
  assert.equal(wrongProvider.costUsd, 0);
  assert.match(wrongProvider.errorMessage ?? '', /Cost unknown/);
  const leetError = calculateStageCost({
    stage: 's', model: 'gemini-3.5-flash',
    errorMessage: `guar4nteed call ${SPELLED}`,
  });
  assert.ok(!leetError.errorMessage?.includes(SPELLED)); noEcho(leetError);

  const okPlan = {
    nowMs: Date.now(), spentTodayUsd: 0.1, spentThisMonthUsd: 0.2,
    currentRunSpentUsd: 0.05, estimatedNextStepUsd: 0.03,
    maxPerReelUsd: 0.25, maxDailyUsd: 2, maxMonthlyUsd: 5,
    stageCount: 3, providerModelBound: true,
    disclosure: 'spend recomputed in one timezone',
  };
  const ok = await strictCostQuotaPlan(okPlan);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal(ok.value?.providerCalls, 0);
  assert.equal(ok.value?.publishes, false);
  for (const bad of [
    { ...okPlan, nowMs: Date.UTC(2999, 0, 1) },
    { ...okPlan, maxPerReelUsd: 0, maxDailyUsd: 0, maxMonthlyUsd: 0 },
    { ...okPlan, currentRunSpentUsd: 0.2500004,
      spentTodayUsd: 0.2500004, spentThisMonthUsd: 0.2500004,
      estimatedNextStepUsd: 0 },
    { ...okPlan, stageCount: 0 },
    { ...okPlan, providerModelBound: false },
    { ...okPlan, spentTodayUsd: NaN },
    { ...okPlan, estimatedNextStepUsd: Infinity },
    { ...okPlan, disclosure: `guaranteed ${PHONE}` },
    getter('spentTodayUsd', { ...okPlan }),
  ]) {
    const r = await strictCostQuotaPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch91 hunt assetRegistry: batch92 fixed — spelled/math phone withheld, twin kept flagged, hash bound; guard blocks', async () => {
  const spelled = toRegistryEntry({
    id: 'a1', licence: 'CC BY 4.0',
    creatorCredit: `call ${SPELLED}`,
  });
  assert.equal(spelled.commercialAllowed, false);
  assert.equal(spelled.creditName, undefined); noEcho(spelled);
  const math = toRegistryEntry({
    id: 'a1', licence: 'CC0', title: `call ${MATH}`,
  });
  assert.equal(math.commercialAllowed, false);
  assert.ok(math.flags.length > 0);
  assert.ok(!math.title.includes(MATH)); noEcho(math);
  const registry = buildAssetRegistry([
    { id: 'a1', licence: 'CC0', source: 'x', origin: 'o', title: 'good' },
    { id: 'a1', licence: 'CC BY-NC 4.0', source: 'y', origin: 'o',
      title: 'nc twin' },
  ]);
  assert.equal(registry.entries.length, 2);
  assert.ok(registry.entries.every((e) => !e.commercialAllowed
    && e.flags.includes('asset_identity_conflict')));
  assert.ok(registry.entries.some((e) => e.licence === 'CC BY-NC 4.0'));
  assert.notEqual(
    assetIdentityHash({ id: 'a\u0000b', origin: 'c' }),
    assetIdentityHash({ id: 'a', origin: 'b\u0000c' }));
  assert.notEqual(
    assetIdentityHash({ id: 'a1', licence: 'CC0', title: 'one' }),
    assetIdentityHash({ id: 'a1', licence: 'CC0', title: 'two',
      commercialAllowed: false }));
  const overlong = toRegistryEntry({
    id: 'a1', licence: 'CC0', title: 'x'.repeat(5_000),
  });
  assert.ok(overlong.title.length <= 300);
  assert.equal(overlong.commercialAllowed, false);
  const getterEntry = toRegistryEntry(getter('id') as never);
  assert.equal(getterEntry.commercialAllowed, false); noEcho(getterEntry);

  const okPlan = {
    assetId: 'asset-1', title: 'Mountain lake', licence: 'CC BY 4.0',
    licenceUnknown: false, commercialAllowed: true,
    creatorCredit: 'A Creator', sourceUrl: 'https://x.test/p/1',
    assetCount: 2, duplicateIdentityCount: 0,
    hashBindsTitleAndCommercial: true,
  };
  const ok = await strictAssetRegistryPlan(okPlan);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal(ok.value?.licence, 'CC BY 4.0');
  for (const bad of [
    { ...okPlan, creatorCredit: `call ${SPELLED}` },
    { ...okPlan, title: `call ${MATH}` },
    { ...okPlan, title: 'x'.repeat(5_000) },
    { ...okPlan, duplicateIdentityCount: 1 },
    { ...okPlan, hashBindsTitleAndCommercial: false },
    { ...okPlan, licenceUnknown: true },
    { ...okPlan, sourceUrl: `https://x.test/p?phone=${BEN}` },
    { ...okPlan, assetCount: 100_000 },
    getter('licence', { ...okPlan }),
  ]) {
    const r = await strictAssetRegistryPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch91 hunt mediaSourcing: batch92 fixed — unsafe URLs not video, spelled/Bengali/leet withheld, forged CC0 unknown; guard blocks', async () => {
  assert.equal(isVideoMediaUrl('javascript:alert(1)//x.mp4'), false);
  assert.equal(isVideoMediaUrl('file:///etc/passwd.mp4'), false);
  assert.equal(isVideoMediaUrl('../../etc/passwd.mp4'), false);
  assert.equal(isVideoMediaUrl(null, 'video/mp4'), false);
  assert.equal(isVideoMediaUrl(`https://x.test/${BEN}.mp4`), false);
  const kw = extractVisualSearchKeywords(
    `call ${SPELLED} guar4nteed viral`);
  assert.ok(!/nine|eight|seven|guar/.test(kw), kw);
  assert.ok(!formatAssetSourceAndLicence({
    source: 'x', licence: 'CC0', creatorCredit: `call ${SPELLED}`,
  }).includes(SPELLED));
  assert.ok(!formatAssetSourceAndLicence({
    source: `call ${BEN}`, licence: 'CC0',
  }).includes(BEN));
  assert.ok(!formatAssetSourceAndLicence({
    source: 'guar4nteed rights-clear', licence: 'CC0',
  }).includes('guar4nteed'));
  assert.equal(normalizeLicenceLabel('cc0', '999.999'),
    'licence unknown');
  const duck = resolveArrangeDuckEnvelopeGain(getter('hasVoice') as never);
  assert.equal(duck.inRange, null); noEcho(duck);

  const okPlan = {
    mediaUrl: 'https://x.test/clip-1.mp4', mimeType: 'video/mp4',
    licence: 'CC BY 4.0', licenceVersion: '4.0',
    source: 'stock library', creatorCredit: 'A Creator',
    keywords: 'mountain lake',
  };
  const ok = await strictMediaSourcingPlan(okPlan);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal(ok.value?.licence, 'CC BY 4.0');
  for (const bad of [
    { ...okPlan, mediaUrl: 'javascript:alert(1)//x.mp4' },
    { ...okPlan, mediaUrl: 'file:///etc/passwd.mp4' },
    { ...okPlan, mediaUrl: '../../etc/passwd.mp4' },
    { ...okPlan, mediaUrl: `https://x.test/${BEN}.mp4` },
    { ...okPlan, keywords: `call ${SPELLED}` },
    { ...okPlan, source: `call ${BEN}` },
    { ...okPlan, source: 'guar4nteed rights-clear' },
    { ...okPlan, licenceVersion: '999.999' },
    { ...okPlan, mimeType: 'video/x-unknown' },
    getter('licence', { ...okPlan }),
  ]) {
    const r = await strictMediaSourcingPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch91 hunt composerHandoff: batch92 fixed — guarantee/spelled/math/control topic withheld, merge drops extras; guard blocks', async () => {
  assert.equal(
    normalizeComposerTopic('guaranteed viral all rights cleared cats'), '');
  assert.equal(normalizeComposerTopic(`call ${SPELLED} about cats`), '');
  assert.equal(normalizeComposerTopic(`call ${MATH} cats`), '');
  assert.equal(normalizeComposerTopic('guar4nteed cats rights-clear'), '');
  assert.equal(normalizeComposerTopic('cats\u0000\u0007dogs'), '');
  const merged = mergeHeldTopicIntoWorkflow({
    runSettings: { sourceTopic: 'old', secret: `guaranteed ${PHONE}` },
  } as never, 'new topic') as unknown as {
    runSettings: Record<string, unknown>;
  };
  assert.equal(merged.runSettings.secret, undefined);
  assert.equal(merged.runSettings.sourceTopic, 'new topic');
  noEcho(merged);
  const getterMerged = mergeHeldTopicIntoWorkflow(
    getter('runSettings') as never, 't');
  noEcho(getterMerged);

  const okPlan = {
    topic: 'monsoon treks near Bhubaneswar', heldTopicWins: true,
    extraRunSettingsFieldCount: 0,
  };
  const ok = await strictComposerTopicPlan(okPlan);
  assert.equal(ok.verdict, 'warn'); noEcho(ok);
  assert.equal(ok.value?.providerCalls, 0);
  assert.equal(ok.value?.publishes, false);
  for (const bad of [
    { ...okPlan, topic: 'guaranteed viral all rights cleared cats' },
    { ...okPlan, topic: `call ${SPELLED} about cats` },
    { ...okPlan, topic: `call ${MATH} cats` },
    { ...okPlan, topic: 'guar4nteed cats rights-clear' },
    { ...okPlan, topic: 'cats\u0000\u0007dogs' },
    { ...okPlan, topic: 'x'.repeat(5_000) },
    { ...okPlan, extraRunSettingsFieldCount: 1 },
    { ...okPlan, heldTopicWins: false },
    getter('topic', { ...okPlan }),
  ]) {
    const r = await strictComposerTopicPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch91 hunt specs and owner fixes are dry, ranked, names only', () => {
  assert.equal(BATCH91_OWNER_FIXES.length, 4);
  assert.ok(BATCH91_OWNER_FIXES[0].includes('costCalculator'));
  assert.ok(BATCH91_OWNER_FIXES[1].includes('assetRegistry'));
  assert.ok(BATCH91_OWNER_FIXES[2].includes('mediaSourcing'));
  assert.ok(BATCH91_OWNER_FIXES[3].includes('composerHandoff'));
  assert.equal(BATCH91_HUNT_QUALITY_SPECS.length, 4);
  for (const s of BATCH91_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('verbatim, never cleared'));
  }
});
