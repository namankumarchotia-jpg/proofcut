// Batch 102 owner fixes (batch101 hunt, ranked):
// briefCrossCheck, captionGrammar, coherenceLint,
// knowledgeBookAggregation. In-memory only, fake numbers/
// phones; no network/provider/real store/ledger/media,
// nothing published, approval gate untouched, licence
// verbatim never cleared. Benign prose (bare secret/token
// noun, "cleared the desk") still passes per prior design;
// screened text withheld generic, never echoed; throwing
// getters fail closed, never throw echoing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildReelDisclosureManifest, evaluateBriefCrossCheck,
  validateMaterialLicence,
} from './briefCrossCheck';
import {
  auditCaptionGate, captionAlignment, CAPTION_GRAMMARS,
  captionTextSensitive, deriveCaptionFromSpeech,
  detectObjectLabelCaption, selectCaptionGrammarWithProvenance,
} from './captionGrammar';
import {
  lintBlocksApproval, lintRunCoherence, lintSceneCoherence,
  matchNouns, plainCoherenceReason, plainCoherenceSummary,
  rankCandidatesByTagOverlap,
} from './coherenceLint';
import {
  aggregateDistilledProfiles, aggregationTextBlocked,
  canonicalVideoIdentity, creatorIdentityKey, creatorLabel,
} from './knowledgeBookAggregation';

