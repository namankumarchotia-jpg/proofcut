import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { leaveOneOutPacingEvaluation } from './editGrammarEvaluation';

describe('leave-one-out pacing evaluation honesty (batch50)', () => {
  it('headline cells are not comparable; comparable subset shares one n', () => {
    const r = leaveOneOutPacingEvaluation();
    assert.equal(r.headlineComparable, false);
    assert.equal(r.profiles, 62);
    assert.equal(r.droppedProfiles, 0);
    assert.equal(r.nicheMedian.n, 51);
    assert.equal(r.globalMedian.n, 62);
    assert.equal(r.comparable.n, r.nicheMedian.n);
    for (const v of [
      r.comparable.nicheMedianMaeSec, r.comparable.globalMedianMaeSec,
      r.comparable.optimiserMaeSec,
    ]) {
      assert.ok(typeof v === 'number' && Number.isFinite(v) && v >= 0);
    }
    // Same-subset global MAE is not the headline global MAE.
    assert.notEqual(r.comparable.globalMedianMaeSec, r.globalMedian.maeSec);
    assert.equal(r.comparable.nicheMedianMaeSec, r.nicheMedian.maeSec);
  });
  it('every headline cell carries a finite flag', () => {
    const r = leaveOneOutPacingEvaluation();
    for (const cell of [r.nicheMedian, r.globalMedian, r.optimiserMean]) {
      assert.equal(cell.finite, true);
      assert.ok(Number.isFinite(cell.maeSec));
      assert.ok(Number.isFinite(cell.medianAbsErrorSec));
    }
  });
});
