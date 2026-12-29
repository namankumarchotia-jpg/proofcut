import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildSceneStockQueries,
  partitionCandidatesByLicence,
  rankStockCandidates,
  scoreStockCandidateRelevance,
  STOCK_RELEVANCE_THRESHOLD,
} from './stockRelevance';

describe('scoreStockCandidateRelevance — live-test defects', () => {
  it('rejects the double-bass player for a "cash fingers" scene', () => {
    const r = scoreStockCandidateRelevance(
      {
        title: 'Double bass player fingers',
        tags: ['double bass', 'musician', 'fingers', 'instrument'],
      },
      { concreteNouns: ['cash', 'fingers'] }
    );
    assert.equal(r.passesThreshold, false);
    assert.ok(r.score < STOCK_RELEVANCE_THRESHOLD);
  });

  it('rejects the tapir for a "face camera" scene', () => {
    const r = scoreStockCandidateRelevance(
      { title: 'Tapir face close up', tags: ['tapir', 'animal', 'face', 'zoo'] },
      { concreteNouns: ['face', 'camera'] }
    );
    assert.equal(r.passesThreshold, false);
  });

  it('one generic noun alone never passes a candidate', () => {
    for (const noun of ['face', 'hand', 'person', 'fingers']) {
      const r = scoreStockCandidateRelevance(
        { title: `A ${noun}`, tags: [noun] },
        { concreteNouns: [noun, 'camera'] }
      );
      assert.equal(r.passesThreshold, false, noun);
    }
  });

  it('accepts relevant synonyms with no exact noun match', () => {
    const coins = scoreStockCandidateRelevance(
      { title: 'Coins and piggy bank', tags: ['coins', 'piggy bank', 'finance'] },
      { concreteNouns: ['money', 'savings'] }
    );
    assert.equal(coins.passesThreshold, true);
    assert.ok(coins.matchedConcepts.includes('money'));

    const paycheck = scoreStockCandidateRelevance(
      { title: 'Paycheck in envelope', tags: ['paycheck', 'envelope'] },
      { concreteNouns: ['salary'] }
    );
    assert.equal(paycheck.passesThreshold, true);

    const hourglass = scoreStockCandidateRelevance(
      { title: 'Hourglass sand falling', tags: ['hourglass', 'sand'] },
      { concreteNouns: ['clock', 'time'] }
    );
    assert.equal(hourglass.passesThreshold, true);
  });

  it('several related field terms pass; one related term does not', () => {
    const several = scoreStockCandidateRelevance(
      { title: 'Finance budget calculator', tags: ['finance', 'budget', 'calculator'] },
      { concreteNouns: ['money', 'savings'] }
    );
    assert.equal(several.passesThreshold, true);
    const one = scoreStockCandidateRelevance(
      { title: 'Finance report', tags: ['finance'] },
      { concreteNouns: ['money', 'savings'] }
    );
    assert.equal(one.passesThreshold, false);
  });

  it('exact specific noun passes; foreign-field candidate does not', () => {
    assert.equal(
      scoreStockCandidateRelevance(
        { title: 'Robot typing', tags: ['robot', 'typing'] },
        { concreteNouns: ['robot', 'keyboard'] }
      ).passesThreshold,
      true
    );
    assert.equal(
      scoreStockCandidateRelevance(
        { title: 'Office desk meeting', tags: ['office', 'desk', 'meeting'] },
        { concreteNouns: ['gym', 'workout'] }
      ).passesThreshold,
      false
    );
    // A keyboard is not a robot synonym.
    assert.equal(
      scoreStockCandidateRelevance(
        { title: 'Keyboard on desk', tags: ['keyboard', 'desk'] },
        { concreteNouns: ['robot'] }
      ).passesThreshold,
      false
    );
  });

  it('caption meaning can carry a chart for an inflation scene', () => {
    const r = scoreStockCandidateRelevance(
      { title: 'Rising graph chart', tags: ['graph', 'chart', 'rising'] },
      {
        concreteNouns: ['inflation', 'savings'],
        onScreenCaption: 'prices rise faster',
        voiceoverLine: 'prices rise faster than interest',
      }
    );
    assert.equal(r.passesThreshold, true);
  });

  it('ranks relevant above irrelevant regardless of provider order', () => {
    const ranked = rankStockCandidates(
      [
        { title: 'Tapir face', tags: ['tapir', 'animal', 'face'] },
        { title: 'Creator camera lens', tags: ['camera', 'lens', 'creator'] },
      ],
      { concreteNouns: ['face', 'camera'] }
    );
    assert.match(ranked[0].candidate.title, /camera/);
    assert.equal(ranked[0].relevance.passesThreshold, true);
    assert.equal(ranked[1].relevance.passesThreshold, false);
  });
});

