import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSuppliedStage2,
  deriveSuppliedCaption,
  findPlaceholderToken,
  normalizeSuppliedScript,
  SuppliedScriptError,
} from './suppliedScript';
import {
  assessTakeScriptBinding,
  declaredTakeScriptHash,
  scriptHashForLines,
} from './humanVoice';

const LINES = [
  'Your money in a savings account is not safe. It is shrinking, quietly, every single day.',
  'Inflation is the tax nobody votes for, and it takes a cut of your cash whether you invest or not.',
  'An index fund does not try to beat the market. It just refuses to lose to it.',
  'Stop hunting for the next big thing. Own the whole market and go live your life.',
];

test('supplied lines are preserved verbatim end-to-end, hook is first line', () => {
  const { stage2, record } = buildSuppliedStage2({ lines: LINES, title: 'Index Fund Realism' });
  assert.deepEqual(stage2.scenes.map((s) => s.voiceoverLine), LINES);
  assert.equal(stage2.hook, LINES[0]);
  assert.equal(stage2.title, 'Index Fund Realism');
  assert.deepEqual(record.lines, LINES);
  assert.equal(record.scriptHash, scriptHashForLines(LINES));
  assert.match(record.disclosure, /verbatim/);
  assert.match(record.disclosure, /no LLM script generation/);
});

test('per-scene caption/visual direction is carried, line untouched', () => {
  const { stage2 } = buildSuppliedStage2({
    scenes: [{ line: LINES[0], caption: 'Your savings are shrinking', visualDescription: 'Bank savings account balance falling', concreteNouns: ['savings', 'account'] }],
  });
  assert.equal(stage2.scenes[0].voiceoverLine, LINES[0]);
  assert.equal(stage2.scenes[0].onScreenCaption, 'Your savings are shrinking');
  assert.equal(stage2.scenes[0].visualDescription, 'Bank savings account balance falling');
  assert.deepEqual(stage2.scenes[0].concreteNouns, ['savings', 'account']);
});

test('placeholder supplied line fails closed naming the line', () => {
  assert.throws(
    () => normalizeSuppliedScript({ lines: [LINES[0], 'I lost [YOUR NUMBER] rupees last year.'] }),
    (err: unknown) => {
      assert.ok(err instanceof SuppliedScriptError);
      assert.equal(err.lineIndex, 1);
      assert.match(err.message, /line 2/);
      assert.match(err.message, /\[YOUR NUMBER\]/);
      return true;
    },
  );
  assert.equal(findPlaceholderToken('Hello {{name}}'), '{{name}}');
  assert.equal(findPlaceholderToken('A perfectly normal line.'), null);
});

test('empty and oversized supplied scripts fail closed', () => {
  assert.throws(() => normalizeSuppliedScript({ lines: [] }), SuppliedScriptError);
  assert.throws(() => normalizeSuppliedScript({ lines: ['   '] }), /line 1 is empty/);
  assert.throws(
    () => normalizeSuppliedScript({ lines: Array.from({ length: 13 }, (_, i) => `Line ${i + 1} spoken here.`) }),
    /at most 12/,
  );
});

test('take binds only on the exact supplied script; mismatch refused', () => {
  const { record } = buildSuppliedStage2({ lines: LINES });
  const bound = declaredTakeScriptHash({ scriptLines: LINES });
  assert.equal(bound, record.scriptHash);
  const matched = assessTakeScriptBinding({ boundScriptHash: bound, runLines: record.lines });
  assert.equal(matched.matched, true);

  const edited = [...LINES];
  edited[3] = 'Stop hunting for the next big thing. Own the whole market.';
  const mismatched = assessTakeScriptBinding({ boundScriptHash: bound, runLines: edited });
  assert.equal(mismatched.matched, false);
  assert.match(mismatched.reason, /mismatch/);

  const unbound = assessTakeScriptBinding({ boundScriptHash: null, runLines: record.lines });
  assert.equal(unbound.matched, false);
});

test('derived caption carries spoken words, never object labels', () => {
  const caption = deriveSuppliedCaption(LINES[0]);
  assert.ok(LINES[0].toLowerCase().includes(caption.toLowerCase().split(' ')[0]));
  assert.ok(caption.split(/\s+/).length <= 9);
  assert.match(caption, /savings account is not safe/);
});
