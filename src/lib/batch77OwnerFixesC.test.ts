import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPostingPackage, guardHashtags, hasUsableStake,
  isGuaranteeClaimTag, isTrendClaimTag, planHookVariants,
} from './postingPackage';
import {
  resolveUploadLicenceAck, uploadLicenceAckPlan,
} from './uploadLicenceAck';

// Batch 77 owner fixes C (batch76 hunt items 6-7), in-memory only.
// Item 6: guarantee/clearance stake/myth/payoff withheld like
// sensitive text, leet trend + guarantee tags reject, lengths
// bounded, digit-folded sensitive screen, getters fail closed.
// Item 7: restrictive licence prose beside a permissive token
// prompts/blocks agency from the ack plan itself; licence
// verbatim, ack never clears rights. Approval gate unchanged:
// pending_creator_approval, autoPublishEnabled false.

const BASE = {
  stakeText: 'I saved 4000 rupees monthly with this ledger habit',
  niche: 'finance',
  nicheHashtags: ['finance'],
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error('boom 9876543210'); },
  });
  return base;
};

test('batch77 #6: guarantee/clearance stake ships no hook, cover or caption', () => {
  for (const stakeText of [
    'Guaranteed returns, all rights cleared for commercial use today',
    'guaranteed all rights cleared for every client today',
    'This licence cleared, fully cleared for agency use now',
    'guar4nteed profit for everyone who joins this week',
    'rights-clear footage for every client reel today',
  ]) {
    assert.equal(hasUsableStake(stakeText), false, stakeText);
    assert.deepEqual(planHookVariants({ ...BASE, stakeText }), []);
    const pkg = buildPostingPackage({ ...BASE, stakeText });
    assert.equal(pkg.status, 'pending_creator_approval');
    assert.equal(pkg.autoPublishEnabled, false);
    assert.deepEqual(pkg.hookVariants, []);
    assert.deepEqual(pkg.coverVariants, []);
    assert.equal(pkg.captionDraft, '');
    assert.ok(!/guarantee|rights cleared|fully cleared/i.test(
      JSON.stringify([pkg.hookVariants, pkg.coverVariants, pkg.captionDraft])));
    assert.ok(pkg.notes.some((n) => /guarantee\/clearance claim — withheld/.test(n)));
  }
});

test('batch77 #6: guarantee/clearance myth and payoff withheld even when attested', () => {
  const pkg = buildPostingPackage({
    ...BASE,
    mythText: 'guaranteed losses happen to everyone else here',
    payoffText: 'all rights cleared for clients who join today',
    attestMythPayoffSupplied: true,
  });
  assert.equal(pkg.hookVariants.length, 3);
  assert.ok(pkg.hookVariants.every((v) => v.inventedClaim === false));
  assert.ok(!/guarantee|rights cleared/i.test(
    JSON.stringify([pkg.hookVariants, pkg.coverVariants, pkg.captionDraft])));
  assert.match(pkg.captionDraft, /saved 4000 rupees/);
  assert.ok(pkg.notes.some((n) => /mythText withheld/.test(n)));
  assert.ok(pkg.notes.some((n) => /payoffText withheld/.test(n)));
  assert.equal(pkg.status, 'pending_creator_approval');
  assert.equal(pkg.autoPublishEnabled, false);
});

test('batch77 #6: leet trend tags and guarantee tags reject from supplied vocabulary', () => {
  const vocab = ['finance', 'v1ral', 'vir4l', 'guaranteedreturns',
    'guar4nteed', 'viral', 'trendsetter', 'rightscleared'];
  const guard = guardHashtags(vocab, vocab);
  assert.deepEqual(guard.accepted, ['#finance', '#trendsetter']);
  assert.ok(guard.rejected.some((r) => r.tag === 'v1ral' && /trend-claim/.test(r.reason)));
  assert.ok(guard.rejected.some((r) => r.tag === 'vir4l' && /trend-claim/.test(r.reason)));
  assert.ok(guard.rejected.some((r) => /guarantee\/clearance-claim tag/.test(r.reason)));
  assert.equal(isTrendClaimTag('#v1ral'), true);
  assert.equal(isTrendClaimTag('#vir4l'), true);
  assert.equal(isTrendClaimTag('#trendsetter'), false);
  assert.equal(isGuaranteeClaimTag('#guaranteedreturns'), true);
  assert.equal(isGuaranteeClaimTag('#finance'), false);
  const pkg = buildPostingPackage({ ...BASE, nicheHashtags: vocab });
  assert.ok(!pkg.captionDraft.includes('v1ral'));
  assert.ok(!pkg.captionDraft.includes('guaranteedreturns'));
});

