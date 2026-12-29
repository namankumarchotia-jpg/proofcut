// Batch 101 hunt part 3 — strict guards fail-closed.
// Batch 102: owner defect pins flipped to fixed behaviour
// (briefCrossCheck/captionGrammar/coherenceLint/
// knowledgeBookAggregation owner fixes at source; strict
// guards kept defence-in-depth). In-memory only, fake
// numbers/phones; no network, provider, real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH101_HUNT_QUALITY_SPECS, BATCH101_OWNER_FIXES,
  strictBriefCrossCheckPlan, strictCaptionGrammarPlan,
  strictCoherenceLintPlan, strictKnowledgeBookPlan,
} from './batch101HuntOptions';
import {
  buildReelDisclosureManifest, validateMaterialLicence,
} from './briefCrossCheck';
import {
  auditCaptionGate, captionAlignment, CAPTION_GRAMMARS,
  captionTextSensitive, deriveCaptionFromSpeech,
} from './captionGrammar';
import {
  lintBlocksApproval, matchNouns, plainCoherenceReason,
  rankCandidatesByTagOverlap,
} from './coherenceLint';
import {
  aggregateDistilledProfiles, aggregationTextBlocked, creatorLabel,
} from './knowledgeBookAggregation';

const PHONE = '9876543210';
const DIGIT_PHONE = 'call ৯৮৭৬৫৪৩২১০ drains cash';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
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
];

