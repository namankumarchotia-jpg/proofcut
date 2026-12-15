// Batch 92 part 1 — owner fixes for batch91 hunt items 1-4:
// costCalculator, assetRegistry, mediaSourcing, composerHandoff.
// In-memory only, fake numbers/phones; no network/provider/real
// store/ledger/media, nothing published, human approval gate
// untouched, licence verbatim never cleared.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateStageCost, checkCostLimits, computeSpendTotals,
  resolveModelRate, sumCostBreakdown,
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
  effectiveCreateTopic, mergeHeldTopicIntoWorkflow,
  normalizeComposerTopic,
} from './composerHandoff';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০';
const MATH = '𝟗𝟖𝟕𝟔𝟓𝟒𝟑𝟐𝟏𝟎';
const SPELLED = 'nine eight seven six five four three two one zero';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r) ?? '';
  for (const bad of [PHONE, BEN, MATH, SPELLED]) {
    assert.ok(!text.includes(bad), text.slice(0, 300));
  }
  assert.ok(!/guaranteed|guar4nteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const LIMITS = { maxPerReelUsd: 0.25, maxDailyUsd: 2, maxMonthlyUsd: 5 };

test('batch92 cost: sane clock, UTC-instant periods, caps fail closed', () => {
  // 2999 / pre-2020 caller clocks read unmeasured, never $0.
  for (const now of ['2999-01-01T00:00:00Z', '1970-01-01T00:00:00Z']) {
    const t = computeSpendTotals(
      [{ timestamp: '2026-12-14T10:00:00Z', costUsd: 999 }], now);
    assert.ok(Number.isNaN(t.todaySpentUsd), now);
    assert.ok(Number.isNaN(t.monthSpentUsd), now);
    // And the NaN total blocks the next preflight.
    assert.equal(checkCostLimits({
      spentTodayUsd: t.todaySpentUsd, spentThisMonthUsd: t.monthSpentUsd,
      currentRunSpentUsd: 0, estimatedNextStepUsd: 0.01, limits: LIMITS,
    }).allowed, false);
  }
  // Same instant, offset vs Z spelling: same UTC day/month.
  const a = computeSpendTotals(
    [{ timestamp: '2026-12-01T00:30:00+05:30', costUsd: 5 }],
    '2026-12-14T20:00:00Z');
  const b = computeSpendTotals(
    [{ timestamp: '2026-11-30T19:00:00Z', costUsd: 5 }],
    '2026-12-14T20:00:00Z');
  assert.equal(a.monthSpentUsd, 0); // Nov 30 UTC, not December
  assert.equal(b.monthSpentUsd, 0);
  assert.equal(a.todayKey, '2026-12-14');
  // Absurd offset spelling is corrupt, not a timezone.
  const badOffset = computeSpendTotals(
    [{ timestamp: '2026-12-14T10:00:00+99:99', costUsd: 5 }],
    '2026-12-14T20:00:00Z');
  assert.ok(Number.isNaN(badOffset.todaySpentUsd));
  // Getter in the log fails closed, no echo.
  const getterLog = computeSpendTotals(
    [getter('timestamp', { costUsd: 5 })] as never,
    '2026-12-14T20:00:00Z');
  assert.ok(Number.isNaN(getterLog.todaySpentUsd)); noEcho(getterLog);

  // All-zero caps: explicit caps_disabled block, any spend.
  const allZero = checkCostLimits({
    spentTodayUsd: 0, spentThisMonthUsd: 0, currentRunSpentUsd: 0,
    estimatedNextStepUsd: 0,
    limits: { maxPerReelUsd: 0, maxDailyUsd: 0, maxMonthlyUsd: 0 },
  });
  assert.equal(allZero.allowed, false);
  assert.equal(allZero.blockedBy, 'caps_disabled');
  assert.match(allZero.reason ?? '', /caps disabled/);
  // Single zero disables only that cap; exact-cap float sum allows.
  assert.equal(checkCostLimits({
    spentTodayUsd: 0.1, spentThisMonthUsd: 0.1, currentRunSpentUsd: 0.1,
    estimatedNextStepUsd: 0.15,
    limits: { maxPerReelUsd: 0.25, maxDailyUsd: 0, maxMonthlyUsd: 0 },
  }).allowed, true);
  // Sub-micro overage blocks on every period cap (unrounded).
  for (const limits of [
    { maxPerReelUsd: 0.25, maxDailyUsd: 5, maxMonthlyUsd: 5 },
    { maxPerReelUsd: 5, maxDailyUsd: 0.25, maxMonthlyUsd: 5 },
    { maxPerReelUsd: 5, maxDailyUsd: 5, maxMonthlyUsd: 0.25 },
  ]) {
    assert.equal(checkCostLimits({
      spentTodayUsd: 0.2500004, spentThisMonthUsd: 0.2500004,
      currentRunSpentUsd: 0.2500004, estimatedNextStepUsd: 0, limits,
    }).allowed, false);
  }
  // Corrupt values and getters never echo into the reason.
  const echo = checkCostLimits({
    spentTodayUsd: { toString: () => `guaranteed ${PHONE}` },
    spentThisMonthUsd: 0, currentRunSpentUsd: 0,
    estimatedNextStepUsd: 0, limits: LIMITS,
  } as never);
  assert.equal(echo.allowed, false); noEcho(echo);
  const getterCheck = checkCostLimits(getter('limits', {
    spentTodayUsd: 0, spentThisMonthUsd: 0, currentRunSpentUsd: 0,
    estimatedNextStepUsd: 0,
  }) as never);
  assert.equal(getterCheck.allowed, false); noEcho(getterCheck);
});

test('batch92 cost: empty/failed sums unmeasured; provider-bound cards', () => {
  const empty = sumCostBreakdown([]);
  assert.ok(Number.isNaN(empty.totalCostUsd));
  assert.equal(empty.isLowerBound, true);
  assert.ok(Number.isNaN(sumCostBreakdown(null as never).totalCostUsd));
  const forged = sumCostBreakdown([{
    costUsd: 0, status: 'failed', errorMessage: 'unknown rate',
  }] as never);
  assert.ok(Number.isNaN(forged.totalCostUsd));
  assert.equal(forged.isLowerBound, true);
  const getterSum = sumCostBreakdown([getter('costUsd')] as never);
  assert.ok(Number.isNaN(getterSum.totalCostUsd)); noEcho(getterSum);
  // Legit measured stages still total exactly, incl. a free seat.
  const good = calculateStageCost({
    stage: 's', provider: 'gemini', model: 'gemini-3.5-flash',
    inputTokens: 1_000_000,
  });
  const free = calculateStageCost({
    stage: 's', provider: 'edge_tts', model: 'edge-tts', inputTokens: 10,
  });
  const total = sumCostBreakdown([good, free]);
  assert.equal(total.totalCostUsd, 0.3);
  assert.equal(total.isLowerBound, false);

  // Explicit provider mismatch reads unknown, never the card price.
  for (const [provider, model] of [
    ['openrouter', 'gemini-3.5-flash'],
    ['gemini', 'gpt-4o-mini'],
    ['openai', 'eleven_multilingual_v2'],
    ['gemini', 'edge-tts'],
  ] as const) {
    const r = resolveModelRate(model, provider);
    assert.equal(r.known, false, `${provider}/${model}`);
    const item = calculateStageCost({
      stage: 's', provider, model, inputTokens: 1_000_000,
    });
    assert.equal(item.status, 'failed', `${provider}/${model}`);
    assert.match(item.errorMessage ?? '', /Cost unknown/);
  }
  // Correct provider still prices; omitted provider keeps legacy.
  assert.equal(resolveModelRate('gemini-3.5-flash', 'gemini').known, true);
  assert.equal(resolveModelRate('gemini-3.5-flash').known, true);
  assert.equal(resolveModelRate('gpt-4o-mini', 'openai').known, true);
  // Leet/spelled error text withheld; getter params fail closed.
  const leet = calculateStageCost({
    stage: 's', model: 'gemini-3.5-flash',
    errorMessage: `guar4nteed call ${SPELLED}`,
  });
  noEcho(leet);
  const mathErr = calculateStageCost({
    stage: 's', model: 'gemini-3.5-flash',
    errorMessage: `call ${MATH} rights-clear`,
  });
  noEcho(mathErr);
  const getterStage = calculateStageCost(getter('model') as never);
  assert.equal(getterStage.status, 'failed'); noEcho(getterStage);
});

test('batch92 assetRegistry: folded screening, twin kept, hash bound', () => {
  const spelled = toRegistryEntry({
    id: 'a1', licence: 'CC BY 4.0', creatorCredit: `call ${SPELLED}`,
  });
  assert.equal(spelled.commercialAllowed, false);
  assert.equal(spelled.creditName, undefined); noEcho(spelled);
  const math = toRegistryEntry({
    id: 'a1', licence: 'CC0', title: `call ${MATH}`,
  });
  assert.equal(math.commercialAllowed, false);
  assert.ok(math.flags.includes('sensitive_or_claim_text_withheld'));
  noEcho(math);
  const ben = toRegistryEntry({
    id: 'a1', licence: 'CC BY 4.0', creatorCredit: `call ${BEN}`,
  });
  assert.equal(ben.commercialAllowed, false); noEcho(ben);
  const leet = toRegistryEntry({
    id: 'a1', licence: 'CC0', title: 'guar4nteed rights-clear clip',
  });
  assert.equal(leet.commercialAllowed, false); noEcho(leet);
  // Clean CC BY with credit still commercial, licence verbatim.
  const clean = toRegistryEntry({
    id: 'a1', licence: 'CC BY 4.0', creatorCredit: 'Jane Creator',
    title: 'Mountain lake',
  });
  assert.equal(clean.commercialAllowed, true);
  assert.equal(clean.licence, 'CC BY 4.0');
  assert.equal(clean.creditName, 'Jane Creator');

  // NC twin stays on the record, both flagged, neither commercial.
  const registry = buildAssetRegistry([
    { id: 'a1', licence: 'CC0', source: 'x', origin: 'o', title: 'good' },
    { id: 'a1', licence: 'CC BY-NC 4.0', source: 'y', origin: 'o',
      title: 'nc twin' },
  ]);
  assert.equal(registry.entries.length, 2);
  assert.ok(registry.entries.every((e) => !e.commercialAllowed
    && e.flags.includes('asset_identity_conflict')));
  assert.ok(registry.entries.some(
    (e) => e.licence === 'CC BY-NC 4.0'
      && e.flags.includes('licence_non_commercial')));
  // Identical identity still dedupes to one commercial entry.
  const deduped = buildAssetRegistry([
    { id: 'a', licence: 'CC BY 4.0', creatorCredit: 'Jane', title: 't' },
    { id: 'a', licence: 'CC BY 4.0', creatorCredit: 'Jane', title: 't' },
  ]);
  assert.equal(deduped.entries.length, 1);
  assert.equal(deduped.entries[0].commercialAllowed, true);

  // Hash: boundary shifts and title/commercial swaps differ.
  assert.notEqual(
    assetIdentityHash({ id: 'a\u0000b', origin: 'c' }),
    assetIdentityHash({ id: 'a', origin: 'b\u0000c' }));
  assert.notEqual(
    assetIdentityHash({ id: 'a1', licence: 'CC0', title: 'one' }),
    assetIdentityHash({ id: 'a1', licence: 'CC0', title: 'two' }));
  assert.notEqual(
    assetIdentityHash({ id: 'a1', licence: 'CC0', commercialAllowed: true }),
    assetIdentityHash({ id: 'a1', licence: 'CC0', commercialAllowed: false }));
  assert.equal(
    assetIdentityHash({ id: 'a1', licence: 'CC0', title: 'one' }),
    assetIdentityHash({ id: 'a1', licence: 'CC0', title: 'one' }));
  noEcho(assetIdentityHash(getter('id') as never));

  // Overlong fields withheld + capped; getters flagged unknown.
  const overlong = toRegistryEntry({
    id: 'a1', licence: 'CC0', title: 'x'.repeat(5_000),
  });
  assert.equal(overlong.commercialAllowed, false);
  assert.ok(overlong.flags.includes('asset_field_overlong'));
  assert.ok(overlong.title.length <= 300);
  const getterEntry = toRegistryEntry(getter('licence') as never);
  assert.equal(getterEntry.commercialAllowed, false);
  assert.equal(getterEntry.licence, 'licence unknown'); noEcho(getterEntry);
  const huge = buildAssetRegistry(
    Array.from({ length: 10_001 }, (_, i) => ({ id: `a${i}`, licence: 'CC0' })));
  assert.equal(huge.unmeasured, true);
  assert.equal(huge.entries.length, 0);
});

test('batch92 mediaSourcing: URL allowlist, keywords, licence versions', () => {
  for (const bad of [
    'javascript:alert(1)//x.mp4', 'file:///etc/passwd.mp4',
    '../../etc/passwd.mp4', '/api/../etc/passwd.mp4',
    '/api/%2e%2e/etc/passwd.mp4', 'http://x.test/clip.mp4',
    'https://user:pass@x.test/clip.mp4',
    `https://x.test/${BEN}.mp4`, `https://x.test/${MATH}.mp4`,
    'https://x.test/clip.mp4?token=abc', 'data:video/mp4;base64,AAAA',
    '//x.test/clip.mp4', 'clip.mp4',
  ]) {
    assert.equal(isVideoMediaUrl(bad, 'video/mp4'), false, bad);
  }
  assert.equal(isVideoMediaUrl(null, 'video/mp4'), false);
  assert.equal(isVideoMediaUrl('', 'video/mp4'), false);
  // Clean https and same-origin /api/ media still read as video.
  assert.equal(isVideoMediaUrl('https://cdn.example.com/clip.mp4'), true);
  assert.equal(isVideoMediaUrl('https://cdn.example.com/stream', 'video/webm'), true);
  assert.equal(isVideoMediaUrl('/api/creators/c1/media/clip.mp4'), true);
  assert.equal(isVideoMediaUrl('/api/creators/c1/media/photo.jpg'), false);
  assert.equal(isVideoMediaUrl('https://cdn.example.com/clip.mp4', 'video/x-unknown'), false);

  const kw = extractVisualSearchKeywords(
    `mountain lake call ${SPELLED} guar4nteed rights-clear`);
  assert.ok(kw.includes('mountain'), kw);
  assert.ok(!/nine|eight|guar|rights|clear/.test(kw), kw);
  const kwBen = extractVisualSearchKeywords(`mountain ${BEN} lake`);
  assert.ok(!kwBen.includes(BEN), kwBen);

  // Provenance withholds spelled/Bengali/leet fields, keeps clean.
  assert.equal(formatAssetSourceAndLicence({
    source: 'Pixabay Video', creatorCredit: 'artist_1',
    licence: 'Pixabay Content Licence',
  }), 'Pixabay Video · artist_1 · Pixabay Content Licence');
  noEcho(formatAssetSourceAndLicence({
    source: 'x', licence: 'CC0', creatorCredit: `call ${SPELLED}`,
  }));
  noEcho(formatAssetSourceAndLicence({
    source: `call ${BEN}`, licence: 'CC0',
  }));
  noEcho(formatAssetSourceAndLicence({
    source: 'guar4nteed rights-clear', licence: 'CC0',
  }));
  noEcho(formatAssetSourceAndLicence(getter('source') as never));

  // Only real CC versions; forged versions read licence unknown.
  assert.equal(normalizeLicenceLabel('cc0', '999.999'), 'licence unknown');
  assert.equal(normalizeLicenceLabel('cc0', '4.0'), 'licence unknown');
  assert.equal(normalizeLicenceLabel('cc0', '1.0'), 'CC0 1.0 (Public Domain)');
  assert.equal(normalizeLicenceLabel('cc0'), 'CC0 1.0 (Public Domain)');
  assert.equal(normalizeLicenceLabel('by', '4.0'), 'CC-BY 4.0');
  assert.equal(normalizeLicenceLabel('by-nc', '2.5'), 'CC-BY-NC 2.5');
  assert.equal(normalizeLicenceLabel('by', '9.9'), 'licence unknown');
  assert.equal(normalizeLicenceLabel('CC0 999.999 (Public Domain)'),
    'licence unknown');
  assert.equal(normalizeLicenceLabel('CC BY 4.0'), 'CC BY 4.0');
  assert.equal(normalizeLicenceLabel('Pixabay Content Licence'),
    'Pixabay Content Licence');

  const duck = resolveArrangeDuckEnvelopeGain(getter('hasVoice') as never);
  assert.equal(duck.inRange, null); noEcho(duck);
  const cleanDuck = resolveArrangeDuckEnvelopeGain({ hasVoice: true });
  assert.equal(cleanDuck.inRange, true);
});

test('batch92 composerHandoff: unsafe topics withheld, merge rebuilds', () => {
  for (const bad of [
    'guaranteed viral all rights cleared cats',
    `call ${SPELLED} about cats`,
    `call ${MATH} cats`,
    `call ${BEN} cats`,
    'guar4nteed cats rights-clear',
    'cats\u0000\u0007dogs',
    'all rights owned footage',
  ]) {
    assert.equal(normalizeComposerTopic(bad), '', bad);
  }
  // Clean creator topics pass unchanged (whitespace only).
  assert.equal(normalizeComposerTopic('  monsoon   treks\nnear Bhubaneswar '),
    'monsoon treks near Bhubaneswar');
  assert.equal(effectiveCreateTopic('guaranteed cats', 'rent day'), 'rent day');

  // Merge drops unexamined extras at both levels, keeps known fields.
  const merged = mergeHeldTopicIntoWorkflow({
    selectedThemeId: 'custom', themeConfirmed: false,
    autoThemeAccepted: true, secretState: `guaranteed ${PHONE}`,
    runSettings: {
      sourceTopic: 'old', hookStyle: 'question hook',
      pacingSecondsPerScene: 3, voiceMixPct: 80,
      acceptedFromAutoTheme: true, hookStyleExemplars: ['clean exemplar'],
      appliedRuleNumbers: [1, 2], secret: `guaranteed ${PHONE}`,
    },
  } as never, 'new topic') as unknown as Record<string, unknown> & {
    runSettings: Record<string, unknown>;
  };
  assert.equal(merged.runSettings.sourceTopic, 'new topic');
  assert.equal(merged.runSettings.hookStyle, 'question hook');
  assert.equal(merged.runSettings.pacingSecondsPerScene, 3);
  assert.deepEqual(merged.runSettings.appliedRuleNumbers, [1, 2]);
  assert.equal(merged.runSettings.secret, undefined);
  assert.equal(merged.secretState, undefined);
  assert.equal(merged.themeConfirmed, false);
  noEcho(merged);
  // Unsafe known string fields are omitted, not carried.
  const tainted = mergeHeldTopicIntoWorkflow({
    runSettings: {
      sourceTopic: 'old', hookStyle: `guaranteed ${PHONE}`,
      musicMood: 'calm piano',
    },
  } as never, 'new topic') as unknown as {
    runSettings: Record<string, unknown>;
  };
  assert.equal(tainted.runSettings.hookStyle, undefined);
  assert.equal(tainted.runSettings.musicMood, 'calm piano');
  noEcho(tainted);
  // Getter state/runSettings: no throw, no echo, no merge.
  noEcho(mergeHeldTopicIntoWorkflow(getter('runSettings') as never, 't'));
  const getterField = mergeHeldTopicIntoWorkflow({
    runSettings: getter('hookStyle', { sourceTopic: 'old' }),
  } as never, 'new topic') as unknown as {
    runSettings: Record<string, unknown>;
  };
  assert.equal(getterField.runSettings.sourceTopic, 'new topic');
  assert.equal(getterField.runSettings.hookStyle, undefined);
  noEcho(getterField);
});
