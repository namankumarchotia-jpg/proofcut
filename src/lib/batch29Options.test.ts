import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  auditDistilledEvidence, canonicalVideoIdentity, createStrictRepairAllocator,
  strictIsoDate, strictMatchSentenceVisual, strictMatchTrendSound, strictNightLuminance,
} from './batch29Options';
import { createRepairAllocator } from './repairAllocation';
import { cosineSimilarity, matchSentenceVisual, scoreCandidate } from './stockSemanticMatch';
import { matchTrendSound } from './trendSoundMatch';
import { aggregateDistilledProfiles } from './knowledgeBookAggregation';
import { auditNightLuminance } from './nightLuminance';
import type { LearnedEditingStyle } from './videoLearning';

// Batch 29 piece E — dry fixtures only; no network/quota/publish.
// Each block pins a probed defect from docs/batch29-new-options.md.

describe('createStrictRepairAllocator (NaN quota grants forever)', () => {
  it('source now denies NaN cap/remaining (batch30); strict blocks too, spends nothing', () => {
    let legacySpends = 0;
    const legacy = createRepairAllocator({
      remainingInCap: () => NaN,
      spendGeneration: () => { legacySpends++; return { allowed: true, disclosure: 'ok' }; },
      stanceGate: true, caps: { stance: NaN },
    });
    assert.equal(legacy.trySpend('stance').allowed, false);
    assert.equal(legacy.trySpend('stance').allowed, false);
    assert.equal(legacy.trySpend('stance').allowed, false);
    assert.equal(legacySpends, 0);
    assert.match(legacy.summary(), /latched/);

    let spends = 0;
    const strict = createStrictRepairAllocator({
      remainingInCap: () => NaN,
      spendGeneration: () => { spends++; return { allowed: true, disclosure: 'ok' }; },
      stanceGate: true, caps: { stance: NaN },
    });
    assert.equal(strict.verdict, 'block');
    assert.equal(strict.trySpend('stance').allowed, false);
    assert.equal(spends, 0);
  });
  it('blocks Infinity cap, corrupt remaining, truthy allowed; latches', () => {
    const inf = createStrictRepairAllocator({
      remainingInCap: () => 5, spendGeneration: () => ({ allowed: true, disclosure: 'ok' }),
      stanceGate: false, caps: { originality: Infinity },
    });
    assert.equal(inf.trySpend('originality').allowed, false);

    let spends = 0;
    const corrupt = createStrictRepairAllocator({
      remainingInCap: () => NaN,
      spendGeneration: () => { spends++; return { allowed: true, disclosure: 'ok' }; },
      stanceGate: true,
    });
    assert.equal(corrupt.trySpend('stance').allowed, false);
    assert.equal(spends, 0);

    const truthy = createStrictRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: 'yes' as unknown as boolean, disclosure: 'ok' }),
      stanceGate: true,
    });
    assert.equal(truthy.trySpend('stance').allowed, false);
    assert.equal(truthy.trySpend('stance').allowed, false); // latched
    assert.match(truthy.summary(), /latched/);
  });
  it('clean allocator keeps legacy priority/reserve semantics', () => {
    let remaining = 3;
    const a = createStrictRepairAllocator({
      remainingInCap: () => remaining,
      spendGeneration: () => { remaining--; return { allowed: true, disclosure: 'slot' }; },
      stanceGate: true,
    });
    assert.equal(a.verdict, 'pass');
    // Originality may not draw the stance+first-second reserve (3).
    assert.equal(a.trySpend('originality').allowed, false);
    assert.equal(a.trySpend('stance').allowed, true);
    assert.equal(a.spent('stance'), 1);
    assert.equal(a.trySpend('nope' as never).allowed, false);
  });
});

