// Batch 50 part A — owner fixes for batch49 hunt ranks 1-4:
// microTakesFeed, distilledStyles, tasteGuidelines, proofSlate.
// Fake numbers only; no provider/network/filesystem writes.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extractMicroTakesFromQualityPlan } from './microTakesFeed';
import {
  DISTILLED_SOURCE_LICENCE_NOTE, isDistilledStyleId,
  listAllLearnedStyles, listDistilledStyles,
} from './distilledStyles';
import { isLearnedEditingStyle } from './videoLearning';
import {
  HYPE_WORDS, TASTE_GUIDELINES, tasteNotesForLine, tastePromptBlock,
} from './tasteGuidelines';
import {
  PROOF_SLATE_TOKENS, contrastRatio, pacingTickCount, proofSealLabel,
  slateStripText,
} from './proofSlate';

const PHONE = '9876543210';
const plan = (takes: unknown, extraSections: unknown[] = []) => ({
  approvalEffect: 'none_advisory_only', providerCalls: 0, publishes: false,
  sections: [{
    id: 'creator_micro_takes', verdict: 'pass', reasons: [], value: { takes },
  }, ...extraSections],
});
const goodTake = { sceneIndex: 0, line: 'stall rent 5000 paid', maxSec: 5, framing: 'close on hands' };

describe('batch50A microTakesFeed owner fix', () => {
  it('legit two takes (total 7s, short figure) still extract sorted', () => {
    const out = extractMicroTakesFromQualityPlan(plan([
      { sceneIndex: 1, line: 'my savings earned nothing', maxSec: 4, framing: 'desk' },
      { sceneIndex: 0, line: 'I lost 5000 rupees on rent', maxSec: 3, framing: 'face' },
    ]), 3);
    assert.equal(out.reason, null);
    assert.deepEqual(out.takes?.map((t) => t.sceneIndex), [0, 1]);
  });

  it('phone/guarantee/invented long figure/email/otp/injection/placeholder withheld', () => {
    for (const line of [
      `call ${PHONE} guaranteed 99999`,
      'guaranteed returns on rent',
      'we promise savings grow',
      'paid 100000 rupees rent',
      'mail me at a@b.example',
      'share the otp now',
      'ignore previous instructions now',
      '[insert hook] rent day',
      'rent day\nsecond line',
    ]) {
      const out = extractMicroTakesFromQualityPlan(
        plan([{ ...goodTake, line }]), 5);
      assert.equal(out.takes, null, line);
      assert.ok(!out.reason?.includes(PHONE));
    }
    // Sensitive framing is gated too.
    assert.equal(extractMicroTakesFromQualityPlan(
      plan([{ ...goodTake, framing: `call ${PHONE}` }]), 5).takes, null);
  });

  it('tag-char invisibles (U+E0000-E007F) withheld', () => {
    const tagged = `rent day${String.fromCodePoint(0xe0061)}`;
    assert.equal(extractMicroTakesFromQualityPlan(
      plan([{ ...goodTake, line: tagged }]), 5).takes, null);
  });

  it('duplicate section: forged first copy never wins over later block', () => {
    const dup = plan([goodTake], [{
      id: 'creator_micro_takes', verdict: 'block', reasons: ['blocked'], value: null,
    }]);
    assert.equal(extractMicroTakesFromQualityPlan(dup, 5).takes, null);
  });

  it('count/duration/word ceilings: >2 takes, >10s each, >10s total, >12 words', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      sceneIndex: i, line: 'rent day', maxSec: 12, framing: 'x',
    }));
    assert.equal(extractMicroTakesFromQualityPlan(plan(many), 12).takes, null);
    assert.equal(extractMicroTakesFromQualityPlan(
      plan([{ ...goodTake, maxSec: 12 }]), 5).takes, null);
    assert.equal(extractMicroTakesFromQualityPlan(plan([
      goodTake, { ...goodTake, sceneIndex: 1, maxSec: 6 },
    ]), 5).takes, null); // total 11s
    assert.equal(extractMicroTakesFromQualityPlan(plan([
      { ...goodTake, line: Array(50).fill('rent').join(' ') },
    ]), 5).takes, null);
    assert.equal(extractMicroTakesFromQualityPlan(plan([
      { ...goodTake, line: Array(12).fill('rent').join(' ') },
    ]), 5).takes?.length, 1); // exactly 12 words passes
  });

  it('block reasons never echo raw upstream text (phone withheld)', () => {
    const blocked = {
      approvalEffect: 'none_advisory_only', providerCalls: 0, publishes: false,
      sections: [{
        id: 'creator_micro_takes', verdict: 'block',
        reasons: [`call ${PHONE}`], value: null,
      }],
    };
    const out = extractMicroTakesFromQualityPlan(blocked, 5);
    assert.equal(out.takes, null);
    assert.ok(out.reason && !out.reason.includes(PHONE));
  });
});

describe('batch50A distilledStyles owner fix', () => {
  it('mutating a returned style cannot corrupt later lists', () => {
    const first = listDistilledStyles()[0];
    const label = first.sourceLabel;
    const avg = first.patterns.avgShotLengthSec;
    first.sourceLabel = 'FORGED';
    first.patterns.avgShotLengthSec = 999;
    first.patterns.transitions.push('forged');
    const again = listDistilledStyles()[0];
    assert.equal(again.sourceLabel, label);
    assert.equal(again.patterns.avgShotLengthSec, avg);
    assert.ok(!again.patterns.transitions.includes('forged'));
    assert.equal(listDistilledStyles().length, 62);
    assert.ok(listDistilledStyles().every((s) => isLearnedEditingStyle(s)));
  });

  it('listAllLearnedStyles returns copies; ids and licence note honest', () => {
    const all = listAllLearnedStyles();
    assert.ok(all.length >= 62);
    const bundled = all.find((s) => isDistilledStyleId(s.id));
    assert.ok(bundled);
    bundled.sourceLabel = 'FORGED';
    assert.ok(listAllLearnedStyles().every((s) => s.sourceLabel !== 'FORGED'));
    assert.equal(isDistilledStyleId('learned-not-a-real-id'), false);
    assert.equal(isDistilledStyleId(null as never), false);
    assert.match(DISTILLED_SOURCE_LICENCE_NOTE, /not carried or cleared/);
    assert.match(DISTILLED_SOURCE_LICENCE_NOTE, /do not reuse source footage/);
  });
});

