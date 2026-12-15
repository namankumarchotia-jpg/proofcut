import test from 'node:test';
import assert from 'node:assert/strict';
import { lintCreatorCaption, normalizeAndLintCaption } from './captionRules';

test('lintCreatorCaption passes quiet 11 PM lowercase caption with at most 1 hashtag', () => {
  const res = lintCreatorCaption(
    'posted at 12:40 am to 15 views.\nstill showed up because every real thing starts quiet.\n#deaddeeds'
  );
  assert.equal(res.passed, true);
  assert.equal(res.issues.length, 0);
  assert.equal(res.hashtagCount, 1);
});

test('lintCreatorCaption catches banned words, numbered lists, colon headings, and hashtag stacks', () => {
  const res = lintCreatorCaption(
    'Lesson: unlock your potential today!\n1. Wake up early\n2. Transform your habits\n#grind #hustle #reels #viral'
  );
  assert.equal(res.passed, false);
  assert.ok(res.issues.some((i) => i.includes('unlock')));
  assert.ok(res.issues.some((i) => i.includes('transform')));
  assert.ok(res.issues.some((i) => i.includes('numbered list')));
  assert.ok(res.issues.some((i) => i.includes('colon heading')));
  assert.ok(res.issues.some((i) => i.includes('maximum is 1 hashtag')));
});

