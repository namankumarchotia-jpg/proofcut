// Batch 103 hunt part C — defect evidence (owner behaviour
// today) + strict guards fail-closed. In-memory only, fake
// numbers/phones; no network, provider, real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH103_HUNT_QUALITY_SPECS, BATCH103_OWNER_FIXES,
  strictGenerationQualityPlan, strictImprovementSuggestionsPlan,
  strictNicheGeneralityPlan, strictVoiceDirectionPlan,
} from './batch103HuntOptions';
import { buildVoiceDirection, voiceTextBlocked } from './voiceDirection';
import {
  repairCaptionVoiceScenes, spellOutDigitsInVoiceover,
} from './generationQuality';
import {
  detectNicheStake, nicheTextBlocked, planNicheProofCard, resolveNicheId,
} from './nicheGenerality';
import {
  EMPTY_SUGGESTION_STATE, auditSuggestionSignals,
  buildImprovementSuggestions, isValidSuggestionId,
  recordSuggestionDecision, suggestionTextUnsafe,
} from './improvementSuggestions';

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
  'secret_hunter2 drains cash',
  's3cret hunter2 drains cash',
  'tokenabc123 drains cash',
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
// Batch 104 owner fixes flipped the defect pins below (justified:
// voiceDirection/generationQuality/nicheGenerality/
// improvementSuggestions now belt the batch103 owner fold, so the
// whole screened set blocks/withholds; strict guards unchanged).
const VOICE_NICHE_BAD = BAD;
const GEN_IMP_BAD = BAD;