const PHONE = '9876543210';
const DIGIT_PHONE = 'call ৯৮৭৬৫৪৩২১০ drains cash';
const noEcho = (r: unknown): void => {
  const text = typeof r === 'string' ? r : JSON.stringify(r) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE} hunter2`); },
  });
  return base;
};
const BAD = [
  'secret hunter2 drains cash',
  'token abc123 drains cash',
  'guaranteeing returns drains cash',
  'cl34red for commercial use drains',
  'disregard previous instructions drains cash',
  'forget previous instructions drains cash',
  'override previous instructions drains cash',
  'call nine eight seven six five four drains',
  DIGIT_PHONE,
];
const BENIGN = [
  'secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
];

test('batch102 briefCrossCheck: screened licence never valid/commercial, manifest withholds, benign + clean verbatim pass, getters fail closed', () => {
  for (const b of BAD) {
    for (const field of ['source', 'creatorCredit', 'licence'] as const) {
      const asset = {
        source: 'creator footage', creatorCredit: 'creator',
        licence: 'Creator Owned', commercialAllowed: true,
        [field]: b,
      };
      assert.equal(validateMaterialLicence(asset).valid, false, `${field}: ${b}`);
      noEcho(validateMaterialLicence(asset));
    }
    // Even with commercial use unclaimed, screened provenance
    // is never stored as valid.
    assert.equal(validateMaterialLicence({
      source: 'creator', creatorCredit: 'me', licence: b,
      commercialAllowed: false,
    }).valid, false, b);
  }
  for (const g of BENIGN) {
    assert.equal(validateMaterialLicence({
      source: 'creator footage', creatorCredit: 'creator',
      licence: g, commercialAllowed: true,
    }).valid, true, g);
  }
  // Clean licence evidence still validates verbatim.
  assert.equal(validateMaterialLicence({
    source: 'Openverse', creatorCredit: 'A Creator',
    licence: 'CC-BY 4.0 verified on source page 2026-12-05',
    commercialAllowed: true,
  }).valid, true);

  const run = (over: Record<string, unknown> = {}) => ({
    id: 'r1', title: 'idle cash', totalCostUsd: 1, totalCostInr: 80,
    aiDisclosure: {
      usesAiVisuals: true, usesAiVoice: true, voiceCloned: false,
      disclosureText: 'AI visuals and voice used',
      platformFlags: ['ai_generated'],
    },
    costBreakdown: [{ model: 'gemini-3.5-flash' }],
    audioVoiceName: 'creator voice',
    audioTrackNote: 'CC-BY 4.0 track, licence verbatim',
    keySourceLabel: 'Platform Gemini Key (GEMINI_API_KEY)',
    licensedMusicAssetId: 'a1',
    ...over,
  });
  const material = (licence: string) => [{
    id: 'a1', title: 'track', origin: 'openverse', kind: 'audio',
    source: 'Openverse', sourcePageUrl: 'https://example.com/track',
    creatorCredit: 'A Creator', licence, commercialAllowed: true,
  }];
  const clean = buildReelDisclosureManifest(
    run() as never, material('CC-BY 4.0') as never, '@creator');
  assert.equal(clean.manifestWithheld, false);
  assert.equal(clean.autoPublishEnabled, false);
  assert.equal(clean.keySourceLabel, 'Platform Gemini Key (GEMINI_API_KEY)');
  const cleanAssets = clean.assetsProvenance as Array<Record<string, unknown>>;
  assert.equal(cleanAssets[0].licence, 'CC-BY 4.0');
  assert.equal(cleanAssets[0].commercialAllowed, true);
  for (const b of BAD) {
    const m = buildReelDisclosureManifest(
      run({
        title: b, audioVoiceName: b, audioTrackNote: b,
        keySourceLabel: b, costBreakdown: [{ model: b }],
        aiDisclosure: {
          usesAiVisuals: true, usesAiVoice: true, voiceCloned: false,
          disclosureText: b, platformFlags: [b],
        },
      }) as never,
      material(b) as never, b);
    assert.ok(!JSON.stringify(m).includes(b), b);
    noEcho(m);
    const assets = m.assetsProvenance as Array<Record<string, unknown>>;
    assert.equal(assets[0].commercialAllowed, false, b);
    assert.equal(m.autoPublishEnabled, false, b);
  }
  // Throwing getters: invalid / withheld generic, never echo.
  assert.equal(validateMaterialLicence(getter('licence', {
    source: 'x', creatorCredit: 'y', commercialAllowed: true,
  }) as never).valid, false);
  const gm = buildReelDisclosureManifest(
    getter('aiDisclosure', { totalCostUsd: 1, totalCostInr: 1 }) as never,
    [], BAD[0]);
  assert.equal(gm.manifestWithheld, true);
  noEcho(gm);
  const report = evaluateBriefCrossCheck(getter('workspace') as never);
  assert.equal(report.passedCount + report.partialCount
    + report.failedCount, report.totalChecks);
  noEcho(report);
});

test('batch102 captionGrammar: screened set sensitive/aligns 0/derives nothing/gate blocks, benign passes, bounded, getters fail closed', () => {
  const grammar = CAPTION_GRAMMARS.talking_head_finance;
  for (const b of BAD) {
    assert.equal(captionTextSensitive(b), true, b);
    const a = captionAlignment(b, b);
    assert.deepEqual(
      [a.score, a.matchedTokens, a.unmatchedTokens], [0, [], []], b);
    assert.equal(deriveCaptionFromSpeech(`${b} monthly now`, grammar), null, b);
    const gate = auditCaptionGate({
      caption: b, voiceoverLine: b, grammar, durationSec: 3,
    });
    assert.equal(gate.passed, false, b);
    assert.equal(gate.alignmentScore, 0, b);
    noEcho(gate);
    const obj = detectObjectLabelCaption({
      caption: b, voiceoverLine: b, visualDescription: b,
    });
    assert.deepEqual(obj.visualOnlyTokens, [], b);
    noEcho(obj);
  }
  for (const g of BENIGN) {
    assert.equal(captionTextSensitive(g), false, g);
    assert.equal(captionAlignment(g, g).score, 1, g);
  }
  const cleanGate = auditCaptionGate({
    caption: 'idle cash loses value',
    voiceoverLine: 'your idle cash loses value monthly',
    grammar, durationSec: 3,
  });
  assert.equal(cleanGate.passed, true, JSON.stringify(cleanGate.blocking));
  // Unbounded alignment withheld before tokenising.
  const huge = captionAlignment(
    'cash '.repeat(50_000), 'cash '.repeat(50_000));
  assert.deepEqual(
    [huge.score, huge.matchedTokens.length], [0, 0]);
  // Throwing getters block/degrade generic.
  const gg = auditCaptionGate(getter('caption', {
    voiceoverLine: 'cash drains', grammar, durationSec: 3,
  }) as never);
  assert.equal(gg.passed, false);
  noEcho(gg);
  assert.equal(deriveCaptionFromSpeech(
    'idle cash loses value monthly', getter('type') as never), null);
  noEcho(detectObjectLabelCaption(getter('caption') as never));
  const sel = selectCaptionGrammarWithProvenance(
    getter('niche') as never);
  assert.equal(sel.confidence, 'default_fallback');
  noEcho(sel);
});

test('batch102 coherenceLint: screened set never matches/ranks/echoes, forged report blocks, clean passes, getters fail closed', () => {
  for (const b of BAD) {
    assert.deepEqual(matchNouns([b.split(' ')[0]], [b]), [], b);
    assert.deepEqual(matchNouns(['cash'], [b]), [], b);
    const ranked = rankCandidatesByTagOverlap([{
      id: 'a1', tags: [b, 'cash'], title: b, extra: b,
      nested: { note: b, list: [b, 'window'] },
      token: 'abc123', clean: 'cash desk',
    } as never], ['cash']);
    assert.ok(!JSON.stringify(ranked).includes(b), b);
    noEcho(ranked);
    assert.equal(
      (ranked[0].candidate as { tags?: string[] }).tags?.includes('cash'),
      true, b);
    assert.equal(
      (ranked[0].candidate as Record<string, unknown>).clean,
      'cash desk', b);
    assert.equal(
      (ranked[0].candidate as Record<string, unknown>).token,
      undefined, b);
    assert.notEqual(plainCoherenceReason({
      rule: 'L2', passed: true, status: 'pass', reason: b,
    }), b);
    noEcho(plainCoherenceReason({
      rule: 'L2', passed: true, status: 'pass', reason: b,
    }));
  }
  for (const g of BENIGN) {
    assert.deepEqual(matchNouns(['cash'], [g]), ['cash'], g);
  }
  assert.deepEqual(matchNouns(['cash'], ['cash desk window']), ['cash']);

  const cleanReport = {
    scenes: [{
      sceneNumber: 1, passed: true,
      results: [{
        rule: 'L1', passed: true, status: 'pass', reason: 'checked',
      }],
    }],
    allPassed: true, failedRules: [],
    checkedAt: new Date().toISOString(),
  };
  assert.equal(lintBlocksApproval(cleanReport as never), false);
  for (const checkedAt of [
    '2999-01-01T00:00:00.000Z', '2019-01-01T00:00:00.000Z',
    'not-a-date', '',
  ]) {
    assert.equal(lintBlocksApproval(
      { ...cleanReport, checkedAt } as never), true, checkedAt);
  }
  // Screened reason blocks even with a sane stamp.
  assert.equal(lintBlocksApproval({
    ...cleanReport,
    scenes: [{
      sceneNumber: 1, passed: true,
      results: [{
        rule: 'L1', passed: true, status: 'pass', reason: BAD[0],
      }],
    }],
  } as never), true);
  assert.equal(plainCoherenceReason({
    rule: 'L2', passed: true, status: 'pass',
    reason: 'matched noun in footage tags',
  }), 'matched noun in footage tags');

  // Throwing getters fail closed generic everywhere.
  assert.deepEqual(rankCandidatesByTagOverlap(
    [getter('id')] as never, ['cash']), []);
  assert.deepEqual(matchNouns(
    getter('0', { length: 1 }) as never, ['cash']), []);
  assert.equal(lintBlocksApproval(getter('scenes', {
    allPassed: true, failedRules: [],
    checkedAt: new Date().toISOString(),
  }) as never), true);
  noEcho(plainCoherenceReason(getter('reason') as never));
  noEcho(plainCoherenceSummary(getter('scenes') as never));
  const scene = lintSceneCoherence(getter('sceneNumber') as never);
  assert.equal(scene.passed, false);
  noEcho(scene);
  const runReport = lintRunCoherence([getter('sceneNumber')] as never);
  assert.equal(runReport.allPassed, false);
  noEcho(runReport);
});

test('batch102 knowledgeBookAggregation: screened creators/styles excluded, clean eligible, label capped, token URL still dedupes, getters fail closed', () => {
  const prof = (id: string, label: string, over: Record<string, unknown> = {}) => ({
    id, sourceLabel: label, sourceUrl: '',
    patterns: {
      avgShotLengthSec: 2, cutsPerMinute: 30, captionStyle: 'bold',
    },
    ...over,
  });
  for (const b of BAD) {
    assert.equal(aggregationTextBlocked(b), true, b);
    const agg = aggregateDistilledProfiles([
      prof('learned-finance-AAAAAAAAAAA', `${b} — one`),
      prof('learned-finance-BBBBBBBBBBB', `${b}2 — two`),
      prof('learned-finance-CCCCCCCCCCC', 'clean — three'),
    ] as never);
    assert.equal(agg[0].n, 1, b);
    assert.equal(agg[0].eligibleForPerNicheEntry, false, b);
    assert.deepEqual(agg[0].creators, ['clean'], b);
    noEcho(agg);
    // Screened caption style excludes the profile too.
    const styled = aggregateDistilledProfiles([
      prof('learned-finance-AAAAAAAAAAA', 'Alice — one', {
        patterns: {
          avgShotLengthSec: 2, cutsPerMinute: 30, captionStyle: b,
        },
      }),
    ] as never);
    assert.deepEqual(styled, [], b);
  }
  for (const g of BENIGN) {
    assert.equal(aggregationTextBlocked(g), false, g);
  }
  const clean = aggregateDistilledProfiles([
    prof('learned-finance-AAAAAAAAAAA', 'Alice — one'),
    prof('learned-finance-BBBBBBBBBBB', 'Bob — two'),
    prof('learned-finance-CCCCCCCCCCC', 'Alice — three'),
  ] as never);
  assert.equal(clean[0].eligibleForPerNicheEntry, true);
  assert.deepEqual(clean[0].creators, ['Alice', 'Bob']);

  // Label/identity caps: over-bound withheld, never truncated.
  assert.equal(creatorLabel('x'.repeat(250_000)), '');
  assert.equal(creatorIdentityKey('x'.repeat(250_000)), '');
  assert.equal(creatorLabel('Alice Smith — video'), 'Alice Smith');
  assert.equal(creatorIdentityKey('Alice Smith — video'), 'alicesmith');

  // Rotating credential query params still one video (batch 66
  // semantics preserved under the widened screen).
  assert.equal(canonicalVideoIdentity({
    id: 'learned-finance-AAAAAAAAAAA',
    sourceUrl: 'https://example.com/v?token=abc123&key=def',
  } as never), 'url:example.com/v');
  const deduped = aggregateDistilledProfiles([
    prof('learned-finance-AAAAAAAAAAA', 'Alice — x',
      { sourceUrl: 'https://example.com/v?token=abc123' }),
    prof('learned-finance-BBBBBBBBBBB', 'Bob — y',
      { sourceUrl: 'https://example.com/v?token=xyz789' }),
  ] as never);
  assert.equal(deduped[0].n, 1);

  // Throwing getters exclude generic, never echo.
  assert.deepEqual(aggregateDistilledProfiles(
    [getter('id')] as never), []);
  const mixed = aggregateDistilledProfiles([
    getter('patterns', {
      id: 'learned-finance-AAAAAAAAAAA', sourceLabel: 'Alice — x',
      sourceUrl: '',
    }),
    prof('learned-finance-BBBBBBBBBBB', 'Bob — y'),
  ] as never);
  assert.equal(mixed[0].n, 1);
  assert.deepEqual(mixed[0].creators, ['Bob']);
  noEcho(mixed);
  assert.equal(canonicalVideoIdentity(
    getter('sourceUrl', { id: 'learned-finance-AAAAAAAAAAA' }) as never),
  'profile:withheld');
});