describe('strictMatchSentenceVisual (duplicate-id licence mix-up)', () => {
  const need = { sentence: 'red car road', concreteNouns: ['car'] };
  const dup = [
    { id: 'dup', title: 'car road', rung: 'stock' as const, tags: ['car', 'road'], licence: 'CC BY-NC', source: 'first' },
    { id: 'dup', title: 'unrelated banana', rung: 'stock' as const, tags: ['banana'], licence: 'CC0', source: 'second' },
  ];
  it('source now makes duplicates ineligible, no mixed pick (batch30); strict blocks', () => {
    const legacy = matchSentenceVisual(need, dup, { mode: 'personal' });
    assert.equal(legacy.pick, null);
    assert.ok(legacy.ranked.every((r) => !r.eligible && /duplicate candidate id/.test(r.ineligibleReason ?? '')));
    const strict = strictMatchSentenceVisual(need, dup, { mode: 'personal' });
    assert.equal(strict.verdict, 'block');
    assert.equal(strict.result, null);
    assert.equal(strict.autoPublish, false);
  });
  it('blocks NaN embedding, negative floor, stopword noun', () => {
    assert.equal(cosineSimilarity([NaN], [1]), null);
    const nanScore = scoreCandidate(
      { sentence: 'car', embedding: [NaN] },
      { id: 'x', title: 'car', rung: 'stock', tags: ['car'], licence: 'CC0', source: 's', embedding: [1] },
    );
    assert.ok(Number.isFinite(nanScore.relevance));
    assert.equal(nanScore.eligible, false);
    assert.equal(nanScore.embeddingUsed, false);
    assert.equal(strictMatchSentenceVisual(
      { sentence: 'car', embedding: [NaN] },
      [{ id: 'x', title: 'car', rung: 'stock', tags: ['car'], licence: 'CC0', source: 's', embedding: [1] }],
    ).verdict, 'block');
    const irrelevant = [{ id: 'x', title: 'car', rung: 'stock' as const, tags: ['car'], licence: 'CC0', source: 's' }];
    assert.equal(matchSentenceVisual({ sentence: 'quantum banana' }, irrelevant, { stockFloor: -1 }).pick, null);
    assert.equal(strictMatchSentenceVisual({ sentence: 'quantum banana' }, irrelevant, { stockFloor: -1 }).verdict, 'block');
    assert.equal(strictMatchSentenceVisual({ sentence: 'car', concreteNouns: ['the'] }, irrelevant).verdict, 'block');
  });
  it('clean match delegates and pick identity agrees', () => {
    const r = strictMatchSentenceVisual(need, [dup[0]], { mode: 'personal' });
    assert.equal(r.verdict, 'pass');
    assert.equal(r.result?.pick?.title, 'car road');
    assert.equal(r.result?.pick?.licence, 'CC BY-NC');
    assert.equal(r.approvalStatus, 'pending_creator_approval');
  });
});