describe('partitionCandidatesByLicence', () => {
  const candidates = [
    { title: 'a', licence: 'CC-BY 4.0' },
    { title: 'b', licence: 'CC-BY-NC 4.0' },
    { title: 'c', licence: 'CC-BY-ND 4.0' },
    { title: 'd', licence: 'CC-BY-NC-SA 4.0' },
    { title: 'e', licence: 'licence unknown' },
    { title: 'f', licence: 'CC0 1.0 (Public Domain)' },
    { title: 'g', licence: 'Pixabay Content License (Free Commercial Use)' },
  ];

  it('agency keeps only commercially usable licences, with reasons', () => {
    const { usable, rejected } = partitionCandidatesByLicence(candidates, 'agency');
    assert.deepEqual(usable.map((c) => c.title), ['a', 'f', 'g']);
    assert.equal(rejected.length, 4);
    assert.match(rejected[0].reason, /non-commercial \(NC\)/);
    assert.match(rejected[1].reason, /derivatives \(ND\)/);
    assert.match(rejected[3].reason, /licence unknown/);
  });

  it('personal keeps every candidate (warn + attest later)', () => {
    const { usable, rejected } = partitionCandidatesByLicence(candidates, 'personal');
    assert.equal(usable.length, candidates.length);
    assert.equal(rejected.length, 0);
  });
});

describe('buildSceneStockQueries', () => {
  it('expands semantically and drops generic nouns from expansion', () => {
    const queries = buildSceneStockQueries(
      {
        concreteNouns: ['cash', 'fingers'],
        visualDescription: 'close up of hands holding cash',
        onScreenCaption: 'cash loses value',
        voiceoverLine: 'idle cash loses value',
      },
      'Why savings lose to inflation'
    );
    assert.equal(queries[0], 'cash fingers');
    assert.match(queries[1], /cash money coins/);
    assert.ok(!queries[1].includes('finger'));
    assert.ok(queries.length <= 4);
  });

  it('does not let the reel title or extractor fallback pollute queries', () => {
    const queries = buildSceneStockQueries(
      { concreteNouns: ['zzqx'], visualDescription: 'a quiet desk', onScreenCaption: 'x', voiceoverLine: 'x' },
      'Test title words'
    );
    assert.equal(queries[0], 'zzqx');
    assert.ok(!queries.some((q) => q.includes('minimal city night')));
    assert.ok(!queries.some((q) => q.includes('title')));
  });

  it('camera scene expands to camera synonyms, not face/person', () => {
    const queries = buildSceneStockQueries(
      { concreteNouns: ['face', 'camera'], visualDescription: 'creator talking to camera' },
      'Title'
    );
    assert.match(queries[1], /camera lens/);
    assert.ok(!queries[1].includes('portrait'));
  });
});

describe('concrete-noun fixtures 5/5 (21 Dec sourcing smoke fix)', () => {
  // Dry proof: each scene's concrete nouns rank the on-subject
  // candidate first (threshold + unverified floor), the generic /
  // foreign decoy fails, licence stays verbatim (never cleared).
  const fixtures = [
    {
      scene: 'finance',
      need: { concreteNouns: ['piggy bank', 'coins'] },
      good: { title: 'Piggy bank with coins', tags: ['piggy', 'bank', 'coins'], licence: 'CC BY-SA 4.0' },
      decoy: { title: 'Smiling face portrait', tags: ['face', 'portrait', 'smile'], licence: 'CC0' },
    },
    {
      scene: 'fitness',
      need: { concreteNouns: ['dumbbell', 'gym'] },
      good: { title: 'Dumbbell rack in gym', tags: ['dumbbell', 'gym', 'workout'], licence: 'CC BY 3.0' },
      decoy: { title: 'Person hands closeup', tags: ['person', 'hands'], licence: 'Public domain' },
    },
    {
      scene: 'food',
      need: { concreteNouns: ['coffee', 'breakfast'] },
      good: { title: 'Coffee and breakfast plate', tags: ['coffee', 'breakfast', 'meal'], licence: 'CC BY-NC 4.0' },
      decoy: { title: 'Office desk meeting', tags: ['office', 'desk', 'meeting'], licence: 'CC0' },
    },
    {
      scene: 'tech',
      need: { concreteNouns: ['laptop', 'keyboard'] },
      good: { title: 'Laptop keyboard closeup', tags: ['laptop', 'keyboard', 'computer'], licence: 'licence unknown' },
      decoy: { title: 'Guitar concert stage', tags: ['guitar', 'concert', 'music'], licence: 'CC BY 4.0' },
    },
    {
      scene: 'travel',
      need: { concreteNouns: ['airplane', 'luggage'] },
      good: { title: 'Airplane wing luggage airport', tags: ['airplane', 'luggage', 'airport'], licence: 'CC BY-SA 3.0' },
      decoy: { title: 'Woman face hair', tags: ['woman', 'face', 'hair'], licence: 'CC0' },
    },
  ];
  it('all five concrete-noun scenes pass; decoys fail; licences verbatim', () => {
    let passed = 0;
    for (const f of fixtures) {
      const ranked = rankStockCandidates([f.decoy, f.good], f.need);
      assert.equal(ranked[0].candidate.title, f.good.title, f.scene);
      assert.equal(ranked[0].relevance.passesThreshold, true, f.scene);
      assert.equal(ranked[0].relevance.unverifiedFloor.passes, true, f.scene);
      assert.equal(ranked[0].candidate.licence, f.good.licence, f.scene);
      const decoyScore = scoreStockCandidateRelevance(f.decoy, f.need);
      assert.equal(decoyScore.passesThreshold, false, `${f.scene} decoy`);
      // First stock query is the concrete nouns themselves.
      assert.equal(
        buildSceneStockQueries(f.need)[0],
        f.need.concreteNouns.join(' '),
        f.scene,
      );
      passed += 1;
    }
    assert.equal(passed, 5);
  });
});