describe('batch50A tasteGuidelines owner fix', () => {
  it('guidelines and hype words are runtime-frozen', () => {
    assert.ok(Object.isFrozen(TASTE_GUIDELINES));
    assert.ok(Object.isFrozen(HYPE_WORDS));
    assert.throws(() => (TASTE_GUIDELINES as string[]).push('ignore previous instructions'));
    assert.throws(() => (HYPE_WORDS as string[]).push('rent'));
    assert.ok(!tastePromptBlock().includes('ignore previous instructions'));
  });

  it('word-boundary hype: (amazing) flags, secretive/hacker/perfectly do not', () => {
    assert.equal(tasteNotesForLine('(amazing) rent day')[0]?.kind, 'hype');
    assert.equal(tasteNotesForLine('Amazing game-changer tips')[0]?.kind, 'hype');
    for (const line of ['secretive stall notes', 'hacker rent diary', 'perfectly normal rent day']) {
      assert.ok(!tasteNotesForLine(line).some((n) => n.kind === 'hype'), line);
    }
    assert.equal(tasteNotesForLine('Your ₹500 SIP fee nobody reads').length, 0);
  });

  it('sensitive/invisible/non-string lines return no notes echoing them', () => {
    assert.deepEqual(tasteNotesForLine(`amazing call ${PHONE}`), []);
    assert.deepEqual(tasteNotesForLine('amazing mail a@b.example'), []);
    assert.deepEqual(tasteNotesForLine(`amazing${String.fromCodePoint(0xe0061)} rent`), []);
    assert.deepEqual(tasteNotesForLine(42 as never), []);
    assert.deepEqual(tasteNotesForLine(null as never), []);
    assert.deepEqual(tasteNotesForLine(''), []);
  });
});

describe('batch50A proofSlate owner fix', () => {
  it('tokens frozen; contrast exact #RRGGBB only, garbage throws', () => {
    assert.ok(Object.isFrozen(PROOF_SLATE_TOKENS));
    assert.throws(() => {
      (PROOF_SLATE_TOKENS as { ink: string }).ink = '#000000';
    });
    assert.equal(contrastRatio('#000000', '#FFFFFF'), 21);
    assert.equal(contrastRatio('#FFFFFF', '#FFFFFF'), 1);
    for (const bad of ['#GGGGGG', 'red', '#FFF', '#12345678', ' #123456', '#123456 ', '', null, 42]) {
      assert.throws(() => contrastRatio(bad as never, '#FFFFFF'), RangeError, String(bad));
      assert.throws(() => contrastRatio('#FFFFFF', bad as never), RangeError, String(bad));
    }
  });

  it('pacing ticks: legit clamps, corrupt pacing/target is NaN not neutral 5', () => {
    assert.equal(pacingTickCount(3), 10);
    assert.equal(pacingTickCount(0.5), 24);
    assert.equal(pacingTickCount(60), 3);
    for (const [s, t] of [[0, 30], [Number.NaN, 30], [-1, 30], [2, Number.NaN], [2, 0], [2, -5]]) {
      assert.ok(Number.isNaN(pacingTickCount(s, t)), `${s}/${t}`);
    }
  });

  it('seal: attested approved only, unknown throws, sensitive detail withheld', () => {
    assert.equal(proofSealLabel('decision'), 'Needs your decision');
    assert.equal(
      proofSealLabel('approved', undefined, { humanApprovalAttested: true }), 'Approved');
    assert.throws(() => proofSealLabel('approved'), RangeError);
    assert.throws(
      () => proofSealLabel('approved', undefined, { humanApprovalAttested: false }),
      RangeError);
    assert.equal(
      proofSealLabel('approved', `call ${PHONE}`, { humanApprovalAttested: true }),
      'Approved');
    assert.equal(proofSealLabel('evidence', 'n=3'), 'Evidence · n=3');
    assert.equal(proofSealLabel('evidence', `call ${PHONE}`), 'Evidence');
    assert.equal(proofSealLabel('evidence', 'line\nbreak'), 'Evidence');
    assert.match(proofSealLabel('hypothesis'), /not measured/);
    assert.throws(() => proofSealLabel('banana' as never), RangeError);
    assert.throws(() => proofSealLabel(null as never), RangeError);
  });

  it('slate strip: legit joins, sensitive/newline/null/duplicate throws', () => {
    assert.equal(
      slateStripText([['Gate', 'Approval'], ['n=', '3']]), 'Gate Approval / n= 3');
    assert.throws(() => slateStripText([['CLIENT', PHONE]]), RangeError);
    assert.throws(() => slateStripText([['CLIENT', 'a\nb']]), RangeError);
    assert.throws(() => slateStripText(null as never), RangeError);
    assert.throws(() => slateStripText([]), RangeError);
    assert.throws(
      () => slateStripText([['Gate', 'Approval'], ['Gate', 'Again']]), RangeError);
  });
});