test('batch77 #6: stake/niche/hashtag lengths bounded, niche never echoed unbounded', () => {
  const longStake = buildPostingPackage({
    ...BASE, stakeText: `${'word '.repeat(200)}end`,
  });
  assert.equal(longStake.captionDraft, '');
  assert.deepEqual(longStake.hookVariants, []);
  assert.ok(longStake.notes.some((n) => /stakeText is oversize/.test(n)));

  const longNiche = buildPostingPackage({
    ...BASE, niche: `guaranteed ${'x'.repeat(5000)}`,
  });
  assert.ok(JSON.stringify(longNiche.notes).length < 2000);
  assert.ok(longNiche.notes.some((n) => /niche "withheld"/.test(n)));
  assert.match(longNiche.captionDraft, /saved 4000 rupees/);

  const oversizeTag = 'x'.repeat(500);
  const guard = guardHashtags([oversizeTag, 'finance'], ['finance', oversizeTag]);
  assert.deepEqual(guard.accepted, ['#finance']);
  assert.ok(guard.rejected.some((r) => r.tag === '•••' && /oversize hashtag/.test(r.reason)));
  assert.ok(!JSON.stringify(guard).includes(oversizeTag));

  const many = Array.from({ length: 500 }, (_, i) => `tag${i}`);
  const capped = guardHashtags(many, many);
  assert.ok(capped.accepted.length <= 50);
  assert.ok(capped.rejected.some((r) => /hashtag list oversize/.test(r.reason)));
});

test('batch77 #6: Bengali/Devanagari phones screened digit-folded, separators included', () => {
  for (const phone of [
    '৯৮৭৬৫৪৩২১০', '९८७६५४३२१०',
    '(৯৮৭) ৬৫৪.৩২১০', '(९८७) ६५४.३२१०',
    '৯৮৭৬৫-৪৩২১০', '९८७६५-४३२१०',
  ]) {
    const stakeText = `call me at ${phone} today please`;
    assert.equal(hasUsableStake(stakeText), false, phone);
    const pkg = buildPostingPackage({ ...BASE, stakeText });
    assert.equal(pkg.captionDraft, '');
    assert.ok(!JSON.stringify(pkg).includes(phone));
  }
  // A currency-anchored figure is still a stake, not a phone.
  assert.equal(hasUsableStake('I saved 123456789 rupees over ten years'), true);
});

