import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { listDistilledStyles } from './distilledStyles';
import {
  aggregateDistilledProfiles,
  nicheFromProfileId,
} from './knowledgeBookAggregation';

describe('distilled profile aggregation (47 profiles, 8 Dec 2026)', () => {
  const evidence = aggregateDistilledProfiles(listDistilledStyles());
  const byNiche = new Map(evidence.map((e) => [e.niche, e]));

  it('counts 47 videos across 29 niches; health-wellness n=0 (Huberman missing)', () => {
    assert.equal(
      evidence.reduce((sum, e) => sum + e.n, 0),
      47
    );
    assert.equal(evidence.length, 29);
    assert.equal(byNiche.has('health-wellness'), false);
  });

  it('exactly five niches at n=3, eight at n=2, sixteen at n=1', () => {
    const count = (n: number) => evidence.filter((e) => e.n === n).length;
    assert.equal(count(3), 5);
    assert.equal(count(2), 8);
    assert.equal(count(1), 16);
    assert.deepEqual(
      evidence.filter((e) => e.eligibleForPerNicheEntry).map((e) => e.niche),
      [
        'comedy-sketch',
        'dating-relationships',
        'home-interior-diy',
        'pets-animals',
        'travel-destinations',
      ]
    );
  });

  it('every n=3 niche is one creator x3, so entries must not claim a niche rule', () => {
    for (const e of evidence.filter((x) => x.n === 3)) {
      assert.equal(e.creators.length, 1, e.niche);
    }
    const comedy = byNiche.get('comedy-sketch');
    assert.equal(comedy?.medianAvgShotSec, 4.5);
    assert.equal(comedy?.maxAvgShotSec, 29);
    const travel = byNiche.get('travel-destinations');
    assert.equal(travel?.medianAvgShotSec, 1.9);
    assert.equal(travel?.captionLessCount, 3);
  });

  it('flags cuts/min vs 60/avgShot inconsistencies instead of correcting them', () => {
    const flagged = evidence.flatMap((e) => e.inconsistentVideoIds).sort();
    assert.deepEqual(flagged, [
      'HQUTcgbICpM',
      'O-vccak2uzQ',
      'VtepSb_2fCY',
      '_RPT8lZbRJQ',
      'eq59IWfCCRU',
      'gl5IyDR9s5U',
    ]);
  });

  it('is resume-safe: re-aggregating duplicates never inflates n', () => {
    const styles = listDistilledStyles();
    const doubled = aggregateDistilledProfiles([...styles, ...styles]);
    assert.deepEqual(doubled, evidence);
  });

  it('parses niche slugs from profile ids', () => {
    assert.equal(
      nicheFromProfileId('learned-home-interior-diy-BT2ARyMGTPY'),
      'home-interior-diy'
    );
    assert.equal(nicheFromProfileId('not-a-profile'), null);
  });
});
