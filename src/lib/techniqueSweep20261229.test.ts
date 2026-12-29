import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok((Array.isArray(v) && v.includes(e)) || (typeof v === 'string' && typeof e === 'string' && v.includes(e)), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  bgmStemBuildAudit, ambientPreLapAudit, worryGridAcronymAudit, firstStipendStoryAudit,
  foreignFoodPitchAudit, vendorStoryAudit, sessionOrderAudit, convergingCrossCutAudit,
  invisibleCutAudit, eyelineInsertAudit, sensoryContrastAudit, informationPacingAudit,
  brollLibraryAudit, promiseGapAudit, lengthTradeoffAudit, textCoverageAudit,
  flashCaptionAudit, hueContrastAudit, loudnessDynamicsAudit, speechRateBudgetAudit,
  sweep20261229PromptBlock, SWEEP_20261229_ADVISORY,
} from './techniqueSweep20261229';
const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);
describe('sweep 20261229', () => {
  test('advisory only', () => {
    expect(SWEEP_20261229_ADVISORY.publishes).toBe(false);
    expect(SWEEP_20261229_ADVISORY.providerCalls).toBe(0);
  });
  test('stem build + ambient pre-lap', () => {
    expect(codes(bgmStemBuildAudit({}))).toContain('stem_two_layers_one_beat');
    expect(bgmStemBuildAudit({ oneLayerPerBeat: true, stemLabelledOnEntry: true, finalMixUnderPicture: true }).issues).toEqual([]);
    expect(codes(ambientPreLapAudit({}))).toContain('prelap_no_ambience');
  });
  test('worry grid + stipend honesty', () => {
    expect(codes(worryGridAcronymAudit({}))).toContain('worry_no_disclaimer');
    expect(codes(firstStipendStoryAudit({ guaranteedReturnImplied: true }))).toContain('stipend_guaranteed_return');
    expect(firstStipendStoryAudit({ ageAndStartingAmountStated: true, autoDeductionBeat: true, amountsLabelledCreatorAccount: true }).issues).toEqual([]);
  });
  test('food pitch + vendor + session order', () => {
    expect(codes(foreignFoodPitchAudit({ profitClaimWithoutUnitEconomics: true }))).toContain('food_margin_unbased');
    expect(codes(vendorStoryAudit({}))).toContain('vendor_volume_unattributed');
    expect(codes(sessionOrderAudit({ unqualifiedHealthClaim: true }))).toContain('session_health_claim');
  });
  test('cross-cut + invisible cut + eyeline', () => {
    expect(codes(convergingCrossCutAudit({ oneLineDeletable: true }))).toContain('crosscut_decorative');
    expect(codes(invisibleCutAudit({}))).toContain('invisible_cut_static');
    expect(codes(eyelineInsertAudit({}))).toContain('eyeline_unmotivated_insert');
  });
  test('sensory + pacing + library', () => {
    expect(codes(sensoryContrastAudit({ modesPer30s: 1 }))).toContain('sensory_one_mode');
    expect(codes(informationPacingAudit({ churnBeats: true }))).toContain('pacing_churn');
    expect(codes(brollLibraryAudit({ sameClipConsecutiveExports: true }))).toContain('library_clip_repeat');
  });
  test('promise gap + length tradeoff + text coverage', () => {
    expect(codes(promiseGapAudit({ openingPromiseDeclared: true }))).toContain('promise_gap');
    expect(codes(lengthTradeoffAudit({ paddingCollapsesCompletion: true, scoredCompletionAndSeconds: true }))).toContain('length_padding');
    expect(codes(textCoverageAudit({ textCoveragePct: 70 }))).toContain('text_owns_frame');
    expect(textCoverageAudit({ textCoveragePct: 70, overrideWithWarning: true }).issues).toEqual([]);
  });
  test('flash caption + hue contrast', () => {
    expect(codes(flashCaptionAudit({ minDwellSeconds: 0.4, gapFrames: 0 }))).toContain('caption_flash_dwell');
    expect(flashCaptionAudit({ minDwellSeconds: 1, gapFrames: 2, repairMergeOrExtend: true }).issues).toEqual([]);
    expect(codes(hueContrastAudit({ hueOnlyPair: true }))).toContain('hue_only_contrast');
  });
  test('loudness dynamics + speech budget', () => {
    expect(codes(loudnessDynamicsAudit({ plr: 5, psr: 3 }))).toContain('loudness_plr_band');
    expect(loudnessDynamicsAudit({ plr: 10, psr: 6, first5sWithinTarget: true, monoDropChecked: true }).issues).toEqual([]);
    expect(codes(speechRateBudgetAudit({ wordsPerMinute: 230, denseSegment: true }))).toContain('speech_fast_dense');
  });
  test('prompt block niche routing + figure honesty', () => {
    const p = sweep20261229PromptBlock({ niche: 'finance', goal: 'sip investing' });
    expect(p).toContain('worry-grid');
    expect(p).toContain('never invent');
    expect(p).toContain('Human approval gate unchanged');
    const f = sweep20261229PromptBlock({ niche: 'food stall', goal: 'vendor story' });
    expect(f).toContain('unit-economics');
  });
});