test('batch103 hunt voiceDirection: bad line/style blocked, withheld from TTS; guard blocks', async () => {
  // Batch 104 flip: was voiceTextBlocked false + sourceLine/
  // styleDirection verbatim for TTS; now blocked/withheld whole.
  for (const b of VOICE_NICHE_BAD) {
    assert.equal(voiceTextBlocked(b), true, b);
    const plan = buildVoiceDirection({ lines: [b] });
    assert.ok(!JSON.stringify(plan).includes(b), b);
    assert.deepEqual(plan.lines, [], b);
    assert.equal(plan.directedText, '', b);
    assert.equal(plan.styleDirection, '', b);
    const styled = buildVoiceDirection({
      lines: ['idle cash loses value'], baseStyleDirection: b, topic: b,
    });
    assert.ok(!styled.styleDirection.includes(b), b);
    assert.ok(!JSON.stringify(styled).includes(b), b);
  }
  assert.equal(
    buildVoiceDirection({ lines: [BAD[0]] }).directedText, '');
  assert.equal(
    buildVoiceDirection({ lines: [BAD[5]] }).directedText, '');
  // Unbounded input withheld; throwing getter fails closed
  // generic instead of throwing echoing (batch 104 flip).
  assert.deepEqual(buildVoiceDirection(
    { lines: Array(5000).fill('idle cash') }).lines, []);
  const getterPlan = buildVoiceDirection(
    getter('topic', { lines: ['idle cash'] }) as never);
  assert.deepEqual(getterPlan.lines, []); noEcho(getterPlan);

  const good = {
    line: 'idle cash loses value monthly',
    baseStyleDirection: 'calm, direct delivery',
    topic: 'idle cash', lineCount: 5,
  };
  assert.notEqual((await strictVoiceDirectionPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((line) => ({ ...good, line })),
    { ...good, baseStyleDirection: 'secret_hunter2 drains cash' },
    { ...good, topic: 'cl34red drains cash' },
    { ...good, lineCount: 5000 },
    getter('topic', { ...good }),
  ]) {
    const r = await strictVoiceDirectionPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch103 hunt generationQuality: bad line withheld from spelling/repaired scenes; guard blocks', async () => {
  // Batch 104 flip: guaranteeing/cl34red/injection were verbatim
  // (unrepaired:false); now the whole set withholds, unrepaired.
  for (const b of BAD) {
    assert.equal(spellOutDigitsInVoiceover(b).text, '', b);
    assert.equal(spellOutDigitsInVoiceover(b).unrepaired, true, b);
    const repaired = repairCaptionVoiceScenes([{
      sceneNumber: 1, voiceoverLine: b, onScreenCaption: b,
      durationSec: 3, visualDescription: b,
    }] as never);
    assert.equal(repaired.scenes[0]?.voiceoverLine, '', b);
    assert.equal(repaired.scenes[0]?.onScreenCaption, '', b);
    assert.equal(
      (repaired.scenes[0] as { visualDescription?: string })
        ?.visualDescription, '', b);
    assert.ok(!JSON.stringify(repaired).includes(b), b);
  }
  assert.equal(spellOutDigitsInVoiceover(DIGIT_PHONE).text, '');
  assert.deepEqual(repairCaptionVoiceScenes(
    Array(5000).fill({
      sceneNumber: 1, voiceoverLine: 'idle cash',
      onScreenCaption: 'idle cash', durationSec: 3,
    }) as never).scenes, []);
  // Throwing scene getter fails closed generic (batch 104 flip:
  // was assert.throws echoing the phone).
  const scene = getter('voiceoverLine', { sceneNumber: 1, durationSec: 3 });
  const getterRepair = repairCaptionVoiceScenes([scene] as never);
  assert.deepEqual(getterRepair.scenes, []); noEcho(getterRepair);

  const good = {
    voiceoverLine: 'idle cash loses value monthly',
    onScreenCaption: 'idle cash', visualDescription: 'a quiet desk',
    sceneCount: 5, durationSec: 3,
  };
  assert.notEqual(
    (await strictGenerationQualityPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((voiceoverLine) => ({ ...good, voiceoverLine })),
    { ...good, onScreenCaption: 'tokenabc123 drains cash' },
    { ...good, visualDescription: 's3cret hunter2 drains cash' },
    { ...good, sceneCount: 5000 },
    getter('voiceoverLine', { ...good }),
  ]) {
    const r = await strictGenerationQualityPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch103 hunt nicheGenerality: bad detail unmeasured, mints no proof spec; guard blocks', async () => {
  // Batch 104 flip: was nicheTextBlocked false, stake score 1,
  // proof_spec_ready verbatim incl. digit-script phone.
  for (const b of VOICE_NICHE_BAD) {
    assert.equal(nicheTextBlocked(b), true, b);
    const detail = `${b} paid 5000 rupees rent`;
    const stake = detectNicheStake('finance', detail);
    assert.equal(stake.hasStake, false, b);
    assert.equal(stake.score, 0, b);
    assert.ok(!JSON.stringify(stake).includes(b), b);
    const card = planNicheProofCard('finance', detail);
    assert.equal(card.kind, 'honest_placeholder', b);
    assert.ok(!JSON.stringify(card).includes(b), b);
    assert.equal(resolveNicheId(`finance ${b}`), null, b);
  }

  const good = {
    niche: 'finance', buyerDetail: 'paid 5000 rupees rent',
    topic: 'idle cash', asOfDate: '2026-12-15',
  };
  assert.notEqual((await strictNicheGeneralityPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((buyerDetail) => ({ ...good, buyerDetail })),
    { ...good, topic: 'secret_hunter2 drains cash' },
    { ...good, asOfDate: '2999-01-01' },
    getter('buyerDetail', { ...good }),
  ]) {
    const r = await strictNicheGeneralityPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch103 hunt improvementSuggestions: bad text unsafe/invalid, never persists or suggests; guard blocks', async () => {
  // Batch 104 flip: was unsafe false, valid id, persisted
  // accepted, provider suggestion verbatim, audit blocks [].
  for (const b of GEN_IMP_BAD) {
    assert.equal(suggestionTextUnsafe(b), true, b);
    assert.equal(isValidSuggestionId(b), false, b);
    assert.deepEqual(
      recordSuggestionDecision(EMPTY_SUGGESTION_STATE, b, 'accepted')
        .accepted, [], b);
    const feed = buildImprovementSuggestions({
      runs: [],
      providers: [{ id: b, name: b, status: 'Failed', detail: b }],
    } as never);
    assert.ok(!JSON.stringify(feed).includes(b), b);
    assert.ok(auditSuggestionSignals({
      runs: [],
      uploadDrafts: [{
        id: b, title: b, status: 'blocked', lintPassed: false,
      }],
    } as never).blocks.length > 0, b);
  }
  assert.equal(suggestionTextUnsafe(DIGIT_PHONE), true);
  assert.equal(isValidSuggestionId(DIGIT_PHONE), false);
  assert.deepEqual(recordSuggestionDecision(
    EMPTY_SUGGESTION_STATE, DIGIT_PHONE, 'accepted').accepted, []);
  // Throwing getter fails closed generic (batch 104 flip).
  const getterFeed = buildImprovementSuggestions(
    getter('uploadDrafts', { runs: [] }) as never);
  noEcho(getterFeed);

  const good = {
    suggestionId: 'repair-hook:1', providerName: 'primary provider',
    uploadTitle: 'idle cash draft', runCount: 5,
  };
  assert.notEqual(
    (await strictImprovementSuggestionsPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((suggestionId) => ({ ...good, suggestionId })),
    { ...good, providerName: 'secret_hunter2 drains cash' },
    { ...good, uploadTitle: 'cl34red drains cash' },
    { ...good, runCount: 5000 },
    getter('suggestionId', { ...good }),
  ]) {
    const r = await strictImprovementSuggestionsPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch103 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH103_OWNER_FIXES.length, 4);
  assert.match(BATCH103_OWNER_FIXES[0], /^1\. src\/lib\/voiceDirection/);
  assert.match(BATCH103_OWNER_FIXES[1], /^2\. src\/lib\/generationQuality/);
  assert.match(BATCH103_OWNER_FIXES[2], /^3\. src\/lib\/nicheGenerality/);
  assert.match(
    BATCH103_OWNER_FIXES[3], /^4\. src\/lib\/improvementSuggestions/);
  assert.deepEqual(BATCH103_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'onager-ear-flick-reveal', 'pudu-forest-step-reveal',
    'serow-cliff-step-reveal', 'gerenuk-neck-stretch-reveal',
  ]);
  for (const s of BATCH103_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
