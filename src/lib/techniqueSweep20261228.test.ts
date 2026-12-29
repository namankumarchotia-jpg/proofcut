import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
const expect = (v: unknown) => ({
  toEqual: (e: unknown) => assert.deepEqual(v, e),
  toContain: (e: unknown) => assert.ok((Array.isArray(v) && v.includes(e)) || (typeof v === 'string' && typeof e === 'string' && v.includes(e)), `expected ${JSON.stringify(v)} to contain ${JSON.stringify(e)}`),
  toBe: (e: unknown) => assert.equal(v, e),
});
import {
  quantifiedConsultationAudit, styleRouletteAudit, fabricatedPartAudit, scepticCommentAudit,
  participatoryCompletionAudit, mouldConcealmentAudit, splitScreenExpertAudit, cheapToolDemoAudit,
  financeNumberFrameAudit, assumptionSensitivityAudit, volumeNestingAudit, viewpointReplayAudit,
  mapExplainerAudit, minimalPairQuizAudit, aweSmallSelfAudit, progressDisplayAudit,
  freshStartAudit, identityNounCtaAudit, construalSequencingAudit, signatureCueAudit,
  sweep20261228PromptBlock, SWEEP_20261228_ADVISORY,
} from './techniqueSweep20261228';
const codes = (r: { issues: Array<{ code: string }> }) => r.issues.map((i) => i.code);
describe('sweep 20261228', () => {
  test('advisory only', () => {
    expect(SWEEP_20261228_ADVISORY.publishes).toBe(false);
    expect(SWEEP_20261228_ADVISORY.providerCalls).toBe(0);
  });
  test('consultation + roulette honesty', () => {
    expect(codes(quantifiedConsultationAudit({}))).toContain('consult_no_target_number');
    expect(quantifiedConsultationAudit({ currentStateNumber: true, targetNumberStated: true, occasionStated: true, closeRestatesTargetVsResult: true }).issues).toEqual([]);
    expect(codes(styleRouletteAudit({ lockedFraming: true, singleVariableSwap: true }))).toContain('roulette_simulated_unlabelled');
  });
  test('fabricated part + sceptic comment', () => {
    expect(codes(fabricatedPartAudit({}))).toContain('repair_no_measurement');
    expect(codes(scepticCommentAudit({ commentCardReal: false }))).toContain('sceptic_comment_fabricated');
    expect(scepticCommentAudit({ commentCardReal: true, cardLegibleSeconds: 2, testedClaimMatchesFootage: true, worstCaseSubject: true }).issues).toEqual([]);
  });
  test('participatory completion + mould', () => {
    expect(codes(participatoryCompletionAudit({ fakeChoice: true }))).toContain('ikea_fake_choice');
    expect(codes(participatoryCompletionAudit({ safetyWithheld: true }))).toContain('ikea_safety_withheld');
    expect(codes(mouldConcealmentAudit({ finishedShownEarly: true }))).toContain('mould_reveal_spoiled');
  });
  test('split-screen expert + cheap tool gates', () => {
    expect(codes(splitScreenExpertAudit({}))).toContain('expert_broll_licence_unknown');
    expect(codes(cheapToolDemoAudit({}))).toContain('tool_footage_rights_unverified');
    expect(codes(cheapToolDemoAudit({ footageRightsVerified: true }))).toContain('tool_keyword_no_fulfilment');
  });
  test('finance frame + assumption sensitivity', () => {
    expect(codes(financeNumberFrameAudit({ guaranteedClaim: true }))).toContain('finance_guaranteed');
    expect(codes(financeNumberFrameAudit({}))).toContain('finance_big_number_unframed');
    expect(codes(assumptionSensitivityAudit({ bareFigureItems: true }))).toContain('list_assertion_only');
  });
  test('scale chain + viewpoint replay', () => {
    expect(codes(volumeNestingAudit({ ratioChainShown: true, runningProductShown: true }))).toContain('scale_no_caveat');
    expect(codes(viewpointReplayAudit({}))).toContain('force_single_viewpoint');
  });
  test('map explainer + minimal pair', () => {
    expect(codes(mapExplainerAudit({ bareKilometresOnly: true }))).toContain('map_bare_number');
    expect(codes(minimalPairQuizAudit({}))).toContain('pair_answer_leaked');
    expect(minimalPairQuizAudit({ answerWithheldDuringPick: true, mouthShapeCuesShown: true, sayBothProductionBeat: true, seriesNumberingConsistent: true }).issues).toEqual([]);
  });
  test('awe + progress honesty', () => {
    expect(codes(aweSmallSelfAudit({ fabricatedScale: true }))).toContain('awe_manufactured');
    expect(codes(progressDisplayAudit({ inventedProgress: true }))).toContain('progress_invented');
    expect(codes(progressDisplayAudit({ itemCount: 9 }))).toContain('progress_flat_middle');
    expect(progressDisplayAudit({ itemCount: 9, midpointPayoff: true, completedShownEarly: true, remainingShownLate: true }).issues).toEqual([]);
  });
  test('fresh-start + identity noun', () => {
    expect(codes(freshStartAudit({ waitCountdownCopy: true }))).toContain('freshstart_wait_copy');
    expect(codes(identityNounCtaAudit({ sensitiveTraitLabel: true }))).toContain('identity_sensitive_label');
    expect(codes(identityNounCtaAudit({ liftPromised: true }))).toContain('identity_lift_promised');
  });
  test('construal + signature cue', () => {
    expect(codes(construalSequencingAudit({ actionDistance: 'now' }))).toContain('construal_costs_abstracted');
    expect(codes(construalSequencingAudit({ actionDistance: 'now', costsKeptConcrete: true }))).toContain('construal_now_no_how');
    expect(codes(signatureCueAudit({ cueSeconds: 4, hookSeconds: 2 }))).toContain('cue_longer_than_hook');
  });
  test('prompt block niche routing + figure honesty', () => {
    const p = sweep20261228PromptBlock({ niche: 'barber salon', goal: 'transformation' });
    expect(p).toContain('consultation beat');
    expect(p).toContain('never invent');
    expect(p).toContain('Human approval gate unchanged');
    const f = sweep20261228PromptBlock({ niche: 'finance', goal: 'investing' });
    expect(f).toContain('illustrative-not-guaranteed');
  });
});
