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