describe('strictMatchTrendSound (stale trend bonus / future attestation)', () => {
  const track = {
    id: 't1', title: 'calm finance', lane: 'licensed_library' as const, licence: 'CC0',
    bpm: 120, moodTags: ['calm'], nicheTags: ['finance'], energy: 0.5, durationSec: 60,
    trendClaim: { claim: 'trending', source: 'chart', platform: 'IG', observedAt: '2020-01-01' },
  };
  const req = { niche: 'finance', moodTags: ['calm'], targetBpm: 120, durationSec: 30 };
  it('source now rejects NaN freshness, no bonus (batch30); strict blocks', () => {
    const legacy = matchTrendSound(req, [track], { asOfDate: '2026-12-14', trendFreshnessDays: NaN });
    assert.equal(legacy.ok, false);
    assert.equal(legacy.matches.length, 0);
    assert.equal(legacy.recommendation, null);
    assert.equal(strictMatchTrendSound(req, [track], { asOfDate: '2026-12-14', trendFreshnessDays: NaN }).verdict, 'block');
    const stale = strictMatchTrendSound(req, [track], { asOfDate: '2026-12-14' });
    assert.equal(stale.result?.matches[0].breakdown.trendBonus, 0);
    assert.equal(stale.result?.matches[0].trendStatus, 'stale_evidence');
  });
  it('blocks negative fitFloor, impossible/future dates, corrupt beats/energy', () => {
    const zeroFit = { ...track, trendClaim: null, moodTags: [], nicheTags: ['zzz'], bpm: null, energy: null };
    assert.equal(matchTrendSound({ niche: 'finance' }, [zeroFit], { fitFloor: -1 }).recommendation, null);
    assert.equal(strictMatchTrendSound({ niche: 'finance' }, [zeroFit], { fitFloor: -1 }).verdict, 'block');
    assert.equal(strictIsoDate('2026-02-31'), null);
    assert.equal(strictIsoDate('2026-02-28'), '2026-02-28');
    const impossible = { ...track, trendClaim: { claim: 'trending', source: 's', platform: 'IG', observedAt: '2026-02-31' } };
    assert.equal(matchTrendSound(req, [impossible], { asOfDate: '2026-03-05' }).matches[0].trendStatus, 'claim_rejected_no_evidence');
    assert.equal(matchTrendSound(req, [impossible], { asOfDate: '2026-03-05' }).matches[0].breakdown.trendBonus, 0);
    assert.equal(strictMatchTrendSound(req, [impossible], { asOfDate: '2026-03-05' }).verdict, 'block');
    const future = {
      id: 'p', title: 'x', lane: 'platform_audio_library' as const, nicheTags: ['finance'],
      attestation: { platform: 'IG', attestedAt: '2999-01-01' },
    };
    const personal = { niche: 'finance', mode: 'personal' as const, requireCommercial: false };
    assert.equal(matchTrendSound(personal, [future], { asOfDate: '2026-12-14' }).matches.length, 0);
    assert.equal(strictMatchTrendSound(personal, [future], { asOfDate: '2026-12-14' }).verdict, 'block');
    assert.equal(strictMatchTrendSound(req, [{ ...track, energy: 99 }], {}).verdict, 'block');
    assert.equal(strictMatchTrendSound(req, [{ ...track, beatTimesSec: [-5, 10, 2, 2, 999], dropSec: -3 }], {}).verdict, 'block');
    assert.equal(strictMatchTrendSound(req, [track], { maxResults: NaN }).verdict, 'block');
  });
  it('clean catalogue delegates with approval gate intact', () => {
    const r = strictMatchTrendSound(req, [{ ...track, trendClaim: null, beatTimesSec: [0, 0.5, 1] }], { asOfDate: '2026-12-14' });
    assert.equal(r.verdict, 'pass');
    assert.equal(r.result?.recommendation?.trackId, 't1');
    assert.equal(r.result?.autoPublish, false);
  });
});

describe('auditDistilledEvidence (n inflation / one-creator niche)', () => {
  const prof = (id: string, url: string, label: string, shot: number, cuts: number): LearnedEditingStyle => ({
    id, sourceUrl: url, sourceLabel: label, analyzedAt: '2026-12-14', model: 'dry',
    patterns: {
      avgShotLengthSec: shot, cutsPerMinute: cuts, pacing: 'medium', transitions: [],
      captionStyle: 'karaoke', captionAnimation: '', effects: [], musicSync: 'on-beat',
      colorLook: '', hookStyle: '', structure: [], strengths: [], replicate: [],
    },
  });
  it('source now counts one video x3 URL forms as n=1, ineligible (batch30); strict excludes', () => {
    const profiles = [
      prof('learned-finance-AAAAAAAAAAA', 'https://youtube.com/watch?v=AAAAAAAAAAA', 'A — x', 2, 30),
      prof('learned-finance-BBBBBBBBBBB', 'https://www.youtube.com/watch?v=AAAAAAAAAAA&utm_source=z', 'A — x', 2, 30),
      prof('learned-finance-CCCCCCCCCCC', 'https://youtu.be/AAAAAAAAAAA', 'A — x', 2, 30),
    ];
    const legacy = aggregateDistilledProfiles(profiles);
    assert.equal(legacy[0].n, 1);
    assert.equal(legacy[0].eligibleForPerNicheEntry, false);
    const strict = auditDistilledEvidence(profiles);
    assert.equal(strict.evidence[0].n, 1);
    assert.equal(strict.evidence[0].eligibleForPerNicheEntry, false);
    assert.equal(strict.excluded.length, 2);
    assert.equal(canonicalVideoIdentity(profiles[1]), 'yt:AAAAAAAAAAA');
  });
  it('corrupt figures and empty creator never count; one creator != niche', () => {
    const corrupt = auditDistilledEvidence([
      prof('learned-finance-AAAAAAAAAAA', '', 'A — x', 2, 30),
      prof('learned-finance-BBBBBBBBBBB', '', 'A — y', NaN, Infinity),
      prof('learned-finance-CCCCCCCCCCC', '', ' — z', -5, -10),
    ]);
    assert.equal(corrupt.evidence[0].n, 1);
    assert.equal(corrupt.excluded.length, 2);

    const oneCreator = auditDistilledEvidence([
      prof('learned-finance-AAAAAAAAAAA', '', 'A — x', 2, 30),
      prof('learned-finance-BBBBBBBBBBB', '', 'A — y', 3, 20),
      prof('learned-finance-CCCCCCCCCCC', '', 'A — z', 4, 15),
    ]);
    assert.equal(oneCreator.evidence[0].n, 3);
    assert.equal(oneCreator.evidence[0].singleCreatorPattern, true);
    assert.equal(oneCreator.evidence[0].eligibleForPerNicheEntry, false);

    const twoCreators = auditDistilledEvidence([
      prof('learned-finance-AAAAAAAAAAA', '', 'A — x', 2, 30),
      prof('learned-finance-BBBBBBBBBBB', '', 'B — y', 3, 20),
      prof('learned-finance-CCCCCCCCCCC', '', 'A — z', 4, 15),
    ]);
    assert.equal(twoCreators.verdict, 'pass');
    assert.equal(twoCreators.evidence[0].eligibleForPerNicheEntry, true);
    assert.equal(twoCreators.evidence[0].distinctCreators, 2);
  });
});

