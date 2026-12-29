import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPostingPackage,
  guardHashtags,
  hasUsableStake,
  isTrendClaimTag,
  planCoverVariants,
  planHookVariants,
} from './postingPackage';

// Batch 33 regressions: batch32 posting defects fixed at source —
// empty-stake hook ranked #1 with inventedClaim:false, and trend-tag
// variants (#viral2026 / #fyp! / ZWJ) accepted via the vocabulary.
test('batch33: empty/thin stake produces no ranked hook, cover or caption', () => {
  for (const stakeText of ['', '   ', 'rent', 'rent rose', '\u200d\u200d\u200d', 'a\u200d b\u200d']) {
    assert.equal(hasUsableStake(stakeText), false, JSON.stringify(stakeText));
    assert.deepEqual(planHookVariants({ stakeText, niche: 'finance', nicheHashtags: [] }), []);
    const pkg = buildPostingPackage({ stakeText, niche: 'finance', nicheHashtags: ['finance'] });
    assert.deepEqual(pkg.hookVariants, []);
    assert.deepEqual(pkg.coverVariants, []);
    assert.equal(pkg.coverChoiceId, '');
    assert.equal(pkg.captionDraft, '');
    assert.ok(pkg.notes.some((n) => /no usable stake/.test(n)));
    assert.equal(pkg.autoPublishEnabled, false);
  }
  // A myth/payoff alone does not rescue a missing stake.
  assert.deepEqual(
    planHookVariants({ stakeText: '', mythText: 'good clients always pay on time', niche: 'f', nicheHashtags: [] }),
    []
  );
  // Real stake still produces the three ranked variants.
  const variants = planHookVariants({ stakeText: 'my rent rose again this year', niche: 'finance', nicheHashtags: [] });
  assert.equal(variants.length, 3);
  assert.deepEqual(new Set(variants.map((v) => v.tournamentRank)), new Set([1, 2, 3]));
});

test('batch33: cover variants never ship empty text', () => {
  const covers = planCoverVariants({ stakeText: '', niche: 'f', nicheHashtags: [] }, []);
  assert.deepEqual(covers, []);
});

test('batch33: trend variants rejected even when supplied in the vocabulary', () => {
  const variants = [
    '#viral2026', '#fyp!', '#trending_now', '#viral\u200d', '#v\u200diral',
    '#for_you', '#f.y.p', '#goviral2026', '#explorepage!', '＃ｖｉｒａｌ',
    '#trend-2026', '#blowup2026x',
  ];
  for (const tag of variants) assert.equal(isTrendClaimTag(tag), true, tag);
  const guard = guardHashtags(variants, variants.map((t) => t.replace(/^#/, '')));
  assert.deepEqual(guard.accepted, []);
  assert.equal(guard.rejected.length, variants.length);
  assert.ok(guard.rejected.every((r) => /trend-claim/.test(r.reason)));
});

test('batch33: legitimate niche tags still accepted; invalid/off-vocab rejected', () => {
  assert.equal(isTrendClaimTag('#trendsetter'), false);
  assert.equal(isTrendClaimTag('#finance'), false);
  const guard = guardHashtags(
    ['#finance', '#money\u200dtips', '#madeUpTag', '#money!'],
    ['finance', 'moneytips', 'money!']
  );
  assert.deepEqual(guard.accepted, ['#finance', '#moneytips']);
  assert.ok(guard.rejected.some((r) => r.tag === 'madeuptag' && /not in supplied/.test(r.reason)));
  assert.ok(guard.rejected.some((r) => r.tag === 'money!' && /not a single valid/.test(r.reason)));
});

test('batch35: forged cover hook ignored, corrupt frames dropped, unattested payoff withheld', () => {
  const forged = planCoverVariants(
    { stakeText: 'I lost rent money', niche: 'finance', nicheHashtags: [] },
    [{ id: 'h', shape: 'verdict', text: 'Won 999999 rupees guaranteed', hook: planHookVariants({ stakeText: 'I lost rent money', niche: 'f', nicheHashtags: [] })[0].hook, tournamentRank: 1, inventedClaim: false, note: '' }],
    [0.5, 1.5, 3],
  );
  assert.equal(forged.length, 3);
  assert.ok(forged.every((c) => !c.text.includes('999999')));
  assert.deepEqual(planCoverVariants(
    { stakeText: 'I lost rent money', niche: 'finance', nicheHashtags: [] }, [], [Infinity, -5, NaN],
  ), []);
  const pkg = buildPostingPackage({
    stakeText: 'I lost 5000 rupees on rent', payoffText: 'You will earn 888888 rupees',
    niche: 'finance', nicheHashtags: ['finance'],
  });
  assert.ok(!pkg.captionDraft.includes('888888'));
  assert.ok(pkg.notes.some((n) => /payoffText withheld/.test(n)));
  const attested = buildPostingPackage({
    stakeText: 'I lost 5000 rupees on rent', payoffText: 'You will earn 888888 rupees',
    niche: 'finance', nicheHashtags: ['finance'],
  }, { attestMythPayoffSupplied: true });
  assert.ok(attested.captionDraft.includes('888888'));
});