test('normalizeAndLintCaption trims stacked hashtags down to 1', () => {
  const opt = normalizeAndLintCaption(
    'c1',
    'quiet_11pm',
    'Quiet 11 PM',
    'phone across the room for ten minutes.\n#deaddeeds #india #latenight'
  );
  assert.equal(opt.lintPassed, true);
  assert.equal((opt.text.match(/#/g) ?? []).length, 1);
});

test('normalizeAndLintCaption repairs numbered lists, colon headings and banned hype, labelled', () => {
  const opt = normalizeAndLintCaption(
    'c2',
    'quiet_11pm',
    'Quiet 11 PM',
    'Lesson: unlock your quiet routine\n1. phone across the room\n2. ten minutes of nothing\nfollow for more'
  );
  assert.equal(opt.lintPassed, true, opt.lintIssues.join('; '));
  assert.ok(!/unlock|follow for more|Lesson:/i.test(opt.text));
  assert.ok(!/^\d+[.)]/m.test(opt.text));
  assert.ok((opt.repairNotes ?? []).length >= 3);
});

test('normalizeAndLintCaption truncates over-long captions at a boundary, labelled', () => {
  const long = Array.from({ length: 60 }, (_, i) => `quiet line number ${i} at midnight`).join('\n');
  const opt = normalizeAndLintCaption('c3', 'quiet_11pm', 'Quiet 11 PM', long);
  assert.ok(opt.text.length <= 420);
  assert.ok((opt.repairNotes ?? []).some((n) => n.includes('Truncated')));
});

test('normalizeAndLintCaption leaves a clean caption untouched with no repair notes', () => {
  const opt = normalizeAndLintCaption('c4', 'quiet_11pm', 'Quiet 11 PM', 'posted at 12:40 am.\nstill showed up.');
  assert.equal(opt.lintPassed, true);
  assert.equal(opt.repairNotes, undefined);
});

test('normalizeAndLintCaption with repair:false keeps user-authored rule breaks visible', () => {
  const opt = normalizeAndLintCaption('c5', 'quiet_11pm', 'Post caption', 'transform your mornings', { repair: false });
  assert.equal(opt.lintPassed, false);
  assert.equal(opt.text, 'transform your mornings');
  assert.equal(opt.repairNotes, undefined);
});

import {
  assessCaptionFragment,
  captionBandContrastRatio,
  guardCaptionRepair,
  isCompleteCaptionPhrase,
  MIN_CAPTION_BACKING_ALPHA,
} from './captionRules';

test('fragment guard rejects typical repair fragments (batch 6)', () => {
  const fragments = [
    'cash melts a little every', // dangling quantifier (batch 5 shape)
    'thousand rupees idle for', // dangling preposition
    'your cash melts a', // dangling article
    'melts a little every single', // dangling adjective
    'and then it melts', // leading connective
    'because prices rose', // subordinate clause alone
    'accounts earn', // transitive verb, object cut
    'ice · water', // noun list
    'purchasing power', // abstract label
    'idle cash', // adjective+noun label
    'cash melts,', // truncation mark
    'gone', // single word
  ];
  for (const f of fragments) {
    assert.equal(isCompleteCaptionPhrase(f), false, f);
    assert.ok(assessCaptionFragment(f).reasons.length > 0, f);
  }
});

test('fragment guard accepts complete verdict/verb phrases', () => {
  const complete = [
    'accounts earn nothing',
    'rent ate the raise',
    '₹4,000 gone in a year',
    '₹4,000 gone',
    'stop scrolling',
    'quit today',
    'cash gone',
    'forty thousand rupees idle',
    'savings lose to inflation',
    'prices rose again',
    'two years wasted',
    'no savings left',
  ];
  for (const c of complete) assert.equal(isCompleteCaptionPhrase(c), true, c);
});

test('guardCaptionRepair falls back to a complete original, disclosed; fragment fallback ships nothing (batch 33)', () => {
  const rejected = guardCaptionRepair({ original: 'ice · water', repaired: 'cash melts a little every' });
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.caption, ''); // both fragments: nothing ships
  assert.match(rejected.disclosure ?? '', /also a fragment/);

  const kept = guardCaptionRepair({ original: 'cash melts every month', repaired: 'idle cash' });
  assert.equal(kept.caption, 'cash melts every month');
  assert.match(kept.disclosure ?? '', /rejected as a fragment/);

  const label = guardCaptionRepair({ original: '', repaired: 'idle for', sceneLabel: 'savings lose to inflation' });
  assert.equal(label.caption, 'savings lose to inflation');
  assert.match(label.disclosure ?? '', /scene label/);

  const accepted = guardCaptionRepair({ original: 'ice · water', repaired: 'cash melts monthly' });
  assert.deepEqual(accepted, { caption: 'cash melts monthly', accepted: true, disclosure: null });
});

test('caption band contrast: old 0.30 cap fails bright stock, floor passes', () => {
  assert.ok(captionBandContrastRatio(0.3) < 3, `0.30 -> ${captionBandContrastRatio(0.3)}`);
  assert.ok(captionBandContrastRatio(MIN_CAPTION_BACKING_ALPHA) >= 4.5);
  assert.ok(captionBandContrastRatio(0.58) >= 4.5); // brand-kit default
});

test('batch47: sensitive/placeholder captions never lint-pass, never echoed', () => {
  const fakePhone = '90000 00000';
  for (const text of [
    `call me on ${fakePhone} tonight`,
    'mail fake@example.com for the sheet',
    'the otp is 123456 do not share',
    '[rent figure] is gone',
    'placeholder caption here',
    'lorem ipsum quiet night',
  ]) {
    const res = lintCreatorCaption(text);
    assert.equal(res.passed, false, text);
    assert.ok(!res.issues.join(' ').includes(fakePhone), text);
    assert.ok(!res.issues.join(' ').includes('fake@example.com'), text);
  }
  // Repair mode cannot launder a sensitive caption into a pass.
  const opt = normalizeAndLintCaption('c6', 'quiet_11pm', 'Quiet 11 PM', `call ${fakePhone} tonight`);
  assert.equal(opt.lintPassed, false);
});

test('batch47: homoglyph banned words and Devanagari numbered lists detected', () => {
  // Cyrillic/Greek lookalikes inside "follow for more" / "unlock".
  assert.equal(lintCreatorCaption('f\u043ell\u043ew f\u043er m\u043ere please').passed, false);
  assert.equal(lintCreatorCaption('unl\u043eck your mornings').passed, false);
  assert.equal(lintCreatorCaption('\u0967. phone across the room\n\u0968. ten minutes').passed, false);
  const repaired = normalizeAndLintCaption(
    'c7', 'quiet_11pm', 'Quiet 11 PM',
    '\u0967. phone across the room\nf\u043ell\u043ew f\u043er m\u043ere',
  );
  assert.equal(repaired.lintPassed, true, repaired.lintIssues.join('; '));
  assert.ok(!repaired.text.includes('\u0967'));
});

test('batch47: repair is exact-boolean; "false" never rewrites user copy', () => {
  const user = 'transform your mornings #one #two';
  for (const opts of [{ repair: 'false' }, { repair: 0 }, null]) {
    const opt = normalizeAndLintCaption('c8', 'quiet_11pm', 'Post caption', user, opts as never);
    assert.equal(opt.text, user);
    assert.equal(opt.lintPassed, false);
    assert.equal(opt.repairNotes, undefined);
  }
  // Omitted repair keeps the provider-caption default.
  const repaired = normalizeAndLintCaption('c9', 'quiet_11pm', 'Quiet 11 PM', user, { repair: undefined });
  assert.ok(!repaired.text.includes('transform'));
});

test('batch47: guard never echoes sensitive text; Indic fragment unmeasured', () => {
  const fakePhone = '90000 00000';
  const guarded = guardCaptionRepair({
    original: 'cash melts every month',
    repaired: `call ${fakePhone} now please`,
  });
  assert.equal(guarded.caption, 'cash melts every month');
  assert.ok(!(guarded.disclosure ?? '').includes(fakePhone));
  const nothing = guardCaptionRepair({
    original: `call ${fakePhone} now please`,
    repaired: '[rent figure] is gone',
  });
  assert.equal(nothing.caption, '');
  assert.ok(!(nothing.disclosure ?? '').includes(fakePhone));
  assert.deepEqual(guardCaptionRepair(null as never).caption, '');
  // Complete Hindi phrase: disclosed unmeasured, not passed/fragmented on English rules.
  const hindi = assessCaptionFragment('\u0928\u0915\u0926\u0940 \u0939\u0930 \u092e\u0939\u0940\u0928\u0947 \u0918\u091f\u0924\u0940 \u0939\u0948');
  assert.equal(hindi.complete, false);
  assert.match(hindi.reasons.join(' '), /unmeasured/);
  assert.match(hindi.reasons.join(' '), /human read/);
  assert.equal(assessCaptionFragment(`cash melts ${fakePhone}`).complete, false);
  assert.ok(!assessCaptionFragment(`cash melts ${fakePhone}`).reasons.join(' ').includes(fakePhone));
});