describe('strictNightLuminance (pass with unmeasured share)', () => {
  it('source now fails zero/Infinity duration and dupes, no NaN share (batch30)', () => {
    const zero = auditNightLuminance([{ sceneNumber: 1, durationSec: 0, meanLuminance: 0.1, source: 'frame_sample' }]);
    assert.equal(zero.verdict, 'fail');
    assert.equal(zero.brightShare, null);
    const inf = auditNightLuminance([{ sceneNumber: 1, durationSec: Infinity, meanLuminance: 0.9, source: 'frame_sample' }]);
    assert.equal(inf.verdict, 'fail');
    assert.doesNotMatch(inf.disclosure, /NaN/);
    const dupe = auditNightLuminance([
      { sceneNumber: 1, durationSec: 10, meanLuminance: 0.9, source: 'frame_sample' },
      { sceneNumber: 1, durationSec: 10, meanLuminance: 0.1, source: 'frame_sample' },
    ]);
    assert.equal(dupe.brightShare, null);
    assert.equal(dupe.verdict, 'fail');
    const invented = auditNightLuminance([
      { sceneNumber: 1, durationSec: 10, meanLuminance: 0.1, source: 'invented' as never },
    ]);
    assert.equal(invented.verdict, 'fail');
    assert.equal(invented.measured, false);
  });
  it('strict blocks each corrupt shape and missing expected scenes', () => {
    assert.equal(strictNightLuminance([{ sceneNumber: 1, durationSec: 0, meanLuminance: 0.1, source: 'frame_sample' }]).verdict, 'block');
    assert.equal(strictNightLuminance([{ sceneNumber: 1, durationSec: Infinity, meanLuminance: 0.9, source: 'frame_sample' }]).verdict, 'block');
    assert.equal(strictNightLuminance([
      { sceneNumber: 1, durationSec: 10, meanLuminance: 0.9, source: 'frame_sample' },
      { sceneNumber: 1, durationSec: 10, meanLuminance: 0.1, source: 'frame_sample' },
    ]).verdict, 'block');
    assert.equal(strictNightLuminance([
      { sceneNumber: 1, durationSec: 10, meanLuminance: 0.1, source: 'invented' as never },
    ]).verdict, 'block');
    const missing = strictNightLuminance(
      [{ sceneNumber: 1, durationSec: 10, meanLuminance: 0.1, source: 'frame_sample' }],
      [1, 2, 3],
    );
    assert.equal(missing.verdict, 'block');
    assert.equal(missing.audit, null);
    assert.equal(strictNightLuminance([]).verdict, 'unmeasured');
  });
  it('clean complete samples pass; glare blocks; declared-only unmeasured', () => {
    const clean = strictNightLuminance([
      { sceneNumber: 1, durationSec: 10, meanLuminance: 0.1, source: 'frame_sample' },
      { sceneNumber: 2, durationSec: 10, meanLuminance: 0.2, source: 'frame_sample' },
    ], [1, 2]);
    assert.equal(clean.verdict, 'pass');
    assert.equal(clean.audit?.brightShare, 0);
    assert.equal(strictNightLuminance([
      { sceneNumber: 1, durationSec: 10, meanLuminance: 0.9, source: 'frame_sample' },
    ]).verdict, 'block');
    assert.equal(strictNightLuminance([
      { sceneNumber: 1, durationSec: 10, source: 'declared_only' },
    ]).verdict, 'unmeasured');
  });
});

