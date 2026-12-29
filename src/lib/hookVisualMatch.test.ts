// Batch 46 owner fixes for hookVisualMatch. Fake numbers only.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildHookCardAssEvents,
  buildHookCardPlan,
  decideHookVisualMatch,
  hookStakeFigure,
  isHookCardScene,
  wrapHookLines,
} from './hookVisualMatch';

describe('batch46 hook visual match guards', () => {
  it('exact booleans: "false" never verifies or attempts', () => {
    const d = decideHookVisualMatch({
      hookText: 'stall rent 5000', premiseAttempted: true,
      scene1: { fallbackRung: 'premise_youtube' },
      premiseVisionVerified: 'false',
    } as never);
    assert.equal(d.kind, 'hook_card');
    const attempted = decideHookVisualMatch({
      hookText: 'stall rent 5000', premiseAttempted: 'false',
      scene1: { visualSourceType: 'stock' },
    } as never);
    assert.equal(attempted.kind, 'hook_card');
    if (attempted.kind === 'hook_card') {
      assert.doesNotMatch(attempted.note, /premise verification did not accept/);
    }
  });

  it('relevance must be finite 0..1 (Infinity never keeps stock)', () => {
    for (const visionRelevance of [Infinity, NaN, 1.5, -0.2]) {
      const d = decideHookVisualMatch({
        hookText: 'stall rent 5000', premiseAttempted: false,
        scene1: { visualSourceType: 'stock', visionRelevance },
      });
      assert.equal(d.kind, 'hook_card', String(visionRelevance));
      assert.equal(d.relevance, null);
      assert.doesNotMatch(d.note, /Infinity|NaN/);
    }
    const premise = decideHookVisualMatch({
      hookText: 'stall rent 5000', premiseAttempted: true,
      scene1: { fallbackRung: 'premise_youtube' },
      premiseVisionVerified: true, premiseRelevance: Infinity,
    });
    assert.equal(premise.kind, 'keep');
    assert.equal(premise.relevance, null);
    assert.match(premise.note, /unmeasured/);
  });

  it('stake figure: phone refused, sign kept, Devanagari + spelled read', () => {
    assert.equal(hookStakeFigure('call 9876543210 now'), null);
    assert.equal(hookStakeFigure('call 98765 43210, rent 5000 due'), '5000');
    assert.equal(hookStakeFigure('lost -5000 rupees'), '-5000');
    assert.equal(hookStakeFigure('lost -₹5,000 this month'), '-₹5,000');
    assert.equal(hookStakeFigure('किराया ५००० रुपये'), '५०००');
    assert.equal(hookStakeFigure('forty thousand rupees idle'), 'forty thousand');
    assert.equal(hookStakeFigure('twenty five thousand rupees idle'),
      'twenty five thousand');
    assert.equal(hookStakeFigure('five lakh rupees idle'), 'five lakh');
    assert.equal(hookStakeFigure('five reasons your cash is dying'), null);
    assert.equal(hookStakeFigure('5 reasons 40,000 rupees idle'), '40,000');
  });

  it('sensitive/invisible/placeholder text never rides the card', () => {
    for (const hook of [
      'call 9876543210 for rent 5000',
      'rent\u202e 5000 paid',
      '[placeholder] rent 5000',
    ]) {
      const plan = buildHookCardPlan(hook, 'unscored stock');
      assert.deepEqual(plan.lines, [], hook);
      assert.equal(plan.stakeFigure, null);
      assert.doesNotMatch(plan.note, /9876543210/);
    }
    const plan = buildHookCardPlan('stall rent 5000 paid', 'call 9876543210');
    assert.doesNotMatch(plan.note, /9876543210/);
    assert.match(plan.reason, /withheld/);
  });

  it('ASS styleName validated; forged plan emits nothing', () => {
    const plan = buildHookCardPlan('stall rent 5000 paid', 'unscored stock');
    assert.deepEqual(buildHookCardAssEvents({
      plan, startSec: 0, endSec: 3, width: 1080, height: 1920,
      styleName: 'MainCap\nDialogue: 0,evil',
    }), []);
    assert.ok(buildHookCardAssEvents({
      plan, startSec: 0, endSec: 3, width: 1080, height: 1920,
      styleName: 'Main Cap-1',
    }).length > 0);
    assert.deepEqual(buildHookCardAssEvents({
      plan: { ...plan, lines: [42] } as never,
      startSec: 0, endSec: 3, width: 1080, height: 1920,
    }), []);
  });

  it('wrapHookLines maxChars finite; isHookCardScene validates types', () => {
    assert.ok(wrapHookLines('stall rent paid', NaN).length > 0);
    assert.ok(wrapHookLines('stall rent paid', Infinity)
      .every((l) => l.length <= 200));
    assert.equal(isHookCardScene({
      hookCard: buildHookCardPlan('stall rent 5000', 'x'),
    }), true);
    for (const hookCard of [
      { kind: 'hook_card', hookText: 'x', lines: [42], stakeFigure: null },
      { kind: 'banana', hookText: 'x', lines: ['x'], stakeFigure: null },
      { kind: 'hook_card', hookText: 'call 9876543210', lines: ['x'], stakeFigure: null },
      { kind: 'hook_card', hookText: 'x', lines: ['a\u202eb'], stakeFigure: null },
      null,
    ]) {
      assert.equal(isHookCardScene({ hookCard } as never), false,
        JSON.stringify(hookCard));
    }
    assert.equal(isHookCardScene(null), false);
  });
});
