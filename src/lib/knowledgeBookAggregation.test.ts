import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { listDistilledStyles } from './distilledStyles';
import {
  aggregateDistilledProfiles,
  nicheFromProfileId,
} from './knowledgeBookAggregation';

describe('distilled profile aggregation (62 profiles, 8-9 Dec 2026)', () => {
  const evidence = aggregateDistilledProfiles(listDistilledStyles());
  const byNiche = new Map(evidence.map((e) => [e.niche, e]));

  it('counts 62 videos across 30 niches; health-wellness n=1 (Huberman short only)', () => {
    assert.equal(
      evidence.reduce((sum, e) => sum + e.n, 0),
      62
    );
    assert.equal(evidence.length, 30);
    assert.equal(byNiche.get('health-wellness')?.n, 1);
    assert.equal(byNiche.get('health-wellness')?.eligibleForPerNicheEntry, false);
  });

  it('exactly thirteen niches at n=3, six at n=2, eleven at n=1', () => {
    const count = (n: number) => evidence.filter((e) => e.n === n).length;
    assert.equal(count(3), 13);
    assert.equal(count(2), 6);
    assert.equal(count(1), 11);
    // Batch 30: eligibility is n>=3 AND >=2 creators. Every n=3 niche
    // here is one creator x3, so none is eligible for a per-niche entry.
    assert.deepEqual(
      evidence.filter((e) => e.eligibleForPerNicheEntry).map((e) => e.niche),
      []
    );
    assert.equal(evidence.filter((e) => e.singleCreatorPattern).length, 13);
  });

  it('every n=3 niche is one creator x3, so entries must not claim a niche rule', () => {
    for (const e of evidence.filter((x) => x.n === 3)) {
      assert.equal(e.creators.length, 1, e.niche);
      assert.equal(e.distinctCreators, 1, e.niche);
      assert.equal(e.singleCreatorPattern, true, e.niche);
      assert.equal(e.eligibleForPerNicheEntry, false, e.niche);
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
