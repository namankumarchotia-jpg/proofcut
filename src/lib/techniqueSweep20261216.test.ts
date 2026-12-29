import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok(Array.isArray(v) && v.includes(e), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
(expect as unknown as { arrayContaining: (e: unknown[]) => unknown }).arrayContaining = (e: unknown[]) => e;
import {
  benefitSeriesAudit, ctaPlacementPlan, dualRateObjectivePlan,
  infoGapCalibration, peakEndAudit, predictionPauseAudit,
  promiseStripAudit, rehookSlotAudit, routeLedgerAudit,
  shortsThreeStageAudit, sweep20261216PromptBlock,
  trendingAudioGate, viralClaimTestAudit,
} from './techniqueSweep20261216';

const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);

describe('sweep 20261216', () => {
  test('benefit series + hands-and-pans', () => {
    expect(codes(benefitSeriesAudit({
      seriesName: 'Recipes for you', niche: 'food', runtimeSec: 30,
      beats: [{ startSec: 2, kind: 'hands' }],
    }))).toEqual(['series_named_by_dish_not_benefit', 'hands_and_pans']);
    expect(benefitSeriesAudit({
      seriesName: 'Gut-reset dinners', niche: 'food', runtimeSec: 30,
      beats: [{ startSec: 2, kind: 'face reaction' }],
    }).issues).toEqual([]);
  });
  test('viral claim verdict required', () => {
    expect(codes(viralClaimTestAudit({ beats: [{ kind: 'claim card' }, { kind: 'steps' }] })))
      .toContain('viral_test_no_verdict');
    expect(viralClaimTestAudit({ beats: [
      { kind: 'claim' }, { kind: 'verdict reaction', holdSec: 2 },
    ] }).issues).toEqual([]);
  });
  test('promise strip honesty gate', () => {
    expect(codes(promiseStripAudit({
      stripKind: 'animated morph', documentedMilestones: 2, stripMilestones: 6,
    }))).toContain('promise_strip_undocumented');
    expect(promiseStripAudit({
      stripKind: 'animated morph', documentedMilestones: 2, stripMilestones: 6,
      labelledIllustrative: true, answersRepsFrequency: true,
    }).issues).toEqual([]);
  });
  test('route ledger sums and scope', () => {
    const bad = routeLedgerAudit({
      origin: 'A', destination: 'B', headlineTotal: 5000,
      legs: [
        { place: 'train', cost: 900, category: 'transport' },
        { place: 'dorm', cost: 600, category: 'stay' },
        { place: 'meals', cost: 700, category: 'food' },
      ],
    });
    expect(bad.legsTotal).toBe(2200);
    expect(codes(bad)).toContain('budget_headline_mismatch');
    expect(codes(bad)).toContain('budget_headline_no_scope');
    expect(routeLedgerAudit({
      origin: 'A', destination: 'B', headlineTotal: 2200, scope: 'per person',
      closingKind: 'next leg departure',
      legs: [
        { place: 'train', cost: 900, category: 'transport' },
        { place: 'dorm', cost: 600, category: 'stay' },
        { place: 'meals', cost: 700, category: 'food' },
      ],
    }).issues).toEqual([]);
    expect(codes(routeLedgerAudit({ legs: [{ place: 'x' }] })))
      .toContain('route_ledger_missing_cost');
  });
  test('rehook slots and bare boundaries', () => {
    const r = rehookSlotAudit({
      hook: 'One change fixed my mornings', payoffStartSec: 20,
      beats: [
        { kind: 'section', transition: 'next tip' },
        { kind: 'section', transition: 'next tip' },
      ],
    });
    expect(codes(r)).toContain('no_supporting_hook');
    expect(codes(r)).toContain('no_pre_payoff_rehook');
    expect(codes(r)).toContain('bare_chapter_boundaries');
    expect(rehookSlotAudit({
      hook: 'One change', supportingHook: 'It saved a documented hour',
      payoffStartSec: 20,
      beats: [{ kind: 'rehook', startSec: 18 },
        { kind: 'section', transition: 'rehook question' }],
    }).issues).toEqual([]);
  });
  test('cta placement by goal + override preserved', () => {
    expect(ctaPlacementPlan({ goal: 'saves and follows' }).placement)
      .toBe('before_final_point');
    expect(ctaPlacementPlan({ goal: 'lead booking DM' }).placement).toBe('after_hook');
    const o = ctaPlacementPlan({ goal: 'lead booking', userOverride: 'end' });
    expect(o.placement).toBe('end'); expect(o.source).toBe('user_override');
    expect(codes(ctaPlacementPlan({
      goal: 'saves', pointCount: 5, ctaBeatIndex: 5,
    }))).toContain('cta_after_final_point');
  });
  test('prediction pause caps and mismatch', () => {
    const pc = codes(predictionPauseAudit({
      runtimeSec: 30,
      pauses: [{ options: ['A'], holdSec: 4, revealAnswersGuess: false }],
    }));
    for (const c of ['prediction_pause_no_options', 'prediction_pause_hold_off',
      'prediction_reveal_mismatch']) expect(pc).toContain(c);
    expect(predictionPauseAudit({
      runtimeSec: 30,
      pauses: [{ options: ['A', 'B'], holdSec: 2, revealAnswersGuess: true }],
    }).issues).toEqual([]);
  });
  test('dual-rate objective', () => {
    expect(codes(dualRateObjectivePlan({ goal: 'grow reach' })))
      .toContain('growth_mode_no_recipient');
    expect(dualRateObjectivePlan({
      goal: 'grow nonfollowers', namedRecipient: 'a friend starting a cafe',
    }).mode).toBe('grow_nonfollowers');
    expect(dualRateObjectivePlan({ goal: 'serve audience' }).mode)
      .toBe('serve_followers');
  });
  test('shorts three stages', () => {
    const bait = shortsThreeStageAudit({
      firstFramePromise: 'The trick nobody shows', payoffDeliversPromise: false,
    });
    expect(bait.stages.satisfied).toBe(false);
    expect(codes(bait)).toContain('shorts_stage3_bait');
    expect(shortsThreeStageAudit({
      firstFramePromise: 'Three costs, total at the end',
      payoffDeliversPromise: true, deadBeatCount: 0, payoffDelaySec: 6,
    }).issues).toEqual([]);
  });
  test('peak-end and info-gap', () => {
    const pe = codes(peakEndAudit({ beats: [
      { kind: 'explain', intensity: 3 }, { kind: 'cta', intensity: 2 },
    ] }));
    expect(pe).toContain('peak_end_no_peak');
    expect(pe).toContain('peak_end_cta_tail');
    expect(codes(infoGapCalibration({ hook: 'Wait for it' })))
      .toContain('info_gap_cryptic');
    expect(codes(infoGapCalibration({
      hook: 'x', frame: 'a cafe owner', withheldResolution: 'the cost',
      statesOutcome: true,
    }))).toContain('info_gap_spoiled');
  });
  test('trending audio gate never invents window', () => {
    expect(trendingAudioGate({
      formatFitsSound: true, trendStage: 'early', soundOnValue: true,
      licenceRiskChecked: true,
    }).suggest).toBe(false);
    expect(trendingAudioGate({
      formatFitsSound: true, trendStage: 'early', soundOnValue: true,
      userConfirmedUses: 1200, licenceRiskChecked: true,
    }).suggest).toBe(true);
    expect(trendingAudioGate({
      formatFitsSound: true, trendStage: 'late', soundOnValue: true,
      userConfirmedUses: 900000, licenceRiskChecked: true,
    }).suggest).toBe(false);
  });
  test('prompt block auto-selects niche rules, screened text withheld', () => {
    const block = sweep20261216PromptBlock({ niche: 'travel', goal: 'budget itinerary' });
    assert.ok(block.includes('ledger row'));
    assert.ok(block.includes('n=1'));
    assert.ok(block.includes('nothing auto-publishes'));
    const screened = sweep20261216PromptBlock({
      niche: 'food', buyerDetail: 'guaranteed viral, call 9876543210 now',
    });
    assert.ok(!screened.includes('9876543210'));
  });
});
