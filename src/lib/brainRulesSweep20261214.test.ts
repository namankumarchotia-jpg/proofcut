import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  benignViolationGate,
  brainPromptBlock,
  callbackAudit,
  emphasisBeatAudit,
  ledgerCardAudit,
  numericLedgerAudit,
  punchlineEndingAudit,
  rateByImportanceAudit,
  ruleOfThreeAudit,
  saveBeatAudit,
  secondUseAudit,
  selectBrainPlan,
  shareabilityAudit,
} from './brainRules';
import { KNOWLEDGE_BOOK_ENTRIES } from '../data/knowledgeBook';

// Sweep 2026-12-14 integration tests (technique backlog 14 Dec 2026).

describe('shareability audit', () => {
  it('warns when unplanned and on low arousal', () => {
    assert.equal(shareabilityAudit({})[0].code, 'shareability_unplanned');
    const low = shareabilityAudit({ triggerOccasion: 'salary day', socialCurrencyLine: 'I knew first', emotion: 'relatable' });
    assert.deepEqual(low.map((i) => i.code), ['shareability_low_arousal']);
    assert.equal(shareabilityAudit({ triggerOccasion: 'salary day', socialCurrencyLine: 'x', emotion: 'anxiety' }).length, 0);
  });
});

describe('second use + save beats', () => {
  it('flags utility reel without second use, exempts non-utility', () => {
    assert.equal(secondUseAudit({ utilityNiche: true })[0].code, 'second_use_missing');
    assert.equal(secondUseAudit({ utilityNiche: false }).length, 0);
    assert.equal(secondUseAudit({ utilityNiche: true, secondUse: 'reference', futureMoment: 'grocery run' }).length, 0);
  });
  it('enforces save beat shape and rationing', () => {
    assert.equal(saveBeatAudit([], true)[0].code, 'save_beat_missing');
    const bad = saveBeatAudit([{ lines: 10, holdSeconds: 1, decorativeMotion: true, hardSell: true }], true);
    assert.equal(bad.length, 4);
    assert.equal(saveBeatAudit([{ lines: 5, holdSeconds: 3 }], true).length, 0);
    assert.equal(saveBeatAudit([{ lines: 5, holdSeconds: 3 }, { lines: 5, holdSeconds: 3 }, { lines: 5, holdSeconds: 3 }], true)[0].code, 'save_beat_slideshow');
  });
});

describe('comedy pack', () => {
  it('rule of three', () => {
    assert.equal(ruleOfThreeAudit([{ text: 'a' }, { text: 'b' }])[0].code, 'rule_of_three_count');
    assert.equal(ruleOfThreeAudit([{ text: 'a', jokey: true }, { text: 'b' }, { text: 'c' }])[0].code, 'rule_of_three_straight');
    assert.equal(ruleOfThreeAudit([{ text: 'a', category: 'food' }, { text: 'b', category: 'food' }, { text: 'c', category: 'food' }])[0].code, 'rule_of_three_twist');
    assert.equal(ruleOfThreeAudit([{ text: 'a', category: 'food' }, { text: 'b', category: 'food' }, { text: 'c', category: 'tax' }]).length, 0);
  });
  it('benign violation both directions', () => {
    assert.equal(benignViolationGate([{ violation: 'mock the boss' }])[0].code, 'benign_violation_unsafe');
    assert.equal(benignViolationGate([{ benignCue: 'playful' }])[0].code, 'benign_violation_flat');
    assert.equal(benignViolationGate([{ violation: 'x', benignCue: 'self-target' }]).length, 0);
  });
  it('funny word last and callback', () => {
    assert.equal(punchlineEndingAudit(['He paid in exposure, basically'])[0].code, 'punchline_trailing_words');
    assert.equal(punchlineEndingAudit(['He paid in exposure']).length, 0);
    assert.equal(callbackAudit({ plant: 'red umbrella', payoff: 'red umbrella', payoffIsLastLine: true })[0].code, 'callback_not_recontextualised');
    assert.equal(callbackAudit({ plant: 'red umbrella', plantAtSeconds: 2, payoff: 'the umbrella was the salary', payoffIsLastLine: true }).length, 0);
    assert.equal(callbackAudit({ callbackCount: 2 })[0].code, 'callback_rerun');
  });
});

describe('voice pacing', () => {
  it('key lines slower, emphasis rationed', () => {
    const flat = rateByImportanceAudit([
      { importance: 'key', wordsPerMinute: 170 },
      { importance: 'connective', wordsPerMinute: 165 },
    ]);
    assert.deepEqual(flat.map((i) => i.code), ['rate_key_not_slower', 'rate_flat']);
    assert.equal(rateByImportanceAudit([
      { importance: 'key', wordsPerMinute: 130 },
      { importance: 'connective', wordsPerMinute: 175 },
    ]).length, 0);
    assert.equal(emphasisBeatAudit({ emphasisBeats: 0, totalLines: 6 })[0].code, 'emphasis_missing');
    assert.equal(emphasisBeatAudit({ emphasisBeats: 5, totalLines: 6 })[0].code, 'emphasis_sprawl');
    assert.equal(emphasisBeatAudit({ emphasisBeats: 2, totalLines: 6 }).length, 0);
  });
});

describe('numeric ledger', () => {
  it('budget arithmetic and ceiling are hard fails', () => {
    const bad = numericLedgerAudit({ ceiling: 100, itemCosts: [40, 35, null], statedTotal: 74 });
    assert.deepEqual(bad.map((i) => i.code), ['ledger_uncosted_item', 'ledger_sum_mismatch']);
    assert.equal(numericLedgerAudit({ ceiling: 100, itemCosts: [60, 50] })[0].severity, 'fail');
    assert.equal(numericLedgerAudit({ ceiling: 100, itemCosts: [40, 34], statedTotal: 74 }).length, 0);
  });
  it('ladder increases with unknown finale; card sums and holds', () => {
    assert.deepEqual(
      numericLedgerAudit({ ladderValues: [1000, 5000, 200000] }).map((i) => i.code),
      ['ladder_finale_known']
    );
    assert.equal(numericLedgerAudit({ ladderValues: [1000, 5000, null] }).length, 0);
    assert.equal(ledgerCardAudit({ subtotals: [30, 40], statedTotal: 75, holdSeconds: 6 })[0].severity, 'fail');
    assert.equal(ledgerCardAudit({ subtotals: [30, 40, 50, 60], statedTotal: 180, holdSeconds: 3 })[0].code, 'ledger_card_hold');
    assert.equal(ledgerCardAudit({ subtotals: [30, 40, 50, 60], statedTotal: 180, holdSeconds: 6 }).length, 0);
  });
});

describe('prompt + knowledge book wiring', () => {
  it('brain prompt carries sweep rules; KB entries present', () => {
    const plan = selectBrainPlan({ topic: 'salary budgeting', niche: 'finance', goal: 'education' });
    const block = brainPromptBlock(plan);
    assert.match(block, /Shareability audit/);
    assert.match(block, /Second use/);
    assert.match(block, /Numeric ledgers/);
    const ids = KNOWLEDGE_BOOK_ENTRIES.map((e) => e.id);
    for (const id of ['kb-brain5-shareability-stepps-trigger', 'kb-brain5-second-use-save-beats', 'kb-brain5-comedy-pack', 'kb-brain5-voice-rate-emphasis', 'kb-brain5-numeric-ledger']) {
      assert.ok(ids.includes(id), id);
    }
  });
});
