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
