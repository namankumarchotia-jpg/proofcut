import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NICHE_PRIORS,
  SHOT_GENERAL_PRIOR,
  lookupNichePrior,
  nichePriorPromptBlock,
  pacingPriorForCadence,
} from '../data/nichePriors';

test('nichePriors covers exactly the 18 niches at n>=3, none below', () => {
  assert.equal(NICHE_PRIORS.length, 18);
  for (const prior of NICHE_PRIORS) {
    assert.ok(prior.n >= 3, `${prior.slug} has n=${prior.n}`);
    assert.equal(prior.sourceVideoIds.length, prior.n, `${prior.slug} source ids`);
    assert.ok(prior.creator.length > 0, `${prior.slug} creator`);
    assert.ok(prior.cutsPerMinuteRange[0] <= prior.medianCutsPerMinute);
    assert.ok(prior.medianCutsPerMinute <= prior.cutsPerMinuteRange[1]);
  }
  const slugs = new Set(NICHE_PRIORS.map((p) => p.slug));
  assert.equal(slugs.size, 18, 'slugs unique');
  // Niches below n=3 in the aggregation must not appear.
  for (const below of [
    'business-entrepreneurship',
    'fitness-gym',
    'health-wellness',
    'technology-ai-tools',
    'real-estate',
    'psychology-human-behaviour',
    'horror-true-crime',
    'parenting-mom-life',
    'music-musicians',
    'history-documentary',
    'art-design',
    'books-reading',
  ]) {
    assert.ok(!slugs.has(below), `${below} (n<3) must not have a prior`);
  }
});

test('finance prior values match niche-aggregates.json exactly', () => {
  const finance = NICHE_PRIORS.find((p) => p.slug === 'personal-finance-investing');
  assert.ok(finance);
  assert.equal(finance.niche, 'Personal Finance & Investing');
  assert.equal(finance.creator, 'Vivian Tu (Your Rich BFF)');
  assert.equal(finance.n, 3);
  assert.equal(finance.medianAvgShotSec, 3.68);
  assert.equal(finance.medianCutsPerMinute, 14.8);
  assert.deepEqual(finance.cutsPerMinuteRange, [3.82, 21.6]);
  assert.deepEqual(finance.pacingCounts, { medium: 2, slow: 1 });
  assert.deepEqual(finance.musicSyncCounts, { 'off-beat': 2, 'on-beat': 1 });
  assert.deepEqual(finance.sourceVideoIds, ['WctCImE-5rk', 'hSwS0KUmN0I', 'sq5JbJNlS0M']);
  assert.ok(
    finance.recurringTransitions.some((t) => t.value === 'hard cut' && t.count === 3)
  );
});

test('SHOT general prior carries published stats and licence honesty', () => {
  assert.equal(SHOT_GENERAL_PRIOR.meanShotSec, 2.59);
  assert.equal(SHOT_GENERAL_PRIOR.typicalShotCeilingSec, 5);
  assert.deepEqual([...SHOT_GENERAL_PRIOR.cutsPerMinuteRange], [19, 23]);
  assert.match(SHOT_GENERAL_PRIOR.source, /AutoShot/);
  assert.match(SHOT_GENERAL_PRIOR.source, /CVPR Workshops 2023/);
  assert.match(SHOT_GENERAL_PRIOR.licenceNote, /licence unclear/i);
  assert.match(SHOT_GENERAL_PRIOR.licenceNote, /do not use SHOT data commercially/i);
});

test('lookupNichePrior hits by slug, niche name, topic words and synonyms', () => {
  assert.equal(lookupNichePrior('personal-finance-investing')?.slug, 'personal-finance-investing');
  assert.equal(lookupNichePrior('Personal Finance & Investing')?.slug, 'personal-finance-investing');
  assert.equal(lookupNichePrior('personal finance tips for beginners')?.slug, 'personal-finance-investing');
  assert.equal(lookupNichePrior('money habits')?.slug, 'personal-finance-investing');
  assert.equal(lookupNichePrior('quick recipe ideas')?.slug, 'food-quick-recipes');
  assert.equal(lookupNichePrior('skincare routine')?.slug, 'beauty-skincare');
  assert.equal(lookupNichePrior('travel destinations in Japan')?.slug, 'travel-destinations');
  assert.equal(lookupNichePrior('gaming highlights')?.slug, 'gaming');
  assert.equal(lookupNichePrior('luxury lifestyle')?.slug, 'luxury-wealth-display');
});

test('lookupNichePrior misses honestly instead of guessing', () => {
  assert.equal(lookupNichePrior(''), null);
  assert.equal(lookupNichePrior('   '), null);
  assert.equal(lookupNichePrior('quantum chromodynamics lecture notes'), null);
  // n<3 niches have no prior; a fitness topic must not borrow another niche.
  assert.equal(lookupNichePrior('fitness gym workout'), null);
  assert.equal(lookupNichePrior('real estate property tour'), null);
});

test('nichePriorPromptBlock always carries the n=3 single-creator caveat', () => {
  for (const prior of NICHE_PRIORS) {
    const block = nichePriorPromptBlock(prior);
    assert.match(block, /n=3/, prior.slug);
    assert.match(block, /single creator/i, prior.slug);
    assert.match(block, /not a niche law/i, prior.slug);
    assert.match(block, /prior/i, prior.slug);
    assert.match(block, /not a gate/i, prior.slug);
    assert.ok(block.includes(prior.creator), `${prior.slug} names source creator`);
    assert.ok(block.includes(String(prior.medianAvgShotSec)), `${prior.slug} median shot`);
    assert.ok(block.includes(String(prior.medianCutsPerMinute)), `${prior.slug} median cuts`);
  }
});

test('pacingPriorForCadence maps medians to cadence intervals', () => {
  const bySlug = (slug: string) => {
    const prior = NICHE_PRIORS.find((p) => p.slug === slug);
    assert.ok(prior, slug);
    return pacingPriorForCadence(prior);
  };
  // Food median 1.2s -> rapid; education 2.5s -> explainer;
  // finance 3.68s -> story; self-improvement 8.0s -> cinematic.
  assert.deepEqual(
    (({ profile, minSec, maxSec }) => ({ profile, minSec, maxSec }))(bySlug('food-quick-recipes')),
    { profile: 'rapid', minSec: 1.2, maxSec: 1.6 }
  );
  assert.equal(bySlug('education-learning').profile, 'explainer');
  assert.equal(bySlug('personal-finance-investing').profile, 'story');
  assert.equal(bySlug('self-improvement-motivation').profile, 'cinematic');
  for (const prior of NICHE_PRIORS) {
    const cadence = pacingPriorForCadence(prior);
    assert.ok(cadence.minSec < cadence.maxSec, prior.slug);
    assert.equal(cadence.medianAvgShotSec, prior.medianAvgShotSec);
    assert.match(cadence.note, /not a gate/i, prior.slug);
  }
});