test('batch77 #6: getters fail closed, clean package unchanged', () => {
  const corrupt = buildPostingPackage(getter('stakeText') as never);
  assert.equal(corrupt.status, 'pending_creator_approval');
  assert.equal(corrupt.autoPublishEnabled, false);
  assert.equal(corrupt.captionDraft, '');
  assert.deepEqual(corrupt.hookVariants, []);
  assert.deepEqual(corrupt.hashtags, []);
  assert.ok(!JSON.stringify(corrupt).includes('9876543210'));

  const corruptTags = buildPostingPackage(
    getter('nicheHashtags', { ...BASE }) as never);
  assert.equal(corruptTags.captionDraft, '');
  assert.deepEqual(corruptTags.hashtags, []);

  const arr = ['finance'];
  Object.defineProperty(arr, '0', { get() { throw new Error('boom'); } });
  const guard = guardHashtags(arr, ['finance']);
  assert.deepEqual(guard.accepted, []);
  assert.ok(guard.rejected.some((r) => /corrupt hashtag input/.test(r.reason)));

  const clean = buildPostingPackage({
    ...BASE,
    payoffText: 'Now I check the ledger every single Sunday',
  });
  assert.equal(clean.hookVariants.length, 3);
  assert.match(clean.captionDraft, /saved 4000 rupees/);
  assert.match(clean.captionDraft, /#finance/);
  assert.equal(clean.status, 'pending_creator_approval');
  assert.equal(clean.autoPublishEnabled, false);
});

const RESTRICTIVE_NOTES = [
  'CC-BY, do not use', 'CC-BY watermarked preview only',
  'CC-BY India only', 'CC-BY valid till 2020', 'CC-BY expires 2020',
  'CC-BY profit-making use banned', 'CC-BY not for profit',
  'CC-BY sample only', 'CC-BY comp only', 'CC-BY takedown notice',
  'CC-BY DMCA claim', 'CC-BY n0n-c0mmercial', 'CC-BY paywall only',
  'CC-BY internal review only', 'CC-BY one-time use',
  'CC-BY single use only', 'CC-BY fee required',
  'CC-BY commercial use for a fee',
  // Variants the licence read alone missed (belt in the ack plan):
  'CC-BY sample/comp', 'CC-BY paywall', 'CC-BY internal use',
  'CC-BY single-use only', 'CC-BY fee applies', 'CC-BY do-not-use',
  'CC-BY preview', 'CC-BY sample', 'CC-BY valid till Dec 2020',
  'CC-BY expires Dec 2020', 'CC-BY one-time', 'CC-BY single use',
  'CC-BY usage prohibited', 'CC-BY not for use', 'CC-BY Germany only',
  'CC-BY Mumbai only', 'CC-BY only in India',
  'CC-BY classroom screening', 'CC-BY sublicense not allowed',
  'CC-BY rights holder objected', 'CC-BY territory: India',
];

test('batch77 #7: restrictive prose beside permissive token blocks agency until exact ack', () => {
  for (const note of RESTRICTIVE_NOTES) {
    const plan = uploadLicenceAckPlan('agency', note);
    assert.equal(plan.classification.state, 'restrictive', note);
    assert.equal(plan.needsAckPrompt, true, note);
    assert.equal(plan.blockedUntilAck, true, note);
    assert.equal(plan.gateWithoutAck.ok, false, note);
    assert.equal(resolveUploadLicenceAck(plan, null).proceed, false, note);
    assert.equal(resolveUploadLicenceAck(plan, 'yes').proceed, false, note);
    const acked = resolveUploadLicenceAck(plan, plan.ackPhrase);
    assert.equal(acked.proceed, true, note);
    assert.equal(acked.attestationRecorded, true, note);
    assert.match(acked.message, /not cleared/i, note);
    // Licence verbatim in the prompt echo; never relabelled clear.
    assert.ok(plan.promptText?.includes(note), note);
    assert.match(plan.disclosure, /NOT cleared/, note);
  }
});

test('batch77 #7: personal warns only, clean notes never prompt', () => {
  const personal = uploadLicenceAckPlan('personal', 'CC-BY sample/comp');
  assert.equal(personal.needsAckPrompt, true);
  assert.equal(personal.warnOnly, true);
  assert.equal(personal.blockedUntilAck, false);
  const resolved = resolveUploadLicenceAck(personal, null);
  assert.equal(resolved.proceed, true);
  assert.equal(resolved.attestationRecorded, false);
  assert.match(resolved.message, /NOT cleared/);

  for (const note of [
    'CC-BY 4.0', 'CC0 1.0',
    'Pixabay Content License (Free Commercial Use)',
    'Pexels License', 'CC-BY attribution required',
    'CC-BY no resale', 'public domain', 'CC-BY worldwide',
  ]) {
    const plan = uploadLicenceAckPlan('agency', note);
    assert.equal(plan.needsAckPrompt, false, note);
    assert.equal(plan.blockedUntilAck, false, note);
    assert.equal(resolveUploadLicenceAck(plan, null).proceed, true, note);
  }
});