/* Batch 30 piece A — owner source fixes for the defects above plus
 * the three specced modules (assetRegistry / panelFixtureSampler /
 * layoutSafeZones). Dry fixtures only; zero quota. */
import { toRegistryEntry } from './assetRegistry';
import { sampleFixtureFromRun, samplePanelFixtures } from './panelFixtureSampler';
import {
  coverSafeTextBox, safeTextBox, subtractTimeWindows, transientCaptionClipBox,
} from './layoutSafeZones';
import type { ReelRun } from '../types/studio';

describe('batch30 source fixes', () => {
  it('repairAllocation: Infinity cap, truthy allowed, throwing callbacks latch shut', () => {
    const inf = createRepairAllocator({
      remainingInCap: () => 5, spendGeneration: () => ({ allowed: true, disclosure: 'ok' }),
      stanceGate: false, caps: { originality: Infinity },
    });
    assert.equal(inf.trySpend('originality').allowed, false);
    let calls = 0;
    const truthy = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => { calls++; return { allowed: 'yes' as unknown as boolean, disclosure: 'ok' }; },
      stanceGate: true,
    });
    assert.equal(truthy.trySpend('stance').allowed, false);
    assert.equal(truthy.trySpend('stance').allowed, false); // latched, callback not re-called
    assert.equal(calls, 1);
    const throwingRemaining = createRepairAllocator({
      remainingInCap: () => { throw new Error('counter down'); },
      spendGeneration: () => ({ allowed: true, disclosure: 'ok' }),
      stanceGate: true,
    });
    assert.equal(throwingRemaining.trySpend('stance').allowed, false);
    assert.match(throwingRemaining.summary(), /latched/);
    const throwingSpend = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => { throw new Error('ledger down'); },
      stanceGate: true,
    });
    assert.equal(throwingSpend.trySpend('stance').allowed, false);
    assert.equal(throwingSpend.trySpend('stance').allowed, false);
    assert.match(throwingSpend.summary(), /reconcile quota/);
    assert.equal(throwingSpend.trySpend('nope' as never).allowed, false);
  });

  it('stockSemanticMatch: stopword noun blocks, corrupt embedding ineligible, floor range', () => {
    const cand = [{ id: 'x', title: 'car road', rung: 'stock' as const, tags: ['car', 'road'], licence: 'CC0', source: 's' }];
    assert.equal(matchSentenceVisual({ sentence: 'car road', concreteNouns: ['the'] }, cand).pick, null);
    assert.equal(matchSentenceVisual({ sentence: 'car road' }, cand, { stockFloor: NaN }).pick, null);
    assert.equal(matchSentenceVisual({ sentence: 'car road' }, cand, { stockFloor: 2 }).pick, null);
    const nanEmb = scoreCandidate(
      { sentence: 'car', embedding: [1] },
      { ...cand[0], embedding: [NaN] },
    );
    assert.equal(nanEmb.eligible, false);
    assert.ok(Number.isFinite(nanEmb.relevance));
    // Unique candidate beside a duplicate pair can still pick, identity intact.
    const mixed = matchSentenceVisual(
      { sentence: 'car road', concreteNouns: ['car'] },
      [...cand, { ...cand[0], id: 'dup' }, { ...cand[0], id: 'dup', title: 'banana', licence: 'CC BY-NC' }],
      { mode: 'personal' },
    );
    assert.equal(mixed.pick?.candidateId, 'x');
    assert.equal(mixed.pick?.licence, 'CC0');
  });

  it('trendSoundMatch: energy/beat/drop corruption ineligible, maxResults validated', () => {
    const base = {
      id: 't1', title: 'calm finance', lane: 'licensed_library' as const, licence: 'CC0',
      bpm: 120, moodTags: ['calm'], nicheTags: ['finance'], energy: 0.5, durationSec: 60,
    };
    const req = { niche: 'finance', moodTags: ['calm'], targetBpm: 120, durationSec: 30 };
    for (const bad of [
      { ...base, energy: 99 },
      { ...base, beatTimesSec: [-5, 10, 2, 2, 999] },
      { ...base, dropSec: -3 },
      { ...base, durationSec: NaN },
    ]) {
      const r = matchTrendSound(req, [bad], { asOfDate: '2026-12-14' });
      assert.equal(r.matches.length, 0, JSON.stringify(bad));
      assert.equal(r.ineligible.length, 1);
      assert.ok(r.ineligible[0].ineligibilityReasons.some((x) => /Corrupt track record/.test(x)));
      assert.ok(r.ineligible[0].beatMap.beatsSec.every((b) => b >= 0));
    }
    assert.equal(matchTrendSound(req, [base], { maxResults: NaN }).ok, false);
    assert.equal(matchTrendSound(req, [base], { maxResults: -1 }).recommendation, null);
    assert.equal(matchTrendSound(req, [base], { asOfDate: '2026-02-31' }).ok, false);
    const clean = matchTrendSound(req, [{ ...base, beatTimesSec: [0, 0.5, 1], dropSec: 10 }], { asOfDate: '2026-12-14' });
    assert.equal(clean.recommendation?.trackId, 't1');
    assert.deepEqual(clean.matches[0].beatMap.beatsSec, [0, 0.5, 1]);
  });

  it('knowledgeBookAggregation: NaN figures / empty creator excluded, creator diversity gates', () => {
    const prof = (id: string, label: string, shot: number, cuts: number): LearnedEditingStyle => ({
      id, sourceUrl: '', sourceLabel: label, analyzedAt: '2026-12-14', model: 'dry',
      patterns: {
        avgShotLengthSec: shot, cutsPerMinute: cuts, pacing: 'medium', transitions: [],
        captionStyle: 'karaoke', captionAnimation: '', effects: [], musicSync: 'on-beat',
        colorLook: '', hookStyle: '', structure: [], strengths: [], replicate: [],
      },
    });
    const corrupt = aggregateDistilledProfiles([
      prof('learned-finance-AAAAAAAAAAA', 'A — x', 2, 30),
      prof('learned-finance-BBBBBBBBBBB', 'A — y', NaN, Infinity),
      prof('learned-finance-CCCCCCCCCCC', ' — z', -5, -10),
    ]);
    assert.equal(corrupt[0].n, 1);
    assert.ok(Number.isFinite(corrupt[0].medianAvgShotSec));
    const twoCreators = aggregateDistilledProfiles([
      prof('learned-finance-AAAAAAAAAAA', 'A — x', 2, 30),
      prof('learned-finance-BBBBBBBBBBB', 'B — y', 3, 20),
      prof('learned-finance-CCCCCCCCCCC', 'A — z', 4, 15),
    ]);
    assert.equal(twoCreators[0].eligibleForPerNicheEntry, true);
    assert.equal(twoCreators[0].distinctCreators, 2);
    assert.equal(twoCreators[0].singleCreatorPattern, false);
  });

  it('nightLuminance: completeness check at source', () => {
    const samples = [{ sceneNumber: 1, durationSec: 10, meanLuminance: 0.1, source: 'frame_sample' as const }];
    assert.equal(auditNightLuminance(samples, [1]).verdict, 'pass');
    const missing = auditNightLuminance(samples, [1, 2, 3]);
    assert.equal(missing.verdict, 'fail');
    assert.deepEqual(missing.unmeasuredScenes, [2, 3]);
    assert.equal(auditNightLuminance(samples, [1, 1]).verdict, 'fail');
  });

  it('assetRegistry: bypass labels never commercial (see assetRegistry.test for full set)', () => {
    for (const licence of ['CC BY_NC', 'CC BY / NC', 'not CC0', 'CC0 revoked', 'Pixabay editorial only']) {
      assert.equal(
        toRegistryEntry({ id: 'x', licence, commercialAllowed: true, creatorCredit: 'Jane' }).commercialAllowed,
        false, licence,
      );
    }
  });

  it('panelFixtureSampler: corrupt run records rejected, duplicate ids ambiguous', () => {
    const spec = { cellId: 'c1', niche: 'fitness', format: 'list', topic: 'squat' };
    const scene = (partial: Record<string, unknown>) => ({
      sceneNumber: 1, durationSec: 3, visualSourceType: 'licensed_stock',
      visualDescription: 'gym', onScreenCaption: 'knees cave', voiceoverLine: 'knees cave in',
      soundCue: '', safeZoneNote: '', fallbackRung: 'candidate', ...partial,
    });
    const run = (partial: Record<string, unknown>): ReelRun => ({
      id: 'run-1', createdAt: '2026-12-14T10:00:00.000Z', hook: 'hook',
      buyerDetail: 'detail', audioVoicePath: 'human_take',
      approvalStatus: 'blocked_failed_critique', decision: 'made',
      scenes: [scene({}), scene({ sceneNumber: 2 })],
      ...partial,
    } as unknown as ReelRun);
    assert.ok('fixture' in sampleFixtureFromRun(run({}), spec));
    for (const bad of [
      run({ scenes: [scene({ durationSec: NaN }), scene({ sceneNumber: 2 })] }),
      run({ scenes: [scene({ durationSec: Infinity }), scene({ sceneNumber: 2 })] }),
      run({ scenes: [scene({ fallbackRung: 'premise_youtube', visionRelevance: 1.5 }), scene({ sceneNumber: 2 })] }),
      run({ rapidList: { config: { pointCount: 2.5 } } }),
      run({ rapidList: { config: { pointCount: Infinity } } }),
      run({ scenes: [scene({}), scene({})] }), // duplicate scene number
    ]) {
      const r = sampleFixtureFromRun(bad, spec);
      assert.ok('rejection' in r, JSON.stringify(bad.scenes?.[0]?.durationSec));
    }
    const dupRuns = samplePanelFixtures([run({}), run({})], [spec]);
    assert.equal(dupRuns.fixtures.length, 0);
    assert.deepEqual(dupRuns.emptyCellIds, ['c1']);
    const dupCells = samplePanelFixtures(
      [run({}), run({ id: 'run-2' })],
      [spec, { ...spec, topic: 'other' }],
    );
    assert.equal(dupCells.fixtures.length, 1);
    assert.deepEqual(dupCells.emptyCellIds, ['c1']);
  });

  it('layoutSafeZones: NaN geometry returns null/unmeasured', () => {
    assert.equal(safeTextBox(NaN, 1920), null);
    assert.equal(safeTextBox(1080, Infinity), null);
    assert.equal(coverSafeTextBox(0, 1920), null);
    assert.deepEqual(coverSafeTextBox(1080, 1920), { x: 120, y: 480, w: 768, h: 768, right: 888, bottom: 1248 });
    assert.equal(transientCaptionClipBox({ frameW: 1080, frameH: 1920, marginL: NaN, marginR: 192, vertical: true }), null);
    assert.equal(transientCaptionClipBox({ frameW: 1080, frameH: 1080, marginL: -5, marginR: 76, vertical: false }), null);
    assert.deepEqual(
      transientCaptionClipBox({ frameW: 1080, frameH: 1080, marginL: 76, marginR: 76, vertical: false }),
      { x1: 76, y1: 0, x2: 1004, y2: 1080 },
    );
    assert.deepEqual(subtractTimeWindows(0, 10, [{ startSec: NaN, endSec: 4 }]), []);
    assert.deepEqual(subtractTimeWindows(0, 10, [{ startSec: 2, endSec: 4 }]),
      [{ startSec: 0, endSec: 2 }, { startSec: 4, endSec: 10 }]);
  });
});