test('batch101 hunt briefCrossCheck: bad licence never validates, manifest withholds it, getters fail closed; guard blocks', async () => {
  // Batch 102 flip: was valid:true commercial + verbatim export.
  for (const b of [...BAD, DIGIT_PHONE]) {
    assert.equal(validateMaterialLicence({
      source: 'creator', creatorCredit: 'me', licence: b,
      commercialAllowed: true,
    }).valid, false, b);
  }
  const manifest = buildReelDisclosureManifest({
    id: 'r1', title: BAD[0], totalCostUsd: 1, totalCostInr: 80,
    aiDisclosure: {
      usesAiVisuals: true, usesAiVoice: true, voiceCloned: false,
      disclosureText: BAD[3], platformFlags: [BAD[4]],
    },
    costBreakdown: [{ model: BAD[1] }],
    audioVoiceName: BAD[2], audioTrackNote: BAD[6],
    keySourceLabel: BAD[0],
  } as never, [], BAD[0]);
  const text = JSON.stringify(manifest);
  for (const b of [BAD[0], BAD[1], BAD[2], BAD[3], BAD[4], BAD[6]]) {
    assert.ok(!text.includes(b), b);
  }
  noEcho(manifest);
  assert.equal(validateMaterialLicence(getter('source', {
    creatorCredit: 'x', licence: 'CC0', commercialAllowed: true,
  }) as never).valid, false);
  const getterManifest = buildReelDisclosureManifest(
    getter('aiDisclosure', { totalCostUsd: 1, totalCostInr: 1 }) as never,
    [], 'me',
  );
  assert.equal(getterManifest.manifestWithheld, true);
  assert.equal(getterManifest.autoPublishEnabled, false);
  noEcho(getterManifest);

  const good = {
    source: 'creator footage', creatorCredit: 'creator',
    licence: 'Creator Owned', commercialAllowed: true,
    creatorHandle: 'creator', title: 'idle cash',
  };
  assert.notEqual((await strictBriefCrossCheckPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((licence) => ({ ...good, licence })),
    { ...good, licence: DIGIT_PHONE },
    { ...good, title: 'secret hunter2' },
    { ...good, commercialAllowed: 'yes' },
    getter('licence', { ...good }),
  ]) {
    const r = await strictBriefCrossCheckPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch101 hunt captionGrammar: bad set sensitive, aligns 0, derives nothing, gate blocks, bounded, getter fails closed; guard blocks', async () => {
  // Batch 102 flip: was sensitive:false, alignment 1, derived,
  // gate passed, unbounded token result, getter threw echoing.
  const grammar = CAPTION_GRAMMARS.talking_head_finance;
  for (const b of BAD) {
    assert.equal(captionTextSensitive(b), true, b);
    assert.equal(captionAlignment(b, b).score, 0, b);
    assert.equal(deriveCaptionFromSpeech(`${b} monthly now`, grammar), null, b);
    assert.equal(auditCaptionGate({
      caption: b, voiceoverLine: b, grammar, durationSec: 3,
    }).passed, false, b);
  }
  assert.equal(captionTextSensitive(DIGIT_PHONE), true);
  assert.ok(JSON.stringify(
    captionAlignment('cash '.repeat(50_000), 'cash '.repeat(50_000)),
  ).length < 1000);
  const getterGate = auditCaptionGate(getter('caption', {
    voiceoverLine: 'cash drains', grammar,
  }) as never);
  assert.equal(getterGate.passed, false);
  noEcho(getterGate);

  const good = {
    caption: 'idle cash loses value',
    voiceoverLine: 'your idle cash loses value monthly',
    visualDescription: null, durationSec: 3,
  };
  assert.notEqual((await strictCaptionGrammarPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((caption) => ({ ...good, caption })),
    { ...good, caption: DIGIT_PHONE },
    { ...good, voiceoverLine: 'secret hunter2 drains cash' },
    { ...good, durationSec: 999 },
    getter('caption', { ...good }),
  ]) {
    const r = await strictCaptionGrammarPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch101 hunt coherenceLint: bad set never matches/ranks/echoes, forged future report blocks, getter fails closed; guard blocks', async () => {
  // Batch 102 flip: was matched + returned verbatim in
  // tags/title/extra, forged report did not block, getter threw.
  for (const b of BAD) {
    assert.deepEqual(matchNouns([b.split(' ')[0]], [b]), [], b);
    const ranked = rankCandidatesByTagOverlap(
      [{ id: 'a1', tags: [b], title: b, extra: b } as never],
      [b.split(' ')[0]],
    );
    assert.ok(!JSON.stringify(ranked).includes(b), b);
    assert.equal(ranked[0].overlapCount, 0, b);
  }
  const digitRanked = rankCandidatesByTagOverlap(
    [{ id: 'a1', tags: [DIGIT_PHONE], extra: DIGIT_PHONE } as never],
    ['call'],
  );
  assert.ok(!JSON.stringify(digitRanked).includes(DIGIT_PHONE));
  const forged = {
    scenes: [{
      sceneNumber: 1, passed: true,
      results: [{
        rule: 'L1', passed: true, status: 'pass', reason: BAD[0],
      }],
    }],
    allPassed: true, failedRules: [],
    checkedAt: '2999-01-01T00:00:00.000Z',
  };
  assert.equal(lintBlocksApproval(forged as never), true);
  assert.notEqual(
    plainCoherenceReason(forged.scenes[0].results[0] as never), BAD[0]);
  noEcho(plainCoherenceReason(forged.scenes[0].results[0] as never));
  assert.deepEqual(rankCandidatesByTagOverlap(
    [getter('id')] as never, ['cash'],
  ), []);

  const good = {
    noun: 'cash', assetTag: 'cash savings',
    reason: 'matched noun in footage tags',
    checkedAt: new Date().toISOString(), sceneCount: 5,
  };
  assert.notEqual((await strictCoherenceLintPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((assetTag) => ({ ...good, assetTag })),
    { ...good, assetTag: DIGIT_PHONE },
    { ...good, reason: 'secret hunter2 drains cash' },
    { ...good, checkedAt: '2999-01-01T00:00:00.000Z' },
    { ...good, sceneCount: 5000 },
    getter('assetTag', { ...good }),
  ]) {
    const r = await strictCoherenceLintPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch101 hunt knowledgeBookAggregation: bad creators blocked + excluded, label capped, getter fails closed; guard blocks', async () => {
  // Batch 102 flip: was eligible:true echoing creators,
  // unbounded creatorLabel, getter threw echoing.
  const prof = (id: string, label: string) => ({
    id, sourceLabel: label, sourceUrl: '',
    patterns: { avgShotLengthSec: 2, cutsPerMinute: 30, captionStyle: 'bold' },
  });
  const eligibleBad = [BAD[0], BAD[1], BAD[2], BAD[3], BAD[6], BAD[7],
    DIGIT_PHONE];
  for (const b of eligibleBad) {
    assert.equal(aggregationTextBlocked(b), true, b);
    const agg = aggregateDistilledProfiles([
      prof('learned-finance-AAAAAAAAAAA', `${b} — one`),
      prof('learned-finance-BBBBBBBBBBB', `${b}2 — two`),
      prof('learned-finance-CCCCCCCCCCC', 'clean — three'),
    ] as never);
    assert.equal(agg[0].eligibleForPerNicheEntry, false, b);
    assert.ok(!agg[0].creators.includes(b), b);
    noEcho(agg);
  }
  assert.equal(aggregationTextBlocked(BAD[4]), true);
  assert.equal(aggregationTextBlocked(BAD[5]), true);
  assert.equal(creatorLabel('x'.repeat(250_000)), '');
  assert.deepEqual(aggregateDistilledProfiles(
    [getter('id')] as never,
  ), []);

  const good = {
    creatorLabel: 'clean creator', niche: 'finance',
    captionStyle: 'bold captions', profileCount: 12,
  };
  assert.notEqual((await strictKnowledgeBookPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((creatorLabel) => ({ ...good, creatorLabel })),
    { ...good, creatorLabel: DIGIT_PHONE },
    { ...good, captionStyle: 'cl34red drains' },
    { ...good, profileCount: 5000 },
    getter('creatorLabel', { ...good }),
  ]) {
    const r = await strictKnowledgeBookPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch101 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH101_OWNER_FIXES.length, 4);
  assert.match(BATCH101_OWNER_FIXES[0], /^1\. src\/lib\/briefCrossCheck/);
  assert.match(BATCH101_OWNER_FIXES[1], /^2\. src\/lib\/captionGrammar/);
  assert.match(BATCH101_OWNER_FIXES[2], /^3\. src\/lib\/coherenceLint/);
  assert.match(BATCH101_OWNER_FIXES[3],
    /^4\. src\/lib\/knowledgeBookAggregation/);
  assert.deepEqual(BATCH101_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'margay-tail-balance-reveal', 'tamandua-claw-hook-reveal',
    'olm-gill-wave-reveal', 'cacomixtle-ringtail-curl-reveal',
  ]);
  for (const s of BATCH101_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
